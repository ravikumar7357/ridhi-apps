/* EMBROIDERY CHALLANS (plan-emb-challan.ts): send, receive, cancel, on a made-up database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { embChallan } from '../src/erp/actions/plan-emb-challan.ts';
import { planDb, work, WHO, KEY, KEY2 } from './plan-fake.ts';

const NO = 'EMB-202610-001', CH = 'pt_flowChallans/' + NO, E1 = { code: 'E1', name: 'Needle House' };
const emb = (x: any = {}) => ({ no: NO, kind: 'emb', date: '2026-10-12', orderNo: 'AMZ-1', vendor: E1, lines: [{ key: KEY, sku: 'SKU-A', metres: 2, pcs: 4 }, { key: KEY2, sku: 'SKU-B', metres: 1, pcs: 2 }], ...x });
const db = (x: any = null, o: any = {}) => { const w = work(); if (x) w.pt_flowChallans[NO] = emb(x); return planDb(w, o); };
const line = (x: any = {}) => ({ key: KEY, sku: 'sku-a', item: 'Cushion', fabric: 'Cotton', print: 'FAB-1', metres: 3, pcs: 6, sent: 0, canSend: 4.3, most: 10, ...x });
const send = (x: any = {}): any => ({ requestId: 'req-send-1', op: 'send', date: '2026-10-13', orderNo: 'amz-1', vendor: E1, note: ' by hand ', lines: [line()], ...x });
const recv = (items: any, x: any = {}): any => ({ requestId: 'req-recv-1', op: 'receive', no: NO, date: '2026-10-13', items, ...x });
const cancel: any = { requestId: 'req-canc-1', op: 'cancel', no: NO };
const refused = async (d: any, x: any, why: RegExp) => { const was = JSON.stringify(d.tree()); await assert.rejects(embChallan(WHO, x, d.deps), why); assert.equal(JSON.stringify(d.tree()), was, 'nothing was written'); };
const again = async (d: any, x: any) => { const n = d.writes(); assert.equal((await embChallan(WHO, x, d.deps)).repeat, true); assert.equal(d.writes(), n, 'a repeat writes nothing'); };

test('send: a new challan in the page\'s shape; a repeat makes no second one', async () => {
  const d = db(); assert.equal((await embChallan(WHO, send(), d.deps)).no, NO);
  const c = d.at(CH);
  assert.deepEqual([c.kind, c.orderNo, c.vendor, c.note, c.lines], ['emb', 'AMZ-1', E1, 'by hand', [{ key: KEY, sku: 'SKU-A', item: 'Cushion', fabric: 'Cotton', print: 'FAB-1', metres: 3, pcs: 6 }]]);
  await again(d, send());
});
test('send: under the page\'s number or refused; a test order has its own numbers; a taken number is skipped', async () => {
  assert.equal((await embChallan(WHO, send({ reservedNo: 'EMB-202610-030' }), db().deps)).no, 'EMB-202610-030');
  await refused(db(), send({ reservedNo: 'EMB-202609-030' }), /does not fit/);
  await refused(db({ lines: [] }), send({ reservedNo: NO }), /was taken/);
  assert.equal((await embChallan(WHO, send(), db({ lines: [] }).deps)).no, 'EMB-202610-002');
  assert.equal((await embChallan(WHO, send({ test: true }), db().deps)).no, 'TEMB-202610-001');
});
test('send: refused when cloth of the line went out since the page looked, or more is asked than there is', async () => {
  await refused(db({}), send(), /the page showed 0 m/);
  assert.equal((await embChallan(WHO, send(), db({ cancelled: { at: 'x' } }).deps)).ok, true);
  assert.equal((await embChallan(WHO, send({ lines: [line({ sent: 2, canSend: 3 })] }), db({}).deps)).ok, true);
  for (const [x, why] of [[{ metres: 5 }, /only 4\.3 m/], [{ metres: 0 }, /How many metres/], [{ pcs: 11 }, /at most 10/], [{ pcs: 0 }, /How many pieces/], [{ sent: undefined }, /sent wrong/]] as [any, RegExp][]) await refused(db(), send({ lines: [line(x)] }), why);
});
test('receive: part of it stays open, the rest closes it; never more than was sent for', async () => {
  const d = db({}); await embChallan(WHO, recv({ [KEY]: 3 }), d.deps);
  assert.equal(d.at(CH).closed, undefined); await again(d, recv({ [KEY]: 3 }));
  await refused(d, recv({ [KEY]: 2 }, { requestId: 'req-recv-2' }), /SKU-A: 2 pieces typed, at most 1/);
  await embChallan(WHO, recv({ [KEY]: 1, [KEY2]: 2 }, { requestId: 'req-recv-3' }), d.deps);
  assert.equal(d.at(CH).closed.short, false); assert.equal(Object.keys(d.at(CH).receipts).length, 2);
  await refused(d, recv({ [KEY]: 1 }, { requestId: 'req-recv-4' }), /closed already/);
});
test('receive: nothing more is coming: closed short, also with no pieces; a repeat writes nothing', async () => {
  const d = db({}); await embChallan(WHO, recv({}, { close: true }), d.deps);
  assert.equal(d.at(CH).closed.short, true); assert.equal(d.at(CH).receipts, undefined); await again(d, recv({}, { close: true }));
});
test('receive: what cannot be taken in', async () => {
  await refused(db({}), recv({}), /Type the pieces/); await refused(db({}), recv({ [KEY]: 1.5 }), /whole/); await refused(db({}), recv({ OTHER: 1 }), /Not on EMB/);
  await refused(db({ cancelled: { at: 'x' } }), recv({ [KEY]: 1 }), /was cancelled/); await refused(db({ kind: undefined }), recv({ [KEY]: 1 }), /not here/);
  await refused(db({}, { during: (t: any) => { t.pt_flowChallans[NO].receipts = { r: { items: { [KEY]: 4 } } }; } }), recv({ [KEY]: 4 }), /just now/);
});
test('cancel: keeps its number, only while nothing came back', async () => {
  const d = db({}); await embChallan(WHO, cancel, d.deps); assert.ok(d.at(CH).cancelled); await again(d, cancel);
  await refused(db({ receipts: { r: { items: { [KEY]: 1 } } } }), cancel, /pieces received/); await refused(db({ closed: { short: true } }), cancel, /is closed/); await refused(db(), cancel, /not here/);
});
test('rights: "Printed fabric in", never a vendor', async () => {
  for (const perms of [null, { vendor: true, tabs: ['flchl'] }, { tabs: ['flppc'] }]) await refused(db({}, { perms }), cancel, /Printed fabric in/);
  assert.equal((await embChallan(WHO, cancel, db({}, { perms: { tabs: ['flchl'] } }).deps)).ok, true);
});
test('each can be tried without saving', async () => {
  for (const [x, c] of [[send(), null], [recv({ [KEY]: 1 }), {}], [cancel, {}]] as [any, any][]) { const d = db(c); assert.equal((await d.dry((deps: any) => embChallan(WHO, x, deps))).length, 1); assert.equal(d.writes(), 0); }
});
