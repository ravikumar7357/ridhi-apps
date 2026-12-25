/* THE R-ONE SERVER BESIDE MORE ORDER SCREENS (25 Dec): the Customer Orders list, and three saves (close or reopen Shopify / Online lines, ask for
 * an order line to be deleted and answer it, ask for a quantity change and answer it). As tests/erp-server-orders-test.js: the page's real
 * functions are cut out of the source and run with the real src/app/core/erp-server.js. What must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js, in the same order
 *   - check on: the page's writes, answer, messages and lists are the same, also when the server refuses, fails or never answers
 *   - both sides write the same ("same") against the server's REAL code; a figure that differs is found
 *   - a second press while the server is asked does not save twice, and what changed meanwhile is not written over
 * Made-up SKUs and people only.
 *   node tests/erp-server-orders-2-test.js      (SRC=<folder> = a broken copy of src/app, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm'), { pathToFileURL } = require('url');
const SRC = process.env.SRC || path.join(__dirname, '..', 'src', 'app');
const SERVER = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0, left = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const file = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
function cut(f, from, to) {
  const s = file(f), a = s.indexOf(from), b = a < 0 ? -1 : s.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`${f}: "${a < 0 ? from : to}" not found`);
  return s.slice(a, b);
}
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* The names of this lane are put on the lists of erp-server.js when they are not there yet: until the lead adds them the check is off. */
const NAMES = { 'customer-orders': 'READS', 'close-lines': 'SAVES', 'delete-requests': 'SAVES', 'quantity-changes': 'SAVES' };
function erpServer() {
  let s = file('core/erp-server.js');
  Object.entries(NAMES).forEach(([n, list]) => { const head = `const SRV_${list} = Object.freeze({`; if (!s.includes(head)) throw new Error('core/erp-server.js: ' + head + ' not found'); if (!s.includes(`'${n}':`)) s = s.replace(head, `${head}\n  '${n}': 'x',`); });
  return s;
}

const NOW = Date.UTC(2026, 11, 23, 6, 0, 0), WHO = 'Asha@Example.test';
class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const FixedMath = Object.create(Math, { random: { value: () => 0.123456789 } });
const RUNNING_AS = { server: 1, down: 1, silent: 1, refuses: 1, notdata: 1, mistake: 1, vendor: 1 };   // the check is on in these

/** What core.rt_get answers for a path of the made-up database (a list: by its keys). */
const read = (db, p, by, eq) => { const v = p.split('/').reduce((x, k) => (x == null ? undefined : x[k]), db); return copy(by && v ? Object.fromEntries(Object.entries(v).filter(([, r]) => r && r[by] === eq)) : v == null ? null : v); };
/** The page's own save, done to the database: null removes. */
function write(db, up) { Object.entries(up).forEach(([p, v]) => { const k = p.split('/'), last = k.pop(); let at = db; k.forEach(x => { if (at[x] == null || typeof at[x] !== 'object') at[x] = {}; at = at[x]; }); if (v == null) delete at[last]; else at[last] = copy(v); }); }

/** The page around the cut code. mode: 'none' (no erp-server.js, as in the older harnesses) | 'off' (live ERP) | one of RUNNING_AS. */
function world(parts, mode, db, own, els, answer) {
  const log = [], store = {}, E = {};
  const el = (id, v) => (E[id] = Object.assign({ value: '', textContent: '', innerHTML: '', className: '', title: '', disabled: false, classList: { toggle() {} } }, v));
  Object.keys(els || {}).forEach(id => el(id, els[id]));
  const obUC = s => String(s == null ? '' : s).trim().toUpperCase();
  const ptList = v => (!v ? [] : Array.isArray(v) ? v.filter(Boolean) : Object.keys(v).map(k => Object.assign({ _key: k }, v[k])));
  const ctx = {
    console: { log() {}, info() {}, warn() {} }, Date: FixedDate, Math: FixedMath, AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, mode === 'silent' || ms === 31000 ? 30 : ms),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { __TEST_ERP: RUNNING_AS[mode] ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => false,
    auth: { currentUser: { getIdToken: async () => 'tok' } }, auditId: () => { if (mode === 'mistake') throw new Error('x'); return 'mj2k4x9a_q7w3zt'; },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); log.push({ ask: url, body });
      if (mode === 'down') throw new Error('Failed to fetch');
      if (mode === 'silent') return new Promise(() => {});
      if (mode === 'notdata') return { status: 502, json: async () => { throw new Error('not JSON'); } };
      const a = mode === 'refuses' ? { ok: false, code: 'refused', error: 'The server says no.' } : await answer(body, url);
      return { status: 200, json: async () => copy(a) };
    },
    $: id => E[id] || el(id), esc: s => String(s == null ? '' : s), nf: n => Number(n || 0).toLocaleString('en-US'), obUC, obKeyOf: (no, sku) => obUC(no) + '|' + obUC(sku), PT_NONE: [],
    ME: { email: WHO, admin: true, tabs: [] }, ptList, ptGet: async p => read(db, p), ptDlgMsg() {},
    ptPut: async (p, v) => { log.push({ put: p, v: copy(v) }); write(db, { [p]: v }); }, ptPatch: async up => { log.push({ patch: copy(up) }); write(db, up); },
    b2bpsReleaseOnChange: async x => { log.push({ released: copy(x) }); }, renderOrd() {}, renderSox() {}, soCanApprove: () => true, SO_NO_APPROVE: 'no right',
  };
  Object.assign(ctx, own);
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(erpServer(), ctx);
  parts.forEach(p => vm.runInContext(p, ctx));
  return { ctx, log, store, E, db, run: code => vm.runInContext(code, ctx), asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {} };
}

/* ---- the server's own code, on the same made-up database; it writes nothing and lists what it was told to write (as dry-run.ts does) ---- */
const S = {};
async function serverCode() {
  const want = { close: 'actions/close-lines.ts', del: 'actions/delete-requests.ts', qty: 'actions/quantity-changes.ts', cx: 'reads/customer-orders.ts' };
  for (const k of Object.keys(want)) {
    try { S[k] = await import(pathToFileURL(path.join(SERVER, want[k])).href); } catch (e) { left++; console.log(`  NOT CHECKED (this Node cannot read ${want[k]}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
function trial(action, db, lineOf) {
  return async sent => {
    const input = Object.assign({}, sent), changes = []; delete input.idToken;
    const touched = p => changes.some(c => c.p === p || c.p.startsWith(p + '/') || p.startsWith(c.p + '/'));
    const sql = { query: async (q, a) => {
      if (/rt_get/.test(q)) { if (touched(a[0])) throw new Error('reads back what it has just written: ' + a[0]); return [{ v: read(db, a[0], a[1], a[2] == null ? null : JSON.parse(a[2])) }]; }
      if (/rt_save/.test(q)) { JSON.parse(a[0]).forEach(c => changes.push({ k: c.k, p: c.p, v: c.v })); return []; }
      if (/advisory/.test(q)) return [];
      throw new Error('cannot be tried: ' + q);
    } };
    try { await action(WHO, input, { tx: work => work(sql), perms: async () => ({ admin: true }), now: () => NOW, lineOf }); return { ok: true, dryRun: true, changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
}

/* ---- the three saves ---- */
const WINDOW = () => cut('production/job-work-corrections.js', 'const JW_SHUT = ', '/** Newly rejected pieces');   // is the window still the one Save was pressed in
const CLOSE = () => [WINDOW(), cut('orders/close-lines.js', 'const ORD_CLOSE_WHY = [', '/* ---------- the dialog: every way in one place')];
const DEL = () => [WINDOW(), cut('orders/delete-requests.js', 'let ODR = {', "$('sxDelReqs').onclick").replace(/\$\('ptDlgBody'\)\.addEventListener[\s\S]*?\n\}\);\n/, '')];
const QTY = () => [WINDOW(), cut('orders/sales-orders.js', 'const soLines = o =>', '/** AIR / SEA'), cut('orders/raise-sales-order.js', 'function soDoneOn(', '/** AN APPROVED ORDER'), cut('orders/raise-sales-order.js', 'const soBookId = ', '\n'),
  cut('orders/raise-sales-order.js', 'const soQtyStage = ', '/**\n * ASK FOR A QUANTITY TO CHANGE'), file('orders/quantity-trim-papers.js'), file('orders/quantity-changes.js'), cut('orders/quantity-sheet.js', 'function soQtyBulkPlan(', "/* The export's columns")];

const rowsOf = o => Object.keys(o || {}).map(k => Object.assign({ _key: k }, copy(o[k])));
const close = (more, book) => () => {
  const says = Object.assign({ shopSays: '' }, more), db = { pt_orderBook: Object.assign({ a: Object.assign({ id: 'a', orderNo: 'SHP-1', sku: 'TC-BLUE-60', qty: 4 }, says), b: Object.assign({ id: 'b', orderNo: 'SHP-1', sku: 'TC-BLUE-60', qty: 2 }, says),
    c: { id: 'c', orderNo: 'ONL-2', sku: 'NAP-RED-18', qty: 5, shopDoneLog: [{ act: 'reopen', note: 'x', at: 'y', by: 'z' }] } }, book), pt_shopProd: { 'ONL-2__NAP-RED-18': { handedQty: 3 } } };
  return { db, own: { PTG: { ob: rowsOf(db.pt_orderBook), shopProd: copy(db.pt_shopProd) }, ordIsMto: no => /^(SHP|ONL)-/.test(no), spOf: (no, sku) => db.pt_shopProd[no + '__' + sku],
    ordLines() { const m = new Map(); this.PTG.ob.forEach(r => { const k = r.orderNo + '|' + r.sku, l = m.get(k) || { orderNo: r.orderNo, sku: r.sku, qty: 0, open: true }; l.qty += r.qty; l.shopSays = r.shopSays || l.shopSays; l.shopDoneAt = r.shopDoneAt || ''; l.open = !r.shopDoneAt; m.set(k, l); }); return [...m.values()]; } } };
};
const ODR_ID = 'odr_B2B-1_TC-BLUE-60';
const del = more => () => {
  const line = { orderNo: 'B2B-1', sku: 'TC-BLUE-60', qty: 10, orderDate: '2026-12-01', articleType: 'Tablecloth', articleSubtype: 'Round', color: 'Blue', size: '60', src: 'SO', cut: 4, issued: 3, received: 2, pressed: 1 };
  const other = { orderNo: 'SHP-7', sku: 'NAP-RED-18', qty: 1, cut: 0, issued: 0, received: 0, pressed: 0 };
  const req = l => ({ id: `odr_${l.orderNo}_${l.sku}`, status: 'pending', orderNo: l.orderNo, sku: l.sku, qty: l.qty, work: { cut: 1, issued: 0, received: 0, pressed: 0 }, why: 'twice', by: 'ravi@example.test', at: '2026-12-22T05:00:00.000Z' });
  const db = { pt_orderBook: { k1: { orderNo: 'B2B-1', sku: 'TC-BLUE-60', qty: 6 }, k2: { orderNo: 'B2B-1', sku: 'tc-blue-60', qty: 4 }, k3: { orderNo: 'B2B-1', sku: 'NAP-RED-18', qty: 5 }, k4: { orderNo: 'SHP-7', sku: 'NAP-RED-18', qty: 1 } },
    pt_salesOrders: { 'B2B-1': { status: 'approved', lines: [{ sku: 'TC-BLUE-60', qty: 6 }, { sku: 'NAP-RED-18', qty: 5 }, { sku: 'tc-blue-60', qty: 4 }], removedLines: [{ sku: 'OLD' }], updatedAt: 'then' } },
    pt_obDeleteReqs: { [ODR_ID]: req(line), 'odr_SHP-7_NAP-RED-18': req(other) } };
  if (more) more(db);
  return { db, lines: [line, other], own: { ORD: { pick: new Set() }, PTG: { ob: rowsOf(db.pt_orderBook) }, SOX: { rows: Object.keys(db.pt_salesOrders).map(k => Object.assign({ _id: k }, copy(db.pt_salesOrders[k]))) }, pbCount: () => 0,
    soLines: o => (Array.isArray(o.lines) ? o.lines : Object.values(o.lines || {})).filter(Boolean), ordLines: () => copy([line, other]) }, els: { odrWhy: { value: ' cancelled ' }, odrNote: { value: ' for March ' }, sxMsg: {}, odMsg: {} } };
};
const PLAN = 'AMZ-1__TC-BLUE-60';
const qty = (to, more) => () => {
  const db = { pt_salesOrders: { 'AMZ-1': { status: 'approved', lines: [{ sku: 'TC-BLUE-60', qty: 60, deliveryDate: '2027-01-10' }, { sku: 'NAP-RED-18', qty: 5 }, { sku: 'TC-BLUE-60', qty: 40, deliveryDate: '2027-02-10' }],
      qtyAdjustments: { adj_1: { id: 'adj_1', sku: 'TC-BLUE-60', from: 100, to, why: 'less', by: 'm@example.test', at: 'x', stage: 'pending' } } } },
    pt_orderBook: { 'ob_so_AMZ-1_TC-BLUE-60': { id: 'ob_so_AMZ-1_TC-BLUE-60', orderNo: 'AMZ-1', sku: 'TC-BLUE-60', qty: 100 } },
    pt_cuttingData: { c1: { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 30 }, c2: { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 5, rejPieces: 5, rejected: true } },
    pt_ppc: { [PLAN]: { qty: 100, fabric: { perPc: 1.5, metres: 150 } } }, pt_flowPrintOrders: { 'PRN-1': { items: { [PLAN]: { pcs: 100 } } } }, pt_flowChallans: {},
    pt_vendorOrders: { VND9: { v1: { id: 'v1', orderNo: 'VPO-1', status: 'Placed', lines: [{ lineId: 'l1', kind: 'cut', flowKey: PLAN, qty: 100, forOrders: [{ orderNo: 'AMZ-1', qty: 100 }] }], vSent: { s1: { lineId: 'l1', qty: 60 } } },
      v2: { id: 'v2', orderNo: 'VPO-2', status: 'Placed', lines: [{ lineId: 'l2', kind: 'running', flowPart: PLAN + '|a', meters: 150, forOrders: [{ orderNo: 'AMZ-1', qty: 100 }] }] } } } };
  if (more) more(db);
  const base = {}; Object.values(db.pt_baseData || {}).forEach(r => { base[r.orderNo + '|' + r.sku] = (base[r.orderNo + '|' + r.sku] || 0) + r.receivedPieces; });
  return { db, own: { SOX: { rows: Object.keys(db.pt_salesOrders).map(k => Object.assign({ _id: k }, copy(db.pt_salesOrders[k]))) }, PTG: { ob: rowsOf(db.pt_orderBook) }, FLOW: { ppc: copy(db.pt_ppc), po: copy(db.pt_flowPrintOrders), at: 1 },
    VO: { rows: Object.entries(db.pt_vendorOrders).flatMap(([code, l]) => Object.values(l).map(o => Object.assign({ vendorCode: code }, copy(o)))) }, flowLoad: async () => {}, ensureVo: async () => {}, flowChIndex: () => (Object.keys(db.pt_flowChallans).length ? { [PLAN]: {} } : {}),
    obCutQty: (no, sku) => Object.values(db.pt_cuttingData).filter(r => r.orderNo === no && r.sku === sku).reduce((s, r) => s + r.pieces - (r.rejected ? r.rejPieces : 0), 0),
    obBaseIndex: () => new Map(Object.keys(base).map(k => [k, { received: base[k] }])), obPressQty: () => 0 } };
};
const SHEET = '[{ row: 2, order: "amz-1", sku: "nap-red-18", qty: "8", why: "more" }, { row: 3, order: "AMZ-1", sku: "TC-BLUE-60", qty: "80", why: "less" }, { row: 4, order: "AMZ-1", sku: "NOPE", qty: "1", why: "x" }]';
const noAsk = db => { delete db.pt_salesOrders['AMZ-1'].qtyAdjustments; };

const SAVES = [
  { name: 'close-lines', what: 'two lines, one of two rows, one with nothing to close left out', parts: CLOSE, act: ['close', 'closeLines'], call: 'ordCloseRun(["SHP-1|TC-BLUE-60", "ONL-2|NAP-RED-18", "SHP-9|X"], "partial", " enough ").then(r => (r.closed === 1 ? "" : JSON.stringify(r)))', state: 'PTG', make: close(),
    writes: 1, shape: b => b.op === 'close' && b.items.length === 1 && b.items[0].why === 'partial' && b.items[0].note === 'enough', wrong: db => { db.pt_shopProd['ONL-2__NAP-RED-18'].handedQty = 2; }, finds: /shopDoneHanded: page 3 \/ server 2/ },
  { name: 'close-lines', what: 'what Shopify says', parts: CLOSE, act: ['close', 'closeLines'], call: 'ordCloseRun(["SHP-1|TC-BLUE-60"], "shopify", "").then(r => r.err || "")', state: 'PTG', make: close({ shopSays: 'refunded' }), writes: 1, shape: b => b.items[0].why === 'shopify' },
  { name: 'close-lines', what: 'reopen', parts: CLOSE, act: ['close', 'closeLines'], call: 'ordReopenRun(["SHP-1|TC-BLUE-60"], "still needed").then(r => r.err || "")', state: 'PTG', make: close({ shopDoneAt: '2026-12-01', shopDoneWhy: 'stock', shopDoneBy: 'x', shopDoneHanded: 0, shopDoneLog: [{ act: 'close', at: 'x' }] }),
    writes: 1, shape: b => b.op === 'reopen' && b.note === 'still needed' && b.items.length === 1 },
  { name: 'delete-requests', what: 'ask: a line answered before, and one already waiting (left out)', parts: DEL, act: ['del', 'deleteRequests'], call: 'odrAskSave(["B2B-1|TC-BLUE-60", "SHP-7|NAP-RED-18"])', state: '[ODR.rows, PTG]',
    make: del(db => { Object.assign(db.pt_obDeleteReqs[ODR_ID], { status: 'kept', answeredBy: 'm@example.test', answeredAt: 'y', note: 'needed' }); }), writes: 1, shape: b => b.op === 'ask' && b.lines.length === 1 && b.why === 'cancelled',
    wrongLine: l => Object.assign({}, l, { cut: 9 }), finds: /work\/cut: page 4 \/ server 9/ },
  { name: 'delete-requests', what: 'delete two: one on a sales order, one only in the book', parts: DEL, act: ['del', 'deleteRequests'], call: `odrDeleteRun(["${ODR_ID}", "odr_SHP-7_NAP-RED-18"])`, state: '[ODR.rows, PTG, SOX]', make: del(), writes: 2, shape: b => b.op === 'delete' && b.ids.length === 2 },
  { name: 'delete-requests', what: 'keep two, with a note', parts: DEL, act: ['del', 'deleteRequests'], call: `odrKeepRun(["${ODR_ID}", "odr_SHP-7_NAP-RED-18"])`, state: 'ODR.rows', make: del(), writes: 1, shape: b => b.op === 'keep' && b.note === 'for March' },
  { name: 'quantity-changes', what: 'approve down, the printers\' papers follow', parts: QTY, act: ['qty', 'quantityChanges'], call: 'ordQtyApprove("AMZ-1", "adj_1")', state: '[SOX, PTG, VO]', make: qty(50), writes: 2, shape: b => b.op === 'approve' && b.orderNo === 'AMZ-1' && b.logId === 'adj_1',
    wrong: db => { db.pt_salesOrders['AMZ-1'].lines[2].qty = 30; }, finds: /appliedFrom: page 100 \/ server 90/ },
  { name: 'quantity-changes', what: 'approve down, the cloth is on a challan', parts: QTY, act: ['qty', 'quantityChanges'], call: 'ordQtyApprove("AMZ-1", "adj_1")', state: '[SOX, PTG, VO]', make: qty(50, db => { db.pt_flowChallans.C1 = { no: 'C1', lines: [{ key: PLAN }] }; }), writes: 2, shape: b => b.op === 'approve' },
  { name: 'quantity-changes', what: 'approve up, not in the order book', parts: QTY, act: ['qty', 'quantityChanges'], call: 'ordQtyApprove("AMZ-1", "adj_1")', state: '[SOX, PTG, VO]', make: qty(130, db => { db.pt_orderBook = {}; }), writes: 2, shape: b => b.op === 'approve' },
  { name: 'quantity-changes', what: 'approve, but more was cut meanwhile (found: the server refuses)', parts: QTY, act: ['qty', 'quantityChanges'], call: 'ordQtyApprove("AMZ-1", "adj_1")', state: '[SOX, PTG, VO]', make: qty(50), writes: 2, shape: b => b.op === 'approve',
    wrong: db => { db.pt_cuttingData.c9 = { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 40 }; }, finds: /70 piece\(s\) have already been cut/ },
  { name: 'quantity-changes', what: 'turned down', parts: QTY, act: ['qty', 'quantityChanges'], call: 'ordQtyReject("AMZ-1", "adj_1", " already cut ")', state: 'SOX', make: qty(50), writes: 1, shape: b => b.op === 'reject' && b.why === 'already cut' },
  { name: 'quantity-changes', what: 'a sheet: two lines asked, one refused by the page', parts: QTY, act: ['qty', 'quantityChanges'], call: `soQtyBulkRun(soQtyBulkPlan(${SHEET})).then(r => r.err || (r.done === 2 ? "" : JSON.stringify(r)))`, state: 'SOX', make: qty(0, noAsk), writes: 1,
    shape: b => b.op === 'ask' && b.via === 'sheet' && b.items.length === 2 && b.items[1].to === 80, wrong: db => { db.pt_salesOrders['AMZ-1'].lines[0].qty = 61; }, finds: /from: page 100 \/ server 101/ },
];
const lineOfOf = (m, change) => async (no, sku) => { const l = (m.lines || []).find(x => x.orderNo === no && x.sku === sku); return l ? copy(change ? change(l) : l) : null; };

/** One save. `srv` changes what the SERVER sees; `during` runs in the page while the server is asked. */
async function go(c, mode, act, o) {
  o = o || {};
  const m = c.make(), theirs = copy(m.db); if (o.srv) o.srv(theirs); Object.assign(m.own, o.own);
  const w = world(c.parts(), mode, m.db, m.own, m.els, async (body, url) => { if (o.during) o.during(w); return act ? trial(act, theirs, m.lines ? lineOfOf(m, o.line) : undefined)(body, url) : { ok: true, dryRun: true, changes: [] }; });
  if (m.own.ordLines) w.ctx.ordLines = m.own.ordLines.bind(w.ctx);
  /* a vendor has no right to these screens at all, so only the check itself is told that a vendor is signed in */
  if (mode === 'vendor') { const on = w.ctx.srvOn; w.ctx.srvOn = name => { const was = w.ctx.spIsVendor; w.ctx.spIsVendor = () => true; try { return on(name); } finally { w.ctx.spIsVendor = was; } }; }
  let ret; try { ret = await w.run(o.call || c.call); } catch (e) { ret = 'THREW ' + (e.stack || e); }
  const el = Object.keys(w.E).filter(id => w.E[id].textContent || w.E[id].innerHTML || w.E[id].disabled).sort().map(id => [id, w.E[id].className, w.E[id].textContent, w.E[id].innerHTML]);
  return Object.assign(w, { ret, left: JSON.stringify([ret, w.writes(), el, JSON.parse(w.run(`JSON.stringify(${c.state})`))]) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();

  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const act = S[c.act[0]] && S[c.act[0]][c.act[1]];
    const plain = await go(c, 'none'), off = await go(c, 'off');
    ok('the page saves it', plain.ret === '' && plain.writes().length === c.writes, JSON.stringify(plain.ret) + ' ' + JSON.stringify(plain.writes()).slice(0, 500));
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, say] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, act);
      ok(`check on, ${say}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify(w.log.map(x => x.ask || 'write')));
      if (mode !== 'server') continue;
      ok('…the question holds what the person gave', c.shape(w.log[0].body), JSON.stringify(w.log[0].body).slice(0, 400));
      if (act) ok('…both sides write the same', w.found().kind === 'same', JSON.stringify(w.found()));
    }
    if (act && c.finds) { const w = await go(c, 'server', act, { srv: c.wrong, line: c.wrongLine }), f = w.found(); ok('another figure on the server is found, and the page still saves its own', f.kind === 'differs' && c.finds.test([f.text].concat(f.first).join(' ')) && w.left === plain.left, JSON.stringify(f)); }
    for (const [mode, say] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) { const w = await go(c, mode, act); ok(`${say}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left)); }
    { const one = c.call.replace(/\.then\(.*$/, ''), w = await go(c, 'server', act, { call: `Promise.all([${one}, ${one}])` });
      ok('pressed twice while the server is asked: one save, the second is told to wait', w.writes().length === c.writes && w.ret.length === 2 && w.ret.filter(r => /still being saved/.test(String((r && r.err) || r))).length === 1, JSON.stringify(w.ret) + ' ' + w.writes().length); }
  }

  console.log('== what changed while the server was asked is not written over ==');
  const by = (name, what) => SAVES.find(c => c.name === name && c.what.startsWith(what));
  for (const [say, c, during, re] of [
    ['a line was closed by somebody else', by('close-lines', 'what Shopify'), w => w.run('PTG.ob = PTG.ob.map(r => (r.id === "a" ? Object.assign({}, r, { shopDoneAt: "now" }) : r))'), /changed in the meantime/],
    ['the same line was asked for by somebody else', by('delete-requests', 'ask'), w => { w.db.pt_obDeleteReqs[ODR_ID].status = 'pending'; }, /somebody else asked/],
    ['the request was answered by somebody else', by('delete-requests', 'delete'), w => { w.db.pt_obDeleteReqs[ODR_ID].status = 'kept'; }, /no longer waiting/],
    ['the sales order got a line meanwhile', by('delete-requests', 'delete'), w => { w.db.pt_salesOrders['B2B-1'].lines.push({ sku: 'NEW', qty: 1 }); }, /B2B-1 was changed by someone else/],
    ['a request to keep was answered by somebody else', by('delete-requests', 'keep'), w => { w.db.pt_obDeleteReqs[ODR_ID].status = 'deleted'; }, /no longer waiting/],
    ['the quantity change was answered by somebody else', by('quantity-changes', 'approve down, the printers'), w => w.run('SOX.rows = JSON.parse(JSON.stringify(SOX.rows)); SOX.rows[0].qtyAdjustments.adj_1.stage = "rejected"'), /changed in the meantime/],
    ['the order changed under a sheet', by('quantity-changes', 'a sheet'), w => w.run('SOX.rows = JSON.parse(JSON.stringify(SOX.rows)); SOX.rows[0].lines[0].qty = 1'), /changed in the meantime/],
    ['more was cut than the new quantity', by('quantity-changes', 'approve down, the printers'), w => { w.db.pt_cuttingData.c9 = { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 40 }; }, /changed in the meantime/],
    ['more was cut than a line of the sheet asks', by('quantity-changes', 'a sheet'), w => { w.db.pt_cuttingData.c9 = { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 60 }; }, /changed in the meantime/],
    ['the printer sent more on the vendor order', by('quantity-changes', 'approve down, the printers'), w => w.run('VO.rows[0].vSent.s1.qty = 80'), /changed in the meantime/],
    ['the plan in PPC got another cloth figure', by('quantity-changes', 'approve down, the printers'), w => w.run(`FLOW.ppc["${PLAN}"].fabric.perPc = 2`), /changed in the meantime/],
  ]) { const w = await go(c, 'server', null, { during }); ok(`${say}: nothing is written, and it says so`, w.writes().length === 0 && re.test(String(w.ret)), JSON.stringify([w.ret, w.writes()]).slice(0, 400)); }
  { const c = by('quantity-changes', 'approve down, the printers'), w = await go(c, 'server', null, { during: x => x.run('SOX.rows = JSON.parse(JSON.stringify(SOX.rows))') }); ok('the list was only read again, the same: it is saved', w.ret === '' && w.writes().length === c.writes, JSON.stringify(w.ret)); }

  { const c = by('quantity-changes', 'approve down, the printers'), w = await go(c, 'server', null, { during: x => { x.db.pt_cuttingData.c9 = { orderNo: 'AMZ-1', sku: 'TC-BLUE-60', pieces: 5 }; } }); ok('a little more was cut, the plan is the same: it is saved', w.ret === '' && w.writes().length === c.writes, JSON.stringify(w.ret)); }

  console.log('== the window was closed, or another one opened, while the server was asked ==');
  for (const c of SAVES) for (const [say, next] of [['closed', null], ['another one is open', { title: 'other' }]]) {
    const w = await go(c, 'server', null, { own: { PTD: { title: 'mine' } }, during: x => { x.ctx.PTD = next; } });
    ok(`${c.name}, ${c.what}: ${say}: nothing is written, and it says so`, w.writes().length === 0 && w.asks().length === 1 && /window was closed/.test(JSON.stringify(w.ret)) && /window was closed/.test(w.E.odMsg.textContent), JSON.stringify([w.ret, w.writes()]).slice(0, 300)); }
  { const c = by('quantity-changes', 'approve down, the printers'), w = await go(c, 'server', null, { own: { PTD: { title: 'mine' } } }); ok('the same window all the time: it is saved', w.ret === '' && w.writes().length === c.writes, JSON.stringify(w.ret)); }
  { const two = { parts: QTY, state: 'SOX', call: 'ordQtyAnswerRun(["AMZ-1|adj_1", "AMZ-1|adj_2"], false)', make: qty(50, db => { db.pt_salesOrders['AMZ-1'].qtyAdjustments.adj_2 = { id: 'adj_2', sku: 'NAP-RED-18', from: 5, to: 8, why: 'more', by: 'm@example.test', at: 'x', stage: 'pending' }; }) };
    const all = await go(two, 'server', null, { own: { PTD: { title: 'mine' } } }), w = await go(two, 'server', null, { own: { PTD: { title: 'mine' } }, during: x => { x.ctx.PTD = { title: 'other' }; } });
    ok('two ticked: both are answered', all.ret === '' && all.asks().length === 2, JSON.stringify(all.ret)); ok('two ticked, the window closed at the first: neither is answered', w.writes().length === 0 && w.asks().length === 1, JSON.stringify([w.ret, w.asks().length])); }

  console.log('== a save the page itself stops is never asked about; the card without a filed request is not asked either ==');
  for (const [say, c, call, re] of [
    ['closing without a reason', by('close-lines', 'two'), 'ordCloseRun(["SHP-1|TC-BLUE-60"], "", "").then(r => r.skipped.join())', /pick a reason/],
    ['asking without a why', by('delete-requests', 'ask'), '($("odrWhy").value = "", odrAskSave(["B2B-1|TC-BLUE-60"]))', /Say why/],
    ['a quantity below what was cut', by('quantity-changes', 'approve down, the printers'), '(SOX.rows[0].qtyAdjustments.adj_1.to = 20, ordQtyApprove("AMZ-1", "adj_1"))', /30 piece\(s\) have already been cut/]]) {
    const w = await go(c, 'server', null, { call }); ok(say, re.test(String(w.ret)) && w.log.length === 0, JSON.stringify([w.ret, w.log.length])); }
  { const c = by('delete-requests', 'delete'), call = `odrDeleteReqs([{ id: "${ODR_ID}", orderNo: "B2B-1", sku: "TC-BLUE-60", why: "PPC" }])`, off = await go(c, 'off', null, { call }), w = await go(c, 'server', null, { call });
    ok('the "Sent back by PPC" card: saved as before, not asked', w.ret === '' && w.asks().length === 0 && w.left === off.left && w.writes().length === 2, JSON.stringify(w.ret)); }

  console.log('== Customer orders, the list ==');
  { const start = { pt_cxOrders: { x1: { id: 'x1', orderNo: 'CX-1', orderDate: '2026-12-02', channel: 'Shopify', sku: 'TC-BLUE-60', qty: 4, articleType: 'Tablecloth', color: 'Blue' }, x2: { orderNo: 'CX-2', orderDate: '2026-12-05', channel: 'Amazon', sku: 'NAP-RED-18', qty: '9', status: 'Open' },
      x3: { id: 'x3', orderNo: 'CX-3', orderDate: '2026-12-01', channel: 'Shopify', sku: 'TC-BLUE-60', qty: 1, status: 'Fulfilled-Amazon' }, x4: { id: 'x4', orderNo: 'CX-4', orderDate: '2026-12-03', channel: 'Shopify', sku: 'TC-BLUE-60', qty: 20 } },
      pt_fgiLedger: { l1: { sku: 'TC-BLUE-60', txnType: 'OPENING', qty: 7, createdAt: '1' }, l2: { sku: 'TC-BLUE-60', txnType: 'ISSUE', qty: 2, createdAt: '2' } } };
    const repl = [{ sku: 'NAP-RED-18', totalStock: 12 }, { sku: 'TC-BLUE-60', totalStock: 3 }];
    const page = (mode, o) => { o = o || {}; const db = copy(start), theirs = copy(start); if (o.srv) o.srv(theirs);
      const answer = async body => { const q = S.cx.checkCxQuery(body); if (q.error) return { ok: false, code: 'refused', error: q.error };
        const a = S.cx.buildCustomerOrders({ orders: theirs.pt_cxOrders, ledger: theirs.pt_fgiLedger, amazon: o.amazon ? S.cx.amazonHave(repl) : null }, q.q);
        return Object.assign({ ok: true, amazonFrom: o.amazon ? 'snapshot' : 'none', offset: q.q.offset }, a); };
      const stock = rows => { const m = new Map(); (rows || []).forEach(r => { const b = m.get(r.sku) || { current: 0 }; b.current += r.txnType === 'ISSUE' ? -r.qty : r.qty; m.set(r.sku, b); }); return m; };
      const w = world([cut('orders/customer-orders.js', 'const CX_STATUS = {', '/* ---- the decision ---- */')], mode, db, { FGI: { rows: null }, PTG_MASTER: 'm', ptNeed: async () => {}, ptStamp: () => '10:00', ptEmpty() {}, ptFillSelect() {}, ptImgCell: () => '', ptImgFill() {}, ptImgPatch: null,
        replRowMap: () => Object.fromEntries(repl.map(r => [r.sku, r])), fgiOf: () => ({ current: 0 }) }, {}, S.cx ? answer : async () => ({ ok: true, total: 0, rows: [] }));
      w.ctx.fgiStock = () => stock(w.ctx.FGI.rows);
      if (o.noStock) { const g = w.ctx.ptGet; w.ctx.ptGet = async p => { if (p === 'pt_fgiLedger') throw new Error('no'); return g(p); }; }
      w.open = async () => { await w.run('ensureCx()'); await wait(110); return w; }; w.html = () => w.E.cxTable.innerHTML + w.E.cxKpis.innerHTML + w.E.cxMsg.textContent; return w; };
    const none = await page('none').open(), off = await page('off').open(), on = await page('server').open();
    ok('the page draws its four lines', /CX-1/.test(none.html()) && /4 of 4 line/.test(none.html()), none.html().slice(-200));
    ok('check off: nothing asked, the same screen', off.asks().length === 0 && off.html() === none.html());
    ok('check on: the same screen, asked once, after its data was read', on.html() === none.html() && on.asks().length === 1 && on.log[0].ask.endsWith('/erp/read/customer-orders'), JSON.stringify(on.asks()));
    if (S.cx) {
      ok('…the same figures: "same" (no Amazon snapshot on the server: those are left out)', on.found().kind === 'same', JSON.stringify(on.found()));
      const amz = await page('server', { amazon: true }).open(); ok('…and with the snapshot, what Amazon holds too', amz.found().kind === 'same', JSON.stringify(amz.found()));
      const bad = await page('server', { srv: d => { d.pt_fgiLedger.l2.qty = 3; } }).open(); ok('another stock figure on the server is found', bad.found().kind === 'differs' && /india: page 5 \/ server 4/.test(bad.found().first.join(' ')) && bad.html() === none.html(), JSON.stringify(bad.found()));
    }
    on.run('renderCx()'); await wait(110); ok('drawn again with nothing new: not asked again', on.asks().length === 1);
    on.E.cxQ.value = 'nap'; on.run('renderCx()'); await wait(110); ok('a search asks again', on.asks().length === 2 && on.log[1].body.q === 'nap' && (!S.cx || on.found().kind === 'same'), JSON.stringify(on.found()));
    const blind = await page('server', { noStock: true }).open(); ok('the store\'s ledger could not be read: not asked', blind.asks().length === 0);
    const down = await page('down').open(); ok('no connection: the same screen', down.html() === none.html() && down.found().kind === 'none'); }

  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} part(s) of the server not checked` : ''}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
