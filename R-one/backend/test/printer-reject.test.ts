import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printerReject, checkPrinterReject, sentKept } from '../src/erp/actions/printer-reject.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test', K = 'SHP-7__C1';
const deps = (db: any, perms: any = { admin: true }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const L = { lineId: 'ln1', sku: 'C1', articleType: 'Cushion', flowPart: K + '|body' };
const order = (o: object = {}) => ({ id: 'vo1', orderNo: 'VPO-1', orderType: 'cut', lines: [L], vSent: { a: { lineId: 'ln1', sku: 'C1', qty: 6 }, b: { lineId: 'ln1', sku: 'C1', qty: 9, ask: true } }, vRej: { r: { lineId: 'ln1', qty: 2 } }, ...o });
const CH = 'pt_flowChallans/RFD-1', IT = `${CH}/receipts/r1/items/${K}`;
const challan = (closed: any = { at: 'x' }) => ({ no: 'RFD-1', orderNo: 'SHP-7', closed, lines: [{ key: K, sku: 'C1', fabric: 'Cotton', item: 'Cushion · Red', print: { kind: 'sku' } }], receipts: { r1: { items: { [K]: 5 } } } });
/* the database gives a part of a record by its own path; this pretend one needs both */
const db0 = (o?: object, closed: any = { at: 'x' }) => ({ 'pt_vendorOrders/P1/vo1': order(o), [CH]: challan(closed), [IT]: 5, [CH + '/closed']: closed });
const ask = (o: object = {}) => ({ requestId: 'req-12345678', op: 'reject', code: 'P1', printer: 'Block Co', voId: 'vo1', line: 0, lineId: 'ln1', sku: 'C1', qty: 4, reason: 'Print fault', note: '', fabric: 'Cotton', ...o }) as any;
const recv = (o: object = {}) => ask({ op: 'received', no: 'RFD-1', receipt: 'r1', key: K, qty: 2, ...o });

test('goods turned away: the record on the order and the notice, once', async () => {
  const db = fakeTx(db0()), { id } = await printerReject(WHO, ask(), deps(db, { tabs: ['flchl'] }));
  const rec = { lineId: 'ln1', sku: 'C1', qty: 4, unit: 'pcs', reason: 'Print fault', note: '', at: ISO, by: WHO };
  assert.deepEqual(db.store['pt_vendorOrders/P1/vo1/vRej/' + id], rec);
  assert.deepEqual(db.store['pt_recvRejects/' + id], { status: 'pending', code: 'P1', printer: 'Block Co', orderNo: 'VPO-1', voId: 'vo1', fabric: 'Cotton', item: 'Cushion', ...rec });
  assert.equal((await printerReject(WHO, ask(), deps(db))).repeat, true);
  assert.equal(db.saves(), 1);
});

test('what still counts as sent: not a waiting extra, not what was rejected', async () => {
  assert.equal(sentKept(order(), L), 4);
  assert.equal(sentKept({ orderType: 'running', lines: [{ lineId: 'x' }], vSent: { a: { sku: 'f1', fabricType: ' Voil 92', printDirection: 'V', color: 'Red', qty: 3.456 } } }, { lineId: 'x', sku: 'F1', fabricType: 'voil 92', printDirection: 'v', color: 'red' }), 3.46);
  await assert.rejects(printerReject(WHO, ask({ qty: 5 }), deps(fakeTx(db0()))), /5 pcs is more than the 4 pcs the printer entered/);
  await assert.rejects(printerReject(WHO, ask({ qty: 1.5 }), deps(fakeTx(db0()))), /whole/);
  await assert.rejects(printerReject(WHO, ask({ lineId: 'ln9' }), deps(fakeTx(db0()))), /not on the printer's order any more/);
});

test('found damaged later: off the receipt, onto the order, and the challan opens again', async () => {
  const db = fakeTx(db0()), { id } = await printerReject(WHO, recv(), deps(db));
  assert.deepEqual([db.store[IT], db.store[CH + '/closed']], [3, null]);
  assert.deepEqual(db.store[`${CH}/receipts/r1/rejectedLater/${id}`], { key: K, qty: 2, reason: 'Print fault', note: '', at: ISO, by: WHO });
  assert.equal(db.store['pt_vendorOrders/P1/vo1/vRej/' + id].fromReceipt, 'RFD-1/r1');
  assert.deepEqual([db.store['pt_recvRejects/' + id].later, db.store['pt_recvRejects/' + id].item], [true, 'Cushion · Red']);
  const all = fakeTx(db0({}, { at: 'x', short: true }));
  await printerReject(WHO, recv({ qty: 5 }), deps(all));
  assert.deepEqual([all.store[IT], all.store[CH + '/closed']], [null, { at: 'x', short: true }]);
  for (const [db1, o, re] of [[fakeTx(db0()), { qty: 6 }, /only 5 pcs was received/], [fakeTx(db0()), { receipt: 'r9' }, /not there any more/], [fakeTx(db0(), { changed: [IT] }), {}, /changed by someone else/],
    [fakeTx(db0({ lines: [{ ...L, flowPart: 'SHP-7__C2|body' }] })), {}, /not for this challan line/]] as [any, object, RegExp][]) {
    await assert.rejects(printerReject(WHO, recv(o), deps(db1)), re);
    assert.equal(db1.commits(), 0);
  }
});

test('seen, rights and input', async () => {
  const P = 'pt_recvRejects/rj_1', db = fakeTx({ [P]: { status: 'pending' } });
  await printerReject(WHO, { requestId: 'req-12345678', op: 'seen', id: 'rj_1' }, deps(db));
  assert.deepEqual([db.store[P + '/status'], db.store[P + '/seenBy'], db.store[P + '/seenAt']], ['seen', WHO, ISO]);
  assert.equal((await printerReject(WHO, { requestId: 'req-12345678', op: 'seen', id: 'rj_1' }, deps(fakeTx({ [P]: { status: 'seen' } })))).repeat, true);
  await assert.rejects(printerReject(WHO, ask(), deps(fakeTx(db0()), { admin: true, vendor: true })), /Only the office/);
  await assert.rejects(printerReject(WHO, ask(), deps(fakeTx(db0()), { tabs: ['flppc'] })), /Challans section/);
  await assert.rejects(printerReject(WHO, recv(), deps(fakeTx(db0()), { tabs: ['flchl'] })), /Only an admin/);
  assert.equal(checkPrinterReject(ask()), '');
  for (const o of [{ op: 'x' }, { code: 'a/b' }, { line: -1 }, { qty: 0 }, { reason: 'x' }, { reason: 'Other', note: ' ' }]) assert.notEqual(checkPrinterReject(ask(o)), '');
  assert.notEqual(checkPrinterReject(recv({ no: '' })), '');
});
