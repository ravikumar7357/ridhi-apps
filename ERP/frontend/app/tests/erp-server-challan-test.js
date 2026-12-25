/* THE R-ONE SERVER BESIDE THE CHALLANS AND THE PPC PLAN (24 Dec): three saves (receive-challan, rfd-challan, ppc-plan). The page's flow files are
 * run whole, with the real src/app/core/erp-server.js and the window's own Save. What must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js, in the same order
 *   - check on: the page's writes, answer and lists are STILL the same, also when the server refuses, fails or never answers
 *   - the server is asked once, before the first write
 *   - what is sent passes the server action's own check, and the server's real action, run through the real dry-run.ts, writes the same
 *   - what changed while the server was asked, and a second press, save nothing wrong
 * The server's code (R-one/backend/src/erp, .ts) is run when this Node can read it; otherwise those checks are said to be left out.
 * Made-up SKUs and people only.
 *   node tests/erp-server-challan-test.js      (SRC=<folder> = a broken copy of src/app, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm'), { pathToFileURL } = require('url');
const SRC = process.env.SRC || path.join(__dirname, '..', 'src', 'app');
const SERVER = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0, left = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const leftOut = name => { left++; console.log('  NOT CHECKED ' + name); };
const file = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const obUC = s => String(s == null ? '' : s).trim().toUpperCase();

const NOW = Date.UTC(2026, 9, 13, 6, 0, 0), TODAY = '2026-10-13', WHO = 'Asha@Example.test';
class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const FixedMath = Object.create(Math, { random: { value: () => 0.123456789 } });
const RUNNING_AS = { server: 1, down: 1, silent: 1, refuses: 1, notdata: 1, vendor: 1, mistake: 1 };

const FLOW_FILES = ['flow-core.js', 'flow-ppc.js', 'flow-demand.js', 'flow-challan.js', 'flow-test-order.js', 'flow-receive.js', 'flow-printorder.js', 'flow-vendor.js', 'flow-edit.js', 'flow-back.js', 'flow-entries.js',
  'flow-qcfg.js', 'flow-emb.js', 'flow-view.js', 'flow-report.js'].map(f => 'flow/' + f).concat('production/reject-reason.js');
const FLOW_CODE = FLOW_FILES.map(file).join('\n');
/* 'receive-challan' joins SRV_SAVES with the server's own edit (door.ts); until it is there it is put in here, so the connection is tested */
let SERVER_JS = file('core/erp-server.js');
if (!/'receive-challan':/.test(SERVER_JS)) { SERVER_JS = SERVER_JS.replace("'rfd-challan': 'RFD challan',", "'rfd-challan': 'RFD challan', 'receive-challan': 'Receive a challan',"); console.log("(receive-challan is not in SRV_SAVES yet: put in for this test only)"); }

/** The page. o: lines, ppc, dem, res, ch, po, vo, mdb, fsCat, shelf, boxes ({ '[data-…]': element }), fp ([row, field, value, type]), clash. */
function world(o, mode, answer) {
  o = Object.assign({}, o, { mdb: copy(o.mdb) });   // the page fills blanks on the row it holds: every world has its own
  const log = [], store = { flowTests: '1', flowReal: '1', recvFree: '1' }, E = {}, box = Object.assign({}, o.boxes);
  const el = id => E[id] || (E[id] = { id, value: '', textContent: '', innerHTML: '', className: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {} });
  Object.entries(o.els || {}).forEach(([id, v]) => Object.assign(el(id), v));
  let vpo = 0, clash = o.clash || 0;
  const ctx = {
    console: { log() {}, info() {}, warn() {} }, Date: FixedDate, Math: FixedMath, AbortController, clearTimeout,
    setTimeout: (f, ms) => (ms > 0 && ms < 5000 ? 0 : setTimeout(f, mode === 'silent' && ms === 5000 ? 30 : ms || 0)),   // the screen's own later redraws are not what is tested
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    window: { __TEST_ERP: RUNNING_AS[mode] ? {} : undefined, open: () => null }, AUDIT: { on: true }, spIsVendor: () => mode === 'vendor', location: { hostname: 'erp.example.test' },
    auth: { currentUser: { getIdToken: async () => 'tok' } }, auditId: () => { if (mode === 'mistake') throw new Error('x'); return 'mj2k4x9a_q7w3zt'; },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); log.push({ ask: url, body });
      if (mode === 'down') throw new Error('Failed to fetch');
      if (mode === 'silent') return new Promise(() => {});
      if (mode === 'notdata') return { status: 502, json: async () => { throw new Error('not JSON'); } };
      const a = mode === 'refuses' ? { ok: false, code: 'refused', error: 'The server says no.' } : await answer(body, url);
      return { status: 200, json: async () => copy(a) };
    },
    $: el, document: { querySelector: q => box[q] || null, querySelectorAll: q => (/^\[data-fp\]/.test(q) && ctx.FP ? ctx.FP : []) },
    ME: Object.assign({ email: WHO, admin: true, tabs: [] }, o.me), obUC, esc: s => String(s == null ? '' : s), nf: v => String(v), confirm: () => true,
    lineHoldOn: () => false, ptClothOver: (m, need, sku) => (ctx.TOO_MUCH ? `${sku}: more cloth than it needs` : ''), wpRefuse: t => t, dToday: () => TODAY, ptIsoDate: v => String(v || '').slice(0, 10), ptNow: () => '2026-10-13T06:00:00Z',
    ordLines: () => o.lines || [], ordVendorOf: () => null, ordQcOf: () => null, ordFgAt: () => null, ordWaitingAt: () => '', ordIsMto: () => false, ordJourney() {},
    accBalances: () => o.shelf || [], accCode: obUC, cutSkuOf: s => (o.mdb || {})[s] || null, mdbOf: s => (o.mdb || {})[s] || null,
    ptConsPlan: m => (m && m.cons ? { metres: m.cons, fabric: m.fab } : { why: 'no cloth per piece' }), recipeValue: () => undefined, ptPrintNeeded: () => true, ptPrintIssueAs: () => '',
    bdMaterialsFor: (sku, pcs) => { const m = (o.mdb || {})[sku]; return m && m.chainLength ? [{ kind: 'zip', what: m.chainLength + '" zip', qty: pcs, unit: 'pcs' }] : []; },
    ptGet: async () => null, ptPatch: async up => { log.push({ patch: copy(up) }); },
    ptCas: async (p, was, v) => { if (clash && /pt_flowChallans/.test(p)) { clash--; return 'changed'; } log.push({ cas: p, v: copy(v) }); return ''; },
    PTD: null, ptOpenDialog: c => { ctx.DLG = ctx.PTD = c; }, ptDlgClose: () => { ctx.PTD = null; }, ptFillSelect() {}, ptImgOf: () => '', ptImgSrc: u => u, showTab() {}, ptLoadGates: async () => {}, ptLoadEmp: async () => {}, ptEmpTypes: () => [], ptEmpsOfType: () => [],
    ptStampDate: d => String(d || ''), qcParts: () => ({}), QC: { checks: [] }, voDayOf: d => String(d || ''), voDayKey: d => String(d || ''), FGI: { rows: [] }, PT: { base: [] }, ORD_IX: {}, palKey: (b, c) => b + '|' + c, palInfoOf: () => ({}),
    VO: { rows: copy(o.vo || []) }, voLines: x => (Array.isArray(x.lines) ? x.lines : Object.values(x.lines || {})), voNewOrderNo: () => 'VPO-261013-T' + (++vpo), voTodayDMY: () => '13/10/2026', PTG: { mdb: [] }, FAB: { rows: [] },
    voAllVendors: () => PRINTERS, GPO: { settings: {} }, ordPrintAsPcs: () => false, ptPrintFabric: () => '', ptPrintDir: () => '', ordFabSkuOf: () => '', ordFabHits: () => [], ordCutReq: () => true,
    voFabricCatalogue: () => new Map((o.fsCat || []).map(c => [c.sku, c])), ordColCodeOf: sku => (String(sku || '').match(/^[A-Z]+(\d{1,5})/) || ['', ''])[1], cutFabrics: () => ['Canvas', 'Cotton'],
    STORE: { rows: null }, fabKey: obUC, fabAll: () => [], ptList: x => x || [], fabAutoLoad: async () => {}, fabState: () => 'RFD', fabKnown: () => true, fabMove: () => 0, fabStockOf: () => 999,
  };
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(SERVER_JS, ctx);
  vm.runInContext(FLOW_CODE, ctx);
  const run = code => vm.runInContext(code, ctx);
  ctx.START = copy({ ppc: o.ppc || {}, dem: o.dem || {}, res: o.res || {}, ch: o.ch || {}, po: o.po || {} });
  run('Object.assign(FLOW, START, { at: Date.now() })');
  ctx.FP = null;
  return { ctx, log, store, E, box, run, asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {},
    fp: list => { ctx.FP = (list || []).map(([i, k, value, type]) => ({ addEventListener() {}, dataset: { fp: String(i), k }, type: type || 'select-one', value })); } };
}
const PRINTERS = [{ code: 'P1', desc: 'Block Company', category: 'Printer' }, { code: 'P2', desc: 'Second Prints', category: 'Printer' }];

/* ---- the server's own actions, tried by its own dry-run.ts on a made-up database ---- */
const S = {};
async function serverCode() {
  for (const [k, f] of Object.entries({ dry: 'dry-run.ts', recv: 'actions/receive-challan.ts', rfd: 'actions/rfd-challan.ts', ppc: 'actions/ppc-plan.ts' })) {
    const p = path.join(SERVER, f);
    if (!fs.existsSync(p)) { console.log(`  (${f} is not in this copy)`); continue; }
    try { S[k] = await import(pathToFileURL(p).href); } catch (e) { console.log(`  (this Node cannot read ${f}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
/** What the page read, as the server's database holds it. */
const dbOf = o => ({ pt_ppc: o.ppc || {}, pt_flowDemand: o.dem || {}, pt_accReserve: o.res || {}, pt_flowChallans: o.ch || {}, pt_flowPrintOrders: o.po || {},
  pt_vendorOrders: (o.vo || []).reduce((a, x) => { (a[x.vendorCode] = a[x.vendorCode] || {})[x.id] = x; return a; }, {}), pt_masterDB: Object.fromEntries(Object.values(o.mdb || {}).filter(m => m._key).map(m => [m._key, m])) });
function trial(action, db) {
  return async sent => {
    const input = Object.assign({}, sent); delete input.idToken;
    const get = (p, by, eq) => { const v = p.split('/').reduce((x, k) => (x == null ? undefined : x[k]), db); return copy(by && v ? Object.fromEntries(Object.entries(v).filter(([, r]) => r && r[by] === eq)) : v == null ? null : v); };
    const sql = { query: async (q, a) => {
      if (/rt_get/.test(q)) return [{ v: get(a[0], a[1], a[2] == null ? null : JSON.parse(a[2])) }];
      if (/next_no/.test(q)) return [{ n: 77 }];
      if (/set_config|pg_advisory_xact_lock/.test(q)) return [{}];
      throw new Error('a statement that saves reached the database: ' + q);
    } };
    const dry = new S.dry.DryRun(work => work(sql), () => NOW);
    try { await action(WHO, input, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, changes: dry.changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
}

/* ---- the made-up work ---- */
const L = x => Object.assign({ orderNo: 'AMZ-1', sku: 'S1', qty: 100, orderDate: '2026-10-12', src: 'AMZ', cutReq: true, cut: 0, issued: 0, received: 0, pressed: 0, printer: '', printed: 0, open: true, handedAt: '', shopDoneAt: '' }, x);
const plan = x => Object.assign({ orderNo: 'AMZ-1', sku: 'S1', qty: 100, route: 'inhouse', printer: { code: 'P1', name: 'Block Company', why: '' }, fabric: { name: 'Cotton', perPc: 0.5, metres: 50 }, acc: [], print: { need: true }, dates: { ready: '2026-10-23' }, at: '2026-10-12T05:00:00.000Z', by: 'ravi@example.test' }, x);
const P1 = { code: 'P1', name: 'Block Company' }, K = s => 'AMZ-1__' + s, CLOTH = { kind: 'fabric', code: 'FAB-1', label: 'Red · Cotton' };
const NO = 'RFD-202610-001';

/* receiving on one challan */
const recv = (typed, x) => () => { x = x || {};
  const ch = { [NO]: { no: NO, date: '2026-10-05', orderNo: 'AMZ-1', orders: ['AMZ-1'], vendor: P1, lines: [{ key: K('S1'), sku: 'S1', print: CLOTH, extras: [], pcs: 100, metres: 50 }, { key: K('S2'), sku: 'S2', print: { kind: 'sku' }, extras: [], pcs: 20, metres: 40 }],
    receipts: { r_old: { date: '2026-10-08', items: { [K('S1')]: 10 }, by: 'x', at: 'y' } } } };
  if (x.ch) x.ch(ch[NO]);
  return { o: { ch, lines: [L(), L({ sku: 'S2', qty: 20 })], ppc: { [K('S1')]: plan(), [K('S2')]: plan({ sku: 'S2', qty: 20 }) }, els: { flrDate: { value: x.day || TODAY }, flrNote: { value: ' lot 7 ' } }, boxes: Object.fromEntries(typed.map((v, i) => [`[data-flrm="${i}"]`, { value: String(v) }])) },
    open: w => { w.run(`flowReceiveOpen("${NO}")`); w.E.flrDate.value = x.day || TODAY; w.E.flrNote.value = ' lot 7 '; if (x.cross != null) w.run(`flowRecvCross(${x.cross})`); } }; };

/* an RFD challan, as the windows hand it to flowChallanWrite */
const line = (s, m, x) => Object.assign({ key: K(s), sku: s, item: 'Cushion · Red', print: CLOTH, extras: [], fabric: 'Cotton', pcs: 0, metres: m }, x);
const held = part => ({ lineId: 'ln_' + part, kind: 'running', sku: 'FAB-1', meters: 50, flowPart: part, awaitRfd: true, rfdGate: true });
const VPO = { id: 'vpo_1', orderNo: 'VPO-261012-T1', vendorCode: 'P1', status: 'Placed', orderType: 'running', lines: [held(K('S1') + '|body+' + K('S9') + '|body'), held(K('S8') + '|body'), held(K('S2') + '|ruffle')] };
const rfd = (lines, how, more, x) => () => {
  x = x || {};
  const o = { lines: [L(), L({ sku: 'S2' }), L({ sku: 'S8' })], ppc: { [K('S1')]: plan(), [K('S2')]: plan({ sku: 'S2', printer: null }), [K('S8')]: plan({ sku: 'S8' }) }, vo: [VPO], ch: x.ch, clash: x.clash };
  const ch = Object.assign({ no: '', date: TODAY, orderNo: 'AMZ-1', orders: ['AMZ-1'], vendor: P1, note: 'van 2', at: new Date(NOW).toISOString(), by: WHO, lines }, more);
  return { o, open: w => { w.ctx.CH = copy(ch); w.ctx.HOW = copy(how); if (x.open) x.open(w); } }; };
const RFD_CALL = 'flowChallanWrite(CH, { code: "P1" }, HOW)';

/* the PPC form */
const MDB = { 'RPC327-1818': { color: 'Light Steel Blue', fabric: 'Canvas', consumption: 0.53, cuttingRequired: true, subtype: 'Pillow Cover' },
  S1: { _key: 'm1', cons: 1, fab: 'Cotton', chainLength: '18', color: 'Red', size: '18', articleType: 'Cushion', subtype: 'Plain' }, S2: { fabric: 'Cotton', consumption: 1 } };
const FSCAT = [{ sku: 'RBP-CANVAS-327', fabric: 'Canvas', colour: 'Light Steel Blue', dir: 'Vertical', code: '327' }];
const TEST_LINE = L({ orderNo: 'TEST-1', sku: 'RPC327-1818', qty: 10, __t: {} }), TK = 'TEST-1__RPC327-1818';
const TPO = { 'TPRN-202610-004': { no: 'TPRN-202610-004', date: '2026-10-12', orderNo: 'TEST-1', printer: P1, test: true, at: 'x', by: 'y', items: { [TK]: { sku: 'RPC327-1818', unit: 'm', pcs: 10, metres: 4, print: CLOTH, extras: [] }, 'TEST-1__OTHER': { sku: 'OTHER', unit: 'm', pcs: 1, metres: 1 } } } };
const ppc = (order, sku, o, fp, x) => () => { x = x || {}; return { o: Object.assign({ mdb: MDB, fsCat: FSCAT, shelf: [{ code: '18', name: '18 inch zip', qty: 100 }] }, o), open: w => {
  w.run(`flowPpcOpen(${JSON.stringify(order)}, ${JSON.stringify(sku)})`); w.E.flpUndo = { checked: false }; w.fp(fp); if (x.open) x.open(w); } }; };
const SAVE = 'DLG.onSave()';
const STITCH = [[0, 'route', 'stitch'], [0, 'fabric.name', 'Cotton', 'text'], [0, 'fabric.perPc', '1', 'number']];

const receipts = u => Object.keys(u.patch).filter(p => /\/receipts\//.test(p));
const SAVES = [
  { name: 'receive-challan', what: 'part of it, one line crossed out', call: SAVE, act: ['recv', 'receiveOnChallan', 'checkReceiveInput'], make: recv([12.5, 0], { cross: 1 }), writes: 2, shape: b => b.no === NO && b.date === TODAY && b.note === 'lot 7' && b.items[K('S1')] === 12.5 && b.notCame.join() === K('S2') },
  { name: 'receive-challan', what: 'all of it: the challan closes', call: SAVE, act: ['recv', 'receiveOnChallan', 'checkReceiveInput'], make: recv([40, 20]), writes: 2, shape: b => b.items[K('S2')] === 20 && !('notCame' in b) },
  { name: 'receive-challan', what: 'an earlier day typed: it waits for accounts', call: SAVE, act: ['recv', 'receiveOnChallan', 'checkReceiveInput'], make: recv([5, 0], { day: '2026-10-11' }), writes: 2, shape: b => b.date === '2026-10-11' },
  { name: 'rfd-challan', what: 'two lines and a ruffle, one line had no printer, two holds lifted', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2,
    make: rfd([line('S1', 25.5), line('S2', 40, { print: { kind: 'sku' }, pcs: 20, extras: [{ code: 'LSB', metres: 4 }] }), line('S2', 6, { ruffleOnly: true, print: null, fabric: 'Voile' })], { unplanned: [K('S2')] }),
    shape: b => b.reservedNo === NO && b.setPrinter.join() === K('S2') && b.lines.length === 3 && b.test === false },
  { name: 'rfd-challan', what: 'a test order: no copy for the printer', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2, make: rfd([line('S1', 25, { key: 'TEST-1__S1' })], { isTest: true }, { orderNo: 'TEST-1', orders: ['TEST-1'] }), shape: b => b.test === true && /^TRFD-/.test(b.reservedNo) },
  { name: 'rfd-challan', what: 'fabric the printer already holds, under its reserved number', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2,
    make: rfd([line('S1', 25, { sizeKey: '18X18', orderNo: 'AMZ-1' })], { reservedNo: 'RFD-202610-030', fromPrinterStock: true, unplanned: [] }, { from: 'Greige Desk inventory' }), shape: b => b.reservedNo === 'RFD-202610-030' && b.fromPrinterStock === true && b.from === 'Greige Desk inventory' },
  { name: 'rfd-challan', what: 'cut pieces, with where they were cut', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2,
    make: rfd([line('S1', 25, { print: { kind: 'sku' }, pcs: 50, cutSize: '18x18' })], { fromCut: 'GC-7', fromCutNos: ['GC-7', 'GC-8'] }), shape: b => b.fromCut === 'GC-7' && b.fromCutNos.length === 2 },
  { name: 'rfd-challan', what: 'an order placed by hand on the vendor portal', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2,
    make: rfd([line('S1', 9, { key: 'vo|vpo_7|ln_1', vo: true, orderNo: 'VPO-7' })], { voOrders: true, unplanned: [] }, { orderNo: 'VPO-7', orders: ['VPO-7'] }), shape: b => b.lines[0].vo === true },
  { name: 'rfd-challan', what: 'the number was taken: the page goes on to the next one', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2, make: rfd([line('S1', 25)], {}, {}, { clash: 1 }), shape: b => b.reservedNo === NO },
  { name: 'rfd-challan', what: 'the page also lifts a hold left from an older challan (a known difference)', call: RFD_CALL, act: ['rfd', 'makeRfdChallan', 'checkInput'], writes: 2,
    make: rfd([line('S1', 25)], {}, {}, { ch: { 'RFD-202610-009': { no: 'RFD-202610-009', date: '2026-10-10', orderNo: 'AMZ-1', orders: ['AMZ-1'], vendor: P1, lines: [line('S8', 10)] } } }), shape: () => true, differs: /lines\/1\/awaitRfd: only the page removes it/ },
  { name: 'ppc-plan', what: 'a test order: the plan and a new test print order', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 2, make: ppc('TEST-1', '', { lines: [TEST_LINE] }, [[0, 'printer.code', 'P1']]),
    shape: b => b.test === true && b.lines.length === 1 && b.lines[0].expectAt === null && b.lines[0].prints.body === true && b.printNew.length === 1 && b.printNew[0].printer.code === 'P1' && !b.printEdit.length },
  { name: 'ppc-plan', what: 'a test plan changed: its test print order is changed', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 1,
    make: ppc('TEST-1', 'RPC327-1818', { lines: [TEST_LINE], po: TPO, ppc: { [TK]: plan({ orderNo: 'TEST-1', sku: 'RPC327-1818', qty: 10, fabric: { name: 'Canvas', perPc: 0.4, metres: 4, how: 'typed by PPC' } }) }, dem: { [TK]: { fabricReady: { at: 'x', metres: 4 } } } }, [[0, 'printer.code', 'P1'], [0, 'fabric.perPc', '0.6', 'number'], [0, 'dates.ready', '2026-10-25', 'date']]),
    shape: b => b.printEdit.length === 1 && b.printEdit[0].put[TK].metres === 6 && b.lines[0].expectAt === '2026-10-12T05:00:00.000Z' },
  { name: 'ppc-plan', what: 'a test plan moved to another printer: off one print order, on a new one', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 2,
    make: ppc('TEST-1', 'RPC327-1818', { lines: [TEST_LINE], po: { 'TPRN-202610-004': Object.assign({}, TPO['TPRN-202610-004'], { items: { [TK]: TPO['TPRN-202610-004'].items[TK] } }) }, ppc: { [TK]: plan({ orderNo: 'TEST-1', sku: 'RPC327-1818', qty: 10, fabric: { name: 'Canvas', perPc: 0.53, metres: 5.3 } }) } }, [[0, 'printer.code', 'P2']]),
    shape: b => b.printNew.length === 1 && b.printEdit[0].remove.join() === TK },
  { name: 'ppc-plan', what: 'a real line that is not printed: reserved by itself, blank master data filled', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 3, make: ppc('AMZ-1', '', { lines: [L({ qty: 40 })], boxes: { '[data-fpms="0"]': { checked: true } } }, STITCH),
    shape: b => b.test === false && b.lines[0].reserve['18'] === 40 && b.master.length === 1 && b.master[0].path === 'pt_masterDB/m1' && JSON.stringify(b.master[0].fields) === '{"fabric":"Cotton"}' && !b.printNew.length },
  { name: 'ppc-plan', what: 'accessories changed: the old reservation is replaced', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 2,
    make: ppc('AMZ-1', 'S1', { lines: [L({ qty: 40 })], ppc: { [K('S1')]: plan({ qty: 40, route: 'stitch', printer: null, print: { need: false }, fabric: { name: 'Cotton', perPc: 1, metres: 40 }, acc: [{ code: '18', what: 'zip', qty: 40 }] }) }, res: { [K('S1')]: { orderNo: 'AMZ-1', sku: 'S1', items: { 18: 40 }, at: 'x', by: 'y' } } }, STITCH.concat([[0, 'acc.0.qty', '38', 'number']])),
    shape: b => b.lines[0].reserve['18'] === 38 },
  { name: 'ppc-plan', what: 'the cloth is on a challan: fabric, route and printer stay', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 1,
    make: ppc('TEST-1', 'RPC327-1818', { lines: [TEST_LINE], ppc: { [TK]: plan({ orderNo: 'TEST-1', sku: 'RPC327-1818', qty: 10, fabric: { name: 'Canvas', perPc: 0.4, metres: 4 } }) }, po: TPO,
      ch: { 'TRFD-202610-001': { no: 'TRFD-202610-001', date: '2026-10-12', orderNo: 'TEST-1', orders: ['TEST-1'], vendor: P1, lines: [{ key: TK, sku: 'RPC327-1818', print: CLOTH, extras: [], fabric: 'Canvas', pcs: 10, metres: 4 }] } } }, [[0, 'printer.code', 'P1'], [0, 'note', 'soon', 'text']]), shape: b => b.lines[0].locked === true },
  { name: 'ppc-plan', what: 'a real printed line: a Vendor Order is placed with it (more of these in erp-server-plan-2-test.js)', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 2, make: ppc('AMZ-1', '', { lines: [L({ sku: 'RPC327-1818', qty: 10 })] }, [[0, 'printer.code', 'P1']]),
    shape: b => b.test === false && b.printNew.length === 1 && b.printNew[0].vo.running.length === 1 && !b.printNew[0].vo.cut.length },
  { name: 'ppc-plan', what: 'the plan was saved by somebody else since (a known difference: the page writes over it)', call: SAVE, act: ['ppc', 'savePpcPlan', 'checkPpcInput'], writes: 1,
    make: () => { const m = ppc('AMZ-1', 'S2', { lines: [L({ sku: 'S2' })], ppc: { [K('S2')]: plan({ sku: 'S2', route: 'stitch', printer: null, print: { need: false } }) } }, [[0, 'route', 'stitch']])(); m.db = db => { db.pt_ppc[K('S2')].at = '2026-10-13T05:59:00.000Z'; }; return m; }, shape: () => true, differs: /changed by someone else/ },
];

async function go(c, mode, act, during) {
  const m = c.make(), db = copy(dbOf(m.o)); if (m.db) m.db(db);
  let w = null; const answer = act && S.dry ? trial(act, db) : async () => ({ ok: true, dryRun: true, changes: [] });
  w = world(m.o, mode, async (b, u) => { if (during) during(w); return answer(b, u); });
  m.open(w); w.log.length = 0;
  w.press = async () => { try { return await w.run(c.call); } catch (e) { return 'THREW ' + (e.stack || e); } };
  if (c.twice) return w;
  const ret = await w.press();
  return Object.assign(w, { ret, left: JSON.stringify([ret, w.writes(), JSON.parse(w.run('JSON.stringify([FLOW.ch, FLOW.ppc, FLOW.dem, FLOW.res, FLOW.po, FLOW.cloth || null, VO.rows])'))]) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();
  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const mod = S[c.act[0]], act = mod && mod[c.act[1]], check = mod && mod[c.act[2]];
    const plain = await go(c, 'none'), off = await go(c, 'off');
    ok('the page saves it', plain.ret === '' && plain.writes().length === c.writes, JSON.stringify(plain.ret) + ' ' + JSON.stringify(plain.writes()).slice(0, 900));
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, say] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, act);
      if (c.notAsked) { ok(`check on, ${say}: the same save, not asked, and that is noted`, w.left === plain.left && !w.asks().length && w.found().kind === 'none' && c.notAsked.test(w.found().text), firstDiff(plain.left, w.left) || JSON.stringify(w.found())); continue; }
      ok(`check on, ${say}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify([w.log.map(x => x.ask || 'write'), w.found()]));
      if (mode !== 'server') { ok('…and what happened is noted', w.found().kind === (mode === 'refuses' ? 'differs' : 'none'), JSON.stringify(w.found())); continue; }
      if (!w.asks().length) continue;
      const body = copy(w.log[0].body), said = w.found(); delete body.idToken;
      ok('…the question holds what the person gave', c.shape(body), JSON.stringify(body));
      if (!act || !check || !S.dry) { leftOut('the server action\'s own check, and its writes beside the page\'s'); continue; }
      ok('…the server\'s own check takes it', check(body) === '', check(body));
      if (c.differs) ok('…and that is noted as a difference', said.kind === 'differs' && c.differs.test([said.text].concat(said.first).join(' ')), JSON.stringify(said));
      else ok('…both sides write the same', said.kind === 'same' && !/not judged/.test(said.text), JSON.stringify(said));
    }
    for (const [mode, say] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) { const w = await go(c, mode, act); ok(`${say}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left)); }
  }

  const of = (name, n) => SAVES.filter(c => c.name === name)[n || 0];
  if (S.dry && S.recv && S.rfd && S.ppc) {
    console.log('== another figure on the server is found ==');
    for (const [c, act, spoil, re] of [
      [of('receive-challan'), S.recv.receiveOnChallan, b => { b.items[K('S1')] = 11; }, /page 12\.5 \/ server 11/],
      [of('rfd-challan'), S.rfd.makeRfdChallan, b => { b.lines[0].metres = 24; }, /25\.5.*24/],
      [of('ppc-plan'), S.ppc.savePpcPlan, b => { b.lines[0].plan.fabric.perPc = 0.9; }, /page 0\.53 \/ server 0\.9/]]) {
      const w = await go(c, 'server', (who, b, d) => { spoil(b); return act(who, b, d); });
      ok(c.name, w.ret === '' && w.found().kind === 'differs' && re.test(w.found().first.join(' ')), JSON.stringify(w.found())); }
  } else leftOut('another figure on the server is found');

  console.log('== a save the page itself stops is never asked about ==');
  for (const [say, c, re] of [
    ['receive-challan, more than was given', { call: SAVE, make: recv([90, 0]) }, /More came back than was given/],
    ['receive-challan, nothing typed', { call: SAVE, make: recv([0, 0]) }, /at least one line/],
    ['rfd-challan, too much cloth', { call: RFD_CALL, make: rfd([line('S1', 25)], {}, {}, { open: w => { w.ctx.TOO_MUCH = true; } }) }, /more cloth/],
    ['ppc-plan, no printer picked', { call: SAVE, make: ppc('TEST-1', '', { lines: [TEST_LINE] }, [[0, 'printer.code', '']]) }, /Which printer/]]) {
    const w = await go(c, 'server'); ok(say, re.test(String(w.ret)) && !w.writes().length && !w.asks().length, JSON.stringify([w.ret, w.log.length])); }

  console.log('== what changed while the server was asked ==');
  const during = async (c, js) => go(c, 'server', null, w => w.run(js));
  for (const [say, c, js, re] of [
    ['receive-challan: somebody else received on it', of('receive-challan'), `FLOW.ch = JSON.parse(JSON.stringify(FLOW.ch)); FLOW.ch["${NO}"].receipts.r_them = { items: {} }`, /changed while this was being saved/],
    ['rfd-challan: the line went on another challan', of('rfd-challan'), `FLOW.ch = Object.assign({}, FLOW.ch, { "RFD-202610-050": { no: "RFD-202610-050", lines: [{ key: "${K('S1')}", metres: 1 }] } })`, /lines changed while/],
    ['rfd-challan: it is now over the cloth limit', of('rfd-challan'), 'TOO_MUCH = true', /more cloth/],
    ['ppc-plan: somebody else planned the line', of('ppc-plan'), `FLOW.ppc = Object.assign({}, FLOW.ppc, { "${TK}": { at: "x" } })`, /changed while the plan was being saved/],
    ['ppc-plan: the shelf was reserved from', of('ppc-plan', 3), 'FLOW.res = Object.assign({}, FLOW.res, { "AMZ-9__S1": { items: { 18: 90 } } })', /changed while the plan was being saved/]]) {
    const w = await during(c, js); ok(`${say}: nothing is written, and it says so`, re.test(String(w.ret)) && w.writes().length === 0, JSON.stringify([w.ret, w.writes()])); }
  for (const c of [of('receive-challan'), of('rfd-challan'), of('ppc-plan')]) {
    const w = await during(c, c.name === 'rfd-challan' ? 'PTD = { title: "another window" }' : 'ptDlgClose()');
    ok(`${c.name}: the window was closed or changed: nothing is written, and it says so`, /window was closed/.test(String(w.ret)) && w.writes().length === 0 && /window was closed/.test(w.E.flMsg.textContent), JSON.stringify([w.ret, w.writes()])); }
  for (const [say, c, js] of [
    ['receive-challan', of('receive-challan'), 'FLOW.ch = Object.assign(JSON.parse(JSON.stringify(FLOW.ch)), { "RFD-202610-099": { no: "RFD-202610-099", lines: [] } })'],
    ['rfd-challan', of('rfd-challan'), 'FLOW.ch = Object.assign(JSON.parse(JSON.stringify(FLOW.ch)), { "RFD-202610-099": { no: "RFD-202610-099", lines: [] } })'],
    ['ppc-plan', of('ppc-plan'), 'FLOW.ppc = Object.assign(JSON.parse(JSON.stringify(FLOW.ppc)), { "AMZ-9__S9": { at: "x" } })']]) {
    const w = await during(c, js); ok(`${say}: only something else is new: it is saved`, w.ret === '' && w.writes().length === c.writes, JSON.stringify(w.ret)); }

  console.log('== pressed twice ==');
  for (const c of [of('receive-challan'), of('rfd-challan'), of('ppc-plan')]) {
    const w = await go(Object.assign({}, c, { twice: true }), 'server'), two = await Promise.all([w.press(), w.press()]);
    ok(`${c.name}: saved once, the second is told to wait`, two[0] === '' && /still being saved/.test(two[1]) && w.writes().length === c.writes && w.asks().length === 1, JSON.stringify([two, w.log.length]));
    const s = await go(Object.assign({}, c, { twice: true }), 'server', null, x => x.run(c.name === 'receive-challan' ? 'FLOW.ch = {}' : c.name === 'rfd-challan' ? 'TOO_MUCH = true' : 'FLOW.res = { x: 1 }'));
    const one = await s.press(); s.run('TOO_MUCH = false'); const next = s.run('JSON.stringify(FLOW_SRV_BUSY)');
    ok('…a save that was stopped does not block the next one', !!one && next === '{}', JSON.stringify([one, next]));
  }
  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} not checked (this Node cannot read the server's .ts files)` : ''}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
