import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qcCorrect, checkQcCorrect } from '../src/erp/actions/qc-correct.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z'), ME = 'lead@x.com';
const ROW = { id: 'b1', sku: 'TEST-1', orderNo: 'O-1', empName: 'Asha', receivedPieces: 10, receipts: [{ at: '07/12/2026, 10:00', qty: 10 }], articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: 'Queen' };
const chk = (id: string, o: any) => ({ ['pt_qcChecks/' + id]: { id, baseId: 'b1', sku: 'TEST-1', orderNo: 'O-1', checkedBy: 'asha', date: '08/12/2026, 12:00', checked: 0, ok: 0, forAlteration: 0, rejected: 0, ...o } });
const START = (more: any = {}) => ({ 'pt_baseData/b1': ROW, 'pt_masterDB/m1': { sku: 'TEST-1', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', brand: 'Brand A' },
  ...chk('qc_1', { checked: 6, ok: 4, forAlteration: 1, rejected: 1, rejWhy: 'Stain' }), ...chk('qc_2s', { checked: 4, dept: 'spotting', spotting: 4, date: '08/12/2026, 13:00' }), ...more });
const deps = (db: any, perms: any = { prodEdit: true }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const X = (o: any = {}) => ({ requestId: 'req-12345678', baseId: 'b1', replace: ['qc_1', 'qc_2s'], passed: 7, forAlteration: 1, rejected: 1, touching: 1, checkedBy: 'binu', remarks: '', date: '2026-12-08', ids: { check: 'qc_new1', touching: 'qc_new2t' }, ...o });
const checks = (db: any) => Object.keys(db.store).filter(k => k.startsWith('pt_qcChecks/')).map(k => k.slice(12)).sort();

test('the old checks go, the new split stands under the page\'s ids, on the day of the first check, with the reason QC gave', async () => {
  const db = fakeTxDb(START()), r = await qcCorrect(ME, X(), deps(db));
  assert.deepEqual(checks(db), ['qc_new1', 'qc_new2t']); assert.deepEqual(r.replaced.sort(), ['qc_1', 'qc_2s']); assert.equal(r.left, 0);
  assert.deepEqual(db.store['pt_qcChecks/qc_new1'], { id: 'qc_new1', date: '08/12/2026, 12:00', checkedBy: 'binu', brand: 'Brand A', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', sku: 'TEST-1', orderNo: 'O-1', baseId: 'b1', karigar: 'Asha',
    from: 'waiting', addedBy: ME, addedAt: new Date(NOW).toISOString(), checked: 9, ok: 7, forAlteration: 1, rejected: 1, remarks: 'Accepted from Waiting for QC', rejWhy: 'Stain', editedBy: ME, editedAt: new Date(NOW).toISOString() });
  assert.equal(db.store['pt_qcChecks/qc_new2t'].touching, 1);
  const w = db.writes(); assert.equal((await qcCorrect(ME, X(), deps(db))).repeat, true); assert.equal(db.writes(), w);
});

test('a send already partly back stays; a completed entry; everything taken back', async () => {
  const back = { 'pt_qcChecks/qc_b': { id: 'qc_b', refId: 'qc_2s', baseId: 'b1', sku: 'TEST-1', checked: 0, ok: 1, rejected: 0 } };
  const db = fakeTxDb(START(back));
  await assert.rejects(qcCorrect(ME, X({ replace: ['qc_1'] }), deps(db)), /is 10 — only 6 piece\(s\) can be set here/);
  await qcCorrect(ME, X({ replace: ['qc_1'], passed: 6, forAlteration: 0, rejected: 0, touching: 0, ids: { check: 'qc_new1' } }), deps(db)); assert.deepEqual(checks(db), ['qc_2s', 'qc_b', 'qc_new1']);
  const done: any = fakeTxDb(START()); done.store['pt_baseDone/2026-12-07/b1'] = done.store['pt_baseData/b1']; delete done.store['pt_baseData/b1'];
  assert.equal((await qcCorrect(ME, X({ doneDay: '2026-12-07' }), deps(done))).repeat, false);
  const none = fakeTxDb(START()), r = await qcCorrect(ME, X({ passed: '', forAlteration: '', rejected: '', touching: '', ids: {} }), deps(none)); assert.deepEqual(checks(none), []); assert.equal(r.left, 10);
});

test('refused in the page\'s words, nothing written', async () => {
  const db = fakeTxDb(START({ 'pt_qcIssuance/qci_1': { id: 'qci_1', sku: 'TEST-1', pieces: 1 } })), no = (o: any, re: RegExp, p?: any) => assert.rejects(qcCorrect(ME, X(o), deps(db, p)), re);
  await no({ passed: 8 }, /is 11 — only 10/); await no({ passed: 8, forAlteration: 0 }, /already been issued for alteration/); await no({ passed: -1 }, /negative/); await no({ passed: 1.5 }, /whole numbers/);
  await no({ rejWhy: '' }, /Pick why the 1/); await no({ rejWhy: 'Other' }, /"Other" needs one/); await no({ date: '2026-12-07' }, /Only an admin/); await no({ baseId: 'b9' }, /no longer on the list/);
  for (const p of [{}, { tabs: ['qc'] }, { vendor: true, admin: true }]) await no({}, /can correct a QC check/, p);
  assert.match(checkQcCorrect(X({ ids: { check: 'qc_same', touching: 'qc_same' } })), /ids of the new checks/); assert.match(checkQcCorrect(X({ ids: { other: 'qc_same' } })), /ids of the new checks/);
  assert.equal(db.writes(), 0);
  assert.equal((await qcCorrect(ME, X({ date: '2026-12-07' }), deps(db, { admin: true }))).ok, true); assert.equal(db.store['pt_qcChecks/qc_new1'].date, '07/12/2026, 12:00');
});

test('rejections from before reasons were asked', async () => {
  const old = fakeTxDb(START(chk('qc_1', { checked: 6, ok: 5, rejected: 1 })));
  const keep = { passed: 9, forAlteration: 0, touching: 0, ids: { check: 'qc_new1' } };
  await assert.rejects(qcCorrect(ME, X({ ...keep, rejWhy: 'Stain' }), deps(old)), /before a reason was asked/);
  await assert.rejects(qcCorrect(ME, X({ ...keep, passed: 8, rejected: 2 }), deps(old)), /before a reason was asked/);
  assert.equal((await qcCorrect(ME, X(keep), deps(old))).ok, true); assert.equal(old.store['pt_qcChecks/qc_new1'].rejWhy, undefined);
  const mix = () => fakeTxDb(START(chk('qc_3', { rejected: 1 })));
  const all = { replace: ['qc_1', 'qc_2s', 'qc_3'] };
  await assert.rejects(qcCorrect(ME, X(all), deps(mix())), /cannot be corrected as one check/);
  assert.equal((await qcCorrect(ME, X({ ...all, lineHold: false }), deps(mix()))).ok, true);
});

test('the replaced checks go to the recycle bin with the correction', async () => {
  const db = fakeTxDb(START()), was = ['qc_1', 'qc_2s'].map(id => db.store['pt_qcChecks/' + id]);
  await qcCorrect(ME, X(), deps(db));
  const bin = Object.keys(db.store).filter(k => k.startsWith('pt_trash/')).map(k => db.store[k]).sort((a, b) => a.path.localeCompare(b.path));
  assert.deepEqual(bin, was.map(v => ({ path: 'pt_qcChecks/' + v.id, value: v, at: new Date(NOW).toISOString(), by: ME, tab: 'server · QC correction', why: 'patch' })));
});

test('a newer correction is never replaced: the checks the person saw must still be the ones there', async () => {
  const db = fakeTxDb(START()), moved = /changed in the meantime/;
  await qcCorrect(ME, X(), deps(db));                                                                                                   // A
  await qcCorrect(ME, X({ requestId: 'req-BBBBBBBB', replace: ['qc_new1', 'qc_new2t'], passed: 8, forAlteration: 0, ids: { check: 'qc_bbbb1', touching: 'qc_bbbb2t' } }), deps(db));      // B
  const w = db.writes();
  await assert.rejects(qcCorrect(ME, X(), deps(db)), moved);                                                                             // A, late
  await assert.rejects(qcCorrect(ME, X({ requestId: 'req-CCCCCCCC', replace: ['qc_bbbb1'], ids: {} }), deps(db)), moved);                   // one of the two not seen
  assert.equal(db.writes(), w); assert.deepEqual(checks(db), ['qc_bbbb1', 'qc_bbbb2t']);
  /* a correction to nothing: asked again it is a repeat, but not once somebody has passed the pieces */
  const none = fakeTxDb(START()), N = X({ passed: '', forAlteration: '', rejected: '', touching: '', ids: {} });
  await qcCorrect(ME, N, deps(none));
  const n = none.writes(); assert.equal((await qcCorrect(ME, N, deps(none))).repeat, true); assert.equal(none.writes(), n);
  none.store['pt_qcChecks/qc_later'] = { id: 'qc_later', baseId: 'b1', sku: 'TEST-1', checked: 10, ok: 10 };
  await assert.rejects(qcCorrect(ME, N, deps(none)), moved); assert.ok(none.store['pt_qcChecks/qc_later']);
  assert.match(checkQcCorrect(X({ replace: undefined })), /Which checks are being corrected/);
});

test('an id that belongs to something else is never written over', async () => {
  for (const other of [chk('qc_other', { sku: 'TEST-2', baseId: 'b2', checked: 5, ok: 5 }), chk('qc_other', { baseId: 'b2', checked: 5, ok: 5 })]) {
    const db = fakeTxDb(START(other));
    await assert.rejects(qcCorrect(ME, X({ ids: { check: 'qc_other', touching: 'qc_new2t' } }), deps(db)), /ids of the new checks look wrong/);
    assert.equal(db.writes(), 0); assert.equal(db.store['pt_qcChecks/qc_other'].ok, 5);
  }
});

test('it can be tried: two recycle copies, two removals and two records named, none saved', async () => {
  const db = fakeTxDb(START()), dry = new DryRun(((work: any, who: string) => db.tx(sql => work({ query: async (t: string, a: any[]) => (t.includes('set_config') ? [{}] : sql.query(t, a)) }), who)) as any);
  await qcCorrect(ME, X(), { ...deps(db), tx: dry.tx as any });
  assert.equal(db.writes(), 0); assert.equal(dry.changes.length, 6);
});
