/* THE R-ONE SERVER BESIDE THE ORDER SCREENS (23 Dec): two lists (Sales orders, Reserve) and five saves (approve a sales order, approve a
 * vendor order, place a vendor order, accept a printer delivery, receive what is due). The page's real functions are cut out of the source
 * and run with the real src/app/core/erp-server.js. What must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js
 *   - check on: the page's writes, answer, messages and lists are STILL the same, also when the server refuses, fails or never answers
 *   - the server is asked once, before the first write
 *   - what is sent passes the server action's own check, and for an ordinary save both sides write the same
 * The server's own actions (R-one/backend/src/erp, .ts) are run on a made-up database when this Node can read them (22.18 or newer);
 * otherwise those checks are said to be left out. Made-up SKUs and people only.
 *   node tests/erp-server-orders-test.js      (SRC=<folder> = a broken copy of src/app, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm'), { pathToFileURL } = require('url');
const SRC = process.env.SRC || path.join(__dirname, '..', 'src', 'app');
const SERVER = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0, left = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const leftOut = name => { left++; console.log('  NOT CHECKED ' + name); };
const file = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
function cut(f, from, to) {
  const s = file(f), a = s.indexOf(from), b = a < 0 ? -1 : s.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`${f}: "${a < 0 ? from : to}" not found`);
  return s.slice(a, b);
}
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* Every run at the same moment and with the same "random" figures, so that two runs can be compared letter by letter. */
const NOW = Date.UTC(2026, 11, 23, 6, 0, 0), TODAY = '2026-12-23';
class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const FixedMath = Object.create(Math, { random: { value: () => 0.123456789 } });
const WHO = 'Asha@Example.test';
const RUNNING_AS = { server: 1, down: 1, silent: 1, refuses: 1, notdata: 1, mistake: 1, vendor: 1 };   // the check is on in these

/** The page around the cut code. mode: 'none' (no erp-server.js, as in the older harnesses) | 'off' (live ERP) | one of RUNNING_AS. */
function world(parts, mode, own, els, answer) {
  const log = [], store = {}, E = {};
  const el = (id, v) => (E[id] = Object.assign({ value: '', textContent: '', innerHTML: '', className: '', title: '', disabled: false }, v));
  Object.keys(els || {}).forEach(id => el(id, els[id]));
  const obUC = s => String(s == null ? '' : s).trim().toUpperCase(), listOf = v => (Array.isArray(v) ? v : Object.values(v || {})).filter(Boolean);
  const ctx = {
    console: { log() {}, info() {}, warn() {} }, Date: FixedDate, Math: FixedMath, AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, mode === 'silent' || ms === 31000 ? 30 : ms),   // at once: the time limit when the server never answers, and the wait before a second look (31000)
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { __TEST_ERP: RUNNING_AS[mode] ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => mode === 'vendor',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, auditId: () => { if (mode === 'mistake') throw new Error('x'); return 'mj2k4x9a_q7w3zt'; },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); log.push({ ask: url, body, accept: E.vlAccept && E.vlAccept.disabled });
      if (mode === 'down') throw new Error('Failed to fetch');
      if (mode === 'silent') return new Promise(() => {});
      if (mode === 'notdata') return { status: 502, json: async () => { throw new Error('not JSON'); } };
      const a = mode === 'refuses' ? { ok: false, code: 'refused', error: 'The server says no.' } : await answer(body, url);
      return { status: 200, json: async () => copy(a) };
    },
    $: id => E[id] || el(id), esc: s => String(s == null ? '' : s), nf: n => String(n), obUC, ME: { email: WHO, admin: true },
    ptPut: async (p, v) => { log.push({ put: p, v: copy(v) }); }, ptPatch: async up => { log.push({ patch: copy(up) }); },
    ptDlgMsg: t => { (E.dlgMsg || el('dlgMsg')).textContent = t; },
    prOn: () => false, ptNeed: async () => {}, ptStillReading: () => '', ptHas: () => true, PTG_ALL: 'all', lineHoldOn: () => false,
    soLines: o => listOf(o.lines), soIsB2B: ch => obUC(ch) === 'B2B',
    voLines: o => listOf(o.lines), voDels: l => listOf(l.deliveries), voKind: l => (l && l.kind === 'running' ? 'running' : 'cut'),
    voQty: (o, l) => { const n = parseFloat(o.orderType === 'running' ? l.meters : l.qty); return isFinite(n) ? n : 0; },
    voName: c => 'Printer ' + c, voNewOrderNo: () => 'VPO-261223-QKX', voTodayDMY: () => '23/12/2026', voCapMsg: () => 'over the cap', voValidateCut: () => [],
    voStampOrders: lines => lines.map(l => (l.kind === 'cut' ? Object.assign({}, l, { forOrders: [{ orderNo: 'AMZ-TEST-1', qty: Math.min(5, l.qty) }] }) : l)),
    voAllVendors: () => VENDORS, flowOwnedIn: () => [], flowOwnsMsg: () => '', FLOW_ON: false,
  };
  Object.assign(ctx, own);
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(file('core/erp-server.js'), ctx);
  parts.forEach(p => vm.runInContext(p, ctx));
  return { ctx, log, store, E, run: code => vm.runInContext(code, ctx), asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {} };
}
const VENDORS = [{ code: 'VND9', name: 'Block Co', desc: 'Block Company', email: 'Print@Example.test', active: true }, { code: 'VND1', name: 'First', active: true }];

/* ---- the server's own actions, on a made-up database that writes nothing and lists what it was told to write (as dry-run.ts does) ---- */
const S = {};
async function serverCode() {
  const want = { approve: 'actions/approve-sales-order.ts', approveVo: 'actions/approve-vendor-order.ts', place: 'actions/place-vendor-order.ts', accept: 'actions/accept-printer-delivery.ts',
    due: 'actions/due-receive.ts', so: 'reads/sales-orders.ts', reserve: 'reads/reserve.ts' };
  for (const k of Object.keys(want)) {
    const f = path.join(SERVER, want[k]);
    if (!fs.existsSync(f)) { console.log(`  (${want[k]} is not in this copy)`); continue; }
    try { S[k] = await import(pathToFileURL(f).href); } catch (e) { console.log(`  (this Node cannot read ${want[k]}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
function trial(action, db) {
  return async sent => {
    const input = Object.assign({}, sent), changes = []; delete input.idToken;
    const get = (p, by, eq) => {
      const v = p.split('/').reduce((x, k) => (x == null ? undefined : x[k]), db);
      return copy(by && v ? Object.fromEntries(Object.entries(v).filter(([, r]) => r && r[by] === eq)) : v == null ? null : v);
    };
    const sql = { query: async (q, a) => {
      if (/rt_get/.test(q)) return [{ v: get(a[0], a[1], a[2] == null ? null : JSON.parse(a[2])) }];
      if (/rt_cas/.test(q)) { if (JSON.stringify(get(a[0])) !== a[1]) return [{ r: 'changed' }]; changes.push({ k: 'put', p: a[0], v: JSON.parse(a[2]) }); return [{ r: '' }]; }
      if (/rt_save/.test(q)) { JSON.parse(a[0]).forEach(c => changes.push({ k: c.k, p: c.p, v: c.v })); return []; }
      if (/next_no/.test(q)) return [{ n: 7 }];
      return [];
    } };
    try { await action(WHO, input, { tx: work => work(sql), perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
}

/* ---- the five saves ---- */
const VO_GUARD = () => cut('vendors/orders/change-remove.js', 'let VO_ASKING = false;', '/** The question for one change of one order');      // what may happen while the server is asked
const ACCEPT = () => [VO_GUARD(), cut('vendors/orders/accept-delivery.js', 'const vlOk = d =>', '/**\n * WHICH ORDERS A DELIVERY CAME FOR'), cut('vendors/orders/accept-delivery.js', '/** Find one delivery again', '/** One delivery, checked against the challan. */')];
const DUE = () => [cut('flow/flow-core.js', 'function flowSrvWindow(', '/** The id the server makes'), cut('flow/flow-receive.js', 'const flowChUnit = ','/** Totals in mixed units'), cut('flow/flow-receive.js', 'const FLOW_CLOTH_OVER', 'const flowMixTxt'), cut('flow/flow-receive.js', 'const flowChMoved = ', '\n'),
  cut('flow/flow-receive.js', 'function flowChRecv(c) {', 'function flowChState('), cut('flow/flow-receive.js', 'function flowDueOpenChs(', 'function flowDateAskNote('),
  cut('flow/flow-receive.js', "/** THE SERVER'S ANSWER BESIDE THIS SAVE", 'function flowDueRecvOpen(')];
const APPROVE = () => [cut('orders/raise-sales-order.js', 'const soApproveForm = ', '/* ---- the way in ---- */')];
const APPROVE_VO = () => [VO_GUARD(), cut('vendors/orders/vendor-order-requests.js', 'async function vrqApprove(', '/** Refuse it. The reason is required')];
const PLACE = () => [VO_GUARD(), cut('orders/reserve.js', 'async function voPlace(given) {', '/* ---- order status, and cancelling')];

const so = (o, lines, book, form) => () => {
  const order = Object.assign({ _id: 'B2B-TEST-1', channel: 'B2B', status: 'submitted', buyerName: 'Meera', orderDate: '2026-12-20', saleMonth: '2027-01', lines }, o);
  const mdb = [{ sku: 'TC-BLUE-60', articleType: 'Tablecloth', subtype: 'Round', color: 'Blue', size: '60' }], ob = book.map(sku => ({ id: 'old_' + sku, orderNo: order._id, sku, qty: 2 }));
  return { own: { SOX: { rows: copy([order]) }, PTG: { mdb: copy(mdb), ob: copy(ob) }, soCanApprove: () => true, SO_NO_APPROVE: 'no right', ptDateErr: () => '', renderSox() {}, FORM: form },
    db: { pt_salesOrders: { [order._id]: order }, pt_masterDB: { a: mdb[0] }, pt_orderBook: Object.fromEntries(ob.map(r => [r.id, r])) } };
};
const B2B_LINES = [{ sku: 'tc-blue-60', qty: 10, itemName: 'Cloth', brand: 'Acme', material: 'Cambric', label: 'No', customization: 'Logo', img: 'x.jpg' }, { sku: 'NAP-RED-18', qty: 4, color: 'Red', size: '18' }, { sku: 'NAP-RED-18', qty: 6 }, { sku: 'RUN-OLD-72', qty: 2 }];
const COMPLETE = { mode: 'complete', date: '2027-01-15', remarks: 'fine' };

const vrq = sentBefore => () => {
  const r = { id: 'vr1', reqNo: 'VRQ-1', status: 'pending', vendorCode: 'VND1', vendorName: 'First', service: 'Block print', orderType: 'cut', channel: 'Amazon', notes: 'soon', requestedBy: 'ravi@example.test',
    lines: [{ lineId: 'ln_1', kind: 'cut', sku: 'TC-BLUE-60', qty: 20, dispatchedQty: 0 }, { lineId: 'ln_2', kind: 'cut', sku: 'NAP-RED-18', qty: 5, cancelled: true }], log: [{ at: 'x', by: 'y', what: 'Raised' }] };
  const was = { id: 'vpo_vr1', orderNo: 'VPO-261222-001', vendorCode: 'VND9', orderType: 'cut', lines: [r.lines[0]] };
  const own = { VRQ: { rows: [Object.assign({ _key: 'vr1' }, copy(r))] }, VO: { rows: sentBefore ? [copy(was)] : [], map: {} }, SOX: { rows: [] }, vrqCanApprove: () => true, VRQ_NO_APPROVE: 'no right', renderVrq() {},
    voIsPrinting: () => true, voServiceOf: o => String(o.service || 'Block print').trim(), ensureVo: async () => {} };
  own.vrqOf = id => own.VRQ.rows.find(x => x.id === id);
  return { own, db: { pt_vendorOrderReqs: { vr1: r }, pt_masters: { vendor: VENDORS }, pt_vendorOrders: sentBefore ? { VND9: { vpo_vr1: was } } : {} } };
};

const place = (kind, lines, els, mode) => () => ({
  own: { VOF: { kind, mode: mode || 'order', service: 'Block print', lines: copy(lines) }, VO: { rows: [], map: {} }, prSvc: () => null, voDraftPrinting: () => true, voDupAsk: () => true, voDupWhat: () => '', voCustomRecs: () => ({}),
    vrqCanApprove: () => true, VRQ_NO_APPROVE: 'no right', renderVo() {} },
  els: Object.assign({ vof_vendor: { value: 'VND9' }, vof_notes: { value: ' soon ' } }, els),
  db: { pt_masters: { vendor: VENDORS }, pt_vendorOrders: {}, pt_salesOrders: { 'AMZ-TEST-1': { _id: 'AMZ-TEST-1', status: 'approved', lines: [{ sku: 'TC-BLUE-60', qty: 100 }] } } },
});
const CUT_LINE = { lineId: 'ln_1', kind: 'cut', sku: 'TC-BLUE-60', articleType: 'Tablecloth', articleSubtype: 'Round', color: 'Blue', size: '60', qty: 20, deliveryDate: '2027-01-10', priority: 'P1', notes: '', dispatchedQty: 0 };
const CLOTH_LINE = { lineId: 'ln_2', kind: 'running', fabricType: 'Cambric', color: 'Red', printDirection: '', meters: 50, deliveryDate: '', priority: '', notes: '', dispatchedQty: 0 };

const accept = (rows, change) => () => {
  const a = { id: 'vpo_a', orderNo: 'VPO-1', vendorCode: 'VND9', orderType: 'cut', service: 'Block print', status: 'Placed', lines: [
    { lineId: 'l1', kind: 'cut', sku: 'TC-BLUE-60', qty: 20, deliveries: [{ qty: 12, date: '2026-12-20' }, { qty: 12, date: '2026-12-21', ok: { qty: 9, by: 'old@example.test', at: '2026-12-21T05:00:00.000Z' } }] },
    { lineId: 'l2', kind: 'cut', sku: 'NAP-RED-18', qty: 5, deliveries: [{ qty: 5, date: '2026-12-21' }] }] };
  const b = { id: 'vpo_b', orderNo: 'VPO-2', vendorCode: 'VND9', orderType: 'running', status: 'Placed', lines: [{ lineId: 'l3', kind: 'running', color: 'Red', meters: 100, deliveries: [{ qty: 60, date: '2026-12-21' }] }] };
  if (change) change(a, b);
  return { own: { VO: { rows: copy([a, b]) }, vlCanAccept: () => true, VLOG_NO_ACCEPT: 'no right', flowVoIsFlow: () => false, vlOrderPlan: (o, l, q) => [{ orderNo: 'AMZ-TEST-1', qty: q, need: q }, { orderNo: 'AMZ-TEST-2', qty: 0, need: 0 }], ROWS: rows },
    els: { vlAccept: {} }, db: { pt_vendorOrders: { VND9: { vpo_a: a, vpo_b: b } } } };
};
const ROW = (id, li, di) => ({ vendorCode: 'VND9', id, li, di });

const due = (got, o) => () => {
  o = o || {};
  const cloth = { kind: 'fabric', label: 'Red · Cambric', code: 'FAB-1' }, L = (key, more) => Object.assign({ key, sku: key.split('|')[1], orderNo: 'AMZ-TEST-1', print: cloth, extras: [], fabric: 'Cambric' }, more);
  const K1 = L('AMZ-TEST-1|TC-A', { metres: 60, pcs: 30 }), K2 = L('AMZ-TEST-1|TC-B', { print: { kind: 'sku' }, pcs: 10, metres: 20 }), K3 = L('AMZ-TEST-1|TC-C', { metres: 30, pcs: 15 });
  const vendor = { code: 'VND9', name: 'Block Co' };
  const ch = { 'RFD-202612-001': { no: 'RFD-202612-001', date: '2026-12-01', vendor, orders: ['AMZ-TEST-1'], lines: [K1] },
    'RFD-202612-002': { no: 'RFD-202612-002', date: '2026-12-05', vendor, orders: ['AMZ-TEST-1'], lines: [Object.assign({}, K1, { metres: 40 }), K2], receipts: { r_old: { date: '2026-12-10', items: { [K2.key]: 2 }, by: 'x', at: 'y' } } } };
  const row = (l, unit, need, back, notSent) => ({ l, unit, need, back, notSent, po: '', test: !!o.test, sku: l.sku, orderNo: 'AMZ-TEST-1', code: 'VND9', printer: 'Block Co', mPerPc: 2 });
  let tries = 0;
  const own = { FLOW: { ch: copy(ch) }, GOT: Object.fromEntries(got.map((q, i) => [[K1, K2, K3][i].key, q])), flowDueOf: () => [row(K1, 'm', 100, 0, 0), row(K2, 'pcs', 10, 2, 0), row(K3, 'm', 30, 0, 30)],
    dToday: () => TODAY, flowR2: n => Math.round((+n || 0) * 100) / 100, flowVsRuleOn: () => false, flowGuard: async () => o.guard || '', flowServerNo: async no => no, flowChSeenFresh: async () => {}, ptCas: async () => '',
    flowChallanNo: (d, test, taken) => (test ? 'TRFD' : 'RFD') + '-202612-0' + (10 + (taken || []).length) };
  const db = { pt_flowChallans: copy(ch) }; if (o.db) o.db(db.pt_flowChallans);
  return { own, db, after: w => { own.flowClaim = w.ctx.flowClaim = async (p, v) => { if (o.clash && !tries++) return 'taken'; w.log.push({ claim: p, v: copy(v) }); return ''; }; } };
};

const SAVES = [
  { name: 'approve-sales-order', what: 'one date, B2B, a SKU twice, one already in the book', parts: APPROVE, act: ['approve', 'approveSalesOrder', 'checkApproveInput'], call: 'soApproveRun("B2B-TEST-1", FORM)', state: '[SOX, PTG]',
    make: so({}, B2B_LINES, ['RUN-OLD-72'], COMPLETE), writes: 2, shape: b => b.orderId === 'B2B-TEST-1' && b.mode === 'complete' && b.date === '2027-01-15' && b.remarks === 'fine' },
  { name: 'approve-sales-order', what: '450 SKUs, dates on the lines: the page\'s three batches are one save for the server', parts: APPROVE, act: ['approve', 'approveSalesOrder', 'checkApproveInput'], call: 'soApproveRun("AMZ-TEST-9", FORM)', state: '[SOX, PTG]',
    make: so({ _id: 'AMZ-TEST-9', channel: 'Amazon' }, Array.from({ length: 450 }, (_, i) => ({ sku: 'SKU-' + i, qty: 1 + i % 7, size: '18', deliveryDate: '2027-01-20' })), [], { mode: 'lines', date: '', remarks: '' }), writes: 4, shape: b => b.mode === 'lines' && !('date' in b) },
  { name: 'approve-sales-order', what: 'approved again (a known difference: the server keeps the first approval)', parts: APPROVE, act: ['approve', 'approveSalesOrder', 'checkApproveInput'], call: 'soApproveRun("B2B-TEST-1", FORM)', state: '[SOX, PTG]',
    make: so({ status: 'approved', approvedBy: 'first@example.test', approvedAt: '2026-12-21T05:00:00.000Z' }, B2B_LINES, ['RUN-OLD-72'], COMPLETE), writes: 2, shape: () => true, differs: /approvedBy: page/ },
  { name: 'approve-vendor-order', what: 'sent to another vendor than asked for', parts: APPROVE_VO, act: ['approveVo', 'approveVendorOrder', 'checkVoInput'], call: 'vrqApprove("vr1", { vendor: "VND9", note: " go " })', state: '[VO, VRQ]',
    make: vrq(false), writes: 3, shape: b => b.reqId === 'vr1' && b.vendor === 'VND9' && b.note === 'go' && b.stampedLines.length === 1 && b.stampedLines[0].forOrders.length === 1 },
  { name: 'approve-vendor-order', what: 'the order went out before, only the request is left', parts: APPROVE_VO, act: ['approveVo', 'approveVendorOrder', 'checkVoInput'], call: 'vrqApprove("vr1", { vendor: "VND9" })', state: '[VO, VRQ]',
    make: vrq(true), writes: 1, shape: b => !('stampedLines' in b) },
  { name: 'place-vendor-order', what: 'cut pieces for Amazon', parts: PLACE, act: ['place', 'placeVendorOrder', 'checkPlaceInput'], call: 'voPlace()', state: '[VO, VOF]',
    make: place('cut', [CUT_LINE], { vof_channel: { value: 'Amazon' } }), writes: 2, shape: b => b.vendorCode === 'VND9' && b.channel === 'Amazon' && b.kind === 'cut' && b.notes === 'soon' && b.confirmDuplicate === false && b.lines[0].lineId === 'ln_1' },
  { name: 'place-vendor-order', what: 'running cloth', parts: PLACE, act: ['place', 'placeVendorOrder', 'checkPlaceInput'], call: 'voPlace()', state: '[VO, VOF]',
    make: place('running', [CLOTH_LINE], { vof_channel: { value: 'Shopify' } }), writes: 2, shape: b => b.kind === 'running' && b.confirmDuplicate === true },
  { name: 'place-vendor-order', what: 'the quick Give names no channel (the server takes no order without one: noted, not asked)', parts: PLACE, act: ['place', 'placeVendorOrder', 'checkPlaceInput'], call: 'voPlace({ code: "VND9", notes: "x" })', state: '[VO, VOF]',
    make: place('running', [CLOTH_LINE], {}), writes: 2, notAsked: /no channel/ },
  { name: 'accept-printer-delivery', what: 'three ticked, over two orders, past the order, one accepted before', parts: ACCEPT, act: ['accept', 'acceptPrinterDelivery', 'checkAcceptInput'], call: 'vlAcceptWrite(ROWS, (r, d) => parseFloat(d.qty) || 0, "")', state: 'VO',
    make: accept([ROW('vpo_a', 0, 0), ROW('vpo_b', 0, 0), ROW('vpo_a', 0, 1)]), writes: 2, shape: b => b.note === '' && b.items.length === 3 && b.items.every(i => i.kept > 0 && i.returned === 0) },
  { name: 'accept-printer-delivery', what: 'one delivery, more than claimed, one sent back, a note, orders typed', parts: ACCEPT, act: ['accept', 'acceptPrinterDelivery', 'checkAcceptInput'], state: 'VO',
    call: 'vlAcceptWrite(ROWS, () => 7, "extra came", () => 1, () => [{ orderNo: "amz-test-1", qty: 3 }])', make: accept([ROW('vpo_a', 1, 0)]), writes: 1,
    shape: b => b.note === 'extra came' && b.items[0].kept === 7 && b.items[0].returned === 1 && b.items[0].orders[0].qty === 3 },
  { name: 'accept-printer-delivery', what: 'a cancelled line (a known difference: the server refuses it)', parts: ACCEPT, act: ['accept', 'acceptPrinterDelivery', 'checkAcceptInput'], call: 'vlAcceptWrite(ROWS, () => 5, "")', state: 'VO',
    make: accept([ROW('vpo_a', 1, 0)], a => { a.lines[1].cancelled = true; }), writes: 1, shape: () => true, differs: /is cancelled/ },
  { name: 'due-receive', what: 'two challans, one comes back in full, dated back', parts: DUE, act: ['due', 'dueReceive', 'checkDueInput'], call: 'flowDueRecvSave("VND9", GOT, { date: "2026-12-20", note: "van 2" })', state: 'FLOW',
    make: due([80, 8]), writes: 1, shape: b => b.typedDate === '2026-12-20' && b.note === 'van 2' && b.receipts.length === 2 && !('record' in b) },
  { name: 'due-receive', what: 'a challan and cloth that never went on one; the new number is taken once', parts: DUE, act: ['due', 'dueReceive', 'checkDueInput'], call: 'flowDueRecvSave("VND9", GOT, {})', state: 'FLOW',
    make: due([60, 0, 30], { clash: true }), writes: 2, shape: b => b.receipts.length === 1 && b.record.vendor.code === 'VND9' && b.record.deduct === true && b.record.lines[0].metres === 30 },
  { name: 'due-receive', what: 'only cloth that never went on a challan, a test order', parts: DUE, act: ['due', 'dueReceive', 'checkDueInput'], call: 'flowDueRecvSave("VND9", GOT, { deduct: false })', state: 'FLOW',
    make: due([0, 0, 12.5], { test: true }), writes: 1, shape: b => b.receipts.length === 0 && b.record.test === true && b.record.deduct === false },
  { name: 'due-receive', what: 'the challan was closed meanwhile (a known difference: the server refuses it)', parts: DUE, act: ['due', 'dueReceive', 'checkDueInput'], call: 'flowDueRecvSave("VND9", GOT, {})', state: 'FLOW',
    make: due([60], { db: chs => { chs['RFD-202612-001'].closed = { at: 'x', by: 'y', why: 'short' }; } }), writes: 1, shape: () => true, differs: /already closed/ },
];

async function go(c, mode, act) {
  const m = c.make(), w = world(c.parts(), mode, m.own, m.els, act ? trial(act, m.db) : async () => ({ ok: true, dryRun: true, changes: [] }));
  if (m.after) m.after(w);
  let ret; try { ret = await w.run(c.call); } catch (e) { ret = 'THREW ' + (e.stack || e); }
  /* what the save left behind: its answer, every write in order, the messages and the page's own lists */
  const el = Object.keys(w.E).filter(id => w.E[id].textContent || w.E[id].className || w.E[id].innerHTML || w.E[id].disabled).sort().map(id => [id, w.E[id]]);
  return Object.assign(w, { ret, left: JSON.stringify([ret, w.writes(), el, JSON.parse(w.run(`JSON.stringify(${c.state})`))]) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();

  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const mod = S[c.act[0]], act = mod && mod[c.act[1]], check = mod && mod[c.act[2]];
    const plain = await go(c, 'none'), off = await go(c, 'off');
    ok('the page saves it', plain.ret === '' && plain.writes().length === c.writes, JSON.stringify(plain.ret) + ' ' + plain.writes().length + ' write(s)');
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, say] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, act);
      if (c.notAsked) { ok(`check on, ${say}: the same save, not asked, and that is noted`, w.left === plain.left && !w.asks().length && w.found().kind === 'none' && c.notAsked.test(w.found().text), firstDiff(plain.left, w.left) || JSON.stringify(w.found())); continue; }
      ok(`check on, ${say}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify(w.log.map(x => x.ask || 'write')));
      if (mode !== 'server') continue;
      const body = copy(w.log[0].body), said = w.found(); delete body.idToken;
      ok('…the question holds what the person gave', c.shape(body), JSON.stringify(body).slice(0, 400));
      if (c.name === 'accept-printer-delivery') ok('…"Accept ticked" is off while the server is asked, and on again after', w.log[0].accept === true && w.E.vlAccept.disabled === false);
      if (!act || !check) { leftOut('the server action\'s own check, and its writes beside the page\'s'); continue; }
      const why = check(body, TODAY);
      ok('…the server\'s own check takes it', why === '', why);
      if (c.differs) ok('…and that is noted as a difference', said.kind === 'differs' && c.differs.test([said.text].concat(said.first).join(' ')), JSON.stringify(said));
      else ok('…both sides write the same', said.kind === 'same' && !/not judged/.test(said.text), JSON.stringify(said));
    }
    for (const [mode, say] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) {
      const w = await go(c, mode, act);
      ok(`${say}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left));
    }
  }

  console.log('== a save the page itself stops is never asked about ==');
  const stops = [
    ['approve-sales-order, no delivery date', { parts: APPROVE, call: 'soApproveRun("B2B-TEST-1", FORM)', state: '[SOX]', make: so({}, B2B_LINES, [], { mode: 'lines', date: '', remarks: '' }) }, /no delivery date/],
    ['approve-vendor-order, not waiting any more', { parts: APPROVE_VO, call: 'vrqApprove("vr1", {})', state: '[VO]', make: () => { const m = vrq(false)(); m.own.VRQ.rows[0].status = 'rejected'; return m; } }, /not waiting for approval/],
    ['place-vendor-order, no channel picked on the form', { parts: PLACE, call: 'voPlace()', state: '[VO]', make: place('cut', [CUT_LINE], {}) }, /Pick who this order is for/],
    ['accept-printer-delivery, a cancelled order', { parts: ACCEPT, call: 'vlAcceptWrite(ROWS, () => 5, "")', state: 'VO', make: accept([ROW('vpo_b', 0, 0), ROW('vpo_a', 1, 0)], a => { a.status = 'Cancelled'; }) }, /is Cancelled/],
    ['due-receive, somebody else is receiving', { parts: DUE, call: 'flowDueRecvSave("VND9", GOT, {})', state: 'FLOW', make: due([60], { guard: 'Somebody else is on it.' }) }, /Somebody else is on it/, 1],   // asked first: nothing may wait between the guard and the write
    ['due-receive, more than can come', { parts: DUE, call: 'flowDueRecvSave("VND9", GOT, {})', state: 'FLOW', make: due([0, 9]) }, /is more than the/],
  ];
  for (const [say, c, re, asked] of stops) { const w = await go(c, 'server'); ok(say, re.test(String(w.ret)) && !w.writes().length && w.asks().length === (asked || 0), JSON.stringify([w.ret, w.log.length])); }
  { const m = place('cut', [CUT_LINE], { vof_channel: { value: 'Amazon' } }, 'request'), sent = [];
    const w = await go({ parts: PLACE, call: 'voPlace()', state: '[VO]', make: () => { const x = m(); x.own.vrqSubmit = async d => { sent.push(d); return ''; }; return x; } }, 'server');
    ok('place-vendor-order, sent as a request: the request goes, the server is not asked', w.ret === '' && sent.length === 1 && w.log.length === 0); }

  console.log('== due-receive: what happens while the server is asked ==');
  { /* `during` runs in the page while the question is on its way */
    const during = async (got, o, js, more) => { const m = due(got, o)(); Object.assign(m.own, more); let w = null; w = world(DUE(), 'server', m.own, m.els, async () => { w.run(js); return { ok: true, dryRun: true, changes: [] }; }); m.after(w);
      const ret = await w.run('flowDueRecvSave("VND9", GOT, {})'); return { w, ret }; };
    const NO = 'RFD-202612-001', OTHER = '{ no: "RFD-202612-009", date: "2026-12-20", lines: [] }';
    const a = await during([60], {}, `FLOW.ch = JSON.parse(JSON.stringify(FLOW.ch)); FLOW.ch["${NO}"].receipts = { r_them: { date: "2026-12-23", items: { "AMZ-TEST-1|TC-A": 60 }, by: "z", at: "z" } }`);
    ok('somebody else received the same cloth and the list was read again: nothing is written, and it says so', /changed while this was being saved/.test(a.ret) && a.w.writes().length === 0, JSON.stringify([a.ret, a.w.writes()]));
    ok('…and their receipt is still on the screen', !!a.w.run(`FLOW.ch["${NO}"].receipts.r_them`));
    const b = await during([60], {}, `FLOW.ch = Object.assign(JSON.parse(JSON.stringify(FLOW.ch)), { "RFD-202612-009": ${OTHER} })`);
    ok('the list was read again and only another challan is new: it is saved', b.ret === '' && b.w.writes().length === 1, JSON.stringify(b.ret));
    ok('…and both the new challan and this receipt are on the screen', !!b.w.run('FLOW.ch["RFD-202612-009"]') && Object.keys(b.w.run(`FLOW.ch["${NO}"].receipts`)).length === 1);
    let left = 30; const rowOf = due([0, 0, 30])().own.flowDueOf;
    const c = await during([0, 0, 30], {}, 'TAKEN()', { flowDueOf: () => rowOf().map(x => (x.notSent ? Object.assign(x, { need: left, notSent: left }) : x)), TAKEN: () => { left = 0; } });
    ok('cloth with no challan, taken in by somebody else meanwhile: no second record is made', /changed while this was being saved/.test(c.ret) && c.w.writes().length === 0, JSON.stringify([c.ret, c.w.writes()]));
    for (const mode of ['server', 'off', 'none']) {
      const m = due([60])(), w = world(DUE(), mode, m.own, m.els, async () => ({ ok: true, dryRun: true, changes: [] })); m.after(w);
      const two = await w.run('Promise.all([flowDueRecvSave("VND9", GOT, {}), flowDueRecvSave("VND9", GOT, {})])');
      ok(`pressed twice (${mode}): one receipt, the second is told to wait`, two[0] === '' && /still being saved/.test(two[1]) && w.writes().length === 1, JSON.stringify(two));
    }
    const m = due([60], { guard: 'Somebody else is on it.' })(), w = world(DUE(), 'off', m.own, m.els, async () => ({})); m.after(w);
    const one = await w.run('flowDueRecvSave("VND9", GOT, {})'); w.run('flowGuard = async () => ""'); const next = await w.run('flowDueRecvSave("VND9", GOT, {})');
    ok('a save that was stopped does not block the next one', /Somebody else/.test(one) && next === '' && w.writes().length === 1, JSON.stringify([one, next])); }

  console.log('== a vendor order request approved, a delivery accepted: what happens while the server is asked ==');
  { const during = async (parts, make, call, js) => { const m = make(); m.own.PTD = { title: 'its own window' }; let w = null, second;
      w = world(parts(), 'server', m.own, m.els, async () => { second = await w.run(js); return { ok: true, dryRun: true, changes: [] }; }); const ret = await w.run(call); return { w, ret, second }; };
    const yes = 'vrqApprove("vr1", { vendor: "VND9" })', one = accept([ROW('vpo_a', 0, 0)]), take = 'vlAcceptWrite(ROWS, () => 7, "")';
    const a = await during(APPROVE_VO, vrq(false), yes, 'VRQ.rows = VRQ.rows.map(x => Object.assign({}, x, { status: "rejected" })); ""');
    ok('the request was rejected meanwhile: nothing goes to the printer, and the rejection stays', /nothing was written/.test(a.ret) && !a.w.writes().length && a.w.run('VRQ.rows[0].status') === 'rejected' && a.w.run('VO_ASKING') === false, JSON.stringify([a.ret, a.w.writes()]));
    const b = await during(APPROVE_VO, vrq(false), yes, yes);
    ok('approved twice: the second is told to wait, one order goes out', b.ret === '' && /still being saved/.test(b.second) && b.w.writes().length === 3 && b.w.asks().length === 1, JSON.stringify([b.ret, b.second]));
    for (const js of ['PTD = null', 'PTD = { title: "another window" }']) {
      const c = await during(APPROVE_VO, vrq(false), yes, js), d = await during(ACCEPT, one, take, js);
      ok(`${js}: neither is saved, and it says so`, [c, d].every(x => /window was closed/.test(x.ret) && !x.w.writes().length) && d.w.E.vlAccept.disabled === false, JSON.stringify([c.ret, d.ret])); }
    const e = await during(ACCEPT, one, take, 'VO.rows = VO.rows.map(x => Object.assign({}, x, x.id === "vpo_a" ? { status: "Cancelled" } : {})); ""');
    ok('the order was cancelled meanwhile: it takes no goods', /is Cancelled/.test(e.ret) && !e.w.writes().length, JSON.stringify(e.ret));
    const f = await during(ACCEPT, one, take, '""'); ok('nothing happened meanwhile: accepted', f.ret === '' && f.w.writes().length === 1, JSON.stringify(f.ret)); }

  console.log('== Sales orders, the list ==');
  { const orders = [{ _id: 'AMZ-TEST-1-SEA', channel: 'Amazon', status: 'approved', orderDate: '2026-12-01', buyerName: 'Meera', lines: [{ sku: 'TC-BLUE-60', qty: 10 }, { sku: 'NAP-RED-18', qty: 4 }] },
      { _id: 'B2B-TEST-1', channel: 'B2B', status: 'submitted', orderDate: '2026-12-10', lines: [{ sku: 'RUN-OLD-72', qty: 6, brand: 'Acme' }] }];
    const ob = [{ orderNo: 'AMZ-TEST-1-SEA', sku: 'TC-BLUE-60', qty: 10 }], cutRows = [{ orderNo: 'AMZ-TEST-1-SEA', sku: 'TC-BLUE-60', pieces: 5 }], lines = [{ orderNo: 'AMZ-TEST-1-SEA', sku: 'TC-BLUE-60', pressed: 2 }];
    let wrong = false;
    const answer = async body => { const T = S.so, chk = T.checkSoQuery(body); if (chk.error) return { ok: false, code: 'refused', error: chk.error };
      const rows = T.soRows(copy(orders), chk.q.filters, T.soWork(wrong ? [] : cutRows, lines), ob);
      return { ok: true, total: rows.length, all: orders.length, rows: rows.map(({ o, s }) => ({ o: T.slimOrder(o), s: Object.assign({}, s, { groups: undefined }) })),
        tiles: { pieces: rows.reduce((n, x) => n + x.s.qty, 0), missing: rows.reduce((n, x) => n + (x.o.status === 'approved' ? x.s.missing : 0), 0) } }; };
    const page = mode => { const w = world([cut('orders/sales-orders.js', 'const soLines = o =>', '/* ---- B2B: SIZE, COLOUR')], mode, {
        SOX: { rows: copy(orders), err: '', busy: false, at: '10:00' }, PT: { cut: copy(cutRows), base: [] }, PTG: { ob: copy(ob), press: [], qc: [], err: '', busy: false, at: '10:00' }, HAS: true, ordLines: () => copy(lines), soBackCardPart: () => '',
        ptEmpty() {}, soChannels: () => [{ code: 'AMZ', name: 'Amazon' }], soFilterVal: (k, v) => v, apxOn: () => true, ptRangeOf: () => ['', ''], ptInRange: () => true, soPart: () => '', soColPart: () => '', soMonthTxt: s => s, soCanEdit: () => false,
        soModeOf: id => (/-SEA$/.test(id) ? 'SEA' : ''), SO_STATUS: { draft: { cls: '', label: 'Draft' }, submitted: { cls: '', label: 'Waiting' }, approved: { cls: '', label: 'Approved' } } }, {}, S.so ? answer : async () => ({ ok: true, total: 0, all: 0, rows: [] }));
      w.ctx.ptHas = () => w.ctx.HAS; w.draw = async () => { w.run('renderSox()'); await wait(110); return w; }; w.html = () => w.E.sxTable.innerHTML + w.E.sxKpis.innerHTML + w.E.sxMsg.textContent; return w; };
    const none = await page('none').draw(), off = await page('off').draw(), on = await page('server').draw();
    ok('the page draws its two orders', /AMZ-TEST-1-SEA/.test(none.html()) && /2 of 2 order/.test(none.html()));
    ok('check off: nothing asked, the same screen', off.asks().length === 0 && off.html() === none.html());
    ok('check on: the same screen, asked once with the filters', on.html() === none.html() && on.asks().length === 1 && on.log[0].ask.endsWith('/erp/read/sales-orders') && JSON.stringify(Object.keys(on.log[0].body.filters).sort()) === '["ch","d1","d2","md","q","smo","st"]');
    if (S.so) ok('…the same figures: "same"', on.found().kind === 'same', JSON.stringify(on.found())); else leftOut('the server\'s own figures for the list');
    await on.draw(); ok('drawn again with nothing new: not asked again', on.asks().length === 1);
    on.E.sxQ.value = 'tc-blue'; await on.draw(); ok('a search asks again', on.asks().length === 2 && on.log[1].body.filters.q === 'tc-blue' && (!S.so || on.found().kind === 'same'), JSON.stringify(on.found()));
    on.run('SOX.rows = SOX.rows.slice()'); await on.draw(); ok('a save replaced the list: asks again', on.asks().length === 3);
    on.run('PTG.ob.push({ orderNo: "X", sku: "Y" })'); await on.draw(); ok('the order book grew: asks again', on.asks().length === 4);
    if (S.so) { wrong = true; on.run('SOX.at = "10:05"'); await on.draw(); ok('another cutting figure on the server is found', on.found().kind === 'differs' && /cut: page 5 \/ server/.test(on.found().first.join(' ')), JSON.stringify(on.found())); }
    for (const [say, js] of [['still loading', 'HAS = false'], ['a register failed', 'PTG.err = "x"'], ['being read again', 'PTG.busy = true']]) { const w = page('server'); w.run(js); await w.draw(); ok(`${say}: not asked`, w.asks().length === 0); }
    const down = await page('down').draw(); ok('no connection: the same screen', down.html() === none.html() && down.found().kind === 'none'); }

  console.log('== Reserve, the list ==');
  { const master = { 'TC-BLUE-60': { articleType: 'Tablecloth', subtype: 'Round', color: 'Blue', size: '60' }, 'NAP-RED-18': { articleType: 'Napkin', subtype: '', color: 'Red', size: '18' } };
    const page = mode => { const w = world([cut('orders/sales-orders.js', 'const SO_GEN = ', '/* ---- B2B: SIZE, COLOUR'), cut('orders/reserve.js', 'function resTotals(rows) {', '/** Hand the picked SKUs')], mode, {
        RES_GROUP: { ready: 'ready', metres: 'metres', unknown: 'unknown' }, RES_PICK: new Set(), FLOW: { ppc: {} }, SOX: { rows: [{ _id: 'AMZ-TEST-1' }], err: '', at: '10:00' }, PTG: { mdb: [], ob: [], err: '', at: '10:00' },
        VO: { rows: [{ id: 'v1', vendorCode: 'VND9', status: 'Placed', lines: [{ kind: 'cut', sku: 'TC-BLUE-60', qty: 4 }] }, { id: 'v2', vendorCode: 'VND1', status: 'Placed', lines: [{ kind: 'cut', sku: 'TC-BLUE-60', qty: 2 }] }], err: '', busy: false, at: '10:00' },
        voDemandMap: () => new Map([['TC-BLUE-60', 20], ['NAP-RED-18', 9], ['ODD-1', 3]]), voExistingMap: () => new Map([['TC-BLUE-60', 6]]), resSourceMap: () => new Map([['TC-BLUE-60', new Map([['Amazon', 15], ['Shopify', 5]])], ['NAP-RED-18', new Map([['Amazon', 9]])]]),
        mdbOf: s => master[s] || null, voCutAllowed: t => t === 'Tablecloth' }, {},
      async body => { const T = S.reserve, chk = T.checkReserveQuery(body); if (chk.error) return { ok: false, code: 'refused', error: chk.error };
        const rows = w.run('resRows()').map(r => Object.assign(T.rowOut(r), { who: r.group === 'ready' ? w.ctx.resWho(r.sku) : null })), pile = g => { const l = rows.filter(r => !g || r.group === g); return { skus: l.length, pcs: l.reduce((s, r) => s + r.left, 0) }; };
        return { ok: true, total: rows.length, rows, summary: Object.assign(pile(''), { ready: pile('ready'), metres: pile('metres'), unknown: pile('unknown'), src: T.srcTotals(rows) }) }; });
      if (!S.reserve) w.ctx.fetch = async (u, i) => { w.log.push({ ask: u, body: JSON.parse(i.body) }); return { status: 200, json: async () => ({ ok: true, total: 0, rows: [] }) }; };
      w.draw = async () => { w.run('resRender()'); await wait(110); return w; }; w.html = () => w.E.ptDlgBody.innerHTML; return w; };
    const none = await page('none').draw(), off = await page('off').draw(), on = await page('server').draw();
    ok('the page draws its three piles', /Ready to give a printer — 1 SKU/.test(none.html()) && /ODD-1/.test(none.html()));
    ok('check off: nothing asked, the same list', off.asks().length === 0 && off.html() === none.html());
    ok('check on: the same list, asked once', on.html() === none.html() && on.asks().length === 1 && on.log[0].ask.endsWith('/erp/read/reserve'));
    if (S.reserve) ok('…the same figures: "same"', on.found().kind === 'same', JSON.stringify(on.found())); else leftOut('the server\'s own figures for Reserve');
    on.run('RES_PICK.add("TC-BLUE-60")'); await on.draw(); ok('a tick redraws the list but does not ask again', on.asks().length === 1);
    on.run('VO.rows = VO.rows.concat([{ id: "v3", vendorCode: "VND1", lines: [] }])'); await on.draw(); ok('an order was placed: asks again', on.asks().length === 2);
    for (const [say, js] of [['the vendor orders failed', 'VO.err = "x"'], ['no sales orders read', 'SOX.rows = null'], ['the registers failed', 'PTG.err = "x"']]) { const w = page('server'); w.run(js); await w.draw(); ok(`${say}: not asked`, w.asks().length === 0); }
    const down = await page('down').draw(); ok('no connection: the same list', down.html() === none.html() && (!S.reserve || down.found().kind === 'none')); }

  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} not checked (this Node cannot read the server's .ts files)` : ''}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
