import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qcReceive, checkQcReceive } from '../src/erp/actions/qc-receive.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z'), ME = 'qc@x.com';           // 11:30 in India
const ROW = { id: 'b1', sku: 'TEST-1', orderNo: 'O-1', receivedPieces: 6, receipts: [{ at: '08/12/2026, 10:00', qty: 6 }] };
const deps = (db: any, perms: any = { tabs: ['qc'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const X = (o: any = {}) => ({ requestId: 'req-12345678', baseId: 'b1', fromCut: false, ...o });
const at = (db: any, path: string) => ['qcReceivedAt', 'qcReceivedBy', 'qcReceivedOn', 'qcReceivedPcs'].map(k => db.store[path + '/' + k]);
const STAMP = (n: number) => ['09/12/2026, 11:30', 'qc', new Date(NOW).toISOString(), n];

test('input words', () => {
  assert.equal(checkQcReceive(X()), '');
  assert.match(checkQcReceive(X({ requestId: 'x' })), /no id/);
  assert.match(checkQcReceive(X({ baseId: 'a/b' })), /Which entry/);
  assert.match(checkQcReceive(X({ doneDay: '9-12-2026' })), /completed must look like/);
});

test('an open entry: four fields, what QC already took is not counted; pressed again nothing is written', async () => {
  const db = fakeTxDb({ 'pt_baseData/b1': ROW });
  const r = await qcReceive(ME, X(), deps(db));
  assert.equal(r.repeat, false); assert.equal(r.pieces, 6); assert.deepEqual(at(db, 'pt_baseData/b1'), STAMP(6)); assert.equal(db.writes(), 4);
  assert.equal((await qcReceive(ME, X(), deps(db))).repeat, true); assert.equal((await qcReceive(ME, X({ requestId: 'req-other-one' }), deps(db))).repeat, true); assert.equal(db.writes(), 4);
});

test('a completed entry is stamped under its day, and the day is marked changed; found without the day too', async () => {
  for (const doneDay of ['2026-12-08', undefined]) {
    const db = fakeTxDb({ 'pt_baseDone/2026-12-08/b1': ROW, 'pt_baseDone/_ver/2026-12-08': 5 });
    assert.equal((await qcReceive(ME, X(doneDay ? { doneDay } : {}), deps(db))).pieces, 6);
    assert.deepEqual(at(db, 'pt_baseDone/2026-12-08/b1'), STAMP(6)); assert.equal(db.store['pt_baseDone/_ver/2026-12-08'], NOW); assert.equal(db.writes(), 5);
  }
});

test('a cutting entry sent straight to QC', async () => {
  const db = fakeTxDb({ 'pt_cuttingData/c1': { id: 'c1', sku: 'TEST-1', orderNo: 'O-1', pieces: 4, qcDirect: true, cutDate: '07/12/2026, 10:00' } });
  assert.equal((await qcReceive(ME, X({ baseId: 'c1', fromCut: true }), deps(db))).pieces, 4); assert.deepEqual(at(db, 'pt_cuttingData/c1'), STAMP(4));
});

test('refused, nothing written: rights, gone, nothing back yet; QC already took some = nothing to write', async () => {
  const db = fakeTxDb({ 'pt_baseData/b1': ROW, 'pt_baseData/b2': { ...ROW, id: 'b2', sku: 'TEST-2', receivedPieces: 0, receipts: [] }, 'pt_baseData/b3': { ...ROW, id: 'b3', sku: 'TEST-3' }, 'pt_qcChecks/qc_1': { id: 'qc_1', baseId: 'b3', sku: 'TEST-3', checked: 2, date: '08/12/2026, 12:00' } });
  for (const p of [null, {}, { tabs: ['qcalt'] }, { admin: true, vendor: true }]) await assert.rejects(qcReceive(ME, X(), deps(db, p)), /needs permission/);
  await assert.rejects(qcReceive(ME, X({ baseId: 'nope' }), deps(db)), /no longer waiting/);
  await assert.rejects(qcReceive(ME, X({ baseId: 'b2' }), deps(db)), /no longer waiting/);
  assert.equal((await qcReceive(ME, X({ baseId: 'b3' }), deps(db))).repeat, true);
  assert.equal(db.writes(), 0);
});

test('an old-form check of the order (no entry named) counts as taken, oldest entry first', async () => {
  const old = { id: 'qc_o', sku: 'TEST-1', orderNo: 'O-1', checked: 6, date: '08/12/2026, 12:00' };
  const db = fakeTxDb({ 'pt_baseData/b1': ROW, 'pt_baseDone/2026-12-07/b0': { ...ROW, id: 'b0', receipts: [{ at: '07/12/2026, 10:00', qty: 6 }] }, 'pt_qcChecks/qc_o': old });
  assert.equal((await qcReceive(ME, X(), deps(db))).repeat, false);                                       // the older, completed entry takes the check
  assert.equal((await qcReceive(ME, X({ baseId: 'b0', doneDay: '2026-12-07' }), deps(db))).repeat, true);
});

test('it can be tried: the trial names the writes and saves nothing', async () => {
  const db = fakeTxDb({ 'pt_baseDone/2026-12-08/b1': ROW }), dry = new DryRun(((work: any, who: string) => db.tx(sql => work({ query: async (t: string, a: any[]) => (t.includes('set_config') ? [{}] : sql.query(t, a)) }), who)) as any);
  await qcReceive(ME, X({ doneDay: '2026-12-08' }), { ...deps(db), tx: dry.tx as any });
  assert.equal(db.writes(), 0); assert.equal(dry.changes.length, 5);
});
