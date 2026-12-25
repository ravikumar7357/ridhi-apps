import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settleStanding, standingOf, checkStanding } from '../src/erp/actions/challan-standing.ts';
import { laneDb, deps, sameWhenTried, TODAY } from './challan-lane-db.ts';

const NO = 'RFD-202611-004', K1 = 'AMZ-1__S1', K2 = 'AMZ-2__S1', PR = { code: 'P1', name: 'Block Company' };
const BACK = { requestId: 'req-12345678', op: 'back', no: NO, key: K1, qty: 20, as: 'rfd', note: 'by tempo' } as const;
const USE = { requestId: 'req-87654321', op: 'use', no: NO, key: K1, qty: 25, toKey: K2, orderNo: 'AMZ-2', sku: 'S1', item: 'Cushion', print: { kind: 'fabric' }, pcs: 100 } as const;
const start = (line: object = {}, moved: object = {}, plan: object = {}, more: object = {}) => ({
  pt_flowChallans: { [NO]: { no: NO, vendor: PR, lines: [{ key: K1, sku: 'S1', fabric: 'Cotton', metres: 50, pcs: 100, print: { kind: 'fabric' }, ...line }], moved: { [K1]: { metres: 50, unit: 'm', orderNo: 'AMZ-1', to: { code: 'P2' }, ...moved } }, closed: { at: 'x' } } },
  pt_ppc: { [K2]: { route: 'inhouse', printer: PR, fabric: { name: 'cotton ', perPc: 0.5 }, ...plan } }, ...more });
const settles = (db: any) => Object.values(db.get(`pt_flowChallans/${NO}/moved/${K1}/settles`) || {}) as any[];

test('input in plain words', () => {
  assert.deepEqual([checkStanding(BACK, TODAY), checkStanding(USE, TODAY)], ['', '']);
  assert.match(checkStanding({ ...BACK, qty: 0 }, TODAY), /how much/);
  assert.match(checkStanding({ ...BACK, as: 'x' }, TODAY), /unprinted or printed/);
  assert.match(checkStanding({ ...USE, toKey: K1 }, TODAY), /Pick the order line/);
});
test('what stands: less what is settled; nothing on a line that was not moved, nor on a cancelled challan', () => {
  const c = (start({}, { settles: { a: { qty: 20 }, b: { qty: 5 } } }) as any).pt_flowChallans[NO];
  assert.deepEqual([standingOf(c, K1)!.left, standingOf(c, K2), standingOf({ ...c, cancelled: {} }, K1), standingOf(null, K1)], [25, null, null, null]);
});
test('back to the store, in parts, never more than stands', async () => {
  const db = laneDb(start());
  await settleStanding('boss@x.com', BACK, deps(db));
  await settleStanding('boss@x.com', { ...BACK, requestId: 'req-second-1', qty: 30, as: 'printed' }, deps(db));
  await assert.rejects(settleStanding('boss@x.com', { ...BACK, requestId: 'req-third-01', qty: 1 }, deps(db)), /not here any more/);
  assert.deepEqual(settles(db).map(s => [s.how, s.as, s.qty, s.metres]), [['store', 'rfd', 20, 20], ['store', 'printed', 30, 30]]);
  const two = laneDb(start()); await assert.rejects(settleStanding('boss@x.com', { ...BACK, qty: 50.5 }, deps(two)), /Only 50 m is still standing/); assert.equal(two.writes.length, 0);
});
test('pieces: whole, and their cloth is their share of the line\'s', async () => {
  const s = () => start({ print: { kind: 'sku' }, pcs: 40, metres: 30 }, { metres: 40, unit: 'pcs' });
  const db = laneDb(s()); await settleStanding('boss@x.com', { ...BACK, qty: 10 }, deps(db));
  assert.deepEqual([settles(db)[0].qty, settles(db)[0].metres], [10, 7.5]);
  await assert.rejects(settleStanding('boss@x.com', { ...BACK, qty: 1.5 }, deps(laneDb(s()))), /whole/);
});
test('used for another order: the challan, the line\'s mark and the settlement together', async () => {
  const db = laneDb(start()), out = await settleStanding('boss@x.com', { ...USE, note: 'same print' }, deps(db)), c = db.get('pt_flowChallans/' + out.challan), rdy = db.get(`pt_flowDemand/${K2}/fabricReady`), s = settles(db)[0];
  assert.deepEqual([c.standing, c.vendor, c.lines[0].metres, c.lines[0].pcs, c.recordOnly], [{ from: NO, key: K1, sku: 'S1' }, PR, 25, 100, undefined]);
  assert.equal(c.note, `From cloth standing with Block Company (${NO}, AMZ-1 · S1) — same print`);
  assert.deepEqual([rdy.challan, rdy.metres, rdy.vendor, s.how, s.toNo, s.toKey, s.toOrder, s.qty], [out.challan, 25, 'Block Company', 'order', out.challan, K2, 'AMZ-2', 25]);
});
test('pieces used for another order: their metres come with the request, never a silent 0', async () => {
  const s = () => start({ print: { kind: 'sku' }, pcs: 40, metres: 20 }, { metres: 40, unit: 'pcs' }), { pcs: _, ...use } = USE, x = { ...use, qty: 20, print: { kind: 'sku' } };
  const no = laneDb(s()); await assert.rejects(settleStanding('boss@x.com', x, deps(no)), /How many metres/); assert.equal(no.writes.length, 0);
  const db = laneDb(s()), out = await settleStanding('boss@x.com', { ...x, metres: 10 }, deps(db)), l = db.get('pt_flowChallans/' + out.challan).lines[0];
  assert.deepEqual([l.pcs, l.metres, settles(db)[0].qty, settles(db)[0].metres, db.get(`pt_flowDemand/${K2}/fabricReady`).metres], [20, 10, 20, 10, 10]);
});
test('all or nothing: the settlement cannot be written, so there is no challan either', async () => {
  const db = laneDb(start(), { breakSave: true }); await assert.rejects(settleStanding('boss@x.com', USE, deps(db)), /went away/);
  assert.deepEqual(Object.keys(db.get('pt_flowChallans')), [NO]);
});
test('refused: not an admin, a line of another printer, fabric or unit, not printed, in Cut to size', async () => {
  for (const [who, x, s, re] of [['fabric@x.com', BACK, start(), /Only an admin/], ['vendor@x.com', BACK, start(), /Only an admin/], ['boss@x.com', USE, start({}, {}, { printer: { code: 'P2' } }), /not planned to Block Company/],
    ['boss@x.com', USE, start({}, {}, { fabric: { name: 'Voile' } }), /not for Cotton/], ['boss@x.com', { ...USE, print: { kind: 'sku' } }, start(), /another unit/], ['boss@x.com', USE, start({}, {}, { route: 'stitch' }), /not planned for printing/],
    ['boss@x.com', USE, start({}, {}, {}, { pt_flowDemand: { [K2]: { cutPc: { status: 'cut' } } } }), /Cut to size/]] as any[]) {
    const db = laneDb(s); await assert.rejects(settleStanding(who, x, deps(db)), re); assert.equal(db.writes.length, 0); }
});
test('the same request again writes nothing and names the same challan', async () => {
  const db = laneDb(start()), a = await settleStanding('boss@x.com', USE, deps(db)), n = db.writes.length, b = await settleStanding('boss@x.com', USE, deps(db));
  assert.deepEqual([b.challan, b.repeat, db.writes.length], [a.challan, true, n]);
});
test('both can be tried without saving', async () => { await sameWhenTried(settleStanding, 'boss@x.com', BACK, start()); await sameWhenTried(settleStanding, 'boss@x.com', { ...USE, reservedNo: 'RFD-202611-031' }, start()); });
