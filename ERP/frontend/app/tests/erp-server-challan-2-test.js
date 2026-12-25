/* THE R-ONE SERVER BESIDE THE SMALLER SAVES ON A CHALLAN (25 Dec): cloth given earlier, closed short, a receive date decided, standing cloth, a
 * change of printer asked or refused, and goods received without the printer's entry. Built as erp-server-challan-test.js: the page's flow files
 * run whole with the real core/erp-server.js, and the server's real actions run through the real dry-run.ts. What must hold:
 *   - check off: nothing is asked, and the page writes what it writes without erp-server.js, in the same order
 *   - check on: the same writes, answer and lists, also when the server refuses, fails or never answers; asked once, before the first write
 *   - the server's own check takes the question, and its action writes the same; another figure is found
 *   - what changed while the server was asked, a closed window and a second press save nothing wrong
 * Made-up SKUs and people only.
 *   node tests/erp-server-challan-2-test.js      (SRC=<folder> = a broken copy of src/app, for the teeth check) */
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
const FLOW_CODE = ['flow-core.js', 'flow-ppc.js', 'flow-demand.js', 'flow-challan.js', 'flow-test-order.js', 'flow-receive.js', 'flow-printorder.js', 'flow-vendor.js', 'flow-edit.js', 'flow-back.js', 'flow-entries.js',
  'flow-qcfg.js', 'flow-emb.js', 'flow-view.js', 'flow-report.js'].map(f => 'flow/' + f).concat('production/reject-reason.js').map(file).join('\n');
/* the new names join SRV_SAVES together with door.ts; until then they are put in here, so the connections are tested */
const NEW = { 'challan-record-earlier': 'Record cloth given earlier', 'challan-close-short': 'Close a challan short', 'challan-date-decide': 'Decide a receive date', 'challan-standing': 'Settle standing cloth', 'challan-printer-move': 'Ask for / refuse a change of printer' };
let SERVER_JS = file('core/erp-server.js');
{ const miss = Object.keys(NEW).filter(k => !SERVER_JS.includes(`'${k}':`));
  if (miss.length) { const was = SERVER_JS; SERVER_JS = SERVER_JS.replace("'rfd-challan': 'RFD challan',", m => m + miss.map(k => ` '${k}': '${NEW[k]}',`).join(''));
    if (SERVER_JS === was) throw new Error('SRV_SAVES was not found in core/erp-server.js'); console.log(`(not in SRV_SAVES yet, put in for this test only: ${miss.join(', ')})`); } }

const PRINTERS = [{ code: 'P1', desc: 'Block Company', category: 'Printer' }, { code: 'P2', desc: 'Second Prints', category: 'Printer' }];
function world(o, mode, answer) {
  o = Object.assign({}, o, { mdb: copy(o.mdb) });
  const log = [], store = { flowTests: '1', flowReal: '1', recvFree: o.vsRule ? '0' : '1' }, E = {};
  const el = id => E[id] || (E[id] = { id, value: '', textContent: '', innerHTML: '', className: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {} });
  let clash = o.clash || 0;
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
    ME: Object.assign({ email: WHO, admin: true, tabs: [] }, o.me), obUC, esc: s => String(s == null ? '' : s), nf: v => Number(v).toLocaleString('en-US'), confirm: () => true,
    lineHoldOn: () => false, ptClothOver: () => '', wpRefuse: t => t, dToday: () => TODAY, ptIsoDate: v => String(v || '').slice(0, 10), ptNow: () => '2026-10-13T06:00:00Z',
    ordLines: () => o.lines || [], ordVendorOf: () => null, ordQcOf: () => null, ordFgAt: () => null, ordWaitingAt: () => '', ordIsMto: () => false, ordJourney() {},
    accBalances: () => [], accCode: obUC, cutSkuOf: s => (o.mdb || {})[s] || null, mdbOf: s => (o.mdb || {})[s] || null,
    ptConsPlan: () => ({ why: 'no cloth per piece' }), recipeValue: () => undefined, ptPrintNeeded: () => true, ptPrintIssueAs: () => '', bdMaterialsFor: () => [],
    ptGet: async () => null, ptPatch: async up => { if (o.noPatch) throw new Error('network down'); log.push({ patch: copy(up) }); },
    ptCas: async (p, was, v) => { if (clash) { clash--; return 'changed'; } log.push({ cas: p, was: copy(was), v: copy(v) }); return ''; },
    PTD: null, ptOpenDialog: c => { ctx.DLG = ctx.PTD = c; }, ptDlgClose: () => { ctx.PTD = null; }, ptFillSelect() {}, ptImgOf: () => '', ptImgSrc: u => u, showTab() {}, ptLoadGates: async () => {}, ptLoadEmp: async () => {}, ptEmpTypes: () => [], ptEmpsOfType: () => [],
    ptStampDate: d => String(d || ''), qcParts: () => ({}), QC: { checks: [] }, voDayOf: d => String(d || ''), voDayKey: d => String(d || ''), FGI: { rows: [] }, PT: { base: [] }, ORD_IX: {}, palKey: (b, c) => b + '|' + c, palInfoOf: () => ({}),
    VO: { rows: [] }, voLines: x => (Array.isArray(x.lines) ? x.lines : Object.values(x.lines || {})), voNewOrderNo: () => 'VPO-261013-T1', voTodayDMY: () => '13/10/2026', PTG: { mdb: [] }, FAB: { rows: [] },
    voAllVendors: () => PRINTERS, GPO: { settings: {} }, ordPrintAsPcs: () => false, ptPrintFabric: () => '', ptPrintDir: () => '', ordFabSkuOf: () => '', ordFabHits: () => [], ordCutReq: () => true,
    voFabricCatalogue: () => new Map(), ordColCodeOf: () => '', cutFabrics: () => ['Cotton'],
    STORE: { rows: null }, fabKey: obUC, fabAll: () => [], ptList: x => x || [], fabAutoLoad: async () => {}, fabState: () => 'RFD', fabKnown: () => true, fabMove: () => 0, fabStockOf: () => 999,
  };
  vm.createContext(ctx);
  if (mode !== 'none') vm.runInContext(SERVER_JS, ctx);
  vm.runInContext(FLOW_CODE, ctx);
  const run = code => vm.runInContext(code, ctx);
  ctx.START = copy({ ppc: o.ppc || {}, dem: o.dem || {}, res: {}, ch: o.ch || {}, po: {} });
  run('Object.assign(FLOW, START, { at: Date.now() })');
  return { ctx, log, store, E, run, asks: () => log.filter(x => x.ask), writes: () => log.filter(x => !x.ask), found: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {} };
}

/* ---- the server's own actions, tried by its own dry-run.ts on a made-up database ---- */
const S = {};
async function serverCode() {
  for (const [k, f] of Object.entries({ dry: 'dry-run.ts', due: 'actions/due-receive.ts', early: 'actions/challan-record-earlier.ts', short: 'actions/challan-close-short.ts', day: 'actions/challan-date-decide.ts', stand: 'actions/challan-standing.ts', move: 'actions/challan-printer-move.ts' })) {
    const p = path.join(SERVER, f);
    if (!fs.existsSync(p)) { console.log(`  (${f} is not in this copy)`); continue; }
    try { S[k] = await import(pathToFileURL(p).href); } catch (e) { console.log(`  (this Node cannot read ${f}: ${String(e.message || e).split('\n')[0]})`); }
  }
}
const dbOf = o => ({ pt_ppc: o.ppc || {}, pt_flowDemand: o.dem || {}, pt_flowChallans: o.ch || {} });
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
const P1 = { code: 'P1', name: 'Block Company' }, CLOTH = { kind: 'fabric', code: 'FAB-1', label: 'Red · Cotton' }, NO = 'RFD-202610-001', K1 = 'AMZ-1__S1', K2 = 'AMZ-2__S1';

const early = (o, x) => () => ({ o: Object.assign({ lines: [L({ qty: 1500, issued: 1200, received: 1200 })], ppc: { [K1]: plan({ qty: 1500, fabric: { name: 'Cotton', perPc: 0.5, metres: 750 } }) } }, x), open: w => { w.ctx.O = copy(o); } });
const PIECES = { mdb: { S1: { fabric: 'Cotton', consumption: 0.5, cuttingRequired: false } } };
const EARLY = `flowRecordEarlier("${K1}", O)`;

const given = x => ({ [NO]: Object.assign({ no: NO, date: '2026-10-05', orderNo: 'AMZ-1', orders: ['AMZ-1'], vendor: P1, lines: [{ key: K1, sku: 'S1', print: CLOTH, extras: [], fabric: 'Cotton', pcs: 100, metres: 50 }] }, x) });
const short = why => () => ({ o: { lines: [L()], ppc: { [K1]: plan() }, ch: given({ receipts: { r1: { date: '2026-10-08', items: { [K1]: 10 }, by: 'x', at: 'y' } } }) }, open: w => { w.run(`flowCloseShortOpen("${NO}")`); w.E.flcWhy = { value: why }; } });
const SAVE = 'DLG.onSave()';

const day = (status, x) => () => ({ o: Object.assign({ lines: [L()], ppc: { [K1]: plan() }, ch: given({ receipts: { r1: { date: '2026-10-10', items: { [K1]: 10 }, by: 'x', at: 'y', dateAsk: { at: 'z', by: 'store@example.test', date: '2026-10-08', status } } } }) }, x), open() {} });

const stand = (unit, x) => () => { const pcs = unit === 'pcs', print = pcs ? { kind: 'sku' } : { kind: 'fabric' };
  return { o: Object.assign({ mdb: pcs ? PIECES.mdb : {}, lines: [L(), L({ orderNo: 'AMZ-2' })], ppc: { [K1]: plan({ printer: { code: 'P2', name: 'Second Prints' } }), [K2]: plan({ orderNo: 'AMZ-2' }) },
    ch: given({ lines: [{ key: K1, sku: 'S1', fabric: 'Cotton', pcs: pcs ? 40 : 100, metres: pcs ? 20 : 50, print, extras: [] }], receipts: {}, closed: { at: 'x' },
      moved: { [K1]: { at: '2026-10-11T05:00:00Z', from: P1, to: { code: 'P2', name: 'Second Prints' }, metres: pcs ? 40 : 50, unit, fabric: 'Cotton', sku: 'S1', orderNo: 'AMZ-1', why: 'x' } } }) }, x), open() {} }; };

const move = (dem, x) => () => ({ o: Object.assign({ mdb: { S1: { fabric: 'Cotton', consumption: 0.5, cuttingRequired: true } }, lines: [L()], ppc: { [K1]: plan() }, dem: dem ? { [K1]: { printerMove: dem } } : {} }, x),
  open: w => { w.ctx.TO = PRINTERS[1]; if (!(x && x.gone)) w.run(`LN = flowShLine(flowRows().find(y => y.s.key === "${K1}"))`); } });
const WAITS = { status: 'waiting', to: { code: 'P2', name: 'Second Prints' }, from: P1, fabric: 'Cotton', pcs: 100, metres: 50, orderNo: 'AMZ-1', sku: 'S1', by: 'store@example.test', at: '2026-10-12T05:00:00.000Z' };

const due = notSent => () => ({ o: { lines: [L()], ppc: { [K1]: plan() }, ch: notSent ? {} : given() },
  open: w => { w.run('flowDueToTakeIn = () => ROWS'); w.ctx.ROWS = [{ l: { key: K1, sku: 'S1', print: CLOTH, extras: [], fabric: 'Cotton' }, unit: 'm', need: 50, back: 0, left: 50, notSent: notSent ? 50 : 0, po: '', test: false, sku: 'S1', orderNo: 'AMZ-1', code: 'P1', printer: 'Block Company', mPerPc: 0.5 }]; } });
const DUE = `flowDueRecvSave("P1", { "${K1}": 20 }, { note: "van 2 — without the printer's entry", bypass: { why: "the printer has not entered it" } })`;

/* what the ORDER still owes, not one challan: the first challan is all back, the last open one takes what comes over */
const overLast = pcs => () => { const print = pcs ? { kind: 'sku' } : CLOTH, line = (p, m) => ({ key: K1, sku: 'S1', print, extras: [], fabric: 'Cotton', pcs: p, metres: m });
  const [a, b, back] = pcs ? [line(60, 30), line(40, 20), 40] : [line(190, 95), line(10, 5), 95];
  return { o: { lines: [L()], ppc: { [K1]: plan() }, ch: { [NO]: { no: NO, date: '2026-10-05', vendor: P1, orders: ['AMZ-1'], lines: [a], receipts: { r1: { items: { [K1]: back } } }, closed: { at: 'x' } }, 'RFD-202610-002': { no: 'RFD-202610-002', date: '2026-10-06', vendor: P1, orders: ['AMZ-1'], lines: [b] } } },
    open: w => { w.run('flowDueToTakeIn = () => ROWS'); w.ctx.ROWS = [{ l: { key: K1, sku: 'S1', print, extras: [], fabric: 'Cotton' }, unit: pcs ? 'pcs' : 'm', need: 100, back, left: 100 - back, notSent: 0, po: '', test: false, sku: 'S1', orderNo: 'AMZ-1', code: 'P1', printer: 'Block Company', mPerPc: 0.5 }]; } }; };

/* the Review of the Send to printer card with two printers, and the one for orders placed by hand */
const CARD = kind => () => ({ o: { mdb: { S1: { fabric: 'Cotton', consumption: 0.5, cuttingRequired: true } }, lines: [L(), L({ orderNo: 'AMZ-2' })], ppc: { [K1]: plan(), [K2]: plan({ orderNo: 'AMZ-2', printer: { code: 'P2', name: 'Second Prints' } }) } },
  open: w => { w.ctx.rfdOfficeSend = async () => '';
    w.ctx.VOR = [['v1', 'P1', 'Block Company'], ['v2', 'P2', 'Second Prints']].map(([id, c, n]) => ({ id, orderId: id, key: 'k', vendorCode: c, vendorName: n, orderNo: 'VPO-' + id, what: 'Cotton', toSend: 10, lines: [{ sku: 'FAB-1', need: 10, lineId: 'ln1' }] }));
    w.run(`FLOW_SH = { fabric: "Cotton", kind: "${kind}", lines: flowShLines("Cotton"), vo: VOR, voQty: {}, tick: new Set(["${K1}", "${K2}", "v1", "v2"]), qty: {}, prn: {}, q: "", show: "", note: "", review: { note: "" }, use: new Set() }; ${kind === 'vo' ? 'flowVoReviewOpen' : 'flowShReviewOpen'}()`); } });

const SAVES = [
  { name: 'challan-record-earlier', what: 'cloth in metres, the day it went, a note', call: EARLY, act: ['early', 'recordEarlier', 'checkRecordEarlier'], writes: 1, make: early({ pcs: 1200, date: '2026-10-05', note: 'old way' }),
    shape: b => b.pcs === 1200 && b.metres === 0 && b.date === '2026-10-05' && b.reservedNo === NO && b.deduct === false && b.test === false },
  { name: 'challan-record-earlier', what: 'printed on the pieces, metres typed, taken off the RFD stock', call: EARLY, act: ['early', 'recordEarlier', 'checkRecordEarlier'], writes: 1, make: early({ pcs: 300, metres: 155.5, deduct: true }, PIECES),
    shape: b => b.pcs === 300 && b.metres === 155.5 && b.deduct === true && b.date === TODAY && b.print.kind === 'sku' },
  { name: 'challan-record-earlier', what: 'the number was taken: the page goes on to the next one', call: EARLY, act: ['early', 'recordEarlier', 'checkRecordEarlier'], writes: 1, make: early({ pcs: 10 }, { clash: 1 }), shape: b => b.reservedNo === NO },
  { name: 'challan-record-earlier', what: 'a day after today (a known difference: the page takes it)', call: EARLY, act: ['early', 'recordEarlier', 'checkRecordEarlier'], writes: 1, make: early({ pcs: 10, date: '2026-10-20' }), shape: () => true, differs: /after today/ },
  { name: 'challan-close-short', what: 'part of it came', call: SAVE, act: ['short', 'closeShort', 'checkCloseShort'], writes: 2, make: short(' the printer kept it '), shape: b => b.no === NO && b.why === 'the printer kept it' },
  { name: 'challan-date-decide', what: 'approved', call: `flowDateDecide("${NO}", "r1", true, "")`, act: ['day', 'decideReceiveDate', 'checkDateDecide'], writes: 2, make: day('waiting'), shape: b => b.approve === true && b.id === 'r1' },
  { name: 'challan-date-decide', what: 'refused with its reason', call: `flowDateDecide("${NO}", "r1", false, " no slip ")`, act: ['day', 'decideReceiveDate', 'checkDateDecide'], writes: 1, make: day('waiting'), shape: b => b.approve === false && b.reason === 'no slip' },
  { name: 'challan-standing', what: 'part of it back to the store', call: `flowStandBack("${NO}", "${K1}", 20, "rfd", "by tempo")`, act: ['stand', 'settleStanding', 'checkStanding'], writes: 1, make: stand('m'), shape: b => b.op === 'back' && b.qty === 20 && b.as === 'rfd' && b.note === 'by tempo' },
  { name: 'challan-standing', what: 'pieces back, printed', call: `flowStandBack("${NO}", "${K1}", 10, "printed", "")`, act: ['stand', 'settleStanding', 'checkStanding'], writes: 1, make: stand('pcs'), shape: b => b.qty === 10 && b.as === 'printed' },
  { name: 'challan-standing', what: 'used for another order', call: `flowStandUse("${NO}", "${K1}", "${K2}", 25, "same print")`, act: ['stand', 'settleStanding', 'checkStanding'], writes: 2, make: stand('m'), shape: b => b.op === 'use' && b.toKey === K2 && b.metres === 25 && b.reservedNo === 'RFD-202610-002' },
  { name: 'challan-standing', what: 'pieces used for another order', call: `flowStandUse("${NO}", "${K1}", "${K2}", 30, "")`, act: ['stand', 'settleStanding', 'checkStanding'], writes: 2, make: stand('pcs'), shape: b => b.pcs === 30 && b.print.kind === 'sku' },
  { name: 'challan-printer-move', what: 'asked for', call: 'flowShAsk(LN, TO)', act: ['move', 'printerMove', 'checkPrinterMove'], writes: 1, says: /waits for approval to Second Prints/, make: move(null), shape: b => b.op === 'ask' && b.to.code === 'P2' && b.pcs === 100 && b.metres === 50 && b.printerOnly === false },
  { name: 'challan-printer-move', what: 'asked again after a refusal, only the printer', call: 'flowShAsk(LN, TO, true)', act: ['move', 'printerMove', 'checkPrinterMove'], writes: 1, says: /waits for approval/, make: move(Object.assign({}, WAITS, { status: 'refused', why: 'no' })), shape: b => b.printerOnly === true },
  { name: 'challan-printer-move', what: 'refused', call: `flowPrnRefuse("${K1}", "blocks are ready")`, act: ['move', 'printerMove', 'checkPrinterMove'], writes: 1, make: move(WAITS), shape: b => b.op === 'refuse' && b.why === 'blocks are ready' },
  { name: 'challan-printer-move', what: 'asked over a request that is being approved (a known difference: the page writes over it)', call: 'flowShAsk(LN, TO)', act: ['move', 'printerMove', 'checkPrinterMove'], writes: 1, says: /waits for approval/,
    make: move(Object.assign({}, WAITS, { status: 'approving', claimBy: 'x', claimAt: '2026-10-13T05:58:00.000Z' })), shape: () => true, differs: /being approved/ },
  { name: 'due-receive', what: 'without the printer\'s entry, on a challan', call: DUE, act: ['due', 'dueReceive', 'checkDueInput'], writes: 2, make: due(false), shape: b => b.noPrinterEntry.why === 'the printer has not entered it' && b.receipts.length === 1 && !('record' in b) },
  { name: 'due-receive', what: 'without the printer\'s entry, cloth that never went on a challan', call: DUE, act: ['due', 'dueReceive', 'checkDueInput'], writes: 1, make: due(true), shape: b => !!b.noPrinterEntry && b.record.items[K1] === 20 },
  { name: 'due-receive', what: 'cloth over the last challan, within 10% of the order', call: DUE.replace('": 20 }', '": 12 }'), act: ['due', 'dueReceive', 'checkDueInput'], writes: 2, make: overLast(false), shape: b => b.receipts[0].no === 'RFD-202610-002' && b.receipts[0].items[K1] === 12 },
  { name: 'due-receive', what: 'pieces an older challan was closed short of, taken in on the last one', call: DUE.replace('": 20 }', '": 60 }'), act: ['due', 'dueReceive', 'checkDueInput'], writes: 2, make: overLast(true), shape: b => b.receipts.length === 1 && b.receipts[0].items[K1] === 60 },
];

async function go(c, mode, act, during) {
  const m = c.make(), db = copy(dbOf(m.o)); let w = null;
  const answer = act && S.dry ? trial(act, db) : async () => ({ ok: true, dryRun: true, changes: [] });
  w = world(m.o, mode, async (b, u) => { if (during) during(w); return answer(b, u); });
  m.open(w); w.log.length = 0;
  w.press = async () => { try { return await w.run(c.call); } catch (e) { return 'THREW ' + (e.stack || e); } };
  if (c.twice) return w;
  const ret = await w.press();
  return Object.assign(w, { ret, left: JSON.stringify([ret, w.writes(), JSON.parse(w.run('JSON.stringify([FLOW.ch, FLOW.ppc, FLOW.dem, flowStandUse.no || "", flowRecordEarlier.no || ""])'))]) });
}
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && i >= b.length ? '' : `…${a.slice(Math.max(0, i - 60), i + 60)}… / …${b.slice(Math.max(0, i - 60), i + 60)}…`; };
const saved = (c, ret) => (c.says ? c.says.test(String(ret)) : ret === '');

(async () => {
  console.log('== the server\'s own code ==');
  await serverCode();
  for (const c of SAVES) {
    console.log(`== ${c.name}: ${c.what} ==`);
    const mod = S[c.act[0]], act = mod && mod[c.act[1]], check = mod && mod[c.act[2]];
    const plain = await go(c, 'none'), off = await go(c, 'off');
    ok('the page saves it', saved(c, plain.ret) && plain.writes().length === c.writes, JSON.stringify(plain.ret) + ' ' + JSON.stringify(plain.writes()).slice(0, 900));
    ok('check off: nothing asked, nothing kept, the same save', off.asks().length === 0 && !off.store.srvLog && off.left === plain.left, firstDiff(plain.left, off.left));
    for (const [mode, say] of [['server', 'the server answers'], ['refuses', 'the server refuses'], ['down', 'no connection'], ['silent', 'it never answers'], ['notdata', 'a web page comes back']]) {
      const w = await go(c, mode, act);
      ok(`check on, ${say}: the page's save is the same, asked once and before it`, w.left === plain.left && w.asks().length === 1 && !!w.log[0].ask && w.log[0].ask.endsWith('/erp/dry/' + c.name), firstDiff(plain.left, w.left) || JSON.stringify([w.log.map(x => x.ask || 'write'), w.found()]));
      if (mode !== 'server') { ok('…and what happened is noted', w.found().kind === (mode === 'refuses' ? 'differs' : 'none'), JSON.stringify(w.found())); continue; }
      if (!w.asks().length) continue;
      const body = copy(w.log[0].body), said = w.found(); delete body.idToken;
      ok('…the question holds what the person gave', c.shape(body), JSON.stringify(body));
      if (!act || !check || !S.dry) { leftOut('the server action\'s own check, and its writes beside the page\'s'); continue; }
      if (c.differs) { ok('…and that is noted as a difference', said.kind === 'differs' && c.differs.test([said.text].concat(said.first).join(' ')), JSON.stringify(said)); continue; }
      ok('…the server\'s own check takes it', check(body, TODAY) === '', check(body, TODAY));
      ok('…both sides write the same', said.kind === 'same' && !/not judged/.test(said.text), JSON.stringify(said));
    }
    for (const [mode, say] of [['mistake', 'a mistake in the question itself'], ['vendor', 'a vendor\'s sign-in']]) { const w = await go(c, mode, act); ok(`${say}: nothing asked, the same save`, w.left === plain.left && w.asks().length === 0, firstDiff(plain.left, w.left)); }
  }

  const of = (name, n) => SAVES.filter(c => c.name === name)[n || 0];
  console.log('== another figure on the server is found ==');
  for (const [c, spoil, re] of [
    [of('challan-record-earlier'), b => { b.pcs = 1100; }, /1200.*1100|600.*550/],
    [of('challan-close-short'), b => { b.why = 'lost'; }, /kept it.*lost/],
    [of('challan-date-decide'), b => { b.approve = false; b.reason = 'x'; }, /approved.*refused/],
    [of('challan-standing'), b => { b.qty = 19; }, /20.*19/],
    [of('challan-standing', 2), b => { b.qty = 24; }, /25.*24/],
    [of('challan-printer-move'), b => { b.metres = 45; }, /50.*45/],
    [of('due-receive'), b => { b.noPrinterEntry.why = 'other'; }, /not entered it.*other/]]) {
    const act = S[c.act[0]] && S[c.act[0]][c.act[1]]; if (!act || !S.dry) { leftOut(c.name); continue; }
    const w = await go(c, 'server', (who, b, d) => { spoil(b); return act(who, b, d); });
    ok(`${c.name}: ${c.what}`, saved(c, w.ret) && w.found().kind === 'differs' && re.test(w.found().first.join(' ')), JSON.stringify(w.found())); }

  console.log('== a save the page itself stops is never asked about ==');
  const NOBODY = { me: { admin: false } };
  for (const [say, c, re] of [
    ['record earlier, more than was made', { call: EARLY, make: early({ pcs: 1201 }) }, /at most 1,200/],
    ['record earlier, no printer planned', { call: EARLY, make: early({ pcs: 10 }, { ppc: { [K1]: plan({ qty: 1500, printer: null, fabric: { name: 'Cotton', perPc: 0.5, metres: 750 } }) } }) }, /no printer planned/],
    ['close short, no reason', { call: SAVE, make: short('  ') }, /Say why/],
    ['date, already decided', { call: `flowDateDecide("${NO}", "r1", true)`, make: day('refused') }, /Already decided/],
    ['date, refused without a reason', { call: `flowDateDecide("${NO}", "r1", false, "")`, make: day('waiting') }, /Type why/],
    ['date, no right', { call: `flowDateDecide("${NO}", "r1", true)`, make: day('waiting', NOBODY) }, /accounts head/],
    ['standing cloth, more than stands', { call: `flowStandBack("${NO}", "${K1}", 51, "rfd", "")`, make: stand('m') }, /at most the 50/],
    ['standing cloth, not an admin', { call: `flowStandUse("${NO}", "${K1}", "${K2}", 5, "")`, make: stand('m', NOBODY) }, /Only an admin/],
    ['change of printer, already waiting', { call: 'flowShAsk(LN, TO)', make: move(WAITS) }, /already waits/],
    ['change of printer, refused by somebody without the right', { call: `flowPrnRefuse("${K1}", "")`, make: move(WAITS, NOBODY) }, /Only Ravi/]]) {
    const w = await go(c, 'server'); ok(say, re.test(String(w.ret)) && !w.writes().length && !w.asks().length, JSON.stringify([w.ret, w.log.length])); }

  console.log('== what changed while the server was asked ==');
  const fresh = 'FLOW.ch = JSON.parse(JSON.stringify(FLOW.ch)); ';
  for (const [c, js] of [
    [of('challan-record-earlier'), `FLOW.ppc = { "${K1}": Object.assign({}, FLOW.ppc["${K1}"], { printer: { code: "P2", name: "Second Prints" } }) }`],
    [of('challan-close-short'), fresh + `FLOW.ch["${NO}"].receipts.r_them = { items: { "${K1}": 40 } }`],
    [of('challan-date-decide'), fresh + `FLOW.ch["${NO}"].receipts.r1.dateAsk.status = "refused"`],
    [of('challan-standing'), fresh + `FLOW.ch["${NO}"].moved["${K1}"].settles = { a: { qty: 40 } }`],
    [of('challan-standing', 2), `FLOW.ppc = Object.assign({}, FLOW.ppc, { "${K2}": Object.assign({}, FLOW.ppc["${K2}"], { printer: { code: "P2" } }) })`],
    [of('challan-printer-move'), `FLOW.dem = { "${K1}": { printerMove: { status: "waiting", by: "z" } } }`],
    [of('challan-printer-move', 2), `FLOW.dem = { "${K1}": { printerMove: { status: "done" } } }`]]) {
    const w = await go(c, 'server', null, x => x.run(js)); ok(`${c.name}, ${c.what}: nothing is written, and it says so`, /changed while it was being saved/.test(String(w.ret)) && w.writes().length === 0, JSON.stringify([w.ret, w.writes()])); }
  for (const c of [of('challan-record-earlier'), of('challan-close-short'), of('challan-standing'), of('challan-standing', 2)]) {
    const w = await go(c, 'server', null, x => x.run('PTD = { title: "another window" }'));
    ok(`${c.name}, ${c.what}: the window was closed or changed: nothing is written, and it says so`, /window was closed/.test(String(w.ret)) && w.writes().length === 0 && /window was closed/.test(w.E.flMsg.textContent), JSON.stringify([w.ret, w.writes()]));
    const u = await go(c, 'server', null, x => x.run(fresh + 'FLOW.ch["RFD-202610-099"] = { no: "RFD-202610-099", lines: [] }'));
    ok('…only another challan is new: it is saved', u.ret === '' && u.writes().length === c.writes, JSON.stringify(u.ret)); }

  { const c = of('due-receive'), other = 'PTD = { title: "another window" }', own = { ...c, make: () => { const m = c.make(), open = m.open; m.open = w => { open(w); w.run('PTD = { title: "its own" }'); }; return m; } };
    const w = await go(own, 'server', null, x => x.run(other));
    ok('due-receive: its window was closed: nothing is written, and it says so', /window was closed/.test(String(w.ret)) && w.writes().length === 0, JSON.stringify([w.ret, w.writes()]));
    const u = await go(c, 'server', null, x => x.run(other));
    ok('…from the printer\'s view, which has no window, it is saved whatever opens', u.ret === '' && u.writes().length === c.writes, JSON.stringify(u.ret)); }

  console.log('== the Review with two printers ==');
  for (const kind of ['run', 'vo']) {
    const c = { call: SAVE, make: CARD(kind) }, plain = await go(c, 'none'), chs = w => w.writes().filter(x => /^pt_flowChallans\//.test(x.cas || '')).length;
    ok(`${kind}: both challans are made`, plain.ret === '' && chs(plain) === 2, JSON.stringify([plain.ret, plain.writes()]).slice(0, 600));
    for (const mode of ['off', 'server', 'refuses', 'silent']) { const w = await go(c, mode); ok(`${kind}, ${mode}: the same save`, w.left === plain.left && w.asks().length === (mode === 'off' ? 0 : 2), firstDiff(plain.left, w.left) || String(w.asks().length)); }
    const one = await go(c, 'server', null, x => x.run('PTD = null'));
    ok(`${kind}: closed while the first printer is asked: the second gets nothing either, and it says so`, one.writes().length === 0 && one.asks().length === 1 && /nothing more was begun: no challan for Second Prints/.test(one.ret), JSON.stringify([one.ret, one.writes()]));
    const two = await go(c, 'server', null, x => { if (x.asks().length === 2) x.run('PTD = { title: "another window" }; FLOW_SH = { fresh: 1 }'); });
    ok(`${kind}: closed while the second is asked: the first stands and is said; the window and card opened since are left alone`, chs(two) === 1 && /Challan RFD-202610-001 to Block Company/.test(two.ret) && two.run('FLOW_SH && FLOW_SH.fresh') === 1, JSON.stringify([two.ret, chs(two)]));
    const said = [], back = await go(c, 'server', null, x => { said.push(x.run('DLG.alt.run()')); });
    ok(`${kind}: Go back waits while it is saving, and the save goes on`, /Saving/.test(String(await said[0])) && back.left === plain.left, JSON.stringify([await said[0], back.ret]));
    const free = await go({ ...c, call: 'DLG.alt.run()' }, 'server'); ok(`${kind}: Go back works when nothing is being saved`, free.ret === '' && !free.log.length, JSON.stringify(free.ret));
  }

  console.log('== pressed twice ==');
  for (const c of [of('challan-record-earlier'), of('challan-close-short'), of('challan-date-decide'), of('challan-standing'), of('challan-standing', 2), of('challan-printer-move'), of('challan-printer-move', 2)]) {
    const w = await go(Object.assign({}, c, { twice: true }), 'server'), two = await Promise.all([w.press(), w.press()]);
    ok(`${c.name}, ${c.what}: saved once, the second is told to wait`, saved(c, two[0]) && /still being saved/.test(two[1]) && w.writes().length === c.writes && w.asks().length === 1, JSON.stringify([two, w.log.length]));
    ok('…and the next one is not blocked', w.run('JSON.stringify(FLOW_SRV_BUSY)') === '{}'); }
  console.log(`\n${pass} passed, ${fail} failed${left ? `, ${left} not checked (this Node cannot read the server's .ts files)` : ''}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
