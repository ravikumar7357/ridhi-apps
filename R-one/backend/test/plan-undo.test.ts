/* THE PRINTER'S PAPERS (plan-papers.ts), UNDO A PLAN and CHANGE THE PRINTER (plan-undo.ts), on a made-up database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { undoPlan, changePrinter } from '../src/erp/actions/plan-undo.ts';
import { checkPapers, linesMatch } from '../src/erp/actions/plan-papers.ts';
import { planDb, work, challan, vline, plan, item, WHO, KEY, KEY2, NO, PRN, P1, P2 } from './plan-fake.ts';

const AT = plan().at, VO = 'pt_vendorOrders/P1/vpo_1';
const undo = (x: any = {}) => ({ requestId: 'req-undo-1', key: KEY, expectAt: AT, printEdit: [{ no: PRN, remove: [KEY], vo: { running: [vline([KEY2], 7)], cut: [] } }], ...x });
const move = (x: any = {}) => ({ requestId: 'req-move-1', key: KEY, orderNo: 'AMZ-1', sku: 'SKU-A', expectAt: AT, from: 'P1', to: P2, why: 'no capacity',
  printEdit: [{ no: PRN, remove: [KEY], vo: { running: [vline([KEY2], 7)], cut: [] } }], printNew: [{ orderNo: 'AMZ-1', printer: P2, items: { [KEY]: item(5) }, vo: { channel: 'Amazon', running: [vline([KEY], 5)], cut: [] } }], ...x });
const refused = async (db: any, run: Promise<any>, why: RegExp) => { const was = JSON.stringify(db.tree()); await assert.rejects(run, why); assert.equal(JSON.stringify(db.tree()), was, 'nothing was written'); };

test('undo: the plan, its marks and its reservation go; its line comes off the print order and the Vendor Order', async () => {
  const db = planDb(work()), out = await undoPlan(WHO, undo(), db.deps);
  assert.deepEqual([out.ok, out.printOrders], [true, [PRN]]);
  assert.deepEqual([db.at('pt_ppc/' + KEY), db.at('pt_flowDemand/' + KEY), db.at('pt_accReserve/' + KEY)], [null, null, null]);
  assert.deepEqual(Object.keys(db.at(`pt_flowPrintOrders/${PRN}/items`)), [KEY2]);
  const vo = db.at(VO);
  assert.deepEqual([vo.lines.length, vo.lines[0].meters, vo.status, vo.printerNote], [1, 7, 'Placed', 'kept']);
  assert.equal(db.at('pt_ppc/' + KEY2).sku, 'SKU-B');
});
test('undo: the same request again writes nothing', async () => {
  const db = planDb(work()); await undoPlan(WHO, undo(), db.deps); const n = db.writes();
  assert.equal((await undoPlan(WHO, undo(), db.deps)).repeat, true); assert.equal(db.writes(), n);
});
test('undo: the last line gone cancels the print order and its Vendor Order', async () => {
  const w = work(); delete w.pt_flowPrintOrders[PRN].items[KEY2];
  const db = planDb(w); await undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: [], cut: [] } }] }), db.deps);
  assert.equal(db.at(`pt_flowPrintOrders/${PRN}/cancelled`).why, 'no line left'); assert.equal(db.at(VO).status, 'Cancelled');
});
test('undo: refused while its fabric is on a challan or the line is in Cut to size, when the plan is another one, and without PPC', async () => {
  const on = work(); on.pt_flowChallans[NO] = challan(); const a = planDb(on); await refused(a, undoPlan(WHO, undo(), a.deps), /is on challan RFD-202610-001/);
  const emb = work(); emb.pt_flowChallans['EMB-202610-001'] = { ...challan(), no: 'EMB-202610-001', kind: 'emb' }; assert.equal((await undoPlan(WHO, undo(), planDb(emb).deps)).ok, true);
  const cut: any = work(); cut.pt_flowDemand[KEY].cutPc = { status: 'open' }; const b = planDb(cut); await refused(b, undoPlan(WHO, undo(), b.deps), /Cut to size/);
  const c = planDb(work()); await refused(c, undoPlan(WHO, undo({ expectAt: 'older' }), c.deps), /changed by someone else/);
  for (const perms of [null, { vendor: true, admin: true }, { tabs: ['flchl'] }]) { const d = planDb(work(), { perms }); await refused(d, undoPlan(WHO, undo(), d.deps), /PPC section/); }
});
test('undo: only the line\'s own items may be on the papers', async () => {
  const db = planDb(work());
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY2] }] }), db.deps), /not being changed/);
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, put: { [KEY]: item(1) } }] }), db.deps), /only takes lines off/);
});
test('a change at the very moment of saving undoes everything', async () => {
  const db = planDb(work(), { during: t => { t.pt_vendorOrders.P1.vpo_1.lines[0].vSent = 3; } });
  await refused(db, undoPlan(WHO, undo(), db.deps), /VPO-261012-001 was changed by someone else/);
});

test('papers: an order the printer has started is left alone when the page left it alone, and never rewritten', async () => {
  const w = work(); w.pt_vendorOrders.P1.vpo_1.lines[0].deliveries = [{ qty: 1 }];
  const a = planDb(w); await refused(a, undoPlan(WHO, undo(), a.deps), /has started delivering/);
  const b = planDb(w); await undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: null, cut: [] } }] }), b.deps);
  assert.deepEqual(b.at(VO), w.pt_vendorOrders.P1.vpo_1);
  const c = planDb(work()); await refused(c, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: null, cut: [] } }] }), c.deps), /was changed by someone else/);
});
test('papers: the Vendor Order lines must be there and add up to the print order', async () => {
  const db = planDb(work());
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY] }] }), db.deps), /were not sent/);
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: [vline([KEY2], 9)], cut: [] } }] }), db.deps), /says 9 m, its print order 7/);
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: [vline([KEY], 7)], cut: [] } }] }), db.deps), /not on its print order/);
  await refused(db, undoPlan(WHO, undo({ printEdit: [{ no: PRN, remove: [KEY], vo: { running: [], cut: [] } }] }), db.deps), /says 0 m/);
  assert.equal(linesMatch('cut', [{ flowPart: 'k|sku', qty: 4 }], { k: { unit: 'pcs', pcs: 4, print: { kind: 'sku' }, extras: [{ metres: 2 }] } }), '');
  assert.equal(linesMatch('running', [{ flowPart: 'k|ruffle', meters: 2 }], { 'k~ruffle': { ruffle: true, metres: 2, extras: [{ metres: 2 }] } }), '');
});
test('papers: what is sent wrong is refused in plain words', () => {
  const vo = (l: any) => ({ printEdit: [{ no: PRN, vo: { running: [l], cut: [] } }] });
  for (const [x, why] of [[{ printEdit: [{ no: 'x' }] }, /number looks wrong/], [{ printEdit: [{ no: PRN }, { no: PRN }] }, /twice/], [{ printNew: [{ orderNo: 'A', printer: { code: 'a/b' }, items: { k: {} } }] }, /code looks wrong/],
    [vo({ ...vline([KEY], 5), kind: 'cut' }), /one kind only/], [vo(vline([KEY], 0)), /how much/], [vo(vline([KEY], 1, { deliveryDate: '20/10' })), /due date/], [vo(vline([KEY], 1, { flowPart: '' })), /which order line/], [{ printEdit: [{ no: PRN, vo: { running: 3, cut: [] } }] }, /sent wrong/]] as [any, RegExp][]) assert.match(checkPapers(x), why);
});

test('change printer: off the challan (its cloth stands), a new print order and Vendor Order, the plan follows', async () => {
  const w = work(); w.pt_flowChallans[NO] = challan();
  const db = planDb(w), out = await changePrinter(WHO, move(), db.deps);
  assert.deepEqual([out.moved, out.closed, out.printOrders], [[NO], [], [PRN, 'PRN-202610-001']]);
  const c = db.at('pt_flowChallans/' + NO);
  assert.deepEqual([c.moved[KEY].from.code, c.moved[KEY].to, c.moved[KEY].metres, c.moved[KEY].unit, c.moved[KEY].why, c.closed], ['P1', P2, 5, 'm', 'no capacity', undefined]);
  assert.equal(db.at(`pt_ppc/${KEY}/printer`).why, 'changed from Block Company on 2026-10-13 — no capacity');
  assert.equal(db.at(`pt_flowDemand/${KEY}/fabricReady`), null);
  const po = db.at('pt_flowPrintOrders/PRN-202610-001'), nu = db.at(`pt_vendorOrders/P2/${po.vo.running.id}`);
  assert.deepEqual([po.printer, nu.orderNo, nu.orderType, nu.channel, nu.flowPrintOrder, nu.lines[0].notes, nu.orderDate], [P2, 'VPO-261013-001', 'running', 'Amazon', 'PRN-202610-001', 'AMZ-1 · SKU-A (PPC PRN-202610-001)', '13/10/2026']);
  const kept = db.at(VO).lines[0]; assert.equal(kept.meters, 7);
  const n = db.writes(); assert.equal((await changePrinter(WHO, move(), db.deps)).repeat, true); assert.equal(db.writes(), n);
});
test('change printer: a challan with nothing else to come closes', async () => {
  const w = work(); w.pt_flowChallans[NO] = challan({ receipts: { r1: { items: { [KEY2]: 7 } } } });
  const db = planDb(w); assert.deepEqual((await changePrinter(WHO, move(), db.deps)).closed, [NO]);
  assert.equal(db.at(`pt_flowChallans/${NO}/closed`).why, 'all received or moved to another printer');
});
test('change printer: refused when cloth came back, on fabric the printer holds, not printed, already there, another plan, a vendor', async () => {
  const on = (x: any, p: any = {}) => { const w = work(); w.pt_flowChallans[NO] = challan(x); Object.assign(w.pt_ppc[KEY], p); return planDb(w); };
  for (const [db, x, why] of [[on({ receipts: { r1: { items: { [KEY]: 1 } } } }), {}, /has come back on/], [on({ fromPrinterStock: true }), {}, /already holds/], [on({}, { route: 'stitch' }), {}, /not printed/],
    [on({}), { to: { code: 'P1', name: 'Block Company' } }, /already with/], [on({}), { from: 'P9' }, /changed by someone else/], [on({}), { sku: 'SKU-B' }, /do not fit/],
    [on({}), { printNew: [{ ...move().printNew[0], printer: { code: 'P3', name: 'x' } }] }, /for another printer/]] as [any, any, RegExp][]) await refused(db, changePrinter(WHO, move(x), db.deps), why);
  const v = planDb(work(), { perms: { vendor: true } }); await refused(v, changePrinter(WHO, move(), v.deps), /office only/);
});
test('a challan made just after the challans were read: neither goes on', async () => {
  const made = (t: any) => { t.pt_flowChallans[NO] = challan(); t.pt_flowDemand[KEY] = { fabricReady: { challan: NO } }; };
  for (const mark of [undefined, { fabricReady: { at: 'by hand' } }]) for (const run of [(d: any) => undoPlan(WHO, undo(), d), (d: any) => changePrinter(WHO, move(), d)]) {
    const w: any = work(); if (mark) w.pt_flowDemand[KEY] = mark; else delete w.pt_flowDemand[KEY];
    const db = planDb(w, { after: ['pt_flowChallans', made] }); await refused(db, run(db.deps), /This line was changed by someone else/);
  }
});
test('papers: a new print order takes the number the page worked out, however far behind the counter is; a taken or strange one is refused', async () => {
  const w = work(); for (let i = 1; i <= 40; i++) { const no = 'PRN-202610-' + String(i).padStart(3, '0'); w.pt_flowPrintOrders[no] ||= { no, orderNo: 'OLD', printer: P1, items: {} }; }
  const as = (reservedNo?: string) => move({ printNew: [{ ...move().printNew[0], reservedNo }] });
  const db = planDb(w), out = await changePrinter(WHO, as('PRN-202610-041'), db.deps);
  assert.deepEqual(out.printOrders, [PRN, 'PRN-202610-041']);
  assert.equal(db.at('pt_vendorOrders/P2/' + db.at('pt_flowPrintOrders/PRN-202610-041').vo.running.id).flowPrintOrder, 'PRN-202610-041');
  const n = db.writes(); assert.equal((await changePrinter(WHO, as('PRN-202610-041'), db.deps)).repeat, true); assert.equal(db.writes(), n);
  for (const [no, why] of [['PRN-202610-040', /raised by somebody else/], ['PRN-202609-041', /does not fit/], ['TPRN-202610-041', /does not fit/], ['x', /number looks wrong/]] as [string, RegExp][]) { const b = planDb(w); await refused(b, changePrinter(WHO, as(no), b.deps), why); }
  const two = move().printNew[0]; assert.match(checkPapers({ printNew: [{ ...two, reservedNo: 'PRN-202610-041' }, { ...two, reservedNo: 'PRN-202610-041' }] }), /twice/);
});
test('both can be tried without saving, and nothing is saved', async () => {
  const w = work(); w.pt_flowChallans[NO] = challan();
  const db = planDb(w), a = await db.dry(d => changePrinter(WHO, move(), d)); assert.ok(a.length >= 7); assert.equal(db.writes(), 0);
  const b = planDb(work()), c = await b.dry(d => undoPlan(WHO, undo(), d)); assert.ok(c.some(x => x.p === 'pt_ppc/' + KEY && x.k === 'delete')); assert.equal(b.writes(), 0);
});
