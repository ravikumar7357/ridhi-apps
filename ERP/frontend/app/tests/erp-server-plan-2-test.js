/* THE R-ONE SERVER BESIDE THE PLAN, SECOND PART (25 Dec): the Vendor Orders of a PPC plan (ppc-plan), undoing a plan (plan-undo), changing the printer
 * of a planned line (plan-change-printer), putting a challan right (plan-challan-correct) and the embroidery challans (plan-emb-challan).
 * The page's flow files are run whole, with the real src/app/core/erp-server.js. As in erp-server-challan-test.js, what must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js, in the same order
 *   - check on: the same writes, answer and lists, also when the server refuses, fails or never answers; asked once, before the first write
 *   - the server's real action, run through the real dry-run.ts, takes the question and writes the same; another figure is found
 *   - what changed while the server was asked, a closed window, and a second press, save nothing wrong
 * The Vendor Orders and print orders the later cases start from are made by the page itself, in a first save.
 * Made-up SKUs and people only.
 *   node tests/erp-server-plan-2-test.js      (SRC=<folder> = a broken copy of src/app, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm'), { pathToFileURL } = require('url');
const SRC = process.env.SRC || path.join(__dirname, '..', 'src', 'app');
const SERVER = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0, left = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const file = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const obUC = s => String(s == null ? '' : s).trim().toUpperCase();

const NOW = Date.UTC(2026, 9, 13, 6, 0, 0), TODAY = '2026-10-13', WHO = 'Asha@Example.test';
class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
/* the same row of numbers in every world: two Vendor Orders placed in one save must not get one id */
const fixedMath = () => { let n = 0; return Object.create(Math, { random: { value: () => (n = (n * 7 + 0.123456789) % 1) } }); };
const RUNNING_AS = { server: 1, down: 1, silent: 1, refuses: 1, notdata: 1, vendor: 1, mistake: 1 };
const FLOW_CODE = ['flow-core.js', 'flow-ppc.js', 'flow-demand.js', 'flow-challan.js', 'flow-test-order.js', 'flow-receive.js', 'flow-printorder.js', 'flow-vendor.js', 'flow-edit.js', 'flow-back.js', 'flow-entries.js',
  'flow-qcfg.js', 'flow-emb.js', 'flow-view.js', 'flow-report.js'].map(f => 'flow/' + f).concat('production/reject-reason.js', 'inventory/printer-ledger-core.js').map(file).join('\n');
/* the new names join SRV_SAVES with the lead's own edit; until they are there they are put in here, so the connections are tested */
let SERVER_JS = file('core/erp-server.js');
for (const n of ['plan-undo', 'plan-change-printer', 'plan-challan-correct', 'plan-emb-challan']) if (!SERVER_JS.includes(`'${n}':`)) {
  SERVER_JS = SERVER_JS.replace("'ppc-plan': 'PPC plan',", m => `${m} '${n}': '${n}',`); console.log(`(${n} is not in SRV_SAVES yet: put in for this test only)`); }

const PRINTERS = [{ code: 'P1', desc: 'Block Company', category: 'Printer' }, { code: 'P2', desc: 'Second Prints', category: 'Printer' }, { code: 'E1', desc: 'Needle House', category: 'Embroidery' }];
/** The page. o: lines, ppc, dem, res, ch, emb, po, vo, cloth, mdb, fsCat, asPcs (SKUs printed as cut pieces). */
function world(o, mode, answer) {
  o = Object.assign({}, o, { mdb: copy(o.mdb) });
  const log = [], store = { flowTests: '1', flowReal: '1', recvFree: '1' }, E = {}, box = {};
  const el = id => E[id] || (E[id] = { id, value: '', textContent: '', innerHTML: '', className: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {} });
  let vpo = 0;
  const ctx = {
    console: { log() {}, info() {}, warn() {} }, Date: FixedDate, Math: fixedMath(), AbortController, clearTimeout,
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
    $: el, CLICKS: [], document: { addEventListener: (what, f) => { if (what === 'click') ctx.CLICKS.push(f); }, querySelector: q => box[q] || null, querySelectorAll: q => (/^\[data-fp\]/.test(q) && ctx.FP ? ctx.FP : []) },
    ME: { email: WHO, admin: true, tabs: [] }, obUC, esc: s => String(s == null ? '' : s), nf: v => String(v), confirm: () => true,
    lineHoldOn: () => false, ptClothOver: () => '', wpRefuse: t => t, dToday: () => TODAY, ptIsoDate: v => String(v || '').slice(0, 10), ptNow: () => '2026-10-13T06:00:00Z',
    ordLines: () => o.lines || [], ordVendorOf: () => null, ordQcOf: () => null, ordFgAt: () => null, ordWaitingAt: () => '', ordIsMto: () => false, ordJourney() {},
    accBalances: () => [], accCode: obUC, cutSkuOf: s => (o.mdb || {})[s] || null, mdbOf: s => (o.mdb || {})[s] || null,
    ptConsPlan: m => (m && m.cons ? { metres: m.cons, fabric: m.fab } : { why: 'no cloth per piece' }), recipeValue: () => undefined, ptPrintNeeded: () => true, ptPrintIssueAs: () => '', bdMaterialsFor: () => [],
    ptGet: async p => { const m = /^pt_vendorChallans\/([^/]+)\/([^/]+)$/.exec(p); return m ? copy(((o.cloth || {})[m[1]] || {})[m[2]]) || null : null; }, ptPatch: async up => { log.push({ patch: copy(up) }); },
    ptCas: async (p, was, v) => { log.push({ cas: p, v: copy(v) }); return ''; },
    PTD: null, ptOpenDialog: c => { ctx.DLG = ctx.PTD = c; }, ptDlgClose: () => { ctx.PTD = null; }, ptFillSelect() {}, ptImgOf: () => '', ptImgSrc: u => u, showTab() {}, ptLoadGates: async () => {}, ptLoadEmp: async () => {}, ptEmpTypes: () => [], ptEmpsOfType: () => [],
    ptStampDate: d => String(d || ''), qcParts: () => ({}), QC: { checks: [] }, voDayOf: d => String(d || ''), voDayKey: d => String(d || ''), FGI: { rows: [] }, PT: { base: [] }, ORD_IX: {}, palKey: (b, c) => b + '|' + c, palInfoOf: () => ({}),
    VO: { rows: copy(o.vo || []) }, voLines: x => (Array.isArray(x.lines) ? x.lines : Object.values(x.lines || {})), voNewOrderNo: () => 'VPO-261013-T' + (++vpo), voTodayDMY: () => '13/10/2026', PTG: { mdb: [] }, FAB: { rows: [] },
    voAllVendors: () => PRINTERS, GPO: { settings: {} }, ordPrintAsPcs: s => (o.asPcs || []).includes(obUC(s && s.sku ? s.sku : s)), ptPrintFabric: () => '', ptPrintDir: () => '', ordFabSkuOf: () => '', ordFabHits: () => [], ordCutReq: s => !(o.asPcs || []).includes(obUC(s && s.sku ? s.sku : s)),
    voFabricCatalogue: () => new Map((o.fsCat || []).map(c => [c.sku, c])), ordColCodeOf: sku => (String(sku || '').match(/^[A-Z]+(\d{1,5})/) || ['', ''])[1], cutFabrics: () => ['Canvas', 'Cotton'],
    STORE: { rows: null }, fabKey: obUC, fabAll: () => [], ptList: x => x || [], fabAutoLoad: async () => {}, fabState: () => 'RFD', fabKnown: () => true, fabMove: () => 0, fabStockOf: () => 999,
  };
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(SERVER_JS, ctx);
  vm.runInContext(FLOW_CODE, ctx);
  const run = code => vm.runInContext(code, ctx);
  ctx.START = copy({ ppc: o.ppc || {}, dem: o.dem || {}, res: o.res || {}, ch: o.ch || {}, emb: o.emb || {}, po: o.po || {}, cloth: o.cloth === undefined ? {} : o.cloth });
  run('Object.assign(FLOW, START, { at: Date.now() })');
  ctx.FP = null;
  return { ctx, log, store, E, box, el, run, asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {},
    fp: list => { ctx.FP = (list || []).map(([i, k, value, type]) => ({ addEventListener() {}, dataset: { fp: String(i), k }, type: type || 'select-one', value })); } };
}

/* ---- the server's own actions, tried by its own dry-run.ts on a made-up database ---- */
const S = {};
async function serverCode() {
  for (const [k, f] of Object.entries({ dry: 'dry-run.ts', ppc: 'actions/ppc-plan.ts', undo: 'actions/plan-undo.ts', chal: 'actions/plan-challan-correct.ts', emb: 'actions/plan-emb-challan.ts' })) {
    try { S[k] = await import(pathToFileURL(path.join(SERVER, f)).href); } catch (e) { console.log(`  (this Node cannot read ${f}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
const dbOf = o => ({ pt_ppc: o.ppc || {}, pt_flowDemand: o.dem || {}, pt_accReserve: o.res || {}, pt_flowChallans: Object.assign({}, o.ch, o.emb), pt_flowPrintOrders: o.po || {}, pt_vendorChallans: o.cloth || {},
  pt_vendorOrders: (o.vo || []).reduce((a, x) => { (a[x.vendorCode] = a[x.vendorCode] || {})[x.id] = x; return a; }, {}) });
function trial(action, db) {
  let last = 0;   // as in the database: the page's own print orders never moved this counter
  return async sent => {
    const input = Object.assign({}, sent); delete input.idToken;
    const get = (p, by, eq) => { const v = p.split('/').reduce((x, k) => (x == null ? undefined : x[k]), db); return copy(by && v ? Object.fromEntries(Object.entries(v).filter(([, r]) => r && r[by] === eq)) : v == null ? null : v); };
    const sql = { query: async (q, a) => {
      if (/rt_get/.test(q)) return [{ v: get(a[0], a[1], a[2] == null ? null : JSON.parse(a[2])) }];
      if (/next_no/.test(q)) return [{ n: ++last }];
      if (/set_config|pg_advisory_xact_lock/.test(q)) return [{}];
      throw new Error('a statement that saves reached the database: ' + q);
    } };
    const dry = new S.dry.DryRun(work => work(sql), () => NOW);
    try { await action(WHO, input, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, changes: dry.changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
}

/* ---- the made-up work ---- */
const L = x => Object.assign({ orderNo: 'AMZ-1', sku: 'RPC327-1818', qty: 10, orderDate: '2026-10-12', src: 'AMZ', cutReq: true, cut: 0, issued: 0, received: 0, pressed: 0, printer: '', printed: 0, open: true, handedAt: '', shopDoneAt: '' }, x);
const MDB = { 'RPC327-1818': { color: 'Light Steel Blue', fabric: 'Canvas', consumption: 0.53, cuttingRequired: true, subtype: 'Pillow Cover' }, 'RPC327-2020': { color: 'Light Steel Blue', fabric: 'Canvas', consumption: 0.6, cuttingRequired: true, subtype: 'Pillow Cover' },
  'RPN327-20': { color: 'Light Steel Blue', fabric: 'Canvas', consumption: 0.25, cuttingRequired: false, subtype: 'Napkin' } };
const FSCAT = [{ sku: 'RBP-CANVAS-327', fabric: 'Canvas', colour: 'Light Steel Blue', dir: 'Vertical', code: '327' }];
const K = s => 'AMZ-1__' + s, A = 'RPC327-1818', B = 'RPC327-2020', N = 'RPN327-20', P1 = { code: 'P1', name: 'Block Company' }, NO = 'RFD-202610-001', CLOTH = { kind: 'fabric', code: 'RBP-CANVAS-327', label: 'Light Steel Blue · Canvas' };
const BASE = { lines: [L(), L({ sku: B, qty: 20 }), L({ sku: N, qty: 30, cutReq: false })], mdb: MDB, fsCat: FSCAT, asPcs: [N] };
const SAVE = 'DLG.onSave()';
const form = (o, sku, fp) => () => ({ o, open: w => { w.run(`flowPpcOpen("AMZ-1", ${JSON.stringify(sku)})`); w.el('flpUndo').checked = false; w.fp(fp); } });
const FIRST = form(BASE, '', [[0, 'printer.code', 'P1'], [1, 'printer.code', 'P1'], [2, 'printer.code', 'P1']]);
const OLD40 = Object.fromEntries(Array.from({ length: 40 }, (_, i) => 'PRN-202610-' + String(i + 1).padStart(3, '0')).map(no => [no, { no, date: '2026-10-02', orderNo: 'AMZ-OLD', printer: P1, items: {} }]));
let READY = null;                                    // the lists after that first save, the start of the other cases
const ready = (more, change) => { const o = Object.assign(copy(READY), more); if (change) change(o); return o; };
const chal = (no, x) => ({ [no]: Object.assign({ no, date: '2026-10-12', orderNo: 'AMZ-1', orders: ['AMZ-1'], vendor: P1, note: 'van 1', at: '2026-10-12T07:00:00.000Z', by: 'ravi@example.test',
  lines: [{ key: K(A), sku: A, item: 'Cushion', print: CLOTH, extras: [], fabric: 'Canvas', pcs: 0, metres: 5.3 }, { key: K(B), sku: B, item: 'Cushion', print: CLOTH, extras: [], fabric: 'Canvas', pcs: 0, metres: 12 }, { key: K(N), sku: N, item: 'Napkin', print: { kind: 'sku' }, extras: [], fabric: 'Canvas', pcs: 30, metres: 7.5 }] }, x) });
const mark = no => ({ fabricReady: { at: 'x', by: 'y', what: 'Canvas', metres: 5, note: '', challan: no, vendor: 'Block Company' } });
const DEM = no => ({ [K(A)]: mark(no), [K(B)]: mark('RFD-202610-009'), [K(N)]: mark(no) });
const LINE = s => `flowRows().find(y => y.s.key === "${K(s)}").s`;
const started = o => { o.vo.forEach(v => { v.lines[0].deliveries = [{ qty: 1, date: '2026-10-13' }]; }); };

const edit = (typed, x) => () => { x = x || {}; const o = ready({ ch: chal(NO, x.ch), dem: DEM(NO) }); return { o, open: w => {
  w.run(`flowChallanEditOpen("${NO}")`); w.el('flceVen').value = x.vendor || 'P1'; w.el('flceDate').value = '2026-10-11'; w.el('flceNote').value = ' van 2 ';
  typed.forEach((t, i) => { w.box[`[data-cek="${i}"]`] = { checked: t !== null }; w.box[`[data-cem="${i}"]`] = { value: String(t === null ? 0 : [].concat(t)[0]) }; if (Array.isArray(t)) w.box[`[data-cep="${i}"]`] = { value: String(t[1]) }; }); } }; };
const cancel = (x, cloth) => () => ({ o: ready({ ch: chal(NO, x), dem: DEM(NO), cloth }), open: w => { w.run(`flowChallanCancelOpen("${NO}")`); w.el('flccWhy').value = ' made twice '; } });
const RC = { r_1: { date: '2026-10-12', at: '2026-10-12T08:00:00Z', by: 'x', items: { [K(A)]: 2 } }, r_2: { date: '2026-10-13', at: '2026-10-13T05:00:00Z', by: 'x', items: { [K(A)]: 3.3, [K(B)]: 12, [K(N)]: 30 } } };
const list = x => () => ({ o: ready({ ch: chal(NO, x) }), open() {} });
const HELD = { fromPrinterStock: true }, HCOPY = x => ({ P1: { [NO]: Object.assign({ kind: 'held', no: NO, lines: [{ key: K(A), metres: 5.3 }], at: 'x' }, x) } });

/* embroidery: a line whose printed cloth is partly back */
const EPLAN = { orderNo: 'AMZ-1', sku: A, qty: 10, route: 'emb', emb: { code: 'E1', name: 'Needle House' }, printer: P1, fabric: { name: 'Canvas', perPc: 0.53, metres: 5.3 }, acc: [], print: { need: true }, dates: {}, at: '2026-10-12T05:00:00.000Z', by: 'ravi@example.test' };
const EMB = x => ({ 'EMB-202610-001': Object.assign({ no: 'EMB-202610-001', kind: 'emb', date: '2026-10-12', orderNo: 'AMZ-1', vendor: { code: 'E1', name: 'Needle House' }, note: '', at: 'x', by: 'y', lines: [{ key: K(A), sku: A, item: 'Cushion', fabric: 'Canvas', print: 'RBP-CANVAS-327', metres: 2, pcs: 4 }] }, x) });
const embO = emb => ({ lines: [L()], mdb: MDB, fsCat: FSCAT, ppc: { [K(A)]: EPLAN }, ch: chal(NO, { lines: chal(NO)[NO].lines.slice(0, 1), receipts: { r_1: { date: '2026-10-12', at: 'x', items: { [K(A)]: 4.3 } } } }), emb });
const send = (m, pcs, emb) => () => ({ o: embO(emb), open: w => { w.run('flowEmbSendOpen("AMZ-1")'); w.el('flemVen').value = 'E1'; w.el('flemDate').value = TODAY; w.el('flemNote').value = ' by hand ';
  w.box['[data-emk="0"]'] = { checked: true }; w.box['[data-emm="0"]'] = { value: String(m) }; w.box['[data-emp="0"]'] = { value: String(pcs) }; } });
const back = (n, close, x) => () => ({ o: embO(EMB(x)), open: w => { w.run('flowEmbRecvOpen("EMB-202610-001")'); w.el('flerDate').value = TODAY; w.el('flerClose').checked = !!close; w.box['[data-emr="0"]'] = { value: String(n) }; } });

const PPC = ['ppc', 'savePpcPlan', 'checkPpcInput'], UNDO = ['undo', 'undoPlan', 'checkUndoPlan'], CHP = ['undo', 'changePrinter', 'checkChangePrinter'], COR = ['chal', 'correctChallan', 'checkCorrect'], EM = ['emb', 'embChallan', 'checkEmb'];
const vo = (b, i) => (b.printEdit[i || 0] || {}).vo;
const SAVES = [
  { name: 'ppc-plan', what: 'a new real order: printed cloth and cut pieces, two Vendor Orders', call: SAVE, act: PPC, make: FIRST, shape: b => b.test === false && b.printNew.length === 1 && b.printNew[0].vo.running.length > 0 && b.printNew[0].vo.cut.length === 1 },
  { name: 'ppc-plan', what: 'more cloth for one line: the Vendor Order is changed', call: SAVE, act: PPC, make: () => form(ready(), A, [[0, 'fabric.perPc', '0.7', 'number']])(), shape: b => !b.printNew.length && vo(b).running.length > 0 },
  { name: 'ppc-plan', what: 'one line goes to another printer', call: SAVE, act: PPC, make: () => form(ready(), A, [[0, 'printer.code', 'P2']])(), shape: b => b.printNew.length === 1 && b.printNew[0].printer.code === 'P2' && vo(b).running.length > 0 },
  { name: 'ppc-plan', what: 'the printer has started delivering: its Vendor Order is left alone', call: SAVE, act: PPC, make: () => form(ready({}, started), A, [[0, 'fabric.perPc', '0.7', 'number']])(), shape: b => vo(b).running === null && vo(b).cut === null },
  { name: 'ppc-plan', what: 'a new order when the month has 40 print orders the counter does not know', call: SAVE, act: PPC, make: () => form(Object.assign({}, BASE, { po: OLD40 }), '', [[0, 'printer.code', 'P1'], [1, 'printer.code', 'P1'], [2, 'printer.code', 'P1']])(), shape: b => b.printNew.length === 1 && b.printNew[0].reservedNo === 'PRN-202610-041' },
  { name: 'plan-undo', what: 'one line of three', call: `flowUnplan(${LINE(A)})`, act: UNDO, make: () => ({ o: ready({ dem: { [K(A)]: { fabricReady: { at: 'x' } } }, res: { [K(A)]: { items: { Z: 1 } } } }), open() {} }), shape: b => b.key === K(A) && b.printEdit[0].remove.join() === K(A) && !!b.expectAt },
  { name: 'plan-undo', what: 'the cut pieces: that Vendor Order is cancelled', call: `flowUnplan(${LINE(N)})`, act: UNDO, make: () => ({ o: ready(), open() {} }), shape: b => vo(b).cut.length === 0 && vo(b).running.length > 0 },
  { name: 'plan-change-printer', what: 'the cloth is on a challan with other lines', call: `flowChangePrinterSave("${K(A)}", "P2", "no capacity")`, act: CHP, make: () => ({ o: ready({ ch: chal(NO), dem: DEM(NO) }), open() {} }), shape: b => b.from === 'P1' && b.to.code === 'P2' && b.why === 'no capacity' && b.printNew.length === 1 },
  { name: 'plan-change-printer', what: 'alone on its challan: the challan closes', call: `flowChangePrinterSave("${K(N)}", "P2", "")`, act: CHP, make: () => ({ o: ready({ ch: chal(NO, { lines: chal(NO)[NO].lines.slice(2) }), dem: DEM(NO) }), open() {} }), shape: b => b.sku === N },
  { name: 'plan-challan-correct', what: 'edited: less cloth, fewer pieces, one line taken off', call: SAVE, act: COR, make: edit([5, null, [5, 20]]), shape: b => b.op === 'edit' && b.lines.length === 2 && b.lines[1].i === 2 && b.lines[1].pcs === 20 && b.note === 'van 2' && b.date === '2026-10-11' },
  { name: 'plan-challan-correct', what: 'cancelled: only the marks that name it go', call: SAVE, act: COR, make: cancel({}), shape: b => b.op === 'cancel' && b.why === 'made twice' },
  { name: 'plan-challan-correct', what: 'cancelled, fabric the printer holds: its copy too', call: SAVE, act: COR, make: cancel(HELD, HCOPY()), shape: b => b.op === 'cancel' },
  { name: 'plan-challan-correct', what: 'cancelled, the printer\'s copy not read on this screen', call: SAVE, act: COR, make: cancel(HELD, {}), notAsked: /own copy/ },
  { name: 'plan-challan-correct', what: 'the last receipt taken back: the challan opens again', call: `flowUndoReceipt("${NO}")`, act: COR, make: list({ receipts: RC, closed: { at: 'x', by: 'y', why: 'all received' } }), shape: b => b.op === 'undo' && b.receipt === 'r_2' },
  { name: 'plan-challan-correct', what: 'closed short, opened again', call: `flowReopen("${NO}")`, act: COR, make: list({ closed: { at: 'x', by: 'y', why: 'no more', short: true } }), shape: b => b.op === 'reopen' },
  { name: 'plan-emb-challan', what: 'sent', call: SAVE, act: EM, make: send(3, 6), shape: b => b.op === 'send' && b.reservedNo === 'EMB-202610-001' && b.lines[0].canSend === 4.3 && b.lines[0].sent === 0 },
  { name: 'plan-emb-challan', what: 'sent, part of it is out already', call: SAVE, act: EM, make: send(2.3, 6, EMB()), shape: b => b.reservedNo === 'EMB-202610-002' && b.lines[0].sent === 2 && b.lines[0].most === 6 },
  { name: 'plan-emb-challan', what: 'pieces back, all of them: it closes', call: SAVE, act: EM, make: back(4), shape: b => b.op === 'receive' && b.items[K(A)] === 4 && b.close === false },
  { name: 'plan-emb-challan', what: 'some pieces back and nothing more is coming', call: SAVE, act: EM, make: back(1, true), shape: b => b.close === true },
  { name: 'plan-emb-challan', what: 'cancelled', call: 'flowEmbCancel("EMB-202610-001")', act: EM, make: () => ({ o: embO(EMB()), open() {} }), quiet: true, shape: b => b.op === 'cancel' },
];

async function go(c, mode, act, during) {
  const m = c.make(), db = copy(dbOf(m.o)); if (c.db) c.db(db);
  let w = null; const answer = act && S.dry ? trial(act, db) : async () => ({ ok: true, dryRun: true, changes: [] });
  w = world(m.o, mode, async (b, u) => { if (during) during(w); return answer(b, u); });
  m.open(w); w.log.length = 0;
  w.press = async () => { try { return await w.run(c.call); } catch (e) { return 'THREW ' + (e.stack || e); } };
  if (c.twice) return w;
  const ret = await w.press();
  return Object.assign(w, { ret, left: JSON.stringify([ret, w.writes(), JSON.parse(w.run('JSON.stringify([FLOW.ch, FLOW.emb, FLOW.ppc, FLOW.dem, FLOW.res, FLOW.po, VO.rows])'))]) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };
const saved = (c, w) => (c.quiet ? w.ret === undefined : w.ret === '') && w.writes().length > 0;

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();
  const first = await go({ call: SAVE, make: FIRST }, 'none');
  READY = Object.assign({}, BASE, JSON.parse(first.run('JSON.stringify({ ppc: FLOW.ppc, po: FLOW.po, vo: VO.rows })')));
  ok('a first save by the page: one print order, a Vendor Order for cloth and one for cut pieces', first.ret === '' && Object.keys(READY.po).length === 1 && READY.vo.map(v => v.orderType).sort().join() === 'cut,running', JSON.stringify([first.ret, READY.po, READY.vo]).slice(0, 1500));
  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const mod = S[c.act[0]], act = mod && mod[c.act[1]], check = mod && mod[c.act[2]];
    const plain = await go(c, 'none'), off = await go(c, 'off');
    ok('the page saves it', saved(c, plain), JSON.stringify(plain.ret) + ' ' + JSON.stringify(plain.writes()).slice(0, 900));
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, say] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, act);
      if (c.notAsked) { ok(`check on, ${say}: the same save, not asked, and that is noted`, w.left === plain.left && !w.asks().length && w.found().kind === 'none' && c.notAsked.test(w.found().text), firstDiff(plain.left, w.left) || JSON.stringify(w.found())); continue; }
      ok(`check on, ${say}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify([w.log.map(x => x.ask || 'write'), w.found()]));
      if (mode !== 'server') { ok('…and what happened is noted', w.found().kind === (mode === 'refuses' ? 'differs' : 'none'), JSON.stringify(w.found())); continue; }
      if (!w.asks().length) continue;
      const body = copy(w.log[0].body), said = w.found(); delete body.idToken;
      ok('…the question holds what the person gave', c.shape(body), JSON.stringify(body));
      if (!act || !check || !S.dry) { left++; console.log('  NOT CHECKED the server action itself'); continue; }
      ok('…the server\'s own check takes it', check(body) === '', check(body));
      ok('…both sides write the same', said.kind === 'same' && !/not judged/.test(said.text), JSON.stringify(said));
    }
    for (const [mode, say] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) { const w = await go(c, mode, act); ok(`${say}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left)); }
  }

  const of = (name, n) => SAVES.filter(c => c.name === name)[n || 0];
  if (S.dry && S.ppc && S.undo && S.chal && S.emb) {
    console.log('== another figure on the server is found ==');
    for (const [say, c, act, spoil, re] of [
      ['ppc-plan: a Vendor Order line of another fabric', of('ppc-plan', 1), S.ppc.savePpcPlan, b => { b.printEdit[0].vo.running[0].sku = 'OTHER'; }, /lines\/0\/sku.*OTHER/],
      ['ppc-plan: a new Vendor Order in another channel', of('ppc-plan'), S.ppc.savePpcPlan, b => { b.printNew[0].vo.channel = 'Elsewhere'; }, /Elsewhere/],
      ['plan-change-printer: another reason', of('plan-change-printer'), S.undo.changePrinter, b => { b.why = 'other'; }, /other/],
      ['plan-challan-correct: other metres', of('plan-challan-correct'), S.chal.correctChallan, b => { b.lines[0].metres = 4; }, /page 5 \/ server 4/],
      ['plan-emb-challan: other pieces', of('plan-emb-challan'), S.emb.embChallan, b => { b.lines[0].pcs = 5; }, /6.*5/]]) {
      const w = await go(c, 'server', (who, b, d) => { spoil(b); return act(who, b, d); });
      ok(say, saved(c, w) && w.found().kind === 'differs' && re.test(w.found().first.join(' ')), JSON.stringify(w.found())); }

    console.log('== the server knows something newer than this screen: it refuses, and the page still saves as today ==');
    const newer = (name, n, db, act, re, say) => [Object.assign({}, of(name, n), { db }), act, re, say];
    for (const [c, act, re, say] of [
      newer('ppc-plan', 1, db => { Object.values(db.pt_vendorOrders.P1).forEach(v => { v.lines[0].dispatchedQty = 2; }); }, S.ppc.savePpcPlan, /started delivering/, 'ppc-plan: the printer delivered meanwhile'),
      newer('plan-undo', 0, db => { Object.assign(db.pt_flowChallans, chal(NO)); }, S.undo.undoPlan, /is on challan/, 'plan-undo: its cloth went on a challan'),
      newer('plan-change-printer', 0, db => { db.pt_flowChallans[NO].receipts = RC; }, S.undo.changePrinter, /has come back on/, 'plan-change-printer: printed cloth came back'),
      newer('plan-challan-correct', 0, db => { db.pt_flowChallans[NO].receipts = RC; }, S.chal.correctChallan, /received against it/, 'plan-challan-correct: something was received'),
      newer('plan-challan-correct', 2, db => { db.pt_vendorChallans.P1[NO].received = { at: 'x' }; }, S.chal.correctChallan, /already used the fabric/, 'plan-challan-correct: the printer used the fabric'),
      newer('plan-emb-challan', 0, db => { Object.assign(db.pt_flowChallans, EMB()); }, S.emb.embChallan, /press refresh/i, 'plan-emb-challan: somebody sent the same cloth')]) {
      const w = await go(c, 'server', act); ok(say, saved(c, w) || /already used/.test(String(w.ret)) ? w.found().kind === 'differs' && re.test(w.found().text) : false, JSON.stringify([w.ret, w.found()])); }
  } else { left++; console.log('  NOT CHECKED another figure on the server is found'); }

  console.log('== what changed while the server was asked, a closed window, and a second press ==');
  const touch = { 'ppc-plan': `FLOW.po = Object.assign(JSON.parse(JSON.stringify(FLOW.po)), { "PRN-202610-050": { no: "PRN-202610-050", items: {} } })`, 'plan-undo': `FLOW.ppc = Object.assign({}, FLOW.ppc, { "${K(A)}": { at: "x" } })`,
    'plan-change-printer': `FLOW.ch = JSON.parse(JSON.stringify(FLOW.ch)); FLOW.ch["${NO}"].note = "x"`, 'plan-challan-correct': `FLOW.ch = JSON.parse(JSON.stringify(FLOW.ch)); FLOW.ch["${NO}"].note = "x"`,
    'plan-emb-challan': `FLOW.emb = Object.assign({}, FLOW.emb, { "EMB-202610-009": { no: "EMB-202610-009", lines: [{ key: "${K(A)}", metres: 1, pcs: 1 }] } })` };
  for (const c of [of('ppc-plan', 1), of('plan-undo'), of('plan-change-printer'), of('plan-challan-correct'), of('plan-challan-correct', 1), of('plan-challan-correct', 4), of('plan-challan-correct', 5), of('plan-emb-challan')]) {
    const w = await go(c, 'server', null, x => x.run(touch[c.name]));
    ok(`${c.name}, ${c.what}: something changed: nothing is written, and it says so`, /changed while/.test(String(w.ret)) && !w.writes().length, JSON.stringify([w.ret, w.writes()]).slice(0, 600));
    const t = await go(Object.assign({}, c, { twice: true }), 'server'), two = await Promise.all([t.press(), t.press()]), one = await go(c, 'none');
    ok('…pressed twice: saved once, the second is told to wait', two[0] === '' && /still being saved/.test(two[1]) && t.writes().length === one.writes().length && t.asks().length === 1, JSON.stringify([two, t.log.length]));
    ok('…and nothing is left blocked', t.run('JSON.stringify(FLOW_SRV_BUSY)') === '{}');
  }
  for (const c of [of('ppc-plan', 1), of('plan-challan-correct'), of('plan-challan-correct', 1), of('plan-emb-challan'), of('plan-emb-challan', 2)]) {
    const w = await go(c, 'server', null, x => x.run('ptDlgClose()'));
    ok(`${c.name}, ${c.what}: the window was closed: nothing is written, and it says so`, /window was closed/.test(String(w.ret)) && !w.writes().length && /window was closed/.test(w.E.flMsg.textContent), JSON.stringify([w.ret, w.writes()]).slice(0, 600)); }
  { const c = of('ppc-plan', 1), w = await go(c, 'server', null, x => x.run('VO.rows = JSON.parse(JSON.stringify(VO.rows)); VO.rows.forEach(v => { v.lines[0].deliveries = [{ qty: 1 }]; })'));
    ok('ppc-plan: the printer delivered while the server was asked: nothing is written', /changed while/.test(String(w.ret)) && !w.writes().length, JSON.stringify(w.ret)); }
  /* a save stopped after the wait takes back its own unsaved Vendor Orders, and only those: a list read again meanwhile stays */
  const OTHER = '{ id: "v9", vendorCode: "P9", orderNo: "VPO-9", lines: [{ deliveries: [{ qty: 1 }] }] }', ids = w => w.run('JSON.stringify(VO.rows.map(v => v.id))');
  for (const [say, c, list, want] of [['read again', of('ppc-plan'), `[${OTHER}]`, () => ['v9']], ['added to', of('ppc-plan'), `VO.rows.concat([${OTHER}])`, () => ['v9']],
    ['read again', of('plan-change-printer'), `JSON.parse(JSON.stringify(START_VO)).concat([${OTHER}])`, () => READY.vo.map(v => v.id).concat('v9')]]) {
    const w = await go(c, 'server', null, x => { x.ctx.START_VO = copy(READY.vo); x.run(`VO.rows = ${list}; ${touch[c.name]}`); });
    ok(`${c.name}: stopped after the wait, the Vendor Orders ${say} meanwhile: the newer list stays, without the unsaved orders`, /changed while/.test(String(w.ret)) && !w.writes().length && ids(w) === JSON.stringify(want()), JSON.stringify([w.ret, ids(w)])); }
  for (const mode of ['none', 'off']) {
    const w = await go(Object.assign({}, of('ppc-plan', 1), { twice: true }), mode), was = ids(w);
    w.ctx.ptPatch = async () => { w.run(`VO.rows = [${OTHER}]`); throw new Error('offline'); };
    const ret = await w.press(); ok(`ppc-plan (${mode}): a refused write puts the list back as it always did`, /Could not save: offline/.test(ret) && ids(w) === was, JSON.stringify([ret, ids(w)])); }
  { const w = await go(Object.assign({}, of('plan-emb-challan', 4), { twice: true }), 'server'), click = w.ctx.CLICKS.find(f => String(f).includes('flembx'));
    w.run('FLOW_SRV_BUSY["plan-emb-challan"] = { at: Date.now() }');
    await click({ preventDefault() {}, target: { closest: q => (q === '[data-flembx]' ? { dataset: { flembx: 'EMB-202610-001' } } : null) } });
    ok('plan-emb-challan: Cancel pressed while another one is being saved: nothing is written, and it says so', !w.writes().length && !w.asks().length && /still being saved/.test(w.el('flMsg').textContent), JSON.stringify(w.el('flMsg').textContent)); }
  { const c = of('plan-emb-challan', 4), w = await go(c, 'server', null, x => x.run('FLOW.emb = JSON.parse(JSON.stringify(FLOW.emb)); FLOW.emb["EMB-202610-001"].receipts = { r: { items: {} } }'));
    ok('plan-emb-challan: pieces came in while a cancelling was asked about: not cancelled, and it says so', !w.writes().length && /changed while/.test(w.E.flMsg.textContent), JSON.stringify([w.writes(), w.E.flMsg.textContent])); }
  /* the page's own order, check off or on: the marks are looked at after its first writes, so one that went to another challan meanwhile stays */
  for (const mode of ['none', 'off', 'server']) {
    const w = await go(Object.assign({}, of('plan-challan-correct', 1), { twice: true }), mode), cas = w.ctx.ptCas;
    w.ctx.ptCas = async (...a) => { w.run(`FLOW.dem = JSON.parse(JSON.stringify(FLOW.dem)); FLOW.dem["${K(A)}"].fabricReady.challan = "RFD-202610-009"`); return cas(...a); };
    const ret = await w.press(), up = (w.writes().find(x => x.patch) || {}).patch || {};
    ok(`cancelling (${mode}): a mark that went to another challan during the page's own wait is left alone`, ret === '' && !(`pt_flowDemand/${K(A)}/fabricReady` in up) && up[`pt_flowDemand/${K(N)}/fabricReady`] === null, JSON.stringify([ret, up])); }

  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} not checked (this Node cannot read the server's .ts files)` : ''}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
