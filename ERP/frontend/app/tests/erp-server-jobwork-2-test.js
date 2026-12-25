/* THE SERVER CHECK OF JOB WORK'S ISSUES AND RECEIPTS (25 Dec): Receive (the box, the picked rows, the Order Console), the issue form, a custom
 * order's issue and the Order Console's issue. The page's real functions are cut out of their files and run on made-up SKUs and people; the
 * server's real actions, with the page lookups of the built page (R-one/backend/src/erp/job-work-page.ts), work the same save out. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same and says the same, whatever the server does; the question goes before the write
 *   3. the action, run for real on a made-up database by the server's own trial code, agrees with the page: "same" in the log; and what the
 *      page told the check it would write (the zipper and ruffle lines too) is what it then wrote
 *   4. a second press while the server is waited for never saves twice, and what changed meanwhile is never overwritten
 * The pattern is tests/erp-server-floor-test.js (QC, the Edit box, delete, cutting).
 *   node tests/erp-server-jobwork-2-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp'), BUILT = path.join(__dirname, '..', 'public', 'index.html');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const tick = ms => new Promise(r => setTimeout(r, ms || 5));

/* ---- the page's own code ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b) + '\n'; };
const line = (f, start) => cut(f, start, '\n');
const fn = (f, name) => { const t = src(f), i = t.search(new RegExp('^(async )?function ' + name + '\\(', 'm')); if (i < 0) throw new Error(`${name} not found in ${f}`); return t.slice(i, t.indexOf('\n}', i) + 2) + '\n'; };
const handler = (f, id) => { const t = src(f), i = t.indexOf(`$('${id}').onclick = `); if (i < 0) throw new Error(`${id} not found in ${f}`); return t.slice(i, t.indexOf('\n};', i) + 3) + '\n'; };
const HL = 'core/helpers.js', HI = 'core/history.js', DB = 'core/database-read.js', SP = 'core/job-work-split.js', LA = 'core/look-alike-skus.js';
const JE = 'production/job-work-entry.js', JW = 'production/job-work-corrections.js', WA = 'production/whatsapp.js', OC = 'orders/order-console-table.js', AC = 'inventory/accessories.js', ST = 'inventory/store.js';
const CODE = [src('core/erp-server.js'),
  line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'),
  line(HL, 'const dToday = '), line(HL, 'const dDiff = '), line(HL, 'const PT_DATE_BACK_DAYS = '), line(HL, 'const dTodayIndia = '), line(HL, 'const ptDayWords = '), fn(HL, 'ptDateErr'),
  line(HL, 'const PT_NUM_BIG = '), fn(HL, 'ptNumErr'), fn(HL, 'ptNumBig'),
  fn(HI, 'lineHoldOn'), fn(HI, 'ptSame'), line(HI, 'const REJ_REASONS = '), src('core/line-hold.js'), src('production/reject-reason.js'),
  cut(SP, 'const BASE = ', '/* ---- the browser'), fn(SP, 'baseRoutePath'), fn(SP, 'baseRouteUpdates'),
  cut(LA, 'let CUST_IX = ', '/** A B2B item'), cut(LA, 'let CUST_ARTS = ', '/** Read the Custom SKUs list once'), fn(LA, 'ptEnsureCustom'), line(LA, 'const cutSkuOf = '), fn(LA, 'ptStampDate'),
  line('masters/master-database-edit.js', 'const mdbZipQty = '), line(AC, 'const accCode = '), cut(AC, 'async function ptConsumeZippers(', '/** And give it back'),
  cut(ST, 'const recNorm = ', 'const recSaid'), cut(ST, 'let RECIPE_IX = ', 'const recipeOf = '), line(ST, 'const recipeOf = '),
  line(JE, 'const ptEmpsOfType = '), cut(JE, 'const accListNow = ', '/** The old tool'), cut(JE, 'const CUSTOM_SKU_PREFIX_MAP', '/** Orders with an open balance'), cut(JE, 'const bdIsCustom = ', '/** The suggestion lists'),
  cut(JE, '/** The Custom SKUs record', '/** The master rows in play'), line(JE, 'function bdFormMsg('), fn(JE, 'bdZipTyped'), fn(JE, 'bdMatEntry'), line(JE, 'const bdIssueDay = '), fn(JE, 'bdTwinOf'),
  cut(JE, 'const BD_DRAFTS = ', '$(\'bwSave\').onclick'), handler(JE, 'bwSave'),
  cut(JW, 'const JW_ASKING = ', 'async function jwCorrAsk('), 'let SP_QUIET = false, SP_WA_NOTE = \'\';\n',
  cut(WA, 'function bdApplyRecv(', '/* ---- Job Work: the parts'), line(WA, 'const JW_PICK = '), fn(WA, 'jwBulkPlan'), fn(WA, 'jwBulkReceive'), fn(WA, 'jwRecvOpen'),
  fn(OC, 'spBaseRows'), fn(OC, 'spIssueReal'), fn(OC, 'spReceiveReal'),
  ';this.T = { srvLog, BASE, JW_ASKING, BD_ASKING, JW_PICK, jwRecvOpen, jwBulkReceive, spIssueReal, spReceiveReal, ptFindExistingSku, ptGenCustomSku, bdSaveRow };',
].join('\n');

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const where = (node, by, eq) => Object.fromEntries(Object.entries(node || {}).filter(([, r]) => r && String(r[by]) === String(eq)));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const STAFF = { email: ME, tabs: ['pbase'] }, EDITOR = { email: ME, prodEdit: true, tabs: ['shp'] };     // EDITOR: the Order Console, without the Job Work screen

const ACTIONS = { 'receive-job-work': ['job-work', 'receiveJobWork', 'checkReceiveInput'], 'issue-job-work': ['job-work', 'issueJobWork', 'checkIssueInput'],
  'issue-custom-job-work': ['job-work-custom', 'issueCustomJobWork', 'checkCustomInput'] };
let SERVER = null, LOOK = null;      // the actions and the trial code; the page lookups the door gives them, on CACHE
const CACHE = { refresh: async () => [], complete: true, data: {} };
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun, jobWorkDeps: (await get('actions/job-work-deps.ts')).jobWorkDeps };
  for (const [name, [file, run, check]] of Object.entries(ACTIONS)) {
    const m = await get('actions/' + file + '.ts');
    if (typeof m[run] !== 'function' || typeof m[check] !== 'function') throw new Error(`${file}.ts does not have ${run} / ${check}`);
    out[name] = { run: m[run], check: m[check] };
  }
  const { JobWorkPage } = await get('job-work-page.ts');
  LOOK = new JobWorkPage({ cache: CACHE, page: () => ({ path: BUILT }), now: () => NOW, maxAgeMs: -1 });     // -1: the registers are worked in anew for every question
  return out;
}
const REGS = ['pt_orderBook', 'pt_masterDB', 'pt_masters', 'pt_pressInventory', 'pt_cuttingFreezes', 'pt_shopProd', 'pt_qcChecks', 'pt_cuttingData', 'pt_baseData', 'pt_baseDone', 'pt_customSkus', 'pt_salesOrders', 'pt_ppc', 'pt_cutRequired', 'pt_storeAccept'];
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(name, body, db, me) {
  CACHE.data = Object.fromEntries(REGS.map(k => [k, copy(db[k])])); CACHE.data.pt_storeAccept = CACHE.data.pt_storeAccept || {};
  const tx = async work => { const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) return [{ v: copy(a[1] ? where(at(d, a[0]), a[1], JSON.parse(a[2])) : at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }); };
  const dry = new SERVER.DryRun(tx), now = () => NOW;
  const deps = Object.assign({}, LOOK, SERVER.jobWorkDeps(ME, now), { tx: dry.tx, now, perms: async () => ({ admin: !!me.admin, prodEdit: !!me.prodEdit, tabs: me.tabs }) });
  try { const answer = await SERVER[name].run(ME, body, deps); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- the made-up work ---- */
const mdb = (sku, articleType, subtype, color, size, more) => Object.assign({ sku, articleType, subtype, color, size, brand: 'Brand A', cuttingRequired: false }, more);
const MASTER = Object.fromEntries([mdb('TESTSKU1', 'Quilt', 'AC', 'Red', 'Queen'), mdb('TESTZIP', 'Cushion Cover', 'Plain', 'Blue', '16x16', { isZip: true, chainLength: '30', zipQty: 2 }),
  mdb('TESTRUF', 'Pillow Cover', 'Ruffle', 'White', '20x30'), mdb('TESTRUF2', 'Pillow Cover', 'Double Ruffle', 'White', '20x30')].map(m => ['mdb_' + m.sku, m]));
const LISTED = { 'TESTC-1': { sku: 'TESTC-1', articleType: 'Quilt', subtype: 'Hand', color: 'Green', size: '40*40 cm', source: 'B2B', cuttingRequired: false } };
const EMP = [['Company Contractor', 'Asha Rao', 'Stitching', ''], ['External Contractor', 'Binu Das', 'Stitching', '']];
const row = (id, more) => Object.assign({ id, empType: 'Company Contractor', empName: 'Asha Rao', sku: 'TESTSKU1', orderNo: 'ORD-1', articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: 'Queen', issuePieces: 10, receivedPieces: 6,
  rejectionPieces: 0, pendingPieces: 4, issueDate: '10/12/2026, 10:15', receivingDate: '', frozen: false, remarks: 'first', receipts: [{ at: '15/12/2026, 10:00', qty: 6 }], addedBy: 'x', addedAt: '2026-12-10T04:45:00.000Z' }, more);
const OPEN = row('bd_open'), OPEN2 = row('bd_two', { empName: 'Binu Das', empType: 'External Contractor', receivedPieces: 0, pendingPieces: 10, receipts: undefined, issueDate: '12/12/2026, 09:00' });
const REJ = row('bd_open', { receivedPieces: 4, rejectionPieces: 2, pendingPieces: 4, rejections: { rej_old1: { at: '2026-12-15T05:00:00.000Z', pcs: 2, why: 'Stain', by: 'x' } } });
const DONE = row('bd_done', { sku: 'QT-CUST-261216-01', orderNo: '', custOrder: 'ETSY 7', articleSubtype: 'Hand', color: 'Pink', size: '50*60 in', receivedPieces: 10, pendingPieces: 0, frozen: true, isCustom: true, receivingDate: '16/12/2026, 17:00' });
const ob = (orderNo, sku, qty, more) => Object.assign({ orderNo, sku, qty, orderDate: '2026-12-01' }, more);
const world = more => Object.assign({ pt_baseData: { bd_open: OPEN, bd_two: OPEN2 }, pt_baseDone: { _ver: { '2026-12-16': 5 }, '2026-12-16': { bd_done: DONE } }, pt_masterDB: MASTER, pt_customSkus: LISTED, pt_empList: EMP,
  pt_orderBook: { a: ob('ORD-1', 'TESTSKU1', 60), b: ob('ORD-1', 'TESTZIP', 50), c: ob('ORD-1', 'TESTRUF', 50), d: ob('ORD-1', 'TESTRUF2', 50), e: ob('ORD-1', 'TESTC-1', 50), f: ob('SHP-9', 'TESTSKU1', 5, { shopOrderNo: '#1009' }), g: ob('SHP-9', 'TESTZIP', 5, { shopOrderNo: '#1009' }) },
  pt_masters: { accessories: { a: { code: '30', name: 'Zipper 30' } }, recipe: { r: { articleType: 'Pillow Cover', subtype: 'Ruffle', size: '20x30', isRuffle: 'Yes', ruffleMeters: '1.35', ruffleFabric: 'Test Cotton' } } },
  pt_accLedger: { l1: { _id: 'l1', itemCode: '30', txnType: 'OPENING', qty: 40 } } }, more);

/* ---- one page ---- */
/** o: { on (the check), mode, server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, db, me, hold: false (the switch lineHold off), failWrite, full } */
function page(o) {
  const db = copy(o.db || world()), boxes = {}, events = [], store = o.hold === false ? {} : { lineHold: '1' }, S = { db, events, dlg: null, sent: [], full: o.full || '' }, nothing = () => {}, me = o.me || STAFF;
  const box = id => { if (boxes[id]) return boxes[id]; const cl = new Set(); return (boxes[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false, checked: false, dataset: {},
    classList: { contains: c => cl.has(c), add: c => cl.add(c), remove: c => cl.delete(c), toggle: (c, yes) => { if (yes) cl.add(c); else cl.delete(c); } } }); };
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const listed = node => Object.keys(node || {}).map(k => (Array.isArray(node[k]) ? copy(node[k]) : Object.assign({ _key: k }, copy(node[k]))));
  const up = s => String(s || '').trim().toUpperCase();
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),        // the 5 s limit passes at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { __TEST_ERP: o.on ? { mode: o.mode || 'test' } : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { email: ME, getIdToken: async () => 'tok' } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body);
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a;
      if (typeof o.server === 'function') a = await o.server(name, body, db, me);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other' || !SERVER) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = await trial(name, body, db, me);
      return { status: 200, json: async () => copy(a) };
    },
    $: box, esc: String, confirm: () => true, ME: copy(me), PT_NO_EDIT: 'no right', ptCanEdit: () => !!(me.admin || me.prodEdit), PT_NONE: [], JWC: { rows: null },
    PT: { base: listed(db.pt_baseData).concat(...Object.keys(db.pt_baseDone || {}).filter(d => d !== '_ver').map(d => listed(db.pt_baseDone[d]))), cut: listed(db.pt_cuttingData) },
    PTG: { mdb: listed(db.pt_masterDB), masters: copy(db.pt_masters), press: listed(db.pt_pressInventory), qc: [] }, PTE: { emp: copy(db.pt_empList), acc: null, accLedger: listed(db.pt_accLedger) }, ACC: { items: null, ledger: null }, MDBX: { custom: listed(db.pt_customSkus) },
    mdbOf: sku => ctx.PTG.mdb.find(m => m.sku === up(sku)) || null, mdbYnFix: r => r, qcTookOf: () => 0,
    /* the order's limits have tests of their own; here only that they are asked again after the wait */
    bdGuard: () => S.full, stPrinterSku: () => false, validateAgainstMasters: () => [],
    ordLines: () => Object.values(db.pt_orderBook).map(l => { const m = ctx.PTG.mdb.find(x => x.sku === l.sku) || {}; return Object.assign({ articleType: m.articleType || '', articleSubtype: m.subtype || '', color: m.color || '', size: m.size || '' }, l); }),
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); }, ptGetFresh: async p => copy(at(db, p)), ptGetFreshWhere: async (p, by, eq) => copy(where(at(db, p), by, eq)),
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; if (/^pt_lineHold\//.test(p)) { events.push({ w: 'hold', p }); put(db, p, next && Object.assign({}, next, { at: NOW })); return ''; } write('cas', p, next); put(db, p, next); return ''; },
    PTD: null, ptOpenDialog: c => { S.dlg = ctx.PTD = c; }, renderPbase: nothing, renderOrd: nothing, bdClearForm: nothing, frmRemember: nothing,
    waPreOpen: () => null, waPreClose: nothing, waAfterIssue: async () => '', waAfterSave: async () => '', waReceiptRow: r => r,      // WhatsApp's mark is a later write of its own, not compared
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  Object.assign(S, { ctx, T: ctx.T, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'get', 'hold'].includes(e.w)), said: () => ['bwMsg', 'pbMsg'].map(id => box(id).textContent), held: () => ctx.T.JW_ASKING.size + ctx.T.BD_ASKING.size + Object.keys((db.pt_lineHold || {}).issue || {}).length });
  S.T.BASE.where = new Map(Object.entries(db.pt_baseDone || {}).filter(([d]) => d !== '_ver').flatMap(([d, rows]) => Object.keys(rows).map(id => [id, d])));
  S.T.BASE.openIds = new Set(Object.keys(db.pt_baseData || {}));
  return S;
}

/* ---- what the person does ---- */
const receive = more => S => { S.T.jwRecvOpen('bd_open'); return S.dlg.onSave(Object.assign({ recv: '', rej: String(S.ctx.PT.base.find(r => r.id === 'bd_open').rejectionPieces || ''), rejWhy: '', rejNote: '' }, more)); };
const picked = async S => { S.T.JW_PICK.add('bd_open'); S.T.JW_PICK.add('bd_two'); return (await S.T.jwBulkReceive()).bad.join(' '); };
const fill = (S, v) => { Object.entries(v).forEach(([id, x]) => { S.box(id).value = x; }); S.box('bwDate').dataset.auto = ''; };
const issue = (sku, pcs, more, typed) => S => {
  fill(S, Object.assign({ bwType: 'Company Contractor', bwEmp: 'asha rao', bwSku: sku, bwOrd: 'ORD-1', bwPcs: String(pcs), bwDate: '2026-12-21', bwRemarks: ' soon ' }, (m => (m ? { bwAt: m.articleType, bwSub: m.subtype, bwCol: m.color, bwSz: m.size } : {}))(S.ctx.mdbOf(sku)), more));
  Object.keys(typed || {}).forEach(id => { S.box(id).value = typed[id]; S.box(id).dataset.typed = '1'; });
  return S.box('bwSave').onclick();
};
const custom = (more, sku) => S => {
  const v = Object.assign({ bwAtTxt: 'quilt', bwSubTxt: 'Hand', bwColTxt: 'Orange', bwSzTxt: '40*50 cm', bwCustOrd: 'ETSY 1234' }, more);
  S.box('bwCustom').checked = true;
  fill(S, Object.assign({ bwType: 'Company Contractor', bwEmp: 'Asha Rao', bwPcs: '6', bwDate: '2026-12-22', bwRemarks: '' }, v));
  /* the SKU box as renderBdForm fills it: a match, else the next number; or what was typed */
  S.box('bwSku').value = sku || S.T.ptFindExistingSku('Quilt', v.bwSubTxt, v.bwColTxt, v.bwSzTxt) || S.T.ptGenCustomSku('Quilt');
  S.box('bwSku').dataset.typed = sku ? '1' : '';
  return S.box('bwSave').onclick();
};
const consoleIssue = (sku, pcs, extra) => S => S.T.spIssueReal('shp-9', sku, 'Company Contractor', 'Asha Rao', pcs, '2026-12-20', ' by van ', extra || '');

/* [what is done, the save it is, the page, the person's act, how many writes (1), how many questions (1)] */
const SAVES = [
  ['some pieces back', 'receive-job-work', {}, receive({ recv: '2' })],
  ['the rest back, one rejected: the entry is complete', 'receive-job-work', {}, receive({ recv: '3', rej: '1', rejWhy: 'Stain' })],
  ['only rejects, with a note', 'receive-job-work', {}, receive({ rej: '2', rejWhy: 'Other', rejNote: 'pulled thread' })],
  ['a reject is taken back, and one piece comes in', 'receive-job-work', { db: world({ pt_baseData: { bd_open: REJ } }) }, receive({ recv: '1', rej: '1' })],
  ['two picked entries, all of it', 'receive-job-work', {}, picked, 2, 2],
  ['the Order Console: two issues, the day the goods came in, without the Job Work screen', 'receive-job-work', { me: EDITOR }, S => S.T.spReceiveReal('ORD-1', 'TESTSKU1', 9, '2026-12-19'), 2, 2],
  ['with the switch lineHold off', 'receive-job-work', { hold: false }, receive({ recv: '4' })],
  ['the form', 'issue-job-work', {}, issue('TESTSKU1', 7)],
  ['a karigar with a space after the name on the employee list', 'issue-job-work', { db: world({ pt_empList: [['Company Contractor', 'Asha Rao ', 'Stitching', '']] }) }, issue('TESTSKU1', 7)],
  ['the form, with the switch lineHold off','issue-job-work', { hold: false }, issue('TESTSKU1', 7)],
  ['a zip SKU: its zippers go with it', 'issue-job-work', {}, issue('TESTZIP', 6), 2],
  ['a zip SKU, another count typed', 'issue-job-work', {}, issue('TESTZIP', 6, {}, { bwZip: '11' }), 2],
  ['a ruffle SKU by its recipe', 'issue-job-work', {}, issue('TESTRUF', 7), 2],
  ['a ruffle SKU nothing describes, cloth and metres typed', 'issue-job-work', {}, issue('TESTRUF2', 3, {}, { bwRuf: '4.126', bwRufFab: 'Other Cotton' }), 2],
  ['a SKU that is only on the Custom SKUs list', 'issue-job-work', {}, issue('TESTC-1', 4)],
  ['the Order Console', 'issue-job-work', { me: EDITOR }, consoleIssue('TESTSKU1', 3)],
  ['the Order Console: more than ordered, with the reason; a zip SKU', 'issue-job-work', { me: EDITOR }, consoleIssue('TESTZIP', 7, 'one torn'), 2],
  ['a new item: its code is made and it goes on the list', 'issue-custom-job-work', {}, custom(), 2],
  ['a new item, the first numbers of the day taken by a cutting and a press entry', 'issue-custom-job-work', { db: world({ pt_cuttingData: { c1: { id: 'c1', sku: 'QT-CUST-261222-01', pieces: 2 } }, pt_pressInventory: { p1: { id: 'p1', sku: 'QT-CUST-261222-02', pieces: 2 } } }) }, custom(), 2],
  ['an item that is only on the Custom SKUs list gets a new code', 'issue-custom-job-work', {}, custom({ bwColTxt: 'Green', bwSzTxt: '40*40 cm' }), 2],
  ['the same item as a completed entry: its code is used again', 'issue-custom-job-work', {}, custom({ bwColTxt: 'Pink', bwSzTxt: '50*60 in' }), 2],
  ['the item is in the master', 'issue-custom-job-work', {}, custom({ bwSubTxt: 'AC', bwColTxt: 'red', bwSzTxt: 'Queen' })],
  ['a SKU typed by hand that nobody knows', 'issue-custom-job-work', {}, custom({}, 'my-own 1'), 2],
  ['a SKU typed by hand that is on the list', 'issue-custom-job-work', {}, custom({ bwColTxt: 'Green', bwSzTxt: '40*40 cm' }, 'TESTC-1')],
];

/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    /* Node 22.6 to 22.17 reads .ts only when asked to: once more, asked */
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    /* most of this test is the server's side: without it nothing may look passed (Node 22.6 or newer reads the .ts files) */
    ok(`the server's actions can be loaded (Node ${process.version})`, false, e.message);
  }

  for (const [what, name, o, act, n, q] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const run = async more => { const S = page(Object.assign({}, o, more)); let ret; try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; } S.end = { ret: ret === undefined ? null : ret, said: S.said(), db: S.db, steps: S.events.filter(e => !['ask', 'get'].includes(e.w)) }; return S; };
    const off = await run({ server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === (n || 1) && !off.sent.length && !off.log().length && !off.end.ret && !/^Not |did not|could not/.test(off.end.said[0]), JSON.stringify([off.end.ret, off.end.said, off.writes(), off.sent]));

    const on = await run({ on: true, server: 'real' });
    ok('on: the same writes, words and answer; nothing left held', same(on.end, off.end) && !on.held(), JSON.stringify(on.end) + ' / ' + JSON.stringify(off.end));
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), first = on.events.findIndex(e => !['ask', 'get', 'hold'].includes(e.w));
    ok('asked once for each entry, by its own name, at the trial address, before the write', asks.length === (q || 1) && on.sent.every(s => s.name === name && s.url.endsWith('/erp/dry/' + name)) && asks[0] < first, JSON.stringify(on.events.map(e => e.w)));
    if (SERVER) {
      ok('the question passes the action\'s own check', on.sent.every(s => SERVER[name].check(s.body) === ''), on.sent.map(s => SERVER[name].check(s.body)).join(' '));
      ok('the action, run for real, writes the same', on.log().length === (q || 1) && on.log().every(l => l.kind === 'same'), JSON.stringify(on.log()));
    }
    if (!q) {   // what the page told the check it would write is laid beside what it wrote (with the check off)
      const echo = await run({ on: true, server: async () => ({ ok: true, dryRun: true, changes: off.writes().map(w => ({ k: 'put', p: w.p, v: w.v })) }) }), l = echo.log().slice(-1)[0] || {};
      ok('what is compared is what the page really writes', l.kind === 'same', JSON.stringify(l));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && !S.held() && l.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, S.end.said, l]));
    }
  }

  console.log('== a difference is found, and the live ERP never asks ==');
  if (SERVER) {
    const wrong = field => async (name, body, db, me) => { const a = await trial(name, body, db, me); a.changes[0].v[field]++; return a; };
    for (const [act, field, me] of [[receive({ recv: '2' }), 'receivedPieces'], [issue('TESTSKU1', 7), 'issuePieces'], [custom(), 'pendingPieces']]) {
      const S = page({ on: true, server: wrong(field), me }); await act(S); const l = S.log().slice(-1)[0] || {};
      ok(field + ': one more on the server is named', l.kind === 'differs' && l.n === 1 && l.first[0].includes('/' + field + ': page '), JSON.stringify(l));
    }
    /* A bug of the page the check must show: pieces that fill the entry together with a lowered reject count leave a receiving date on an open entry. */
    const S = page({ on: true, server: 'real', db: world({ pt_baseData: { bd_open: REJ } }) }); await receive({ recv: '4', rej: '0' })(S); const l = S.log().slice(-1)[0] || {};
    ok('a receiving date left on an entry that is still open is named', l.kind === 'differs' && l.n === 1 && /\/receivingDate/.test(l.first[0]) && S.db.pt_baseData.bd_open.pendingPieces === 2, JSON.stringify(l));
    const T = page({ on: true, server: 'real', db: world({ pt_accLedger: {} }) }); await custom({ bwAtTxt: 'Cushion Cover', bwSubTxt: 'Plain', bwColTxt: 'Blue', bwSzTxt: '16x16' }, 'TESTZIP')(T); const m = T.log().slice(-1)[0] || {};
    ok('a custom issue the zipper shelf cannot cover: the page saves it, the server would not, and it says so', m.kind === 'differs' && /refuses/.test(m.text) && T.writes().length === 1, JSON.stringify(m));
  }
  { const S = page({ on: true, server: 'other' }); await issue('TESTRUF2', 3)(S); const l = S.log().slice(-1)[0] || {};
    ok('a ruffle with no metres known: not compared, it says why, and the issue is saved', !S.sent.length && l.kind === 'none' && /no ruffle metres/.test(l.text) && S.writes().length === 1, JSON.stringify(l)); }
  { const S = page({ on: true, mode: 'live', server: 'other' }); await receive({ recv: '1' })(S); await issue('TESTSKU1', 2)(S); await custom()(S);
    ok('live: three saves, no question', S.writes().length === 4 && !S.sent.length, JSON.stringify(S.sent)); }

  console.log('== a page check that says no: nothing is asked ==');
  { const no = async (what, o, act) => { const S = page(Object.assign({}, o, { on: true, server: 'other' })); await act(S); ok(what, !S.sent.length && !S.writes().length && !S.held(), JSON.stringify(S.sent)); };
    await no('more back than is out', {}, receive({ recv: '5' }));
    await no('rejected without a reason', {}, receive({ rej: '1' }));
    await no('no room on the order', { full: 'full' }, issue('TESTSKU1', 7));
    await no('a karigar who is not on the list', {}, issue('TESTSKU1', 7, { bwEmp: 'Nobody' }));
    await no('a custom order without its Order ID', {}, custom({ bwCustOrd: '' }));
    await no('the Order Console without the right', { me: STAFF }, consoleIssue('TESTSKU1', 3)); }

  console.log('== pressed again, or changed by somebody, while the server is waited for ==');
  const slow = o => { const g = gate(), S = page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.open = g.open; return S; };
  const WAIT = /still being saved/;
  { const S = slow(), a = receive({ recv: '2' })(S); await tick(); const b = await S.dlg.onSave({ recv: '2', rej: '', rejWhy: '', rejNote: '' }); S.open(); const r = await a;
    ok('Receive: a second press is told to wait, one receipt', r === '' && WAIT.test(b) && S.writes().length === 1 && S.db.pt_baseData.bd_open.receivedPieces === 8 && !S.held(), JSON.stringify([r, b])); }
  for (const hold of [true, false]) { const S = slow({ hold }), a = receive({ recv: '2' })(S); await tick(); S.db.pt_baseData.bd_open = row('bd_open', { receivedPieces: 7, pendingPieces: 3 }); S.open(); const r = await a;
    ok(`Receive, lineHold ${hold ? 'on' : 'off'}: another PC received meanwhile: it is not overwritten, and the screen takes it`, /somebody else saved this row/.test(r) && !S.writes().length && S.ctx.PT.base.find(x => x.id === 'bd_open').receivedPieces === 7 && !S.held(), r); }
  { const S = slow(), a = receive({ recv: '2' })(S); await tick(); S.ctx.PT.base = S.ctx.PT.base.map(x => (x.id === 'bd_open' ? Object.assign({}, x, { remarks: 'new' }) : x)); S.open(); const r = await a;
    ok('Receive: this screen\'s own copy of the entry changed meanwhile: nothing is saved', /in the meantime/.test(r) && !S.writes().length && !S.held(), r); }
  for (const hold of [true, false]) { const S = slow({ hold }), a = issue('TESTSKU1', 7)(S); await tick(); await S.box('bwSave').onclick(); const b = S.said()[0]; S.open(); await a;
    ok(`Issue, lineHold ${hold ? 'on' : 'off'}: a second press is told to wait, one entry`, WAIT.test(b) && /^Issued/.test(S.said()[0]) && S.writes().length === 1 && !S.held(), JSON.stringify([b, S.said()])); }
  { const S = slow(), a = custom()(S); await tick(); await S.box('bwSave').onclick(); const b = S.said()[0]; S.open(); await a;
    ok('Custom order: a second press is told to wait, one entry and one record on the list', WAIT.test(b) && /^Issued/.test(S.said()[0]) && S.writes().length === 2 && !S.held(), JSON.stringify([b, S.said()])); }
  { const S = slow({ me: EDITOR }), a = consoleIssue('TESTSKU1', 3)(S); await tick(); const b = await consoleIssue('TESTSKU1', 3)(S); S.open(); const r = await a;
    ok('Order Console: a second press is told to wait, one entry', r === '' && WAIT.test(b) && S.writes().length === 1 && !S.held(), JSON.stringify([r, b])); }
  for (const hold of [true, false]) { const S = slow({ hold }), a = issue('TESTSKU1', 7)(S); await tick(); S.full = 'no room left'; S.open(); await a;
    ok(`Issue, lineHold ${hold ? 'on' : 'off'}: the order's room went meanwhile: nothing is saved, the button is free`, S.said()[0] === 'Not saved — no room left' && !S.writes().length && !S.held() && !S.box('bwSave').disabled, S.said()[0]); }
  { const S = slow(), a = issue('TESTSKU1', 7)(S); await tick(); fill(S, { bwSku: 'TESTZIP', bwPcs: '1' }); S.open(); await a;
    ok('Issue: the form filled in anew meanwhile does not change what is saved', S.writes().length === 1 && S.writes()[0].v.sku === 'TESTSKU1' && S.writes()[0].v.issuePieces === 7, JSON.stringify(S.writes())); }

  console.log('== a box still open on an old entry, a window closed while the server is waited for ==');
  const SHUT = /window was closed/, MOVED = /in the meantime. Close this window/, V = { recv: '5', rej: '', rejWhy: '', rejNote: '' };
  { const S = page({ on: true, server: 'other' }); S.T.jwRecvOpen('bd_open'); S.db.pt_baseData.bd_open = row('bd_open', { issuePieces: 30, receivedPieces: 22, pendingPieces: 8 });
    const a = await S.dlg.onSave({ ...V, recv: '2' }), b = await S.dlg.onSave({ ...V, recv: '2' });
    ok('Receive: after a clash a second Save of the same box does not write the old total over the other receipt', /somebody else saved this row/.test(a) && MOVED.test(b) && !S.writes().length && S.db.pt_baseData.bd_open.receivedPieces === 22 && !S.held(), JSON.stringify([a, b]));
    S.T.jwRecvOpen('bd_open'); const c = await S.dlg.onSave({ ...V, recv: '2' });
    ok('…and opened again it saves on top of it', c === '' && S.db.pt_baseData.bd_open.receivedPieces === 24, c); }
  for (const next of [null, { title: 'another entry' }]) { const S = slow(), a = receive({ recv: '2' })(S); await tick(); S.ctx.PTD = next; S.open(); const r = await a;
    ok(`Receive: the window was closed${next ? ' and another opened' : ''} meanwhile: nothing is saved, and the screen says so`, SHUT.test(r) && !S.writes().length && SHUT.test(S.said()[1]) && !S.held(), r); }
  { const S = slow(); S.ctx.PTD = { title: 'Receive selected' }; S.T.JW_PICK.add('bd_open'); S.T.JW_PICK.add('bd_two'); const a = S.T.jwBulkReceive(); await tick(); S.ctx.PTD = null; S.open(); const r = await a;
    ok('Receive selected: closed at the first entry: neither is saved', SHUT.test(r.shut) && r.done === 0 && r.bad.length === 1 && !S.writes().length, JSON.stringify(r)); }
  { const S = slow({ me: EDITOR }); S.ctx.PTD = { title: 'Production' }; const a = consoleIssue('TESTSKU1', 3)(S); await tick(); S.ctx.PTD = null; S.open(); const r = await a;
    ok('Order Console: the window was closed meanwhile: nothing is issued', SHUT.test(r) && !S.writes().length && !S.held(), r); }
  for (const [what, act] of [['issue', consoleIssue('TESTSKU1', 3)], ['receive', S => S.T.spReceiveReal('ORD-1', 'TESTSKU1', 2, '2026-12-19')]]) {
    const S = slow({ me: EDITOR }), wa = { closed: 0 }; S.ctx.waPreOpen = () => wa; S.ctx.waPreClose = w => { if (w) w.closed++; };
    const a = act(S); await tick(); const b = await act(S), open = wa.closed === 0; S.open(); const r = await a;
    ok(`Order Console, ${what}: the second press leaves the WhatsApp window of the first open`, WAIT.test(b) && open && r === '' && wa.closed === 0, JSON.stringify([r, b, wa.closed])); }

  console.log('== a save that fails still says so, and frees the entry ==');
  for (const [what, o, act] of [['Receive', {}, receive({ recv: '2' })], ['Issue', {}, issue('TESTSKU1', 7)], ['Custom order', {}, custom()], ['Order Console', { me: EDITOR }, consoleIssue('TESTSKU1', 3)]]) {
    const go = async on => { const S = page(Object.assign({}, o, { on, server: 'other', failWrite: true })), ret = await act(S); return { ret: ret === undefined ? null : ret, said: S.said(), off: S.box('bwSave').disabled, held: S.held() }; };
    const a = await go(false), b = await go(true);
    ok(`${what}: the same words with the check on and off, nothing left held`, same(a, b) && /offline/.test(JSON.stringify(a)) && !b.held && !b.off, JSON.stringify([a, b]));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
