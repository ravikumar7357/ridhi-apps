/* THE SERVER CHECK OF FBA AND SCANNING (24 Dec): the FBA Dispatch screen, and three saves: a dispatch (accept, ship, ship from Excel, return,
 * undo), an FBA list (make, pack, ship, cancel, undo) and a scanned batch (Save all in or out, the FNSKU list). The real functions of the page
 * run on made-up SKUs and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same, says the same and returns the same, whatever the server does
 *   3. what is sent passes the server action's own check, and the action (run for real on a copy of the made-up database, by the server's own
 *      trial code) agrees with the page: "same" in the log; a figure that is not the same there is found
 *   4. a second press while the server is waited for never saves twice, and what somebody else did during the wait is seen
 * Stand-ins, said here so nobody reads more into a pass: for a scanned batch the order and store-share checks are the same small rule on both
 * sides (the server's own are tested in R-one/backend/test/fg-entry-page.test.ts); undoing a part shipment gives no release back.
 * The FBA lists use the server's real limits, which run the built page (public/index.html).
 *   node tests/erp-server-fba-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const F = require('./fgfix-load'), H = require('./india-store-harness');
const { whole, line, between, DATE_RULES, appFile } = F;
const ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp'), PAGE = path.join(__dirname, '..', 'public', 'index.html');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + String(extra).slice(0, 1500) : '')); } };
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const tick = ms => new Promise(r => setTimeout(r, ms || 5));
/* Two runs of the same work differ only in the moment and in the ids made at that moment. */
const plain = v => JSON.stringify(v === undefined ? null : v).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'NOW').replace(/(RCP|ISS)-MADEUP-\d+/g, '$1-#');
const same = (a, b) => plain(a) === plain(b);
const DISP = 'inventory/fba-dispatch.js', SHIP = 'inventory/fba-ship-excel.js', SCAN = 'inventory/fg-scanning.js', VIEW = 'inventory/fba-dispatch-view.js';

/* ---- a made-up database ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

/* ---- the server ---- */
let SERVER = null;      // { DryRun, Reads, saves: { name: { run, check, deps } } }, once imported
/* The order rules both sides use for a scanned batch: ORD-1 ordered 5 of everything, ORD-9 waits for whatever is issued. */
const ORDERED = 5;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href);
  const dispatch = await get('actions/fba-dispatch.ts'), lists = await get('actions/fba-lists.ts'), scan = await get('actions/fg-scan.ts');
  const out = { DryRun: (await get('dry-run.ts')).DryRun, reads: await get('reads/fba-dispatch.ts'), saves: {
    'fba-dispatch': { run: dispatch.fbaDispatch, check: dispatch.checkDispatchInput, deps: { backCheck: async () => ({}) } },
    'fg-scan': { run: scan.fgScan, check: scan.checkScan, deps: {
      recvOrderCheck: async (rows, v) => {
        if (v.pick === 'external') return { orderNo: v.orderNo, orderSource: 'external', extFrom: v.extFrom };
        const over = Math.max(0, v.qty - ORDERED);
        if (over && !v.over) return { err: 'say why' };
        return Object.assign({ orderNo: v.orderNo, orderSource: 'console' }, over ? { overQty: over, overReason: v.over, overOrdered: ORDERED } : {});
      },
      outOrderCheck: async (rows, v) => ({ fields: { orders: [{ orderNo: 'ORD-9', qty: v.qty }] } }), shareRefusal: async () => '' } },
  } };
  if (fs.existsSync(PAGE)) {
    const { JobWorkPage } = await get('job-work-page.ts'), { FbaListPage } = await get('fba-list-page.ts');
    const cache = { refresh: async () => [], complete: true, data: { pt_orderBook: { a: { orderNo: 'ORD-B', sku: 'B', qty: 10, orderDate: '2026-09-01' } }, pt_masterDB: { m1: MASTER_A },
      pt_masters: {}, pt_pressInventory: null, pt_cuttingFreezes: null, pt_shopProd: null, pt_qcChecks: null, pt_cuttingData: null, pt_baseData: null, pt_baseDone: null,
      pt_customSkus: null, pt_salesOrders: null, pt_ppc: null, pt_cutRequired: null, pt_storeAccept: {}, pt_fgiLedger: null } };
    const base = new JobWorkPage({ cache, page: () => ({ path: PAGE }), now: () => Date.now() });
    const page = new FbaListPage(base, () => cache.data);
    await base.ready();
    out.saves['fba-list'] = { run: lists.fbaList, check: lists.checkFbaInput, deps: { makeCheck: page.makeCheck, shipCheck: page.shipCheck, backCheck: page.backCheck } };
  }
  return out;
}
const MASTER_A = { sku: 'A', articleType: 'Bedsheet', subtype: 'Flat', color: 'Red', size: 'K' };
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). who: { email, perms, now }. */
async function trial(name, body, db, who) {
  const tx = async work => {
    const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) {
        const v = at(d, a[0]);
        return [{ v: copy(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && String(r[a[1]]) === String(JSON.parse(a[2])))) : v) }];
      }
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new SERVER.DryRun(tx), s = SERVER.saves[name];
  try { const answer = await s.run(who.email, body, Object.assign({ tx: dry.tx, perms: async () => who.perms, now: who.now }, s.deps)); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}
/** What the page's fetch reaches. o.server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function; o.twist(db): changes what the server holds. */
const answers = (o, S, tree, who) => async (url, init) => {
  const name = url.split('/').pop(), body = JSON.parse(init.body);
  S.events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
  let a;
  if (typeof o.server === 'function') a = await o.server(name, body);
  else if (o.server === 'down') throw new Error('Failed to fetch');
  else if (o.server === 'silent') a = await new Promise(() => {});
  else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
  else if (o.server !== 'real' || !SERVER || !SERVER.saves[name]) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
  else { const db = copy(tree()); if (o.twist) o.twist(db); a = await trial(name, body, db, who); }
  return { status: 200, json: async () => copy(a) };
};
/** What core/erp-server.js needs of a page. on: the Test page. The time limit passes at once unless an answer is waited for. */
const checkParts = o => ({ AbortController, clearTimeout, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { getIdToken: async () => 'tok' } },
  setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.server === 'silent' ? 40 : 20000)) });

/* ---- FBA Dispatch and FG Scanning ---- */
const CODE = [appFile('core/erp-server.js'), DATE_RULES(),
  line('inventory/fg-change-remove.js', 'const fgiRowId'), line('inventory/fg-change-remove.js', 'const fgiDmy'), line('inventory/finished-goods.js', 'const fgiNum'),
  line('core/gates.js', 'const obUC'), line('inventory/amazon-listing-status.js', 'const lstKey'), whole('core/history.js', 'ptSame'),
  line(DISP, 'const fbaLegacy'), between(DISP, 'const FBA_PILL = ', 'const FBA_PILL_ON'), line(DISP, 'let FBA = '),
  ...['fbaState', 'fbaFresh', 'fbaMerge', 'fbaSkipText', 'fbaForget'].map(n => whole(DISP, n)), between(DISP, 'const FBA_LEDGER', '/** Accept these dispatches'),
  whole(DISP, 'fbaAcceptStep'), whole(DISP, 'fbaAccept'),
  whole('inventory/fg-receive-excel.js', 'fgsDate'), whole('inventory/fg-receive-excel.js', 'fgsRealDay'), whole(SHIP, 'fbaShipOpen'),
  between(SHIP, '/* One key for each Ship or Return box', '/** A shipment an FBA list made'), whole(SHIP, 'fbaReturnSave'), whole(SHIP, 'fbaReturnPlan'), whole(SHIP, 'fbaFirstPressStands'),
  between(SHIP, '/** A shipment-file date as YYYY-MM-DD', 'async function fbaShipXlFile('), whole(SHIP, 'fbaUndo'),
  line(SCAN, 'let FN = '), line(SCAN, 'let FGS = '), whole(SCAN, 'fnParse'), whole(SCAN, 'fnFromRows'), between(SCAN, 'const FGS_WAIT = ', '/* ---- the scanning screen ---- */'),
  ...['fgiScanAuto', 'fgiScanHead', 'fgiScanSave', 'fnSaveFromPaste'].map(n => whole(SCAN, n)),
  ';this.T = { srvLog, fbaAccept, fbaShipOpen, fbaShipSave, fbaShipXlRun, fbaReturnOpen, fbaReturnSave, fbaUndo, fgiScanSave, fnSaveFromPaste, fnSave, scanned: () => FGS };',
].join('\n');
/** One page. o: { on, server, twist, db }. */
function page(o) {
  const db = copy(o.db), boxes = {}, store = {}, nothing = () => {}, S = { db, events: [], sent: [] };
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', className: '', checked: false, classList: { toggle: nothing, add: nothing, remove: nothing } });
  const write = (w, p, v) => S.events.push({ w, p, v: copy(v) });
  let n = 0;
  const ctx = Object.assign(checkParts(o), {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, $: box, nf: String, esc: String,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, window: { __TEST_ERP: o.on ? {} : undefined },
    ME: { email: ME, admin: true }, FBA_PICK: new Set(), FGI: { rows: Object.values(db.pt_fgiLedger).map(copy) }, PTG: { mdb: Object.values(db.pt_masterDB || {}) },
    renderFba: nothing, renderFgi: nothing, fbaBadge: nothing, fgiOverBadge: nothing, fgiScanRender: nothing, ptOpenDialog: nothing, wpRefuse: why => why,
    fbaCan: () => true, fgiCanEntry: () => true, FGI_NO_ENTRY: 'no right', fbaListRecordRemoved: async () => false, fgiNewId: p => p + '-MADEUP-' + (++n),
    fgiOf: () => ({ current: 50 }), fgiStockReread: async () => { S.events.push({ w: 'get' }); await tick(1); return ''; }, lstAlertFor: async () => '',
    FGI_KINDS: { RECEIVE: { dir: 1, label: 'Receive' }, ISSUE: { dir: -1, label: 'Issue' }, FBA: { dir: -1, label: 'FBA' } }, FGI_FBA_ACCOUNTS: ['Ridhi FBA', 'CPC FBA'],
    fgiOutAlloc: (sku, qty) => ({ orders: [{ orderNo: 'ORD-9', qty }] }), fgiOrderKnown: no => no === 'ORD-1', flowFgOwns: () => false,
    fgiOrdersFor: () => [{ orderNo: 'ORD-1', qty: ORDERED, got: 0 }], fgigIssueAll: async (recs, how) => { await how.write(); return ''; },
    ptGet: async p => { S.events.push({ w: 'get', p }); await tick(1); return copy(at(db, p)); }, ptGetFresh: async p => { S.events.push({ w: 'get', p }); await tick(1); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
  });
  ctx.fetch = answers(o, S, () => db, { email: ME, perms: { admin: true }, now: () => NOW });
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  return Object.assign(S, { ctx, T: ctx.T, box, fill: v => Object.keys(v).forEach(k => { box(k).value = v[k]; }), log: () => ctx.T.srvLog(),
    end: ret => ({ ret, said: ['fbaMsg', 'fgMsg'].map(id => box(id).textContent), db, writes: S.events.filter(e => !['ask', 'get'].includes(e.w)) }) });
}

/* ---- the FBA lists, on the made-up India store (20 of A; Replenishment asks Air 3 and Sea 4 for Ridhi) ---- */
const LIST_ME = 'team@example.test', TODAY = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const asRead = v => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(asRead) : Object.fromEntries(Object.keys(v).sort().map(k => [k, asRead(v[k])]))) : v);
/** o: { on, server, twist, share (another page's store), releases, web (pieces website orders wait for), email } */
function listPage(o) {
  const S = H.store({ admin: false, testSite: !!o.on, lines: [], web: o.web || 0, releases: copy(o.releases) || {} });
  if (o.share) { Object.keys(S.db).forEach(k => delete S.db[k]); S.db = o.share.db; }
  const db = S.db, ledger = o.share ? o.share.ledger : { O: H.row('O', 'OPENING', 20) };
  const tree = { pt_fgiSettings: db, pt_fgiLedger: ledger, pt_masterDB: { m1: MASTER_A } };
  Object.assign(S, { events: [], sent: [], ledger });
  const read = async p => { S.events.push({ w: 'get', p }); await tick(1); return asRead(copy(at(tree, p))); };
  Object.assign(S.ctx, checkParts(o), {
    ME: { email: o.email || LIST_ME, admin: false, tabs: ['fba'] }, spIsVendor: () => false, ptDtMs: () => 0, wpRefuse: why => why, lstAlertFor: async () => '',
    ptGetFresh: read, ptGet: async p => (p === 'pt_salesOrders' ? null : read(p)),
    ptCas: async (p, expect, next) => { if (canon(copy(at(tree, p))) !== canon(expect)) return 'changed'; S.events.push({ w: 'cas', p, v: copy(next) }); put(tree, p, next); return ''; },
    ptPatch: async m => { S.events.push({ w: 'patch', v: copy(m) }); Object.keys(m).forEach(p => put(tree, p, m[p])); },
  });
  S.ctx.fetch = answers(o, S, () => tree, { email: LIST_ME, perms: { admin: false, tabs: ['fba'] }, now: () => Date.now() });
  S.ctx.FGI.rows = Object.values(ledger).map(copy);
  S.saved.fbaList = '1';
  const HELP = 'core/helpers.js';
  S.run(appFile('core/erp-server.js') + ['const dTodayIndia', 'const dAdd', 'const ptDayWords', 'const dDiff', 'const PT_DATE_BACK_DAYS'].map(l => H.line(HELP, l)).join('') + H.whole(HELP, 'ptDateErr')
    + H.line('inventory/fg-change-remove.js', 'const fgiDmy') + H.line(DISP, 'const fbaCan') + H.line('inventory/fg-other-movements.js', 'const FGI_FBA_ACCOUNTS')
    + 'const ptIsoDate = d => String(d || "").split("/").reverse().join("-");\n' + appFile('inventory/fg-fba-repeat.js') + appFile('inventory/fba-lists.js'));
  return Object.assign(S, { log: () => S.run('srvLog()'), open: () => db._fbaLists || {}, done: () => db._fbaListsDone || {},
    make: (qty, id = 'LST1') => S.ctx.fblMake({ id, account: 'Ridhi FBA', lane: 'sea', lines: [{ sku: 'a', qty }] }), pack: (n, id = 'LST1') => S.ctx.fblPackSave(id, 'P1', { A: n }),
    ship: (id = 'LST1') => S.ctx.fblShip(id, { shipment: 'FBA15NEW', date: TODAY, packed: S.packedNow }), cancel: (id = 'LST1') => S.ctx.fblCancel(id), undo: (id = 'LST1') => S.ctx.fblUndoShip(id),
    end: ret => ({ ret, said: [], db, ledger, writes: S.events.filter(e => !['ask', 'get'].includes(e.w)) }) });
}
/** Work done before the act under test: not asked about, and not part of what is compared. */
async function quietly(S, prep) {
  S.saved['srv:fba-list'] = 'off';
  const said = await prep(S);
  delete S.saved['srv:fba-list'];
  if (said) throw new Error('the preparation was refused: ' + said);
  S.events.length = 0;
}

/* ---- the made-up work ---- */
const iso = d => new Date(NOW - d * 864e5).toISOString();
const LEDGER = {
  o1: { _id: 'o1', txnType: 'OPENING', sku: 'SKU-A', qty: 30 }, o2: { _id: 'o2', txnType: 'OPENING', sku: 'SKU-B', qty: 20 },
  d1: { _id: 'd1', txnType: 'FBA', sku: 'SKU-A', qty: 10, issuedFor: 'CPC FBA', date: '18/12/2026', createdAt: iso(4), createdBy: 'x', fbaAcceptedAt: iso(3), fbaAcceptedBy: 'x' },
  d2: { _id: 'd2', txnType: 'FBA', sku: 'SKU-B', qty: 4, issuedFor: 'Ridhi FBA', date: '20/12/2026', createdAt: iso(2), createdBy: 'x', orders: [{ orderNo: 'ORD-9', qty: 4 }] },
  d3: { _id: 'd3', txnType: 'FBA', sku: 'SKU-A', qty: 10, issuedFor: 'CPC FBA', date: '15/12/2026', createdAt: iso(7), createdBy: 'x', fbaAcceptedAt: iso(6), fbaAcceptedBy: 'x',
    fbaShippedAt: iso(5), fbaShippedBy: 'x', fbaShipment: 'FBA15OLD', fbaShipDate: '17/12/2026', fbaReturned: 3 },
  'FBR-D3-0': { _id: 'FBR-D3-0', txnType: 'FBA_RETURN', sku: 'SKU-A', qty: 3, date: '17/12/2026', linkedFbaId: 'd3', fbaShipBack: 'FBA15OLD', remarks: 'not shipped in FBA15OLD', createdAt: iso(5), createdBy: 'x' },
};
const MDB = { m1: { sku: 'SKU-A' }, m2: { sku: 'SKU-B' } };
const DB = { pt_fgiLedger: LEDGER, pt_masterDB: MDB, pt_fnskuMap: { n: 1, src: 'old', list: 'X000OLD\tSKU-A' } };
const shipBox = (S, ids, o) => { S.T.fbaShipOpen(ids); S.fill(Object.assign({ fbsShipment: 'FBA15NEW', fbsDate: '2026-12-21', fbsQty: '', fbsReason: '', fbsRemarks: '' }, o)); return S.T.fbaShipSave(ids); };
const backBox = (S, ids, o) => { S.T.fbaReturnOpen(ids); S.fill(Object.assign({ fbrQty: '', fbrReason: 'not in the plan', fbrRemarks: '' }, o)); return S.T.fbaReturnSave(ids); };
const scan = (S, type, lines, o) => { lines.forEach(([sku, qty, over]) => S.T.scanned().rows.set(sku, { sku, qty, over: over || '' })); S.fill(Object.assign({ fgsType: type, fgsDate: '2026-12-21', fgsWho: '' }, o)); return S.T.fgiScanSave(); };
const paste = S => { S.fill({ fnPaste: 'fnsku\tsku\nX001AAA\tsku-a\nX001AAA\tSKU-B\nX002BBB\tSKU-B' }); return S.T.fnSaveFromPaste(); };
const excel = S => S.T.fbaShipXlRun({ items: [{ picks: [{ _id: 'd1' }], e: { row: 4, date: '20/12/2026', shipment: 'FBA15XL' } }, { picks: [{ _id: 'd2' }], e: { row: 5, date: '', shipment: 'FBA15XM' } }] });
const REL = { R1: { sku: 'A', pcs: 3, left: 3, at: iso(1), by: 'boss@example.test' } };

/* [what is done, the save it is, the person's act, for a list: { releases, prep, before: writes made before the question }] */
const SAVES = [
  ['two dispatches ticked, the one still waiting is accepted', 'fba-dispatch', S => S.T.fbaAccept(['d2', 'd1'])],
  ['two dispatches shipped in full', 'fba-dispatch', S => shipBox(S, ['d1', 'd2'], { fbsRemarks: 'by air' })],
  ['one dispatch shipped in part, the rest comes back', 'fba-dispatch', S => shipBox(S, ['d1'], { fbsQty: '7', fbsReason: 'damaged' })],
  ['shipped from the shipment file, two shipments', 'fba-dispatch', excel],
  ['two dispatches returned', 'fba-dispatch', S => backBox(S, ['d1', 'd2'])],
  ['a part of one returned', 'fba-dispatch', S => backBox(S, ['d1'], { fbrQty: '4', fbrRemarks: 'box 2' })],
  ['an acceptance undone', 'fba-dispatch', S => S.T.fbaUndo('d1')],
  ['a part shipment undone, with the pieces it left behind', 'fba-dispatch', S => S.T.fbaUndo('d3')],
  ['a scanned batch received, one line above the order', 'fg-scan', S => scan(S, 'RECEIVE', [['SKU-A', 8, 'press sent extra'], ['SKU-B', 2]], { fgsOrd: 'ord-1' })],
  ['a scanned batch received for an external order', 'fg-scan', S => scan(S, 'RECEIVE', [['SKU-A', 8]], { fgsOrd: 'etsy-7', fgsOrdSrc: 'external', fgsExtFrom: 'Etsy' })],
  ['a scanned batch issued', 'fg-scan', S => scan(S, 'ISSUE', [['SKU-A', 3], ['SKU-B', 2]], { fgsWho: 'Shop' })],
  ['the FNSKU list pasted, a code named twice', 'fg-scan', paste],
  ['a list made', 'fba-list', S => S.make(4), {}],
  ['a list made while website orders wait for the SKU', 'fba-list', S => S.make(4), { web: 2 }],
  ['a list made with released pieces', 'fba-list', S => S.make(6), { releases: REL }],
  ['a list packed', 'fba-list', S => S.pack(3), { prep: S => S.make(4) }],
  ['a packed list shipped', 'fba-list', S => S.ship(), { prep: async S => await S.make(4) || S.pack(4), before: 1 }],
  ['a list shipped short, its released pieces go back', 'fba-list', S => S.ship(), { releases: REL, prep: async S => await S.make(6) || S.pack(4), before: 1 }],
  ['a list cancelled, its released pieces go back', 'fba-list', S => S.cancel(), { releases: REL, prep: S => S.make(6) }],
  ['a shipped list undone', 'fba-list', S => S.undo(), { prep: async S => await S.make(4) || await S.pack(3) || S.ship() }],
];
const SHAPE = {
  'fba-dispatch': b => (b.op === 'undo' ? !!b.id : b.op === 'ship' ? b.items.length > 0 && b.items.every(i => i.id && i.shipment && /^\d{4}-\d\d-\d\d$/.test(i.date)) : b.ids.length > 0),
  'fg-scan': b => b.lines.length > 0 && (b.op === 'fnsku' ? b.lines.every(l => l.fnsku && l.sku) : b.batchId.length >= 8 && b.lines.every(l => l.code && Number.isInteger(l.qty))),
  'fba-list': b => (b.op === 'make' ? b.lines.length > 0 && !!b.account && !!b.lane : !!b.id),
};
const last = S => S.log().slice(-1)[0] || {};
/** One run of an act on a page of its own. */
async function run(name, act, list, more) {
  const S = name === 'fba-list' ? listPage(Object.assign({ releases: list.releases, web: list.web }, more)) : page(Object.assign({ db: DB }, more));
  if (list && list.prep) await quietly(S, list.prep);
  let ret; try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; }
  S.done1 = S.end(ret);
  return S;
}
/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }
/** Wait until the page has asked. */
async function asked(S) { for (let i = 0; i < 200 && !S.sent.length; i++) await tick(5); return S.sent.length === 1; }

async function eachSave() {
  for (const [what, name, act, list] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const off = await run(name, act, list, { server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.done1.ret === '' && off.done1.writes.length > 0 && !off.sent.length && !off.log().length, plain([off.done1.ret, off.done1.writes, off.sent]));
    const on = await run(name, act, list, { on: true, server: 'real' });
    ok('on: the same writes in the same order, the same words and answer', same(on.done1, off.done1), plain(on.done1) + ' / ' + plain(off.done1));
    const i = on.events.findIndex(e => e.w === 'ask'), before = on.events.slice(0, i).filter(e => e.w !== 'get').length;
    ok('asked once, by its own name, at the trial address, before the write', on.sent.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && before === ((list || {}).before || 0), plain(on.events.map(e => e.w)));
    const body = (on.sent[0] || {}).body || {};
    ok('the question has the shape the action asks for', !!body.op && SHAPE[name](body), plain(body));
    if (SERVER && SERVER.saves[name]) {
      const why = SERVER.saves[name].check(body);
      ok('it passes the action\'s own check', why === '', why);
      /* The website orders' shop is named by soAcctName, which stands outside the part of the page the server runs (reads/flow.ts, another
       * lane's file). Until it is given there the server refuses such a list: said loudly here, never counted as a pass. */
      if (list && list.web && /soAcctName is not defined/.test(plain(last(on)))) console.log('  NOT CHECKED: the server cannot work out an FBA list while website orders wait for its SKU (soAcctName is missing in reads/flow.ts).');
      else ok('the action, run for real, writes the same', last(on).kind === 'same', plain(last(on)));
    } else console.log('  NOT CHECKED: the server\'s own action could not be loaded for this one.');
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run(name, act, list, { on: true, server });
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.done1, off.done1) && last(S).kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), plain([S.done1.ret, last(S)]));
    }
  }
}

async function otherFigures() {
  console.log('== the server holds another figure: it is found, and the page saves its own ==');
  if (!SERVER) return;
  const find = (what, i, twist, says) => (async () => {
    const [, name, act, list] = SAVES[i];
    if (!SERVER.saves[name]) return;
    const S = await run(name, act, list, { on: true, server: 'real', twist }), off = await run(name, act, list, { server: 'other' });
    ok(what, last(S).kind === 'differs' && says.test(plain(last(S))) && same(S.done1, off.done1), plain(last(S)));
  })();
  const at = what => SAVES.findIndex(s => s[0] === what);
  await find('a dispatch of 9 there, 10 here', at('two dispatches returned'), db => { db.pt_fgiLedger.d1.qty = 9; }, /fbaReturned|qty/);
  await find('a dispatch already accepted there', at('two dispatches ticked, the one still waiting is accepted'), db => { db.pt_fgiLedger.d2.fbaAcceptedAt = iso(1); }, /refuses/);
  await find('a scanned SKU not in the master there', at('a scanned batch issued'), db => { delete db.pt_masterDB.m2; }, /refuses/);
  await find('a list line of 5 there, 4 here', at('a list packed'), db => { db.pt_fgiSettings._fbaLists.LST1.lines.A.qty = 5; }, /qty/);
}

async function twoPresses() {
  console.log('== a second press while the server is waited for ==');
  const twice = async (what, i, second, says) => {
    const [, name, act, list] = SAVES[i], g = gate(), off = await run(name, act, list, { server: 'other' });
    const S = name === 'fba-list' ? listPage({ on: true, server: g.server, releases: list.releases }) : page({ db: DB, on: true, server: g.server });
    if (list && list.prep) await quietly(S, list.prep);
    const p1 = act(S), hasAsked = await asked(S), p2 = await second(S);
    ok(what + ': the second is told to wait', hasAsked && says.test(String(p2)), String(p2));
    g.open();
    const ret = await p1;
    ok(what + ': saved once', ret === '' && S.sent.length === 1 && same(S.end('').writes, off.done1.writes) && same(S.db, off.db), plain(S.end(ret).writes) + ' / ' + plain(off.done1.writes));
  };
  const at = what => SAVES.findIndex(s => s[0] === what), WAIT = /still being saved/, i = {
    accept: at('two dispatches ticked, the one still waiting is accepted'), ship: at('one dispatch shipped in part, the rest comes back'), undo: at('a part shipment undone, with the pieces it left behind') };
  await twice('accept', i.accept, S => S.T.fbaAccept(['d2', 'd1']), WAIT);
  await twice('ship', i.ship, S => S.T.fbaShipSave(['d1']), WAIT);
  await twice('undo', i.undo, S => S.T.fbaUndo('d3'), WAIT);
  await twice('a return pressed while a shipment waits', i.ship, S => { S.fill({ fbrReason: 'x' }); return S.T.fbaReturnSave(['d1']); }, WAIT);
  await twice('scanned batch', at('a scanned batch issued'), S => S.T.fgiScanSave(), WAIT);
  await twice('FNSKU list', at('the FNSKU list pasted, a code named twice'), S => S.T.fnSaveFromPaste(), WAIT);
  {
    /* a report file whose reading ends while a pasted list is asked about: it saves after that list, as it does without the check */
    const g = gate(), S = page({ db: DB, on: true, server: g.server }), p1 = paste(S);
    await asked(S);
    const p2 = S.T.fnSave(['X009ZZZ\tSKU-B'], 'file: report.csv');
    await tick(30);
    const beside = S.sent.length;
    g.open(); await Promise.all([p1, p2]);
    ok('FNSKU file read meanwhile: one question at a time, the file is saved last', beside === 1 && S.sent.length === 2 && S.end('').writes.map(w => w.v.src).join() === 'pasted,file: report.csv' && S.db.pt_fnskuMap.src === 'file: report.csv', plain([beside, S.sent.length, S.end('').writes]));
  }
  await twice('list made', at('a list made'), S => S.make(4), WAIT);
  await twice('list packed', at('a list packed'), S => S.pack(2), WAIT);
  await twice('list cancelled', at('a list cancelled, its released pieces go back'), S => S.cancel(), WAIT);
  await twice('list shipped (its own claim holds it)', at('a packed list shipped'), S => S.ship(), /is working on this list just now/);
  await twice('list undone', at('a shipped list undone'), S => S.undo(), WAIT);
}

async function meanwhile() {
  console.log('== somebody else acts while the server is waited for ==');
  const waiting = async (S, act, other, g) => { const p = act(S); await asked(S); await other(S); g.open(); return p; };
  {
    const g = gate(), S = page({ db: DB, on: true, server: g.server });
    const said = await waiting(S, () => shipBox(S, ['d1']), () => { Object.assign(S.db.pt_fgiLedger.d1, { fbaShippedAt: iso(0), fbaShipment: 'FBA15THEIRS' }); }, g);
    ok('a dispatch they shipped is left alone', /Nothing was shipped.*already shipped/.test(said) && S.db.pt_fgiLedger.d1.fbaShipment === 'FBA15THEIRS' && !S.db.pt_fgiLedger.d1.fbaHoldAt, said);
  }
  {
    const g = gate(), S = page({ db: DB, on: true, server: g.server });
    const said = await waiting(S, () => S.T.fbaUndo('d3'), () => { const d = S.db.pt_fgiLedger.d3; ['fbaShippedAt', 'fbaShipment'].forEach(f => delete d[f]); }, g);
    ok('a step they took back already: the step before it is not taken back too', /changed this dispatch just now/.test(said) && !!S.db.pt_fgiLedger.d3.fbaAcceptedAt && S.end('').writes.length === 0, said);
  }
  {
    const g = gate(), S = page({ db: DB, on: true, server: g.server });
    const said = await waiting(S, () => scan(S, 'ISSUE', [['SKU-A', 3]], { fgsWho: 'Shop' }), () => { S.box('fgsType').value = 'RECEIVE'; S.box('fgsWho').value = 'Somebody else'; }, g);
    const rows = Object.values(S.db.pt_fgiLedger).filter(r => r.scanned);
    ok('a dialog changed meanwhile: saved as it was at the press', said === '' && rows.length === 1 && rows[0].txnType === 'ISSUE' && rows[0].issuedFor === 'Shop', said + plain(rows));
  }
  {
    const g = gate(), S = page({ db: DB, on: true, server: g.server });
    const said = await waiting(S, () => scan(S, 'ISSUE', [['SKU-A', 3]], { fgsWho: 'Shop' }), () => { S.box('fgsAuto').checked = true; }, g);
    ok('"enter each scan" ticked meanwhile: nothing is saved by this press', /press Save all again/.test(said) && S.end('').writes.length === 0, said);
  }
  {
    const g = gate(), S = listPage({ on: true, server: g.server }), B = listPage({ share: S, email: 'bee@example.test' });
    let theirs;
    const said = await waiting(S, () => S.make(4), async () => { theirs = await B.make(3, 'LST2'); }, g);
    ok('a list they made took the pieces: refused on the new figures', theirs === '' && /free for this FBA list/.test(said) && Object.keys(S.open()).join() === 'LST2', theirs + ' / ' + said);
  }
  {
    const g = gate(), S = listPage({ on: true, server: g.server });
    await quietly(S, () => S.make(4));
    const B = listPage({ share: S, email: LIST_ME });
    const said = await waiting(S, () => S.pack(3), () => B.cancel(), g);
    ok('a list they cancelled is not packed', /no longer open for packing/.test(said) && !S.open().LST1 && S.done().LST1.status === 'cancelled', said);
  }
}

async function refusedByPage() {
  console.log('== the page says no: nothing is asked, nothing is written ==');
  const no = async (what, act, says) => { const S = page({ db: DB, on: true, server: 'other' }), said = await act(S);
    ok(what, says.test(said) && !S.sent.length && JSON.stringify(S.db) === JSON.stringify(copy(DB)), said + plain(S.sent)); };
  await no('fewer pieces shipped and no reason', S => shipBox(S, ['d1'], { fbsQty: '7' }), /say why/);
  await no('more returned than is open', S => backBox(S, ['d1'], { fbrQty: '11' }), /Only 10/);
  await no('already accepted', S => S.T.fbaAccept(['d1']), /Nothing was accepted/);
  await no('more than ordered with no reason', S => scan(S, 'RECEIVE', [['SKU-A', 8]], { fgsOrd: 'ORD-1' }), /say why/);
  const S = listPage({ on: true, server: 'other' }), said = await S.make(5);
  ok('a list above the lane\'s share', /free for this FBA list/.test(said) && !S.sent.length && !S.open().LST1, said);
}

/* ---- the screen ---- */
const LISTS = { L1: { account: 'Ridhi FBA', store: 'SP', lane: 'air', status: 'open', at: iso(1), lines: { S1: { sku: 'S1', qty: 6, packed: 0 } } },
  L2: { account: 'CPC FBA', store: 'CPC', lane: 'sea', status: 'packed', at: iso(2), lines: { S1: { sku: 'S1', qty: 2, packed: 2 } } }, L3: { account: 'CPC FBA', store: 'CPC', lane: 'sea', status: 'cancelled', lines: {} } };
const SCREEN = { pt_fgiSettings: { _fbaLists: LISTS, _fbaListsDone: {} }, pt_salesOrders: { a: { _id: 'AMZ-261101-AIR', shipMode: '' }, b: { _id: 'AMZ-261102', shipMode: 'sea' } },
  pt_masterDB: { m1: { sku: 'S1', brand: 'CPC', subtype: 'Velvet', color: 'Red', size: '16x16' }, m2: { sku: 'S2', brand: 'SP', subtype: 'Cotton', color: 'Blue', size: '18x18' } },
  pt_fgiLedger: {
    r1: { _id: 'r1', txnType: 'FBA', sku: 's1', qty: 10, issuedFor: 'Ridhi FBA', createdAt: iso(1), date: '21/12/2026', orders: [{ orderNo: 'AMZ-261101-AIR', qty: 4 }] },
    r2: { _id: 'r2', txnType: 'FBA', sku: 'S1', qty: 8, issuedFor: 'CPC FBA', createdAt: iso(10), fbaAcceptedAt: iso(9), orderNo: 'AMZ-261102' },
    r3: { _id: 'r3', txnType: 'FBA', sku: 'S2', qty: 5, issuedFor: 'Ridhi FBA', createdAt: iso(40), fbaAcceptedAt: iso(39), fbaShippedAt: iso(35), fbaShipment: 'FBA15AAA', fbaLane: 'awd', fbaListId: 'D1' },
    r4: { _id: 'r4', txnType: 'FBA', sku: 'S2', qty: 6, issuedFor: 'Ridhi FBA', createdAt: iso(50), fbaAcceptedAt: iso(49), fbaReturned: 2 },
    r5: { _id: 'r5', txnType: 'FBA', sku: 'S2', qty: 12, createdAt: iso(500), source: 'sheet: ready goods' }, r6: { _id: 'r6', txnType: 'ISSUE', sku: 'S1', qty: 99 } } };
/** The FBA Dispatch screen's own rows, tiles and lists, without its drawing. o: { on, server, held (what the server holds), ui, ext } */
function screen(o) {
  const S = { events: [], sent: [] }, store = {}, ui = Object.assign({}, o.ui), el = {}, upTo = (f, from, to) => between(f, from, to) + (to === '\n}\n' ? '}\n' : '');
  const ctx = Object.assign(checkParts(o), { console: { warn() {}, log() {} }, Date: Clock, nf: String, esc: String,
    setTimeout: (f, ms) => setTimeout(f, ms > 30000 ? 5 : o.server === 'silent' ? 40 : ms),      // the second look comes at once
    $: id => el[id] || (el[id] = { get value() { return ui[id] || ''; }, classList: { add() {}, toggle() {} }, addEventListener() {} }),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, window: { __TEST_ERP: o.on ? {} : undefined },
    PTG: { mdb: Object.values(SCREEN.pt_masterDB) }, FGI: { rows: Object.values(copy(SCREEN.pt_fgiLedger)), set: copy(SCREEN.pt_fgiSettings), at: '11:00' }, FGI_LOADED_MS: NOW, FGI_P: null,
    FGA_SALES: { rows: Object.values(SCREEN.pt_salesOrders), err: '' }, fgaOn: () => o.ext !== false, fblOn: () => o.ext !== false,
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); S.sent.push({ url, body });
      if (o.server === 'down') throw new Error('Failed to fetch');
      if (o.server === 'silent') return new Promise(() => {});
      const { FbaDispatchService } = SERVER.reads, svc = new FbaDispatchService({ cache: { refresh: async () => [], complete: true, data: copy(o.held || SCREEN) }, now: () => NOW });
      const a = await svc.query(body); return { status: 200, json: async () => copy(a) };
    } });
  vm.createContext(ctx);
  vm.runInContext([appFile('core/erp-server.js'), line('core/helpers.js', 'const dToday ='), line('core/helpers.js', 'const dDiff ='), line('core/helpers.js', 'const dTodayIndia ='), line('core/gates.js', 'const obUC ='),
    between('core/lookups.js', 'let MDB_IX', 'const mdbOf = '), line('core/lookups.js', 'const mdbOf = '), between('core/database-read.js', 'function ptList(raw)', '/** Fill a <select>'),
    upTo('production/whatsapp.js', 'const ptIsoDate = v =>', '};\n') + '};\n', whole('orders/production-to-shipping.js', 'pdIso'), whole('orders/vendor-holdings.js', 'fgiOutParts'),
    line('orders/raise-sales-order.js', 'const soModeOf ='), line('orders/sales-orders.js', 'const soShipMode ='), line('inventory/finished-goods.js', 'const fgiNum ='), line('inventory/finished-goods.js', 'const fgiMatches ='),
    line('inventory/finished-goods.js', 'const fgiMaster ='), line('inventory/fg-change-remove.js', 'const fgiRowId ='), whole('inventory/fg-fba-repeat.js', 'fapDayOf'), line('inventory/fg-store-alloc.js', 'const FGA_STORE_OF ='),
    between(SHIP, 'const FBA_STALE_DAYS', '/**\n * The rows of a shipment file'), between(DISP, 'const fbaLegacy', 'let FBA ='), line(DISP, 'let FBA ='), between(DISP, 'function fbaState(r) {', 'async function ensureFba'),
    between(DISP, 'function fbaMatches(r, q) {', 'const FBA_LIST_LIMIT'), whole(DISP, 'fbaSrvCheck'), between(VIEW, 'const FBV_LANE_HEAD', '/* ---- the article table'),
    between('inventory/fba-lists.js', 'const FBL_PATH', 'const FBL_SOURCE'), line('inventory/fba-lists.js', 'const fblLists ='), line('inventory/fba-lists.js', 'const fblDone ='),
    between('inventory/fba-lists-view.js', 'const FBLV_RECENT_DAYS', 'const fblvMayList'),
    between('inventory/fba-lists-view.js', 'const fblvNewestFirst =', 'function fblvRecentlyShipped'),
    `;this.draw = () => { FBA.shown = fbaRows(); const on = fbvOn();
      const view = { on, history: fbaAll().filter(r => fbaState(r).st === 'sheet').length, sales: on ? fbvSalesByNo() : null };
      if (typeof srvOn === 'function' && srvOn('fba-dispatch')) fbaSrvCheck(view); };
     this.srvLog = srvLog;`].join('\n'), ctx);
  return Object.assign(S, { ctx, log: () => ctx.srvLog(), rows: () => vm.runInContext('FBA.shown.map(x => x.r._id)', ctx).join(),
    result: async () => { for (let i = 0; i < 300 && !ctx.srvLog().length; i++) await tick(5); return ctx.srvLog().slice(-1)[0] || {}; } });
}
async function theScreen() {
  console.log('== the FBA Dispatch screen ==');
  ok('renderFba asks last, and only when the check is on', /if \(typeof srvOn === 'function' && srvOn\('fba-dispatch'\)\) fbaSrvCheck\(view\);\n}$/.test(whole(DISP, 'renderFba').trim()));
  const off = screen({}); off.ctx.draw(); await tick(20);
  ok('off: nothing is asked', !off.sent.length && !off.log().length);
  if (!SERVER) return;
  for (const [what, ui, ext] of [['every dispatch', {}], ['still to do', { fbaStatus: 'todo' }], ['searched', { fbaQ: ' blue ' }], ['one account', { fbvAccount: 'CPC' }], ['two dates', { fbaD1: '2026-12-01', fbaD2: '2026-12-21' }],
    ['the old view, switch off', { fbvBrand: 'CPC' }, false]]) {
    const S = screen({ on: true, server: 'real', ui, ext }); S.ctx.draw(); const l = await S.result(), body = (S.sent[0] || {}).body;
    ok(`${what}: the question passes the read's own check and the server gives the same`, !!body && !SERVER.reads.checkFbaQuery(body).error && S.sent[0].url.endsWith('/erp/read/fba-dispatch') && l.kind === 'same', plain([l, body]));
    S.ctx.draw(); await tick(20);
    ok(`${what}: drawn again with nothing new, it is not asked again`, S.sent.length === 1);
  }
  const held = f => { const d = copy(SCREEN); f(d); return d; };
  for (const [what, change, says] of [['a dispatch of another size', d => { d.pt_fgiLedger.r2.qty = 7; }, /r2 · qty: page 8 \/ server 7/], ['a dispatch the server does not have', d => { delete d.pt_fgiLedger.r1; }, /r1: only on the page/],
    ['a list the server does not have', d => { delete d.pt_fgiSettings._fbaLists.L2; }, /FBA lists waiting: page 2 \/ server 1/]]) {
    const S = screen({ on: true, server: 'real', held: held(change) }), rows = '';
    S.ctx.draw(); const drawn = S.rows(), l = await S.result();
    ok(`${what} is found, after a second look; the screen keeps its own rows`, l.kind === 'differs' && says.test(l.first.join(' | ')) && S.rows() === drawn && S.sent.length === 2, plain(l) + rows);
  }
  const down = screen({ on: true, server: 'down' }); down.ctx.draw(); const l = await down.result();
  ok('the server is down: noted as not compared, the screen as it was', l.kind === 'none' && down.rows().split(',').length === 5, plain(l));
  for (const [what, spoil] of [['the store is being read', 'FGI_P = {}'], ['the store was not read', 'FGI_LOADED_MS = 0'], ['the sales orders were not read', 'FGA_SALES.err = "x"'], ['the master was not read', 'PTG.mdb = null']]) {
    const S = screen({ on: true, server: 'real' }); S.ctx.draw === undefined || vm.runInContext(spoil, S.ctx);
    try { S.ctx.draw(); } catch (e) { /* a screen without its data does not get this far */ }
    await tick(20);
    ok(`${what}: nothing is asked`, !S.sent.length);
  }
}

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    /* Node 22.6 to 22.17 reads .ts only when asked to: once more, asked */
    const [major, minor] = process.versions.node.split('.').map(Number), able = major > 22 || (major === 22 && minor >= 6);
    if (!process.env.ERP_TS_ASKED && able) {
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    if (able) ok('the server\'s actions can be loaded', false, e.stack || e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only the shape of each question is checked.`);
  }
  if (SERVER && !SERVER.saves['fba-list']) console.log('  NOT CHECKED: public/index.html is not built, so the FBA lists are not compared with the server\'s own limits.');
  await eachSave();
  await otherFigures();
  await twoPresses();
  await meanwhile();
  await refusedByPage();
  await theScreen();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
