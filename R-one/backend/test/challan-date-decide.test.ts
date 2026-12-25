import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideReceiveDate, checkDateDecide } from '../src/erp/actions/challan-date-decide.ts';
import { laneDb, deps, sameWhenTried } from './challan-lane-db.ts';

const NO = 'RFD-202611-004', RC = `pt_flowChallans/${NO}/receipts/r1`, REQ = { requestId: 'req-12345678', no: NO, id: 'r1', approve: true };
const start = (ask: any = { at: 'x', by: 'store@x.com', date: '2026-11-27', status: 'waiting' }) => ({ pt_flowChallans: { [NO]: { no: NO, receipts: { r1: { date: '2026-11-29', items: { K: 5 }, dateAsk: ask } } } } });

test('input in plain words: a refusal needs its reason', () => {
  assert.equal(checkDateDecide(REQ), '');
  assert.match(checkDateDecide({ ...REQ, approve: false, reason: ' ' }), /why the date is refused/);
  assert.match(checkDateDecide({ ...REQ, approve: 'yes' }), /Approve it or turn it down/);
  assert.match(checkDateDecide({ ...REQ, id: 'a/b' }), /Which receipt/);
});
test('approved: the receipt moves to the day asked, the rest of it stays', async () => {
  const db = laneDb(start()); await decideReceiveDate('accounts@x.com', REQ, deps(db));
  const rc = db.get(RC);
  assert.deepEqual([rc.date, rc.items.K, rc.dateAsk.status, rc.dateAsk.decidedBy, rc.dateAsk.by, rc.dateAsk.why], ['2026-11-27', 5, 'approved', 'accounts@x.com', 'store@x.com', undefined]);
});
test('refused: the day stays, the reason is kept', async () => {
  const db = laneDb(start()); await decideReceiveDate('accounts@x.com', { ...REQ, approve: false, reason: ' not on the challan ' }, deps(db));
  const rc = db.get(RC);
  assert.deepEqual([rc.date, rc.dateAsk.status, rc.dateAsk.why], ['2026-11-29', 'refused', 'not on the challan']);
});
test('only the date approver; never a vendor', async () => {
  for (const who of ['nobody@x.com', 'fabric@x.com', 'vendor@x.com']) { const db = laneDb(start()); await assert.rejects(decideReceiveDate(who, REQ, deps(db)), /accounts head/); assert.equal(db.writes.length, 0); }
});
test('already decided, before or at the same moment: nothing written', async () => {
  const a = laneDb(start({ date: '2026-11-27', status: 'refused' })); await assert.rejects(decideReceiveDate('boss@x.com', REQ, deps(a)), /Already decided/);
  const b = laneDb(start(), { race: t => { t.pt_flowChallans[NO].receipts.r1.dateAsk.status = 'refused'; } }); await assert.rejects(decideReceiveDate('boss@x.com', REQ, deps(b)), /Already decided/);
  assert.deepEqual([a.writes.length, b.writes.length, b.get(RC).date], [0, 0, '2026-11-29']);
});
test('the date cannot be written: the decision is not kept either', async () => {
  const db = laneDb(start(), { breakSave: true }); await assert.rejects(decideReceiveDate('boss@x.com', REQ, deps(db)), /went away/);
  assert.equal(db.get(RC).dateAsk.status, 'waiting');
});
test('the same request again writes nothing', async () => {
  const db = laneDb(start()); await decideReceiveDate('boss@x.com', REQ, deps(db)); const n = db.writes.length;
  assert.equal((await decideReceiveDate('boss@x.com', REQ, deps(db))).repeat, true); assert.equal(db.writes.length, n);
});
test('it can be tried without saving', () => sameWhenTried(decideReceiveDate, 'boss@x.com', REQ, start()));
