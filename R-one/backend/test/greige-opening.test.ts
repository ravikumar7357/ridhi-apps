import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greigeOpening, checkOpeningInput } from '../src/erp/actions/greige-opening.ts';
import { fabLots } from '../src/erp/greige-rules.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-24T06:00:00Z');
const deps = (db: any, perms: any = { admin: true }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const START = () => ({ 'pt_gdTest/co': { name: 'RIDHI' }, 'pt_gdTest/fab/o1': { id: 'o1', lot: 'LOT-001', fabricType: 'Sheeting 62"', txnType: 'OPENING_RFD', qty: 1000, date: '2026-11-01' } });
const line = (id: string, more: any = {}) => ({ id, fabric: 'Sheeting 62"', w: 60, l: 90, pcs: 40, ...more });
const A = 'OPEN-CUT-SHEETING-62-60X90', B = 'OPEN-CUT-SHEETING-62-62X90';

test('admin only, and the input', async () => {
  const db = fakeTxDb(START());
  for (const p of [null, {}, { tabs: ['gdesk', 'gdledit'] }, { admin: true, vendor: true }]) await assert.rejects(greigeOpening('a@x.test', { lines: [line(A)] }, deps(db, p)), /Only an admin/);
  assert.match(checkOpeningInput({ lines: [] }), /no lines/);
  assert.match(checkOpeningInput({ lines: [line('x1')] }), /no valid id/);
  assert.match(checkOpeningInput({ lines: [line('OPEN-CUT-A/B')] }), /no valid id/);
  assert.match(checkOpeningInput({ lines: [line(A), line('OPEN-CUT-SHEETING-62IN-60X90')] }), /twice/);
  for (const more of [{ pcs: 2.5 }, { pcs: 0 }, { w: 0 }, { l: '90' }, { fabric: ' ' }]) assert.match(checkOpeningInput({ lines: [line(A, more)] }), /not valid/);
  assert.equal(db.writes(), 0);
});

test('one approved row per line, all in one save; the shelf does not move; loading again adds nothing', async () => {
  const db = fakeTxDb(START()), x = { lines: [line(A), line(B, { w: 62, pcs: 12 })] };
  assert.deepEqual(await greigeOpening('a@x.test', x, deps(db)), { ok: true, added: 2, already: 0 });
  const r = db.store['pt_gdTest/fab/' + A];
  assert.equal(r.txnType, 'OPENING_CUT'); assert.equal(r.lot, 'OPENING-2026-12-03'); assert.equal(r.date, '2026-12-03'); assert.equal(r.qty, 91.44); assert.equal(r.pcs, 40);
  assert.equal(r.cutToSize, true); assert.deepEqual(r.size, { w: 60, l: 90 }); assert.equal(r.approval.status, 'approved'); assert.equal(r.approval.ask, 'Opening cut stock: 40 pcs of 60 × 90');
  assert.deepEqual(fabLots(Object.entries(db.store).filter(([k]) => k.includes('/fab/')).map(([, v]) => v as any)).map(l => [l.lot, l.rfdLeft]), [['LOT-001', 1000]]);
  const w = db.writes(); assert.deepEqual(await greigeOpening('b@x.test', x, deps(db)), { ok: true, added: 0, already: 2 }); assert.equal(db.writes(), w);
});

test('a line held under its older id (with the inch mark) is the same line; a desk never set up is refused', async () => {
  const old = 'OPEN-CUT-SHEETING-62IN-60X90', db = fakeTxDb({ ...START(), ['pt_gdTest/fab/' + old]: { id: old, txnType: 'OPENING_CUT', pcs: 7 } });
  assert.deepEqual(await greigeOpening('a@x.test', { lines: [line(A), line(B)] }, deps(db)), { ok: true, added: 1, already: 1 });
  assert.equal(db.store['pt_gdTest/fab/' + A], undefined); assert.equal(db.store['pt_gdTest/fab/' + old].pcs, 7);
  await assert.rejects(greigeOpening('a@x.test', { lines: [line(A)] }, deps(fakeTxDb({}))), /has not been set up/);
});
