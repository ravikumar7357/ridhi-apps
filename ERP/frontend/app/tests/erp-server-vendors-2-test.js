/* THE VENDOR SAVES LAID BESIDE THE R-ONE SERVER, SECOND PART (25 Dec): a vendor order changed, cancelled line by line, deleted, "Didn't arrive";
 * a vendor order request raised, rejected, taken back; a new vendor; the fabric SKUs added by hand. The page's real files run on made-up SKUs
 * and people. What must hold:
 *   1. with the check off (live ERP) nothing is asked, and the page writes what it writes without the check's file
 *   2. with it on the page writes exactly the same, says the same and returns the same, whatever the server does; the question goes first
 *   3. what is sent passes the action's own check, and the action, run for real on the same made-up database, agrees: "same"
 *   4. another figure is found; a second press while the server is waited for never saves twice; a record loaded again meanwhile is not overwritten
 *   node tests/erp-server-vendors-2-test.js      (Node 22.18+: it reads the server's .ts files) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v))), tick = ms => new Promise(r => setTimeout(r, ms || 5));

/* ---- the page's own code ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = a < 0 ? -1 : t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${a < 0 ? from : to}`); return t.slice(a, b) + '\n'; };
const line = (f, start) => cut(f, start, '\n'), fn = (f, name) => cut(f, '\nfunction ' + name + '(', '\n}\n') + '}\n';
const DB = 'core/database-read.js', PR = 'people-pay/printer-rates.js', FR = 'flow/flow-receive.js', FP = 'flow/flow-printorder.js', VPT = 'vendors/portal/vendor-portal.js', PIN = 'vendors/portal/phone-pin.js';
const CODE = [line('core/setup.js', 'const nf = '), line('core/setup.js', 'const esc = '), line('core/gates.js', 'const obUC = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'), line('orders/sales-orders.js', 'const soLines = '), line('people-pay/finance-hr.js', 'const hrN = '),
  cut('production/whatsapp.js', 'const ptIsoDate =', 'function bdEdit('), cut('masters/masters.js', 'let MST_ASKING = ', '/** The keys the page makes up'),
  cut(PR, 'const PR_SERVICES = [', '\n];') + '];\n', line(PR, 'const prSvc = '), cut(PR, 'const PR_SVC_ALIAS', 'const prSvcKey = '), line(PR, 'const prSvcKey = '), fn(PR, 'prLineServices'), cut(PR, 'const voIsFilling = ', '/** The filler an order line'),
  line('flow/flow-core.js', 'const flowVoIsFlow = '), line('flow/flow-ppc.js', 'const flowR2 ='), line(FP, 'const FLOW_RUF = '), fn(FP, 'flowVoPartKey'), fn('flow/flow-challan-guard.js', 'flowVoLineKeys'),
  line(FR, 'const flowChUnit = '), line(FR, 'const flowChSent = '), line(FR, 'let FLOW_CHX = '), line(FR, 'const flowChMoved = '), fn(FR, 'flowChRecv'), fn(FR, 'flowChIndex'),
  line(VPT, 'const vpEmailKey ='), line(VPT, 'const vpPhone ='), src('vendors/orders/place-vendor-order.js'), src('vendors/orders/vendor-orders.js'), src('vendors/orders/change-remove.js'), src('vendors/orders/accept-delivery.js'),
  src('vendors/orders/day-by-day.js'), src('vendors/orders/vendor-order-requests.js'), src('vendors/portal/vendor-master.js'), fn(PIN, 'vmNextKey'), cut(PIN, 'async function vmAddPrinter(', '\n}\n') + '}\n'].join('\n');
/* The two new names are not in the check's own list until the lead adds them (core/erp-server.js SRV_SAVES): here they are put in. */
const SERVER_JS = (t => { for (const n of ['vendor-order-edit', 'vendor-order-request']) if (!t.includes(`'${n}':`)) { const was = t; t = t.replace('const SRV_SAVES = Object.freeze({', `const SRV_SAVES = Object.freeze({\n  '${n}': 'made up here',`); if (t === was) throw new Error('SRV_SAVES was not found'); } return t; })(src('core/erp-server.js'));

/* ---- a made-up database, for the page and for the server ---- */
const parts = p => String(p).split('/').filter(Boolean), at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const NOW = Date.UTC(2026, 11, 25, 5, 30), ME = 'lead@example.test';
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const L = (lineId, sku, qty, more) => Object.assign({ lineId, kind: 'cut', sku, articleType: 'Tablecloth', color: 'Sage', size: '60x90', qty, deliveryDate: '2026-12-30', priority: 'P1', notes: '', dispatchedQty: 0 }, more);
const WORLD = {
  pt_masters: {
    vendor: { r0: { code: 'V1', desc: 'Made Up Prints', category: 'Printer', email: 'one@example.test', phone: '9000000001' }, r1: { code: 'V2', desc: 'Second Prints', category: 'Digital printer' }, r2: { code: 'V3', desc: 'Made Up Fillers', category: 'Filling' } },
    fabricSku: { 'HAND-1': { sku: 'HAND-1', brand: 'CPC', code: '9', colour: 'Sage', fabric: 'Sheeting 62', dir: '', side: '', imageUrl: '', note: 'first', addedBy: 'x@example.test', addedAt: '2026-12-01T00:00:00.000Z' } },
  },
  pt_salesOrders: { SO1: { status: 'approved', lines: [{ sku: 'CPC-01', qty: 100 }, { sku: 'CPC-02', qty: 60 }] }, SO2: { status: 'draft', lines: [{ sku: 'CPC-01', qty: 900 }] } },
  pt_vendorOrders: {
    V1: {
      vo1: { id: 'vo1', orderNo: 'VPO-1', vendorName: 'Made Up Prints', orderType: 'cut', status: 'Placed', service: 'Block print', demandSource: 'bulk', orderDate: '01/12/2026', notes: 'first', lines: [
        L('a', 'CPC-01', 48, { vendorQty: 30, dispatchedQty: 30, deliveries: [{ qty: 20, date: '05/12/2026', ok: { qty: 18, rej: 1, by: ME, at: '2026-12-06T10:00:00.000Z' } }, { qty: 12, date: '06/12/2026' }] }),
        L('b', 'CPC-02', 30), L('c', 'CPC-03', 9, { cancelled: true })] },
      vo2: { id: 'vo2', orderNo: 'VPO-2', vendorName: 'Made Up Prints', orderType: 'cut', status: 'Placed', orderDate: '02/12/2026', lines: [{ sku: 'CPC-02', qty: 5, flowPart: 'K1|body' }] },     // an old one: no line id, no kind, no service
    },
    V2: { vo3: { id: 'vo3', orderNo: 'VPO-3', orderType: 'running', status: 'Placed', service: 'Digital print', orderDate: '03/12/2026', lines: { x: { lineId: 'e', kind: 'running', fabricType: 'Cambric', color: 'Sage', printDirection: 'Horizontal', meters: 100 } } } },
    V3: { vo4: { id: 'vo4', orderNo: 'VPO-4', orderType: 'cut', status: 'Placed', orderDate: '04/12/2026', filler: 'Fibre', lines: [L('f', 'CPC-01', 7)] } },
  },
  pt_vendorOrderReqs: {
    q1: { id: 'q1', reqNo: 'VRQ-1', status: 'pending', vendorCode: 'V1', vendorName: 'Made Up Prints', service: 'Block print', orderType: 'cut', requestedBy: ME, requestedAt: '2026-12-20T05:00:00.000Z', lines: [L('a', 'CPC-01', 10)], log: [{ at: '2026-12-20T05:00:00.000Z', by: ME, what: 'Raised for Made Up Prints' }] },
    q2: { id: 'q2', reqNo: 'VRQ-2', status: 'rejected', vendorCode: 'V1', orderType: 'cut', requestedBy: ME, requestedAt: '2026-12-01T05:00:00.000Z', lines: [] },
  },
  pt_flowChallans: { c1: { no: 'RFD-1', lines: [{ key: 'K9', metres: 5 }] } },
};
const BUILT = ['BUILT-1'];                                                      // the fabric SKUs the catalogue makes by itself

/* ---- the server, run for real ---- */
const ACTIONS = { 'vendor-order-edit': ['vendorOrderEdit', 'checkVoe'], 'vendor-order-request': ['vendorOrderRequest', 'checkVrq'], 'vendor-master': ['vendorMaster', 'checkVm'], 'fabric-master': ['fabricMaster', 'checkFm'] };
let TS = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun };
  for (const [name, fns] of Object.entries(ACTIONS)) { const m = await get('actions/' + name + '.ts'); out[name] = fns.map(f => { if (typeof m[f] !== 'function') throw new Error(`${name}.ts does not have ${f}`); return m[f]; }); }
  return out;
}
async function trial(name, body, db) {
  const dry = new TS.DryRun(async work => { const d = copy(db); return work({ query: async (text, a) => {
    if (/core\.rt_get/.test(text)) return [{ v: copy(at(d, a[0])) }];
    if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
    if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
    throw new Error('the made-up database does not know: ' + text);
  } }); });
  try { const answer = await TS[name][0](ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW, builtSkus: async () => new Set(BUILT) }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}
/** The same trial with one thing changed: a figure in what it would write, or one place less. */
const spoiled = async (name, body, db) => { const a = await trial(name, body, db), c = (a.changes || []).filter(x => !/^pt_trash/.test(x.p))[0]; if (c && c.v && typeof c.v === 'object') c.v = Object.assign({}, c.v, { extraField: 'x' }); else a.changes = []; return a; };

/* ---- one page ---- */
/** o: { on, server: 'real' | 'down' | 'silent' | 'refuses' | 'spoiled' | a function, db (what the server and a fresh read see), boxes, sel, wait, harness, failWrite, me, vendor } */
function page(o) {
  const db = copy(o.db || WORLD), mine = copy(o.mine || WORLD), els = {}, events = [], store = {}, S = { db, events, sent: [], dlg: null };
  ['vendor-orders', 'vendor-order-requests', 'vendor-deliveries'].forEach(n => { store['srv:' + n] = 'off'; });     // the screens' own reads are in erp-server-vendors-test.js
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', title: '', style: {}, dataset: {}, disabled: false, checked: false, options: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null, appendChild() {}, insertBefore() {}, setAttribute() {}, addEventListener() {} });
  const box = id => els[id] || (els[id] = el());
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const sel = S.sel = Object.fromEntries(Object.entries(o.sel || {}).map(([k, v]) => [k, { value: String(v), disabled: false }]));
  const real = S.g = {
    $: box, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), console: { warn() {}, info() {}, log() {}, error() {} },
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || (o.server === 'silent' ? 30 : 1500))), setInterval: () => 0, document: { addEventListener() {}, querySelector: q => sel[q] || null, querySelectorAll: () => [], createElement: el, getElementById: () => null },
    window: { __TEST_ERP: o.on ? {} : undefined, addEventListener() {} }, AUDIT: { on: true }, auditId: () => 'made-up-id-1', auth: { currentUser: { getIdToken: async () => 'tok' } }, spIsVendor: () => !!o.vendor,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, lineHoldOn: () => !!o.hold,
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a; const mode = o.server || 'real', q = Object.assign({}, body); delete q.idToken;
      if (typeof mode === 'function') a = await mode(name, q, db);
      else if (mode === 'down') throw new Error('Failed to fetch');
      else if (mode === 'silent') a = await new Promise(() => {});
      else if (mode === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else a = await (mode === 'spoiled' ? spoiled : trial)(name, q, db);
      return { status: 200, json: async () => copy(a) };
    },
    ME: Object.assign({ email: ME, admin: true, tabs: [] }, o.me), mdbCanEdit: () => true, MDB_NO_EDIT: 'no right', prOn: () => false, ptHas: () => true, ptLack: () => false, ordLines: () => [], confirm: () => true, ptStamp: () => 'now', dToday: () => '2026-12-25',
    vlogCanAccept: () => !o.vendor && !!(real.ME.admin || real.ME.vlogAccept), VLOG_NO_ACCEPT: 'no right', FLOW_ON: true, FLOW: { ch: mine.pt_flowChallans }, SOX: { rows: Object.entries(mine.pt_salesOrders).map(([k, v]) => Object.assign({ _id: k }, v)) },
    PTG: { masters: mine.pt_masters, mdb: [], ob: [], busy: false, err: '', at: 1 }, fsRows: () => BUILT.map(sku => ({ sku })), FS_BRANDS: [], pkReadFile: async f => f.rows,
    ptGet: async p => copy(at(db, p)), ptGetFresh: async p => copy(at(db, p)), auditTrash: async (paths, why) => { events.push({ w: 'trash', p: paths, why }); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
    PTD: null, ptOpenDialog: c => { S.dlg = c; }, toast() {},          // PTD, the window that is open: set by the tests that close one
  };
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !(o.harness && /^(srv|SRV)/.test(k)))), get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''), set: (t, k, v) => { real[k] = v; return true; } });
  S.ev = new Function('G', 'with (G) {\n' + (o.harness ? '' : SERVER_JS) + '\n' + CODE + '\n;return s => eval(s);\n}')(G);
  const rows = []; Object.entries(mine.pt_vendorOrders).forEach(([code, list]) => Object.values(list).forEach(v => rows.push(Object.assign({ vendorCode: code }, v))));
  Object.assign(S.ev('VO'), { rows, map: {}, err: '', busy: false, pick: {} });
  Object.assign(S.ev('VRQ'), { rows: Object.entries(mine.pt_vendorOrderReqs).map(([k, v]) => Object.assign({ _key: k }, v)), busy: false, err: '' });
  Object.assign(S, { box, log: () => JSON.parse(store.srvLog || '[]'), writes: () => events.filter(e => e.w !== 'ask'), said: () => ['voMsg', 'vrqMsg', 'vlMsg', 'ptmMsg'].map(id => box(id).textContent),
    order: id => S.ev('VO').rows.find(x => x.id === id), dry: () => S.sent.filter(x => /\/erp\/dry\//.test(x.url)) });
  Object.entries(o.boxes || {}).forEach(([k, v]) => { box(k).value = v; });
  return S;
}

/* ---- the saves ---- */
const pick = (S, key, list) => { S.ev('VO').pick[key] = new Set(list); };
const dialog = (S, key, gone) => { S.ev(`VOE = { key: ${JSON.stringify(key)}, lines: null, cancel: new Set(${JSON.stringify(gone)}) }`); return S.ev('voEditSave')(); };
const del = (S, li, di) => ({ vendorCode: 'V1', id: 'vo1', li, di });
const raise = (S, more) => S.ev('vrqSubmit')(Object.assign({ code: 'V1', vend: S.g.PTG.masters.vendor.r0, service: 'Block print', kind: 'cut', channel: 'Amazon', filler: '', notes: 'soon', why: 'festival', lines: [L('n1', 'CPC-01', 6), L('n2', 'CPC-02', 4)] }, more));
const addSku = v => S => { S.ev('fsManualEdit')(''); return S.dlg.onSave(v); };
const NEWSKU = { sku: 'hand-2', brand: 'RBP', code: '12', colour: ' Olive ', fabric: 'Sheeting 72', dir: 'Vertical', side: 'Front', imageUrl: '', note: '' };
const SHEET = { name: 'made-up.xlsx', rows: [['Fabric SKUs'], ['SKU', 'Brand', 'Colour', 'Fabric', 'Print direction'], ['HAND-1', 'Ridhi', 'Navy', 'Cambric', 'H'], [], ['HAND-3', '', 'Sage', 'Sheeting 62', '']] };
const VENDOR = (more) => ({ boxes: Object.assign({ vmnCode: 'v7', vmnName: 'Seventh Prints', vmnPhone: '90000 00007', vmnEmail: 'Seven@Example.test', vmnCat: 'Printer' }, more) });
const ORD = 'vendor-order-edit', REQ = 'vendor-order-request';
const orders = S => { S.ev('VO').rows = S.ev('VO').rows.map(x => Object.assign({}, x)); }, reqs = S => { S.ev('VRQ').rows = S.ev('VRQ').rows.map(x => Object.assign({}, x)); }, lists = S => { S.g.PTG.masters = Object.assign({}, S.g.PTG.masters); };
/* [what is done, the save it is, the person's act, more of the page, how its list is loaded again meanwhile (null: a new record, nothing to undo)] */
const SAVES = [
  ['a ticked line is cancelled', ORD, S => { pick(S, 'V1/vo1', [1]); return S.ev('voCancelPicked')('V1/vo1', true); }, {}, orders],
  ['lines ticked and restored, one of them never cancelled', ORD, S => { pick(S, 'V1/vo1', [1, 2]); return S.ev('voCancelPicked')('V1/vo1', false); }, {}, orders],
  ['quantities typed on a card', ORD, S => S.ev('voSaveQty')('V1/vo1'), { sel: { '[data-voqty="V1/vo1"][data-i="0"]': 60, '[data-voqty="V1/vo1"][data-i="1"]': 30 } }, orders],
  ['metres on a running order, kept as an object of lines', ORD, S => S.ev('voSaveQty')('V2/vo3'), { sel: { '[data-voqty="V2/vo3"][data-i="0"]': 120.5 } }, orders],
  ['an old order whose line has no id', ORD, S => S.ev('voSaveQty')('V1/vo2'), { sel: { '[data-voqty="V1/vo2"][data-i="0"]': 4 } }, orders],
  ['the dialog: one line cancelled, one restored, a quantity and the notes', ORD, S => dialog(S, 'V1/vo1', [1]), { sel: { '[data-voe="0"]': 50, '[data-voe="1"]': 30 }, boxes: { ptf_notes: ' second ' } }, orders],
  ['the dialog of a filling order: its filler', ORD, S => dialog(S, 'V3/vo4', []), { sel: { '[data-voe="0"]': 8 }, boxes: { ptf_filler: 'Surgical Cotton' } }, orders],
  ['…and the filler cleared', ORD, S => dialog(S, 'V3/vo4', []), { sel: { '[data-voe="0"]': 7 } }, orders],
  ['a delivery never arrived, with a note', ORD, S => S.ev('vlNoWrite')(del(S, 0, 1), 'the gate saw nothing', false), {}, orders],
  ['…and it turned up', ORD, S => S.ev('vlNoWrite')(del(S, 0, 1), '', true), {}, orders],
  ['an order nothing moved on is deleted', ORD, S => S.ev('voDelete')('V1/vo2'), {}, null],
  ['a request is raised', REQ, S => raise(S), {}, null],
  ['a request to fill, for a vendor of another kind', REQ, S => raise(S, { code: 'V3', vend: S.g.PTG.masters.vendor.r2, service: 'Filling', filler: 'Fibre', channel: 'B2B' }), {}, null],
  ['a request with no channel (the quick Give)', REQ, S => raise(S, { channel: '', notes: '', why: '' }), {}, null],
  ['a request is rejected', REQ, S => S.ev('vrqReject')('q1', ' too many '), {}, reqs],
  ['a request is rejected, read fresh just before (line hold)', REQ, S => S.ev('vrqReject')('q1', 'no'), { hold: true }, reqs],
  ['a request is taken back', REQ, S => S.ev('vrqWithdraw')('q1'), {}, reqs],
  ['the list of vendors: one name and one phone changed', 'vendor-master', S => S.ev('vmSave')(), { sel: { '[data-vm="desc"][data-k="r1"]': 'Second Prints New', '[data-vm="phone"][data-k="r0"]': '90000 00009', '[data-vm="email"][data-k="r0"]': 'one@example.test' } }, null],
  ['a new printer', 'vendor-master', S => S.ev('vmAddPrinter')(), VENDOR(), S => { S.g.PTG.masters.vendor.r3 = { code: 'V8' }; }],
  ['a new filling firm with neither phone nor email', 'vendor-master', S => S.ev('vmAddPrinter')(), VENDOR({ vmnPhone: '', vmnEmail: '', vmnCat: 'Filling' }), S => { S.g.PTG.masters.vendor.r9 = { code: 'V7' }; }],
  ['a fabric SKU is added by hand', 'fabric-master', addSku(NEWSKU), {}, lists],
  ['an added fabric SKU is changed', 'fabric-master', S => { S.ev('fsManualEdit')('HAND-1'); return S.dlg.onSave(Object.assign({}, NEWSKU, { sku: 'HAND-1', brand: 'CPC', note: 'second' })); }, {}, lists],
  ['fabric SKUs from a sheet: one new, one changed', 'fabric-master', async S => { await S.ev('fsManualFile')(SHEET); return S.dlg.onSave(); }, {}, lists],
];
const doIt = async (S, act) => { let ret; try { ret = await act(S); } catch (e) { ret = 'stopped: ' + e.message; } return ret === undefined ? null : ret; };
const run = async (o, act) => { const S = page(o); S.ret = await doIt(S, act); S.end = { ret: S.ret, writes: S.writes(), said: S.said(), db: S.db }; return S; };
const gate = () => { let open; const wait = new Promise(r => { open = r; }); return { open, server: async (n, b, db) => { await wait; return trial(n, b, db); } }; };
const about = (S, name) => S.log().filter(x => x.name === name).slice(-1)[0] || {}, idle = S => S.ev('VO_ASKING') === false && S.ev('VM_ASKING') === false && S.ev('MST_ASKING') === false;

(async () => {
  try { TS = await loadServer(); } catch (e) { console.log('  FAIL the server\'s files could not be read (Node 22.18 or newer is needed): ' + e.message); process.exit(1); }

  for (const [what, name, act, o, again] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const off = await run(o, act), bare = await run(Object.assign({ harness: true }, o), act);
    ok('off: it is saved and nothing is asked', off.writes().length > 0 && !off.sent.length && !off.log().length && off.ret === '', JSON.stringify([off.ret, off.said(), off.sent.length]));
    ok('off: the same as without the check\'s file', same(bare.end, off.end), JSON.stringify([bare.ret, off.ret]));
    const on = await run(Object.assign({ on: true }, o), act), body = Object.assign({}, (on.dry()[0] || {}).body), said = about(on, name); delete body.idToken;
    ok('on: the same writes, words and answer', same(on.end, off.end), JSON.stringify([on.ret, on.said(), on.writes()]).slice(0, 600));
    ok('asked once, by its own name, at the trial address, before anything is written', on.dry().length === 1 && on.dry()[0].url.endsWith('/erp/dry/' + name) && on.events[0].w === 'ask', JSON.stringify(on.events.map(e => e.w)));
    ok('it passes the action\'s own check', !!on.dry().length && TS[name][1](body) === '', on.dry().length ? TS[name][1](body) : 'not asked');
    ok('the action, run for real, writes the same', said.kind === 'same', JSON.stringify(said));
    for (const [server, kind] of [['down', 'none'], ['silent', 'none'], ['refuses', 'differs'], ['spoiled', 'differs']]) {
      const S = await run(Object.assign({ on: true, server }, o), act);
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', spoiled: 'would write something else' }[server]}: the page saves the same, the log says ${kind}`, same(S.end, off.end) && about(S, name).kind === kind && idle(S), JSON.stringify([S.ret, about(S, name)]));
    }
    { const g = gate(), S = page(Object.assign({ on: true, server: g.server, wait: 5000 }, o)), a = doIt(S, act); await tick(10);
      const b = await doIt(S, act); g.open(); const r = await a;
      ok('pressed again meanwhile: told to wait, saved once', /still being saved/.test(String(b)) && r === '' && same(S.writes(), off.writes()) && S.dry().length === 1, JSON.stringify([r, b, S.writes().length])); }
    if (again) { const g = gate(), S = page(Object.assign({ on: true, server: g.server, wait: 5000 }, o)), a = doIt(S, act); await tick(10); again(S); g.open(); const r = await a;
      ok('its list was loaded again meanwhile: nothing is written, and it says so', !S.writes().length && /nothing was written/.test(String(r)) && idle(S), JSON.stringify([r, S.writes().length])); }
    for (const next of [null, { title: 'another window' }]) { const g = gate(), S = page(Object.assign({ on: true, server: g.server, wait: 5000 }, o)); S.g.PTD = { title: 'its own' }; const a = doIt(S, act); await tick(10); S.g.PTD = next; g.open(); const r = await a;
      ok(`its window was closed meanwhile${next ? ' and another one opened' : ''}: nothing is written, and it says so`, !S.writes().length && /window was closed/.test(String(r)) && idle(S), JSON.stringify([r, S.writes().length])); }
  }

  console.log('== an order that changed in the database ==');
  { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = doIt(S, x => x.ev('voDelete')('V1/vo2')); await tick(10);
    S.db.pt_vendorOrders.V1.vo2.vSent = { s1: { qty: 5 } }; g.open(); const r = await a;
    ok('the printer sent goods while the server was asked: the order is not deleted', /changed just now/.test(r) && !!S.db.pt_vendorOrders.V1.vo2 && !S.events.some(e => e.w === 'cas'), JSON.stringify(r)); }
  { const db = copy(WORLD); db.pt_vendorOrders.V1.vo1.lines[1].deliveries = [{ qty: 6, date: '24/12/2026' }];      // the printer recorded a round the page has not read
    const act = SAVES[5][2], o = SAVES[5][3], off = await run(Object.assign({}, o, { db }), act), on = await run(Object.assign({}, o, { on: true, db }), act);
    ok('the page writes its older copy as today; the server refuses, and that is what the log says', same(on.end, off.end) && on.ret === '' && about(on, ORD).kind === 'differs' && /6 already delivered/.test(about(on, ORD).text), JSON.stringify(about(on, ORD))); }
  for (const [what, set] of [['was accepted by somebody else', d => { d.ok = { qty: 12, by: 'gate@example.test', at: 'x' }; }], ['is another one now', d => { d.qty = 11; }]]) {
    const db = copy(WORLD); set(db.pt_vendorOrders.V1.vo1.lines[0].deliveries[1]); const S = await run({ on: true, db }, SAVES[8][2]);
    ok(`"Didn't arrive" on a delivery that ${what}: the server refuses, and that is what the log says`, S.ret === '' && about(S, ORD).kind === 'differs' && /changed by someone else/.test(about(S, ORD).text), JSON.stringify(about(S, ORD))); }
  { const S = await run({ on: true, mine: (d => { d.pt_flowChallans = null; return d; })(copy(WORLD)), db: (d => { d.pt_flowChallans.c1.lines[0].key = 'K1'; return d; })(copy(WORLD)) }, x => x.ev('voDelete')('V1/vo2'));
    ok('cloth went out on a challan this page has not read: the server refuses the delete', S.ret === '' && /RFD-1/.test(about(S, ORD).text), JSON.stringify(about(S, ORD))); }

  console.log('== nothing to compare: not asked ==');
  for (const [what, act, o, saves] of [
    ['a line with goods delivered cannot be cancelled', S => { pick(S, 'V1/vo1', [0]); return S.ev('voCancelPicked')('V1/vo1', true); }, {}, 0],
    ['no quantity changed', S => S.ev('voSaveQty')('V1/vo1'), { sel: { '[data-voqty="V1/vo1"][data-i="0"]': 48 } }, 0],
    ['over the printer cap', S => S.ev('voSaveQty')('V1/vo1'), { sel: { '[data-voqty="V1/vo1"][data-i="0"]': 500 } }, 0],
    ['an order with a delivery is not deleted', S => S.ev('voDelete')('V1/vo1'), {}, 0],
    ['not an admin', S => { pick(S, 'V1/vo1', [1]); return S.ev('voCancelPicked')('V1/vo1', true); }, { me: { admin: false } }, 0],
    ['no reason for a rejection', S => S.ev('vrqReject')('q1', ' '), {}, 0], ['a request that was answered', S => S.ev('vrqWithdraw')('q2'), {}, 0],
    ['a vendor code that is used', S => S.ev('vmAddPrinter')(), VENDOR({ vmnCode: 'V1' }), 0], ['a fabric SKU the catalogue builds', addSku(Object.assign({}, NEWSKU, { sku: 'BUILT-1' })), {}, 0],
    ['a vendor is signed in: a request', S => raise(S), { vendor: true }, 0],
    ['a test order of the Production flow, only in this page\'s list', S => { S.order('vo1').virtual = true; pick(S, 'V1/vo1', [1]); return S.ev('voCancelPicked')('V1/vo1', true); }, {}, 1],
  ]) { const S = await run(Object.assign({ on: true }, o), act); ok(what, !S.dry().length && S.writes().length === saves && (saves ? S.ret === '' : S.ret !== ''), JSON.stringify([S.ret, S.dry().length, S.writes().length])); }
  { const S = page({ on: true, vendor: true }); ok('under a vendor sign-in no name is ever on', !['vendor-orders', ORD, REQ, 'vendor-master', 'fabric-master'].some(n => S.ev('srvOn')(n))); }

  console.log('== a write that fails still says so, and nothing stays held ==');
  for (const i of [0, 2, 5, 8, 10, 11, 14, 18, 20]) { const [what, name, act, o] = SAVES[i], a = await run(Object.assign({ failWrite: true }, o), act), b = await run(Object.assign({ on: true, failWrite: true }, o), act);
    ok(`${name}, ${what}`, same([a.ret, a.said()], [b.ret, b.said()]) && /offline/.test(String(a.ret)) && idle(b), JSON.stringify([a.ret, b.ret])); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
