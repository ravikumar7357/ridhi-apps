/* THE SERVER CHECK OF ELEVEN SAVES (23 Dec): payout freeze, attendance, extra hours (log, edit, authorise), printer rates (decide, approve all,
 * delete), more than ordered, release of held pieces, press entry. The real functions of the page are cut out of their files and run on
 * made-up SKUs and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same, says the same and returns the same, whatever the server does; the question goes first
 *   3. what is sent passes the server action's own check, and the action (run for real on a made-up database, by the server's own trial
 *      code) agrees with the page: "same" in the log
 *   4. a second press while the server is waited for never saves twice and never undoes the first one
 * The server's .ts files are imported straight from R-one/backend (Node 22.6 or newer; older: only the shape of the question is checked).
 *   node tests/erp-server-people-test.js */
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
const PAY = 'people-pay/payouts.js', VP = 'people-pay/vendor-payout.js', PR = 'people-pay/printer-rates.js', HRF = 'people-pay/finance-hr.js';
const AT = 'production/attendance.js', OV = 'inventory/fg-over-order.js', SH = 'inventory/fg-shop-hold.js', ED = 'core/edit-dialog.js', DB = 'core/database-read.js';
const CODE = [src('core/erp-server.js') + '\n',
  line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'),
  cut('production/whatsapp.js', 'const ptIsoDate = ', 'function bdEdit('), fn('production/job-work-corrections.js', 'ptStampFrom'),
  cut(HRF, 'const hrCanon = ', '/**'), line(HRF, 'const hrN = '), line(HRF, 'const ehMonthKey = '), line(HRF, 'const ehFrozen = '), fn(HRF, 'ehHours'),
  line(PAY, 'const PAY_TYPES = '), line(PAY, 'const payFreezeKey = '), fn(PAY, 'payFrozen'), line(PAY, 'const rs = '), line(PAY, 'const payYM = '),
  line(PAY, 'const payPeriod = '), line(PAY, 'const payParts = '), line(PAY, 'const PER_LBL = '),
  line(VP, 'const VPAY_TYPE = '), fn(VP, 'ehStamp'), line(VP, 'const EH_ASKING = '), line(VP, 'const ehHeld = '), fn(VP, 'ehTry'), fn(VP, 'ehSetOne'), handler(VP, 'hrAuthAll'),
  fn(VP, 'payFreezeRec'), fn(VP, 'payTryFreeze'), fn(VP, 'paySetFreeze'), handler(VP, 'hrFreeze'), fn(VP, 'vpaySetFreeze'),
  line(PR, 'let PR_SNAP = '), line(PR, 'const prBare = '), fn(PR, 'prSnapTake'), line(PR, 'const prNewKey = '), line(PR, 'const PR_WAIT = '), fn(PR, 'prTry'), fn(PR, 'hrSavePrRate'),
  line(PR, 'const prCanApprove = '), cut(PR, 'const prStatus = ', 'const prApproved = '), fn(PR, 'prSetOk'), handler(PR, 'hrPrOkAll'), fn(PR, 'prEdit'), handler(PR, 'hrEhNew'), fn(PR, 'hrEditEh'),
  line(AT, 'let ATT = '), line(AT, 'const attCanMark = '), cut(AT, 'const ATT_NO_MARK = ', '/** A key'), line(AT, 'const attNameKey = '), line(AT, 'const attId = '),
  cut(AT, 'const attNow = ', 'async function ensureAtt'), cut(AT, 'const attPeople = ', '/** What is already'), cut(AT, 'const attOfDay = ', '/** Hours on a'),
  line(AT, 'const ATT_TURN = '), fn(AT, 'attSave'), fn(AT, 'attSaveNow'), line(AT, 'const attMsg = '), fn(AT, 'attPunch'), fn(AT, 'attAbsent'),
  line('inventory/fg-change-remove.js', 'const fgiRowId = '), fn(OV, 'fgiOverReview'), line(SH, 'const SHP_HOLD_PATH = '), fn(SH, 'fgiReleaseCreate'),
  fn('core/history.js', 'ptSame'), line(ED, 'const PRESS_MOVED = '), line(ED, 'let PRESS_ASKING = '), line(ED, 'const PRESS_WAIT = '), fn(ED, 'pressTry'), fn(ED, 'pressEdit'),
  ';this.T = { srvLog, paySetFreeze, ehSetOne, prSnapTake, prSetOk, prEdit, hrEditEh, attSave, attPunch, attAbsent, ATT, fgiOverReview, fgiReleaseCreate, pressEdit };',
].join('\n');

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

/* The server's actions, by the name the page asks for: [file, action, check of the input]. */
const ACTIONS = {
  'freeze-payout': ['freeze-payout', 'freezePayout', 'checkFreezeInput'], 'mark-attendance': ['mark-attendance', 'markAttendance', 'checkAttInput'],
  'log-extra-hours': ['extra-hours', 'logExtraHours', 'checkLogInput'], 'edit-extra-hours': ['extra-hours', 'editExtraHours', 'checkEditInput'],
  'authorise-extra-hours': ['extra-hours', 'authoriseExtraHours', 'checkAuthInput'], 'decide-printer-rate': ['printer-rates', 'decidePrinterRate', 'checkDecideInput'],
  'approve-all-printer-rates': ['printer-rates', 'approveAllPrinterRates', 'checkApproveAllInput'], 'delete-printer-rate': ['printer-rates', 'deletePrinterRate', ''],
  'fg-over-review': ['fg-over-order', 'fgOverReview', ''], 'fg-release': ['fg-release', 'releaseHeld', 'checkRelease'], 'press-edit': ['press-edit', 'pressEdit', 'checkPress'],
};
/* What each question must carry, for a Node that cannot read the server's files. */
const SHAPE = {
  'freeze-payout': b => ['cc', 'ec', 'vpay'].includes(b.kind) && b.yr === 2026 && b.mo === 12 && [1, 2].includes(b.per) && (b.on === false ? !('rows' in b) : b.on === true && b.rows.length > 0),
  'mark-attendance': b => /^\d{4}-\d{2}-\d{2}$/.test(b.day) && !!b.name, 'log-extra-hours': b => !!(b.date && b.dept && b.name && b.from && b.to),
  'edit-extra-hours': b => /^eh_/.test(b.id) && (b.remove === true || !!(b.from && b.to)), 'authorise-extra-hours': b => Array.isArray(b.ids) && b.ids.length > 0 && typeof b.on === 'boolean',
  'decide-printer-rate': b => !!b.key && typeof b.ok === 'boolean', 'approve-all-printer-rates': b => Array.isArray(b.keys) && b.keys.length > 0 && b.keys.every(Boolean),
  'delete-printer-rate': b => !!b.key, 'fg-over-review': b => !!b.id, 'fg-release': b => !!b.sku && Number.isInteger(b.pieces) && !!b.reason,
  'press-edit': b => typeof b.id === 'string' && (b.op === 'delete' || (b.op === 'edit' && /^\d+$/.test(String(b.values.pieces)))),
};
let SERVER = null;      // { name: { run, check } } and DryRun, once imported
async function loadServer() {
  const files = {}, out = { DryRun: (await import(pathToFileURL(path.join(ERP, 'dry-run.ts')).href)).DryRun };
  for (const [name, [file, run, check]] of Object.entries(ACTIONS)) {
    const m = files[file] || (files[file] = await import(pathToFileURL(path.join(ERP, 'actions', file + '.ts')).href));
    if (typeof m[run] !== 'function' || (check && typeof m[check] !== 'function')) throw new Error(`${file}.ts does not have ${run} / ${check}`);
    out[name] = { run: m[run], check: check ? m[check] : null };
  }
  return out;
}
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(name, body, db) {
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
  const dry = new SERVER.DryRun(tx);
  try { const answer = await SERVER[name].run(ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- one page ---- */
/** o: { on (the check), server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, db, HR, PTG, FGI, att, put (ptPut fails) } */
function page(o) {
  const db = copy(o.db) || {}, boxes = {}, events = [], store = {}, S = { db, events, dlg: null, sent: [] }, nothing = () => {};
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', className: '', disabled: false, classList: { toggle: nothing, add: nothing, remove: nothing } });
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const maths = Object.assign(Object.create(Math), { random: () => 0.123456789 });
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: maths, AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),        // the 8 s limit passes at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { __TEST_ERP: o.on ? {} : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { getIdToken: async () => 'tok' } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body);
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a;
      if (typeof o.server === 'function') a = await o.server(name, body, db);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other' || !SERVER) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = await trial(name, body, db);
      return { status: 200, json: async () => copy(a) };
    },
    PTD: null, $: box, esc: String, confirm: () => true, dToday: () => '2026-12-22',
    ME: { email: ME, admin: true }, HR: Object.assign({ emp: [], eh: [], prate: [], freeze: {}, freezes: {}, rows: [] }, copy(o.HR)),
    PTG: Object.assign({ press: [] }, copy(o.PTG)), FGI: Object.assign({ rows: [] }, copy(o.FGI)), PTE: { emp: copy(o.emp) || [] },
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); },
    ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
    ptOpenDialog: c => { S.dlg = c; }, ensureHr: async () => {}, renderHr: () => { box('hrFreeze').disabled = false; box('hrAuthAll').disabled = false; },   // a redraw opens the buttons, as on the page
    renderAtt: nothing, renderPpress: nothing, renderFgi: nothing, fgiOverBadge: nothing,
    payRows: () => copy(o.live), vpayLive: () => copy(o.live), voName: c => 'Printer ' + c, prWhat: r => r.fabric, prUnit: () => 'a metre', prFields: () => [], prCheck: () => '', prRec: v => v,
    ptCanEdit: () => true, PT_NO_EDIT: 'no right', pressGuard: () => '', pressMonthFrozen: () => false, ptMonthKey: d => String(d).slice(0, 7), fgiCanEdit: () => true, FGI_NO_EDIT: 'no right',
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  Object.assign(S, { ctx, T: ctx.T, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'get'].includes(e.w)), said: () => ['hrMsg', 'attMsg', 'ppMsg'].map(id => box(id).textContent) });
  S.T.ATT.rows = copy(o.att) || []; S.T.prSnapTake(ctx.HR.prate);
  Object.entries(o.boxes || {}).forEach(([k, v]) => { box(k).value = v; });
  return S;
}
/** The rows of a node as the page holds them: each with its key. */
const listed = node => Object.keys(node).map(k => Object.assign({ _key: k }, node[k]));

/* ---- the made-up work ---- */
const EMP = [['Company Contractor', 'Asha Rao', 'Stitching', ''], ['Company Contractor', 'Binu Das', 'Cutting', '']];
const OLD_HALF = { frozen: { 2: true }, periods: { 2: [{ empName: 'Binu Das', articleType: 'Quilt', subtype: 'AC', size: 'King', recvPcs: 2, rate: 20, amount: 40 }] }, meta: { 2: { by: 'x@example.test', at: '2026-12-01T00:00:00.000Z', lines: 1, pieces: 2, amount: 40 } } };
const FIRST_HALF = { frozen: { 1: true }, periods: { 1: [{ empName: 'Asha Rao', recvPcs: 1, rate: 5, amount: 5 }] }, meta: { 1: { by: 'x@example.test', at: '2026-12-01T00:00:00.000Z', lines: 1, pieces: 1, amount: 5 } } };
const LIVE_CC = [{ empName: 'Asha Rao', articleType: 'Quilt', subtype: 'AC', size: 'Queen', recvPcs: 4, rate: 12.5, amount: 50, note: 'not kept' }, { empName: 'Binu Das', articleType: 'Sheet', subtype: 'Plain', size: 'Twin', recvPcs: 3, rate: 0, amount: 0 }];
const LIVE_VP = [{ key: 'V1|cut|Quilt|30', vendorCode: 'V1', vendor: 'Printer V1', run: false, unit: 'pcs', what: 'Quilt', service: 'Block print', rate: 30, rateNote: 'Block print', qty: 6, over: 1, rej: 0, gone: 0, why: '', amount: 180,
  dels: [{ day: '2026-12-03', orderNo: 'PO-1', sku: 'TESTSKU1', claimed: 6, kept: 6, rej: 0, over: 1, note: '', by: 'q', li: 0, di: 0, gone: false, was: [5] }] }];
const CC = 'Company Contractor|2026-12', V = 'Vendor|2026-12', month = (view, per) => ({ hrView: view, hrMonth: '2026-12', hrPeriod: String(per) });
const EH = { eh_1: { id: 'eh_1', date: '2026-12-10', empName: 'Asha Rao', department: 'Stitching', hours: 2, fromTime: '18:00', toTime: '20:00', remarks: 'late order', status: 'pending', enteredBy: 'x', enteredByName: 'x', enteredAt: '2026-12-10T15:00:00.000Z', authorizedBy: '', authorizedByName: '', authorizedAt: '' },
  eh_2: { id: 'eh_2', date: '2026-12-11', empName: 'Binu Das', department: 'Cutting', hours: 1, fromTime: '18:00', toTime: '19:00', remarks: '', status: 'authorized', enteredBy: 'x', enteredByName: 'x', enteredAt: '2026-12-11T15:00:00.000Z', authorizedBy: 'y', authorizedByName: 'y', authorizedAt: '2026-12-12T15:00:00.000Z' },
  eh_3: { id: 'eh_3', date: '2026-12-12', empName: 'Asha Rao', department: 'Stitching', hours: 3, fromTime: '18:00', toTime: '21:00', status: 'pending', enteredBy: 'x' } };
const RATES = { 0: { vendor: 'V1', service: 'Block print', fabric: 'Voil', rate: 30 }, pr_a: { vendor: 'V1', service: 'Block print', fabric: 'Cambric', rate: 22, status: 'Pending', by: 'x', at: '2026-12-01T00:00:00.000Z' }, pr_b: { vendor: 'V2', service: 'Cutting', rate: 4.5, status: 'Pending', by: 'x' } };
const DAY = '2026-12-22', attRow = o => Object.assign({ id: DAY + '__ASHA_RAO', day: DAY, empName: 'Asha Rao', empType: 'Company Contractor', dept: 'Stitching', inAt: '09:10', outAt: '', status: 'P', remarks: '', markedBy: 'x', markedAt: '2026-12-22T04:00:00.000Z', updatedBy: 'x', updatedAt: '2026-12-22T04:00:00.000Z' }, o);
const PRESS = { pp1: { id: 'pp1', sku: 'TESTSKU1', pieces: 5, orderNo: 'ORD-1', remarks: 'first', entryDate: '15/12/2026, 10:20', by: 'x' }, pp2: { id: 'pp2', sku: 'TESTSKU2', pieces: 3, orderNo: '', remarks: '', entryDate: '16/12/2026, 09:05', by: 'x' } };
const LEDGER = { R1: { _id: 'R1', sku: 'TESTSKU1', txnType: 'RECEIVE', qty: 12, overQty: 2, overOrdered: 10, overReason: 'extra cut', overStatus: 'open' } };
const hrEh = { db: { pt_extraHours: EH, pt_empList: EMP }, HR: { emp: EMP, eh: listed(EH), rows: listed(EH) } };
const hrPr = { db: { pt_printerRates: RATES }, HR: { prate: listed(RATES) } };
const press = { db: { pt_pressInventory: PRESS, pt_orderBook: { a: { orderNo: 'ORD-1', sku: 'TESTSKU1', qty: 20 } } }, PTG: { press: listed(PRESS) } };
const attOf = r => ({ db: { pt_empList: EMP, pt_attend: r ? { [r.id]: r } : {} }, emp: EMP, att: r ? [Object.assign({ _key: r.id }, r)] : [], boxes: { attDay: DAY } });
const asha = { name: 'Asha Rao', type: 'Company Contractor', dept: 'Stitching' };
const logForm = { date: '2026-12-20', dept: 'Stitching', name: 'asha rao', from: '18:00', to: '20:30', remarks: ' packing ' };
const okAll = S => { S.ctx.HR.rows = S.ctx.HR.prate.map((r, i) => ({ r, i })); return S.box('hrPrOkAll').onclick(); };

/* [what is done, the save it is, the page, the person's act]: each is one write */
const SAVES = [
  ['a contractor half is frozen beside a frozen one', 'freeze-payout', { db: { pt_payoutFreezes: { [CC]: OLD_HALF } }, HR: { freezes: { [CC]: OLD_HALF } }, live: LIVE_CC, boxes: month('cc', 1) }, S => S.T.paySetFreeze(true)],
  ['the only frozen half is opened again', 'freeze-payout', { db: { pt_payoutFreezes: { [CC]: FIRST_HALF } }, HR: { freezes: { [CC]: FIRST_HALF } }, live: LIVE_CC, boxes: month('cc', 1) }, S => S.T.paySetFreeze(false)],
  ['a vendor half is frozen, nothing frozen before', 'freeze-payout', { db: { pt_payoutFreezes: {} }, live: LIVE_VP, boxes: month('vpay', 2) }, S => S.T.paySetFreeze(true)],
  ['the only frozen vendor half is opened again', 'freeze-payout', { db: { pt_payoutFreezes: { [V]: FIRST_HALF } }, HR: { freezes: { [V]: FIRST_HALF } }, live: LIVE_VP, boxes: month('vpay', 1) }, S => S.T.paySetFreeze(false)],
  ['punched in', 'mark-attendance', attOf(null), S => S.T.attPunch('Asha Rao', 'in')],
  ['punched out', 'mark-attendance', attOf(attRow()), S => S.T.attPunch('Asha Rao', 'out')],
  ['marked absent', 'mark-attendance', attOf(attRow()), S => S.T.attAbsent('Asha Rao', true)],
  ['an in time typed', 'mark-attendance', attOf(null), S => S.T.attSave(DAY, asha, { inAt: '09:05', status: 'P' })],
  ['a remark typed', 'mark-attendance', attOf(attRow()), S => S.T.attSave(DAY, asha, { remarks: 'left early' })],
  ['extra hours logged', 'log-extra-hours', hrEh, S => { S.box('hrEhNew').onclick(); return S.dlg.onSave(copy(logForm)); }],
  ['extra hours edited and authorised', 'edit-extra-hours', hrEh, S => { S.T.hrEditEh('eh_1'); return S.dlg.onSave({ from: '18:00', to: '21:00', remarks: 'late', status: 'authorized', date: '2026-12-10' }); }],
  ['authorised hours moved back to pending', 'edit-extra-hours', hrEh, S => { S.T.hrEditEh('eh_2'); return S.dlg.onSave({ from: '18:00', to: '19:00', remarks: '', status: 'pending', date: '' }); }],
  ['extra hours deleted', 'edit-extra-hours', hrEh, S => { S.T.hrEditEh('eh_1'); return S.dlg.onDelete(); }],
  ['one entry authorised', 'authorise-extra-hours', hrEh, S => S.T.ehSetOne('eh_1', true)],
  ['one entry moved back', 'authorise-extra-hours', hrEh, S => S.T.ehSetOne('eh_2', false)],
  ['everything shown authorised', 'authorise-extra-hours', hrEh, S => S.box('hrAuthAll').onclick()],
  ['a rate approved', 'decide-printer-rate', hrPr, S => S.T.prSetOk(1, true)],
  ['a rate refused, with why', 'decide-printer-rate', hrPr, S => S.T.prSetOk(2, false, ' too high ')],
  ['every rate shown approved', 'approve-all-printer-rates', hrPr, okAll],
  ['a rate deleted (its key is its place in the old list)', 'delete-printer-rate', hrPr, S => { S.T.prEdit(0); return S.dlg.onDelete(); }],
  ['more than ordered: seen', 'fg-over-review', { db: { pt_fgiLedger: LEDGER }, FGI: { rows: Object.values(LEDGER) } }, S => S.T.fgiOverReview('R1')],
  ['held pieces released', 'fg-release', { db: { pt_fgiLedger: LEDGER, pt_fgiSettings: { _shopHold: { releases: {} } } } }, S => S.T.fgiReleaseCreate({ id: 'REL-1', sku: 'testsku1', pieces: '3', reason: ' urgent ' })],
  ['a press entry edited', 'press-edit', press, S => { S.T.pressEdit('pp1'); return S.dlg.onSave({ sku: 'TESTSKU1', pieces: '7', remarks: ' second ', entryDate: '2026-12-15' }); }],
  ['a press entry moved to another day', 'press-edit', press, S => { S.T.pressEdit('pp2'); return S.dlg.onSave({ sku: 'TESTSKU2', pieces: '3', remarks: '', entryDate: '2026-12-17' }); }],
  ['a press entry deleted', 'press-edit', press, S => { S.T.pressEdit('pp1'); return S.dlg.onDelete(); }],
  ['an external contractor half is frozen, a line with no name on it', 'freeze-payout', { db: { pt_payoutFreezes: {} }, live: [{ articleType: 'Quilt', subtype: 'AC', size: 'Queen', recvPcs: 4, rate: 12.5, amount: 50 }], boxes: month('ec', 1) }, S => S.T.paySetFreeze(true)],
  ['a remark typed with a space after it', 'mark-attendance', attOf(attRow()), S => S.T.attSave(DAY, asha, { remarks: 'late ' })],
  ['punched in, the employee list stored keyed after a gap', 'mark-attendance', Object.assign(attOf(null), { db: { pt_empList: { 0: EMP[0], 2: EMP[1] }, pt_attend: {} } }), S => S.T.attPunch('Binu Das', 'in')],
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

  for (const [what, name, o, act] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const run = async more => { const S = page(Object.assign({}, o, more)); let ret; try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; } S.end = { ret: ret === undefined ? null : ret, said: S.said(), db: S.db, steps: S.events.filter(e => e.w !== 'ask') }; return S; };
    const off = await run({ server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === 1 && !off.sent.length && !off.log().length && !/^(threw|Not )/.test(String(off.end.ret)), JSON.stringify([off.end.ret, off.writes(), off.sent]));

    const on = await run({ on: true, server: 'real' });
    ok('on: the same reads, writes, words and answer', same(on.end, off.end), JSON.stringify(on.end) + ' / ' + JSON.stringify(off.end));
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), first = on.events.findIndex(e => !['ask', 'get'].includes(e.w));
    ok('asked once, by its own name, at the trial address, before the write', asks.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && asks[0] < first, JSON.stringify(on.events.map(e => e.w)));
    const body = (on.sent[0] || {}).body || {};
    ok('the question has the shape the action asks for', SHAPE[name](body), JSON.stringify(body));
    if (SERVER) {
      if (SERVER[name].check) ok('it passes the action\'s own check', SERVER[name].check(body) === '', SERVER[name].check(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && l.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, l]));
    }
  }

  console.log('== a page check that says no: nothing is asked ==');
  { const no = async (what, o, act) => { const S = page(Object.assign({}, o, { on: true, server: 'other' })); await act(S); ok(what, !S.sent.length && !S.writes().length, JSON.stringify(S.sent)); };
    await no('a freeze the person cancels', Object.assign({}, SAVES[0][2]), S => { S.ctx.confirm = () => false; return S.T.paySetFreeze(true); });
    await no('an out time with no in time', attOf(null), S => S.T.attSave(DAY, asha, { outAt: '18:00' }));
    await no('hours for a day that is already logged', hrEh, S => { S.box('hrEhNew').onclick(); return S.dlg.onSave(Object.assign({}, logForm, { date: '2026-12-10' })); });
    await no('a rate that is already approved', hrPr, S => S.T.prSetOk(0, true));
    await no('a release with no reason', {}, S => S.T.fgiReleaseCreate({ id: 'REL-1', sku: 'TESTSKU1', pieces: 1, reason: '' })); }

  console.log('== pressed again while the server is waited for ==');
  const slow = o => { const g = gate(), S = page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.open = g.open; return S; };
  { const S = slow(SAVES[0][2]);
    S.box('hrFreeze').onclick(); await tick(); S.ctx.renderHr();
    ok('freeze: a redraw opened the button', S.box('hrFreeze').disabled === false && S.sent.length === 1);
    S.box('hrPeriod').value = '2'; S.box('hrFreeze').onclick(); await tick(); S.open(); await tick(20);
    ok('…and a press on the other half does nothing: one write, the first', S.writes().length === 1 && !!S.db.pt_payoutFreezes[CC].frozen[1] && !!S.db.pt_payoutFreezes[CC].frozen[2], JSON.stringify(S.writes())); }
  { const S = slow(attOf(null));
    const a = S.T.attSave(DAY, asha, { inAt: '09:00', status: 'P' }), b = S.T.attSave(DAY, asha, { outAt: '18:00' });
    await tick(); S.open(); const r = await Promise.all([a, b]), row = S.db.pt_attend[DAY + '__ASHA_RAO'];
    ok('attendance: the out time typed right after the in time keeps both', same(r, ['', '']) && row.inAt === '09:00' && row.outAt === '18:00', JSON.stringify([r, row])); }
  { const S = slow(attOf(null));
    const a = S.T.attPunch('Asha Rao', 'in'); await tick(); await S.T.attPunch('Asha Rao', 'in');
    ok('attendance: a second punch is told to wait', /still being saved/.test(S.said()[1]), S.said()[1]);
    S.open(); await a; ok('…and one punch is saved', S.writes().length === 1);
    S.T.ATT.rows[0].inAt = '09:00'; await S.T.attPunch('Asha Rao', 'out');   // the made-up clock stands still
    ok('…and afterwards the person can be punched out', !!S.db.pt_attend[DAY + '__ASHA_RAO'].outAt); }
  { const S = slow(hrEh);
    const a = S.T.ehSetOne('eh_1', true); await tick(); await S.T.ehSetOne('eh_1', false);
    ok('extra hours: a second press on the entry is told to wait', /still being saved/.test(S.said()[0]), S.said()[0]);
    S.T.hrEditEh('eh_1'); ok('…and so are Save and Delete in its form', /still being saved/.test(await S.dlg.onSave({ from: '18:00', to: '19:00', remarks: '', status: 'pending', date: '' })) && /still being saved/.test(await S.dlg.onDelete()));
    await S.box('hrAuthAll').onclick(); ok('…and "authorise all"', /still being saved/.test(S.said()[0]) && !S.writes().length);
    S.open(); await a; ok('…one write, authorised', S.writes().length === 1 && S.db.pt_extraHours.eh_1.status === 'authorized'); }
  { const S = slow(hrEh);
    S.box('hrEhNew').onclick(); const a = S.dlg.onSave(copy(logForm)); await tick();
    S.box('hrEhNew').onclick(); const b = await S.dlg.onSave(copy(logForm)); S.open(); const r = await a;
    ok('extra hours: the form filled in again for the same day logs it once', r === '' && /still being saved/.test(b) && S.writes().length === 1, JSON.stringify([r, b])); }
  { const S = slow(hrPr);
    const a = S.T.prSetOk(1, true); await tick();
    const b = await S.T.prSetOk(2, true); S.T.prEdit(0); const c = await S.dlg.onSave({ vendor: 'V1', rate: 99 }), d = await S.dlg.onDelete();
    ok('rates: no other change to the list starts', [b, c, d].every(x => /still being saved/.test(x)), JSON.stringify([b, c, d]));
    S.open(); const r = await a;
    ok('…and only the approved rate is written', r === '' && S.writes().length === 1 && same(Object.keys(S.writes()[0].v), ['pt_printerRates/pr_a']), JSON.stringify(S.writes())); }
  { const S = slow(hrPr);
    const a = S.T.prSetOk(1, true); await tick(); S.ctx.HR.prate = listed(RATES); S.T.prSnapTake(S.ctx.HR.prate); S.open(); const r = await a;
    ok('rates: a Refresh during the wait: nothing is saved, it says so, and the list is as the database has it', /reloaded/.test(r) && !S.writes().length && S.ctx.HR.prate[1].status === 'Pending', r);
    ok('…and the rate can be approved again', (await S.T.prSetOk(1, true)) === '' && S.db.pt_printerRates.pr_a.status === 'Approved'); }
  { const S = slow(hrPr);
    const a = S.T.prSetOk(1, true); await tick(); S.db.pt_printerRates.pr_a.rate = 25; S.open(); const r = await a;
    ok('rates: somebody else changed the rate during the wait: still refused', /Somebody else changed/.test(r) && !S.writes().length && S.db.pt_printerRates.pr_a.rate === 25, r); }
  { const S = slow(press);
    S.T.pressEdit('pp1'); const a = S.dlg.onDelete(); await tick(); const b = await S.dlg.onSave({ pieces: '9', remarks: '', entryDate: '' }); S.open(); await a;
    ok('press: Save while Delete waits does not bring the entry back', /still being saved/.test(b) && !S.db.pt_pressInventory.pp1 && S.writes().length === 1, b); }
  for (const [what, during, words] of [
    ['the window was closed', S => { S.ctx.PTD = null; }, /window was closed or the entry changed/],
    ['another window was opened', S => { S.ctx.PTD = {}; }, /window was closed or the entry changed/],
    ['the entry was changed by somebody else', S => { S.ctx.PTG.press = listed(PRESS).map(x => (x.id === 'pp1' ? Object.assign(x, { pieces: 6 }) : x)); }, /window was closed or the entry changed/],
    ['the order has no room any more', S => { S.ctx.pressGuard = () => 'Only 2 left.'; }, /Only 2 left/]]) {
    const S = slow(press); S.ctx.PTD = {}; S.T.pressEdit('pp1');
    const a = S.dlg.onSave({ sku: 'TESTSKU1', pieces: '7', remarks: '', entryDate: '2026-12-15' }); await tick(); during(S); S.open(); const r = await a;
    ok(`press: ${what} during the wait: nothing is written, it says so`, words.test(r) && !S.writes().length && S.sent.length === 1, JSON.stringify([r, S.writes()]));
  }
  { const S = slow({ db: { pt_fgiLedger: LEDGER }, FGI: { rows: Object.values(LEDGER) } });
    const a = S.T.fgiReleaseCreate({ id: 'REL-1', sku: 'TESTSKU1', pieces: 3, reason: 'urgent' }); await tick();
    const b = await S.T.fgiReleaseCreate({ id: 'REL-2', sku: 'TESTSKU1', pieces: 3, reason: 'urgent' }); S.open(); const r = await a;
    ok('release: the form filled in again releases once', r === '' && /still being saved/.test(b) && S.writes().length === 1, JSON.stringify([r, b])); }
  { const S = slow({ db: { pt_fgiLedger: LEDGER }, FGI: { rows: Object.values(LEDGER) } });
    const a = S.T.fgiOverReview('R1'); await tick(); const b = await S.T.fgiOverReview('R1');
    S.ctx.FGI.rows = copy(Object.values(LEDGER)); S.open(); const r = await a;   // the ledger was read again meanwhile
    ok('more than ordered: marked once, and the list read again meanwhile shows it', r === '' && /still being saved/.test(b) && S.writes().length === 1 && S.ctx.FGI.rows[0].overStatus === 'reviewed', JSON.stringify([r, b])); }

  console.log('== a Refresh while the server is waited for: nothing is built on the old rows ==');
  /* `during` is what the Refresh (or another box) does to the page while the question is out; the answer is what the act returns, or throws */
  const meanwhile = async (o, act, during) => { const S = slow(o), a = Promise.resolve(act(S)).catch(e => 'threw: ' + e.message); await tick(); during(S); S.open(); S.ret = await a; S.all = JSON.stringify([S.ret, S.said()]); return S; };
  const refused = (what, S, words) => ok(what, words.test(S.all) && !S.writes().length, JSON.stringify([S.all, S.writes()]));
  for (const [what, o, key] of [['freeze', SAVES[0][2], CC], ['vendor freeze', SAVES[2][2], V]]) {
    const S = await meanwhile(o, S => S.T.paySetFreeze(true), S => { S.ctx.HR.freezes = { [key]: copy(FIRST_HALF) }; S.db.pt_payoutFreezes = { [key]: copy(FIRST_HALF) }; });
    refused(`${what}: a half frozen by somebody else and read by a Refresh is not written over`, S, /Not saved: The list was reloaded/);
    ok(`…it is still there, and the button can be pressed again (${what})`, same(S.db.pt_payoutFreezes[key], FIRST_HALF) && S.box('hrFreeze').disabled === false, JSON.stringify(S.db.pt_payoutFreezes));
    const M = await meanwhile(o, S => S.T.paySetFreeze(true), S => { S.box('hrMonth').value = '2026-10'; });
    ok(`${what}: the month box moved during the wait: the words name the month that was frozen`, /2026-12 is frozen/.test(M.said()[0]) && !!M.db.pt_payoutFreezes[key], M.said()[0]);
  }
  const reread = change => S => { S.ctx.HR.eh = listed(EH).map(change).filter(Boolean); };      // a new list, as a Refresh makes one
  const corrected = reread(x => (x.id === 'eh_1' ? Object.assign(x, { hours: 1 }) : x)), gone = reread(x => (x.id === 'eh_1' ? null : x));
  const edit = S => { S.T.hrEditEh('eh_1'); return S.dlg.onSave({ from: '18:00', to: '21:00', remarks: 'late', status: 'authorized', date: '2026-12-10' }); };
  for (const [what, act, during] of [['authorise, the entry corrected meanwhile', S => S.T.ehSetOne('eh_1', true), corrected],
    ['authorise, the entry deleted meanwhile', S => S.T.ehSetOne('eh_1', true), gone],
    ['authorise all, one of them corrected', S => S.box('hrAuthAll').onclick(), corrected],
    ['the form\'s Save', edit, corrected], ['the form\'s Delete', S => { S.T.hrEditEh('eh_1'); return S.dlg.onDelete(); }, corrected]]) {
    refused(`extra hours: ${what}: nothing is written, it says so`, await meanwhile(hrEh, act, during), /reloaded while this was being saved/);
  }
  for (const [what, during] of [['the list read again, nothing changed', reread(x => x)], ['another entry saved meanwhile', reread(x => (x.id === 'eh_2' ? Object.assign(x, { remarks: 'changed' }) : x))]]) {
    const S = await meanwhile(hrEh, S => S.T.ehSetOne('eh_1', true), during);
    ok(`extra hours: ${what}: saved as usual`, S.writes().length === 1 && S.db.pt_extraHours.eh_1.status === 'authorized', S.all);
  }
  refused('extra hours: the day logged by somebody else and read meanwhile is not logged twice', await meanwhile(hrEh,
    S => { S.box('hrEhNew').onclick(); return S.dlg.onSave(copy(logForm)); },
    S => { S.ctx.HR.eh = listed(EH).concat({ id: 'eh_9', date: logForm.date, empName: 'Asha Rao', hours: 1 }); }), /already has an entry on 2026-12-20/);
  const remark = S => S.T.attSave(DAY, asha, { remarks: 'went to the doctor' }), attList = r => [Object.assign({ _key: r.id }, r)];
  for (const [what, o, during] of [['another marker\'s out time read meanwhile', attOf(attRow()), S => { S.T.ATT.rows = attList(attRow({ outAt: '17:45' })); }],
    ['a new day marked by somebody else meanwhile', attOf(null), S => { S.T.ATT.rows = attList(attRow()); }],
    ['the register still being read', attOf(null), S => { S.T.ATT.rows = null; }]]) {
    refused(`attendance: ${what}: nothing is written, it says so`, await meanwhile(o, remark, during), /register was reloaded, nothing was saved/);
  }
  { const S = await meanwhile(attOf(attRow()), remark, S => { S.T.ATT.rows = attList(attRow()); });
    ok('attendance: the register read again, the row unchanged: saved as usual', S.ret === '' && S.writes().length === 1, S.all); }

  console.log('== a save that fails still says so, and frees the button ==');
  for (const [what, o, act] of [['freeze', SAVES[0][2], S => S.T.paySetFreeze(true)], ['a rate', hrPr, S => S.T.prSetOk(1, true)], ['extra hours', hrEh, S => S.T.ehSetOne('eh_1', true)]]) {
    const go = async on => { const S = page(Object.assign({}, o, { on, server: 'other', failWrite: true })); const ret = await act(S); return { ret: ret === undefined ? null : ret, said: S.said(), off: S.box('hrFreeze').disabled, rate: (S.ctx.HR.prate[1] || {}).status || '', held: !!(S.ctx.HR.prAsking || S.ctx.HR.frzAsking) }; };
    const a = await go(false), b = await go(true);
    ok(`${what}: the same words with the check on and off, nothing left held`, same(a, b) && /offline/.test(JSON.stringify(a)) && !b.held, JSON.stringify([a, b]));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
