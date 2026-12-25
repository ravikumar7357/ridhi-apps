import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vendorOrderRequest, checkVrq, VRQ_VENDOR, VRQ_NO_RAISE, VRQ_NO_APPROVE, VRQ_NOT_YOURS, VRQ_GONE } from '../src/erp/actions/vendor-order-request.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), ME = 'team@example.test', Q = 'pt_vendorOrderReqs/';
const START: any = {
  'pt_masters/vendor': { r0: { code: 'V1', desc: 'Made Up Prints', category: 'Printer' }, r1: { code: 'V9', desc: 'Closed', active: false } },
  'pt_salesOrders/s1': { status: 'approved', lines: [{ sku: 'CPC-01', qty: 10 }] },
  'pt_vendorOrders/V1/old': { id: 'old', status: 'Placed', lines: [{ sku: 'CPC-01', qty: 4 }] },
  [Q + 'q1']: { id: 'q1', reqNo: 'VRQ-1', status: 'pending', requestedBy: 'Team@Example.test', lines: [], log: [{ what: 'Raised' }] },
  [Q + 'q2']: { id: 'q2', reqNo: 'VRQ-2', status: 'approved', requestedBy: ME },
};
const cut = (qty: number, more = {}) => ({ lineId: 'a', kind: 'cut', sku: 'CPC-01', qty, deliveryDate: '2026-12-30', priority: 'P1', notes: '', dispatchedQty: 0, ...more });
const NEW = { op: 'submit', vendorCode: 'V1', service: 'Block print', kind: 'cut', channel: 'Amazon', filler: '', notes: 'soon', why: 'festival', lines: [cut(5)] };
const TEAM = { tabs: ['vreq'] }, BOSS = { vreqApprove: true, tabs: [] };
const go = (db: any, body: any, perms: any = TEAM, email = ME) => vendorOrderRequest(email, { requestId: 'req-000001', ...body }, { tx: db.tx, perms: async () => perms, now: () => NOW });
const refused = async (body: any, re: RegExp | string, perms: any = TEAM, email = ME) => { const db = fakeTxDb(START);
  await assert.rejects(go(db, body, perms, email), (e: Error) => (typeof re === 'string' ? e.message === re : re.test(e.message)) || assert.fail(e.message)); assert.equal(db.writes(), 0); };

test('raised in the page\'s own shape, with its own id and number', async () => {
  const db = fakeTxDb(START), out = await go(db, NEW), r = db.store[Q + out.id];
  assert.match(out.id, /^vrq_\d+_[0-9a-z]{5}$/); assert.match(out.reqNo, /^VRQ-261225-[0-9A-Z]{3}$/); assert.equal(typeof r.requestKey, 'string');
  assert.deepEqual({ ...r, requestKey: 0 }, { id: out.id, reqNo: out.reqNo, status: 'pending', vendorCode: 'V1', vendorName: 'Made Up Prints', category: 'Printer', service: 'Block print', orderType: 'cut', channel: 'Amazon',
    notes: 'soon', why: 'festival', lines: [cut(5)], requestedBy: ME, requestedAt: ISO, log: [{ at: ISO, by: ME, what: 'Raised for Made Up Prints' }], requestKey: 0 });
});

test('the same request again finds the first; another one gets another number', async () => {
  const db = fakeTxDb(START), a = await go(db, NEW), b = await go(db, NEW), c = await go(db, { ...NEW, requestId: 'req-000002' });
  assert.deepEqual([b.repeat, b.id, b.reqNo], [true, a.id, a.reqNo]); assert.equal(c.repeat, false); assert.notEqual(c.id, a.id); assert.equal(db.writes(), 2);
  const taken = fakeTxDb({ ...START, [Q + 'q3']: { id: 'q3', reqNo: a.reqNo, status: 'pending' } }); assert.notEqual((await go(taken, NEW)).reqNo, a.reqNo);
});

test('the printer cap: for cut pieces to print, not for either Shopify shop, not for other work', async () => {
  await refused({ ...NEW, lines: [cut(8)] }, /^Over the cap: CPC-01/);                     // 4 + 8 is more than 10 + 10%
  { const S1 = START['pt_salesOrders/s1'], flow = fakeTxDb({ ...START, 'pt_salesOrders/s1': { ...S1, orderDate: '11/10/2026' } });      // dated since the Production flow began: PPC's, not demand
    await assert.rejects(go(flow, NEW), /^Error: Over the cap: CPC-01: approved demand 0/); assert.equal(flow.writes(), 0); }
  for (const more of [{ channel: 'Shopify' }, { channel: 'CPC Shopify' }, { service: 'Stitching' }]) assert.equal((await go(fakeTxDb(START), { ...NEW, ...more, lines: [cut(8)] })).ok, true);
  const db = fakeTxDb(START), out = await go(db, { ...NEW, channel: '' }); assert.equal('channel' in db.store[Q + out.id], false);   // the quick Give names no channel
});

test('raising is refused: a vendor, no section, a closed vendor, a line or a filler missing', async () => {
  await refused(NEW, VRQ_VENDOR, { vendor: true, tabs: ['vreq'] }); await refused(NEW, VRQ_NO_RAISE, { tabs: ['vord'] }); await refused(NEW, VRQ_NO_RAISE, null);
  await refused({ ...NEW, vendorCode: 'V9' }, /not active/); await refused({ ...NEW, lines: [] }, /at least one line/); await refused({ ...NEW, service: 'Filling' }, /which filler/); await refused({ ...NEW, lines: [cut(0)] }, /pieces are whole/);
  assert.match(checkVrq({ requestId: 'req-000001', op: 'reject', id: 'q1', reason: ' ' }), /Say why/); assert.match(checkVrq({ requestId: 'req-000001', op: 'x' }), /What should/); assert.match(checkVrq({ requestId: 'req-000001', op: 'withdraw', id: 'a/b' }), /Which request/);
});

test('rejected by an approver, with the reason in its log, once', async () => {
  const db = fakeTxDb(START), x = { op: 'reject', id: 'q1', reason: ' too many ' };
  await go(db, x, BOSS); const r = db.store[Q + 'q1'];
  assert.deepEqual([r.status, r.rejectedBy, r.rejectedAt, r.rejectReason, r.log], ['rejected', ME, ISO, 'too many', [{ what: 'Raised' }, { at: ISO, by: ME, what: 'Rejected — too many' }]]);
  assert.equal((await go(db, x, BOSS)).repeat, true); assert.equal(db.writes(), 1);
  await assert.rejects(go(db, { ...x, requestId: 'req-000002' }, BOSS), /not waiting for approval any more \(rejected\)/);
  await refused(x, VRQ_NO_APPROVE); await refused({ ...x, id: 'nope' }, VRQ_GONE, BOSS); await refused({ ...x, id: 'q2' }, /VRQ-2 is not waiting/, BOSS);
});

test('taken back by whoever raised it, or an approver, while it waits', async () => {
  const x = { op: 'withdraw', id: 'q1' };
  for (const [p, who] of [[TEAM, ME], [BOSS, 'boss@example.test']] as any[]) { const db = fakeTxDb(START); await go(db, x, p, who); const r = db.store[Q + 'q1']; assert.deepEqual([r.status, r.withdrawnBy, r.withdrawnAt, r.log.at(-1).what], ['withdrawn', who, ISO, 'Withdrawn']); }
  await refused(x, VRQ_NOT_YOURS, TEAM, 'other@example.test'); await refused({ ...x, id: 'q2' }, /already been answered/);
  const lost = fakeTxDb(START, { casChanged: true }); await assert.rejects(go(lost, x), /changed by somebody else/); assert.equal(lost.commits(), 0);
});

test('every act can be tried without saving', async () => {
  for (const [body, p] of [[NEW, TEAM], [{ op: 'reject', id: 'q1', reason: 'no' }, BOSS], [{ op: 'withdraw', id: 'q1' }, TEAM]] as any[]) {
    const db = fakeTxDb(START), dry = new DryRun((work, email) => db.tx(async sql => work({ query: async (t: string, a: any[]) => (/statement_timeout/.test(t) ? [{}] : sql.query(t, a)) } as any), email));
    await go({ tx: dry.tx }, body, p); assert.equal(dry.changes.length, 1, body.op); assert.equal(db.writes(), 0);
  }
});
