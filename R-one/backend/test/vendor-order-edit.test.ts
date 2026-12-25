import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vendorOrderEdit, checkVoe, clothChallanOf, isFilling, VOE_NO_CHANGE, VOE_NO_DELETE, VOE_MOVED, VOE_FLOW, VOE_GONE } from '../src/erp/actions/vendor-order-edit.ts';
import { VLOG_NO_ACCEPT } from '../src/erp/actions/accept-printer-delivery.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), ME = 'lead@example.test', P = 'pt_vendorOrders/V1/vo1';
const ORDER = { id: 'vo1', orderNo: 'VPO-1', vendorName: 'Made Up Prints', orderType: 'cut', status: 'Placed', service: 'Block print', demandSource: 'bulk', notes: 'first', filler: 'kept', lines: [
  { lineId: 'a', kind: 'cut', sku: 'CPC-01', qty: 10, deliveries: [{ qty: 4, date: '20/12/2026' }], vendorQty: 4, dispatchedQty: 4 },
  { lineId: 'b', kind: 'cut', sku: 'CPC-02', qty: 5, dispatchedQty: 0 },
  { lineId: 'c', kind: 'cut', sku: 'CPC-03', qty: 7, cancelled: true }] };
const START: any = { [P]: ORDER,
  'pt_vendorOrders/V1/clean': { id: 'clean', orderNo: 'VPO-2', orderType: 'cut', status: 'Placed', lines: [{ lineId: 'z', sku: 'CPC-02', qty: 2, flowPart: 'K1|body+K2|ruffle' }] },
  'pt_vendorOrders/V2/run': { id: 'run', orderNo: 'VPO-3', orderType: 'running', status: 'Placed', lines: { x: { lineId: 'r', kind: 'running', meters: 40 } } },
  'pt_salesOrders/s1': { status: 'approved', lines: [{ sku: 'CPC-01', qty: 20 }, { sku: 'CPC-02', qty: 10 }] },
  'pt_masters/vendor': { r0: { code: 'V1', desc: 'Made Up Prints', category: 'Printer' }, r1: { code: 'V2', category: 'Filling' } } };
const go = (db: any, body: any, perms: any = { admin: true }, email = ME) => vendorOrderEdit(email, { requestId: 'req-000001', vendorCode: 'V1', orderId: 'vo1', ...body }, { tx: db.tx, perms: async () => perms, now: () => NOW });
const refused = async (body: any, re: RegExp | string, start: any = START, perms?: any) => { const db = fakeTxDb(start);
  await assert.rejects(go(db, body, perms), (e: Error) => (typeof re === 'string' ? e.message === re : re.test(e.message)) || assert.fail(e.message)); assert.equal(db.writes(), 0); };

test('input that cannot be used is refused in words', () => {
  const x = { requestId: 'req-000001', vendorCode: 'V1', orderId: 'vo1' };
  assert.match(checkVoe(null), /Nothing/); assert.match(checkVoe({ ...x, requestId: 'x', op: 'delete' }), /requestId/); assert.match(checkVoe({ ...x, op: 'burn' }), /What should/);
  assert.match(checkVoe({ ...x, vendorCode: 'a/b', op: 'delete' }), /Which order/); assert.match(checkVoe({ ...x, op: 'cancel', lines: [] }), /Tick the line/);
  assert.match(checkVoe({ ...x, op: 'cancel', lines: [{ i: 0 }, { i: 0 }] }), /wrong/); assert.match(checkVoe({ ...x, op: 'qty', lines: [{ i: 0, qty: -1, was: 1 }] }), /not a quantity/);
  assert.match(checkVoe({ ...x, op: 'never', li: 0 }), /Which delivery/); assert.equal(checkVoe({ ...x, op: 'save', lines: [], notes: '' }), '');
});

test('cancel and restore: only the ticked line changes; every other field stays as read', async () => {
  const db = fakeTxDb(START);
  assert.deepEqual(await go(db, { op: 'cancel', lines: [{ i: 1, id: 'b' }] }), { ok: true, op: 'cancel', orderNo: 'VPO-1', changed: 1, repeat: false });
  const o = db.store[P];
  assert.deepEqual({ ...o, editKeys: undefined, staffUpdatedAt: undefined, staffUpdatedBy: undefined }, { ...ORDER, lines: [ORDER.lines[0], { ...ORDER.lines[1], cancelled: true }, ORDER.lines[2]], editKeys: undefined, staffUpdatedAt: undefined, staffUpdatedBy: undefined });
  assert.deepEqual([o.staffUpdatedAt, o.staffUpdatedBy], [ISO, ME]);
  await go(db, { requestId: 'req-000002', op: 'restore', lines: [{ i: 1, id: 'b' }, { i: 2, id: 'c' }] });
  assert.deepEqual(db.store[P].lines.map((l: any) => !!l.cancelled), [false, false, false]);
});

test('cancel is refused: goods delivered, the last live line, already so, a list that moved', async () => {
  await refused({ op: 'cancel', lines: [{ i: 0, id: 'a' }, { i: 1, id: 'b' }] }, /1 line\(s\) cannot be cancelled — CPC-01: 4 already delivered against it\. Nothing was changed/);
  await refused({ orderId: 'clean', op: 'cancel', lines: [{ i: 0, id: 'z' }] }, /cancel every line/);
  await refused({ op: 'cancel', lines: [{ i: 2, id: 'c' }] }, /already cancelled/); await refused({ op: 'restore', lines: [{ i: 1, id: 'b' }] }, /not cancelled/);
  await refused({ op: 'cancel', lines: [{ i: 1, id: 'other' }] }, VOE_MOVED); await refused({ op: 'cancel', lines: [{ i: 9, id: 'b' }] }, VOE_MOVED);
  await refused({ op: 'cancel', lines: [{ i: 1, id: 'b' }] }, /is cancelled/, { ...START, [P]: { ...ORDER, status: 'Cancelled' } }); await refused({ orderId: 'nope', op: 'delete' }, VOE_GONE);
});

test('quantities: metres on a running order, never below what came, the cap on what is added only', async () => {
  const db = fakeTxDb(START);
  await go(db, { vendorCode: 'V2', orderId: 'run', op: 'qty', lines: [{ i: 0, id: 'r', qty: 55.5, was: 40 }] });
  assert.equal(db.store['pt_vendorOrders/V2/run'].lines[0].meters, 55.5);
  await go(db, { op: 'qty', lines: [{ i: 0, id: 'a', qty: 22, was: 10 }] });          // 20 wanted + 10%: 22 fits exactly
  assert.equal(db.store[P].lines[0].qty, 22);
  await refused({ op: 'qty', lines: [{ i: 0, id: 'a', qty: 23, was: 10 }] }, /^Over the cap: CPC-01/);
  await refused({ op: 'qty', lines: [{ i: 0, id: 'a', qty: 3, was: 10 }] }, /4 already delivered, cannot be set to 3/);
  await refused({ op: 'qty', lines: [{ i: 0, id: 'a', qty: 12, was: 9 }] }, VOE_MOVED); await refused({ op: 'qty', lines: [{ i: 0, id: 'a', qty: 10, was: 10 }] }, 'Nothing changed.');
  await refused({ op: 'qty', lines: [{ i: 0, id: 'a', qty: 12, was: 10 }] }, /^Over the cap: CPC-01: approved demand 0/, { ...START, 'pt_salesOrders/s1': { ...START['pt_salesOrders/s1'], orderDate: '2026-10-10' } });   // the Production flow's order
  const stitch = fakeTxDb({ ...START, [P]: { ...ORDER, service: 'Stitching' } });       // no printing, no cap
  await go(stitch, { op: 'qty', lines: [{ i: 0, id: 'a', qty: 500, was: 10 }] }); assert.equal(stitch.store[P].lines[0].qty, 500);
});

test('the dialog: every line says if it is cancelled, notes are written, a filler only on a filling order', async () => {
  const db = fakeTxDb(START), save = { op: 'save', cancelled: [1], lines: [{ i: 0, id: 'a', qty: 11 }, { i: 2, id: 'c', qty: 7 }], notes: ' new ', filler: 'Fibre' };
  await go(db, save); const o = db.store[P];
  assert.deepEqual([o.lines.map((l: any) => l.cancelled), o.lines[0].qty, o.notes, o.filler], [[false, true, false], 11, 'new', 'kept']);
  const F = fakeTxDb({ ...START, [P]: { ...ORDER, service: 'Filling' } }); await go(F, save); assert.equal(F.store[P].filler, 'Fibre');
  await go(F, { ...save, requestId: 'req-000009', filler: '' }); assert.equal('filler' in F.store[P], false);
  await refused({ ...save, cancelled: [0, 1] }, /CPC-01: 4 already delivered/); await refused({ op: 'save', cancelled: [0], lines: [], orderId: 'clean', notes: '' }, /Every line is cancelled/);
  assert.deepEqual([isFilling({}, 'Filling'), isFilling({ service: 'Block print' }, 'Filling'), isFilling({ service: ' FILLING ' }, 'Printer'), isFilling({}, 'Printer')], [true, false, true, false]);
});

test('"Didn\'t arrive" and back: the claim stops counting, the totals are counted again; an acceptance made meanwhile is never thrown away', async () => {
  const start = { ...START, [P]: { ...ORDER, lines: [{ ...ORDER.lines[0], deliveries: [{ qty: 4 }, { qty: 2 }, { qty: 3, date: '21/12/2026', ok: { qty: 3 } }] }] } }, CLERK = { vlogAccept: true };
  await refused({ op: 'never', li: 0, di: 2, id: 'a' }, VOE_MOVED, start, CLERK);
  await refused({ op: 'never', li: 0, di: 0, id: 'a', qty: 5, date: '' }, VOE_MOVED, start, CLERK); await refused({ op: 'arrived', li: 0, di: 2, id: 'a', qty: 3, date: '20/12/2026' }, VOE_MOVED, start, CLERK);
  assert.match(checkVoe({ requestId: 'req-000001', vendorCode: 'V1', orderId: 'vo1', op: 'never', li: 0, di: 0, qty: '4' }), /quantity or day/);
  start[P].lines[0].deliveries.pop(); const db = fakeTxDb(start);
  await go(db, { op: 'never', li: 0, di: 0, id: 'a', qty: 4, date: '', note: 'x'.repeat(300) }, CLERK);
  const l = db.store[P].lines[0]; assert.deepEqual([l.deliveries[0], l.vendorQty, l.dispatchedQty], [{ qty: 4, no: { by: ME, at: ISO, note: 'x'.repeat(200) } }, 2, 2]);
  await go(db, { requestId: 'req-000002', op: 'arrived', li: 0, di: 0, id: 'a' }, CLERK);
  assert.deepEqual([db.store[P].lines[0].deliveries[0], db.store[P].lines[0].vendorQty], [{ qty: 4 }, 6]);
  await refused({ op: 'never', li: 0, di: 7, id: 'a' }, /no longer there/); await refused({ op: 'never', li: 0, di: 0, id: 'q' }, VOE_MOVED);
  await refused({ op: 'never', li: 0, di: 0, id: 'a', orderId: 'vpo_flow_1' }, VOE_FLOW);
});

test('delete: only while nothing moved, with a copy in the recycle bin first', async () => {
  const db = fakeTxDb(START); await go(db, { orderId: 'clean', op: 'delete' });
  assert.equal(db.store['pt_vendorOrders/V1/clean'], undefined);
  const bin = Object.entries<any>(db.store).filter(([k]) => k.startsWith('pt_trash/')); assert.equal(bin.length, 1); assert.deepEqual([bin[0][1].path, bin[0][1].value], ['pt_vendorOrders/V1/clean', START['pt_vendorOrders/V1/clean']]);
  await refused({ op: 'delete' }, /VPO-1 cannot be deleted: 1 delivery\(ies\) are recorded against it\. Cancel it instead/);
  const C = START['pt_vendorOrders/V1/clean'], del = { orderId: 'clean', op: 'delete' }, w = (o: any, more = {}) => ({ ...START, 'pt_vendorOrders/V1/clean': { ...C, ...o }, ...more });
  await refused(del, /goods as sent/, w({ vSent: { a: { removed: true }, b: { qty: 1 } } })); await refused(del, /rejected/, w({ vRej: { a: { qty: 1 } } })); await refused(del, /challan RFD-9/, w({ flowProg: { given: 2, challans: [{ no: 'RFD-9' }] } }));
  await refused(del, /challan RFD-1/, w({}, { 'pt_flowChallans/c1': { no: 'RFD-1', lines: [{ key: 'K1' }] } }));
});

test('which challan took cloth: cancelled, moved and embroidery ones do not count; a ruffle is its own key', () => {
  const o = { lines: [{ flowPart: 'K1|body+K2|ruffle' }, { flowKey: 'K3' }] }, on = (c: any) => clothChallanOf(o, { c: { no: 'N', ...c } });
  assert.deepEqual([on({ lines: [{ key: 'K1' }] }), on({ lines: [{ key: 'K3' }] }), on({ lines: [{ key: 'K2' }] }), on({ lines: [{ key: 'K2', ruffleOnly: true }] })], ['N', 'N', '', 'N']);
  assert.deepEqual([on({ cancelled: { at: 1 }, lines: [{ key: 'K1' }] }), on({ kind: 'emb', lines: [{ key: 'K1' }] }), on({ moved: { K1: { to: 'x' } }, lines: [{ key: 'K1' }] }), clothChallanOf(o, null)], ['', '', '', '']);
});

test('rights: as the page has them', async () => {
  const c = { op: 'cancel', lines: [{ i: 1, id: 'b' }] };
  for (const p of [null, {}, { vlogAccept: true }, { admin: true, vendor: true }]) { await refused(c, VOE_NO_CHANGE, START, p); await refused({ op: 'delete' }, VOE_NO_DELETE, START, p); }
  for (const p of [null, {}, { vlogAccept: true, vendor: true }]) await refused({ op: 'never', li: 0, di: 0, id: 'a' }, VLOG_NO_ACCEPT, START, p);
});

test('the same request again writes nothing, also after somebody else\'s change; a lost compare-and-set saves nothing', async () => {
  const db = fakeTxDb(START), c = { op: 'cancel', lines: [{ i: 1, id: 'b' }] };
  await go(db, c); await go(db, { requestId: 'req-000002', op: 'restore', lines: [{ i: 1, id: 'b' }] }); const n = db.writes();
  assert.equal((await go(db, c)).repeat, true); assert.equal(db.writes(), n); assert.equal(db.store[P].lines[1].cancelled, false);
  for (let i = 0; i < 12; i++) await go(db, { requestId: 'req-1' + String(i).padStart(5, '0'), op: i % 2 ? 'restore' : 'cancel', lines: [{ i: 1, id: 'b' }] });
  assert.equal(db.store[P].editKeys.length, 10);
  const lost = fakeTxDb(START, { casChanged: true }); await assert.rejects(go(lost, c), /changed by someone else/); assert.equal(lost.commits(), 0);
  await assert.rejects(go(lost, { orderId: 'clean', op: 'delete' }), /nothing was deleted|changed by someone else/); assert.equal(lost.commits(), 0);
});

test('every act can be tried without saving', async () => {
  for (const [body, n] of [[{ op: 'cancel', lines: [{ i: 1, id: 'b' }] }, 1], [{ op: 'qty', lines: [{ i: 0, id: 'a', qty: 12, was: 10 }] }, 1], [{ op: 'save', cancelled: [2], lines: [], notes: 'n' }, 1], [{ op: 'never', li: 0, di: 0, id: 'a' }, 1], [{ orderId: 'clean', op: 'delete' }, 2]] as any[]) {
    const db = fakeTxDb(START), dry = new DryRun((work, email) => db.tx(async sql => work({ query: async (t: string, p: any[]) => (/statement_timeout/.test(t) ? [{}] : sql.query(t, p)) } as any), email));
    await go({ tx: dry.tx }, body); assert.equal(dry.changes.length, n, body.op); assert.equal(db.writes(), 0);
  }
});
