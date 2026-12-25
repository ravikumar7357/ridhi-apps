import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordEarlier, checkRecordEarlier } from '../src/erp/actions/challan-record-earlier.ts';
import { laneDb, deps, sameWhenTried, TODAY } from './challan-lane-db.ts';

const KEY = 'AMZ-1__S1', REQ = { requestId: 'req-12345678', key: KEY, orderNo: 'AMZ-1', sku: 'S1', item: 'Cushion · Red', print: { kind: 'fabric' }, pcs: 1200, date: '2026-11-15', note: 'old process' };
const start = (plan: any = {}, more: object = {}) => ({ pt_ppc: { [KEY]: { route: 'inhouse', printer: { code: 'P1', name: 'Block Company' }, fabric: { name: 'Cotton', perPc: 0.5 }, ...plan } }, ...more });
const only = (db: any) => Object.values(db.get('pt_flowChallans') || {}) as any[];

test('input in plain words', () => {
  assert.equal(checkRecordEarlier(REQ, TODAY), '');
  assert.match(checkRecordEarlier({ ...REQ, pcs: 1.5 }, TODAY), /pieces made/);
  assert.match(checkRecordEarlier({ ...REQ, date: '2026-12-01' }, TODAY), /after today/);
  assert.match(checkRecordEarlier({ ...REQ, key: 'AMZ-1__S2' }, TODAY), /Which order line/);
  assert.match(checkRecordEarlier({ ...REQ, reservedNo: 'TRFD-202611-001' }, TODAY), /number looks wrong/);
  assert.equal(checkRecordEarlier({ ...REQ, test: true, reservedNo: 'TRFD-202611-001' }, TODAY), '');
});
test('a record-only challan to the plan\'s printer: received and closed at once, metres from the plan', async () => {
  const db = laneDb(start(), { counter: 6 }), out = await recordEarlier('demand@x.com', REQ, deps(db)), c = only(db)[0];
  assert.deepEqual([out.no, c.recordOnly, c.deduct, c.vendor.code, c.lines[0].metres, c.lines[0].fabric, c.receipts.r0.items[KEY], c.receipts.r0.date, !!c.closed], ['RFD-202611-007', true, false, 'P1', 600, 'Cotton', 600, '2026-11-15', true]);
  assert.equal(c.note, 'Given earlier without a challan — record only. 1,200 pcs made already · old process');
});
test('printed on the pieces: they are counted in pieces; typed metres are kept', async () => {
  const db = laneDb(start()); await recordEarlier('boss@x.com', { ...REQ, print: { kind: 'sku' }, metres: 610.456, deduct: true }, deps(db)); const c = only(db)[0];
  assert.deepEqual([c.receipts.r0.items[KEY], c.lines[0].metres, c.deduct], [1200, 610.46, true]);
});
test('a number in use: the counter goes on to the next; the page\'s own number is refused, not changed', async () => {
  const had = { pt_flowChallans: { 'RFD-202611-001': { no: 'RFD-202611-001', lines: [] } } };
  assert.equal((await recordEarlier('boss@x.com', REQ, deps(laneDb(start({}, had))))).no, 'RFD-202611-002');
  await assert.rejects(recordEarlier('boss@x.com', { ...REQ, reservedNo: 'RFD-202611-001' }, deps(laneDb(start({}, had)))), /was taken/);
});
test('refused: no right, no plan, no printing, no printer, in Cut to size, no metres known', async () => {
  const cut = (cutPc: object, ch: object = {}) => start({}, { pt_flowDemand: { [KEY]: { cutPc } }, pt_flowChallans: ch });
  for (const [who, s, re] of [['fabric@x.com', start(), /have Demand/], ['vendor@x.com', start(), /have Demand/], ['boss@x.com', {}, /not planned/], ['boss@x.com', start({ route: 'stitch' }), /not planned/],
    ['boss@x.com', start({ printer: null }), /no printer/], ['boss@x.com', cut({ status: 'wait' }), /Cut to size/], ['boss@x.com', cut({ status: 'sending', no: 'GC-1', sendingAt: '2026-11-30' }), /Cut to size/],
    ['boss@x.com', start({ fabric: { name: 'Cotton' } }), /Type the metres/]] as const) {
    const db = laneDb(s); await assert.rejects(recordEarlier(who, REQ, deps(db)), re); assert.equal(db.writes.length, 0); }
  const sent = laneDb(cut({ status: 'sent', challan: 'RFD-202611-009' }, { 'RFD-202611-009': { no: 'RFD-202611-009' } })); await recordEarlier('boss@x.com', REQ, deps(sent)); assert.equal(sent.writes.length, 1);
});
test('the same request again gives the same number and writes nothing', async () => {
  const db = laneDb(start()), a = await recordEarlier('boss@x.com', REQ, deps(db)), b = await recordEarlier('boss@x.com', REQ, deps(db));
  assert.deepEqual([b.no, b.repeat, only(db).length], [a.no, true, 1]);
});
test('it can be tried without saving', () => sameWhenTried(recordEarlier, 'boss@x.com', { ...REQ, reservedNo: 'RFD-202611-030' }, start()));
