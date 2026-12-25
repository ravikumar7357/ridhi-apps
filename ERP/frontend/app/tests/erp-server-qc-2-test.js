/* THE SERVER CHECK OF THE OTHER QUALITY CONTROL SAVES (25 Dec): issue for alteration, its edit and delete, pieces back from alteration,
 * QC Accept, correcting a finished QC pass, Checked by, and back from spotting or touching. (QC pass itself: erp-server-floor-test.js,
 * whose way of testing this is.) The page's real functions run on made-up SKUs and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same and says the same, whatever the server does; the question goes first
 *   3. the action, run for real on a made-up database by the server's own trial code, agrees with the page: "same" in the log
 *   4. a second press while the server is waited for never saves twice, and what changed meanwhile is never overwritten
 * The server's .ts files are imported straight from R-one/backend (Node 22.6 or newer; older: only what the page does is checked).
 *   node tests/erp-server-qc-2-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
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
/* the new names stand in the page's list of saves only once the lead has put them there: here they are added when missing */
const NEW = { 'qc-receive': 'QC accept', 'qc-correct': 'QC correction', 'qc-checked-by': 'QC checked by', 'qc-dept-back': 'QC back from spotting' };
const server = () => { const t = src('core/erp-server.js'), at = "'qc-alteration': 'QC alteration',", more = Object.keys(NEW).filter(k => !t.includes(`'${k}':`)).map(k => ` '${k}': '${NEW[k]}',`).join('');
  if (!t.includes(at)) throw new Error('the list of saves in erp-server.js reads differently'); return t.replace(at, at + more); };
const HL = 'core/helpers.js', HI = 'core/history.js', DB = 'core/database-read.js', SP = 'core/job-work-split.js', WA = 'production/whatsapp.js', QCF = 'production/quality-control.js', LW = 'reports/last-week.js';
const CODE = [server(),
  line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'), fn(HL, 'ptNumErr'),
  fn(HI, 'lineHoldOn'), fn(HI, 'ptSame'), line(HI, 'const REJ_REASONS = '), src('core/line-hold.js'), src('production/reject-reason.js'),
  cut(SP, 'const BASE = ', '/* ---- the browser'), fn(SP, 'baseRoutePath'), fn(SP, 'baseRouteUpdates'),
  fn(WA, 'ptNow'), cut(WA, 'const ptIsoDate = ', 'function bdEdit('), fn('core/look-alike-skus.js', 'ptStampDate'), fn('production/job-work-corrections.js', 'ptStampFrom'), fn(LW, 'repRecvParts'), fn(LW, 'repRecvDated'),
  line(QCF, 'const qcNorm = '), fn(QCF, 'qcParts'), line(QCF, 'let QC_IX = '), cut(QCF, 'const qcAltTotal = ', '/* ---- what has come back'), cut(QCF, 'const qcRetOf = ', '/** Every issuance'),
  fn(QCF, 'qcSaveReturn'), cut(QCF, 'const qcUnfinishedOrders = ', "$('qcrToggle')"), line(QCF, 'const QC_DRAFTS = '), line(QCF, 'const qcDraftId = '), fn(QCF, 'qcFreshSku'), fn(QCF, 'qcSaveHeld'),
  handler(QCF, 'qciSave'), fn(QCF, 'qcEditIssue'), line(QCF, 'const QC_INBOX_FROM = '), line(QCF, 'const qcInboxFromMs = '), line(QCF, 'const qcInboxRows = '), fn(QCF, 'qcInboxEntries'), fn(QCF, 'qcPiecesOf'),
  line(QCF, 'const QC_PASS_WAIT_MS = '), fn(QCF, 'qcPassOpensAt'), fn(QCF, 'qcAltBackBySku'), fn(QCF, 'qcInboxStatuses'), cut(QCF, 'const QC_DEPTS = ', '/** `qty` of one'), fn(QCF, 'qcInboxReceive'),
  cut(QCF, 'const QC_SPLIT = ', '/*\n * The QC Check window'), fn(QCF, 'qcCorrectable'), fn(QCF, 'qcSetCheckedBy'), fn(QCF, 'qcInboxCorrect'), fn(QCF, 'qcDeptRows'), fn(QCF, 'qcDeptBack'),
  'function qcRetMsg(t, bad) { $("qcrMsg").textContent = t || ""; }\nfunction qcIssueMsg(t, bad) { $("qciMsg").textContent = t || ""; }\n',
  ';this.T = { srvLog, BASE, QC_ASKING, qcEditIssue, qcSaveReturn, qcInboxReceive, qcInboxSave, qcInboxCorrect, qcSetCheckedBy, qcDeptBack };',
].join('\n');

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const where = (node, by, eq) => Object.fromEntries(Object.entries(node || {}).filter(([, r]) => r && String(r[by]) === String(eq)));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const ADMIN = { email: ME, admin: true, tabs: [] }, EDITOR = { email: ME, prodEdit: true, tabs: ['qc'] }, STAFF = { email: ME, tabs: ['qc'] };
const ACTIONS = { 'qc-alteration': ['qcAlteration', 'checkQca'], 'qc-receive': ['qcReceive', 'checkQcReceive'], 'qc-correct': ['qcCorrect', 'checkQcCorrect'], 'qc-checked-by': ['qcCheckedBy', 'checkQcCheckedBy'], 'qc-dept-back': ['qcDeptBack', 'checkQcDeptBack'] };
let SERVER = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun };
  for (const [name, [run, check]] of Object.entries(ACTIONS)) { const m = await get('actions/' + name + '.ts'); if (typeof m[run] !== 'function' || typeof m[check] !== 'function') throw new Error(`${name}.ts does not have ${run} / ${check}`); out[name] = { run: m[run], check: m[check] }; }
  return out;
}
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(name, body, db, me) {
  const tx = async work => { const d = copy(db); return work({ query: async (text, a) => {
    if (/core\.rt_get/.test(text)) return [{ v: copy(a[1] ? where(at(d, a[0]), a[1], JSON.parse(a[2])) : at(d, a[0])) }];
    if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
    if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
    throw new Error('the made-up database does not know: ' + text);
  } }); };
  const dry = new SERVER.DryRun(tx);
  const deps = { tx: dry.tx, now: () => NOW, perms: async () => ({ admin: !!me.admin, prodEdit: !!me.prodEdit, tabs: me.tabs }), skuOf: async (sql, sku) => skuRow(sku), scrapOrderOf: async () => 'ORD-1',
    employeeOf: async (sql, type, name2) => (EMP.find(e => e[0] === type && e[1].toLowerCase() === name2.toLowerCase()) || [])[1] || null };
  try { const answer = await SERVER[name].run(ME, body, deps); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- the made-up work ---- */
const MASTER = { m1: { sku: 'TESTSKU1', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', brand: 'Brand A' } };
const skuRow = sku => Object.values(MASTER).find(m => m.sku === String(sku).trim().toUpperCase()) || null;      // TESTSKU2 is on no list: its Job Work entry says what it is
const EMP = [['Company Contractor', 'Asha Rao'], ['External Contractor', 'Binu Das']];
const DAY = '2026-12-16', job = (id, sku, more) => Object.assign({ id, sku, orderNo: 'ORD-1', empName: 'Asha Rao', articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: 'Queen', issuePieces: 10, receivedPieces: 10, receipts: [{ at: '15/12/2026, 10:00', qty: 10 }] }, more);
const chk = (id, more) => ({ [id]: Object.assign({ id, sku: 'TESTSKU1', orderNo: 'ORD-1', date: '17/12/2026, 12:20', checkedBy: 'chand', checked: 0, ok: 0, forAlteration: 0, rejected: 0, brand: 'Brand A', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', karigar: 'Asha Rao' }, more) });
const iss = more => ({ qci_1: Object.assign({ id: 'qci_1', date: '18/12/2026, 09:15', employee: 'Asha Rao', employmentType: 'Company Contractor', brand: 'Brand A', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', sku: 'TESTSKU1', pieces: 3, remarks: 'seam', addedBy: 'x', addedAt: '2026-12-18T03:45:00.000Z' }, more) });
const world = more => Object.assign({ pt_baseData: { bd_open: job('bd_open', 'TESTSKU1'), bd_new: job('bd_new', 'TESTSKU3', { orderNo: 'ORD-3' }) },
  pt_baseDone: { _ver: { [DAY]: 5 }, [DAY]: { bd_done: job('bd_done', 'TESTSKU2', { orderNo: 'ORD-2', articleType: 'Sheet', articleSubtype: 'Plain', color: 'Blue', size: 'Twin' }) } },
  pt_cuttingData: { cut_q: { id: 'cut_q', sku: 'TESTSKU4', orderNo: 'ORD-4', pieces: 6, qcDirect: true, articleType: 'Sheet', articleSubtype: 'Plain', color: 'Blue', size: 'Twin', cutDate: '14/12/2026, 09:00' } },
  pt_qcChecks: Object.assign({}, chk('qc_main', { baseId: 'bd_open', checked: 6, ok: 1, forAlteration: 4, rejected: 1, rejWhy: 'Stain' }), chk('qc_sends', { baseId: 'bd_open', checked: 4, dept: 'spotting', spotting: 4, date: '17/12/2026, 12:25' })),
  pt_qcIssuance: iss(), pt_qcReturns: {}, pt_masterDB: MASTER }, more);
/** the entry finished: nothing issued, so its split can be corrected */
const FREE = { db: world({ pt_qcIssuance: {} }) };
const DONE = { db: world({ pt_qcIssuance: {}, pt_qcChecks: chk('qc_done', { baseId: 'bd_done', sku: 'TESTSKU2', orderNo: 'ORD-2', checked: 10, ok: 8, forAlteration: 2 }) }) };

/* ---- one page ---- */
/** o: { on, mode, server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, db, me, hold: false (lineHold off), failWrite, wait } */
function page(o) {
  const db = copy(o.db || world()), boxes = {}, events = [], store = o.hold === false ? {} : { lineHold: '1' }, S = { db, events, dlg: null, sent: [] }, nothing = () => {}, me = o.me || EDITOR;
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false, classList: { toggle: nothing, add: nothing, remove: nothing, contains: () => false } });
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const listed = node => Object.keys(node || {}).map(k => Object.assign({ _key: k }, copy(node[k])));
  let n = 0;
  const maths = Object.assign(Object.create(Math), { random: () => 0.123456789 + (n++ % 50) / 100 });
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: maths, AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),        // the 5 s limit passes at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { __TEST_ERP: o.on ? { mode: o.mode || 'test' } : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { email: ME, getIdToken: async () => 'tok' } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); let a;
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      if (typeof o.server === 'function') a = await o.server(name, body, db, me);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other' || !SERVER) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = await trial(name, body, db, me);
      return { status: 200, json: async () => copy(a) };
    },
    $: box, esc: String, ME: copy(me), PT_NO_EDIT: 'no right', ptCanEdit: () => !!(me.admin || me.prodEdit), prOn: () => false, ptEmpsOfType: t => EMP.filter(e => e[0] === t),
    PT: { base: listed(db.pt_baseData).concat(...Object.keys(db.pt_baseDone).filter(d => d !== '_ver').map(d => listed(db.pt_baseDone[d]))), cut: listed(db.pt_cuttingData) },
    PTG: { qc: [] }, QC: { checks: listed(db.pt_qcChecks), issue: listed(db.pt_qcIssuance), ret: listed(db.pt_qcReturns) }, cutSkuOf: skuRow,
    /* ORD-0 is the oldest but made in full, ORD-9 is closed: scrapped pieces go on ORD-1, the order the server's side is told (its own choice: qc-scrap-order.test.ts) */
    ordLines: () => [{ sku: 'TESTSKU1', orderNo: 'ORD-0', open: true, pressed: 9, qty: 9 }, { sku: 'TESTSKU1', orderNo: 'ORD-9', open: false, pressed: 0, qty: 9 }, { sku: 'TESTSKU1', orderNo: 'ORD-1', open: true, pressed: 0, qty: 9 }, { sku: 'TESTSKU1', orderNo: 'ORD-5', open: true, pressed: 0, qty: 9 }],
    cutOrdersFor: () => [{ orderNo: 'ORD-5', date: '09/12/2026' }, { orderNo: 'ORD-0', date: '01/11/2026' }, { orderNo: 'ORD-9', date: '02/11/2026' }, { orderNo: 'ORD-1', date: '01/12/2026' }],
    ptGet: async p => copy(at(db, p)), ptGetFresh: async p => copy(at(db, p)), ptGetFreshWhere: async (p, by, eq) => copy(where(at(db, p), by, eq)),
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptPatch: async m => { const u = ctx.baseRouteUpdates(m).updates; write('patch', '', u); Object.keys(u).forEach(p => put(db, p, u[p])); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; events.push({ w: 'hold', p }); put(db, p, next && Object.assign({}, next, { at: NOW })); return ''; },   // only the line hold uses it
    PTD: null, ptOpenDialog: c => { S.dlg = ctx.PTD = c; }, renderQc: nothing, renderQcIssueForm: nothing, renderQcRetForm: nothing, frmRemember: nothing,
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  Object.assign(S, { ctx, T: ctx.T, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'hold'].includes(e.w)), said: () => ['qciMsg', 'qcrMsg', 'qcMsg'].map(id => box(id).textContent), busy: () => box('qciSave').disabled || box('qcrSave').disabled });
  S.T.BASE.where = new Map(Object.entries(db.pt_baseDone).filter(([d]) => d !== '_ver').flatMap(([d, rows]) => Object.keys(rows).map(id => [id, d])));
  S.T.BASE.openIds = new Set(Object.keys(db.pt_baseData));
  return S;
}

/* the person's acts */
const fill = (S, v) => Object.keys(v).forEach(k => { S.box(k).value = v[k]; });
const issue = more => S => { fill(S, Object.assign({ qciType: 'External Contractor', qciEmp: 'binu das', qciSku: 'TESTSKU1', qciPcs: '1', qciRemarks: ' hem ' }, more)); return S.box('qciSave').onclick(); };
const editForm = more => Object.assign({ sku: 'TESTSKU1', employee: ' Binu Das ', pieces: '4', remarks: ' again ', date: '2026-12-18' }, more);
const opened = S => { if (!S.dlg) S.T.qcEditIssue('qci_1'); return S.dlg; };      // pressed again = the same pop-up's button, not a new pop-up
const editIssue = more => S => opened(S).onSave(editForm(more));
const delIssue = S => opened(S).onDelete();
const back = more => S => { fill(S, Object.assign({ qcrPick: 'qci_1', qcrBy: 'Chand', qcrPcs: '2', qcrOk: '2', qcrRej: '0', qcrRemarks: ' ok ', qcrWhy: '', qcrNote: '' }, more)); return S.T.qcSaveReturn(); };
const split = more => Object.assign({ passed: '7', forAlteration: '1', rejected: '1', spotting: '', touching: '1', checkedBy: 'dev', remarks: '', rejWhy: 'Stain', rejNote: '', date: '2026-12-17' }, more);
const accept = id => S => S.T.qcInboxReceive(id), correct = (id, more) => S => S.T.qcInboxCorrect(id, split(more)), name = S => S.T.qcSetCheckedBy('bd_open', ' dev ');
const dept = (qty, rej, why) => S => S.T.qcDeptBack('qc_sends', qty, rej, why && { why, note: '' });
const noOrder = { db: world({ pt_qcChecks: Object.assign({}, world().pt_qcChecks, chk('qc_sends', { baseId: 'bd_open', checked: 4, dept: 'spotting', spotting: 4, orderNo: '' })) }) };

/* [what is done, the save it is, the page, the person's act] */
const SAVES = [
  ['issued for alteration', 'qc-alteration', {}, issue()],
  ['issued, the switch lineHold off', 'qc-alteration', { hold: false }, issue()],
  ['issued: an item on no master, only in completed Job Work', 'qc-alteration', DONE, issue({ qciSku: 'TESTSKU2', qciPcs: '2' })],
  ['an issue edited by somebody who is not an admin (the date box says its own day)', 'qc-alteration', {}, editIssue()],
  ['an issue moved to another day by an admin', 'qc-alteration', { me: ADMIN }, editIssue({ date: '2026-12-19' })],
  ['an issue deleted', 'qc-alteration', { me: ADMIN }, delIssue],
  ['pieces back, all mended', 'qc-alteration', {}, back()],
  ['pieces back, the split not said', 'qc-alteration', {}, back({ qcrOk: '', qcrRej: '' })],
  ['pieces back, one still wrong: scrapped on the oldest order', 'qc-alteration', {}, back({ qcrOk: '1', qcrRej: '1', qcrWhy: 'Other', qcrNote: 'torn' })],
  ['pieces back, one still wrong, the switch lineHold off', 'qc-alteration', { hold: false }, back({ qcrOk: '1', qcrRej: '1' })],
  ['QC Accept', 'qc-receive', { me: STAFF }, accept('bd_new')],
  ['QC Accept on a completed entry', 'qc-receive', { me: STAFF }, accept('bd_done'), true],
  ['QC Accept on pieces cut straight to QC', 'qc-receive', { me: STAFF }, accept('cut_q')],
  ['a finished QC pass corrected', 'qc-correct', FREE, correct('bd_open')],
  ['corrected on a completed entry, another day (admin)', 'qc-correct', Object.assign({ me: ADMIN }, DONE), correct('bd_done', { date: '2026-12-18', rejWhy: 'Other', rejNote: 'hole' }), true],
  ['corrected, the switch lineHold off, some pieces left out', 'qc-correct', Object.assign({ hold: false }, FREE), S => { const v = split({ passed: '3' }); delete v.rejWhy; delete v.rejNote; return S.T.qcInboxCorrect('bd_open', v); }],
  ['Checked by', 'qc-checked-by', {}, name],
  ['back from spotting, passed', 'qc-dept-back', { me: STAFF }, dept('3', false)],
  ['back from spotting, rejected', 'qc-dept-back', { me: STAFF }, dept('2', true, 'Stain')],
  ['rejected, and the send names no order', 'qc-dept-back', noOrder, dept('2', true, 'Stain')],
  ['rejected, the switch lineHold off', 'qc-dept-back', Object.assign({ hold: false }, noOrder), dept('2', true)],
];
/** One figure of a server's answer made wrong. */
function bump(a) {
  const real = a.changes.filter(c => !/^pt_trash\//.test(c.p));      // the recycle bin's copy is not compared
  for (const c of real) {
    if (c.v && typeof c.v === 'object') { const k = ['pieces', 'received', 'ok'].find(q => typeof c.v[q] === 'number'); if (k) { c.v[k]++; return a; } }
    if (/qcReceivedPcs$/.test(c.p)) { c.v++; return a; }
    if (/checkedBy$/.test(c.p)) { c.v = 'nobody'; return a; }
  }
  if (real.length === 1 && real[0].v == null) { real[0].p += '9'; return a; }      // a delete: of another entry
  throw new Error('nothing to make wrong');
}
/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number), reads = major > 22 || (major === 22 && minor >= 6);
    if (!process.env.ERP_TS_ASKED && reads) {       // Node 22.6 to 22.17 reads .ts only when asked to: once more, asked
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    if (reads) ok('the server\'s actions can be loaded', false, e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only what the page does is checked.`);
  }

  for (const [what, act, o, go, done] of SAVES) {
    console.log(`== ${act}: ${what} ==`);
    const run = async more => { const S = page(Object.assign({}, o, more)); let ret; try { ret = await go(S); } catch (e) { ret = 'threw: ' + e.message; } S.end = { ret: ret === undefined ? null : ret, said: S.said(), db: S.db, steps: S.events.filter(e => e.w !== 'ask'), qc: copy(S.ctx.QC), busy: S.busy() }; return S; };
    const off = await run({ server: 'other' });
    ok('off: the page saves once, nothing is asked, nothing is logged', off.writes().length === 1 && !off.sent.length && !off.log().length && !off.end.ret && !off.end.busy, JSON.stringify([off.end.ret, off.end.said, off.writes(), off.sent]));
    const on = await run({ on: true, server: 'real' });
    ok('on: the same writes, words and answer', same(on.end, off.end), JSON.stringify(on.end) + ' / ' + JSON.stringify(off.end));
    const steps = on.events.map(e => e.w), ask = steps.indexOf('ask'), first = steps.findIndex(w => !['ask', 'hold'].includes(w)), body = (on.sent[0] || { body: {} }).body;
    ok('asked once, by its own name, at the trial address, before the write', on.sent.length === 1 && on.sent[0].name === act && on.sent[0].url.endsWith('/erp/dry/' + act) && ask < first, JSON.stringify([steps, on.sent]));
    ok(done ? 'it names the day the completed entry lives under' : 'it names no completed day', done ? body.doneDay === DAY : !body.doneDay, String(body.doneDay));
    if (SERVER) {
      ok('it passes the action\'s own check', SERVER[act].check(body) === '', SERVER[act].check(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
      const w = await run({ on: true, server: async (n, b, db, me) => bump(await trial(n, b, db, me)) }), d = w.log().slice(-1)[0] || {};
      ok('one figure changed on the server is found, and the page saves the same', d.kind === 'differs' && d.n >= 1 && same(w.end, off.end), JSON.stringify(d));
    }
    for (const s of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server: s }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[s]}: the page saves the same`, same(S.end, off.end) && l.kind === (s === 'down' || s === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, S.end.said, l]));
    }
    const live = await run({ on: true, mode: 'live', server: 'other' });
    ok('live: nothing is asked', !live.sent.length && same(live.end, off.end), JSON.stringify(live.sent));

    /* pressed again while the server is waited for */
    const g = gate(), S = page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })), a = go(S); await tick();
    const words = () => S.said().join(' '), b = String((await go(S)) || '') + words();
    ok('pressed again while it waits: told to wait', /still being saved/.test(b) && !S.writes().length, b);
    g.open(); await a;
    ok('…one write, the first, and nothing left held', S.writes().length === 1 && !S.T.QC_ASKING.size && !S.busy(), JSON.stringify([S.writes().length, S.busy()]));
    const f = async on2 => { const P = page(Object.assign({}, o, { on: on2, server: 'other', failWrite: true })); let ret; try { ret = await go(P); } catch (e) { ret = 'threw: ' + e.message; } return [ret === undefined ? null : ret, P.said(), P.busy(), P.T.QC_ASKING.size]; }, f0 = await f(false), f1 = await f(true);
    ok('a save that fails says the same with the check on and off', same(f0, f1) && /offline/.test(JSON.stringify(f0)) && !f1[2] && !f1[3], JSON.stringify([f0, f1]));
  }

  console.log('== a page check that says no: nothing is asked ==');
  { const no = async (what, o, go) => { const S = page(Object.assign({}, o, { on: true, server: 'other' })); await go(S); ok(what, !S.sent.length && !S.writes().length, JSON.stringify(S.sent)); };
    await no('more issued than flagged', {}, issue({ qciPcs: '2' }));
    await no('an issue edited past what is flagged', {}, editIssue({ pieces: '5' }));
    await no('more back than is out', {}, back({ qcrPcs: '4', qcrOk: '4' }));
    await no('still wrong without a reason', {}, back({ qcrOk: '1', qcrRej: '1' }));
    await no('QC Accept on an entry that waits for nothing', {}, accept('bd_open'));
    await no('a correction by somebody without the right', Object.assign({ me: STAFF }, FREE), correct('bd_open'));
    await no('a correction below what is issued for alteration', {}, correct('bd_open'));
    await no('nobody picked as Checked by', {}, S => S.T.qcSetCheckedBy('bd_open', ' '));
    await no('more back from spotting than is there', {}, dept('5', false)); }

  console.log('== changed by somebody else while the server is waited for: nothing is saved, and it says so ==');
  const meanwhile = async (what, o, go, change, re) => { const g = gate(), S = page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })), a = Promise.resolve(go(S)).catch(e => 'threw: ' + e.message); await tick(); change(S); g.open(); const r = String((await a) || '') + ' ' + S.said().join(' ');
    ok(what, !S.writes().length && re.test(r) && !S.T.QC_ASKING.size && !S.busy(), r + JSON.stringify(S.writes())); };
  const list = (S, k, id, more) => { S.ctx.QC[k] = S.ctx.QC[k].map(r => (r.id === id ? Object.assign({}, r, more) : r)); }, add = (S, k, v) => { S.ctx.QC[k] = S.ctx.QC[k].concat(v); }, MOVED = /in the meantime/;
  await meanwhile('issue: the pieces were issued', {}, issue(), S => add(S, 'issue', { id: 'qci_2', sku: 'TESTSKU1', pieces: 1 }), /only 0 piece/);
  await meanwhile('edit an issue: it was changed', {}, editIssue(), S => list(S, 'issue', 'qci_1', { pieces: 1 }), MOVED);
  await meanwhile('edit an issue: others were issued', {}, editIssue(), S => add(S, 'issue', { id: 'qci_2', sku: 'TESTSKU1', pieces: 1 }), /Only 3 piece/);
  await meanwhile('delete an issue: it was changed', { me: ADMIN }, delIssue, S => list(S, 'issue', 'qci_1', { pieces: 1 }), MOVED);
  await meanwhile('pieces back: they were booked', {}, back(), S => add(S, 'ret', { id: 'qcr_2', issuanceId: 'qci_1', received: 2 }), /Only 1 piece/);
  await meanwhile('pieces back: the order to scrap on is finished', {}, back({ qcrOk: '1', qcrRej: '1', qcrWhy: 'Stain' }), S => { S.ctx.ordLines = () => []; }, MOVED);
  await meanwhile('QC Accept: fewer wait now', { me: STAFF }, accept('bd_new'), S => { S.ctx.PT.base = S.ctx.PT.base.map(r => (r.id === 'bd_new' ? Object.assign({}, r, { receivedPieces: 8 }) : r)); }, MOVED);
  await meanwhile('correction: a piece came back from spotting', FREE, correct('bd_open'), S => add(S, 'checks', { id: 'qc_b', refId: 'qc_sends', baseId: 'bd_open', sku: 'TESTSKU1', ok: 1 }), MOVED);
  await meanwhile('correction: pieces were issued for alteration', FREE, correct('bd_open'), S => add(S, 'issue', { id: 'qci_2', sku: 'TESTSKU1', pieces: 3 }), MOVED);
  await meanwhile('Checked by: the check was corrected', {}, name, S => { S.ctx.QC.checks = S.ctx.QC.checks.filter(c => c.id !== 'qc_main'); }, MOVED);
  await meanwhile('back from spotting: somebody booked them', { me: STAFF }, dept('3', false), S => add(S, 'checks', { id: 'qc_b', refId: 'qc_sends', baseId: 'bd_open', sku: 'TESTSKU1', ok: 2 }), /only 2 piece/);
  { const g = gate(), S = page({ me: STAFF, on: true, server: g.server, wait: 5000 }), a = S.T.qcInboxReceive('bd_new'); await tick(); S.ctx.PT.base = S.ctx.PT.base.map(r => (r.id === 'bd_new' ? Object.assign({}, r, { qcReceivedAt: '22/12/2026, 11:00' }) : r)); g.open(); const r = await a;
    ok('QC Accept: somebody else pressed it: received, and not written a second time', r === '' && !S.writes().length, r); }

  console.log('== the pop-up closed, or another one opened, while the server is waited for ==');
  const pass1 = S => S.T.qcInboxSave('bd_new', { passed: '1' });
  for (const [what, o, go] of [['QC pass', { me: STAFF }, pass1], ['a correction', FREE, correct('bd_open')], ['Checked by', {}, name], ['rejected after spotting', { me: STAFF }, dept('2', true, 'Stain')],
    ['an issue edited', {}, editIssue()], ['an issue deleted', { me: ADMIN }, delIssue]]) {
    const run = async (before, after, on) => { const g = gate(), S = page(Object.assign({}, o, { on, server: g.server, wait: 5000 })); S.ctx.PTD = before; const a = Promise.resolve(go(S)).catch(e => 'threw: ' + e.message); await tick();
      if (after !== undefined) S.ctx.PTD = after; g.open(); const r = String((await a) || ''); return { S, r, n: S.writes().length }; };
    for (const [how, next] of [['closed', null], ['another one open', { title: 'B' }]]) { const x = await run({ title: 'A' }, next, true);
      ok(`${what}, ${how}: nothing is saved, and the screen says so`, x.n === 0 && /window was closed/.test(x.r) && /window was closed/.test(x.S.box('qcMsg').textContent) && !x.S.T.QC_ASKING.size, x.r + JSON.stringify(x.S.writes())); }
    const same1 = await run({ title: 'A' }, undefined, true), off = await run({ title: 'A' }, null, false);
    ok(`${what}: the same pop-up still open, or the check off: saved`, same1.n === 1 && !same1.r && off.n === 1 && !off.r, JSON.stringify([same1.r, off.r]));
  }
  { const g = gate(), S = page({ me: STAFF, on: true, server: g.server, wait: 5000 }), a = S.T.qcInboxReceive('bd_new'); await tick(); S.ctx.PTD = { title: 'B' }; g.open(); const r = await a;
    ok('QC Accept has no pop-up: one opened meanwhile does not stop it', r === '' && S.writes().length === 1, r); }

  console.log('== a correction names the checks it replaces ==');
  { const S = page(Object.assign({ on: true, server: 'real' }, FREE)); await correct('bd_open')(S);
    ok('the ids of the replaced checks are sent', same(((S.sent[0] || {}).body || {}).replace, ['qc_main', 'qc_sends']), JSON.stringify((S.sent[0] || {}).body)); }

  console.log('== what the page writes as the date of a return ==');
  { const S = page({}); await back()(S); const v = Object.values(S.db.pt_qcReturns)[0] || {};
    ok('it cannot be read as a date today (reported to the lead): the date of a return is therefore not compared', S.ctx.ptDtMs(v.date) === 0, v.date); console.log('  the date written: ' + v.date); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
