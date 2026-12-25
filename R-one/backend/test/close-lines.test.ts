import test from 'node:test';
import assert from 'node:assert/strict';
import { closeLines, CLOSE_READ_WHOLE } from '../src/erp/actions/close-lines.ts';
import { fakeTxDb } from './fake-tx-db.ts';
import { exactDb } from './orders-exact-db.ts';

const NOW = Date.UTC(2026, 11, 25, 6), WHO = 'asha@example.test';
const book = (more: Record<string, any> = {}) => ({
  'pt_orderBook/a': { id: 'a', orderNo: 'SHP-1', sku: 'TC-BLUE-60', qty: 4, ...more },
  'pt_orderBook/b': { id: 'b', orderNo: 'SHP-1', sku: 'TC-BLUE-60', qty: 2, ...more },
  'pt_orderBook/c': { id: 'c', orderNo: 'AMZ-1', sku: 'TC-BLUE-60', qty: 9 },
});
const deps = (db: any, perms: any = { tabs: ['ord'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const close = (more: Record<string, any> = {}, id = 'req-close-1') => ({ requestId: id, op: 'close' as const, items: [{ orderNo: 'shp-1', sku: 'tc-blue-60', why: 'stock', note: '', ...more }] });

test('close: every row of the line, and the log; the same request again writes nothing', async () => {
  const db = fakeTxDb(book());
  const r = await closeLines(WHO, close({ note: 'from India' }), deps(db));
  assert.deepEqual([r.lines, r.rows, r.repeat], [1, 2, false]);
  assert.equal(db.store['pt_orderBook/a/shopDoneWhy'], 'stock');
  assert.equal(db.store['pt_orderBook/b/shopDoneNote'], 'from India');
  assert.equal(db.store['pt_orderBook/b/shopDoneLog'][0].act, 'close');
  assert.equal(db.store['pt_orderBook/c/shopDoneAt'], undefined);
  const n = db.writes(), again = await closeLines(WHO, close({ note: 'from India' }), deps(db));
  assert.equal(again.repeat, true); assert.equal(db.writes(), n);
  await assert.rejects(closeLines(WHO, close({}, 'req-close-2'), deps(db)), /already closed/);
  assert.equal(db.writes(), n);
});

test('close: the rules of the page', async () => {
  const no = (start: any, x: any, re: RegExp, perms?: any) => { const db = fakeTxDb(start); return assert.rejects(closeLines(WHO, x, deps(db, perms)), re).then(() => assert.equal(db.writes(), 0)); };
  await no(book(), close({ why: 'shopify' }), /Shopify has not said it is done/);
  await no(book(), close({ why: 'other' }), /needs a note/);
  await no(book(), close({ why: 'bored' }), /pick a reason/);
  await no(book(), close({ why: 'partial' }), /nothing handed over yet/);
  await no(book(), close({ orderNo: 'AMZ-1' }), /only Shopify and Online/);
  await no(book(), close({ sku: 'NOPE' }), /not in the order book/);
  await no({ ...book(), 'pt_shopProd/SHP-1__TC-BLUE-60': { handedAt: 'x' } }, close(), /already closed/);
  await no(book(), close(), /needs the Order Console/, { tabs: ['cut'] });
  await no(book(), close(), /needs the Order Console/, { admin: true, vendor: true });
  /* one bad line on the list: the good one is not closed either */
  await no(book(), { ...close(), items: [...close().items, { orderNo: 'SHP-9', sku: 'X', why: 'stock' }] }, /Nothing was closed: SHP-9 X/);
});

test('close: what Shopify says is stored; a part handed over is kept, never above the line', async () => {
  const a = fakeTxDb(book({ shopSays: 'refunded' })); await closeLines(WHO, close({ why: 'shopify' }), deps(a, { tabs: ['shop'] }));
  assert.equal(a.store['pt_orderBook/a/shopDoneWhy'], 'refunded');
  const b = fakeTxDb({ ...book(), 'pt_shopProd/SHP-1__TC-BLUE-60': { handedQty: 50 } }); await closeLines(WHO, close({ why: 'partial' }), { ...deps(b), lineOf: async () => ({ qty: 6, packs: 6 }) });
  assert.equal(b.store['pt_orderBook/a/shopDoneHanded'], 6);
});

test('close: a set whose pieces per pack nobody wrote down is counted from the page\'s line, never as one piece', async () => {
  const run = async (handedQty: number, more: any = {}, lineOf?: any) => {
    const db = exactDb({ 'pt_orderBook/a': { id: 'a', orderNo: 'SHP-1', sku: 'NAP-12', qty: 1 }, 'pt_shopProd/SHP-1__NAP-12': { handedQty }, ...more });
    await closeLines(WHO, close({ sku: 'NAP-12', why: 'partial' }), { ...deps(db), ...(lineOf ? { lineOf } : {}) }).catch(e => { assert.equal(db.writes(), 0); throw e; });
    return db.store['pt_orderBook/a/shopDoneHanded'];
  };
  assert.equal(await run(5, {}, async () => ({ qty: 12, packs: 1 })), 5);
  assert.equal(await run(50, {}, async () => ({ qty: 12, packs: 1 })), 12);
  assert.equal(await run(50, { 'pt_masterDB/m': { sku: 'NAP-12', packOf: 'Set of 12' } }), 12);
  assert.equal(await run(1), 1);                                          // one piece fits whatever the pack is
  await assert.rejects(run(5), /pieces per pack are not known/);
  await assert.rejects(run(5, {}, async () => ({ qty: 24, packs: 2 })), /pieces per pack are not known/);   // the page's copy is of other rows
});

test('close: a row stored in small letters is closed too, though the database compares exactly', async () => {
  const db = exactDb({ ...book(), 'pt_orderBook/d': { id: 'd', orderNo: 'shp-1', sku: 'tc-blue-60', qty: 1 } });
  assert.equal((await closeLines(WHO, close(), deps(db))).rows, 3);
  assert.equal(db.store['pt_orderBook/d/shopDoneWhy'], 'stock');
});

test('reopen: the close is emptied, the log kept; not a line production handed over', async () => {
  const shut = { shopDoneAt: 'x', shopDoneWhy: 'stock', shopDoneLog: [{ act: 'close' }] };
  const db = fakeTxDb(book(shut)), x = { requestId: 'req-open-1', op: 'reopen' as const, items: [{ orderNo: 'SHP-1', sku: 'TC-BLUE-60' }], note: 'still needed' };
  assert.equal((await closeLines(WHO, x, deps(db))).lines, 1);
  assert.equal(db.store['pt_orderBook/a/shopDoneLog'].length, 2);
  assert.equal(db.store['pt_orderBook/a/shopDoneLog'][1].was, 'stock');
  await assert.rejects(closeLines(WHO, { ...x, note: ' ' }, deps(db)), /Say why/);
  await assert.rejects(closeLines(WHO, { ...x, requestId: 'req-open-2' }, deps(fakeTxDb(book()))), /not closed by hand/);
  await assert.rejects(closeLines(WHO, x, deps(fakeTxDb({ ...book(shut), 'pt_shopProd/SHP-1__TC-BLUE-60': { handedAt: 'x' } }))), /handed it over/);
});

test('close: many orders at once read the registers whole', async () => {
  const n = CLOSE_READ_WHOLE + 5, start: any = {}, items = [];
  for (let i = 0; i < n; i++) { start['pt_orderBook/r' + i] = { id: 'r' + i, orderNo: 'SHP-' + i, sku: 'S', qty: 1 }; items.push({ orderNo: 'SHP-' + i, sku: 'S', why: 'cancelled' }); }
  const db = fakeTxDb(start);
  assert.equal((await closeLines(WHO, { requestId: 'req-many-1', op: 'close', items }, deps(db))).lines, n);
});
