/* THE R-ONE SERVER BESIDE THE REST OF THE PRODUCTION FLOW (25 Dec): six saves — fabric ready by hand, accessories reserved / released, back to
 * the sales team, Cut done, Finished Goods accept / reject / clear, and the office's rejects of printed goods. The page's own files are run
 * whole, with the real src/app/core/erp-server.js. What must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js, in the same order
 *   - check on: the page's writes, answer and lists are STILL the same, also when the server refuses, fails or never answers
 *   - the server is asked once, before the first write (the "somebody saved" counter included), and never under a vendor's sign-in
 *   - the server's real action, run through the real dry-run.ts, takes what is sent and writes the same; another figure is found
 *   - a second press, a window closed or a line that moved while the server was asked: nothing is saved twice, nothing wrong is saved
 * The server's code (R-one/backend/src/erp, .ts) is run when this Node can read it; otherwise those checks are said to be left out.
 * Made-up SKUs and people only.
 *   node tests/erp-server-flowrest-2-test.js */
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
/* new ids differ on every call, as in life; they are written as one sign when two runs are laid side by side */
let RND = 0;
const FixedMath = Object.create(Math, { random: { value: () => (0.123456789 + 0.0137 * (++RND % 50)) } });
const noIds = t => t.replace(/\b(fgs|qc|rj)_[a-z0-9]{8,}/g, '$1_#').replace(/RCP-[A-Z0-9-]+/g, 'RCP-#');
const RUNNING_AS = { server: 1, down: 1, silent: 1, refuses: 1, notdata: 1, vendor: 1, mistake: 1 };

const piece = (src, head, end) => { const i = src.indexOf(head); if (i < 0) throw new Error(head + ' not found'); const j = src.indexOf(end, i); return src.slice(i, j + end.length) + '\n'; };
const VPJ = file('vendors/portal/vendor-portal.js'), VOJ = file('vendors/orders/vendor-orders.js');
const FLOW_CODE = ['flow-core.js', 'flow-ppc.js', 'flow-demand.js', 'flow-cutpiece.js', 'flow-challan.js', 'flow-test-order.js', 'flow-receive.js', 'flow-printorder.js', 'flow-vendor.js', 'flow-edit.js', 'flow-back.js', 'flow-entries.js',
  'flow-qcfg.js', 'flow-emb.js', 'flow-view.js', 'flow-report.js'].map(f => 'flow/' + f).concat('production/reject-reason.js').map(file).join('\n')
  + '\n' + piece(VOJ, 'const voParts =', ';\n') + piece(VPJ, 'const vpVsKey =', ';\n') + piece(VPJ, 'const vpVsAll =', ';\n') + piece(VPJ, 'function vpVsOf(', '\n}\n') + piece(VPJ, 'const VP_RECV_CNT =', '\n') + piece(VPJ, 'const vpRecvKey =', '\n') + piece(VPJ, 'function vpRecvCnt(', '\n}\n') + piece(VPJ, 'const vpVsRound =', '\n/** Only the printer').replace(/\n\/\*\* Only the printer$/, '')
  + '\n' + file('vendors/portal/printer-receive.js');
/* the names join SRV_SAVES with the server's own edit (door.ts); until they are there they are put in here, so the connections are tested */
const NAMES = { 'flow-fabric-ready': 'Fabric ready', 'flow-acc-reserve': 'Accessories reserved', 'flow-send-back': 'Back to sales', 'flow-cut-done': 'Cut to size: cut done', 'flow-fg': 'Finished goods from QC', 'printer-reject': 'Printed goods rejected' };
let SERVER_JS = file('core/erp-server.js');
const MISSING = Object.keys(NAMES).filter(n => !SERVER_JS.includes(`'${n}':`));
if (MISSING.length) { SERVER_JS = SERVER_JS.replace("'rfd-challan': 'RFD challan',", "'rfd-challan': 'RFD challan', " + MISSING.map(n => `'${n}': '${NAMES[n]}',`).join(' ')); console.log(`(${MISSING.join(', ')}: not in SRV_SAVES yet, put in for this test only)`); }

const PRINTERS = [{ code: 'P1', desc: 'Block Company', category: 'Printer' }];
const MASTER = { articleType: 'Cushion', subtype: 'Plain', color: 'Red', size: '18', brand: 'CPC' };
const qcSum = (o, no, sku, f) => (o.qc || []).filter(c => obUC(c.orderNo) === obUC(no) && obUC(c.sku) === obUC(sku)).reduce((a, c) => a + (+c[f] || 0), 0);

/** The page. o: lines, ppc, dem, res, ch, fg, ob, qc, fgi, acc (movements), vo (printer orders), over. */
function world(o, mode, answer) {
  o = copy(o);
  const log = [], store = { flowTests: '1', flowReal: '1' }, E = {};
  const el = id => E[id] || (E[id] = { id, value: '', textContent: '', innerHTML: '', className: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {} });
  let seq = 0;
  const ctx = {
    console: { log() {}, info() {}, warn() {} }, Date: FixedDate, Math: FixedMath, AbortController, clearTimeout,
    setTimeout: (f, ms) => (ms > 0 && ms < 5000 ? 0 : setTimeout(f, mode === 'silent' && ms === 5000 ? 30 : ms || 0)),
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
    $: el, document: { querySelector: () => null, querySelectorAll: () => [] },
    ME: Object.assign({ email: WHO, admin: true, tabs: [] }, o.me), obUC, esc: s => String(s == null ? '' : s), nf: v => String(v), confirm: () => true,
    lineHoldOn: () => false, ptClothOver: () => '', wpRefuse: t => t, dToday: () => TODAY, ptIsoDate: v => String(v || '').slice(0, 10), ptNow: () => '13/10/2026, 11:30',
    ordLines: () => o.lines || [], ordVendorOf: () => null, ordQcOf: (no, sku) => ({ ok: qcSum(o, no, sku, 'ok') }), ordFgAt: (no, sku) => ({ in: ctx.FGI.rows.filter(r => obUC(r.orderNo) === obUC(no) && obUC(r.sku) === obUC(sku)).reduce((a, r) => a + r.qty, 0) }), ordWaitingAt: () => '', ordIsMto: () => false, ordJourney() {},
    accBalances: () => { const m = {}; (o.acc || []).forEach(r => { const c = obUC(r.itemCode); m[c] = m[c] || { code: c, name: c, qty: 0 }; m[c].qty += r.txnType === 'OUT' ? -r.qty : r.qty; }); return Object.values(m); }, accCode: obUC, cutSkuOf: () => MASTER, mdbOf: () => null,
    ptConsPlan: () => ({ why: 'no cloth per piece' }), recipeValue: () => undefined, ptPrintNeeded: () => true, ptPrintIssueAs: () => '', bdMaterialsFor: () => [],
    ptGet: async () => null, ptPatch: async up => { log.push({ patch: copy(up) }); }, ptCas: async (p, was, v) => { log.push({ cas: p, v: copy(v) }); return ''; },
    ptGetFresh: async p => { const [, key, f] = p.split('/'); return copy((vm.runInContext('FLOW.dem', ctx)[key] || {})[f]) || null; }, ptSame: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    PTD: null, ptOpenDialog: c => { ctx.DLG = ctx.PTD = c; }, ptDlgClose: () => { ctx.PTD = null; }, ptFillSelect() {}, ptImgOf: () => '', ptImgSrc: u => u, showTab() {}, ptLoadGates: async () => {}, ptLoadEmp: async () => {}, ptEmpTypes: () => [], ptEmpsOfType: () => [], ptEmpty() {}, ptList: x => x || [],
    ptStampDate: d => String(d || ''), qcParts: () => ({ at: 'Cushion', sub: 'Plain', col: 'Red', size: '18', brand: 'CPC' }), QC: { checks: o.qc || [] }, voDayOf: d => String(d || ''), voDayKey: d => String(d || ''), FGI: { rows: o.fgi || [] }, PT: { base: [] }, ORD_IX: {}, palKey: (b, c) => b + '|' + c, palInfoOf: () => ({}),
    fgiNewId: p => p + '-MJ2K4X9A-' + (seq++) + 'ABC', fgiRecvOrderCheck: v => overCheck(o, v), renderFgi() {}, renderVp() {},
    VO: { rows: o.vo || [] }, voLines: x => (Array.isArray(x.lines) ? x.lines : Object.values(x.lines || {})), voNewOrderNo: () => 'VPO-261013-T1', voTodayDMY: () => '13/10/2026', PTG: { mdb: [], ob: o.ob || [] }, FAB: { rows: [] },
    voAllVendors: () => PRINTERS, GPO: { settings: {} }, ordPrintAsPcs: () => false, ptPrintFabric: () => '', ptPrintDir: () => '', ordFabSkuOf: () => '', ordFabHits: () => [], ordCutReq: () => true,
    voFabricCatalogue: () => new Map(), ordColCodeOf: () => '', cutFabrics: () => ['Cotton'], STORE: { rows: null }, fabKey: obUC, fabAll: () => [], fabAutoLoad: async () => {}, fabState: () => 'RFD', fabKnown: () => true, fabMove: () => 0, fabStockOf: () => 999,
    VP: { code: 'P1', name: 'Block Company', viewAs: true, rows: o.vo || [] }, vpRecvOf: () => ({ qty: 0 }),
  };
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(SERVER_JS, ctx);
  vm.runInContext(FLOW_CODE, ctx);
  const run = code => vm.runInContext(code, ctx);
  ctx.START = copy({ ppc: o.ppc || {}, dem: o.dem || {}, res: o.res || {}, ch: o.ch || {}, po: {}, fg: o.fg || {} });
  run('Object.assign(FLOW, START, { at: Date.now() })');
  return { ctx, log, store, E, run, asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {} };
}
const overCheck = (o, v) => (o.over ? { needOver: true, err: 'over', overQty: 2, overOrdered: 100 } : {});

/* ---- the server's own actions, tried by its own dry-run.ts on a made-up database ---- */
const S = {}, ACTS = { 'flow-fabric-ready': 'markFabricReady', 'flow-acc-reserve': 'reserveAccessories', 'flow-send-back': 'sendBack', 'flow-cut-done': 'cutPieceDone', 'flow-fg': 'flowFinishedGoods', 'printer-reject': 'printerReject' };
async function serverCode() {
  for (const [k, f] of [['dry', 'dry-run.ts']].concat(Object.keys(ACTS).map(n => [n, `actions/${n}.ts`]))) {
    const p = path.join(SERVER, f);
    if (!fs.existsSync(p)) { console.log(`  (${f} is not in this copy)`); continue; }
    try { S[k] = await import(pathToFileURL(p).href); } catch (e) { console.log(`  (this Node cannot read ${f}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
const byId = (list, id) => Object.fromEntries((list || []).map((r, i) => [r[id] || 'x' + i, r]));
/** What the page read, as the server's database holds it. */
const dbOf = o => ({ pt_ppc: o.ppc || {}, pt_flowDemand: o.dem || {}, pt_accReserve: o.res || {}, pt_flowChallans: o.ch || {}, pt_flowFgSend: o.fg || {}, pt_orderBook: byId(o.ob, 'id'), pt_qcChecks: byId(o.qc, 'id'), pt_fgiLedger: byId(o.fgi, '_id'),
  pt_accLedger: byId(o.acc, 'id'), pt_vendorOrders: { P1: byId(o.vo, 'id') }, pt_recvRejects: o.rej || {} });
function trial(name, o, db, spoil) {
  return async sent => {
    const input = Object.assign({}, sent); delete input.idToken; if (spoil) spoil(input, db);
    const get = (p, by, eq) => { const v = p.split('/').reduce((x, k) => (x == null ? undefined : x[k]), db); return copy(by && v ? Object.fromEntries(Object.entries(v).filter(([, r]) => r && r[by] === eq)) : v == null ? null : v); };
    const sql = { query: async (q, a) => {
      if (/rt_get/.test(q)) return [{ v: get(a[0], a[1], a[2] == null ? null : JSON.parse(a[2])) }];
      if (/set_config|pg_advisory_xact_lock/.test(q)) return [{}];
      throw new Error('a statement that saves reached the database: ' + q);
    } };
    const dry = new S.dry.DryRun(work => work(sql), () => NOW);
    const deps = { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW, lineOf: async (no, sku) => (o.lines || []).find(l => obUC(l.orderNo) === obUC(no) && obUC(l.sku) === obUC(sku)) || null, recvOrderCheck: async (rows, v) => overCheck(o, v), skuOf: async () => MASTER };
    try { await S[name][ACTS[name]](WHO, input, deps); return { ok: true, dryRun: true, changes: dry.changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
}

/* ---- the made-up work ---- */
const L = x => Object.assign({ orderNo: 'AMZ-1', sku: 'S1', qty: 100, orderDate: '2026-10-12', src: 'AMZ', cutReq: true, cut: 0, issued: 0, received: 0, pressed: 0, printer: '', printed: 0, open: true, handedAt: '', shopDoneAt: '' }, x);
const K = s => 'AMZ-1__' + s;
const plan = x => Object.assign({ orderNo: 'AMZ-1', sku: 'S1', qty: 100, route: 'stitch', printer: null, fabric: { name: 'Cotton', perPc: 0.5, metres: 50 }, acc: [], print: { need: false }, dates: { ready: '2026-10-23' }, at: '2026-10-12T05:00:00.000Z', by: 'ravi@example.test' }, x);
const say = (w, v) => Object.entries(v).forEach(([id, x]) => { w.E[id] = Object.assign(w.ctx.$(id), typeof x === 'object' ? x : { value: x }); });
const row = s => `flowRows().find(y => y.s.key === ${JSON.stringify(K(s))})`;
const SAVE = 'DLG.onSave()';

const FAB = { lines: [L()], ppc: { [K('S1')]: plan() } }, MARK = { at: '2026-10-12T08:00:00.000Z', by: 'ravi@example.test', what: 'Cotton', metres: 50, note: '' };
const fab = (v, dem) => ({ o: Object.assign({}, FAB, dem ? { dem: { [K('S1')]: { fabricReady: dem } } } : {}), open: w => { w.run(`{ const x = ${row('S1')}; flowFabricOpen(x.r, x.s); }`); say(w, Object.assign({ flfUndo: { checked: false } }, v)); } });
const ACC = { lines: [L(), L({ sku: 'S2', qty: 10, issued: 5 })], ppc: { [K('S1')]: plan({ acc: [{ code: 'zip18', qty: 90 }, { code: 'ZIP18', qty: 5 }] }), [K('S2')]: plan({ sku: 'S2', qty: 10 }) }, res: { [K('S2')]: { orderNo: 'AMZ-1', sku: 'S2', items: { ZIP18: 10 }, at: 'T2', by: 'y' } },
  acc: [{ id: 'a1', itemCode: 'ZIP18', txnType: 'OPENING', qty: 120 }, { id: 'a2', itemCode: 'zip18', txnType: 'OUT', qty: 20 }] };
const BOOK = { lines: [L(), L({ sku: 'S2' })], ob: [{ id: 'ob1', orderNo: 'AMZ-1', sku: 'S1', qty: 60, addedBy: 'asha@example.test' }, { id: 'ob2', orderNo: 'AMZ-1', sku: 's1', qty: 40 }, { id: 'ob3', orderNo: 'AMZ-1', sku: 'S2', qty: 100 }] };
const BACK = { at: '2026-10-12T08:00:00.000Z', by: 'ravi@example.test', why: 'cancelled', note: 'dup', log: [{ act: 'back', why: 'cancelled', note: 'dup', at: '2026-10-12T08:00:00.000Z', by: 'ravi@example.test' }] };
const back = b => { const o = copy(BOOK); o.ob[0].ppcBack = copy(b); o.lines[0].ppcBack = copy(b); return o; };
const FG = x => Object.assign({ lines: [L({ received: 60 })], ppc: { [K('S1')]: plan() }, dem: { [K('S1')]: { fabricReady: MARK } }, qc: [{ id: 'q1', orderNo: 'AMZ-1', sku: 'S1', checked: 25, ok: 25, baseId: 'b1', addedAt: '2026-10-10' }, { id: 'q2', orderNo: 'AMZ-1', sku: 'S1', checked: 20, ok: 20, baseId: 'b2', addedAt: '2026-10-11' }],
  fgi: [{ _id: 'f1', txnType: 'RECEIVE', orderNo: 'AMZ-1', sku: 'S1', qty: 8 }], fg: { s1: { orderNo: 'AMZ-1', sku: 'S1', pcs: 2, status: 'cleared' } } }, x);   // 45 passed − 8 in the store − 2 cleared = 35 wait
const VO = { id: 'vo1', orderNo: 'VPO-1', orderType: 'cut', lines: [{ lineId: 'ln0', sku: 'C9' }, { lineId: 'ln1', sku: 'S1', articleType: 'Cushion', flowPart: K('S1') + '|body' }], vSent: { a: { lineId: 'ln1', sku: 'S1', qty: 6, at: 't' } } };
const CH = { no: 'RFD-1', orderNo: 'AMZ-1', date: TODAY, vendor: { code: 'P1', name: 'Block Company' }, closed: { at: 'x', by: 'y' }, lines: [{ key: K('S1'), sku: 'S1', pcs: 5, metres: 0, fabric: 'Cotton', item: 'Cushion · Red', print: { kind: 'sku' } }], receipts: { r1: { date: TODAY, at: 'z', by: 'y', items: { [K('S1')]: 5 } } } };
const REJ = { lines: [L()], ppc: { [K('S1')]: plan() }, vo: [VO], ch: { 'RFD-1': CH } };

const BOTH = p => Object.keys(p).length;
const SAVES = [
  { name: 'flow-fabric-ready', what: 'the store marks it ready', call: SAVE, make: () => fab({ flfWhat: ' Cotton ', flfM: '50', flfNote: ' in store ' }), writes: 1, shape: b => b.key === K('S1') && b.what === 'Cotton' && b.metres === 50 && b.expectAt === null, spoil: b => { b.metres = 60; }, re: /page 50 \/ server 60/,
    move: w => { w.run(`FLOW.dem = { ${JSON.stringify(K('S1'))}: { fabricReady: { at: 'n' } } }`); }, window: true },
  { name: 'flow-fabric-ready', what: 'taken back', call: SAVE, make: () => fab({ flfUndo: { checked: true }, flfM: '50' }, MARK), writes: 1, shape: b => b.undo === true && b.expectAt === MARK.at },
  { name: 'flow-acc-reserve', what: 'all of the plan\'s zips, the last ones free', call: `(async () => { const x = ${row('S1')}; return flowReserve(x.r, x.s); })()`, make: () => ({ o: ACC }), writes: 2, shape: b => b.op === 'reserve' && b.expectAt === null,
    spoil: (b, db) => { db.pt_ppc[K('S1')].acc[0].qty = 80; }, re: /page 95 \/ server 85/, move: w => { w.run(`FLOW.res = Object.assign({}, FLOW.res, { [${JSON.stringify(K('S1'))}]: { items: { ZIP18: 1 }, at: 'n' } })`); } },
  { name: 'flow-acc-reserve', what: 'let go', call: `(async () => flowUnreserve(${row('S2')}.s))()`, make: () => ({ o: ACC }), writes: 2, shape: b => b.op === 'release' && b.expectAt === 'T2' && b.sku === 'S2' },
  { name: 'flow-send-back', what: 'one line of two order-book rows goes back', call: SAVE, make: () => ({ o: BOOK, open: w => { w.run(`flowBackOpen([${JSON.stringify(K('S1'))}])`); say(w, { flbkWhy: 'qty', flbkNote: ' ten, not hundred ' }); } }), writes: 1,
    shape: b => b.op === 'back' && b.rows.map(r => r.row).join() === 'ob1,ob2' && b.why === 'qty' && b.note === 'ten, not hundred', spoil: b => { b.note = 'other'; }, re: /ten, not hundred.*other/, move: w => { w.ctx.PTG.ob = w.ctx.PTG.ob.map(r => Object.assign({}, r, { ppcBack: { at: 'n' } })); }, window: true },
  { name: 'flow-send-back', what: 'the order is cancelled', call: SAVE, make: () => ({ o: BOOK, open: w => { w.run(`flowCancelOpen('AMZ-1', [${JSON.stringify(K('S1'))}, ${JSON.stringify(K('S2'))}])`); say(w, { flcxNote: 'customer cancelled' }); } }), writes: 1, shape: b => b.op === 'cancel' && b.rows.length === 3 },
  { name: 'flow-send-back', what: 'sent to PPC again', call: SAVE, make: () => ({ o: back(BACK), open: w => { w.run('flowAgainOpen([{ orderNo: "AMZ-1", sku: "S1" }])'); say(w, { flagNote: 'put right' }); } }), writes: 1, shape: b => b.op === 'again' && b.rows[0].seen === BACK.at + '||' },
  { name: 'flow-send-back', what: 'the maker has seen it', call: 'flowCancelSeen([{ orderNo: "AMZ-1", sku: "S1" }])', make: () => { const o = back(BACK); o.ob[1].ppcBack = copy(BACK); return { o }; }, writes: 1, shape: b => b.op === 'seen' && b.rows.length === 2 },   // the second row has no addedBy
  { name: 'flow-cut-done', what: 'a waiting piece is cut', call: `flowCpCutDone(${JSON.stringify(K('S1'))})`, make: () => ({ o: Object.assign({}, FAB, { dem: { [K('S1')]: { cutPc: { no: 'GC-7', status: 'wait', orderNo: 'AMZ-1', sku: 'S1', pcs: 20, size: '18x18', fabric: 'Cotton' } } } }) }), writes: 1,
    shape: b => b.key === K('S1') && b.no === 'GC-7', spoil: (b, db) => { db.pt_flowDemand[K('S1')].cutPc.pcs = 19; }, re: /page 20 \/ server 19/, move: w => { w.run(`FLOW.dem = { ${JSON.stringify(K('S1'))}: { cutPc: null } }`); } },
  { name: 'flow-fg', what: 'accepted from QC', call: SAVE, make: () => ({ o: FG(), open: w => { w.run(`flowFgAcceptOpen(${JSON.stringify(K('S1'))})`); say(w, { flfP: '30', flfN: 'box 4' }); } }), writes: 2, shape: b => b.op === 'accept' && b.lines[0].pcs === 30 && b.note === 'box 4',
    spoil: b => { b.lines[0].pcs = 29; }, re: /30.*29/, move: w => { w.ctx.FGI.rows = w.ctx.FGI.rows.concat([{ _id: 'n', txnType: 'RECEIVE', orderNo: 'AMZ-1', sku: 'S1', qty: 30 }]); }, window: true },
  { name: 'flow-fg', what: 'accepted from Scan to pack (no window), more than the order', call: `(async () => flowFgAccept(${row('S1')}, 5, 'accepted from Scan to pack'))()`, make: () => ({ o: FG({ over: true }) }), writes: 2, shape: b => b.lines[0].pcs === 5 },
  { name: 'flow-fg', what: 'rejected: taken back from two Job Work entries', call: SAVE, make: () => ({ o: FG(), open: w => { w.run(`flowFgRejectOpen(${JSON.stringify(K('S1'))})`); say(w, { flfrP: '25', flfrW: 'stain' }); } }), writes: 2, shape: b => b.op === 'reject' && b.why === 'stain' && b.lines[0].pcs === 25 },
  { name: 'flow-fg', what: 'the list is cleared', call: SAVE, make: () => ({ o: FG({ lines: [L({ received: 60 }), L({ sku: 'S2', pressed: 12 })], ppc: { [K('S1')]: plan(), [K('S2')]: plan({ sku: 'S2' }) }, dem: { [K('S1')]: { fabricReady: MARK }, [K('S2')]: { fabricReady: MARK } } }), open: w => { w.run('flowFgClearAllOpen()'); say(w, { flfcW: 'fresh start' }); } }), writes: 1,
    shape: b => b.op === 'clear' && b.lines.map(l => l.pcs).join() === '35,12', spoil: (b, db) => { db.pt_qcChecks.q1.ok = 20; }, re: /only 30 passed QC/ },
  { name: 'printer-reject', what: 'turned away before it is taken in', call: 'vprReject("vo1|1", 4, "Print fault", "")', make: () => ({ o: REJ }), writes: 1, shape: b => b.op === 'reject' && b.line === 1 && b.lineId === 'ln1' && b.qty === 4 && b.code === 'P1',
    spoil: b => { b.qty = 3; }, re: /page 4 \/ server 3/, move: w => { w.ctx.VP.rows = copy(w.ctx.VP.rows); } },
  { name: 'printer-reject', what: 'found damaged after it was received: the challan opens again', call: `vprRejectReceived("RFD-1|r1|${K('S1')}", 2, "Damaged / stain", "")`, make: () => ({ o: REJ }), writes: 2, shape: b => b.op === 'received' && b.receipt === 'r1' && b.qty === 2, move: w => { w.run('FLOW.ch = { "RFD-1": Object.assign({}, FLOW.ch["RFD-1"], { closed: null }) }'); } },
  { name: 'printer-reject', what: 'the bell\'s Seen', call: 'vprRejSeen("rj_1")', make: () => ({ o: Object.assign({}, REJ, { rej: { rj_1: { status: 'pending' } } }) }), writes: 1, shape: b => b.op === 'seen' && b.id === 'rj_1' },
];

async function go(c, mode, use, during, spoil) {
  const m = c.make(), db = copy(dbOf(m.o));
  let w = null; const answer = use && S.dry && S[c.name] ? trial(c.name, m.o, db, spoil) : async () => ({ ok: true, dryRun: true, changes: [] });
  w = world(m.o, mode, async (b, u) => { if (during) during(w); return answer(b, u); });
  if (m.open) m.open(w); w.log.length = 0;
  w.press = async () => { try { return await w.run(c.call); } catch (e) { return 'THREW ' + (e.stack || e); } };
  const ret = await w.press();
  return Object.assign(w, { ret, left: noIds(JSON.stringify([ret, w.writes(), JSON.parse(w.run('JSON.stringify([FLOW.ch, FLOW.dem, FLOW.res, FLOW.fg, PTG.ob, QC.checks, FGI.rows, VP.rows])'))])) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();
  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const plain = await go(c, 'none'), off = await go(c, 'off'), real = !!(S.dry && S[c.name]);
    ok('the page saves it', plain.ret === '' && plain.writes().length === c.writes && plain.writes().some(x => x.patch ? BOTH(x.patch) : x.v), JSON.stringify(plain.ret) + ' ' + JSON.stringify(plain.writes()).slice(0, 900));
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, words] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, true);
      ok(`check on, ${words}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify([w.log.map(x => x.ask || 'write'), w.found()]));
      if (mode !== 'server') { ok('…and what happened is noted', w.found().kind === (mode === 'refuses' ? 'differs' : 'none'), JSON.stringify(w.found())); continue; }
      if (!w.asks().length) continue;
      const body = copy(w.log[0].body); delete body.idToken;
      ok('…the question holds what the person gave', c.shape(body), JSON.stringify(body));
      if (real) ok('…both sides write the same', w.found().kind === 'same' && !/not judged/.test(w.found().text), JSON.stringify(w.found())); else leftOut('the server\'s writes beside the page\'s');
    }
    for (const [mode, words] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) { const w = await go(c, mode, true); ok(`${words}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left)); }
    if (c.spoil && real) { const w = await go(c, 'server', true, null, c.spoil); ok('another figure on the server is found, the page saves its own', w.left === plain.left && w.found().kind === 'differs' && c.re.test([w.found().text].concat(w.found().first).join(' ')), JSON.stringify(w.found())); }
    { let second = null; const w = await go(c, 'server', true, x => { if (!second) second = x.press(); }), r2 = await second;
      ok('a second press while the server is asked saves nothing', w.left === plain.left && w.asks().length === 1 && /still being saved/.test(r2), JSON.stringify([r2, w.writes().length])); }
    if (c.move) { const w = await go(c, 'server', true, c.move); ok('it moved while the server was asked: nothing is saved, and that is said', w.ret && !/THREW/.test(w.ret) && w.writes().length === 0, JSON.stringify([w.ret, w.writes()])); }
    if (c.window) { const w = await go(c, 'server', true, x => { x.ctx.PTD = null; }); ok('the window was closed while the server was asked: nothing is saved', /window was closed/.test(w.ret) && w.writes().length === 0, JSON.stringify([w.ret, w.writes()])); }
  }
  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} not checked` : ''}`); process.exit(fail ? 1 : 0);
})();
