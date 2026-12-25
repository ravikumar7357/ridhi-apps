import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qcCheckedBy, checkQcCheckedBy } from '../src/erp/actions/qc-checked-by.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z'), ME = 'lead@x.com';
const START = () => ({
  'pt_qcChecks/qc_1': { id: 'qc_1', baseId: 'b1', sku: 'TEST-1', checked: 3, ok: 3, checkedBy: 'asha' },
  'pt_qcChecks/qc_1s': { id: 'qc_1s', baseId: 'b1', sku: 'TEST-1', checked: 2, dept: 'spotting', spotting: 2, checkedBy: 'asha' },
  'pt_qcChecks/qc_back': { id: 'qc_back', baseId: 'b1', sku: 'TEST-1', refId: 'qc_1s', ok: 1, checkedBy: 'asha' },
  'pt_qcChecks/qc_2': { id: 'qc_2', baseId: 'b2', sku: 'TEST-1', checked: 1, checkedBy: 'asha' },
});
const deps = (db: any, perms: any = { prodEdit: true }, now = NOW) => ({ tx: db.tx, perms: async () => perms, now: () => now });
const X = (o: any = {}) => ({ requestId: 'req-12345678', baseId: 'b1', checkedBy: ' binu ', ...o });

test('the name goes on every check of the entry, not on what came back from spotting, not on another entry', async () => {
  const db = fakeTxDb(START()), r = await qcCheckedBy(ME, X(), deps(db));
  assert.deepEqual(r.ids.sort(), ['qc_1', 'qc_1s']); assert.equal(db.writes(), 6);
  for (const id of r.ids) assert.deepEqual(['checkedBy', 'editedBy', 'editedAt'].map(k => db.store[`pt_qcChecks/${id}/${k}`]), ['binu', ME, new Date(NOW).toISOString()]);
  assert.equal(db.store['pt_qcChecks/qc_1'].ok, 3); assert.equal(db.store['pt_qcChecks/qc_back/checkedBy'], undefined); assert.equal(db.store['pt_qcChecks/qc_2/checkedBy'], undefined);
  const again = await qcCheckedBy(ME, X(), deps(db)); assert.equal(again.repeat, true); assert.equal(db.writes(), 6);
  assert.equal((await qcCheckedBy(ME, X({ requestId: 'req-87654321', checkedBy: 'asha' }), deps(db))).repeat, false);      // another name is another change
});

test('refused in words, nothing written', async () => {
  const db = fakeTxDb(START());
  assert.match(checkQcCheckedBy(X({ checkedBy: ' ' })), /Pick who checked/); assert.match(checkQcCheckedBy(X({ baseId: '' })), /Which entry/);
  for (const p of [null, {}, { tabs: ['qc'] }, { vendor: true, prodEdit: true }]) await assert.rejects(qcCheckedBy(ME, X(), deps(db, p)), /needs permission/);
  await assert.rejects(qcCheckedBy(ME, X({ baseId: 'b9' }), deps(db)), /no QC check of its own/);
  assert.equal(db.writes(), 0);
});

test('it can be tried: six writes named, none saved', async () => {
  const db = fakeTxDb(START()), dry = new DryRun(((work: any, who: string) => db.tx(sql => work({ query: async (t: string, a: any[]) => (t.includes('set_config') ? [{}] : sql.query(t, a)) }), who)) as any);
  await qcCheckedBy(ME, X(), { ...deps(db), tx: dry.tx as any });
  assert.equal(db.writes(), 0); assert.equal(dry.changes.length, 6);
});
