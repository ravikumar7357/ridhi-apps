import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qcDeptBack, checkQcDeptBack } from '../src/erp/actions/qc-dept-back.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z'), ME = 'qc@x.com';
const SEND = { id: 'qc_1s', baseId: 'b1', sku: 'TEST-1', orderNo: 'O-1', dept: 'spotting', spotting: 5, checked: 5, ok: 0, brand: 'Brand A', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', karigar: 'Asha', date: '08/12/2026, 12:00' };
const START = (send: any = {}) => ({ 'pt_qcChecks/qc_1s': { ...SEND, ...send }, 'pt_qcChecks/qc_b0': { id: 'qc_b0', refId: 'qc_1s', sku: 'TEST-1', ok: 1, rejected: 1 }, 'pt_qcChecks/qc_p': { id: 'qc_p', baseId: 'b1', sku: 'TEST-1', checked: 1, ok: 1 } });
const deps = (db: any, perms: any = { tabs: ['qc'] }, more: any = {}) => ({ tx: db.tx, perms: async () => perms, now: () => NOW, ...more });
const X = (o: any = {}) => ({ requestId: 'req-12345678', sendId: 'qc_1s', qty: 2, id: 'qc_new_1', ...o });

test('passed: the page\'s record, and the same request writes it once', async () => {
  const db = fakeTxDb(START()), r = await qcDeptBack(ME, X(), deps(db));
  assert.equal(r.left, 1);
  assert.deepEqual(db.store['pt_qcChecks/qc_new_1'], { id: 'qc_new_1', date: '09/12/2026, 11:30', checkedBy: 'qc', brand: 'Brand A', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', sku: 'TEST-1', checked: 0, ok: 2,
    forAlteration: 0, rejected: 0, orderNo: 'O-1', refId: 'qc_1s', dept: 'spotting', from: 'spotting', baseId: 'b1', karigar: 'Asha', remarks: 'Back from spotting — passed by QC', addedBy: ME, addedAt: new Date(NOW).toISOString() });
  assert.equal((await qcDeptBack(ME, X(), deps(db))).repeat, true); assert.equal(db.writes(), 1);
  const plain = X({ id: undefined, qty: 1, requestId: 'req-plain-1' });            // without the page's id: one made from the request
  assert.equal((await qcDeptBack(ME, plain, deps(db))).left, 0); assert.equal((await qcDeptBack(ME, plain, deps(db))).repeat, true); assert.equal(db.writes(), 2);
});

test('rejected: a reason, on the send\'s order; without an order, on the SKU\'s oldest unfinished one', async () => {
  const db = fakeTxDb(START());
  await qcDeptBack(ME, X({ reject: true, rejWhy: 'Other', rejNote: 'hole' }), deps(db));
  const v = db.store['pt_qcChecks/qc_new_1']; assert.deepEqual([v.ok, v.rejected, v.rejWhy, v.rejNote, v.orderNo, v.remarks], [0, 2, 'Other', 'hole', 'O-1', 'Rejected after spotting']);
  const db2 = fakeTxDb(START({ orderNo: '' }));
  await assert.rejects(qcDeptBack(ME, X({ reject: true, rejWhy: 'Stain' }), deps(db2)), /cannot be worked out/);
  assert.equal((await qcDeptBack(ME, X({ reject: true, rejWhy: 'Stain' }), deps(db2, { admin: true }, { scrapOrderOf: async () => 'o-7' }))).scrappedOn, 'O-7');
  const db3 = fakeTxDb(START({ orderNo: '' }));      // the page's switch off: no reason, no order looked for
  await qcDeptBack(ME, X({ reject: true, lineHold: false }), deps(db3)); assert.equal('orderNo' in db3.store['pt_qcChecks/qc_new_1'], false); assert.equal('rejWhy' in db3.store['pt_qcChecks/qc_new_1'], false);
});

test('refused in words, nothing written', async () => {
  const db = fakeTxDb(START()), no = (o: any, re: RegExp, p?: any) => assert.rejects(qcDeptBack(ME, X(o), deps(db, p)), re);
  await no({ qty: 4 }, /Only 3 piece\(s\) of this are still in spotting/); await no({ qty: 0 }, /how many pieces came back/); await no({ qty: '', reject: true }, /how many pieces are rejected/);
  await no({ qty: 1.5 }, /whole number/); await no({ sendId: 'qc_p' }, /not there any more/); await no({ sendId: 'qc_zz' }, /not there any more/);
  await no({ reject: true }, /Pick why the 2/); await no({ reject: true, rejWhy: 'Other' }, /"Other" needs one/);
  for (const p of [null, {}, { tabs: ['qcalt'] }, { vendor: true, admin: true }]) await assert.rejects(qcDeptBack(ME, X(), deps(db, p === null ? null : p)), /needs permission/);
  assert.match(checkQcDeptBack(X({ id: 'zz' })), /check id/);
  assert.equal(db.writes(), 0);
});

test('it can be tried: one write named, none saved', async () => {
  const db = fakeTxDb(START()), dry = new DryRun(((work: any, who: string) => db.tx(sql => work({ query: async (t: string, a: any[]) => (t.includes('set_config') ? [{}] : sql.query(t, a)) }), who)) as any);
  await qcDeptBack(ME, X(), { ...deps(db), tx: dry.tx as any });
  assert.equal(db.writes(), 0); assert.equal(dry.changes.length, 1);
});
