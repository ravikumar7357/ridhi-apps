/* PUT A CHALLAN RIGHT (plan-challan-correct.ts): edit, cancel, take back a receipt, open again, on a made-up database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { correctChallan } from '../src/erp/actions/plan-challan-correct.ts';
import { planDb, work, challan, WHO, KEY, KEY2, NO, P1 } from './plan-fake.ts';

const CH = 'pt_flowChallans/' + NO, FR = (k: string) => `pt_flowDemand/${k}/fabricReady`;
const db = (x: any = {}, o: any = {}, more: (w: any) => void = () => {}) => { const w = work(); w.pt_flowChallans[NO] = challan(x); more(w); return planDb(w, o); };
const edit = (x: any = {}): any => ({ requestId: 'req-edit-1', op: 'edit', no: NO, seen: challan().at, vendor: P1, date: '2026-10-11', note: ' van 2 ', lines: [{ i: 0, key: KEY, metres: 4.5 }], ...x });
const cancel = (x: any = {}): any => ({ requestId: 'req-canc-1', op: 'cancel', no: NO, why: 'made twice', ...x });
const undo = (x: any = {}): any => ({ requestId: 'req-undo-1', op: 'undo', no: NO, receipt: 'r2', ...x });
const reopen: any = { requestId: 'req-open-1', op: 'reopen', no: NO };
const RC = { r1: { at: '2026-10-12T08:00:00Z', items: { [KEY]: 2 } }, r2: { at: '2026-10-13T05:00:00Z', items: { [KEY]: 3 } } };
const refused = async (d: any, x: any, why: RegExp) => { const was = JSON.stringify(d.tree()); await assert.rejects(correctChallan(WHO, x, d.deps), why); assert.equal(JSON.stringify(d.tree()), was, 'nothing was written'); };
const again = async (d: any, x: any) => { const n = d.writes(); assert.equal((await correctChallan(WHO, x, d.deps)).repeat, true); assert.equal(d.writes(), n, 'a repeat writes nothing'); };

test('edit: metres, date and note change, the line taken off loses its mark; a repeat writes nothing', async () => {
  const d = db({ keepMe: 1 }); await correctChallan(WHO, edit(), d.deps);
  const c = d.at(CH);
  assert.deepEqual([c.lines.length, c.lines[0].metres, c.lines[0].fabric, c.date, c.note, c.keepMe, c.editedBy], [1, 4.5, 'Cotton', '2026-10-11', 'van 2', 1, WHO]);
  assert.deepEqual([d.at(FR(KEY)).metres, d.at(FR(KEY)).note, d.at(FR(KEY2))], [4.5, `Challan ${NO} to Block Company`, null]);
  await again(d, edit());
});
test('edit: refused after a receipt, when closed or cancelled, changed since, with other lines, for fabric at the printer', async () => {
  await refused(db({ receipts: RC }), edit(), /undo the receipt first/);
  await refused(db({ closed: { short: true } }), edit(), /is closed/);
  await refused(db({ cancelled: { at: 'x' } }), edit(), /was cancelled/);
  await refused(db({ editedAt: 'later' }), edit(), /changed by someone else/);
  await refused(db(), edit({ lines: [{ i: 1, key: KEY, metres: 1 }] }), /lines of challan/);
  await refused(db({ fromPrinterStock: true }), edit(), /cannot be edited/);
  await refused(db({}, { during: (t: any) => { t.pt_flowChallans[NO].receipts = RC; } }), edit(), /just now/);
});
test('edit: a line goes only to the printer planned for it, its ruffle to the ruffle\'s own', async () => {
  await refused(db(), edit({ vendor: { code: 'P2', name: 'Second Prints' } }), /SKU-A is planned for Block Company/);
  const ruf = (w: any) => { w.pt_flowChallans[NO].lines[0].ruffleOnly = true; w.pt_ppc[KEY].rufflePrinter = { code: 'P3', name: 'Ruffle House' }; };
  await refused(db({}, {}, ruf), edit(), /SKU-A's ruffle is planned for Ruffle House/);
  assert.equal((await correctChallan(WHO, edit({ vendor: { code: 'P3', name: 'Ruffle House' } }), db({}, {}, ruf).deps)).ok, true);
});
test('cancel: keeps the number, takes off only the marks that name it; a repeat writes nothing', async () => {
  const d = db(); await correctChallan(WHO, cancel(), d.deps);
  assert.deepEqual([d.at(CH).cancelled.why, d.at(CH).no, d.at(FR(KEY)), d.at(FR(KEY2)).challan], ['made twice', NO, null, 'RFD-202610-009']);
  await again(d, cancel()); await refused(d, cancel({ requestId: 'another-req' }), /was cancelled/);
  await refused(db({ receipts: RC }), cancel(), /or close it short/);
});
test('cancel: fabric the printer holds: its copy goes too, and refuses once it is used', async () => {
  const copy = (x: any) => (w: any) => { w.pt_vendorChallans = { P1: { [NO]: { kind: 'held', no: NO, ...x } } }; };
  const d = db({ fromPrinterStock: true }, {}, copy({})); await correctChallan(WHO, cancel(), d.deps);
  assert.equal(d.at(`pt_vendorChallans/P1/${NO}`).cancelled.why, 'made twice'); assert.ok(d.at(CH).cancelled);
  await refused(db({ fromPrinterStock: true }, {}, copy({ received: { at: 'x' } })), cancel(), /already used the fabric/);
  assert.equal((await correctChallan(WHO, cancel(), db({ fromPrinterStock: true }).deps)).ok, true);     // no copy was ever saved
});
test('undo: the newest receipt only; a challan it closed opens again, one closed short stays closed', async () => {
  const d = db({ receipts: RC, closed: { why: 'all received' } }); await correctChallan(WHO, undo(), d.deps);
  assert.deepEqual([Object.keys(d.at(CH).receipts), d.at(CH).closed], [['r1'], undefined]);
  await again(d, undo());
  await refused(db({ receipts: RC }), undo({ receipt: 'r1' }), /Something else was received/);
  const s = db({ receipts: RC, closed: { short: true } }); await correctChallan(WHO, undo(), s.deps); assert.ok(s.at(CH).closed);
});
test('reopen: only a challan closed short; one that is open is left', async () => {
  const d = db({ closed: { short: true } }); await correctChallan(WHO, reopen, d.deps); assert.equal(d.at(CH).closed, undefined); await again(d, reopen);
  await refused(db({ closed: { why: 'all received' } }), reopen, /undo the last receipt instead/);
});
test('sent wrong, a vendor, or no such challan: refused in plain words', async () => {
  for (const [x, why] of [[edit({ lines: [] }), /Every line is unticked/], [edit({ lines: [{ i: 0, key: KEY, metres: 0 }] }), /How many metres/], [edit({ lines: [{ i: 0, key: KEY, metres: 1, pcs: 1.5 }] }), /whole/], [edit({ date: '11/10' }), /date/],
    [cancel({ why: ' ' }), /Say why/], [undo({ receipt: 'a/b' }), /Which receipt/], [cancel({ no: 'EMB-202610-001' }), /number looks wrong/], [{ ...reopen, op: 'x' }, /Unknown/], [cancel({ no: 'RFD-202610-999' }), /not found/]] as [any, RegExp][]) await refused(db(), x, why);
  for (const perms of [null, { vendor: true }]) await refused(db({}, { perms }), cancel(), /office only/);
});
test('each can be tried without saving', async () => {
  for (const [x, c] of [[edit(), {}], [cancel(), {}], [undo(), { receipts: RC }], [reopen, { closed: { short: true } }]] as [any, any][]) { const d = db(c); assert.ok((await d.dry((deps: any) => correctChallan(WHO, x, deps))).length >= 1); assert.equal(d.writes(), 0); }
});
