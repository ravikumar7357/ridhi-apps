/* THE FINISHED GOODS AND REPORT ACTIONS WHEN A LIST IS SOME SECONDS OLD (25 Dec).
 * core.rt_get answers a whole list ('pt_x') from a ready-built copy and compares its filter exactly; a record read by its own path is always fresh.
 * fakeTxDb answers both from the same store, so it cannot show what an old list does. Here the lists come from a second, older store. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeFromStock } from '../src/erp/actions/complete-from-stock.ts';
import { fgChange } from '../src/erp/actions/fg-change.ts';
import { reportSavesA } from '../src/erp/actions/report-saves-a.ts';
import { reportSavesB } from '../src/erp/actions/report-saves-b.ts';
import { stockEntry } from '../src/erp/actions/fg-entry.ts';
import { fgExcel, checkExcel } from '../src/erp/actions/fg-excel.ts';
import { addOpeningStock } from '../src/erp/actions/fg-store.ts';
import { storeBook } from '../src/erp/actions/store-book.ts';
import { FgEntryPage } from '../src/erp/fg-entry-page.ts';
import { masterRow, isRealDay } from '../src/erp/actions/goods-reads.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z'), ME = 'm@x.com', REQ = 'req-12345678';
/** `now` = what the records really say, `then` = what the lists still say. */
function oldLists(now: Record<string, any>, then: Record<string, any>) {
  const db = fakeTxDb(now), old = fakeTxDb(then), seen: string[] = [];
  const tx = (work: any, email: string) => db.tx(async (sql: any) => work({ query: async (q: string, p: any[]) => {
    if (/advisory/.test(q)) seen.push('lock ' + p[0]);
    if (!/rt_get/.test(q)) return sql.query(q, p);
    seen.push('get ' + p[0]);
    if (String(p[0]).includes('/')) return sql.query(q, p);
    const [{ v }] = await old.tx(async (o: any) => o.query(q, [p[0]]), email) as any;
    return [{ v: v && p[1] ? Object.fromEntries(Object.entries<any>(v).filter(([, r]) => r && JSON.stringify(r[p[1]]) === p[2])) : v }];
  } }), email);
  return { ...db, tx, seen };
}
const deps = (db: any, more: any = {}): any => ({ tx: db.tx, perms: async () => ({ admin: true }), now: () => NOW, shareRefusal: async () => '', ...more });
const L = 'pt_fgiLedger/', MASTER = { 'pt_masterDB/m1': { sku: 'AA-1' } }, OPEN = { [L + 'o1']: { _id: 'o1', txnType: 'OPENING', sku: 'AA-1', qty: 10 } };

test('complete from stock: the credit already given is read from the row itself, not from the old list', async () => {
  const line = { orderNo: 'SO-1', sku: 'AA-1', qty: 5, made: 0, pressed: 0, fromStock: 0, open: true }, was = { orderNo: 'SO-1', sku: 'AA-1', qty: 5 }, log = [{ qty: 3, by: 'a@x.com' }];
  const then = { ...MASTER, ...OPEN, 'pt_orderBook/k': was }, now = { ...then, 'pt_orderBook/k': { ...was, stockDone: 3, stockLog: log } };
  const go = (db: any, pcs: number) => completeFromStock(ME, { requestId: REQ, op: 'console', orderNo: 'SO-1', sku: 'AA-1', pcs }, deps(db, { lineOf: async () => line }));
  const no = oldLists(now, then); await assert.rejects(go(no, 3), /Only 2 piece\(s\) of this line are still owed/); assert.equal(no.writes(), 0);
  const db = oldLists(now, then); await go(db, 2);
  assert.equal(db.store['pt_orderBook/k/stockDone'], 5); assert.deepEqual(db.store['pt_orderBook/k/stockLog'].map((l: any) => l.qty), [3, 2]);
  const moved = oldLists({ ...now, 'pt_orderBook/k': { ...was, sku: 'BB-2' } }, then); await assert.rejects(go(moved, 1), /order-book row is gone/);   // the row is another SKU's now
});

test('delete: a row changed, deleted or written a moment ago is taken as it is now', async () => {
  const del = (db: any, ids: string[], o: any = {}) => fgChange(ME, { op: 'delete', ids, ...o }, deps(db));
  const start = { ...OPEN, [L + 'i1']: { _id: 'i1', txnType: 'ISSUE', sku: 'AA-1', qty: 4 } };
  /* the receipt was raised from 2 to 7: without it 10 + 7 - 4 becomes 6, not 1 less than the old figures say */
  const qty = oldLists({ ...start, [L + 'r1']: { _id: 'r1', txnType: 'RECEIVE', sku: 'AA-1', qty: 7 } }, { ...start, [L + 'r1']: { _id: 'r1', txnType: 'RECEIVE', sku: 'AA-1', qty: 2 } });
  assert.deepEqual((await del(qty, ['r1'], { dry: true })).skus, [{ sku: 'AA-1', before: 13, after: 6 }]);
  /* shipped on an FBA list meanwhile: refused, though the list does not know */
  const ship = oldLists({ ...start, [L + 'f1']: { _id: 'f1', txnType: 'FBA', sku: 'AA-1', qty: 1, fbaListId: 'LST' } }, { ...start, [L + 'f1']: { _id: 'f1', txnType: 'FBA', sku: 'AA-1', qty: 1 } });
  await assert.rejects(del(ship, ['f1']), /shipped on an FBA list/); assert.equal(ship.writes(), 0);
  /* written a moment ago, not in the list yet */
  const fresh = oldLists({ ...start, [L + 'n1']: { _id: 'n1', txnType: 'RECEIVE', sku: 'AA-1', qty: 3 } }, start);
  assert.deepEqual((await del(fresh, ['n1'])).gone, ['n1']); assert.equal(L + 'n1' in fresh.store, false);
  /* deleted already, still in the list, beside one that is there */
  const gone = oldLists(start, { ...start, [L + 'x1']: { _id: 'x1', txnType: 'RECEIVE', sku: 'AA-1', qty: 3 } });
  const dry = await del(gone, ['x1', 'i1'], { dry: true }); assert.deepEqual(dry.gone, ['i1']); assert.deepEqual(dry.refused.map((r: any) => [r.id, r.why]), [['x1', 'gone already']]); assert.deepEqual(dry.skus, [{ sku: 'AA-1', before: 6, after: 10 }]);
  /* a return hands its pieces back to the dispatch as that says now */
  const f = { _id: 'f1', txnType: 'FBA', sku: 'AA-1', qty: 5 }, ret = { [L + 'b1']: { _id: 'b1', txnType: 'FBA_RETURN', sku: 'AA-1', qty: 2, linkedFbaId: 'f1' } };
  const back = oldLists({ ...OPEN, ...ret, [L + 'f1']: { ...f, fbaReturned: 4 } }, { ...OPEN, ...ret, [L + 'f1']: { ...f, fbaReturned: 2 } });
  await del(back, ['b1']); assert.equal(back.store[L + 'f1/fbaReturned'], 2);
});

test('delete: a row that became another SKU between the two readings is not deleted', async () => {
  const r = { _id: 'r1', txnType: 'RECEIVE', sku: 'AA-1', qty: 2 }, db = oldLists({ ...OPEN, [L + 'r1']: r }, { ...OPEN, [L + 'r1']: r });
  const tx = (work: any, e: string) => db.tx(async (sql: any) => work({ query: async (q: string, p: any[]) => { if (/advisory/.test(q)) db.store[L + 'r1'].sku = 'BB-2'; return sql.query(q, p); } }), e);
  await assert.rejects(fgChange(ME, { op: 'delete', ids: ['r1'] }, deps({ tx })), /changed at the same moment/); assert.equal(db.writes(), 0);
});

test('reports: "it already says that" is never believed from an old list', async () => {
  const a = { perPerson: 30000, by: { ravi: 40000 } }, k = oldLists({ pt_kaTargets: { ...a, perPerson: 9 } }, { pt_kaTargets: a });
  await reportSavesA(ME, { requestId: REQ, op: 'ka-targets', ...a }, deps(k)); assert.equal(k.store.pt_kaTargets.perPerson, 30000);
  const lv = 'pt_articleLevel/runner__long', row = (level: string) => ({ articleType: 'Runner', subtype: 'Long', level }), pick = (level: string) => ({ requestId: REQ, op: 'article-levels' as const, picks: [{ articleType: 'Runner', subtype: 'Long', level }] });
  const v = oldLists({ [lv]: row('hard') }, { [lv]: row('easy') }); assert.equal((await reportSavesB(ME, pick('easy'), deps(v))).written, 1); assert.equal(v.store[lv].level, 'easy');
  const off = oldLists({ [lv]: row('hard') }, {}); assert.equal((await reportSavesB(ME, pick(''), deps(off))).written, 1); assert.equal(lv in off.store, false);
  const id = 'pt_freight/fr_2026_12_01_FBA_1', fr = { id: 'fr_2026_12_01_FBA_1', date: '2026-12-01', no: 'FBA-1', mode: 'Air', carrier: '', cartons: 0, kg: 0, pcs: 0, amount: 5, cur: 'INR', notes: '' };
  const sheet = { requestId: REQ, op: 'freight-sheet' as const, rows: [['Date', 'Order No', 'Mode', 'Freight'], ['01-12-2026', 'FBA-1', 'Air', 5]] };
  const dear = oldLists({ [id]: { ...fr, amount: 9 } }, { [id]: fr }); assert.equal((await reportSavesB(ME, sheet, deps(dear))).changed, 1); assert.equal(dear.store[id].amount, 5);
  const free = oldLists({}, { [id]: { ...fr, no: 'FBA 1' } }); assert.equal((await reportSavesB(ME, sheet, deps(free))).changed, 1);      // the line it clashed with is gone
  const same = oldLists({ [id]: fr }, { [id]: fr }); assert.equal((await reportSavesB(ME, sheet, deps(same))).changed, 0);
});

test('the store shares: the figures are read by their own paths, one taken off is gone', async () => {
  const S = 'pt_fgiSettings/', given: any = {}, app = { has: () => true, set: (n: string, v: any) => { given[n] = v; }, call: () => '' };
  const page = new FgEntryPage({ ready: async () => app as any });
  const db = oldLists({ [S + '_shopHold']: { SP: { at: 2 } }, [S + '_shootReqs']: { q1: { status: 'approved' } }, [S + 'AA-1']: { reorder: 5 } }, { [S + '_shopHold']: { SP: { at: 1 } }, [S + '_fbaNeed']: { SP: { snapAt: 1 } }, [S + 'AA-1']: { reorder: 5 } });
  await db.tx((sql: any) => page.shareRefusal(sql, [], []), ME);
  assert.deepEqual(given.FGI.set, { _shopHold: { SP: { at: 2 } }, _shootReqs: { q1: { status: 'approved' } }, 'AA-1': { reorder: 5 } });
});

test('the master: found however the SKU is written there; the whole list is read only when the filter finds nothing', async () => {
  const ask = async (stored: string, sku: string) => { const s = { 'pt_masterDB/m1': { sku: stored } }, db = oldLists(s, s); const r = await db.tx((sql: any) => masterRow({ get: async (p: string, by: any = null, eq: any = null) => (await sql.query('rt_get', [p, by, eq == null ? null : JSON.stringify(eq)]))[0].v }, sku), ME); return [!!r, db.seen.length]; };
  assert.deepEqual(await ask('AA-1', 'aa-1'), [true, 1]); assert.deepEqual(await ask(' aa-1 ', 'AA-1'), [true, 2]); assert.deepEqual(await ask('BB-2', 'AA-1'), [false, 2]); assert.deepEqual(await ask('AA-1', ' '), [false, 0]);
  const s = { 'pt_masterDB/m1': { sku: ' aa-1 ', color: 'Red' } }, db = oldLists(s, s);
  await storeBook(ME, { requestId: REQ, op: 'add', entry: { kind: 'OPENING', unit: 'pcs', qty: 3, sku: 'AA-1' } } as any, deps(db));
  assert.equal(Object.entries<any>(db.store).find(([k]) => k.startsWith('pt_storeLedger/'))![1].colour, 'Red');
});

test('a day that does not exist is no date; a store entry is never of a day to come', async () => {
  assert.equal(isRealDay('2026-02-28'), true); for (const t of ['2026-02-31', '2026-13-01', '2026-2-1', '']) assert.equal(isRealDay(t), false, t);
  const db = oldLists({ ...MASTER, ...OPEN }, { ...MASTER, ...OPEN });
  await assert.rejects(stockEntry(ME, { requestId: REQ, type: 'ISSUE', sku: 'AA-1', qty: 1, date: '2026-02-31', who: 'X' } as any, deps(db, { recvOrderCheck: async () => ({}), outOrderCheck: async () => ({ fields: {} }) })), /"2026-02-31" is not a date/);
  const add = (date: string) => storeBook(ME, { requestId: REQ, op: 'add', entry: { kind: 'IN', unit: 'm', fabric: 'Voil', qty: 1, date } } as any, deps(db));
  await assert.rejects(add('2026-12-10'), /in the future/); assert.equal(db.writes(), 0); await add('2026-05-01'); assert.equal(db.writes(), 1);   // an old day: let through
});

test('opening stock: the SKUs are locked, in order, before anything is read', async () => {
  const s = { ...MASTER, 'pt_masterDB/m2': { sku: 'BB-2' } }, db = oldLists(s, s);
  await addOpeningStock(ME, { requestId: REQ, lines: [{ sku: 'bb-2', qty: 1 }, { sku: 'AA-1', qty: 2 }] } as any, deps(db)); assert.deepEqual(db.seen.slice(0, 2), ['lock fg-sku:AA-1', 'lock fg-sku:BB-2']);
});

test('a sheet: one line number twice is refused; a sheet sent without line numbers is saved once', async () => {
  const row = (line?: number) => ({ line, sku: 'AA-1', qty: 1, who: 'Shop' + line }), x = (rows: any[]) => ({ requestId: 'sheet-0001', type: 'ISSUE' as const, rows });
  assert.match(checkExcel(x([row(2), row(2)])), /Line 2 is in the sheet twice/); assert.match(checkExcel(x([row(3), row()])), /Line 3 is in the sheet twice/); assert.equal(checkExcel(x([row(2), row(3)])), '');
  const s = { ...MASTER, ...OPEN }, db = oldLists(s, s), d = deps(db, { recvOrderCheck: async () => ({}), outOrderCheck: async () => ({ fields: {} }) });
  await fgExcel(ME, x([row(), row()]) as any, d); const w = db.writes(); assert.equal(w, 2);
  assert.equal((await fgExcel(ME, x([row(), row()]) as any, d)).repeat, true); assert.equal(db.writes(), w);
});
