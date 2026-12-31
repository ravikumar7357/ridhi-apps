/* THE NEW PAGES' READER (vendors/portal/vendor-lines.js, 31 Dec 2026).
 *   node tests/vendor-lines-test.js      (teeth/teeth-new-pages.js runs it against broken copies; VLN_SRC points at one)
 * The figures are worked out by the portal's own functions, cut out of src/. All printers, orders and SKUs are made up. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

/** One top-level function or const out of a source file: from its first line to where it reads as complete code. */
function part(src, name) {
  const lines = src.split('\n'), start = lines.findIndex(l => new RegExp(`^(?:async )?(?:function|const|let) ${name}\\b`).test(l));
  if (start < 0) throw new Error('not found in the app: ' + name);
  for (let end = start + 1; end <= lines.length; end++) {
    if (/^\s+(\.|&&|\|\||\?|:)/.test(lines[end] || '')) continue;
    const text = lines.slice(start, end).join('\n');
    try { new Function(text); return text; } catch (e) { /* not closed yet: read on */ }
  }
  throw new Error('never closes: ' + name);
}
const parts = (file, names) => { const src = read(path.join(APP, file)); return names.split(' ').map(n => part(src, n)).join('\n'); };
const REAL = [
  parts('core/gates.js', 'obUC'), parts('core/database-read.js', 'ptList ptDtMs'), parts('core/helpers.js', 'dToday'), parts('vendors/rfd/rfd-stock-auto.js', 'fabKey'),
  parts('flow/flow-core.js', 'flowKey'), parts('flow/flow-ppc.js', 'flowR2'), parts('flow/flow-printorder.js', 'FLOW_RUF flowVoProgOf flowVoDeliveryOf'), parts('flow/flow-test-order.js', 'flowIsTest'),
  parts('flow/flow-receive.js', 'flowChUnit flowChSent FLOW_CHX flowChMoved flowChRecv flowChIndex flowDateAskNote flowRecvRows'),
  parts('flow/flow-challan.js', 'flowFlagOff flowSwitchOn flowClothLinesOn flowClothArrived flowClothPrinterSent flowClothPrintedBack flowProgBack'),
  parts('flow/flow-vendor.js', 'flowVpGate flowVpHoldApply'),
  parts('vendors/orders/accept-delivery.js', 'vlOk vlNo vlQtyOf'), parts('vendors/orders/day-by-day.js', 'voDayOf'),
  parts('vendors/orders/vendor-orders.js', 'voLines voRunning voUnit voQty voDels voDone voWant voProm voDue voDays VO_SOON VO_DUE_CTX voFlowCtx voParts voDueOf'),
  parts('vendors/portal/vendor-portal.js', 'voWhenMs vpVisible vpPortalRows vpIsShop vpIsPpcShop vpIsCustom vpLineIsDone vpFullOf vpQty vpDone vpForOrders vpOrderIso vpColour'
    + ' VP_RECV_CNT vpRecvKey vpRecvCnt vpRecvOf vpRecvAll vpVsKey vpVsAll vpVsOf vpVsRound vpVsCounts vpVsWaits vpVsSum vpVsWait vpVsApproved vpOrdOf vpRejAll vpRejOf vpRejSum vpSentKept vpRawCtx vpLineRaw vpPicSku'),
  parts('vendors/portal/printer-cloth.js', 'pclCopies pclLineKeys pclIsHeld pclPrinterSent'),
  parts('vendors/portal/printer-receive.js', 'vprKeys VPR_IX vprDueIndex vprTargets vprOffer vprKeysPending vprPendingAll vprIsoOfDmy'),
].join('\n');
const READER = read(process.env.VLN_SRC || path.join(APP, 'vendors/portal/vendor-lines.js'));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

/** The app as the reader finds it: what has been read from the database, and the signed-in printer. */
function app({ flow = {}, orders = [], copies = [], read: readFor = 'VND001' } = {}) {
  const ctx = {
    FLOW: Object.assign({ ch: null, cloth: null }, flow), VO: { rows: orders }, VP: { code: 'VND001', name: 'Sample Printer', rows: orders },
    PCL: { code: 'VND001', rows: copies, read: readFor }, ME: { admin: false }, localStorage: { getItem: () => null }, console: { warn() {} },
    voName: c => 'Printer ' + c, flowDueToTakeIn: () => [], flowRows: () => [], vprReady: () => true,
    nf: String,
  };
  const api = 'vlnForPrinter, vlnForOffice, vlnMine, vlnIndiaStamp, vpRecvOf, vprPendingAll, flowVoProgOf';
  return new Function(...Object.keys(ctx), `${REAL}\n${READER}\nreturn { ${api} };`)(...Object.values(ctx));
}

const cutLine = (sku, qty, more) => Object.assign({ lineId: 'l_' + sku, sku, qty, color: 'Sage', size: '18x18', articleSubtype: 'Pillow', priority: 'P1', deliveryDate: '2026-12-20', flowPart: 'AMZ-1__' + sku + '|x' }, more);
const order = (id, lines, more) => Object.assign({ id, orderNo: 'VPO-' + id, vendorCode: 'VND001', vendorName: 'Sample Printer', orderType: 'cut', orderDate: '01/12/2026', status: 'Placed', demandSource: 'ppc', lines }, more);
const batch = (sku, qty, at, more) => Object.assign({ lineId: 'l_' + sku, sku, qty, at, unit: 'pcs' }, more);
const copy = (no, lines, more) => Object.assign({ kind: 'cloth', no, date: '2026-12-02', lines }, more);
const cloth = (sku, pcs) => ({ orderNo: 'AMZ-1', sku, pcs, metres: 0, unit: 'pcs' });
const mine = (a, orders, copies) => a.vlnForPrinter({ code: 'VND001', name: 'Sample Printer', orders, copies: copies === undefined ? [] : copies });
const qtyOf = (data, id, state) => data.sent.flatMap(s => s.lines).filter(x => x.id === id && x.is === state).reduce((a, x) => a + x.q, 0);

/* ---- which orders are shown ---- */
{
  const orders = [order('a', [cutLine('A', 10), cutLine('GONE', 5, { cancelled: true })]),
    order('cxl', [cutLine('B', 10)], { status: 'Cancelled' }), order('held', [cutLine('C', 10)], { portalHidden: true }),
    order('appr', [cutLine('D', 10)], { status: 'Pending Approval' }), order('t', [cutLine('E', 10)], { orderNo: 'TEST-9' })];
  same('a printer does not see cancelled, held-back or unapproved orders, or cancelled lines', mine(app(), orders).lines.map(l => l.id), ['t|0', 'a|0']);
  same('the office also sees a held-back order, never a cancelled or test one', app().vlnForOffice(orders).lines.map(l => l.id), ['a|0', 'held|0']);
  same('an unapproved order with goods already sent stays with the office', app().vlnForOffice([order('appr', [cutLine('D', 10)], { status: 'Pending Approval', vSent: { k: batch('D', 2, '2026-12-05T04:00:00Z') } })]).lines.map(l => l.id), ['appr|0']);
  const gated = [order('g', [cutLine('A', 100, { rfdGate: true })], { flowProg: { items: { 'AMZ-1__A': { given: 40, back: 0 } } } })];
  same('a printer sees only what was given of a gated line, with the whole order beside it', mine(app(), gated).lines.map(l => [l.qty, l.ofTotal]), [[40, 100]]);
}

/* ---- the shape: Running in metres, Cutting in pieces ---- */
{
  const run = order('r', [{ lineId: 'r1', sku: 'APB-1', meters: 55.5, fabricType: 'Cambric', color: 'Blue', printDirection: 'Vertical' }], { orderType: 'running' });
  const data = mine(app(), [order('a', [cutLine('A', 10, { forOrders: [{ orderNo: 'AMZ-1' }] })]), run]);
  const byId = Object.fromEntries(data.lines.map(l => [l.id, l])), cut = data.products[byId['a|0'].product], cloth_ = data.products[byId['r|0'].product];
  ok('a cut line is in pieces', cut.unit === 'pcs' && cut.fabric === 'Pillow' && cut.size === '18x18' && byId['a|0'].qty === 10, cut);
  ok('a running line is in metres: no unit, fabric and direction, no size', cloth_.unit === undefined && cloth_.fabric === 'Cambric' && cloth_.way === 'Vertical' && cloth_.size === '' && byId['r|0'].qty === 55.5, cloth_);
  same('dates and names', [byId['a|0'].order, byId['a|0'].salesOrders, byId['a|0'].ordered, byId['a|0'].due, data.orderIds['VPO-a'], byId['a|0'].tab], ['VPO-a', ['AMZ-1'], '2026-12-01', '2026-12-20', 'AMZ-1', 'bulk']);
  ok('a Shopify order is a custom one', mine(app(), [order('s', [cutLine('A', 1)], { demandSource: 'shopify' })]).lines[0].tab === 'shop');
}

/* ---- sent, received, rejected, extra ---- */
{
  const o = order('a', [cutLine('A', 10, { deliveries: [{ date: '2026-12-09', qty: 5 }] })], {
    vSent: { k1: batch('A', 4, '2026-12-05T04:00:00Z'), k2: batch('A', 6, '2026-12-07T20:00:00Z', { challan: 'DC-1' }),
      k3: batch('A', 3, '2026-12-08T04:00:00Z', { ask: true }), k4: batch('A', 2, '2026-12-08T05:00:00Z', { ask: true, rejected: { at: 'x' } }),
      k5: batch('A', 9, '2026-12-08T06:00:00Z', { removed: { at: 'x' } }) },
    vRej: { r1: { lineId: 'l_A', sku: 'A', qty: 1, reason: 'Colour wrong', at: '2026-12-09T04:00:00Z' } } });
  const a = app({ orders: [o] }), data = mine(a, [o]);
  same('received adds up to vpRecvOf', [qtyOf(data, 'a|0', 'got'), a.vpRecvOf(o.lines[0], o).qty], [5, 5]);
  const pending = a.vprPendingAll().find(p => p.id === 'a|0');
  same('on the way is what vprPendingAll still waits for', [qtyOf(data, 'a|0', 'way'), pending.sent - pending.got], [4, 4]);
  same('rejected, waiting extra and refused extra are told apart; struck-off batches are gone', ['rej', 'ask', 'no'].map(s => qtyOf(data, 'a|0', s)), [1, 3, 2]);
  const challan = data.sent.find(s => s.no === 'DC-1'), older = data.sent.find(s => s.at === '2026-12-05 09:30');
  ok('a challan groups its batches, at India time', challan && challan.at === '2026-12-08 01:30' && challan.older === false, data.sent.map(s => s.at));
  ok('a batch with no challan is an older one', older && older.older === true && /^Older VND001 /.test(older.no), older);
  same('oldest batch is used first: the reject and the receipt', older.lines.map(x => [x.is, x.q, x.why, x.on]), [['rej', 1, 'Colour wrong', '2026-12-09'], ['got', 3, '', '2026-12-09']]);
  const noEntry = order('b', [cutLine('B', 8, { deliveries: [{ date: '09/12/2026', qty: 8 }] })]);
  same('goods received that the printer never entered still show', mine(app(), [noEntry]).sent.map(s => [s.at, s.lines.map(x => [x.is, x.q])]), [['2026-12-09 00:00', [['got', 8]]]]);
  const onChallan = order('c', [cutLine('C', 8)]);
  const office = app({ orders: [onChallan], flow: { ch: { 'RFD-1': { no: 'RFD-1', lines: [{ key: 'AMZ-1__C', sku: 'C', print: { kind: 'sku' }, pcs: 8 }], receipts: { x: { date: '2026-12-11', items: { 'AMZ-1__C': 6 } } } } } } });
  same('a receipt on a challan counts, on its own day', office.vlnForOffice([onChallan]).sent.flatMap(s => s.lines.map(x => [x.is, x.q, x.on])), [['got', 6, '2026-12-11']]);
}

/* ---- the cloth and the cap ---- */
{
  const two = [order('a', [cutLine('A', 10), cutLine('B', 10)])];
  const copies = [copy('RFD-1', [cloth('A', 6)], { received: { at: '2026-12-03T20:00:00Z' } }), copy('RFD-2', [cloth('A', 4)]), copy('RFD-9', [cloth('A', 99)], { cancelled: { at: 'x' }, received: { at: '2026-12-03T04:00:00Z' } })];
  const data = mine(app(), two, copies);
  same('only confirmed cloth counts, and caps the line', [data.lines[0].cloth, data.lines[0].isCapped], [6, true]);
  same('a line with no copy keeps the old limit', [data.lines[1].cloth, data.lines[1].isCapped], [10, false]);
  same('challans: what each carries, and the day it was confirmed (India time)', data.challans.map(c => [c.no, c.got, c.held, c.lines.map(x => [x.id, x.q, x.arrived, x.keys])]),
    [['RFD-1', '2026-12-04', false, [['a|0', 6, true, ['AMZ-1__A']]]], ['RFD-2', '', false, [['a|0', 4, false, ['AMZ-1__A']]]]]);
  const shared = [order('a', [cutLine('A', 10), cutLine('A', 10, { lineId: 'back' })])];
  same('two lines of one SKU share a copy', mine(app(), shared, [copies[0]]).lines.map(l => l.cloth), [3, 3]);
  const held = mine(app(), two, [copy('H-1', [{ orderNo: 'AMZ-1', sku: 'A', pcs: 8, metres: 5 }], { kind: 'held' })]);
  same('held cloth waits for the printer to confirm it', [held.lines[0].cloth, held.challans[0].held, held.challans[0].lines[0].q], [0, true, 8]);
  const metres = mine(app(), two, [copy('RFD-3', [{ orderNo: 'AMZ-1', sku: 'A', metres: 12, pcs: 0, unit: 'm' }], { received: { at: '2026-12-03T04:00:00Z' } })]);
  same('cloth in metres cannot cap a line counted in pieces', [metres.lines[0].cloth, metres.lines[0].isCapped, metres.challans[0].lines[0].unit], [10, false, 'm']);
  const unread = mine(app(), two, null);
  same('while the copies are not read nothing is offered to send', [unread.clothRead, unread.lines[0].cloth, unread.lines[0].isCapped], [false, 0, true]);
  same('the signed-in printer: copies only once they have really arrived', [app({ orders: two, copies, read: '' }).vlnMine().clothRead, app({ orders: two, copies }).vlnMine().lines[0].cloth], [false, 6]);
  same('the office reads the copies from FLOW.cloth', app({ flow: { cloth: { VND001: { 'RFD-1': copies[0] } } } }).vlnForOffice(two).lines.map(l => l.cloth), [6, 10]);
  ok('a line still waiting for our cloth has none', mine(app(), [order('w', [cutLine('A', 10, { awaitRfd: true })])]).lines[0].cloth === 0);
}

/* ---- each receipt and reject on its own delivery ---- */
{
  const two = { k1: batch('A', 50, '2026-12-05T04:00:00Z', { challan: 'DC-1' }), k2: batch('A', 50, '2026-12-06T04:00:00Z', { challan: 'DC-2' }) };
  const challan = receipts => ({ ch: { 'RFD-1': { no: 'RFD-1', vendor: { code: 'VND001' }, lines: [{ key: 'AMZ-1__A', sku: 'A', print: { kind: 'sku' }, pcs: 100 }], receipts } } });
  const got = (qty, no, date) => ({ date, challan: no, items: { 'AMZ-1__A': qty } });
  const read = (receipts, more) => {
    const o = order('a', [cutLine('A', 100)], Object.assign({ vSent: two }, more));
    const data = app({ orders: [o], flow: challan(receipts) }).vlnForOffice([o]);
    return Object.fromEntries(data.sent.map(s => [s.no, s.lines.map(x => [x.is, x.q, x.on])]));
  };
  same('receiving the second delivery leaves the first on the way', read({ x: got(50, 'DC-2', '2026-12-10') }), { 'DC-2': [['got', 50, '2026-12-10']], 'DC-1': [['way', 50, '']] });
  same('a receipt that names no delivery comes off the oldest one left', read({ x: got(30, 'DC-2', '2026-12-10'), y: got(20, undefined, '2026-12-11') }),
    { 'DC-2': [['got', 30, '2026-12-10'], ['way', 20, '']], 'DC-1': [['got', 20, '2026-12-11'], ['way', 30, '']] });
  same('a reject comes off the delivery it names', read({}, { vRej: { r: { lineId: 'l_A', sku: 'A', qty: 5, challan: 'DC-2', at: '2026-12-10T04:00:00Z' } } }),
    { 'DC-2': [['rej', 5, '2026-12-10'], ['way', 45, '']], 'DC-1': [['way', 50, '']] });
}

/* ---- a printer's sign-in reads the delivery off the order's own summary ---- */
{
  const printOrder = { orderNo: 'AMZ-1', printer: { code: 'VND001' }, items: { 'AMZ-1__A': {} } };
  const receipts = { x: { date: '2026-12-10', challan: 'DC-2', items: { 'AMZ-1__A': 50 } }, y: { date: '2026-12-11', items: { 'AMZ-1__A': 10 } } };
  const ch = { 'RFD-1': { no: 'RFD-1', orderNo: 'AMZ-1', vendor: { code: 'VND001' }, lines: [{ key: 'AMZ-1__A', sku: 'A', print: { kind: 'sku' }, pcs: 100 }], receipts } };
  const summary = app({ flow: { ch } }).flowVoProgOf(printOrder, 'cut');
  same('the summary keeps its old fields and adds the delivery only where a receipt names one', summary.receipts,
    [{ date: '2026-12-10', qty: 50, challan: 'RFD-1', delivery: 'DC-2', lines: { 'AMZ-1__A': 50 } }, { date: '2026-12-11', qty: 10, challan: 'RFD-1' }]);
  const two = { k1: batch('A', 50, '2026-12-05T04:00:00Z', { challan: 'DC-1' }), k2: batch('A', 50, '2026-12-06T04:00:00Z', { challan: 'DC-2' }) };
  const data = mine(app(), [order('a', [cutLine('A', 100)], { vSent: two, flowProg: summary })]);
  same('so the printer sees the second delivery received, not the first', Object.fromEntries(data.sent.map(s => [s.no, s.lines.map(x => [x.is, x.q])])),
    { 'DC-2': [['got', 50]], 'DC-1': [['got', 10], ['way', 40]] });
}

/* ---- a delivery with no challan is named by its own key ---- */
{
  const two = { k1: batch('A', 50, '2026-12-05T04:00:00Z'), k2: batch('A', 50, '2026-12-06T04:00:00Z') };
  const NEWER = 'Older VND001 2026-12-06 09:30', receipts = { x: { date: '2026-12-10', challan: '', olderKey: NEWER, items: { 'AMZ-1__A': 50 } } };
  const ch = { 'RFD-1': { no: 'RFD-1', orderNo: 'AMZ-1', vendor: { code: 'VND001' }, lines: [{ key: 'AMZ-1__A', sku: 'A', print: { kind: 'sku' }, pcs: 100 }], receipts } };
  const summary = app({ flow: { ch } }).flowVoProgOf({ orderNo: 'AMZ-1', printer: { code: 'VND001' }, items: { 'AMZ-1__A': {} } }, 'cut');
  const states = data => Object.fromEntries(data.sent.map(s => [s.at.slice(0, 10), s.lines.map(x => x.is)]));
  const want = { '2026-12-06': ['got'], '2026-12-05': ['way'] };
  same('the printer sees the newer older delivery received', states(mine(app(), [order('a', [cutLine('A', 100)], { vSent: two, flowProg: summary })])), want);
  const o = order('a', [cutLine('A', 100)], { vSent: two });
  same('and so does the office', states(app({ orders: [o], flow: { ch } }).vlnForOffice([o])), want);
}

/* ---- a challan arrives only by its own marks ---- */
{
  const copies = [copy('RFD-1', [cloth('A', 100)], { received: { at: '2026-12-03T04:00:00Z' } }), copy('RFD-2', [cloth('A', 100)])];
  const sent = { k: batch('A', 10, '2026-12-05T04:00:00Z') };
  const data = mine(app(), [order('a', [cutLine('A', 200)], { vSent: sent })], copies);
  same('sending does not make the challan still in transit arrive', [data.lines[0].cloth, data.challans.map(c => [c.no, c.got !== '', c.lines[0].arrived])], [100, [['RFD-1', true, true], ['RFD-2', false, false]]]);
  const progress = (back, listed) => ({ flowProg: { challans: listed.map(no => ({ no })), items: { 'AMZ-1__A': { given: 100, back } } } });
  const only = (prog) => mine(app(), [order('a', [cutLine('A', 200)], prog)], [copies[1]]).lines[0].cloth;
  same('a printer: a challan counts once all given on it is back, never before the progress lists it', [only(progress(100, ['RFD-2'])), only(progress(40, ['RFD-2'])), only(progress(100, ['RFD-0']))], [100, 0, 0]);
  const flowChallan = { 'RFD-2': { no: 'RFD-2', vendor: { code: 'VND001' }, lines: [{ key: 'AMZ-1__A', sku: 'A', print: { kind: 'sku' }, pcs: 100 }], receipts: { x: { date: '2026-12-09', items: { 'AMZ-1__A': 100 } } } } };
  same('the office: its own goods back count', app({ flow: { ch: flowChallan, cloth: { VND001: { 'RFD-2': copies[1] } } } }).vlnForOffice([order('a', [cutLine('A', 200)])]).lines[0].cloth, 100);
}

/* ---- it only reads ---- */
{
  const o = order('a', [cutLine('A', 10, { rfdGate: true })], { flowProg: { items: { 'AMZ-1__A': { given: 4, back: 0 } } }, vSent: { k: batch('A', 2, '2026-12-05T04:00:00Z') } });
  const before = JSON.stringify(o);
  mine(app(), [o]); app().vlnForOffice([o]);
  ok('the orders are left exactly as they were', JSON.stringify(o) === before);
  ok('nothing is written', !/\b(ptPut|ptPatch|ptPost|ptDel|ptCas)\b/.test(READER));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
