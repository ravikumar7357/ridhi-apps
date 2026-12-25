/* THE MASTER DATA LAID BESIDE THE R-ONE SERVER (24 Dec): two screens (Masters "In records", Cloth per piece) and the saves of the lists, SKU codes,
 * fabric master, master database, its import, the worked-out cloth, the custom-order SKUs and Change SKU. The page's real files run on
 * made-up SKUs and people. What must hold:
 *   1. with the check off (live ERP) nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same, says the same and returns the same, whatever the server does; the question goes first
 *   3. what is sent passes the server's own check, and the server's code, run for real on the same made-up database, agrees: "same"
 *   4. another figure is found; a second press while the server is waited for never saves twice; lists loaded again meanwhile: nothing is written
 *   node tests/erp-server-masters-test.js      (Node 22.18+: it reads the server's .ts files) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v))), tick = ms => new Promise(r => setTimeout(r, ms || 5));

/* ---- the page's own code ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${a < 0 ? from : to}`); return t.slice(a, b) + '\n'; };
const line = (f, start) => cut(f, start, '\n');
const fn = (f, name) => cut(f, '\nfunction ' + name + '(', '\n}\n') + '}\n';
const DB = 'core/database-read.js', LA = 'core/look-alike-skus.js', AC = 'inventory/accessories.js';
const CODE = [line('core/setup.js', 'const nf = '), line('core/setup.js', 'const esc = '), line('core/gates.js', 'const obUC = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'), line(DB, 'const ptNum = '), line(DB, 'const ptCi = '),
  line('core/helpers.js', 'function csvCell('), line('core/helpers.js', 'const colIdx = '), fn('replenishment/follow-ups.js', 'csvDelimiter'), fn('replenishment/follow-ups.js', 'parseCsv'),
  line('core/job-work-split.js', 'const BASE = '), line('core/job-work-split.js', 'const BASE_NODE = '), fn('core/job-work-split.js', 'baseRoutePath'), fn('core/job-work-split.js', 'baseRouteUpdates'),
  cut('core/lookups.js', 'let MDB_IX = ', '/** A PILLOW INSERT'), fn(LA, 'validateAgainstMasters'), fn(LA, 'cutFabrics'), line('production/job-work-entry.js', 'const ptNorm = '),
  line(AC, 'const ptIsRuffle = '), line(AC, 'const ptRuffleRules = '), cut(AC, 'const ptRufKey = ', ';\n') + ';\n',
  cut('inventory/store.js', 'const RECIPE_FIELDS = [', '/**\n * What the SKUs of one combination'), cut('vendors/orders/day-by-day.js', 'function voFabWidthM(', '/**\n * Square metres'),
  cut('vendors/printing/printed-on-what.js', 'const ptPrintKey = ', '/**\n * The cloth it is printed on'), cut('masters/cloth-per-piece.js', 'const PT_MARGIN_IN = ', '/** The panel. */'),
  src('masters/masters.js'), src('masters/masters-spreadsheet.js'), src('masters/sku-codes.js'), src('masters/fabric-master.js'), src('masters/master-database.js'),
  src('masters/master-database-edit.js'), src('masters/asin-from-amazon.js'), cut('orders/custom-order-skus.js', 'const CUST_RE = ', 'let _imgOwnMap = ')].join('\n');
const SERVER_JS = src('core/erp-server.js');

/* ---- a made-up database, for the page and for the server ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

const M = o => Object.assign({ brand: 'Ridhi', packOf: '1', fabric: 'Voil 92', manufacturer: '', cuttingRequired: true, consumption: 1.6, isZip: false, chainLength: null, zipQty: null, isRuffle: false, ruffleMeters: null, ruffleFabric: '',
  isPiping: false, pipingMeters: null, pipingFabric: '', packType: '', packMaterial: '', fillerFabricRequired: false, standardFillingQty: null, inventoryValuationPrice: null, imageUrl: '', asin: '', parentAsin: '', listingStatus: '',
  printMode: '', embThreadNo: '', isCustom: false }, o);
const WORLD = {
  pt_masters: {
    articleType: { r0: { code: 'TC', desc: 'Tablecloth' }, r1: { code: 'QLT', desc: 'Quilt' } },
    articleSubtype: { r0: { code: 'PT', desc: 'Plain Tablecloth', parentCode: 'TC' }, r1: { code: 'RQ', desc: 'Ruffle Quilt', parentCode: 'QLT' }, r2: { code: 'XX', desc: 'Orphan', parentCode: 'ZZ' } },
    colour: { r0: { code: 'SAGE', desc: 'Sage' }, r1: { code: 'RED', desc: 'Red' }, r2: { code: 'WHT', desc: 'White', noPrint: true }, r3: { code: 'OLD', desc: 'Old Rose', active: false } },
    size: { r0: { code: '60x60', desc: '60x60' }, r1: { code: '60x90', desc: '60x90' }, r2: { code: '60x120', desc: '60x120' } },
    fabricType: { r0: { code: 'V92', desc: 'Voil 92', widthIn: 92, greige: 'Greige Voil 95' }, r1: { code: 'C62', desc: 'Cotton 62' }, r2: { code: 'CNV', desc: 'Canvas', widthIn: 58 }, r3: { code: 'CAM', desc: 'Cambric' } },
    ruffleRule: [{ subtype: 'Ruffle Quilt', size: '60x90', fabric: 'Voil 92', meters: 0.5, by: 'x', at: '2026-12-01T00:00:00.000Z' }],
    printRule: [{ articleType: 'Quilt', subtype: 'Ruffle Quilt', fabric: 'Voil 92', panels: 2, by: 'x', at: '2026-12-01T00:00:00.000Z' }],
    skuCode: { skc_1: { article: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x60', base: 'RTC-6060' }, skc_2: { article: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x120', base: 'RTC-60120' } },
    recipe: { rec_1: { articleType: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x120', fabric: 'Cotton 62', consumption: '3.1', packOf: '1', cuttingRequired: 'yes' } },
    greigeRfd: { g01: { order: 1, rfd: 'RFD Voil', greige: 'Greige Voil 95', gw: 95, rw: 92, fabrics: ['Voil 92'] } },
    vendorBook: { v01: { order: 1, name: 'Made Up Mills', type: 'greige', city: 'Jaipur' } },
  },
  pt_masterDB: {
    m1: M({ sku: 'RTC327-6060', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', asin: 'B0TESTAAA1', printMode: 'running', embThreadNo: 'T-9' }),
    m2: M({ sku: 'RQ327-6090', articleType: 'Quilt', subtype: 'Ruffle Quilt', color: 'Sage', size: '60x90', isRuffle: 'yes', ruffleMeters: 0.5, ruffleFabric: 'Voil 92' }),
    m3: M({ sku: 'RQ632-6090', articleType: 'Quilt', subtype: 'Ruffle Quilt', color: 'Red', size: '60x90', isRuffle: true, consumption: null }),
    m4: M({ sku: 'TC-CUST-260820-01', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Red', size: '60x120', brand: '' }),
    m5: M({ sku: 'TC-CUST-260820-02', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', brand: '' }),
    m6: M({ sku: 'FREE-1', articleType: 'Quilt', subtype: 'Ruffle Quilt', color: 'Red', size: 'one size' }),
  },
  pt_customSkus: { c1: M({ sku: 'SHOP-77', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Red', size: '60x60', isCustom: true, shopName: 'A cloth' }) },
  pt_baseData: { b1: { id: 'b1', sku: 'RTC327-6060', orderNo: 'ORD-1', articleType: 'Tablecloth', articleSubtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', issuePieces: 5, empType: 'Company Contractor' },
    b2: { id: 'b2', sku: 'TC-CUST-260820-02', orderNo: 'ORD-2', articleType: 'Tablecloth', articleSubtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', issuePieces: 3, empType: 'Company Contractor' },
    b3: { id: 'b3', sku: 'TC-CUST-260820-03', orderNo: 'ORD-3', articleType: 'Quilt', articleSubtype: 'Ruffle Quilt', color: 'White', size: '60x90', issuePieces: 2, empType: 'External Contractor' } },
  pt_baseDone: { _ver: { '2026-11-02': 5 }, '2026-11-02': { d1: { id: 'd1', sku: 'RTC327-6060', orderNo: 'ORD-1', articleType: 'Tablecloth', articleSubtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', issuePieces: 4 },
    d2: { id: 'd2', sku: 'TC-CUST-260820-02', orderNo: 'ORD-2', articleType: 'Tablecloth', articleSubtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', issuePieces: 1 } } },
  pt_cuttingData: { k1: { id: 'k1', sku: 'RTC327-6060', articleType: 'Tablecloth', color: 'Sage', size: '60x60', pieces: 9 } },
  pt_pressInventory: { p1: { id: 'p1', sku: 'TC-CUST-260820-01', color: 'Red', pieces: 2, orderNo: 'ORD-4' } },
  pt_orderBook: { o1: { id: 'o1', orderNo: 'ORD-1', sku: 'RTC327-6060', qty: 9 }, o2: { id: 'o2', orderNo: 'ORD-2', sku: 'TC-CUST-260820-02', qty: 4 } },
  pt_qcChecks: { q1: { sku: 'RTC327-6060', ok: 3 } },
  pt_salesOrders: { SO1: { lines: [{ sku: 'RTC327-6060', qty: 2 }, { sku: 'TC-CUST-260820-02', qty: 1 }] } },
  pt_skuPriority: { 'RTC327-6060': 3 },
};

/* ---- the server, run for real ---- */
const ACTIONS = { 'master-lists': ['masterLists', 'checkMasterLists'], 'sku-codes': ['skuCodes', 'checkSkc'], 'fabric-master': ['fabricMaster', 'checkFm'], 'master-database': ['masterDatabase', 'checkMdb'],
  'master-import': ['masterImport', 'checkMim'], 'asin-consumption': ['asinConsumption', 'checkAc'], 'custom-skus': ['customSkus', 'checkCsk'], 'sku-rename': ['skuRename', 'checkSku'] };
const READS = { 'masters-usage': ['checkMastersUsageQuery', 'mastersRegisters', 'buildMastersUsage'], 'cloth-per-piece': ['checkClothQuery', 'clothRegisters', 'buildClothPerPiece'] };
let TS = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun };
  for (const [dir, list] of [['actions', ACTIONS], ['reads', READS]]) for (const [name, fns] of Object.entries(list)) {
    const m = await get(dir + '/' + name + '.ts'); fns.forEach(f => { if (typeof m[f] !== 'function') throw new Error(`${name}.ts does not have ${f}`); });
    out[name] = fns.map(f => m[f]);
  }
  return out;
}
async function trial(name, body, db) {
  const tx = async work => { const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) { const v = at(d, a[0]);
        return [{ v: copy(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && String(r[a[1]]) === String(JSON.parse(a[2])))) : v) }]; }
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }); };
  const dry = new TS.DryRun(tx);
  try { const answer = await TS[name][0](ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}
function readAnswer(name, body, db) {
  const [check, regs, build] = TS[name], q = check(body); if (q.error) return { ok: false, code: 'refused', error: q.error };
  return Object.assign({ ok: true }, build(regs(copy(db)), q.q));
}
/** The same trial with one thing changed. */
const spoiled = async (name, body, db) => { const a = await trial(name, body, db), c = (a.changes || [])[0]; if (c && c.v && typeof c.v === 'object') c.v = Array.isArray(c.v) ? c.v.concat([{ made: 'up' }]) : Object.assign({}, c.v, { extraField: 'x' }); else if (c && c.v !== null) c.v = 987; else a.changes = []; return a; };

/* ---- one page ---- */
/** o: { on, server: 'real' | 'down' | 'silent' | 'refuses' | 'spoiled' | a function, db, boxes, wait, harness (erp-server.js is not there), failWrite } */
function page(o) {
  const db = copy(o.db || WORLD), els = {}, events = [], store = {}, S = { db, events, sent: [], dlg: null, loaded: true, worked: 0 };
  const el = () => { const on = {}; return { on, value: '', innerHTML: '', textContent: '', className: '', title: '', style: {}, dataset: {}, disabled: false, checked: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null, appendChild() {}, insertBefore() {}, setAttribute() {}, addEventListener: (k, f) => { (on[k] = on[k] || []).push(f); } }; };
  const box = id => els[id] || (els[id] = el());
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const listed = n => Object.keys(n || {}).map(k => Object.assign({ _key: k }, n[k])), done = db.pt_baseDone || {};
  const real = S.g = {
    $: box, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), console: { warn() {}, info() {}, log() {}, error() {} },
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || (o.server === 'silent' ? 30 : 1500))), setInterval: () => 0, document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: el, getElementById: () => null },
    window: { __TEST_ERP: o.on ? {} : undefined, addEventListener() {} }, AUDIT: { on: true }, auditId: () => 'made-up-id-1', auth: { currentUser: { getIdToken: async () => 'tok' } }, spIsVendor: () => false,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a; const mode = o.server || 'real', q = Object.assign({}, body); delete q.idToken;
      if (typeof mode === 'function') a = await mode(name, q, db);
      else if (mode === 'down') throw new Error('Failed to fetch');
      else if (mode === 'silent') a = await new Promise(() => {});
      else if (mode === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (READS[name]) a = readAnswer(name, q, db);
      else a = await (mode === 'spoiled' ? spoiled : trial)(name, q, db);
      return { status: 200, json: async () => copy(a) };
    },
    ME: { email: ME, admin: true }, ptCanEdit: () => true, PT_NO_EDIT: 'no right', mdbCanEdit: () => true, MDB_NO_EDIT: 'no right', prOn: () => false, ptHas: () => S.loaded, ptLack: () => false, ordLines: () => [], confirm: () => true, ptStamp: () => 'now',
    PTG: { masters: copy(db.pt_masters), mdb: [], ob: listed(db.pt_orderBook), press: listed(db.pt_pressInventory), busy: false, err: '', at: 1, recipeAt: NOW },
    PT: { mdb: null, base: Object.values(db.pt_baseData || {}).concat(...Object.keys(done).filter(k => k !== '_ver').map(k => Object.values(done[k]))).map(copy), cut: listed(db.pt_cuttingData), busy: {}, err: {}, at: {} },
    PTE: { custom: listed(db.pt_customSkus), priority: copy(db.pt_skuPriority) || {} }, QC: { checks: listed(db.pt_qcChecks), issue: [] }, FGI: { rows: [] }, ACC: { ledger: [] },
    SOX: { rows: Object.entries(db.pt_salesOrders || {}).map(([k, v]) => Object.assign({ _id: k }, copy(v))) }, VO: { rows: [] },
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); }, ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
    PTD: null, ptOpenDialog: c => { S.dlg = c; }, toast() {},          // PTD, the window that is open: set by the tests that close one
  };
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !(o.harness && /^(srv|SRV)/.test(k)))), get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''), set: (t, k, v) => { real[k] = v; return true; } });
  S.ev = new Function('G', 'with (G) {\n' + (o.harness ? '' : SERVER_JS) + '\n' + CODE + '\n;return s => eval(s);\n}')(G);
  S.ev('BASE').on = true; S.ev('BASE').where = new Map([['d1', '2026-11-02'], ['d2', '2026-11-02']]); S.ev('BASE').openIds = new Set(Object.keys(db.pt_baseData || {}));
  real.PTG.mdb = S.ev('ptList')(copy(db.pt_masterDB)).map(S.ev('mdbYnFix')); real.PT.mdb = real.PTG.mdb; S.ev('MDBX').custom = listed(db.pt_customSkus);
  Object.assign(S, { box, log: () => JSON.parse(store.srvLog || '[]'), last: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {}, writes: () => events.filter(e => !['ask', 'get'].includes(e.w)),
    said: () => ['mstMsg', 'ptmMsg', 'ptmImpMsg'].map(id => box(id).textContent), look: () => JSON.stringify(Object.keys(els).sort().map(k => [k, els[k].innerHTML, els[k].textContent, els[k].className]).filter(x => x.slice(1).some(Boolean))) });
  Object.entries(o.boxes || {}).forEach(([k, v]) => { Object.assign(box(k), typeof v === 'object' ? v : { value: v }); });
  return S;
}

/* ---- the saves ---- */
const csv = (name, rows) => ({ target: { value: '', files: [{ name, text: async () => rows.map(r => r.join(',')).join('\n') }] } });
const form = (S, more) => Object.assign(Object.fromEntries(S.dlg.fields.map(f => [f.key, f.value])), more);
const list = (key, f) => S => { S.ev('MST').key = key; S.box('mstPick').value = key; return f(S); };
const fixPlan = S => S.ev('custFixPlan')([['Custom SKU', 'Brand', 'New SKU'], ['TC-CUST-260820-01', '', 'RTC632-60120'], ['TC-CUST-260820-02', '', 'RTC327-6060'], ['TC-CUST-260820-03', 'Ridhi', 'RQ9-6090']]);
const MDB_FILE = csv('new.csv', [['SKU', 'Article', 'Subtype', 'Colour', 'Size', 'Fabric', 'Valuation price', 'Printing', 'Embroidery thread number'],
  ['RTC632-60120', 'Tablecloth', 'Plain Tablecloth', 'Red', '60x120', '', '', 'Cut Piece', 'T-1'], ['RTC327-6060', 'Tablecloth', 'Plain Tablecloth', 'Sage', '60x60', 'Cotton 62', '55', 'Running', 'T-9'], ['', 'no', 'sku', 'in', 'here', '', '', '', ''],
  ['RQ632-6090', 'Quilt', 'Ruffle Quilt', 'Red', '60x90', 'Voil 92', '', '', '']]);
const pressImport = async S => { await S.box('ptmFile').onchange(copyFile(MDB_FILE)); return S.box('ptmImpGo').onclick(); };
const copyFile = f => ({ target: { value: '', files: f.target.files } });
/* [what is done, the save it is, the person's act, more of { boxes, db, found: what "differs" must name }] */
const SAVES = [
  ['a ruffle rule is changed', 'master-lists', S => S.ev('ruffleRuleSave')('Ruffle Quilt', '60x90', 'Cotton 62', '0.75')],
  ['a ruffle rule is taken away', 'master-lists', S => S.ev('ruffleRuleSave')('Ruffle Quilt', '60x90', '', '')],
  ['a printing rule: the number of panels', 'master-lists', S => S.ev('printRuleSave')('quilt|ruffle quilt', { panels: '3' })],
  ['a printing rule for an article that has none', 'master-lists', S => S.ev('printRuleSave')('tablecloth|plain tablecloth', { print: true })],
  ['a colour is never printed', 'master-lists', list('colour', S => S.ev('colourPrintSave')('r1', false))],
  ['a colour is printed again', 'master-lists', list('colour', S => S.ev('colourPrintSave')('r2', true))],
  ['a new size', 'master-lists', list('size', S => S.ev('mstSave')(null, { code: '20x20', desc: '20x20', active: 'in use' }))],
  ['a fabric is renamed and gets a width', 'master-lists', list('fabricType', S => S.ev('mstSave')('r3', { code: 'CAM', desc: 'Cambric Fine', widthIn: '44', active: 'in use' }))],
  ['a subtype moves to another type and is retired', 'master-lists', list('articleSubtype', S => S.ev('mstSave')('r2', { code: 'XX', desc: 'Orphan', parentCode: 'TC', active: 'retired' }))],
  ['a fabric\'s greige name', 'master-lists', list('fabricType', S => S.ev('fabGreigeSave')('r1', ' Greige  Cotton 65 '))],
  ['a fabric\'s width', 'master-lists', list('fabricType', S => S.ev('fabWidthSave')('r1', '61.5'))],
  ['a fabric\'s width taken away', 'master-lists', list('fabricType', S => S.ev('fabWidthSave')('r2', ''))],
  ['the colour list from a sheet: one new, one changed, one refused', 'master-lists', list('colour', async S => { await S.box('mstFile').onchange(csv('c.csv', [['Code', 'Name', 'Printed', 'State'], ['BLU', 'Blue', 'no', 'in use'], ['RED', 'Bright Red', 'yes', 'in use'], ['SAGE', '', '', '']])); return S.dlg.onSave(); })],
  ['the SKUs of a colour are created', 'sku-codes', S => S.ev('skcCreate')('Red', '632', 'Ridhi')],
  ['…and of a colour that is not on the list: the known page bug shows', 'sku-codes', S => S.ev('skcCreate')('ocean  blue', '777', 'Ridhi'), { found: /\/active: page nothing \/ server true/ }],
  ['a new base code', 'sku-codes', S => S.ev('skcSaveRow')('', { article: 'Quilt', subtype: 'Ruffle Quilt', size: '60x90', base: 'rq-6090' })],
  ['a base code is changed', 'sku-codes', S => S.ev('skcSaveRow')('skc_1', { article: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x60', base: 'RTC-60' })],
  ['a base code is deleted', 'sku-codes', S => { S.ev('skcEditOpen')('skc_1'); return S.dlg.onDelete(); }],
  ['base codes from a sheet', 'sku-codes', S => S.ev('skcUploadRun')(S.ev('skcUploadPlan')([{ row: 2, article: 'Quilt', subtype: 'Ruffle Quilt', size: '60x90', base: 'RQ-6090' }, { row: 3, article: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x62', base: 'RTC-6060' }]))],
  ['a detail of a fabric', 'fabric-master', S => S.ev('fmSave')('greigeRfd', 'g01', 'gr', ' 41.5 ')],
  ['a detail of a vendor', 'fabric-master', S => S.ev('fmSave')('vendorBook', 'v01', 'phone', '+91 98290 00000')],
  ['a new fabric', 'fabric-master', S => { S.ev('fmAddFabric')(); return S.dlg.onSave(form(S, { rfd: 'RFD Cotton', greige: 'Greige Cotton 65', gw: '65', fabrics: 'Cotton 62, Canvas' })); }],
  ['a new vendor', 'fabric-master', S => { S.ev('fmAddVendor')(); return S.dlg.onSave(form(S, { name: 'Second Made Up Mill', type: 'rfd', gstin: '08aaaaa0000a1z5' })); }],
  ['a new SKU, its recipe filling the rest', 'master-database', S => { S.ev('mdbAddNew')(); return S.dlg.onSave(form(S, { sku: 'rtc632-60120', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Red', size: '60x120', printMode: 'cutpiece' })); }],
  ['a SKU is changed', 'master-database', S => { S.ev('mdbEdit')('RTC327-6060'); return S.dlg.onSave(form(S, { consumption: '1.755', isZip: 'yes', chainLength: '20', embThreadNo: 'T-10' })); }],
  ['a SKU nobody uses is deleted', 'master-database', S => { S.ev('mdbEdit')('FREE-1'); return S.dlg.onDelete(); }],
  ['a custom SKU is changed', 'master-database', S => { S.ev('mdbEditCustom')('SHOP-77'); return S.dlg.onSave(form(S, { size: '60x90', brand: 'CPC' })); }],
  ['the worked-out cloth is written', 'asin-consumption', S => { S.box('ptmView').value = 'cons'; S.ev('renderMdbCons')(); S.ev('mdbConsApply')(); return S.dlg.onSave(); }],
  ['a file of SKUs: one new, one changed, one as it is', 'master-import', pressImport],
  ['custom-order SKUs: one renamed, one merged, one made new', 'custom-skus', S => S.ev('custFixRun')(fixPlan(S))],
  ['Change SKU, with a completed Job Work entry', 'sku-rename', S => S.ev('mdbRenameRun')([{ from: 'RTC327-6060', to: 'RTC328-6060' }])],
];
const doIt = async (S, act) => { let ret; try { ret = await act(S); } catch (e) { ret = 'stopped: ' + e.message; } return ret === undefined ? null : ret; };
const run = async (o, act) => { const S = page(o); S.ret = await doIt(S, act); S.end = { ret: S.ret, writes: S.writes(), gets: S.events.filter(e => e.w === 'get'), said: S.said(), db: S.db }; return S; };
const gate = () => { let open; const wait = new Promise(r => { open = r; }); return { open, server: async (n, b, db) => { await wait; return trial(n, b, db); } }; };

(async () => {
  /* a redraw after a save asks the screen's own read too: that is the second half of this file, so the saves look at the trials only */
  const dry = S => S.sent.filter(x => /\/erp\/dry\//.test(x.url)), about = (S, name) => S.log().filter(x => x.name === name).slice(-1)[0] || {};
  try { TS = await loadServer(); } catch (e) { console.log('  FAIL the server\'s files could not be read (Node 22.18 or newer is needed): ' + e.message); process.exit(1); }

  for (const [what, name, act, more] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const o = more || {}, off = await run({ boxes: o.boxes }, act), bare = await run({ boxes: o.boxes, harness: true }, act);
    ok('off: it is saved and nothing is asked', off.writes().length > 0 && !off.sent.length && !off.log().length && !/^(Not |stopped)/.test(String(off.ret)), JSON.stringify([off.ret, off.said(), off.sent.length]));
    ok('off: the same as without the check\'s file', same(bare.end, off.end), JSON.stringify([bare.ret, off.ret]));
    const on = await run({ on: true, boxes: o.boxes }, act), body = Object.assign({}, (dry(on)[0] || {}).body), said = about(on, name); delete body.idToken;
    ok('on: the same reads, writes, words and answer', same(on.end, off.end), JSON.stringify([on.ret, on.said(), on.writes()]).slice(0, 600));
    const ask = on.events.findIndex(e => e.w === 'ask' && e.name === name), first = on.events.findIndex(e => !['ask', 'get'].includes(e.w));
    ok('asked once, by its own name, at the trial address, before the write', dry(on).length === 1 && dry(on)[0].url.endsWith('/erp/dry/' + name) && ask >= 0 && ask < first, JSON.stringify(on.events.map(e => e.w)));
    ok('it passes the action\'s own check', !!dry(on).length && TS[name][1](body) === '', dry(on).length ? TS[name][1](body) : 'not asked');
    if (o.found) ok('what differs is that one thing, and nothing else', said.kind === 'differs' && said.n === 1 && o.found.test(said.first[0]), JSON.stringify(said));
    else ok('the action, run for real, writes the same', said.kind === 'same', JSON.stringify(said));
    for (const [server, kind] of [['down', 'none'], ['silent', 'none'], ['refuses', 'differs'], ['spoiled', 'differs']]) {
      const S = await run({ on: true, server, boxes: o.boxes }, act);
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', spoiled: 'would write something else' }[server]}: the page saves the same, the log says ${kind}`, same(S.end, off.end) && about(S, name).kind === kind, JSON.stringify([S.ret, about(S, name)]));
    }
    if (name !== 'master-import') {                                      // its button is shut while the server is asked: below
      const g = gate(), S = page({ on: true, server: g.server, boxes: o.boxes, wait: 5000 }), a = doIt(S, act); await tick(10);
      const b = await doIt(S, act); g.open(); const r = await a;
      ok('pressed again meanwhile: told to wait, saved once', /still being saved/.test(String(b)) && same(r, off.ret) && same(S.writes(), off.writes()), JSON.stringify([r, b, S.writes().length]));
      ok('…and nothing stays held', S.ev('MST_ASKING') === false);
    }
    { const g = gate(), S = page({ on: true, server: g.server, boxes: o.boxes, wait: 5000 }), a = doIt(S, act); await tick(10); S.g.PTG.mdb = S.g.PTG.mdb.slice(); g.open(); const r = await a;
      ok('the lists were loaded again meanwhile: nothing is written, and it says so', !S.writes().length && /loaded again/.test(String(r) + S.said().join(' ')), JSON.stringify([r, S.said(), S.writes().length])); }
  }

  console.log('== the fabric master, while the server is asked ==');
  for (const [what, name, act] of SAVES.filter(x => /^a new (fabric|vendor)$/.test(x[0]))) for (const next of [null, { title: 'another window' }]) {
    const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }); S.g.PTD = { title: 'its own' }; const a = doIt(S, act); await tick(10); S.g.PTD = next; g.open(); const r = await a;
    ok(`${what}: its window was closed meanwhile${next ? ' and another one opened' : ''}: nothing is written`, !S.writes().length && /window was closed/.test(String(r)) && S.ev('MST_ASKING') === false, JSON.stringify([r, S.writes().length])); }
  for (const [what, name, act] of SAVES.filter(x => /^a new (fabric|vendor)$/.test(x[0]))) {
    const S = await run({ on: true, server: (n, b, d) => { const w = copy(d); w.pt_masters.greigeRfd.g07 = { rfd: 'x', greige: 'x', order: 1 }; w.pt_masters.vendorBook.v07 = { name: 'x', type: 'run', order: 1 }; return trial(n, b, w); } }, act), said = about(S, name);
    ok(`${what}: the server would give another key: that alone is no difference`, S.ret === '' && !/g0\d|v0\d/.test(JSON.stringify((said.first || []).filter(t => !/\/order/.test(t)))), JSON.stringify(said)); }
  for (const on of [false, true]) {
    const cell = (k, v) => { const on2 = {}, inp = { value: v, focus() {}, select() {}, setAttribute() {}, addEventListener: (e, f) => { on2[e] = f; } }, td = { innerHTML: '', open: false, dataset: { fmed: 'greigeRfd|g01|' + k }, classList: { contains: () => td.open, add: () => { td.open = true; }, remove: () => { td.open = false; } }, querySelector: q => (q === 'input' ? inp : { textContent: '' }) }; return { td, inp, blur: () => on2.blur() }; };
    const g = gate(), S = page({ on, server: g.server, wait: 5000 }), A = cell('gr', '41.5'), B = cell('rr', ''); let drawn = 0;
    S.box('fmRoot').querySelectorAll = () => [A, B].filter(c => c.td.open).map(c => c.inp); S.ev('fmRender = () => { DRAWN(); }'.replace('DRAWN()', 'window.drawn()')); S.g.window.drawn = () => { drawn++; };
    S.ev('fmEditStart')(A.td); const a = A.blur(); S.ev('fmEditStart')(B.td); g.open(); await a;
    if (on) { ok('a second cell opened meanwhile: it stays open, the first is saved and closed', drawn === 0 && B.td.open && !A.td.open && A.td.innerHTML === '41.5' && S.writes().length === 1, JSON.stringify([drawn, A.td.innerHTML, S.writes().length])); B.inp.value = ''; await B.blur(); ok('…and the page is drawn again when that one is done', drawn === 1, String(drawn)); }
    else ok('with the check off the page is drawn again at once, as before', drawn === 1 && S.writes().length === 1, String(drawn)); }

  console.log('== the import file, while the server is asked ==');
  { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = pressImport(S); await tick(10);
    ok('the button is shut', S.box('ptmImpGo').disabled === true);
    S.box('ptmImpCancel').onclick(); g.open(); await a;
    ok('Cancel meanwhile: not one row is written, and the button is open again', !S.writes().length && S.box('ptmImpGo').disabled === false); }
  { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = pressImport(S); await tick(10);
    await S.box('ptmFile').onchange(csv('b.csv', [['SKU', 'Article', 'Subtype', 'Colour', 'Size'], ['RTC632-60120', 'Tablecloth', 'Plain Tablecloth', 'Red', '60x120']])); g.open(); await a;
    ok('another file meanwhile: the first is not written', !S.writes().length); await S.box('ptmImpGo').onclick(); ok('…and the second can be', S.writes().length === 1 && about(S, 'master-import').kind === 'same', JSON.stringify(about(S, 'master-import'))); }
  { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = pressImport(S); await tick(10); S.g.PTG.mdb = S.g.PTG.mdb.slice(); g.open(); await a;
    await S.box('ptmImpGo').onclick(); ok('the lists were loaded again meanwhile: a second press does not write the old plan, the file is chosen again', !S.writes().length && /Choose the file again/.test(S.box('ptmImpMsg').textContent), S.box('ptmImpMsg').textContent);
    await pressImport(S); ok('…and then it is saved', S.writes().length > 0); }

  console.log('== nothing to compare: not asked ==');
  for (const [what, act, saves] of [['the same ruffle rule again (the page writes it, the server would not)', S => S.ev('ruffleRuleSave')('Ruffle Quilt', '60x90', 'Voil 92', '0.5'), 1], ['the same width again', list('fabricType', S => S.ev('fabWidthSave')('r0', '92')), 1],
    ['a code that is already used', list('colour', S => S.ev('mstSave')(null, { code: 'red', desc: 'Red two', active: 'in use' })), 0], ['a SKU in use cannot be deleted', S => { S.ev('mdbEdit')('RTC327-6060'); return S.dlg.onDelete(); }, 0],
    ['a base code with no article', S => S.ev('skcSaveRow')('', { base: 'RQ-1' }), 0], ['a wrong GSTIN', S => S.ev('fmSave')('vendorBook', 'v01', 'gstin', 'abc'), 0]]) {
    const S = await run({ on: true }, act); ok(what, !dry(S).length && S.writes().length === saves, JSON.stringify([S.ret, dry(S).length, S.writes().length]));
  }

  console.log('== a write that fails still says so, and nothing stays held ==');
  for (const i of [0, 13, 19, 29, 30]) { const [what, name, act] = SAVES[i], a = await run({ failWrite: true }, act), b = await run({ on: true, failWrite: true }, act);
    ok(`${name}, ${what}`, same([a.ret, a.said()], [b.ret, b.said()]) && /offline/.test(JSON.stringify([a.ret, a.said()])) && b.ev('MST_ASKING') === false, JSON.stringify([a.ret, b.ret])); }

  /* ---------------- the two screens ---------------- */
  const screen = async (title, name, boxes, draw, S0) => {
    console.log(`== ${name}: ${title} ==`);
    const H = page({ harness: true, boxes }); draw(H); const L = page({ boxes }); draw(L); await tick(20);
    ok('off: the screen is the same as without the check\'s file, nothing asked', L.look() === H.look() && !L.sent.length && !L.log().length);
    const E = page({ on: true, boxes, wait: 30 }); draw(E); const before = E.look(); await tick(60);
    ok('on: the screen is the same, before and after the answer', before === H.look() && E.look() === H.look());
    ok('one question, to this read, and the same answer', E.sent.length === 1 && E.sent[0].url.endsWith('/erp/read/' + name) && E.last().kind === 'same' && S0.n.test(E.last().text), JSON.stringify([E.sent.length, E.last()]));
    draw(E); await tick(40); ok('drawn again: not asked again', E.sent.length === 1, String(E.sent.length));
    for (const [what, db, re] of S0.other) { const X = page({ on: true, boxes, wait: 30, server: (n, q, d) => { const w = copy(d); db(w); return readAnswer(n, q, w); } }); draw(X); await tick(140);
      ok(`${what}: found`, X.last().kind === 'differs' && X.last().first.some(t => re.test(t)) && X.look() === H.look(), JSON.stringify(X.last())); }
    for (const server of ['down', 'refuses', 'silent']) { const D = page({ on: true, boxes, server, wait: 30 }); let threw = ''; try { draw(D); } catch (e) { threw = e.message; } await tick(60);
      ok(`the server ${server}: the screen is the same`, !threw && D.look() === H.look() && D.last().kind === 'none', threw || JSON.stringify(D.last())); }
    for (const [what, set] of [['still reading', S => { S.g.PTG.busy = true; }], ['a read that failed', S => { S.g.PTG.err = 'offline'; }], ['a register that is not here yet', S => { S.loaded = false; }]]) {
      const D = page({ on: true, boxes }); set(D); draw(D); await tick(20); ok('not asked: ' + what, !D.sent.length); }
    return E;
  };
  const mst = S => S.ev('renderMst')(), addSage = d => { d.pt_cuttingData.k2 = { id: 'k2', color: 'Sage' }; };
  const C = await screen('the colours, with the counts from every register', 'masters-usage', { mstPick: 'colour', mstOff: { checked: true } }, mst, { n: /4 row/, other: [['one more record', addSage, /r0 · used/], ['a colour retired', d => { d.pt_masters.colour.r1.active = false; }, /r1 · state|card inUse/]] });
  await C.ev('mstSave')('r1', { code: 'RED', desc: 'Red Two', active: 'in use' }); await tick(60);
  ok('after a save the changed list is asked again, and is the same', C.sent.filter(x => /read/.test(x.url)).length === 2 && C.last().kind === 'same' && C.last().name === 'masters-usage', JSON.stringify(C.log().slice(-2)));
  await screen('the fabrics, only those in use, searched', 'masters-usage', { mstPick: 'fabricType', mstQ: 'c' }, mst, { n: /3 row/, other: [['another width', d => { d.pt_masters.fabricType.r2.widthIn = 59; }, /r2 · widthIn/]] });
  await screen('the subtypes and what they belong to', 'masters-usage', { mstPick: 'articleSubtype' }, mst, { n: /3 row/, other: [['another parent', d => { d.pt_masters.articleSubtype.r1.parentCode = 'TC'; }, /r1 · parent/]] });
  await screen('the ruffle rules', 'masters-usage', { mstPick: 'ruffleRule' }, mst, { n: /2 row/, other: [['other metres', d => { d.pt_masters.ruffleRule[0].meters = 0.6; }, /meters/], ['one more ruffle SKU', d => { d.pt_masterDB.m9 = copy(d.pt_masterDB.m2); }, /skus|card/]] });
  { const S = page({ on: true, boxes: { mstPick: 'printRule' } }); mst(S); await tick(20); ok('the printing rules are not asked: the server does not have them', !S.sent.length); }
  const cons = S => S.ev('renderMdbCons')();
  const K = await screen('every SKU', 'cloth-per-piece', { ptmView: 'cons' }, cons, { n: /6 row/, other: [['another stored figure', d => { d.pt_masterDB.m1.consumption = 9; }, /m1 · stored/], ['another roll', d => { d.pt_masters.fabricType.r0.widthIn = 70; }, /widthIn|metres|fabric/], ['a size that can be read now', d => { d.pt_masterDB.m6.size = '60x90'; }, /m6 · fabric/]] });
  K.ev('mdbConsApply')(); await K.dlg.onSave(); await tick(60);
  ok('after "Write them" it is asked again, and is the same', K.sent.filter(x => /read/.test(x.url)).length === 2 && K.last().name === 'cloth-per-piece' && K.last().kind === 'same', JSON.stringify(K.log().slice(-2)));
  await screen('filtered', 'cloth-per-piece', { ptmView: 'cons', ptmArt: 'quilt', ptmCut: 'y', ptmMaker: 'ridhi', ptmQ: 'Rq' }, cons, { n: /2 row/, other: [['another panel count', d => { d.pt_masters.printRule[0].panels = 4; }, /panels|metres/]] });

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
