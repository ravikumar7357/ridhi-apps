import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeShort, checkCloseShort } from '../src/erp/actions/challan-close-short.ts';
import { laneDb, deps, sameWhenTried } from './challan-lane-db.ts';

const NO = 'RFD-202611-004', REQ = { requestId: 'req-12345678', no: NO, why: ' the printer kept it ' };
const start = (x: object = {}) => ({ pt_flowChallans: { [NO]: { no: NO, lines: [{ key: 'A__S1', metres: 50 }], receipts: { r1: { items: { A__S1: 20 } } }, ...x } } });

test('input in plain words: number, reason, request id', () => {
  assert.equal(checkCloseShort(REQ), '');
  assert.match(checkCloseShort({ ...REQ, why: '  ' }), /Say why/);
  assert.match(checkCloseShort({ ...REQ, no: 'RFD-1/x' }), /number looks wrong/);
  assert.match(checkCloseShort({ ...REQ, requestId: 'x' }), /no id/);
});
test('it is closed short, with who and why; the receipts stay', async () => {
  const db = laneDb(start()); await closeShort('fabric@x.com', REQ, deps(db));
  const c = db.get('pt_flowChallans/' + NO);
  assert.deepEqual([c.closed.why, c.closed.short, c.closed.by, c.receipts.r1.items.A__S1], ['the printer kept it', true, 'fabric@x.com', 20]);
  assert.deepEqual(db.writes, [`pt_flowChallans/${NO}/closed`]);
});
test('only those with "Printed fabric in"; never a vendor', async () => {
  for (const who of ['nobody@x.com', 'demand@x.com', 'vendor@x.com']) { const db = laneDb(start()); await assert.rejects(closeShort(who, REQ, deps(db)), /Printed fabric in/); assert.equal(db.writes.length, 0); }
});
test('not there, cancelled or already closed: refused, nothing written', async () => {
  for (const [db, re] of [[laneDb({}), /not found/], [laneDb(start({ cancelled: { at: 'x' } })), /cancelled/], [laneDb(start({ closed: { why: 'all received' } })), /already closed/]] as const) {
    await assert.rejects(closeShort('boss@x.com', REQ, deps(db)), re); assert.equal(db.writes.length, 0); }
});
test('closed by somebody at the same moment: theirs stays', async () => {
  const db = laneDb(start(), { race: t => { t.pt_flowChallans[NO].closed = { why: 'all received' }; } });
  await assert.rejects(closeShort('boss@x.com', REQ, deps(db)), /changed by someone else/);
  assert.equal(db.get(`pt_flowChallans/${NO}/closed`).why, 'all received');
});
test('the same request again writes nothing', async () => {
  const db = laneDb(start()); await closeShort('boss@x.com', REQ, deps(db));
  const again = await closeShort('boss@x.com', REQ, deps(db));
  assert.equal(again.repeat, true); assert.equal(db.writes.length, 1);
});
test('it can be tried without saving', () => sameWhenTried(closeShort, 'boss@x.com', REQ, start()));
