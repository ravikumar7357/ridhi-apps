/* PEOPLE AND PAY BESIDE THE R-ONE SERVER (24 Dec): five screens (payouts, payout lists, attendance, production analysis, karigar analysis) through
 * srvRead, and four saves (employee, pay rate, advance, a vendor rate added / changed / loaded from a file) through srvTry of core/erp-server.js.
 * The page's files are run whole, with their own loaders, on made-up people; the server's side is the real code of R-one/backend/src/erp.
 *   - off (the live ERP): nothing is asked; the screen, the reads and the writes are the same
 *   - on: still the same, whatever the server does; the question passes the server's own check; the same work says "same", another figure "differs"
 *   - no pay figure gets into the log; what could not be read is not compared; a second press does not save twice
 *   node tests/erp-server-people-lists-test.js      (Node 22.6 or newer: it reads the server's .ts files) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), cp = require('child_process'), { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---- the page's own files ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b) + '\n'; };
const DB = 'core/database-read.js', CPP = 'masters/cloth-per-piece.js';
const CODE = [cut('core/setup.js', 'const nf = ', '\n'), cut(DB, 'const ptNum = ', '\n'), cut(DB, 'function ptList(', '\n}\n') + '}', cut(DB, 'function ptDtMs(', '\n}\n') + '}', cut('reports/last-week.js', 'const repWkIso =', '\n'),
  ...['people-pay/finance-hr.js', 'people-pay/payouts.js', 'people-pay/vendor-payout.js', 'people-pay/printer-rates.js', 'production/attendance.js', 'reports/production-karigar-analysis.js', 'reports/day-by-day-target.js'].map(src),
  cut(CPP, 'function renderPa() {', '/** One karigar, over the weeks shown')].join('\n');
const RET = `{ ensureHr, ensureAtt, ensurePa, paRefresh, renderHr, hrEditEmp, hrEditRate, hrSetAdvance, prEdit, srvLog: typeof srvLog === 'function' ? srvLog : () => [], HR: () => HR, KA: () => KA }`;

/* ---- made-up people, rates and work; "now" is Wednesday 18 Nov 2026, 12:00 in India ---- */
const NOW = Date.UTC(2026, 10, 18, 6, 30), ME = 'lead@example.test', CC = 'Company Contractor', EC = 'External Contractor';
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const job = (id, empName, empType, articleType, articleSubtype, size, issueDate, issuePieces, receivingDate, receivedPieces, rejectionPieces) =>
  ({ id, empName, empType, articleType, articleSubtype, size, issueDate, issuePieces, receivingDate, receivedPieces, rejectionPieces: rejectionPieces || 0, pendingPieces: issuePieces - receivedPieces });
const DATA = () => ({
  pt_empList: [[CC, 'Asha Rao', 'Stitching', '90000 00001'], [CC, 'Binu Das', 'Stitching', ''], [EC, 'Team Four', 'Stitching', ''], ['Company Role', 'Sal Kumar', 'Stitching', ''], [CC, 'Old Hand', 'Cutting', ''], [CC, 'New Hand', 'Cutting', '']],
  pt_rateList: [['Quilt', 'AC', 'Queen', CC, 12.5, 'NA'], ['Sheet', 'Plain', 'Twin', CC, 7.25, '5'], ['Sheet', 'Plain', 'Twin', EC, 9, 'NA'], ['Bag', 'Tote', 'One', CC, 3, '']],
  pt_baseData: { b1: job('b1', 'Asha Rao', CC, 'Quilt', 'AC', 'Queen', '16/11/2026, 10:00', 80, '17/11/2026, 12:00', 60, 2), b2: job('b2', 'Binu Das', CC, 'Sheet', 'Plain', 'Twin', '02/11/2026, 10:00', 40, '03/11/2026, 18:00', 40),
    b3: job('b3', 'Team Four', EC, 'Sheet', 'Plain', 'Twin', '16/11/2026, 10:00', 200, '18/11/2026, 09:00', 100), b4: job('b4', 'Binu Das', CC, 'Rug', 'Odd', 'Big', '16/11/2026, 09:00', 9, '17/11/2026, 09:30', 5) },
  pt_baseDone: { '2026-11-10': { d1: job('d1', 'Asha Rao', CC, 'Sheet', 'Plain', 'Twin', '09/11/2026, 10:00', 30, '10/11/2026, 10:00', 30) } },
  pt_jwCorrReqs: { c1: { id: 'c1', status: 'closed', closedAt: '2026-11-17T06:30:00.000Z', debit: { empType: CC, empName: 'Asha Rao', amount: -25, pcs: -2, rate: 12.5, sku: 'TESTSKU1', oldRecv: 12, newRecv: 10, size: 'Queen', subtype: 'AC', articleType: 'Quilt' } } },
  pt_advances: [{ id: 'adv_1', empName: 'Asha Rao', ym: '2026-11', amount: 150.5, remarks: '', addedBy: 'x@example.test', addedAt: '2026-11-02T00:00:00.000Z' }],
  pt_payoutFreezes: { [CC + '|2026-11']: { frozen: { 1: true }, periods: { 1: [{ empName: 'Asha Rao', articleType: 'Sheet', subtype: 'Plain', size: 'Twin', recvPcs: 30, rate: 7, amount: 210 }] } } },
  pt_extraHours: { e1: { id: 'e1', date: '2026-11-05', empName: 'Asha Rao', department: 'Stitching', fromTime: '18:00', toTime: '20:30', hours: 2.5, status: 'authorized', remarks: 'rush' },
    e2: { id: 'e2', date: '2026-11-12', empName: 'Asha Rao', department: 'Stitching', fromTime: '18:00', toTime: '19:30', hours: 1.5, status: 'pending' }, e3: { id: 'e3', date: '2026-10-30', empName: 'Binu Das', department: 'Stitching', fromTime: '18:00', toTime: '22:00', hours: 4 } },
  pt_ehFreezes: { '2026-10': true },
  pt_attend: { a1: { id: 'a1', day: '2026-11-17', empName: 'Asha Rao', dept: 'Stitching', status: 'P', inAt: '09:05', outAt: '18:00', remarks: 'late' }, a2: { id: 'a2', day: '2026-11-18', empName: 'Asha Rao', dept: 'Stitching', status: 'P', inAt: '09:00', outAt: '' },
    a3: { id: 'a3', day: '2026-11-18', empName: 'Binu Das', dept: 'Stitching', status: 'A', inAt: '', outAt: '' }, a4: { id: 'a4', day: '2026-11-18', empName: 'Old Hand', dept: 'Cutting', status: 'P', inAt: '08:00', outAt: '16:20' } },
  pt_cuttingData: { k1: { id: 'k1', cutDate: '16/11/2026, 11:00', pieces: 120 } }, pt_pressInventory: { p1: { id: 'p1', entryDate: '17/11/2026, 16:00', pieces: 33 } },
  pt_teamSize: { 'team four': { name: 'Team Four', sizes: [{ n: 4, from: '2026-11-01' }] } }, pt_articleLevel: { quilt__ac: { level: 'hard' }, sheet__plain: { level: 'easy' } }, pt_kaTargets: { perPerson: 12000, by: { 'asha rao': 6000 } },
  pt_masters: { vendor: { v1: { code: 'V1', desc: 'Made Up Prints' }, v2: { code: 'V2', desc: 'Second Prints' } } }, pt_qcIssuance: {},
  pt_printerRates: { pr_a: { vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Cambric', print: 'Vertical', articleType: '', subtype: '', size: '', filler: '', weight: '', colours: '', rate: 22, notes: '', at: '2026-11-01T00:00:00.000Z', by: ME, status: 'Approved', approvedBy: ME, approvedAt: '2026-11-01T00:00:00.000Z', addedAt: '2026-10-01T00:00:00.000Z' } },
});
const parts = p => String(p).split('/').filter(Boolean), at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };

/* ---- the server's side ---- */
let TS = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href);
  const [dry, hr, pre, pay, lists, att, pa, ka] = [await get('dry-run.ts'), await get('actions/hr-lists.ts'), await get('actions/printer-rate-edit.ts'), await get('reads/payouts.ts'), await get('reads/payout-lists.ts'),
    await get('reads/attendance.ts'), await get('reads/production-analysis.ts'), await get('reads/karigar-analysis.ts')];
  return { DryRun: dry.DryRun,
    saves: { 'save-employee': [hr.saveEmployee, hr.checkEmployeeInput], 'save-pay-rate': [hr.savePayRate, hr.checkPayRateInput], 'set-advance': [hr.setAdvance, hr.checkAdvanceInput], 'printer-rate-edit': [pre.printerRateEdit, pre.checkRateEditInput] },
    reads: { payouts: [pay.PayoutsService, pay.checkQuery], 'payout-lists': [lists.PayoutListsService, lists.checkListsQuery], attendance: [att.AttendanceService, b => att.checkAttendanceQuery(b, NOW)],
      'production-analysis': [pa.ProductionAnalysisService, pa.checkPaQuery], 'karigar-analysis': [ka.KarigarAnalysisService, b => ka.checkKaQuery(b, NOW)] } };
}
const readIt = (name, body, db) => new TS.reads[name][0]({ cache: { data: copy(db), complete: true, refresh: async () => [] }, now: () => NOW }).query(body);
async function tryIt(name, body, db) {
  const tx = async work => { const d = copy(db); return work({ query: async (text, a) => {
    if (/core\.rt_get/.test(text)) return [{ v: copy(at(d, a[0])) }];
    if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
    if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
    throw new Error('the made-up database does not know: ' + text); } }); };
  const dry = new TS.DryRun(tx);
  try { const answer = await TS.saves[name][0](ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- one page. o: { mode: 'harness' (erp-server.js is not there) | 'live' | 'test' (the check is on), server, spoil(db) for the server's copy, lost: nodes that cannot be read, wait, me } */
function page(o) {
  const db = DATA(), els = {}, events = [], store = Object.assign({}, o.store), S = { db, els, events, sent: [], dlg: null }, nothing = () => {};
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', disabled: false, style: {}, classList: { add: nothing, remove: nothing, toggle: nothing }, addEventListener: nothing, querySelectorAll: () => [], querySelector: () => null, click: nothing });
  const box = S.box = id => els[id] || (els[id] = el());
  const list = v => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v || {}));
  const base = () => Object.assign({}, ...Object.values(db.pt_baseDone || {}), db.pt_baseData);
  const get = async p => { events.push({ w: 'get', p }); if ((S.lost || o.lost || []).includes(p)) throw new Error('offline'); return copy(p === 'pt_baseData' ? base() : at(db, p)); };
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const real = {
    $: box, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), console: { warn: nothing, info: nothing, log: nothing, error: nothing }, esc: s => String(s == null ? '' : s),
    document: { addEventListener: nothing, querySelectorAll: () => [], querySelector: () => null }, window: { __TEST_ERP: o.mode === 'test' ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => false, auditId: () => 'made-up-id-1',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 30)), confirm: () => true,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    fetch: async (url, init) => { const body = JSON.parse(init.body), name = url.split('/').pop(), dry = url.includes('/erp/dry/');
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body, dry });
      if (o.server === 'down') throw new Error('Failed to fetch');
      if (o.server === 'silent') await new Promise(() => {});
      let a; if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (typeof o.server === 'function') a = await o.server(name, body, db);
      else { const d = copy(db); if (o.spoil) o.spoil(d); a = dry ? await tryIt(name, body, d) : await readIt(name, body, d); }
      return { status: 200, json: async () => copy(a) }; },
    ME: Object.assign({ email: ME, admin: true, tabs: [] }, o.me), PT: { base: null, cut: null }, PTG: { press: null, masters: {}, mdb: [], err: '' }, PTG_ALL: [], PTG_MASTER: [], PTE: { emp: null }, VO: { rows: [], err: '' }, QC: { issue: [] },
    ptGet: get, ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); }, ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptLack: () => !real.PT.base, ptNeed: async g => { if (g === real.PTG_ALL && !real.PT.base) await real.ptLoadGates(); }, ptLoadGates: async () => { real.PT.base = list(await get('pt_baseData')); real.PT.cut = list(copy(db.pt_cuttingData)); real.PTG.press = list(copy(db.pt_pressInventory)); },
    ptLoadEmp: async () => { real.PTE.emp = list(await get('pt_empList')); }, ensureVo: async () => {}, ptStamp: () => '18 Nov, 12:00', dToday: () => '2026-11-18', ptCanEdit: () => true, pkReadFile: async () => copy(o.sheet),
    voAllVendors: () => list(copy(db.pt_masters.vendor)), voName: c => (list(db.pt_masters.vendor).find(v => v.code === c) || {}).desc || c, voKnown: () => true, ptOpenDialog: c => { S.dlg = c; },
  };
  S.real = real;
  /* a name the code uses and nobody gave is a function that says '', but never one of the server check's own */
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !/^(srv|SRV)/.test(k))), get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''), set: (t, k, v) => { real[k] = v; return true; } });
  Object.entries({ kaGroup: 'karigar', kaMetric: 'recv', kaWeeks: '8', kaMonth: '2026-11', paBasis: 'week', hrView: 'emp', hrPeriod: '3', hrMonth: '2026-11', attView: 'day', attDay: '2026-11-18', attMonth: '2026-11' }).forEach(([k, v]) => { box(k).value = v; });
  Object.entries(o.boxes || {}).forEach(([k, v]) => { box(k).value = v; });
  S.T = new Function('G', 'with (G) {\n' + (o.mode === 'harness' ? '' : src('core/erp-server.js')) + '\n' + CODE + '\n;return ' + RET + ';\n}')(G);
  S.look = () => JSON.stringify(Object.keys(els).sort().map(k => { const x = els[k]; return [k, x.value, x.innerHTML, x.textContent, x.className]; }).filter(x => x.slice(1).some(Boolean)));
  S.log = name => S.T.srvLog().filter(l => !name || l.name === name); S.last = name => S.log(name).slice(-1)[0] || {};
  S.asked = name => S.sent.filter(x => x.name === name); S.writes = () => events.filter(e => !['ask', 'get'].includes(e.w)); S.steps = () => events.filter(e => e.w !== 'ask');
  return S;
}

/* ---- the screens: [what, read, boxes, the loader, the rows it must find, another figure on the server, what the log must say] ---- */
const hr = S => S.T.ensureHr(), pa = S => S.T.ensurePa(), attn = S => S.T.ensureAtt();
const recv = d => { d.pt_baseData.b1.receivedPieces = 61; }, rate0 = d => { d.pt_rateList[0][4] = 13; };
const READS = [
  ['company contractors, the whole month (one half frozen, a correction, an advance)', 'payouts', { hrView: 'cc' }, hr, 4, recv, /recvPcs/],
  ['…the second half', 'payouts', { hrView: 'cc', hrPeriod: '2' }, hr, 3, rate0, /amount/],
  ['…the frozen half', 'payouts', { hrView: 'cc', hrPeriod: '1' }, hr, 1, d => { d.pt_payoutFreezes[CC + '|2026-11'].periods[1][0].amount = 211; }, /amount/],
  ['…one person, searched', 'payouts', { hrView: 'cc', hrPayEmp: 'Asha Rao', hrQ: 'Quilt' }, hr, 1, d => { d.pt_advances[0].amount = 151; }, /payout (advance|net)/],
  ['external contractors', 'payouts', { hrView: 'ec' }, hr, 1, d => { d.pt_baseData.b3.receivedPieces = 99; }, /recvPcs/],
  ['the rate list', 'payout-lists', { hrView: 'rate' }, hr, 4, rate0, /0 · rate/],
  ['…searched', 'payout-lists', { hrView: 'rate', hrQ: ' Sheet ' }, hr, 2, d => { d.pt_rateList[1][5] = '6'; }, /1 · commission/],
  ['extra hours, every month', 'payout-lists', { hrView: 'eh' }, hr, 3, d => { d.pt_extraHours.e1.hours = 3; }, /e1 · hours/],
  ['…those waiting', 'payout-lists', { hrView: 'eh', hrEhStatus: 'pending' }, hr, 2, d => { d.pt_ehFreezes = {}; }, /e3 · frozen/],
  ['a salary slip', 'payout-lists', { hrView: 'slip', hrSlipEmp: 'Asha Rao' }, hr, 3, recv, /slip pieces/],
  ['a day of attendance', 'attendance', {}, attn, 6, d => { d.pt_attend.a2.inAt = '09:01'; }, /Asha Rao\|Stitching.* · in: page "09:00" \/ server "09:01"/],
  ['…one department, those who are out', 'attendance', { attDept: 'Cutting', attState: 'out' }, attn, 1, d => { d.pt_attend.a4.outAt = '16:30'; }, /tile hours/],
  ['a month of attendance', 'attendance', { attView: 'month' }, attn, 3, d => { d.pt_attend.a1.outAt = ''; }, /no punch out/],
  ['the week\'s production', 'production-analysis', {}, pa, 3, recv, /asha rao · received/],
  ['…the average of four weeks', 'production-analysis', { paBasis: '4w' }, pa, 3, d => { d.pt_baseData.b2.receivedPieces = 39; }, /average (avg|pcs)/],
  ['karigars by week', 'karigar-analysis', {}, pa, 3, recv, /asha rao · total/],
  ['…labour value of one department, four weeks', 'karigar-analysis', { kaMetric: 'value', kaWeeks: '4', kaDept: 'Stitching' }, pa, 3, rate0, /asha rao · values/],
  ['…by article', 'karigar-analysis', { kaGroup: 'article' }, pa, 3, recv, /Quilt · total/],
  ['…by department', 'karigar-analysis', { kaGroup: 'dept', kaMetric: 'perDay' }, pa, 1, recv, /Stitching · values/],      // one piece more shows in its week; over all weeks it rounds away (one decimal)
  ['…day by day', 'karigar-analysis', { kaGroup: 'daily', kaMetric: 'rej' }, pa, 3, recv, /asha rao · vals/],
  ['…between two dates', 'karigar-analysis', { kaWeeks: 'custom', kaD1: '2026-11-09', kaD2: '2026-11-17' }, pa, 3, recv, /asha rao · vals/],
  ['…the month\'s target', 'karigar-analysis', { kaGroup: 'target' }, pa, 3, d => { d.pt_kaTargets.by['asha rao'] = 6100; }, /asha rao · target/],
  ['…the mix, searched', 'karigar-analysis', { kaGroup: 'mix', kaQ: 'a' }, pa, 3, d => { d.pt_articleLevel.quilt__ac.level = 'mid'; }, /asha rao · midPct/],
];
const QUIET = ['payouts', 'payout-lists', 'production-analysis', 'karigar-analysis'];

/* ---- the saves: [what, save, the person's act]; each opens its own dialog, as on the page ---- */
const SHEET = [['Vendor', 'Work', 'Fabric', 'Print direction', 'Article type', 'Subtype', 'Size', 'Colours', 'Filler material', 'Weight kg', 'Rate', 'Notes'],
  ['Made Up Prints', 'Block print', 'Voil 92', 'Vertical', null, null, null, null, null, null, 14, null], ['V2', 'Filling', '', '', 'Quilt', 'Twin Quilt', '60x90', '', 'Cotton', 1, '450', 'as told'], ['V2', 'Filling', '', '', 'Quilt', 'Twin Quilt', '60x90', '', 'Cotton', 1, 450, ''], []];
const piece = o => Object.assign({ service: 'Cutting', kind: 'cut', fabric: '', print: '', at: 'Napkin', sub: 'Border', size: '20x20', colours: '', filler: '', weight: '', rate: '3', notes: '' }, o);
const run = o => Object.assign({ vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Cambric', print: 'Vertical', at: '', sub: '', size: '', colours: '', filler: '', weight: '', rate: '22', notes: '' }, o);
const pay = o => Object.assign({ at: 'Quilt', sub: 'AC', size: 'Queen', for: CC, rate: '12.5', comm: '' }, o);
const emp = { name: ' Chitra Sen ', type: CC, dept: 'Stitching', phone: ' 90000 00009 ' };
const open = (S, id) => { S.box(id).onclick(); return S.dlg; };
const SAVES = [
  ['an employee added', 'save-employee', S => open(S, 'hrEmpNew').onSave(emp)],
  ['an employee changed', 'save-employee', S => { S.T.hrEditEmp(1); return S.dlg.onSave({ name: 'Binu Das', type: EC, dept: 'Cutting', phone: '1' }); }],
  ['an employee removed', 'save-employee', S => { S.T.hrEditEmp(5); return S.dlg.onDelete(); }],
  ['a pay rate added', 'save-pay-rate', S => open(S, 'hrRateNew').onSave(pay({ size: 'King', rate: '14.75', comm: ' 5 ' }))],
  ['a pay rate changed', 'save-pay-rate', S => { S.T.hrEditRate(0); return S.dlg.onSave(pay({ rate: '13' })); }],
  ['a pay rate removed', 'save-pay-rate', S => { S.T.hrEditRate(3); return S.dlg.onDelete(); }],
  ['an advance for somebody new', 'set-advance', S => { S.T.hrSetAdvance('Binu Das'); return S.dlg.onSave({ amount: '500', remarks: ' cash ' }); }],
  ['an advance in place of the old one', 'set-advance', S => { S.T.hrSetAdvance('Asha Rao'); return S.dlg.onSave({ amount: '200.25', remarks: '' }); }],
  ['the only advance taken away', 'set-advance', S => { S.T.hrSetAdvance('Asha Rao'); return S.dlg.onSave({ amount: '', remarks: '' }); }],
  ['a vendor rate added', 'printer-rate-edit', S => open(S, 'hrPrNew').onSave(piece({ vendor: ['V1'] }))],
  ['the same rate for two vendors', 'printer-rate-edit', S => open(S, 'hrPrNew').onSave(piece({ vendor: ['V1', 'V2'], notes: ' both ' }))],
  ['a vendor rate changed', 'printer-rate-edit', S => { S.T.prEdit(0); return S.dlg.onSave(run({ rate: '23.5', colours: '1-4' })); }],
  ['vendor rates from a file', 'printer-rate-edit', S => S.box('hrPrFile').onchange({ target: { value: 'x', files: [{ name: 'rates.xlsx' }] } })],
];

(async () => {
  try { TS = await loadServer(); }
  catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {      // Node 22.6 to 22.17 reads .ts only when asked to
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    console.log('  FAIL the server\'s files could not be read (Node 22.6 or newer is needed): ' + e.message); process.exit(1);
  }

  for (const [what, name, boxes, load, count, spoil, found] of READS) {
    console.log(`== ${name}: ${what} ==`);
    const go = async o => { const S = page(Object.assign({ boxes }, o)); await load(S); S.drawn = S.look(); await wait(o.pause || 60); return S; };
    const H = await go({ mode: 'harness', pause: 1 }), L = await go({ mode: 'live', pause: 5 });
    ok('off: nothing is asked or kept, the screen and the reads are the same', !L.sent.length && !L.log().length && L.look() === H.look() && same(L.steps(), H.steps()), JSON.stringify(L.sent));
    const E = await go({ mode: 'test' }), q = E.asked(name);
    ok('on: the screen and the reads are the same, nothing is written', E.drawn === H.look() && E.look() === H.look() && same(E.steps(), H.steps()) && !E.writes().length);
    ok('one question, to this read, that passes its own check', q.length === 1 && q[0].url.endsWith('/erp/read/' + name) && !TS.reads[name][1](q[0].body).error, JSON.stringify([q.length, q.map(x => TS.reads[name][1](x.body).error)]));
    ok(`the real server gives the same ${count} row(s)`, E.last(name).kind === 'same' && E.last(name).text === `the same, ${count} row(s)`, JSON.stringify(E.last(name)));
    const X = await go({ mode: 'test', spoil, pause: 130 });
    ok('another figure on the server is found', X.last(name).kind === 'differs' && X.last(name).first.some(d => found.test(d)) && X.look() === H.look(), JSON.stringify(X.last(name)));
    if (QUIET.includes(name)) ok('…and no figure is kept in the log', X.log(name).every(l => l.first.every(d => /: (not the same|dropped|only on the (page|server))$/.test(d) || /^rows: not the same$/.test(d))), JSON.stringify(X.last(name)));
    for (const server of ['down', 'refuses', 'silent']) { const D = await go({ mode: 'test', server }); ok(`the server ${{ down: 'is down', refuses: 'says no', silent: 'never answers' }[server]}: the screen is the same`, D.look() === H.look() && D.last(name).kind === 'none', JSON.stringify(D.last(name))); }
  }

  console.log('== asked again only when there is something new ==');
  { const S = page({ mode: 'test', boxes: { hrView: 'cc' } }); await S.T.ensureHr(); await wait(60); S.T.renderHr(); S.T.renderHr(); await wait(60);
    ok('a plain redraw asks nothing', S.asked('payouts').length === 1);
    S.box('hrPeriod').value = '1'; S.T.renderHr(); await wait(60); ok('another period is asked', S.asked('payouts').length === 2 && S.last('payouts').kind === 'same', JSON.stringify(S.last('payouts')));
    S.T.HR().emp = null; await S.T.ensureHr(); await wait(60); ok('a Refresh asks again', S.asked('payouts').length === 3);
    S.box('hrView').value = 'rate'; S.T.renderHr(); await wait(60); S.T.hrEditRate(0); await S.dlg.onSave(pay({ rate: '13' })); await wait(60);
    ok('a saved rate asks again, and the lists agree', S.sent.filter(x => x.name === 'payout-lists').length === 2 && S.last('payout-lists').kind === 'same', JSON.stringify(S.last('payout-lists'))); }

  console.log('== what could not be read is not compared ==');
  for (const [what, boxes, load, lost, name, asked] of [
    ['the Job Work Register: no payout', { hrView: 'cc' }, hr, 'pt_baseData', 'payouts', 0], ['…and no slip', { hrView: 'slip', hrSlipEmp: 'Asha Rao' }, hr, 'pt_baseData', 'payout-lists', 0], ['the corrections: no payout', { hrView: 'cc' }, hr, 'pt_jwCorrReqs', 'payouts', 0],
    ['…but the rate list is', { hrView: 'rate' }, hr, 'pt_jwCorrReqs', 'payout-lists', 1], ['the rate list: none of it', { hrView: 'rate' }, hr, 'pt_rateList', 'payout-lists', 0], ['the attendance register', {}, attn, 'pt_attend', 'attendance', 0],
    ['the attendance register, for the week', {}, pa, 'pt_attend', 'production-analysis', 0], ['the targets: no target view', { kaGroup: 'target' }, pa, 'pt_kaTargets', 'karigar-analysis', 0], ['…but the weeks are', {}, pa, 'pt_kaTargets', 'karigar-analysis', 1]]) {
    const S = page({ mode: 'test', boxes, lost: [lost] }), H = page({ mode: 'harness', boxes, lost: [lost] }); await load(S); await load(H); await wait(60);
    ok(what, S.asked(name).length === asked && S.look() === H.look(), String(S.asked(name).length));
  }
  { const S = page({ mode: 'test', boxes: { hrView: 'cc' }, lost: ['pt_jwCorrReqs'] }); await S.T.ensureHr(); S.lost = []; S.T.HR().emp = null; await S.T.ensureHr(); await wait(60); ok('the corrections read at the next Refresh: compared again', S.asked('payouts').length === 1 && S.last('payouts').kind === 'same'); }
  { const S = page({ mode: 'test', boxes: { kaWeeks: 'custom', kaD1: '2026-11-17', kaD2: '2026-11-09' } }); await S.T.ensurePa(); await wait(60); ok('dates that make no range are not asked', !S.asked('karigar-analysis').length && S.asked('production-analysis').length === 1); }
  { const S = page({ mode: 'test', store: { 'srv:production-analysis': 'off' } }); await S.T.ensurePa(); await S.T.paRefresh(); await wait(60); ok('one read switched off: the other still goes, and again after Refresh', !S.asked('production-analysis').length && S.asked('karigar-analysis').length >= 1); }

  for (const [what, name, act] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const go = async o => { const S = page(Object.assign({ sheet: SHEET }, o)); await S.T.ensureHr(); let ret; try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; } S.end = { ret: ret === undefined ? null : ret, look: S.look(), db: S.db, steps: S.steps() }; return S; };
    const H = await go({ mode: 'harness' }), L = await go({ mode: 'live' });
    ok('off: one write, the same as without the check, nothing asked', H.writes().length === 1 && [null, ''].includes(H.end.ret) && same(L.end, H.end) && !L.sent.length && !L.log().length, JSON.stringify([H.end.ret, H.writes()]).slice(0, 400));
    const E = await go({ mode: 'test' }), q = E.asked(name), iAsk = E.events.findIndex(e => e.w === 'ask'), iWrite = E.events.findIndex(e => !['ask', 'get'].includes(e.w));
    ok('on: the same reads, write, words and answer', same(E.end, H.end), JSON.stringify([E.end.ret, E.writes(), H.writes()]).slice(0, 600));
    ok('asked once, at the trial address, before the write', q.length === 1 && q[0].url.endsWith('/erp/dry/' + name) && iAsk < iWrite);
    ok('it passes the action\'s own check', q.length === 1 && TS.saves[name][1](q[0].body) === '', q.length && TS.saves[name][1](q[0].body));
    ok('the action, run for real, writes the same', E.last(name).kind === 'same', JSON.stringify(E.last(name)));
    const other = async () => ({ ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] });
    for (const [says, server, kind] of [['is down', 'down', 'none'], ['never answers', 'silent', 'none'], ['says no', 'refuses', 'differs'], ['would write something else', other, 'differs']]) {
      const S = await go({ mode: 'test', server }); ok(`the server ${says}: the page saves the same`, same(S.end, H.end) && S.last(name).kind === kind, JSON.stringify([S.end.ret, S.last(name)]));
      if (server === other) ok('…and no figure is kept in the log', !/\d{2,}/.test(S.last(name).first.join(' ').replace(/pt_\w+(\/\w+)*/g, '').replace(/#/g, '')), JSON.stringify(S.last(name).first));
    }
    const F = await go({ mode: 'live', failWrite: true }), G = await go({ mode: 'test', failWrite: true });
    ok('a write that fails says the same, and nothing stays held', same(G.end, F.end) && /offline/.test(JSON.stringify([F.end.ret, F.look()])) && !G.T.HR().lstAsking && !G.T.HR().prAsking, JSON.stringify([F.end.ret, G.end.ret]));
  }

  console.log('== pressed again, or reloaded, while the server is waited for ==');
  const slow = async o => { let openIt; const g = new Promise(r => { openIt = r; }), S = page(Object.assign({ mode: 'test', wait: 5000, server: async () => { await g; return { ok: true, dryRun: true, changes: [] }; } }, o)); await S.T.ensureHr(); S.open = openIt; return S; };
  const safe = p => Promise.resolve(p).catch(e => 'threw: ' + e.message);
  { const S = await slow(); const a = safe(open(S, 'hrEmpNew').onSave(emp)); await wait(5); const b = await open(S, 'hrEmpNew').onSave(Object.assign({}, emp, { dept: 'Cutting' }));
    S.T.hrEditEmp(5); const c = await S.dlg.onDelete(), n = S.T.HR().emp.length; S.T.hrEditRate(0); const d = await S.dlg.onSave(pay({ rate: '13' })), e = await S.dlg.onDelete(); S.T.hrSetAdvance('Asha Rao'); const f = await S.dlg.onSave({ amount: '1' });
    ok('no other change to the three lists starts', [b, c, d, e, f].every(x => /still being saved/.test(x)) && n === 7, JSON.stringify([b, c, d, e, f]));
    S.open(); const r = await a; ok('…and one employee is saved', r === '' && S.writes().length === 1 && S.db.pt_empList.length === 7, r); }
  { const S = await slow(); const a = safe(open(S, 'hrPrNew').onSave(piece({ vendor: ['V1'] }))); await wait(5); const b = await open(S, 'hrPrNew').onSave(piece({ vendor: ['V2'] })); S.open(); const r = await a;
    ok('a vendor rate: the second press waits, one rate is saved', r === '' && /still being saved/.test(b) && S.writes().length === 1 && Object.keys(S.db.pt_printerRates).length === 2, JSON.stringify([r, b])); }
  { const S = await slow(); const a = safe(open(S, 'hrEmpNew').onSave(emp)); await wait(5); S.T.HR().emp = null; await S.T.ensureHr(); S.open(); const r = await a;
    ok('a Refresh during the wait: nothing is saved and it says so', /reloaded/.test(r) && !S.writes().length && S.T.HR().emp.length === 6, r);
    ok('…and it can be saved again', (await open(S, 'hrEmpNew').onSave(emp)) === '' && S.db.pt_empList.length === 7); }
  { const S = await slow(); const a = safe(open(S, 'hrEmpNew').onSave(emp)); await wait(5); S.db.pt_empList.push([CC, 'Somebody Else', 'Cutting', '']); S.open(); const r = await a;
    ok('somebody else saved during the wait: still refused, theirs is kept', /Somebody else changed this list/.test(r) && !S.writes().length && S.db.pt_empList.length === 7, r); }

  console.log('== deliberately not compared ==');
  for (const [what, name, act] of SAVES.filter(x => ['a pay rate changed', 'an advance for somebody new'].includes(x[0]))) { const S = page({ mode: 'test', me: { admin: false, tabs: ['hr'] } }); await S.T.ensureHr(); const r = await act(S);
    ok(`${what} by somebody who is no admin: saved, not asked, and noted why`, r === '' && S.writes().length === 1 && !S.sent.some(x => x.dry) && S.last(name).kind === 'none' && /not an admin/.test(S.last(name).text), JSON.stringify(S.last(name))); }
  { const S = page({ mode: 'test' }); await S.T.ensureHr(); S.T.prEdit(0); const r = await S.dlg.onSave(run()); ok('a vendor rate saved with nothing changed: the page writes its new time, and it is noted', r === '' && S.writes().length === 1 && !S.sent.some(x => x.dry) && S.last('printer-rate-edit').kind === 'none', JSON.stringify(S.last('printer-rate-edit'))); }
  { const S = page({ mode: 'test' }); await S.T.ensureHr(); const r = await open(S, 'hrEmpNew').onSave(Object.assign({}, emp, { name: 'asha rao' })); ok('a page check that says no: nothing is asked', /already listed/.test(r) && !S.sent.some(x => x.dry) && !S.writes().length, r); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
