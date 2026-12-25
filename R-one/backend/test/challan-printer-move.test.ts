import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printerMove, checkPrinterMove } from '../src/erp/actions/challan-printer-move.ts';
import { laneDb, deps, sameWhenTried } from './challan-lane-db.ts';

const KEY = 'AMZ-1__S1', AT = `pt_flowDemand/${KEY}/printerMove`;
const ASK = { requestId: 'req-12345678', op: 'ask', key: KEY, orderNo: 'AMZ-1', sku: 'S1', to: { code: 'P2', name: 'Second Prints' }, pcs: 30, metres: 15 } as const;
const NO = { requestId: 'req-87654321', op: 'refuse', key: KEY, why: ' blocks are ready ' } as const;
const start = (req?: object) => ({ pt_ppc: { [KEY]: { printer: { code: 'P1', name: 'Block Company' }, fabric: { name: 'Cotton' } } }, ...(req ? { pt_flowDemand: { [KEY]: { printerMove: req, fabricReady: null } } } : {}) });
const waiting = { status: 'waiting', sku: 'S1', to: { code: 'P2' }, from: { code: 'P1' }, by: 'demand@x.com', at: 'x' };

test('input in plain words', () => {
  assert.deepEqual([checkPrinterMove(ASK), checkPrinterMove(NO)], ['', '']);
  assert.match(checkPrinterMove({ ...ASK, op: 'approve' }), /or refuse one/);
  assert.match(checkPrinterMove({ ...ASK, to: {} }), /Which printer/);
  assert.match(checkPrinterMove({ ...ASK, pcs: 0, metres: 0 }), /Nothing is asked/);
  assert.match(checkPrinterMove({ ...ASK, sku: 'S2' }), /Which order line/);
});
test('asked: it waits, with the printer and fabric of the plan as it is now', async () => {
  const db = laneDb(start()); await printerMove('demand@x.com', ASK, deps(db)); const r = db.get(AT);
  assert.deepEqual([r.status, r.from, r.to, r.fabric, r.pcs, r.metres, r.by, 'printerOnly' in r], ['waiting', { code: 'P1', name: 'Block Company' }, { code: 'P2', name: 'Second Prints' }, 'Cotton', 30, 15, 'demand@x.com', false]);
});
test('asked again after a refusal: a new request in its place', async () => {
  const db = laneDb(start({ ...waiting, status: 'refused', why: 'no' })); await printerMove('demand@x.com', ASK, deps(db)); const r = db.get(AT);
  assert.deepEqual([r.status, r.why], ['waiting', undefined]);
});
test('refused with its reason, by those who may', async () => {
  const db = laneDb(start(waiting)); await printerMove('printers@x.com', NO, deps(db)); const r = db.get(AT);
  assert.deepEqual([r.status, r.why, r.decidedBy, r.by], ['refused', 'blocks are ready', 'printers@x.com', 'demand@x.com']);
});
test('stopped: no right, already waiting, being approved, the same printer, nothing waiting, no plan', async () => {
  const now = new Date(Date.parse('2026-11-30T05:58:00Z')).toISOString(), busy = { ...waiting, status: 'approving', claimAt: now };
  for (const [who, x, s, re] of [['printers@x.com', ASK, start(), /have Demand/], ['demand@x.com', NO, start(waiting), /Only Ravi/], ['vendor@x.com', NO, start(waiting), /Only Ravi/], ['demand@x.com', ASK, start(waiting), /already waits/],
    ['demand@x.com', ASK, start(busy), /being approved/], ['printers@x.com', NO, start(busy), /not waiting any more/], ['demand@x.com', { ...ASK, to: { code: 'P1' } }, start(), /already with/],
    ['printers@x.com', NO, start(), /not waiting any more/], ['demand@x.com', ASK, {}, /not planned/]] as any[]) {
    const db = laneDb(s); await assert.rejects(printerMove(who, x, deps(db)), re); assert.equal(db.writes.length, 0); }
});
test('cannot be asked, as on the card: cloth is with its printer, not printed, in Cut to size', async () => {
  const given = (x: object, l: object = {}) => ({ ...start(), pt_flowChallans: { 'RFD-202611-004': { no: 'RFD-202611-004', vendor: { code: 'P1', name: 'Block Company' }, lines: [{ key: KEY, sku: 'S1', metres: 5, ...l }], ...x } } });
  const s = start() as any; const stitch = { pt_ppc: { [KEY]: { ...s.pt_ppc[KEY], route: 'stitch' } } };
  for (const [st, re] of [[given({}), /already went to Block Company \(RFD-202611-004\)/], [given({ closed: { at: 'x' } }), /already went/], [stitch, /not printed/], [{ ...s, pt_flowDemand: { [KEY]: { cutPc: { status: 'cut' } } } }, /Cut to size/]] as any[]) {
    const db = laneDb(st); await assert.rejects(printerMove('demand@x.com', ASK, deps(db)), re); assert.equal(db.writes.length, 0); }
  for (const st of [given({ cancelled: { at: 'x' } }), given({ moved: { [KEY]: {} } }), given({}, { ruffleOnly: true })]) { const db = laneDb(st); await printerMove('demand@x.com', ASK, deps(db)); assert.equal(db.writes.length, 1); }
});
test('left half-approved for more than ten minutes: it can be refused', async () => {
  const db = laneDb(start({ ...waiting, status: 'approving', claimAt: '2026-11-30T05:00:00.000Z' })); await printerMove('boss@x.com', NO, deps(db));
  assert.equal(db.get(AT).status, 'refused');
});
test('decided by somebody at the same moment: theirs stays', async () => {
  const db = laneDb(start(waiting), { race: t => { t.pt_flowDemand[KEY].printerMove.status = 'done'; } }); await assert.rejects(printerMove('boss@x.com', NO, deps(db)), /Somebody else/);
  assert.equal(db.get(AT).status, 'done');
});
test('the same request again writes nothing, also when it was refused in between', async () => {
  const db = laneDb(start()); await printerMove('boss@x.com', ASK, deps(db)); assert.equal((await printerMove('boss@x.com', ASK, deps(db))).repeat, true);
  await printerMove('boss@x.com', NO, deps(db));
  assert.equal((await printerMove('boss@x.com', NO, deps(db))).repeat, true); assert.equal((await printerMove('boss@x.com', ASK, deps(db))).repeat, true);
  assert.deepEqual([db.writes.length, db.get(AT).status], [2, 'refused']);
});
test('both can be tried without saving', async () => { await sameWhenTried(printerMove, 'boss@x.com', ASK, start()); await sameWhenTried(printerMove, 'boss@x.com', NO, start(waiting)); });
