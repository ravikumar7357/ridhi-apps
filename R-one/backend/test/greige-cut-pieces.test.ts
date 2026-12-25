import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greigeCutPieces, checkCutPiecesInput, shelfLots, cutLotsLeft, rfdOpenedDay } from '../src/erp/actions/greige-cut-pieces.ts';
import { fabLots } from '../src/erp/greige-rules.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-24T19:30:00Z');   // 25 Dec, 01:00 in India
const deps = (db: any, perms: any = { tabs: ['fldem'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
let n = 0;
const R = () => 'req-cp' + String(++n).padStart(6, '0');
const F = 'Canvas 58';
const row = (id: string, lot: string, txnType: string, qty: number, date: string, more: any = {}) => ({ ['pt_gdTest/fab/' + id]: { id, lot, fabricType: F, txnType, qty, date, party: '', bill: '', orderNo: '', done: false, ...more } });
/* Canvas 58, counted on 1 Dec: LOT-002 100 m (1 Dec), LOT-001 40 m (back from the processor 5 Dec). Challans since: 30 m. So LOT-002 has 70, LOT-001 40. */
const START = () => ({
  'pt_gdTest/co': { name: 'RIDHI' }, 'pt_gdTest/mst': [{ rfd: F, greige: 'Greige Canvas 63', active: true }],
  ...row('o1', 'LOT-002', 'OPENING_RFD', 100, '2026-12-01'),
  ...row('g1', 'LOT-001', 'RECEIVE_GREIGE', 50, '2026-11-20', { fabricType: 'Greige Canvas 63' }), ...row('g2', 'LOT-001', 'ISSUE_TO_RFD', 42, '2026-11-21', { fabricType: 'Greige Canvas 63' }),
  ...row('g3', 'LOT-001', 'RECEIVE_RFD', 40, '2026-12-05', { final: true }),
  ...row('z1', 'LOT-009', 'OPENING_RFD', 500, '2026-12-01', { fabricType: 'Voil 92' }),
  ...row('s1', 'OPENING-2026-12-03', 'OPENING_CUT', 91.44, '2026-12-03', { cutToSize: true, size: { w: 58, l: 90 }, pcs: 40, approval: { status: 'approved' } }),
  ...row('s2', 'LOT-002', 'ISSUE_TO_CUTTING', 0, '2026-12-04', { cutToSize: true, size: { w: 58, l: 90 }, pcs: 10, approval: { status: 'approved' } }),
  ...row('s3', 'LOT-002', 'ISSUE_TO_CUTTING', 22.86, '2026-12-06', { cutToSize: true, size: { w: 58, l: 90 }, pcs: 10, approval: { status: 'pending' } }),
  ...row('s4', 'OPENING-2026-12-03', 'CUT_TO_PRINTER', 11.43, '2026-12-07', { size: { w: 58, l: 90 }, pcs: 5, bill: 'RFD-1' }),
  'pt_flowChallans/RFD-1': { no: 'RFD-1', date: '2026-12-02', lines: [{ fabric: 'CANVAS 58', metres: 30 }] },
  'pt_flowChallans/RFD-0': { no: 'RFD-0', date: '2026-11-30', lines: [{ fabric: F, metres: 999 }] },                      // before the count
  'pt_flowChallans/RFD-2': { no: 'RFD-2', date: '2026-12-03', fromCut: 'cut-0', lines: [{ fabric: F, metres: 20 }] },     // its cloth had left already
  'pt_flowChallans/RFD-7': { no: 'RFD-7', date: '2026-12-25', kind: 'cutsize', lines: [] }, 'pt_flowChallans/RFD-8': { no: 'RFD-8', date: '2026-12-25', kind: 'cutsize', lines: [] },
  'pt_flowDemand/k1': { cutPc: { no: 'cut-a', status: 'wait' } }, 'pt_flowDemand/k2': { cutPc: { no: 'cut-a', status: 'wait' }, fabricReady: { what: F, metres: 5 } },
});
const issue = (o: any = {}) => ({ op: 'issue' as const, requestId: R(), fabric: F, no: 'cut-a', lines: [{ key: 'k1', orderNo: 'ORD-1', sku: 'MAT1', pcs: 100, metres: 75.5 }, { key: 'k2', orderNo: 'ORD-2', sku: 'MAT2', pcs: 8, metres: 10, noPrint: true }], ...o });
const sent = (o: any = {}) => ({ op: 'sent' as const, requestId: R(), fabric: F, challan: 'RFD-7', w: 58, l: 90, pcs: 42, party: 'Test Printer', ...o });
const fab = (db: any) => Object.entries(db.store).filter(([k]) => k.startsWith('pt_gdTest/fab/')).map(([, v]) => v as any);

test('the page rules: counted day, lots less challans, cut pieces by lot', () => {
  const rows = Object.entries(START()).filter(([k]) => k.includes('/fab/')).map(([, v]) => v as any), mst = START()['pt_gdTest/mst'] as any;
  assert.equal(rfdOpenedDay(rows, ' canvas 58 '), '2026-12-01');
  assert.equal(rfdOpenedDay([{ txnType: 'OPENING_RFD', fabricType: F, date: '03-12-2026' }], F), '2026-12-03');
  assert.equal(rfdOpenedDay(rows, 'Poplin'), '');
  assert.deepEqual(shelfLots(rows, mst, F, 30), [{ lot: 'LOT-002', left: 70 }, { lot: 'LOT-001', left: 40 }]);
  assert.deepEqual(shelfLots(rows, mst, F, 120), [{ lot: 'LOT-001', left: 20 }]);
  assert.deepEqual(cutLotsLeft(rows, mst, F, '58×90'), [{ lot: 'OPENING-2026-12-03', left: 35 }, { lot: 'LOT-002', left: 10 }]);   // a cut still waiting is not pieces
});

test('the right and the input', async () => {
  const db = fakeTxDb(START());
  for (const p of [{}, null, { vendor: true, admin: true }, { tabs: ['flcut'] }, { tabs: ['gdesk'] }]) {   // the desk alone is not enough: the page asks for Demand → RFD at every one of these doors
    await assert.rejects(greigeCutPieces('g@x.test', issue(), deps(db, p)), /Demand → RFD access/);
    await assert.rejects(greigeCutPieces('g@x.test', sent(), deps(db, p)), /Demand → RFD access/);
    await assert.rejects(greigeCutPieces('g@x.test', { op: 'return', requestId: R(), no: 'cut-a', key: 'k1' }, deps(db, p)), /Demand → RFD access/);
  }
  // a deleted test order (no list number): any screen of the flow, never the desk alone
  await assert.rejects(greigeCutPieces('g@x.test', { op: 'return', requestId: R(), key: 'k9' }, deps(db, { tabs: ['gdesk'] })), /production flow/);
  assert.equal((await greigeCutPieces('g@x.test', { op: 'return', requestId: R(), key: 'k9' }, deps(db, { tabs: ['flppc'] }))).removed, 0);
  assert.match(checkCutPiecesInput({ ...issue(), requestId: 'x' }), /no id/);
  assert.match(checkCutPiecesInput(issue({ no: 'a/b' })), /Which cutting list/);
  assert.match(checkCutPiecesInput(issue({ lines: [] })), /Tick at least one/);
  assert.match(checkCutPiecesInput(issue({ lines: [{ key: 'a', pcs: 1, metres: '5' }] })), /not valid/);
  assert.match(checkCutPiecesInput(issue({ lines: [{ key: 'a/b', pcs: 1, metres: 5 }] })), /not valid/);
  assert.match(checkCutPiecesInput(issue({ lines: [{ key: 'a', pcs: 1, metres: 5 }, { key: 'a', pcs: 1, metres: 5 }] })), /not valid/);
  assert.match(checkCutPiecesInput(sent({ pcs: 1.5 })), /whole numbers/);
  assert.match(checkCutPiecesInput({ op: 'return', requestId: R(), key: 'k1', back: { was: 'x' } }), /not valid/);
  assert.equal(db.writes(), 0);
});

test('issue: oldest lot first, less the challans, the no-printing line marked in the same save', async () => {
  const db = fakeTxDb(START()), q = issue(), r = await greigeCutPieces('g@x.test', q, deps(db, { tabs: ['fldem'] }));
  assert.equal(r.rows, 3); assert.equal(r.metres, 85.5); assert.equal(db.commits(), 1);
  const made = fab(db).filter(x => x.cutNo === 'cut-a');
  assert.deepEqual(made.map(x => [x.lineKey, x.lot, x.qty]), [['k1', 'LOT-002', 70], ['k1', 'LOT-001', 5.5], ['k2', 'LOT-001', 10]]);
  assert.equal(made[0].date, '2026-12-25'); assert.equal(made[0].remark, 'Cut pieces MAT1 · 100 pcs'); assert.equal(made[0].party, 'Cutting'); assert.equal(made[0].orderNo, 'ORD-1');
  const mark = db.store['pt_flowDemand/k2/fabricReady'];
  assert.equal(mark.lot, 'LOT-001'); assert.equal(mark.cutEntry, made[2].id); assert.equal(mark.metres, 10);
  assert.equal(db.store['pt_flowDemand/k1/fabricReady'], undefined);
  const w = db.writes(), again = await greigeCutPieces('g@x.test', q, deps(db));
  assert.equal(again.repeat, true); assert.equal(db.writes(), w);
  await assert.rejects(greigeCutPieces('g@x.test', { ...issue(), requestId: R() }, deps(db)), /already has its cloth/);
  assert.equal(db.writes(), w);
});

test('issue: more than the lots hold, a line not on the list, a line with cloth: refused, nothing written', async () => {
  const db = fakeTxDb({ ...START(), 'pt_flowDemand/k3': { cutPc: { no: 'cut-b' } }, 'pt_flowDemand/k4': { cutPc: { no: 'cut-a' }, fabricReady: { challan: 'RFD-1' } } });
  const one = (key: string, metres: number, more = {}) => issue({ lines: [{ key, sku: 'MAT1', pcs: 1, metres, ...more }] });
  await assert.rejects(greigeCutPieces('g@x.test', one('k1', 110.01), deps(db)), /hold 110 m of RFD, less than the 110\.01 m ticked/);
  await assert.rejects(greigeCutPieces('g@x.test', one('k3', 1), deps(db)), /not on this cutting list/);
  await assert.rejects(greigeCutPieces('g@x.test', one('k9', 1), deps(db)), /not on this cutting list/);
  await assert.rejects(greigeCutPieces('g@x.test', one('k4', 1, { noPrint: true }), deps(db)), /already has its cloth/);
  assert.equal(db.writes(), 0);
  assert.equal((await greigeCutPieces('g@x.test', one('k1', 110), deps(db))).metres, 110);   // to the last metre
  await assert.rejects(greigeCutPieces('g@x.test', issue(), deps(fakeTxDb({}))), /has not been set up/);
});

test('return: that line\'s rows only, the earlier mark back; twice writes nothing wrong', async () => {
  const db = fakeTxDb(START()); await greigeCutPieces('g@x.test', issue(), deps(db));
  const back = { op: 'return' as const, requestId: R(), no: 'cut-a', key: 'k2', back: { was: { what: F, metres: 5 } } };
  // still on the list (it may be cut already): refused, also without a list number
  const w0 = db.writes();
  await assert.rejects(greigeCutPieces('g@x.test', back, deps(db)), /still on its cutting list/);
  await assert.rejects(greigeCutPieces('g@x.test', { op: 'return', requestId: R(), key: 'k2' }, deps(db)), /still on its cutting list/);
  assert.equal(db.writes(), w0);
  for (const k of ['k1', 'k2']) delete db.store['pt_flowDemand/' + k].cutPc;                             // the page takes the line off the list first
  assert.equal((await greigeCutPieces('g@x.test', back, deps(db))).removed, 1);
  assert.deepEqual(db.store['pt_flowDemand/k2/fabricReady'], { what: F, metres: 5 });
  assert.equal(fab(db).filter(x => x.cutNo === 'cut-a').length, 2);
  assert.equal((await greigeCutPieces('g@x.test', { op: 'return', requestId: R(), no: 'cut-x', key: 'k1' }, deps(db))).removed, 0);
  assert.equal((await greigeCutPieces('g@x.test', { op: 'return', requestId: R(), key: 'k1' }, deps(db))).removed, 2);   // no list number: every cut row of the line
  assert.equal(fabLots(fab(db)).find(l => l.lot === 'LOT-001')!.rfdLeft, 40);
  // given cloth again on another list: the old request, come late, does not take the new mark away
  db.store['pt_flowDemand/k2'] = { cutPc: { no: 'cut-c' } }; delete db.store['pt_flowDemand/k2/fabricReady'];
  await greigeCutPieces('g@x.test', issue({ no: 'cut-c', lines: [{ key: 'k2', sku: 'MAT2', pcs: 8, metres: 10, noPrint: true }] }), deps(db));
  const w = db.writes(); await assert.rejects(greigeCutPieces('g@x.test', back, deps(db)), /given cloth again/); assert.equal(db.writes(), w);
});

test('return come late: a mark the line got since stays, one of a row that is gone goes', async () => {
  const back = (o: any = {}) => ({ op: 'return' as const, requestId: R(), no: 'cut-a', key: 'k5', back: { was: { what: F, metres: 5 } }, ...o });
  for (const mark of [{ what: F, metres: 9, challan: 'RFD-7' }, { what: F, metres: 9, note: 'by hand' }]) {                // sent on a challan, or marked by hand
    const db = fakeTxDb({ ...START(), 'pt_flowDemand/k5': { fabricReady: mark } });
    assert.equal((await greigeCutPieces('g@x.test', back(), deps(db))).removed, 0);
    assert.deepEqual(db.store['pt_flowDemand/k5'].fabricReady, mark); assert.equal(db.store['pt_flowDemand/k5/fabricReady'], undefined);
  }
  const bare = fakeTxDb({ ...START(), 'pt_flowDemand/k5': {} });                                             // cleared since, nothing to give back: stays cleared
  await greigeCutPieces('g@x.test', back(), deps(bare)); assert.equal(bare.writes(), 0);
  const left = fakeTxDb({ ...START(), 'pt_flowDemand/k5': { fabricReady: { cutEntry: 'gone-row' } } });      // its row was removed, the mark was left
  await greigeCutPieces('g@x.test', back(), deps(left)); assert.deepEqual(left.store['pt_flowDemand/k5/fabricReady'], { what: F, metres: 5 });
  // on another list since: the first list's rows still go
  const other = fakeTxDb({ ...START(), ...row('c1', 'LOT-001', 'ISSUE_TO_CUTTING', 3, '2026-12-24', { cutNo: 'cut-a', lineKey: 'k5' }), 'pt_flowDemand/k5': { cutPc: { no: 'cut-z' } } });
  assert.equal((await greigeCutPieces('g@x.test', back({ back: null }), deps(other))).removed, 1);
});

test('sent: pieces off the oldest cut first, a challan once, never more than are cut', async () => {
  const db = fakeTxDb(START()), q = sent(), r = await greigeCutPieces('g@x.test', q, deps(db));
  assert.equal(r.rows, 2);
  const made = fab(db).filter(x => x.bill === 'RFD-7');
  assert.deepEqual(made.map(x => [x.lot, x.pcs, x.qty, x.party]), [['OPENING-2026-12-03', 35, 80.01, 'Test Printer'], ['LOT-002', 7, 16, 'Test Printer']]);
  assert.deepEqual(made[0].size, { w: 58, l: 90 });
  const w = db.writes(); assert.equal((await greigeCutPieces('g@x.test', q, deps(db))).repeat, true);
  await assert.rejects(greigeCutPieces('g@x.test', sent({ pcs: 1 }), deps(db)), /already taken off/);
  await assert.rejects(greigeCutPieces('g@x.test', sent({ challan: 'RFD-8', pcs: 4 }), deps(db)), /Only 3 cut piece/);
  await assert.rejects(greigeCutPieces('g@x.test', sent({ challan: 'RFD-8', l: 60, pcs: 1 }), deps(db)), /Only 0 cut piece/);
  for (const challan of ['RFD-404', 'a/b']) await assert.rejects(greigeCutPieces('g@x.test', sent({ challan, pcs: 1 }), deps(db)), /There is no challan/);   // the page saves the challan first
  assert.equal(db.writes(), w);
});
