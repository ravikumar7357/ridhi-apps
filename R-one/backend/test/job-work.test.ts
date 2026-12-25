import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiveJobWork, editJobWork, deleteJobWork, issueJobWork, NO_SCREEN, NO_DELETE } from '../src/erp/actions/job-work.ts';
import { jobWorkDeps } from '../src/erp/actions/job-work-deps.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z');           // 09/12/2026 11:30 in India
const rid = 'req-12345678';
const row = (o: any = {}) => ({ id: 'bd_1', empType: 'Company Contractor', empName: 'Asha', sku: 'BS-K-RED', orderNo: 'ORD1', articleType: 'Bedsheet', articleSubtype: 'Flat', color: 'Red', size: 'K',
  issuePieces: 10, receivedPieces: 0, rejectionPieces: 0, pendingPieces: 10, issueDate: '01/12/2026, 10:15', receivingDate: '', frozen: false, ...o });
const EMP = [['Company Contractor', 'Asha', 'Stitching', ''], ['External Contractor', 'Ravi', 'Cutting', '']];
const base = (extra: any = {}) => ({ pt_empList: EMP, 'pt_baseData/bd_1': row(), ...extra });
const deps = (db: ReturnType<typeof fakeTxDb>, perms: any = { tabs: ['pbase'] }, more: any = {}) =>
  ({ tx: db.tx as any, perms: async () => perms, now: () => NOW, ...jobWorkDeps('x@x.com', () => NOW), ...more });
const adm = { admin: true };

test('receive: a receipt is dated and carries the request; pending falls; the row freezes with a receiving date when nothing is left', async () => {
  const db = fakeTxDb(base());
  const a = await receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'receive', pieces: 4 }, deps(db));
  assert.deepEqual([a.row.receivedPieces, a.row.pendingPieces, a.row.frozen, a.row.receipts[0].at, a.row.receipts[0].qty], [4, 6, false, '09/12/2026, 11:30', 4]);
  const b = await receiveJobWork('m@x.com', { requestId: 'req-87654321', id: 'bd_1', op: 'receive', pieces: 6 }, deps(db));
  assert.deepEqual([b.row.pendingPieces, b.row.frozen, b.row.receivingDate, b.row.receipts.length], [0, true, '09/12/2026, 11:30', 2]);
  await assert.rejects(receiveJobWork('m@x.com', { requestId: 'req-00000003', id: 'bd_1', op: 'receive', pieces: 1 }, deps(db)), /more than the 10 issued/);
});

test('receive: the same request twice adds once', async () => {
  const db = fakeTxDb(base());
  await receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'receive', pieces: 3 }, deps(db));
  const again = await receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'receive', pieces: 3 }, deps(db));
  assert.deepEqual([again.repeat, db.store['pt_baseData/bd_1'].receivedPieces], [true, 3]);
});

test('reject: needs a reason for new pieces, logs it, stays within issued; the same figure again is a repeat', async () => {
  const db = fakeTxDb(base());
  await assert.rejects(receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'reject', pieces: 2 }, deps(db)), /Pick why the 2 piece/);
  await assert.rejects(receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'reject', pieces: 2, rejWhy: 'Other' }, deps(db)), /"Other" needs one/);
  const ok = await receiveJobWork('m@x.com', { requestId: rid, id: 'bd_1', op: 'reject', pieces: 2, rejWhy: 'Stain' }, deps(db));
  assert.deepEqual([ok.row.rejectionPieces, ok.row.pendingPieces, Object.values<any>(ok.row.rejections)[0].why, Object.values<any>(ok.row.rejections)[0].by], [2, 8, 'Stain', 'm@x.com']);
  await assert.rejects(receiveJobWork('m@x.com', { requestId: 'req-00000009', id: 'bd_1', op: 'reject', pieces: 11, rejWhy: 'Stain' }, deps(db)), /more than the 10 issued/);
  assert.equal((await receiveJobWork('m@x.com', { requestId: 'req-0000000a', id: 'bd_1', op: 'reject', pieces: 2 }, deps(db))).repeat, true);
});

/* one Save of the page's Receive box: pieces back and the new rejected count together */
const both = (o: any = {}) => ({ requestId: rid, id: 'bd_1', op: 'both' as const, ...o });

test('both: pieces back and rejects in one write, under the page\'s rejection id, on the day and time the page stamps', async () => {
  const db = fakeTxDb(base());
  const x = both({ pieces: 8, rejected: 2, rejWhy: 'Stain', rejId: 'rej_mj2k4x9aq7w3', date: '2026-12-08', time: '09:05' });
  const a = await receiveJobWork('m@x.com', x, deps(db));
  assert.deepEqual([a.row.receivedPieces, a.row.rejectionPieces, a.row.pendingPieces, a.row.frozen, a.row.receivingDate, a.row.receipts[0].at, a.row.rejections.rej_mj2k4x9aq7w3.pcs],
    [8, 2, 0, true, '08/12/2026, 09:05', '08/12/2026, 09:05', 2]);
  assert.equal(db.writes(), 1);
  assert.equal((await receiveJobWork('m@x.com', x, deps(db))).repeat, true);
  assert.equal(db.writes(), 1);
});

test('both: one of the two alone; neither is refused; the sums and the reason are checked as for each alone; nothing half saved', async () => {
  const db = fakeTxDb(base({ 'pt_baseData/bd_1': row({ receivedPieces: 4, rejectionPieces: 2, pendingPieces: 4, rejections: { rej_old1: { at: '2026-12-02T05:00:00.000Z', pcs: 2, why: 'Stain', by: 'm@x.com' } } }) }));
  for (const [x, why] of [[{}, /Type the pieces that came back/], [{ pieces: 5 }, /Cannot add 5 — received 9 plus rejected 2/], [{ pieces: 3, rejected: 4, rejWhy: 'Stain' }, /Received 7 plus rejected 4/],
    [{ pieces: 1, rejected: 3 }, /Pick why the 1 piece/], [{ pieces: -1 }, /how many pieces came back/], [{ rejected: -1 }, /cannot be negative/], [{ pieces: 1.5 }, /whole pieces/],
    [{ pieces: 1, date: '2026-12-10' }, /in the future/], [{ pieces: 1, date: '2026-09-01' }, /ask an admin/], [{ pieces: 1, time: '25:00' }, /must look like/], [{ pieces: 1, rejId: 'x' }, /rejection id/]] as [any, RegExp][])
    await assert.rejects(receiveJobWork('m@x.com', both(x), deps(db)), why);
  assert.equal(db.writes(), 0);
  assert.equal((await receiveJobWork('m@x.com', both({ pieces: 0, rejected: 2 }), deps(db))).repeat, true);
  const less = await receiveJobWork('m@x.com', both({ rejected: 1 }), deps(db));      // one taken back: the newest line of the log goes down, no reason asked
  assert.deepEqual([less.row.rejectionPieces, less.row.pendingPieces, less.row.receivedPieces, less.row.rejections.rej_old1.pcs, less.row.receipts], [1, 5, 4, 1, undefined]);
  // the last pieces back while a reject is taken back: one is still out, so the entry stays open and has no receiving date
  const open = await receiveJobWork('m@x.com', both({ requestId: 'req-22222222', pieces: 5, rejected: 0 }), deps(db));
  assert.deepEqual([open.row.pendingPieces, open.row.frozen, open.row.receivingDate], [1, false, '']);
  const old = await receiveJobWork('a@x.com', both({ requestId: 'req-33333333', pieces: 1, date: '2026-09-01' }), deps(db, adm));     // an admin enters an older day
  assert.match(old.row.receivingDate, /^01\/09\/2026, 11:30$/);
});

test('receive: a completed entry takes nothing more, wherever it lives; the right to edit entries is enough, as in the Order Console', async () => {
  const db = doneDb({ rejectionPieces: 0 });
  await assert.rejects(receiveJobWork('a@x.com', both({ pieces: 1 }), deps(db, adm)), /not open any more/);
  await assert.rejects(receiveJobWork('a@x.com', both({ pieces: 1, doneDay: '2026-12-05' }), deps(db, adm)), /more than the 10 issued/);
  const rej = doneDb({ receivedPieces: 8, rejectionPieces: 2 });
  await assert.rejects(receiveJobWork('a@x.com', { requestId: rid, id: 'bd_1', op: 'reject', pieces: 1, doneDay: '2026-12-05' }, deps(rej, adm)), /already complete/);
  assert.equal(db.writes() + rej.writes(), 0);
  const ok = fakeTxDb(base());
  assert.equal((await receiveJobWork('e@x.com', both({ pieces: 1 }), deps(ok, { prodEdit: true }))).row.receivedPieces, 1);
  await assert.rejects(receiveJobWork('v@x.com', both({ pieces: 1 }), deps(ok, { prodEdit: true, vendor: true })), new RegExp(NO_SCREEN));
  await assert.rejects(receiveJobWork('a@x.com', both({ pieces: 1 }), deps(fakeTxDb(base(), { casChanged: true }), adm)), /changed by someone else/);
});

test('receive: the Job Work screen or an admin; never a vendor; a gone or completed entry is said so', async () => {
  const db = fakeTxDb(base());
  for (const bad of [{ tabs: ['hr'] }, {}, { vendor: true, tabs: ['pbase'] }, null]) await assert.rejects(receiveJobWork('h@x.com', { requestId: rid, id: 'bd_1', op: 'receive', pieces: 1 }, deps(db, bad)), new RegExp(NO_SCREEN));
  await assert.rejects(receiveJobWork('a@x.com', { requestId: rid, id: 'bd_gone', op: 'receive', pieces: 1 }, deps(db, adm)), /not open any more/);
  await assert.rejects(receiveJobWork('a@x.com', { requestId: rid, id: 'bd_1', op: 'receive', pieces: 1.5 }, deps(db, adm)), /whole pieces/);
  assert.equal(db.writes(), 0);
});

test('edit: the page\'s checks; QC\'s pieces stay; more received through edit is a receipt; the SKU and dates are an admin\'s', async () => {
  const db = fakeTxDb(base({ 'pt_qcChecks/q1': { baseId: 'bd_1', checked: 3 } }));
  const ed = { tabs: ['pbase'], prodEdit: true };
  await assert.rejects(editJobWork('e@x.com', { requestId: rid, id: 'bd_1', change: { receivedPieces: 2 } }, deps(db, ed)), /QC has already taken 3 piece/);
  const ok = await editJobWork('e@x.com', { requestId: rid, id: 'bd_1', change: { receivedPieces: 5, remarks: ' ok ' } }, deps(db, ed));
  assert.deepEqual([ok.row.receivedPieces, ok.row.pendingPieces, ok.row.remarks, ok.row.editedBy, ok.row.receipts[0].via, ok.row.receipts[0].qty], [5, 5, 'ok', 'e@x.com', 'edit', 5]);
  await assert.rejects(editJobWork('e@x.com', { requestId: rid, id: 'bd_1', change: { issueDate: '2026-12-01' } }, deps(db, ed)), /admin only/);
  await assert.rejects(editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { receivedPieces: 8, rejectionPieces: 3, rejWhy: 'Stain' } }, deps(db, adm)), /more than the 10 issued/);
  await assert.rejects(editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { empName: 'Nobody' } }, deps(db, adm)), /not on the Company Contractor list/);
  await assert.rejects(editJobWork('x@x.com', { requestId: rid, id: 'bd_1', change: { remarks: 'x' } }, deps(db, { tabs: ['pbase'] })), /Can edit production entries/);
});

test('edit: raising issued on an order line, or changing the SKU, is refused until the lookups exist; lowering issued is fine', async () => {
  const db = fakeTxDb(base());
  await assert.rejects(editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { issuePieces: 12 } }, deps(db, adm)), /cap cannot be checked on this server yet/);
  await assert.rejects(editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { sku: 'BS-K-BLUE' } }, deps(db, adm)), /changed SKU cannot be checked/);
  const low = await editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { issuePieces: 8 } }, deps(db, adm));
  assert.deepEqual([low.row.issuePieces, low.row.pendingPieces], [8, 8]);
  await assert.rejects(editJobWork('a@x.com', { requestId: 'req-00000005', id: 'bd_1', change: { issuePieces: 9 } },
    deps(db, adm, { orderCapErr: async () => 'Order ORD1 · BS-K-RED: at most 0 more allowed.' })), /at most 0 more allowed/);
  const okCap = await editJobWork('a@x.com', { requestId: 'req-00000006', id: 'bd_1', change: { issuePieces: 9 } }, deps(db, adm, { orderCapErr: async () => '' }));
  assert.equal(okCap.row.issuePieces, 9);
});

/* a completed entry lives at pt_baseDone/<day>/<id>; the page names the day, and the day's version must move with every write */
const DONE = 'pt_baseDone/2026-12-05/bd_1', VER = 'pt_baseDone/_ver/2026-12-05';
const doneDb = (o: any = {}, opt: any = {}) => fakeTxDb({ pt_empList: EMP, [DONE]: row({ receivedPieces: 10, pendingPieces: 0, frozen: true, receivingDate: '05/12/2026, 17:00', ...o }), [VER]: 5, 'pt_accLedger/acc_auto_bd_1': { qty: 5 } }, opt);

test('edit: a completed entry is changed where it lives, and its day gets a new version; without its day it is "not open any more"', async () => {
  const db = doneDb(), x = { requestId: rid, id: 'bd_1', change: { receivedPieces: 9, rejectionPieces: 1, rejWhy: 'Stain' }, rejId: 'rej_mj2k4x9aq7w3' };
  await assert.rejects(editJobWork('a@x.com', x, deps(db, adm)), /not open any more/);
  await editJobWork('a@x.com', { ...x, doneDay: '2026-12-05' }, deps(db, adm));
  assert.deepEqual([db.store[DONE].receivedPieces, db.store[DONE].rejections.rej_mj2k4x9aq7w3.pcs, db.store[VER], 'pt_baseData/bd_1' in db.store], [9, 1, NOW, false]);
  await assert.rejects(editJobWork('a@x.com', { ...x, doneDay: '5 Dec' }, deps(db, adm)), /must look like/);
});

test('edit: a karigar who is no longer on the employee list stops no other change; a new name must be on it', async () => {
  const db = fakeTxDb(base({ 'pt_baseData/bd_1': row({ empName: 'Left Person' }) }));
  const ok = await editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { empName: 'Left Person', empType: 'Company Contractor', remarks: 'late' } }, deps(db, adm));
  assert.deepEqual([ok.row.empName, ok.row.remarks], ['Left Person', 'late']);
  await assert.rejects(editJobWork('a@x.com', { requestId: rid, id: 'bd_1', change: { empName: 'Asha', empType: 'External Contractor' } }, deps(db, adm)), /not on the External Contractor list/);
});

test('delete: a completed entry goes from where it lives, with its stock line; its day gets a new version', async () => {
  const db = doneDb();
  await assert.rejects(deleteJobWork('a@x.com', { requestId: rid, id: 'bd_1' }, deps(db, adm)), /not open any more/);
  await deleteJobWork('a@x.com', { requestId: rid, id: 'bd_1', doneDay: '2026-12-05' }, deps(db, adm));
  assert.deepEqual([DONE in db.store, 'pt_accLedger/acc_auto_bd_1' in db.store, db.store[VER]], [false, false, NOW]);
  assert.ok(Object.entries(db.store).some(([k, v]) => k.startsWith('pt_trash/') && v.path === DONE));      // the recycle copy names its real place
});

test('delete: admin only; QC\'s pieces block it; a recycle copy is kept; the zipper and ruffle lines go with it', async () => {
  const db = fakeTxDb(base({ 'pt_accLedger/acc_auto_bd_1': { qty: 5 }, 'pt_fabInvLedger/fab_ruf_bd_1': { qty: 2 }, 'pt_accLedger/other': { qty: 1 } }));
  await assert.rejects(deleteJobWork('e@x.com', { requestId: rid, id: 'bd_1' }, deps(db, { prodEdit: true })), new RegExp(NO_DELETE));
  const qc = fakeTxDb(base({ 'pt_qcChecks/q1': { baseId: 'bd_1', checked: 1 } }));
  await assert.rejects(deleteJobWork('a@x.com', { requestId: rid, id: 'bd_1' }, deps(qc, adm)), /QC has already taken 1 piece/);
  await deleteJobWork('a@x.com', { requestId: rid, id: 'bd_1' }, deps(db, adm));
  assert.deepEqual(['pt_baseData/bd_1', 'pt_accLedger/acc_auto_bd_1', 'pt_fabInvLedger/fab_ruf_bd_1'].map(k => k in db.store), [false, false, false]);
  assert.equal('pt_accLedger/other' in db.store, true);
  const bin = Object.entries(db.store).filter(([k]) => k.startsWith('pt_trash/'));
  assert.deepEqual([bin.length, (bin[0][1] as any).path, (bin[0][1] as any).value.id], [1, 'pt_baseData/bd_1', 'bd_1']);
});

const MASTER = { articleType: 'Bedsheet', subtype: 'Flat', color: 'Red', size: 'K' };
const issueIn = (o: any = {}) => ({ requestId: rid, empType: 'Company Contractor', empName: 'asha', sku: 'bs-k-red', orderNo: 'ORD1', pieces: 5, ...o });
const ready = { skuOf: async () => ({ ...MASTER }), orderCapErr: async () => '' };

test('issue: refused until the master and the order cap can be read on the server', async () => {
  const db = fakeTxDb({ pt_empList: EMP });
  await assert.rejects(issueJobWork('m@x.com', issueIn(), deps(db)), /master database cannot be read/);
  await assert.rejects(issueJobWork('m@x.com', issueIn(), deps(db, undefined, { skuOf: ready.skuOf })), /order's limits cannot be checked/);
  assert.equal(db.writes(), 0);
});

test('issue: the row is the page\'s, taken from the master and the employee list; the same request twice makes one entry', async () => {
  const db = fakeTxDb({ pt_empList: EMP });
  const a = await issueJobWork('m@x.com', issueIn({ remarks: ' hi ' }), deps(db, undefined, ready));
  const r = a.row;
  assert.deepEqual([r.empName, r.sku, r.articleSubtype, r.issuePieces, r.pendingPieces, r.issueDate, r.remarks, r.frozen, r.addedBy], ['Asha', 'BS-K-RED', 'Flat', 5, 5, '09/12/2026, 11:30', 'hi', false, 'm@x.com']);
  const b = await issueJobWork('m@x.com', issueIn(), deps(db, undefined, ready));
  assert.deepEqual([b.repeat, Object.keys(db.store).filter(k => k.startsWith('pt_baseData/')).length], [true, 1]);
});

test('issue: employee, date window, pieces, order cap and a twin within two minutes', async () => {
  const db = fakeTxDb({ pt_empList: EMP });
  await assert.rejects(issueJobWork('m@x.com', issueIn({ empName: 'Nobody' }), deps(db, undefined, ready)), /not on the Company Contractor list/);
  await assert.rejects(issueJobWork('m@x.com', issueIn({ date: '2026-12-10' }), deps(db, undefined, ready)), /in the future/);
  await assert.rejects(issueJobWork('m@x.com', issueIn({ date: '2026-09-01' }), deps(db, undefined, ready)), /more than 60 days back/);
  await assert.rejects(issueJobWork('m@x.com', issueIn({ pieces: 2.5 }), deps(db, undefined, ready)), /whole pieces/);
  await assert.rejects(issueJobWork('m@x.com', issueIn(), deps(db, undefined, { ...ready, orderCapErr: async () => 'Order ORD1 · BS-K-RED: ordered 5 pcs, already issued 5 pcs — at most 0 more allowed. Entry blocked.' })), /^Error: Not saved — Order ORD1/);
  await issueJobWork('m@x.com', issueIn(), deps(db, undefined, ready));
  await assert.rejects(issueJobWork('m@x.com', issueIn({ requestId: 'req-87654321' }), deps(db, undefined, ready)), /SECOND, identical issue/);
  const second = await issueJobWork('m@x.com', issueIn({ requestId: 'req-87654321', again: true }), deps(db, undefined, ready));
  assert.equal(second.repeat, false);
  await assert.rejects(issueJobWork('x@x.com', issueIn(), deps(db, { tabs: ['hr'] }, ready)), new RegExp(NO_SCREEN));
});

const DRAFT = 'bd_1765260000000_ab12cd';
test('issue: under the page\'s draft id, at its time of day; sent again it is one entry; the id of another issue is refused', async () => {
  const db = fakeTxDb({ pt_empList: EMP }), x = issueIn({ id: DRAFT, date: '2026-12-08', time: '18:40' });
  const a = await issueJobWork('m@x.com', x, deps(db, undefined, ready));
  assert.deepEqual([a.id, a.row.issueDate], [DRAFT, '08/12/2026, 18:40']);
  assert.equal((await issueJobWork('m@x.com', { ...x, requestId: 'req-99999999' }, deps(db, undefined, ready))).repeat, true);
  await assert.rejects(issueJobWork('m@x.com', { ...x, requestId: 'req-99999999', pieces: 6 }, deps(db, undefined, ready)), /Another entry is already saved under this id/);
  assert.equal(db.writes(), 1);
  await assert.rejects(issueJobWork('m@x.com', issueIn({ id: 'bd_1/x' }), deps(db, undefined, ready)), /id looks wrong/);
});

test('issue: more than 60 days back is an admin\'s; ahead is nobody\'s', async () => {
  const db = fakeTxDb({ pt_empList: EMP });
  assert.match((await issueJobWork('a@x.com', issueIn({ date: '2026-09-01' }), deps(db, adm, ready))).row.issueDate, /^01\/09\/2026/);
  await assert.rejects(issueJobWork('a@x.com', issueIn({ requestId: 'req-99999999', date: '2026-12-10' }), deps(db, adm, ready)), /in the future/);
});

test('issue from the Order Console: the right to edit, the line\'s own details, extra pieces with a reason', async () => {
  const seen: any[] = [], ed = { prodEdit: true };
  const line = { orderNo: 'SHP-1', sku: 'BS-K-RED', articleType: 'Bedsheet', articleSubtype: '', color: 'Red', size: '', shopOrderNo: '#1001' };
  const shp = { skuOf: async () => null, orderLine: async (o: string) => (o === 'SHP-1' ? line : null), issueGuard: async (_s: any, o: string, k: string, n: number, extra: boolean) => { seen.push([o, k, n, extra]); return extra ? '' : 'ordered 2 pcs, at most 2 more allowed.'; } };
  const db = fakeTxDb({ pt_empList: EMP, 'pt_customSkus/BS-K-RED': { sku: 'BS-K-RED', subtype: 'Flat', size: 'K', articleType: 'Other' } });
  const x = issueIn({ src: 'SHP', orderNo: 'shp-1', extraReason: ' cover ', remarks: 'late', again: true });
  await assert.rejects(issueJobWork('m@x.com', x, deps(db, { tabs: ['pbase'] }, shp)), /Can edit production entries/);
  await assert.rejects(issueJobWork('e@x.com', x, deps(db, ed, ready)), /limits cannot be checked/);
  await assert.rejects(issueJobWork('e@x.com', { ...x, orderNo: 'SHP-9' }, deps(db, ed, shp)), /no longer on the order/);
  await assert.rejects(issueJobWork('e@x.com', { ...x, extraReason: '' }, deps(db, ed, shp)), /at most 2 more/);
  await assert.rejects(issueJobWork('m@x.com', issueIn({ extraReason: 'cover' }), deps(db, undefined, ready)), /Order Console only/);
  assert.equal(db.writes(), 0);
  const r = (await issueJobWork('e@x.com', x, deps(db, ed, shp))).row;
  assert.deepEqual([r.orderNo, r.articleType, r.articleSubtype, r.size, r.remarks, r.extraPcs, r.extraReason, r.shopOrderNo, r.src, 'isCustom' in r], ['SHP-1', 'Bedsheet', 'Flat', 'K', 'Extra: cover · late', 5, 'cover', '#1001', 'SHP', false]);
  assert.deepEqual(seen.at(-1), ['SHP-1', 'BS-K-RED', 5, true]);
});

test('issue: the zipper\'s own lock (the one accessory movements take) is held before its shelf is read', async () => {
  const db = fakeTxDb({ pt_empList: EMP }), seen: string[] = [];
  const tx = (work: any, email: string) => db.tx((sql: any) => work({ query: async (t: string, p: any[]) => { if (t.includes('advisory')) seen.push(p[0]); return sql.query(t, p); } }), email);
  const zip = { ...ready, tx, skuOf: async () => ({ ...MASTER, isZip: true, chainLength: 30 }), materials: async () => { seen.push('shelf'); return { writes: [] }; } };
  await issueJobWork('m@x.com', issueIn(), deps(db, undefined, zip));
  assert.deepEqual(seen, ['jw-line:ORD1|BS-K-RED', 'acc-item:30', 'shelf']);
});

test('issue: a name with a space after it on the employee list is written as the list spells it, and a twin is still found', async () => {
  const db = fakeTxDb({ pt_empList: [['Company Contractor', 'Asha ', 'Stitching', '']] });
  const a = await issueJobWork('m@x.com', issueIn(), deps(db, undefined, ready));
  assert.equal(a.row.empName, 'Asha ');
  db.store['pt_baseData/' + a.id].empName = 'Asha';
  await assert.rejects(issueJobWork('m@x.com', issueIn({ requestId: 'req-87654321' }), deps(db, undefined, ready)), /SECOND, identical issue/);
});

test('issue: a zip or ruffle SKU posts its stock lines in the same transaction, or is refused', async () => {
  const zip = { ...ready, skuOf: async () => ({ ...MASTER, isZip: true }) };
  const db = fakeTxDb({ pt_empList: EMP });
  await assert.rejects(issueJobWork('m@x.com', issueIn(), deps(db, undefined, zip)), /zipper and ruffle stock cannot be checked/);
  const short = { ...zip, materials: async () => ({ error: 'Cannot issue 5 zipper(s) — "30" has 2 in stock.', writes: [] }) };
  await assert.rejects(issueJobWork('m@x.com', issueIn(), deps(db, undefined, short)), /has 2 in stock/);
  assert.equal(db.writes(), 0);
  const ok = { ...zip, materials: async (_s: any, e: any) => ({ writes: [{ p: 'pt_accLedger/acc_auto_' + e.id, v: { qty: 5 } }] }) };
  const a = await issueJobWork('m@x.com', issueIn(), deps(db, undefined, ok));
  assert.deepEqual([a.id in {}, 'pt_baseData/' + a.id in db.store, 'pt_accLedger/acc_auto_' + a.id in db.store], [false, true, true]);
});
