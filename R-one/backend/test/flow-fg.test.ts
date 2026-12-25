import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowFinishedGoods, checkFlowFg, fgWaiting, rejectParts, NO_FG_RIGHT } from '../src/erp/actions/flow-fg.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T20:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test', K = 'PO-1__S1';   // 26 Dec in India
const LINE = { qty: 100, pressed: 0 };
const deps = (db: any, o: any = {}) => ({ tx: db.tx, perms: async () => o.perms || { tabs: ['fgi'] }, now: () => NOW, lineOf: 'lineOf' in o ? o.lineOf : async () => LINE,
  recvOrderCheck: 'chk' in o ? o.chk : async () => ({}), skuOf: async () => ({ articleType: 'Cushion', subtype: 'Plain', color: 'Red', size: '18', brand: 'CPC' }) });
const ask = (o: any = {}) => ({ requestId: 'req-12345678', op: 'accept', lines: [{ key: K, orderNo: 'PO-1', sku: 'S1', pcs: 30 }], ...o }) as any;
const n = (pcs: number, o: any = {}) => ask({ lines: [{ key: K, orderNo: 'PO-1', sku: 'S1', pcs }], ...o });
/* QC passed 25 + 20 − 5, 8 in the store, 2 cleared: 30 wait */
const base = { ['pt_ppc/' + K]: { route: 'inhouse' },
  'pt_qcChecks/q1': { orderNo: 'PO-1', sku: 'S1', ok: 25, baseId: 'b1', addedAt: '2026-12-20' }, 'pt_qcChecks/q2': { orderNo: 'PO-1', sku: 'S1', ok: 20, baseId: 'b2', addedAt: '2026-12-22' }, 'pt_qcChecks/q3': { orderNo: 'PO-1', sku: 'S1', ok: -5, baseId: 'b2', addedAt: '2026-12-21' },
  'pt_qcChecks/q4': { orderNo: 'PO-2', sku: 'S1', ok: 50 },
  'pt_fgiLedger/f1': { txnType: 'RECEIVE', orderNo: 'PO-1', sku: 'S1', qty: 8 }, 'pt_fgiLedger/f2': { txnType: 'TRANSFER_IN', orderNo: 'PO-1', sku: 'S1', qty: 9 }, 'pt_flowFgSend/s1': { orderNo: 'PO-1', sku: 'S1', pcs: 2, status: 'cleared' } };
const news = (db: any, was: object) => Object.fromEntries(Object.entries(db.store).filter(([k]) => !(k in was))) as Record<string, any>;

test('accept: the stock row and the log, in the page shape; a repeat writes nothing', async () => {
  const db = fakeTx(base);
  assert.equal((await flowFinishedGoods(WHO, n(30, { note: 'box 4' }), deps(db))).repeat, false);
  const w = news(db, base), fg = Object.values(w).find(v => v.txnType), log = Object.values(w).find(v => v.status);
  assert.deepEqual({ ...fg, _id: '' }, { _id: '', txnType: 'RECEIVE', sku: 'S1', qty: 30, date: '26/12/2026', reason: '', orderNo: 'PO-1', orderSource: 'console', receivedFrom: 'QC (Production flow)', remarks: 'Accepted from QC — box 4', createdAt: ISO, createdBy: WHO });
  assert.deepEqual(log, { orderNo: 'PO-1', sku: 'S1', at: ISO, by: WHO, pcs: 30, status: 'accepted', note: 'box 4', fgId: fg._id });
  assert.equal((await flowFinishedGoods(WHO, n(30), deps(db))).repeat, true);
  assert.equal(db.saves(), 1);
});

test('more than waits is refused; over the order is flagged; the order check can refuse', async () => {
  await assert.rejects(flowFinishedGoods(WHO, n(31), deps(fakeTx(base))), /only 30 passed QC/);
  const db = fakeTx(base);
  await flowFinishedGoods(WHO, n(5), deps(db, { chk: async () => ({ needOver: true, err: 'x', overQty: 3, overOrdered: 100 }) }));
  const fg = Object.values(news(db, base)).find(v => v.txnType);
  assert.deepEqual([fg.overQty, fg.overOrdered, fg.overStatus, fg.overReason], [3, 100, 'open', 'passed QC (Production flow)']);
  await assert.rejects(flowFinishedGoods(WHO, n(5), deps(fakeTx(base), { chk: async () => ({ err: 'no such order' }) })), /Not accepted: no such order/);
});

test('reject: taken back from the newest passes, the log says why', async () => {
  const db = fakeTx(base);
  await flowFinishedGoods(WHO, n(20, { op: 'reject', why: 'stain' }), deps(db));
  const w = Object.values(news(db, base)), rows = w.filter(v => v.fgReject);
  assert.deepEqual(rows.map(r => [r.baseId, r.checked, r.ok, r.fgReject]), [['b2', -15, -15, 15], ['b1', -5, -5, 5]]);
  assert.deepEqual([rows[0].date, rows[0].checkedBy, rows[0].articleType, rows[0].brand, rows[0].remarks], ['26/12/2026, 01:30', 'Finished Goods', 'Cushion', 'CPC', 'Rejected by Finished Goods: stain']);
  assert.deepEqual(w.filter(v => v.status).map(v => [v.pcs, v.status, v.why]), [[20, 'rejected', 'stain']]);
  assert.deepEqual(rejectParts([{ ok: 3, baseId: 'b' }, { ok: 9 }], 5), [['b', 3], ['', 2]]);
});

test('clear: the figure must be what waits now, all lines or none', async () => {
  const db = fakeTx(base);
  await flowFinishedGoods(WHO, n(30, { op: 'clear', why: 'fresh start' }), deps(db));
  assert.deepEqual(Object.values(news(db, base)).map(v => [v.pcs, v.status, v.why]), [[30, 'cleared', 'fresh start']]);
  await assert.rejects(flowFinishedGoods(WHO, n(29, { op: 'clear', why: 'x' }), deps(fakeTx(base))), /30 are waiting now, not 29/);
  const two = ask({ op: 'clear', why: 'x', lines: [{ key: K, orderNo: 'PO-1', sku: 'S1', pcs: 30 }, { key: 'PO-1__S2', orderNo: 'PO-1', sku: 'S2', pcs: 1 }] }), db2 = fakeTx(base);
  await assert.rejects(flowFinishedGoods(WHO, two, deps(db2)), /not on the "From QC/);
  assert.equal(db2.commits(), 0);
});

test('how many wait: never more than ordered, handed over = none, checks that name no order only widen it', () => {
  const q = (ok: number, orderNo = 'PO-1') => ({ orderNo, sku: 's1', ok });
  assert.deepEqual(fgWaiting(LINE, 'PO-1', 'S1', [q(150)], [], []), [100, 100]);
  assert.deepEqual(fgWaiting({ qty: 100, pressed: 40 }, 'PO-1', 'S1', [q(10)], [], []), [40, 40]);
  assert.deepEqual(fgWaiting({ qty: 100, handedAt: 'x' }, 'PO-1', 'S1', [q(50)], [], []), [0, 0]);
  assert.deepEqual(fgWaiting(LINE, 'PO-1', 'S1', [q(10), q(7, '')], [], []), [10, 17]);
});

test('rights, missing look-ups and input', async () => {
  for (const p of [{ tabs: ['qc'] }, { admin: true, vendor: true }]) await assert.rejects(flowFinishedGoods(WHO, n(1), deps(fakeTx(base), { perms: p })), { message: NO_FG_RIGHT });
  await assert.rejects(flowFinishedGoods(WHO, n(1), deps(fakeTx(base), { lineOf: undefined })), /not on this server yet/);
  await assert.rejects(flowFinishedGoods(WHO, n(1), deps(fakeTx(base), { chk: undefined })), /not on this server yet/);
  assert.equal(checkFlowFg(ask()), '');
  for (const o of [{ op: 'x' }, { lines: [] }, { op: 'reject' }, { op: 'clear', why: ' ' }, { lines: [{ key: 'z', orderNo: 'PO-1', sku: 'S1', pcs: 1 }] }]) assert.notEqual(checkFlowFg(ask(o)), '');
  assert.notEqual(checkFlowFg(n(1.5)), '');
});
