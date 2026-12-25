/* THE SERVER CHECK OF THE SHOP FLOOR'S SAVES (24 Dec): QC pass, Job Work correction requests (ask, approve, reject, close), the Job Work
 * Edit box, deleting an entry (the button, and an approved deletion request), and the edit and delete of a cutting entry. The real functions
 * of the page are cut out of their files and run on made-up SKUs and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same and says the same, whatever the server does; the question goes first
 *   3. what is sent passes the server action's own check, and the action (run for real on a made-up database, by the server's own trial
 *      code) agrees with the page: "same" in the log. Also for a COMPLETED entry, which lives under pt_baseDone/<day>
 *   4. a second press while the server is waited for never saves twice, and what changed meanwhile is never overwritten
 * The server's .ts files are imported straight from R-one/backend (Node 22.6 or newer; older: only the shape of the question is checked).
 *   node tests/erp-server-floor-test.js */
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
const HL = 'core/helpers.js', HI = 'core/history.js', DB = 'core/database-read.js', SP = 'core/job-work-split.js', ED = 'core/edit-dialog.js', LA = 'core/look-alike-skus.js';
const QCF = 'production/quality-control.js', JW = 'production/job-work-corrections.js', WA = 'production/whatsapp.js';
const CODE = [src('core/erp-server.js'),
  line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'),
  line(HL, 'const dDiff = '), line(HL, 'const PT_DATE_BACK_DAYS = '), line(HL, 'const dTodayIndia = '), line(HL, 'const ptDayWords = '), fn(HL, 'ptDateErr'), fn(HL, 'ptDateOrderErr'), fn(HL, 'ptNumErr'),
  fn(HI, 'lineHoldOn'), fn(HI, 'ptSame'), line(HI, 'const REJ_REASONS = '), src('core/line-hold.js'), src('production/reject-reason.js'),
  cut(SP, 'const BASE = ', '/* ---- the browser'), fn(SP, 'baseRoutePath'), fn(SP, 'baseRouteUpdates'),
  fn(WA, 'ptNow'), cut(WA, 'let BD_M = null;', 'function bdEdit('), line('production/job-work.js', 'const whoShort = '),
  line(QCF, 'const qcNorm = '), fn(QCF, 'qcParts'), line(QCF, 'let QC_IX = '), cut(QCF, 'const qcTookOf = ', 'const qcAltTotal'), line(QCF, 'const QC_DRAFTS = '), line(QCF, 'const qcDraftId = '),
  fn(QCF, 'qcFreshSku'), fn(QCF, 'qcSaveHeld'), cut(QCF, 'const QC_DEPTS = ', '/** `qty` of one'), cut(QCF, 'const QC_SPLIT = ', '/** Why this split'), fn(QCF, 'qcInboxRefusal'), fn(QCF, 'qcCheckRecords'),
  line(QCF, 'const QC_ASKING = '), line(QCF, 'const QC_WAIT = '), fn(QCF, 'qcPassTry'), fn(QCF, 'qcInboxSave'),
  cut(JW, 'let JWC = ', 'function jwCorrBadge('), fn(JW, 'ptStampFrom'), handler(JW, 'bdmSave'), cut(JW, 'let APV = null;', '$(\'bdmAsk\').onclick'), handler(JW, 'bdmDelete'),
  cut(LA, 'const ptMonthKey = ', 'const cutMonthFrozen = '), line(LA, 'const cutMonthFrozen = '), line('masters/master-database-edit.js', 'const mdbNum = '),
  fn(ED, 'cutOrderOptions'), fn(ED, 'cutBelowIssued'), line(ED, 'const cutGoodOf = '), line(ED, 'const CUT_ASKING = '), line(ED, 'const CUT_WAIT = '), line(ED, 'const CUT_MOVED = '),fn(ED, 'cutTry'), fn(ED, 'cutEdit'),
  ';this.T = { srvLog, BASE, QC_ASKING, JW_ASKING, CUT_ASKING, qcInboxSave, jwCorrAsk, jwCorrApprove, jwCorrReject, jwCorrClose, apvAnswer, cutEdit, open: r => { BD_M = r; }, opened: () => BD_M, setReqs: v => { JWC.rows = v; } };',
].join('\n');

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const where = (node, by, eq) => Object.fromEntries(Object.entries(node || {}).filter(([, r]) => r && String(r[by]) === String(eq)));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const ADMIN = { email: ME, admin: true, tabs: [] }, EDITOR = { email: ME, prodEdit: true, tabs: ['pbase', 'qc'] }, STAFF = { email: ME, tabs: ['pbase', 'qc'] };

/* The server's actions, by the name the page asks for: [file, action, check of the input]. */
const ACTIONS = {
  'qc-pass': ['qc-pass', 'qcPass', 'checkQcInput'], 'job-work-correction': ['job-work-correction', 'jobWorkCorrection', 'checkJwcInput'],
  'edit-job-work': ['job-work', 'editJobWork', 'checkEditInput'], 'delete-job-work': ['job-work', 'deleteJobWork', ''], cutting: ['cutting', 'cutting', 'checkCutting'],
};
/* What each question must carry, for a Node that cannot read the server's files. */
const SHAPE = {
  'qc-pass': b => !!b.baseId && typeof b.fromCut === 'boolean' && ['passed', 'forAlteration', 'rejected', 'spotting', 'touching'].some(k => Number(b[k]) > 0),
  'job-work-correction': b => typeof b.lineHold === 'boolean' && (b.op === 'ask' ? !!(b.rowId && b.why) : ['approve', 'reject', 'close'].includes(b.op) && /^jwc_/.test(b.id)),
  'edit-job-work': b => !!b.id && !!b.change.empName && Number.isInteger(b.change.issuePieces), 'delete-job-work': b => typeof b.id === 'string' && !!b.id,
  cutting: b => !!b.id && (b.op === 'delete' || (b.op === 'edit' && Number.isInteger(b.pieces) && !!b.fabric)),
};
let SERVER = null;      // { name: { run, check } }, DryRun and jobWorkDeps, once imported
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), files = {};
  const out = { DryRun: (await get('dry-run.ts')).DryRun, jobWorkDeps: (await get('actions/job-work-deps.ts')).jobWorkDeps };
  for (const [name, [file, run, check]] of Object.entries(ACTIONS)) {
    const m = files[file] || (files[file] = await get('actions/' + file + '.ts'));
    if (typeof m[run] !== 'function' || (check && typeof m[check] !== 'function')) throw new Error(`${file}.ts does not have ${run} / ${check}`);
    out[name] = { run: m[run], check: check ? m[check] : null };
  }
  return out;
}
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(name, body, db, me) {
  const tx = async work => {
    const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) return [{ v: copy(a[1] ? where(at(d, a[0]), a[1], JSON.parse(a[2])) : at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new SERVER.DryRun(tx), now = () => NOW, fine = async () => '';
  /* the door gives these; the SKU lookup is not given to qc-pass today, which reads the master itself */
  const deps = Object.assign({ tx: dry.tx, now, perms: async () => ({ admin: !!me.admin, prodEdit: !!me.prodEdit, tabs: me.tabs }) }, SERVER.jobWorkDeps(ME, now),
    { orderCapErr: fine, cutGuard: fine, belowIssued: fine }, name === 'qc-pass' ? {} : { skuOf: async (sql, sku) => skuRow(sku) });
  try { const answer = await SERVER[name].run(ME, body, deps); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- the made-up work ---- */
const MASTER = { m1: { sku: 'TESTSKU1', articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', brand: 'Brand A' }, m2: { sku: 'TESTSKU2', articleType: 'Sheet', subtype: 'Plain', color: 'Blue', size: 'Twin', brand: 'Brand B' } };
const skuRow = sku => Object.values(MASTER).find(m => m.sku === String(sku).trim().toUpperCase()) || null;
const EMP = [['Company Contractor', 'Asha Rao', 'Stitching', ''], ['External Contractor', 'Binu Das', 'Cutting', '']];
const OPEN = { id: 'bd_open', empType: 'Company Contractor', empName: 'Asha Rao', sku: 'TESTSKU1', orderNo: 'ORD-1', articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: 'Queen', issuePieces: 10, receivedPieces: 6,
  rejectionPieces: 0, pendingPieces: 4, issueDate: '10/12/2026, 10:15', receivingDate: '', frozen: false, remarks: 'first', receipts: [{ at: '15/12/2026, 10:00', qty: 6 }], addedBy: 'x', addedAt: '2026-12-10T04:45:00.000Z' };
const DAY = '2026-12-16', DONE = Object.assign({}, OPEN, { id: 'bd_done', sku: 'TESTSKU2', orderNo: 'ORD-2', articleType: 'Sheet', articleSubtype: 'Plain', color: 'Blue', size: 'Twin', receivedPieces: 10, pendingPieces: 0, frozen: true,
  receivingDate: '16/12/2026, 17:00', receipts: [{ at: '16/12/2026, 17:00', qty: 10 }] });
const CUTS = { cut_1: { id: 'cut_1', sku: 'TESTSKU1', orderNo: 'ORD-1', pieces: 10, articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: 'Queen', fabricWidth: 'Sheeting 82', fabricUsed: 20, fabricWaste: 1, remarks: 'r', cutDate: '05/12/2026, 09:15', addedBy: 'x' },
  cut_q: { id: 'cut_q', sku: 'TESTSKU2', orderNo: 'ORD-3', pieces: 6, qcDirect: true, articleType: 'Sheet', articleSubtype: 'Plain', color: 'Blue', size: 'Twin', fabricWidth: 'Sheeting 82', cutDate: '14/12/2026, 09:00', addedBy: 'x' } };
const ask = (id, row, more) => ({ ['jwc_' + id]: Object.assign({ id: 'jwc_' + id, rowId: row.id, sku: row.sku, empName: row.empName, orderNo: row.orderNo, snapshot: row, change: {}, why: 'counted wrong', by: 'staff@example.test', at: '2026-12-20T05:00:00.000Z', status: 'pending' }, more) });
const world = more => Object.assign({ pt_baseData: { bd_open: OPEN }, pt_baseDone: { _ver: { [DAY]: 5 }, [DAY]: { bd_done: DONE } }, pt_cuttingData: CUTS, pt_qcChecks: {}, pt_masterDB: MASTER, pt_empList: EMP,
  pt_accLedger: { acc_auto_bd_open: { qty: 2 } }, pt_rateList: [['Quilt', 'AC', 'Queen', 'Company Contractor', '12.5'], ['Sheet', 'Plain', 'Twin', 'Company Contractor', '4']], pt_jwCorrReqs: {} }, more);

/* ---- one page ---- */
/** o: { on (the check), mode, server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, db, me, hold: false (the switch lineHold off), boxes, failWrite, failRead } */
function page(o) {
  const db = copy(o.db || world()), boxes = {}, events = [], store = o.hold === false ? {} : { lineHold: '1' }, S = { db, events, dlg: null, sent: [] }, nothing = () => {}, me = o.me || ADMIN;
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false, classList: { toggle: nothing, add: nothing, remove: nothing } });
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const maths = Object.assign(Object.create(Math), { random: () => 0.123456789 });
  const listed = node => Object.keys(node || {}).map(k => Object.assign({ _key: k }, copy(node[k])));
  const del = async p => { write('delete', p, null); put(db, p, null); };
  const took = id => ctx.QC.checks.reduce((n, c) => n + (c && c.baseId === id ? c.checked : 0), 0);
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: maths, AbortController, clearTimeout,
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
    $: box, esc: String, confirm: () => true, ME: copy(me), PT_NO_EDIT: 'no right', ptCanEdit: () => !!(me.admin || me.prodEdit),
    PT: { base: listed(db.pt_baseData).concat(...Object.keys(db.pt_baseDone || {}).filter(d => d !== '_ver').map(d => listed(db.pt_baseDone[d]))), cut: listed(db.pt_cuttingData) },
    PTG: { qc: [], freeze: copy(db.pt_cuttingFreezes) || {} }, QC: { checks: listed(db.pt_qcChecks), issue: [] },
    /* what waits for QC, in short: pieces back (or cut straight to QC) less the checks against the entry */
    qcInboxRows: () => ctx.PT.base.map(r => ({ r, wait: r.receivedPieces - took(r.id) }))
      .concat(ctx.PT.cut.filter(c => c.qcDirect).map(c => ({ r: { id: c.id, sku: c.sku, orderNo: c.orderNo, articleType: c.articleType, articleSubtype: c.articleSubtype, color: c.color, size: c.size, empName: 'Cut after embroidery', receivedPieces: c.pieces, fromCut: true }, wait: c.pieces - took(c.id) }))).filter(x => x.wait > 0),
    cutSkuOf: skuRow, mdbFetchSku: async () => null, bdGuard: () => '', cutGuard: () => '', cutOrdersFor: () => [], obIssueOfCut: () => 0, obPressQty: () => 0, obCutQty: () => 10,
    ptGet: async p => { events.push({ w: 'get', p }); if (o.failRead && o.failRead.test(p)) throw new Error('no line'); return copy(at(db, p)); },
    ptGetFresh: async p => copy(at(db, p)), ptGetFreshWhere: async (p, by, eq) => copy(where(at(db, p), by, eq)),
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); }, ptDelete: del,
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; events.push({ w: 'hold', p }); put(db, p, next && Object.assign({}, next, { at: NOW })); return ''; },   // only the line hold uses it here
    ptUnconsumeZippers: id => del('pt_accLedger/acc_auto_' + id), ptUnconsumeRuffle: id => del('pt_fabInvLedger/fab_ruf_' + id),
    PTD: null, ptOpenDialog: c => { S.dlg = ctx.PTD = c; }, jwCorrBadge: nothing, renderPbase: nothing, renderPcut: nothing,
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  Object.assign(S, { ctx, T: ctx.T, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'get', 'hold'].includes(e.w)), said: () => ['bdmMsg', 'pbMsg', 'pcMsg'].map(id => box(id).textContent) });
  S.T.setReqs(copy(db.pt_jwCorrReqs) || {});
  S.T.BASE.where = new Map(Object.entries(db.pt_baseDone || {}).filter(([d]) => d !== '_ver').flatMap(([d, rows]) => Object.keys(rows).map(id => [id, d])));
  S.T.BASE.openIds = new Set(Object.keys(db.pt_baseData || {}));
  S.row = id => ctx.PT.base.find(r => r.id === id);
  return S;
}

/* the Edit box, filled in from the entry and then changed */
const editBox = (S, id, more) => {
  const r = S.row(id), iso = v => (v ? v.slice(6, 10) + '-' + v.slice(3, 5) + '-' + v.slice(0, 2) : '');
  const v = Object.assign({ Name: r.empName, Type: r.empType, Issue: r.issuePieces, Recv: r.receivedPieces, Rej: r.rejectionPieces, Sku: r.sku, Remarks: r.remarks, IssueDate: iso(r.issueDate), RecvDate: iso(r.receivingDate), Why: '', Note: '' }, more);
  Object.keys(v).forEach(k => { S.box('bdm' + k).value = String(v[k]); });
  S.T.open(r);
};
const editSave = (id, more) => S => { editBox(S, id, more); return S.box('bdmSave').onclick(); };
const del = id => S => { S.T.open(S.row(id)); return S.box('bdmDelete').onclick(); };
const cutForm = more => Object.assign({ orderNo: 'ORD-1', pieces: '8', fabricWidth: 'Sheeting 82', fabricUsed: '18.5', fabricWaste: '', fabricWasteWidth: '', remarks: ' second ', cutDate: '2026-12-05' }, more);
const cutSave = more => S => { S.T.cutEdit('cut_1'); return S.dlg.onSave(cutForm(more)); };
const cutDel = S => { S.T.cutEdit('cut_1'); return S.dlg.onDelete(); };
const answer = (id, row, more) => ({ db: world({ pt_jwCorrReqs: ask(id, row, more) }) });
const form = more => Object.assign({ empName: 'Asha Rao', issuePieces: '10', receivedPieces: '6', rejectionPieces: '0', remarks: 'first', sku: 'TESTSKU1', issueDate: '2026-12-10', receivingDate: '', rejWhy: '', rejNote: '' }, more);
const APPROVALS = { db: world({ pt_approvals: { bd_open: { id: 'bd_open', type: 'del_entry', at: '2026-12-20T05:00:00.000Z', by: 'staff@example.test', data: OPEN } } }) };

/* [what is done, the save it is, the page, the person's act, how many writes (1), is it about a completed entry] */
const SAVES = [
  ['pieces passed', 'qc-pass', { me: STAFF }, S => S.T.qcInboxSave('bd_open', { passed: '4', checkedBy: 'lead', date: '2026-12-22' })],
  ['some passed, some for alteration, rejected, to spotting and to touching', 'qc-pass', {}, S => S.T.qcInboxSave('bd_open', { passed: '1', forAlteration: '1', rejected: '1', rejWhy: 'Other', rejNote: 'pulled thread', spotting: '1', touching: '2', remarks: ' look ' })],
  ['pieces of a completed entry, checked on another day (admin)', 'qc-pass', {}, S => S.T.qcInboxSave('bd_done', { passed: '10', date: '2026-12-20' }), 1, true],
  ['pieces cut straight to QC', 'qc-pass', {}, S => S.T.qcInboxSave('cut_q', { passed: '6' })],
  ['with the switch lineHold off the id is made at the last moment', 'qc-pass', { hold: false }, S => S.T.qcInboxSave('bd_open', { passed: '2', touching: '1' })],
  ['a change is asked for', 'job-work-correction', { me: STAFF }, S => S.T.jwCorrAsk('bd_open', form({ receivedPieces: '8', rejectionPieces: '1', rejWhy: 'Stain' }), ' counted wrong ', '')],
  ['the deletion of a completed entry is asked for', 'job-work-correction', { me: STAFF }, S => S.T.jwCorrAsk('bd_done', form(), 'entered twice', 'delete'), 1, true],
  ['a change is approved, which completes the entry', 'job-work-correction', Object.assign({ me: EDITOR }, answer('q1', OPEN, { change: { receivedPieces: '10' } })), S => S.T.jwCorrApprove('jwc_q1')],
  ['a change of a completed entry is approved, with rejected pieces', 'job-work-correction', answer('q2', DONE, { change: { receivedPieces: '9', rejectionPieces: '1', rejWhy: 'Stain' } }), S => S.T.jwCorrApprove('jwc_q2'), 1, true],
  ['a deletion is approved: the zipper line goes too', 'job-work-correction', answer('q3', OPEN, { kind: 'delete' }), S => S.T.jwCorrApprove('jwc_q3')],
  ['the deletion of a completed entry is approved', 'job-work-correction', answer('q4', DONE, { kind: 'delete' }), S => S.T.jwCorrApprove('jwc_q4'), 1, true],
  ['a request is refused', 'job-work-correction', answer('q5', OPEN, { change: { receivedPieces: '7' } }), S => S.T.jwCorrReject('jwc_q5', ' not so ')],
  ['a request is closed, with the pay difference', 'job-work-correction', answer('q6', DONE, { change: { receivedPieces: '8' } }), S => S.T.jwCorrClose('jwc_q6'), 1, true],
  ['more received in the Edit box', 'edit-job-work', {}, editSave('bd_open', { Recv: 8, Remarks: ' late ' })],
  ['the Edit box completes the entry', 'edit-job-work', {}, editSave('bd_open', { Recv: 9, Rej: 1, Why: 'Stain' })],
  ['the SKU and the issue date are put right (admin)', 'edit-job-work', {}, editSave('bd_open', { Sku: 'testsku2', IssueDate: '2026-12-09' })],
  ['another karigar and more issued, by somebody who is not an admin', 'edit-job-work', { me: EDITOR }, editSave('bd_open', { Name: 'Binu Das', Type: 'External Contractor', Issue: 12 })],
  ['a completed entry, some of it rejected after all', 'edit-job-work', {}, editSave('bd_done', { Recv: 8, Rej: 2, Why: 'Other', Note: 'torn seam' }), 1, true],
  ['an entry with a zipper line is deleted', 'delete-job-work', {}, del('bd_open'), 3],
  ['a completed entry is deleted', 'delete-job-work', {}, del('bd_done'), 3, true],
  ['a deletion request is approved', 'delete-job-work', APPROVALS, S => S.T.apvAnswer('bd_open', true), 4],
  ['fewer pieces, other cloth figures', 'cutting', {}, cutSave()],
  ['moved to another order and day', 'cutting', {}, cutSave({ orderNo: 'ORD-9', cutDate: '2026-12-07' })],
  ['deleted', 'cutting', {}, cutDel],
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
    /* A Node that should read them and cannot is a failure, not something to pass over. */
    if (major > 22 || (major === 22 && minor >= 6)) ok('the server\'s actions can be loaded', false, e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only the shape of each question is checked.`);
  }

  for (const [what, name, o, act, n, done] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    /* the check itself may read (the entry's stock lines); what is compared is what is written, said and returned */
    const run = async more => { const S = page(Object.assign({}, o, more)); let ret; try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; } S.end = { ret: ret === undefined ? null : ret, said: S.said(), db: S.db, steps: S.events.filter(e => !['ask', 'get'].includes(e.w)) }; return S; };
    const off = await run({ server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === (n || 1) && !off.sent.length && !off.log().length && !off.end.ret && !/^Not /.test(off.end.said[0]), JSON.stringify([off.end.ret, off.end.said, off.writes(), off.sent]));

    const on = await run({ on: true, server: 'real' });
    ok('on: the same writes, words and answer', same(on.end, off.end), JSON.stringify(on.end) + ' / ' + JSON.stringify(off.end));
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), first = on.events.findIndex(e => !['ask', 'get', 'hold'].includes(e.w));
    ok('asked once, by its own name, at the trial address, before the write', asks.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && asks[0] < first, JSON.stringify(on.events.map(e => e.w)));
    const body = (on.sent[0] || { body: {} }).body;
    ok('the question has the shape the action asks for', !!on.sent.length && SHAPE[name](body), JSON.stringify(body));
    ok(done ? 'it names the day the completed entry lives under' : 'it names no completed day', done ? body.doneDay === DAY : !body.doneDay, String(body.doneDay));
    if (SERVER) {
      if (SERVER[name].check) ok('it passes the action\'s own check', SERVER[name].check(body) === '', SERVER[name].check(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && l.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, S.end.said, l]));
    }
  }

  console.log('== a difference is found, and the live ERP never asks ==');
  if (SERVER) {
    const wrong = async (name, body, db, me) => { const a = await trial(name, body, db, me); a.changes[0].v.ok++; return a; };
    const S = page({ on: true, server: wrong }); await S.T.qcInboxSave('bd_open', { passed: '4' });
    const l = S.log().slice(-1)[0] || {};
    ok('one piece more passed on the server is named', l.kind === 'differs' && l.n === 1 && /\/ok: page 4 \/ server 5/.test(l.first[0]), JSON.stringify(l));
  }
  { const S = page({ on: true, mode: 'live', server: 'other' }); await S.T.qcInboxSave('bd_open', { passed: '4' }); await editSave('bd_open', { Recv: 7 })(S); await cutDel(S);
    ok('live: three saves, no question', S.writes().length === 3 && !S.sent.length, JSON.stringify(S.sent)); }

  console.log('== a page check that says no: nothing is asked ==');
  { const no = async (what, o, act) => { const S = page(Object.assign({}, o, { on: true, server: 'other' })); await act(S); ok(what, !S.sent.length && !S.writes().length, JSON.stringify(S.sent)); };
    const CHECKED = { qc_a: { id: 'qc_a', baseId: 'bd_open', sku: 'TESTSKU1', checked: 5 } };
    await no('more passed than wait', {}, S => S.T.qcInboxSave('bd_open', { passed: '7' }));
    await no('rejected without a reason', {}, S => S.T.qcInboxSave('bd_open', { rejected: '1' }));
    await no('a request that changes nothing', { me: STAFF }, S => S.T.jwCorrAsk('bd_open', form(), 'why', ''));
    await no('approved by somebody without the right', Object.assign({ me: STAFF }, answer('q1', OPEN, { change: { receivedPieces: '7' } })), S => S.T.jwCorrApprove('jwc_q1'));
    await no('received below what QC took', { db: world({ pt_qcChecks: CHECKED }) }, editSave('bd_open', { Recv: 4 }));
    await no('an entry QC took from is not deleted', { db: world({ pt_qcChecks: CHECKED }) }, del('bd_open'));
    await no('a delete the person cancels', {}, S => { S.ctx.confirm = () => false; return del('bd_open')(S); });
    await no('a cutting entry of a frozen month', { db: world({ pt_cuttingFreezes: { '2026-12': true } }) }, cutSave()); }

  console.log('== the entry\'s stock lines cannot be read ==');
  { const S = page({ on: true, server: 'other', failRead: /^pt_accLedger/ }); await del('bd_open')(S); const l = S.log().slice(-1)[0] || {};
    ok('nothing is compared, it says so, and the entry is deleted all the same', !S.sent.length && l.kind === 'none' && /stock lines/.test(l.text) && !S.db.pt_baseData.bd_open, JSON.stringify(l)); }

  console.log('== pressed again, or changed by somebody, while the server is waited for ==');
  const slow = o => { const g = gate(), S = page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.open = g.open; return S; };
  const WAIT = /still being saved/, MOVED = /in the meantime/, caught = p => p.catch(e => 'threw: ' + e.message);
  const now = (S, id, more) => { S.ctx.PT.base = S.ctx.PT.base.map(r => (r.id === id ? Object.assign({}, r, more) : r)); };
  { const S = slow(), a = S.T.qcInboxSave('bd_open', { passed: '3' }); await tick(); const b = await S.T.qcInboxSave('bd_open', { passed: '2' }); S.open(); const r = await a;
    ok('QC pass: a second pass of the SKU is told to wait, one is saved', r === '' && WAIT.test(b) && S.writes().length === 1, JSON.stringify([r, b]));
    S.ctx.Math.random = () => 0.987654321;   // the clock stands still here: without another number the second check would get the first one's id
    ok('…and afterwards the rest can be passed',(await S.T.qcInboxSave('bd_open', { passed: '3' })) === '' && S.writes().length === 2); }
  { const S = slow(), a = caught(S.T.qcInboxSave('bd_open', { passed: '3' })); await tick(); S.ctx.QC.checks.push({ id: 'qc_b', baseId: 'bd_open', sku: 'TESTSKU1', checked: 5 }); S.open(); const r = await a;
    ok('QC pass: somebody else passed them meanwhile: nothing is saved, and it says why', /only 1 piece/.test(r) && !S.writes().length && !S.T.QC_ASKING.size, r); }
  { const S = slow(), a = editSave('bd_open', { Recv: 8 })(S); await tick(); await S.box('bdmSave').onclick(); const b = S.said()[0]; await S.box('bdmDelete').onclick(); const c = S.said()[0];
    ok('Edit box: Save again and Delete are told to wait', WAIT.test(b) && WAIT.test(c) && !S.writes().length, JSON.stringify([b, c]));
    S.open(); await a; ok('…one write, the first', S.writes().length === 1 && S.db.pt_baseData.bd_open.receivedPieces === 8); }
  { const S = slow(), a = editSave('bd_open', { Recv: 8 })(S); await tick(); now(S, 'bd_open', { receivedPieces: 7, pendingPieces: 3 }); S.open(); await a;
    ok('Edit box: a receipt was saved meanwhile: it is not overwritten, and the button is free again', MOVED.test(S.said()[0]) && !S.writes().length && S.box('bdmSave').disabled === false && !S.T.JW_ASKING.size, S.said()[0]); }
  { const S = slow(), a = editSave('bd_open', { Recv: 8 })(S); await tick(); S.ctx.PT.base = copy(S.ctx.PT.base); S.open(); await a;
    ok('Edit box: the list read again with the same entry in it is no reason to refuse', S.writes().length === 1, S.said()[0]); }
  { const S = slow(), a = del('bd_open')(S); await tick(); S.ctx.QC.checks = [{ id: 'qc_b', baseId: 'bd_open', sku: 'TESTSKU1', checked: 1 }]; S.open(); await a;
    ok('Delete: QC took a piece meanwhile: nothing is deleted', MOVED.test(S.said()[0]) && !S.writes().length && !!S.db.pt_baseData.bd_open, S.said()[0]); }
  { const S = slow(answer('q3', OPEN, { kind: 'delete' })), a = S.T.jwCorrApprove('jwc_q3'); await tick();
    const b = [await S.T.jwCorrApprove('jwc_q3'), await S.T.jwCorrReject('jwc_q3', 'no'), await S.T.jwCorrClose('jwc_q3')]; S.open(); const r = await a;
    ok('requests: approve, refuse and close are told to wait, the first answer is saved once', r === '' && b.every(x => WAIT.test(x)) && S.writes().length === 1, JSON.stringify([r, b])); }
  { const S = slow({ me: STAFF }), go = () => S.T.jwCorrAsk('bd_open', form({ receivedPieces: '8' }), 'why', ''), a = go(); await tick(); const b = await go(); S.open(); const r = await a;
    ok('requests: asked twice, one request', r === '' && WAIT.test(b) && S.writes().length === 1 && Object.keys(S.db.pt_jwCorrReqs).length === 1, JSON.stringify([r, b])); }
  { const S = slow(answer('q1', OPEN, { change: { receivedPieces: '7' } })), a = S.T.jwCorrApprove('jwc_q1'); await tick();
    S.T.setReqs(ask('q1', OPEN, { change: { receivedPieces: '7' }, status: 'rejected' })); S.open(); const r = await a;
    ok('requests: refused by somebody else meanwhile: not approved', MOVED.test(r) && !S.writes().length, r); }
  { const S = slow(APPROVALS), a = S.T.apvAnswer('bd_open', true); await tick(); const b = await S.T.apvAnswer('bd_open', true); S.open(); const r = await a;
    ok('deletion request: a second Approve is told to wait', r === '' && WAIT.test(b) && S.writes().length === 4, JSON.stringify([r, b])); }
  { const S = slow(), a = cutSave()(S); await tick(); const b = await S.dlg.onSave(cutForm({ pieces: '9' })), c = await S.dlg.onDelete(); S.open(); const r = await a;
    ok('cutting: Save again and Delete are told to wait, one write', r === '' && WAIT.test(b) && WAIT.test(c) && S.writes().length === 1 && S.db.pt_cuttingData.cut_1.pieces === 8, JSON.stringify([r, b, c])); }
  { const S = slow(), a = cutSave()(S); await tick(); S.ctx.cutGuard = () => 'no room left'; S.open(); const r = await a;
    ok('cutting: the order\'s room went meanwhile: nothing is saved', r === 'no room left' && !S.writes().length, r); }
  { const S = slow(), a = cutDel(S); await tick(); S.ctx.PT.cut = S.ctx.PT.cut.map(c => Object.assign({}, c, { pieces: 3 })); S.open(); const r = await a;
    ok('cutting: the entry was changed meanwhile: not deleted', MOVED.test(r) && !S.writes().length, r); }

  console.log('== Job Work and cutting: pressed again on an old entry, the window closed, the order\'s room gone ==');
  const SHUT = /window was closed/;
  { const S = slow(), a = editSave('bd_open', { Remarks: 'new' })(S); await tick(); now(S, 'bd_open', { receivedPieces: 8, pendingPieces: 2 }); S.open(); await a; const first = S.said()[0];
    await S.box('bdmSave').onclick(); const b = S.said()[0]; await S.box('bdmDelete').onclick();
    ok('Edit box: after "changed meanwhile" neither Save nor Delete goes on with the old entry', MOVED.test(first) && MOVED.test(b) && MOVED.test(S.said()[0]) && !S.writes().length && !S.T.JW_ASKING.size, JSON.stringify([first, b, S.said()[0]])); }
  for (const [what, act, button] of [['Save', editSave('bd_open', { Recv: 8 }), 'bdmSave'], ['Delete', del('bd_open'), 'bdmDelete']]) {
    const S = slow(), a = act(S); await tick(); const other = S.row('bd_done'); S.T.open(other); S.box('bdmMsg').textContent = 'Order ORD-2.'; S.open(); await a;
    ok(`Edit box, ${what}: another entry was opened meanwhile: nothing is written, its window stays open and says nothing wrong`, !S.writes().length && S.T.opened() === other && S.said()[0] === 'Order ORD-2.' && SHUT.test(S.said()[1]) && !S.box(button).disabled, JSON.stringify(S.said())); }
  { const S = slow(), a = editSave('bd_open', { Issue: 12 })(S); await tick(); S.ctx.bdGuard = () => 'no room left'; S.open(); await a;
    ok('Edit box: the order\'s room went meanwhile: nothing is saved', /no room left/.test(S.said()[0]) && !S.writes().length, S.said()[0]); }
  { const S = slow(answer('q1', OPEN, { change: { issuePieces: '12' } })), a = S.T.jwCorrApprove('jwc_q1'); await tick(); S.ctx.bdGuard = () => 'no room left'; S.open(); const r = await a;
    ok('requests: the order\'s room went meanwhile: not approved', /no room left/.test(r) && !S.writes().length, r); }
  { const S = slow(answer('q1', OPEN, { change: { receivedPieces: '7' } })); S.ctx.PTD = { title: 'Correction requests' }; const a = S.T.jwCorrApprove('jwc_q1'); await tick(); S.ctx.PTD = null; S.open(); const r = await a;
    ok('requests: the list was closed meanwhile: not approved', SHUT.test(r) && !S.writes().length, r); }
  { const S = page({ on: true, server: 'other', me: STAFF }), was = S.row('bd_open'); now(S, 'bd_open', { receivedPieces: 8, pendingPieces: 2 });
    const r = await S.T.jwCorrAsk('bd_open', form({ remarks: 'x' }), 'why', '', was);
    ok('requests: asked from a form opened on an older entry: not sent, or it would ask for the old figures back', MOVED.test(r) && !S.writes().length, r); }
  { const S = slow(), a = cutSave()(S); await tick(); S.ctx.PT.cut = S.ctx.PT.cut.map(c => Object.assign({}, c, { pieces: 3 })); S.open(); const r = await a, b = await S.dlg.onSave(cutForm()), c = await S.dlg.onDelete();
    ok('cutting: after "changed meanwhile" neither Save nor Delete goes on with the old entry', [r, b, c].every(x => MOVED.test(x)) && !S.writes().length && !S.T.CUT_ASKING.size, JSON.stringify([r, b, c])); }
  { const S = slow(), a = cutSave()(S); await tick(); S.ctx.PTD = null; S.open(); const r = await a;
    ok('cutting: the window was closed meanwhile: nothing is saved, and the screen says so', SHUT.test(r) && !S.writes().length && SHUT.test(S.said()[2]), r); }

  console.log('== a save that fails still says so, and frees the entry ==');
  for (const [what, o, act] of [['the Edit box', {}, editSave('bd_open', { Recv: 8 })], ['Delete', {}, del('bd_open')], ['QC pass', {}, S => S.T.qcInboxSave('bd_open', { passed: '3' })],
    ['a request', answer('q1', OPEN, { change: { receivedPieces: '7' } }), S => S.T.jwCorrApprove('jwc_q1')], ['cutting', {}, cutSave()]]) {
    const go = async on => { const S = page(Object.assign({}, o, { on, server: 'other', failWrite: true })), ret = await caught(Promise.resolve(act(S)));
      return { ret: ret === undefined ? null : ret, said: S.said(), off: S.box('bdmSave').disabled || S.box('bdmDelete').disabled, held: S.T.QC_ASKING.size + S.T.JW_ASKING.size + S.T.CUT_ASKING.size }; };
    const a = await go(false), b = await go(true);
    ok(`${what}: the same words with the check on and off, nothing left held`, same(a, b) && /offline/.test(JSON.stringify(a)) && !b.held && !b.off, JSON.stringify([a, b]));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
