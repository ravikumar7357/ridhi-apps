import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendBack, checkSendBack, backSeen } from '../src/erp/actions/flow-send-back.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test';
const deps = (db: any, perms: any = { tabs: ['flppc'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const B = (n: number) => `pt_orderBook/ob${n}/ppcBack`;
/* the database gives a record's part by its own path too; this pretend one keeps them apart, so both are put in */
const book = (back: any = null) => ({ 'pt_orderBook/ob1': { orderNo: 'PO-1', sku: 'S1', addedBy: WHO, ...(back ? { ppcBack: back } : {}) }, ...(back ? { [B(1)]: back } : {}), 'pt_orderBook/ob2': { orderNo: 'PO-1', sku: 'S2' } });
const row = (n: number, seen = '') => ({ row: 'ob' + n, orderNo: 'PO-1', sku: 'S' + n, seen });
const ask = (o: object = {}) => ({ requestId: 'req-12345678', op: 'back', rows: [row(1), row(2)], why: 'qty', note: 'ten, not hundred', ...o }) as any;
const old = { at: '2026-12-20T00:00:00.000Z', by: 'ravi@example.test', why: 'sku', note: 'n', log: Array.from({ length: 20 }, (_, i) => ({ act: 'back', note: 'n' + i, at: 'x', by: 'y' })) };

test('sent back: every row, the page shape, the log kept to 20', async () => {
  const db = fakeTx(book(old));
  assert.deepEqual(await sendBack(WHO, ask({ rows: [row(1, backSeen(old)), row(2)] }), deps(db)), { ok: true, rows: 2, same: 0 });
  const nb = db.store[B(1)];
  assert.deepEqual([nb.at, nb.by, nb.why, nb.note, nb.log.length], [ISO, WHO, 'qty', 'ten, not hundred', 20]);
  assert.deepEqual(nb.log[19], { act: 'back', why: 'qty', note: 'ten, not hundred', at: ISO, by: WHO });
  assert.equal(nb.log[0].note, 'n1');
});

test('all or nothing: a planned line, a row that is gone, one that somebody changed', async () => {
  for (const [db, re] of [
    [fakeTx({ ...book(), 'pt_ppc/PO-1__S2': { at: 'x' } }), /planned already/],
    [fakeTx({ 'pt_orderBook/ob1': { orderNo: 'PO-1', sku: 'S1' } }), /row is gone/],
    [fakeTx({ ...book(), 'pt_orderBook/ob2': { orderNo: 'PO-9', sku: 'S2' } }), /of another order/],
    [fakeTx(book(old)), /changed by someone else/],
    [fakeTx(book(), { changed: [B(2)] }), /changed by someone else/]] as [any, RegExp][]) {
    await assert.rejects(sendBack(WHO, ask(), deps(db)), re);
    assert.equal(db.commits(), 0);
  }
});

test('cancel, again and seen write what the page writes; a repeat writes nothing', async () => {
  const db = fakeTx(book());
  await sendBack(WHO, ask({ op: 'cancel', rows: [row(1)], why: undefined, note: 'customer cancelled' }), deps(db, { tabs: ['flppccancel'] }));
  const back = db.store[B(1)];
  assert.equal(back.why, 'cancelled');
  db.store['pt_orderBook/ob1'].ppcBack = back;
  assert.deepEqual(await sendBack(WHO, ask({ op: 'cancel', rows: [row(1)], note: 'customer cancelled' }), deps(db, { admin: true })), { ok: true, rows: 0, same: 1 });
  await sendBack(WHO, ask({ op: 'seen', rows: [row(1, backSeen(back))] }), deps(db, {}));
  const seen = db.store[B(1)];
  assert.deepEqual([seen.seenAt, seen.seenBy, seen.why], [ISO, WHO, 'cancelled']);
  db.store['pt_orderBook/ob1'].ppcBack = seen;
  await sendBack(WHO, ask({ op: 'again', rows: [row(1, backSeen(seen))], note: 'put right' }), deps(db, { tabs: ['so'] }));
  const again = db.store[B(1)];
  assert.deepEqual([again.doneAt, again.doneNote, again.at, again.log.map((l: any) => l.act)], [ISO, 'put right', back.at, ['back', 'again']]);
});

test('seen: one own row of a line is enough, the line\'s other rows are marked with it; another line needs its own', async () => {
  const b = { at: '2026-12-20T00:00:00.000Z', by: 'ravi@example.test', why: 'cancelled', note: 'dup' };
  const two = (other: object) => fakeTx({ 'pt_orderBook/ob1': { orderNo: 'PO-1', sku: 'S1', addedBy: WHO, ppcBack: b }, [B(1)]: b, 'pt_orderBook/ob2': { orderNo: 'PO-1', sku: 'S1', ...other } });
  const rows = [row(1, backSeen(b)), { ...row(2), sku: 'S1' }];
  for (const other of [{}, { addedBy: 'mina@example.test' }]) {
    const db = two(other);
    assert.deepEqual(await sendBack(WHO, ask({ op: 'seen', rows }), deps(db, {})), { ok: true, rows: 2, same: 0 });
    assert.deepEqual(db.store[B(2)], { seenAt: ISO, seenBy: WHO });
  }
  const db = two({ sku: 'S2' });
  await assert.rejects(sendBack(WHO, ask({ op: 'seen', rows: [rows[0], row(2)] }), deps(db, {})), /S2: only who made the order/);
  assert.equal(db.commits(), 0);
});

test('a row whose SKU was corrected since the page read it is refused', async () => {
  const db = fakeTx({ 'pt_orderBook/ob1': { orderNo: 'PO-1', sku: 'S9' }, 'pt_ppc/PO-1__S9': { at: 'x' } });
  await assert.rejects(sendBack(WHO, ask({ rows: [row(1)] }), deps(db)), /of another SKU/);
  assert.equal(db.commits(), 0);
});

test('rights and input', async () => {
  for (const [op, tabs] of [['back', ['so']], ['cancel', ['flppc']], ['again', ['flppcback']]] as [string, string[]][])
    await assert.rejects(sendBack(WHO, ask({ op }), deps(fakeTx(book()), { tabs })), /needs/);
  await assert.rejects(sendBack(WHO, ask(), deps(fakeTx(book()), { admin: true, vendor: true })), /office only/);
  await assert.rejects(sendBack('mina@example.test', ask({ op: 'seen', rows: [row(1, backSeen(old))] }), deps(fakeTx(book(old)), {})), /only who made the order/);
  assert.equal(checkSendBack(ask()), '');
  for (const o of [{ op: 'x' }, { rows: [] }, { rows: [row(1), row(1)] }, { why: 'cancelled' }, { why: 'other', note: '' }, { op: 'cancel', note: ' ' }, { op: 'again', note: '' }, { rows: [{ row: 'a/b', orderNo: 'P', sku: 'S', seen: '' }] }])
    assert.notEqual(checkSendBack(ask(o)), '');
});
