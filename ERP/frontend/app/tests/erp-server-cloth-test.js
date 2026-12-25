/* THE SERVER CHECK OF ACCESSORIES AND GREIGE (24 Dec): the Accessories screen (acc-desk), its saves (accessory-movement, save-accessory-item,
 * import-accessories) and the Greige Desk's (greige-po, greige-store, greige-cut, greige-ledger). The real accessories.js and greige-desk.js
 * run here on made-up items, lots and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes, at once
 *   2. with it on the page writes exactly the same and says the same, whatever the server does; the question goes first
 *   3. what is sent passes the server's own check, and the server's own code (a save run for real on a made-up database by its trial code)
 *      agrees with the page: "same" in the log
 *   4. a second press while the server is waited for never saves twice, and quick saves land in the order they were made
 * The server's .ts files are imported straight from R-one/backend (Node 22.6 or newer; older: only the page's side is checked).
 *   node tests/erp-server-cloth-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + String(extra).slice(0, 1500) : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const tick = ms => new Promise(r => setTimeout(r, ms || 5));

/* ---- the page's own code ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b) + '\n'; };
const line = (f, start) => cut(f, start, '\n');
const fn = (f, name) => { const t = src(f), i = t.search(new RegExp('^(async )?function ' + name + '\\(', 'm')); if (i < 0) throw new Error(`${name} not found in ${f}`); return t.slice(i, t.indexOf('\n}', i) + 2) + '\n'; };
const DBR = 'core/database-read.js', JWE = 'production/job-work-entry.js', FUP = 'replenishment/follow-ups.js', ACCF = 'inventory/accessories.js', GDF = 'flow/greige-desk.js';
const CHECK = src('core/erp-server.js') + '\n';
const ACC_CODE = [CHECK, line('core/setup.js', 'const nf = '), fn('core/helpers.js', 'csvCell'), fn(DBR, 'ptList'), fn(DBR, 'ptDtMs'), line(DBR, 'const ptDate = '), fn(DBR, 'ptInRange'), line(DBR, 'const ptRangeOf = '),
  line('masters/master-database-edit.js', 'const mdbNum = '), cut(JWE, 'const accLedgerNow = ', '/** Zipper stock.'), fn(JWE, 'ptAccBalance'), fn(FUP, 'csvDelimiter'), fn(FUP, 'parseCsv'),
  src(ACCF).slice(0, src(ACCF).indexOf('/* ---- the consumption that lets the fence come down')),
  ';this.T = { srvLog, ACC, ensureAcc, renderAcc, accTakeBack, accEditItem, accEditTxn, accCsvRows, accCsvRun };'].join('\n');
/* the desk keeps its functions to itself: they are handed out at its last line, and its page is the test's */
const GD_CODE = (() => {
  const code = src(GDF), root = '  var GD_ROOT = null;', anchor = '  return { open: open,';
  if (code.split(root).length !== 2 || code.split(anchor).length !== 2) throw new Error('greige-desk.js: an anchor this test needs moved; update the test');
  const names = ['gdLoad', 'poOpen', 'poSave', 'poCloseToggle', 'poCancelToggle', 'poAskDecide', 'openDrawer', 'rdSave', 'issOpen', 'issSave', 'rrOpen', 'rrSave', 'rrDecide', 'gdDateDecide',
    'cutOpen', 'cutSave', 'ctsDecide', 'entryOpen', 'entrySave', 'wireEntry', 'wireLedger', 'lmSaveDb'];
  return CHECK + ';this.srvLogOf = srvLog;\n' + code.replace(root, '  var GD_ROOT = globalThis.__ROOT;').replace(anchor, () => '  globalThis.__GDT = { ' + names.join(', ')
    + ', now: function () { return { DB: DB, RD: RD, ISS: ISS, RR: RR, CUT: CUT, PO: PO_DRAFT, queue: GD_QUEUE, ready: GD_READY }; }, again: function () { GD_READY = null; return gdLoad(); } };\n' + anchor);
})();

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test', TODAY = '2026-12-22';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

const ACTIONS = {
  'accessory-movement': ['accessories', 'accessoryMovement', 'checkMoveInput'], 'save-accessory-item': ['accessories', 'saveAccessoryItem', 'checkItemInput'], 'import-accessories': ['accessories', 'importAccessories', 'checkCsvInput'],
  'greige-po': ['greige-po', 'greigePo', 'checkPoInput'], 'greige-store': ['greige-store', 'greigeStore', 'checkStoreInput'], 'greige-cut': ['greige-cut', 'greigeCut', 'checkCutInput'], 'greige-ledger': ['greige-ledger', 'greigeLedger', 'checkLedgerInput'],
};
let SERVER = null;
async function loadServer() {
  const files = {}, get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun, desk: await get('reads/acc-desk.ts') };
  for (const [name, [file, run, check]] of Object.entries(ACTIONS)) {
    const m = files[file] || (files[file] = await get('actions/' + file + '.ts'));
    if (typeof m[run] !== 'function' || typeof m[check] !== 'function') throw new Error(`${file}.ts does not have ${run} / ${check}`);
    out[name] = { run: m[run], check: m[check] };
  }
  return out;
}
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(name, body, db) {
  const tx = async work => {
    const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) { const v = at(d, a[0]); return [{ v: copy(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && String(r[a[1]]) === String(JSON.parse(a[2])))) : v) }]; }
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new SERVER.DryRun(tx);
  try { const answer = await SERVER[name].run(ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}
const deskRead = (body, db) => new SERVER.desk.AccDeskService({ cache: { refresh: async () => [], complete: true, data: { pt_accLedger: copy(db.pt_accLedger), pt_masters: copy(db.pt_masters) } }, now: () => NOW }).query(body);

/* ---- what both pages need from the browser ---- */
/** o: { on (the check), server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, db, failWrite, wait, off: [names switched off] } */
function browser(o) {
  const db = copy(o.db) || {}, events = [], store = {}, S = { db, events, sent: [], dlg: null }, nothing = () => {};
  (o.off || []).forEach(n => { store['srv:' + n] = 'off'; });
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  let seed = 0.123456789;                      // the same numbers in the same order on every run, never the same one twice
  const maths = Object.assign(Object.create(Math), { random: () => { seed = (seed * 9301 + 0.49297) % 1; return seed; } });
  S.writes = () => events.filter(e => !['ask', 'get'].includes(e.w));
  S.globals = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: maths, AbortController, clearTimeout, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { document: {}, addEventListener: (t, f) => { (S.win = S.win || {})[t] = f; }, __TEST_ERP: o.mode ? { mode: o.mode } : o.on ? {} : undefined }, AUDIT: { on: !o.harness }, auditId: () => 'mj2k4x9a_q7w3zt',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, ME: { email: ME, name: 'Lead', admin: true, tabs: [] },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); let a;
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      if (typeof o.server === 'function') a = await o.server(name, body, db);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other' || !SERVER) a = { ok: true, dryRun: true, total: 1, rows: [{ code: 'NOT-HERE' }], kpis: {}, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = /\/read\//.test(url) ? await deskRead(body, db) : await trial(name, body, db);
      return { status: 200, json: async () => copy(a) };
    },
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); },
    ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
  };
  return S;
}

/* ================= ACCESSORIES ================= */
const LIST = [{ code: '30', name: 'Zip 30', category: 'Zipper', unit: 'pcs', reorderLevel: 100 }, { code: 'CUTTER-01', name: 'Rotary cutter', category: 'Tool', unit: 'pcs', reorderLevel: null }, { code: 'T-RED', name: 'Thread red', category: 'Thread', unit: 'reel', reorderLevel: 5, returnable: true }];
const mv = (id, txnType, itemCode, qty, date, issuedTo, more) => Object.assign({ _id: id, txnType, itemCode, qty, date, issuedTo: issuedTo || '', ref: '', remarks: '', createdBy: 'store@example.test', createdAt: '2026-12-01T00:00:00.000Z' }, more);
const LEDG = Object.fromEntries([mv('acc_1', 'OPENING', '30', 500, '2026-12-01'), mv('acc_2', 'OUT', '30', 120.5, '2026-12-05', 'Asha Rao', { ref: 'JW-1' }), mv('acc_3', 'IN', 'cutter-01', 4, '2026-12-02'), mv('acc_4', 'OUT', 'CUTTER-01', 3, '2026-12-06', 'Binu Das', { remarks: 'for the week' }),
  mv('acc_5', 'RETURN', 'CUTTER-01', 1, '2026-12-08', 'binu das'), mv('acc_6', 'IN', 'OLD-9', 7, '2026-12-03'), mv('acc_7', 'OUT', '30', 2, '2026-12-09', '', { auto: true })].map(r => [r._id, r]));
const ACC_DB = { pt_masters: { accessories: LIST }, pt_accLedger: LEDG };
async function accPage(o) {
  const S = browser(Object.assign({ db: ACC_DB, off: ['acc-desk'] }, o)), boxes = {}, nothing = () => {};
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', className: '', innerHTML: '', classList: { toggle: nothing, add: nothing, remove: nothing }, addEventListener: nothing });
  box('acView').value = 'stock'; Object.entries(o.boxes || {}).forEach(([k, v]) => { box(k).value = v; });
  const ctx = vm.createContext(Object.assign(S.globals, { $: box, esc: String, dToday: () => TODAY, ptStamp: () => 'now', ptEmpty: nothing, ptDebounce: nothing, ptDownload: nothing, spIsVendor: () => false, PTG_MASTER: ['masters'],
    PTG: { masters: null }, PTE: { emp: [] }, ptNeed: async () => { ctx.PTG.masters = copy(S.db.pt_masters); }, ptOpenDialog: c => { S.dlg = c; } }));
  vm.runInContext(ACC_CODE, ctx);
  Object.assign(S, { T: ctx.T, ctx, box, log: () => ctx.T.srvLog(), say: () => box('acMsg').textContent });
  await ctx.T.ensureAcc(); S.events.length = 0;
  S.idle = async () => {};
  S.held = () => ({ items: ctx.T.ACC.items, ledger: ctx.T.ACC.ledger });
  return S;
}
const newItem = v => S => { S.box('acNewItem').onclick(); return S.dlg.onSave(Object.assign({ name: 'Care label', category: 'Label', unit: '', reorderLevel: '50.5', returnable: 'follow the kind' }, v)); };
const newMove = v => S => { S.box('acNewTxn').onclick(); return S.dlg.onSave(Object.assign({ txnType: 'IN', itemCode: '30', qty: '40', date: '2026-12-20', issuedTo: '', ref: ' B-7 ', remarks: ' new box ' }, v)); };
const CSV = 'Code,Name,Kind,Unit,Re-order level,Movement,Qty,Date,Issued to,Reference,Remarks\n30,,,,,IN,25,2026-12-21,,R-1,\nT-BLUE,Thread blue,thread,reel,12,OPENING,30,2026-12-21,,,first\nL-CARE,Care label,Label,,words,,,,,,\ncutter-01,,,,,OUT,1,,Asha Rao,,\n';
const ACC_SAVES = [
  ['stock taken in', 'accessory-movement', newMove({})],
  ['an issue with a name on it', 'accessory-movement', newMove({ txnType: 'OUT', qty: '0.5', issuedTo: ' Asha Rao ' })],
  ['an adjustment downwards', 'accessory-movement', newMove({ txnType: 'ADJUST', qty: '-20' })],
  ['a lent thing taken back', 'accessory-movement', S => { S.T.accTakeBack('Binu Das', 'CUTTER-01'); return S.dlg.onSave({ qty: '2', date: TODAY, remarks: ' ok ' }); }],
  ['a movement corrected', 'accessory-movement', S => { S.T.accEditTxn('acc_2'); return S.dlg.onSave({ txnType: 'OUT', itemCode: '30', qty: '100', date: '2026-12-05', issuedTo: 'Binu Das', ref: 'JW-1', remarks: '' }); }],
  ['a movement deleted', 'accessory-movement', S => { S.T.accEditTxn('acc_2'); return S.dlg.onDelete(); }],
  ['a new item', 'save-accessory-item', newItem({ code: ' L-CARE ' })],
  ['a new item that comes back', 'save-accessory-item', newItem({ code: 'SCISSOR', category: 'Tool', reorderLevel: '', returnable: 'yes — it is lent' })],
  ['an item with movements renamed in its name only', 'save-accessory-item', S => { S.T.accEditItem('30'); return S.dlg.onSave({ code: 'ignored', name: 'Zip thirty', category: 'Zipper', unit: 'pcs', reorderLevel: '90', returnable: 'follow the kind' }); }],
  ['the code of an unused item changed', 'save-accessory-item', S => { S.T.accEditItem('T-RED'); return S.dlg.onSave({ code: 'T-RED-2', name: 'Thread red', category: 'Thread', unit: 'reel', reorderLevel: '5', returnable: 'no — it is used up' }); }],
  ['an unused item deleted', 'save-accessory-item', S => { S.T.accEditItem('T-RED'); return S.dlg.onDelete(); }],
  ['a file of items and movements', 'import-accessories', async S => { const { rows, bad } = S.T.accCsvRows(CSV); if (bad.length) throw new Error(bad.join(' ')); return S.T.accCsvRun(rows); }, 2],
].map(([what, name, act, writes]) => ({ what, name, act, writes: writes || 1, open: accPage }));

/* ================= THE GREIGE DESK ================= */
const S62 = { rfd: 'Sheeting 62', greige: 'Greige Sheeting 67', active: true, rfdWidth: '62' }, P44 = { rfd: 'Poplin 44', greige: 'Greige Poplin 48', active: true };
const MILL = 'Shri Balaji Mills', PROC = 'Bright RFD', NO = n => 'RIDHI/PO/GREIG/00' + n;
const po = (n, more) => Object.assign({ id: 'p' + n, poNo: NO(n), date: '2026-12-01', mill: MILL, pay: '30 days', disp: '', dest: '', terms: '', other: '', tc: '', sent: { at: '2026-12-01' },
  lines: [{ rfd: 'Sheeting 62', greige: 'Greige Sheeting 67', desc: 'RFD ready: Sheeting 62', due: '2026-12-30', metres: '1000', rate: '50' }] }, more);
const fb = (id, lot, txnType, qty, date, more) => Object.assign({ id, date, lot, fabricType: /RFD$/.test(txnType) && txnType !== 'ISSUE_TO_RFD' || txnType === 'ISSUE_TO_CUTTING' ? 'Sheeting 62' : 'Greige Sheeting 67', txnType, qty, party: txnType === 'RECEIVE_GREIGE' ? MILL : PROC, bill: '', orderNo: NO(1), done: false }, more);
const GPO = [po(1, { lines: [Object.assign({}, po(1).lines[0], { metres: '3000' }), { rfd: 'Poplin 44', greige: 'Greige Poplin 48', desc: 'RFD ready: Poplin 44', due: '2026-12-30', metres: '500', rate: '61.5', disc: '2' }] }), po(2),
  po(3, { closed: { at: '2026-12-10', short: 1000, by: 'Neha', how: 'by hand' }, log: [{ at: '2026-12-10T05:00:00.000Z', what: 'closed', by: 'Neha', note: 'by hand · 1,000 m not supplied' }] }),
  po(4, { status: 'cancelled', cancelled: { at: '2026-12-09', by: 'Neha' } }), po(5, { closeAsk: { at: '2026-12-15T05:00:00.000Z', by: 'Ramesh', challan: 'SBM/9' } })];
const FAB = [fb('a1', 'LOT-001', 'RECEIVE_GREIGE', 300.5, '2026-12-03', { bill: 'SBM/1', chId: 'c1', lr: 'LR-1', pieces: [{ than: '101', m: 150.2, chk: null }, { than: '102', m: 150.3, chk: null }] }),
  fb('a2', 'LOT-002', 'RECEIVE_GREIGE', 200, '2026-12-03', { bill: 'SBM/2', chId: 'c2' }), fb('b2', 'LOT-002', 'ISSUE_TO_RFD', 200, '2026-12-05', { bill: 'RIDHI/RFD/001' }),
  fb('a3', 'LOT-003', 'RECEIVE_GREIGE', 100, '2026-12-03', { bill: 'SBM/3', chId: 'c3' }), fb('b3', 'LOT-003', 'ISSUE_TO_RFD', 100, '2026-12-05', { bill: 'RIDHI/RFD/002' }),
  fb('d3', 'LOT-003', 'RECEIVE_RFD', 98, '2026-12-08', { bill: 'BR/3', final: true, pieces: [{ than: '1', m: 50 }, { than: '2', m: 48 }] }),
  fb('e3', 'LOT-003', 'ISSUE_TO_CUTTING', 11.43, '2026-12-10', { party: 'Cutting', size: { w: 60, l: 90 }, pcs: 5, cutToSize: true, approval: { status: 'pending', ask: 'Cut 5 pcs', by: 'Ramesh', at: '2026-12-10T05:00:00.000Z' } }),
  fb('a4', 'LOT-004', 'RECEIVE_GREIGE', 100, '2026-12-03', { bill: 'SBM/4', chId: 'c4' }), fb('b4', 'LOT-004', 'ISSUE_TO_RFD', 100, '2026-12-05', { bill: 'RIDHI/RFD/003' }),
  fb('d4', 'LOT-004', 'RECEIVE_RFD', 80, '2026-12-09', { bill: 'BR/4', final: true, pieces: [{ than: '1', m: 80 }], approval: { status: 'pending', pct: 20, askedBy: 'Ramesh', at: '2026-12-09' } }),
  fb('a6', 'LOT-006', 'RECEIVE_GREIGE', 60, '2026-12-18', { bill: 'SBM/6', chId: 'c6', dateAsk: { at: '2026-12-18T05:00:00.000Z', by: 'ramesh@example.test', date: '2026-12-16', status: 'waiting' } }),
  fb('a7', 'LOT-007', 'RECEIVE_GREIGE', 40, '2026-12-18', { bill: 'SBM/6', chId: 'c6', fabricType: 'Greige Poplin 48', dateAsk: { at: '2026-12-18T05:00:00.000Z', by: 'ramesh@example.test', date: '2026-12-16', status: 'waiting' } }),
  fb('o8', 'LOT-008', 'OPENING_RFD', 500, '2026-12-01', { party: '', orderNo: '' }), fb('w8', 'LOT-008', 'DAMAGE', 5, '2026-12-02', { party: '', orderNo: '', fabricType: 'Sheeting 62', state: 'RFD', remark: 'oil', note: 'oil', done: true, doneBy: 'Neha', doneAt: '2026-12-03T05:00:00.000Z' }),
  fb('k8', 'LOT-008', 'ISSUE_TO_CUTTING', 100, '2026-12-11', { party: 'Cutting', orderNo: '', lines: ['L2'], lineWas: { L2: { at: 'x', metres: 90, what: 'Sheeting 62' } }, forOrders: 'ORD-2' })];
const byId = l => Object.fromEntries(l.map(r => [r.id, r]));
const GD_DB = { pt_gdTest: { co: { name: 'RIDHI', poPrefix: 'RIDHI/PO/GREIG/', poNext: 1, rfdPrefix: 'RIDHI/RFD/' }, mst: [S62, P44],
  ven: [{ name: MILL, kind: 'Supplier', active: true }, { name: PROC, kind: 'RFD Processor', active: true }], gpo: byId(GPO), fab: byId(FAB) },
  pt_flowDemand: { L1: { orderNo: 'ORD-1' }, L2: { orderNo: 'ORD-2', fabricReady: { at: 'y', by: 'x', what: 'Sheeting 62', metres: 100, lot: 'LOT-008', cutEntry: 'k8' } }, L3: { orderNo: 'ORD-3', fabricReady: { at: 'x', metres: 20.25, what: 'Sheeting 62' } } } };
const stub = id => {
  const cls = new Set(), attrs = {}, on = {};
  return { id: id || '', on, value: '', textContent: '', innerHTML: '', className: '', placeholder: '', title: '', hidden: false, readOnly: false, checked: false, open: false, max: '', min: '', style: {},
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), toggle: (c, v) => ((v === undefined ? !cls.has(c) : v) ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
    getAttribute: k => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = String(v); }, removeAttribute: k => { delete attrs[k]; }, hasAttribute: k => k in attrs, addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); },
    focus() {}, select() {}, querySelector: () => null, querySelectorAll: () => [] };
};
async function gdPage(o) {
  const S = browser(Object.assign({ db: GD_DB }, o)), els = {}, clicks = [];
  const box = id => els[id] || (els[id] = stub(id));
  const ctx = vm.createContext(Object.assign(S.globals, { __ROOT: { getElementById: box, querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, f) => { if (t === 'click') clicks.push(f); } }, pslSlot: () => '', pslFill: () => {} }));
  vm.runInContext(GD_CODE, ctx);
  const G = ctx.__GDT;
  Object.assign(S, { G, ctx, box, clicks, log: () => ctx.srvLogOf(), say: () => box('toast').textContent, held: () => { const d = G.now().DB; return { gpo: d.gpo, fab: d.fab }; } });
  await G.gdLoad();
  if (!G.now().DB) throw new Error('the desk did not load');
  S.events.length = 0;
  S.idle = async () => { for (let i = 0; i < 400 && G.now().queue; i++) await tick(5); };
  S.fill = v => Object.entries(v).forEach(([k, x]) => { if (typeof x === 'boolean') box(k).checked = x; else box(k).value = x; });
  return S;
}
const twice = f => S => { const b = stub('btn'); f(S, b); f(S, b); };              // "press again to …"
const receive = (li, bales, v) => S => { S.G.openDrawer(NO(1)); const R = S.G.now().RD; Object.keys(bales).forEach(i => { R.lines[i] = bales[i]; }); Object.assign(R.sup, li || {}); S.fill(Object.assign({ dNo: 'SBM/20', dLr: 'LR-9', dInv: 'INV-1', dTrn: 'Test Transport', dDate: TODAY }, v)); return S.G.rdSave(); };
const raise = S => { S.G.poOpen(''); const D = S.G.now().PO; Object.assign(D.lines[0], { metres: '250.5', rate: '48.25', disc: '1.5', due: '2026-12-30' }); D.lines.push({ rfd: 'Poplin 44', greige: 'Greige Poplin 48', desc: 'RFD ready: Poplin 44', descAuto: true, due: '2027-01-05', metres: '100', rate: '60', disc: '', _rec: 0 });
  S.fill({ poMill: 'shri balaji mills', poPay: ' 45 days ', poDisp: 'by road', poDest: 'Jaipur', poTerms: '', poOther: '', poTc: 'Line one\nLine two' }); return S.G.poSave(); };
const issue = f => S => { S.G.issOpen(NO(1), 'LOT-001'); f(S.G.now().ISS); S.fill({ issProc: PROC, issRem: ' handle with care ', issRate: '4.5' }); return S.G.issSave(); };
const back = (lot, thans, last, v) => S => { S.G.rrOpen(NO(1), lot); const R = S.G.now().RR; R.thans[lot] = thans; R.last[lot] = last; S.fill(Object.assign({ rrNo: 'BR/9', rrDate: TODAY }, v)); return S.G.rrSave(); };
const LINES = [{ key: 'L1', orderNo: 'ORD-1', sku: 'TESTSKU1', pcs: 10, metres: 25.55, was: null }, { key: 'L3', orderNo: 'ORD-3', sku: 'TESTSKU3', pcs: 5, metres: 20.25, was: GD_DB.pt_flowDemand.L3.fabricReady, ready: true }];
const cutting = (lot, f, v) => S => { S.G.cutOpen(lot); f(S.G.now().CUT); S.fill(Object.assign({ cutTo: ' Cutting master ', cutRem: 'rush' }, v)); return S.G.cutSave(); };
const entry = (kind, row, v) => S => { S.box('enKind').value = kind; S.G.entryOpen(kind, row ? S.G.now().DB.fab.find(r => r.id === row) : null); S.fill(v); return S.G.entrySave(); };
const removeEntry = id => S => { S.G.wireEntry(); const r = S.G.now().DB.fab.find(x => x.id === id); S.box('enKind').value = r.txnType; S.G.entryOpen(r.txnType, r); const b = S.box('enDelete'), f = b.on.click[0]; f.call(b); f.call(b); };
const tickDone = id => S => { S.clicks.length = 0; S.G.wireLedger(); const t = { id: '', getAttribute: k => (k === 'data-done' ? id : null) }; S.clicks[0]({ target: { closest: () => t } }); };
const poRow = (S, no) => S.G.now().DB.gpo.find(p => p.poNo === no);
const GD_SAVES = [
  ['a PO raised', 'greige-po', raise],
  ['an open PO changed', 'greige-po', S => { S.G.poOpen(NO(1)); S.G.now().PO.lines[0].metres = '2500'; S.fill({ poPay: '60 days' }); return S.G.poSave(); }],
  ['a challan received, two fabrics', 'greige-po', receive(null, { 0: [{ than: '1', m: '100.25' }, { than: '', m: '99' }], 1: [{ than: '7', m: '50' }] })],
  ['a challan that came on an earlier day', 'greige-po', receive(null, { 0: [{ than: '1', m: '100' }] }, { dDate: '2026-12-20', dLr: '', dInv: '', dTrn: '' })],
  ['the last challan: the PO is closed with it', 'greige-po', receive(null, { 1: [{ than: '1', m: '100' }] }, { dClose: true })],
  ['more than the 10%: a supplement PO for the rest', 'greige-po', receive({ 1: true }, { 1: [{ than: '1', m: '400' }, { than: '2', m: '300' }] })],
  ['a PO closed', 'greige-po', twice((S, b) => S.G.poCloseToggle(NO(1), b))],
  ['a PO opened again', 'greige-po', twice((S, b) => S.G.poCloseToggle(NO(3), b))],
  ['a PO cancelled', 'greige-po', twice((S, b) => S.G.poCancelToggle(NO(2), b))],
  ['a cancel undone', 'greige-po', twice((S, b) => S.G.poCancelToggle(NO(4), b))],
  ['the store\'s close request approved', 'greige-po', S => S.G.poAskDecide(NO(5), true, stub('btn'))],
  ['the store\'s close request turned down', 'greige-po', twice((S, b) => { S.box('pkr-p5').value = ' the rest is on its way '; S.G.poAskDecide(NO(5), false, b); })],
  ['bales issued for RFD, one of them in part', 'greige-store', issue(I => { I.pick['LOT-001'] = { 101: true, 102: true }; I.bq['LOT-001|102'] = '100.4'; })],
  ['RFD received in part', 'greige-store', back('LOT-002', [{ than: '1', m: '60.5' }, { than: '', m: '30' }], false)],
  ['the rest of a lot, more lost than allowed: waits for approval', 'greige-store', back('LOT-002', [{ than: '1', m: '150' }], true, { rrDate: '2026-12-20' })],
  ['a shrunk receipt approved', 'greige-store', S => S.G.rrDecide('d4', true, stub('btn'))],
  ['a shrunk receipt rejected', 'greige-store', twice((S, b) => S.G.rrDecide('d4', false, b))],
  ['a changed receive date approved, both lots of the challan', 'greige-store', S => S.G.gdDateDecide('a6', true, ''), 3],
  ['a changed receive date refused', 'greige-store', S => S.G.gdDateDecide('a7', false, ' not the day on the challan '), 3],
  ['a than sent to cutting for two products', 'greige-cut', cutting('LOT-003', C => { C.lines = LINES; C.lpick = { L1: true, L3: true }; C.pick = { 1: true }; })],
  ['metres sent to cutting from a lot without thans', 'greige-cut', cutting('LOT-008', C => { C.lines = LINES; C.lpick = { L1: true }; C.qty = '30.25'; }, { cutTo: '', cutRem: '' })],
  ['a cut to size asked', 'greige-cut', cutting('LOT-008', C => { C.mode = 'size'; C.w = '60'; C.l = '90'; C.p = '12'; })],
  ['a cut to size approved', 'greige-cut', S => S.G.ctsDecide('e3', true, '')],
  ['a cut to size refused, with why', 'greige-cut', S => S.G.ctsDecide('e3', false, ' not needed ')],
  ['a cut to size refused without a reason', 'greige-cut', S => S.G.ctsDecide('e3', false, '')],
  ['greige written off', 'greige-ledger', entry('DAMAGE', '', { enLot: 'LOT-001', enFab: 'Greige Sheeting 67', enQty: '3.5', enParty: '', enRemark: 'oil stain' })],
  ['RFD bought ready, part of it sent back', 'greige-ledger', entry('PURCHASE_RFD', '', { enLot: 'LOT-020', enFab: 'Poplin 44', enQty: '120', enReturned: '20', enParty: MILL, enBill: 'SBM/77', enRemark: '' })],
  ['opening RFD', 'greige-ledger', entry('OPENING_RFD', '', { enLot: 'LOT-021', enFab: 'Sheeting 62', enQty: '75.5', enParty: '', enBill: '', enRemark: '' })],
  ['an opening entry corrected', 'greige-ledger', entry('OPENING_RFD', 'o8', { enQty: '480', enRemark: 'counted again' })],
  ['an entry removed', 'greige-ledger', removeEntry('w8')],
  ['a cutting entry removed: its product waits for cloth again', 'greige-ledger', removeEntry('k8')],
  ['an entry ticked as dealt with', 'greige-ledger', tickDone('a1')],
  ['the tick taken off', 'greige-ledger', tickDone('w8')],
].map(([what, name, act, writes]) => ({ what, name, act, writes: writes || 1, open: gdPage, desk: true }));

/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }
const slow = async (open, o) => { const g = gate(), S = await open(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.go = g.open; return S; };

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    /* Node 22.6 to 22.17 reads .ts only when asked to: once more, asked */
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    if (major > 22 || (major === 22 && minor >= 6)) ok('the server\'s files can be loaded', false, e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only the page's side is checked.`);
  }

  for (const { what, name, act, writes, open, desk } of ACC_SAVES.concat(GD_SAVES)) {
    console.log(`== ${name}: ${what} ==`);
    const run = async o => {
      const S = await open(o); let ret;
      try { const p = act(S); S.atOnce = S.writes().length; ret = await p; } catch (e) { ret = 'threw: ' + e.message; }
      await S.idle(); S.end = { ret: ret === undefined ? null : ret, said: S.say(), writes: S.writes(), db: S.db, held: copy(S.held()) }; return S;
    };
    const off = await run({ server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === writes && !off.sent.length && !off.log().length && !/^(threw|Not |Already)/.test(String(off.end.ret)), JSON.stringify([off.end.ret, off.end.said, off.writes()]));
    if (desk && writes === 1) ok('off: the write leaves in the same moment', off.atOnce === 1);
    const on = await run({ on: true, server: 'real' });
    ok('on: the same writes, words, answer and screen', same(on.end, off.end), JSON.stringify(on.end.writes) + ' / ' + JSON.stringify(off.end.writes) + ' / ' + on.end.ret);
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), first = on.events.findIndex(e => !['ask', 'get'].includes(e.w)), body = (on.sent[0] || {}).body || {};
    ok('asked once, by its own name, at the trial address, before the write', asks.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && asks[0] < first, JSON.stringify(on.events.map(e => e.w)));
    if (SERVER) {
      ok('it passes the action\'s own check', SERVER[name].check(body) === '', SERVER[name].check(body) + JSON.stringify(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
      let moved = '';                                  // one figure of the real answer moved by one (a removal or a tick writes none)
      const bump = (v, at) => { for (const k of Object.keys(v || {})) { if (moved) return; if (typeof v[k] === 'number') { v[k] += 1; moved = at + '/' + k; } else if (v[k] && typeof v[k] === 'object') bump(v[k], at + '/' + k); } };
      const M = await run({ on: true, server: async (n, b, db) => { const a = copy(await trial(n, b, db)); a.changes.forEach(c => { if (c.v && typeof c.v === 'object') bump(c.v, c.p); else if (typeof c.v === 'number' && !moved) { c.v += 1; moved = c.p; } }); return a; } }), m = M.log().slice(-1)[0] || {};
      ok(moved ? 'one figure of it moved by one is found' : '(no figure in this save to move)', m.kind === (moved ? 'differs' : 'same') && same(M.end, off.end), moved + JSON.stringify(m));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && l.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, S.end.writes, l]));
    }
  }

  console.log('== the Accessories screen beside the server\'s ==');
  const screen = async (boxes, o) => { const S = await accPage(Object.assign({ on: true, server: 'real', off: [], boxes }, o)); for (let i = 0; i < 60 && !S.log().length; i++) await tick(5); return S; };
  for (const [what, boxes] of [['stock', {}], ['stock of one kind', { acCat: 'Tool' }], ['stock, searched', { acQ: ' ZIP ' }], ['who has what', { acView: 'who' }], ['who has what, searched', { acView: 'who', acQ: 'binu' }],
    ['the movements', { acView: 'ledger' }], ['the movements of some days', { acView: 'ledger', acD1: '2026-12-03', acD2: '2026-12-06' }], ['dates left in the hidden boxes', { acView: 'stock', acD1: '2026-12-03' }]]) {
    const S = await screen(boxes), l = S.log()[0] || {}, b = (S.sent[0] || {}).body || {};
    if (!SERVER) { ok(`${what}: asked`, S.sent.length === 1); continue; }
    ok(`${what}: the question passes the read's own check, and the rows and boxes are the same`, S.sent.every(x => x.url.endsWith('/erp/read/acc-desk')) && !SERVER.desk.checkAccQuery(b).error && l.kind === 'same', JSON.stringify([b, l]));
  }
  { const drawn = async o => { const S = await screen({}, o); return { S, seen: S.box('acTable').innerHTML + S.box('acKpis').innerHTML + S.say() }; };
    const live = await drawn({ on: false }), harness = await drawn({ harness: true }), site = await drawn({ mode: 'live' });
    ok('off, in a harness, and on the live site: nothing is asked', [live, harness, site].every(x => !x.S.sent.length && !x.S.log().length));
    if (SERVER) {
      const wrong = await drawn({ server: (n, b, db) => { const d = copy(db); d.pt_accLedger.acc_1.qty = 501; return deskRead(b, d); } }), l = wrong.S.log()[0] || {};
      ok('another figure on the server is found, by item and column, and in the box', l.kind === 'differs' && l.first.some(d => /^30 · balance: page 377\.5 \/ server 378\.5/.test(d)) && l.first.some(d => /box inStock/.test(d)), JSON.stringify(l));
      ok('…and the screen is as without the check', wrong.seen === live.seen);
    }
    for (const server of ['down', 'refuses', 'silent']) { const x = await drawn({ server }); ok(`the server ${server === 'down' ? 'is down' : server === 'silent' ? 'never answers' : 'says no'}: the screen is the same, nothing is called a difference`, x.seen === live.seen && !x.S.log().some(z => z.kind === 'differs'), JSON.stringify(x.S.log())); }
    const S = await screen({}); const n = S.sent.length; S.T.renderAcc(); await tick(); ok('drawn again with nothing changed: not asked again', S.sent.length === n);
    S.sent.length = 0; S.T.ACC.busy = true; S.T.renderAcc(); S.T.ACC.busy = false; S.T.ACC.err = 'x'; S.T.renderAcc(); await tick(); ok('while it loads, or after a failed read: not asked', !S.sent.length); }

  console.log('== a page check that says no: nothing is asked ==');
  { const no = async (what, open, act) => { const S = await open({ on: true, server: 'other' }); await act(S); await S.idle(); ok(what, !S.sent.length && !S.writes().length, JSON.stringify(S.sent)); };
    await no('an issue of more than the shelf holds', accPage, newMove({ txnType: 'OUT', qty: '5000', issuedTo: 'Asha Rao' }));
    await no('an item that is already on the list', accPage, newItem({ code: 'cutter-01' }));
    await no('a challan number that is already in', gdPage, receive(null, { 0: [{ than: '1', m: '100' }] }, { dNo: 'SBM/1' }));
    await no('a first press on Close', gdPage, S => S.G.poCloseToggle(NO(1), stub('btn')));
    await no('cloth for products without a product', gdPage, cutting('LOT-003', C => { C.lines = LINES; C.pick = { 1: true }; }));
    await no('a write-off of more than there is', gdPage, entry('DAMAGE', '', { enLot: 'LOT-001', enFab: 'Greige Sheeting 67', enQty: '9000', enRemark: 'oil' })); }

  console.log('== not compared, saved all the same: what the server has no save for ==');
  { const S = await gdPage({ on: true, server: 'other' });
    entry('RECEIVE_GREIGE', 'a2', { enQty: '190' })(S); await S.idle();
    ok('a correction that keeps its kind is asked about', S.sent.length === 1 && S.writes().length === 1);
    entry('ISSUE_TO_RFD', 'b2', { enQty: '150', enBill: 'RIDHI/RFD/001' })(S); await S.idle();
    const kept = S.sent.length; S.G.now().DB.fab.find(r => r.id === 'a1').remark = 'typed on another screen of the desk'; S.G.lmSaveDb(); await S.idle();
    ok('a save without a question is written and not asked about', S.sent.length === kept && S.db.pt_gdTest.fab.a1.remark === 'typed on another screen of the desk'); }
  if (SERVER) { const S = await gdPage({ on: true, server: 'real' });
    entry('RECEIVE_RFD', 'd3', { enQty: '98', enBill: 'BR/3-A', enFinal: true })(S); await S.idle();
    const l = S.log().slice(-1)[0] || {};
    ok('correcting a receipt: the page drops its PO number, the server keeps it, and the check says so (a page bug, reported)', l.kind === 'differs' && l.n === 1 && /orderNo: page nothing \/ server "RIDHI/.test(l.first[0]) && S.db.pt_gdTest.fab.d3.orderNo === '', JSON.stringify(l)); }

  console.log('== pressed again while the server is waited for ==');
  { const S = await slow(accPage); S.box('acNewTxn').onclick(); const v = { txnType: 'IN', itemCode: '30', qty: '40', date: TODAY }, a = S.dlg.onSave(copy(v)); await tick();
    S.box('acNewTxn').onclick(); const b = await S.dlg.onSave(copy(v)), c = await newItem({ code: 'NEW-1' })(S); S.T.accEditTxn('acc_2'); const d = await S.dlg.onDelete(); S.T.accTakeBack('Binu Das', 'CUTTER-01'); const e = await S.dlg.onSave({ qty: '1', date: TODAY });
    let f = ''; try { await S.T.accCsvRun(S.T.accCsvRows(CSV).rows); } catch (x) { f = x.message; }
    ok('accessories: no other save starts', [b, c, d, e, f].every(x => /still being saved/.test(x)) && !S.writes().length, JSON.stringify([b, c, d, e, f]));
    S.go(); const r = await a; ok('…and the first is saved once', r === '' && S.writes().length === 1);
    ok('…and afterwards the next one can be', (await newItem({ code: 'NEW-1' })(S)) === '' && S.db.pt_masters.accessories.length === 4); }
  { const S = await slow(accPage), a = newItem({ code: 'NEW-1' })(S); await tick();
    put(S.db, 'pt_masters/accessories', LIST.concat([{ code: 'THEIRS', name: 'from another PC' }])); S.T.ACC.items = copy(LIST);   // a Refresh, and another PC's new item, during the wait
    S.go(); const r = await a, codes = S.db.pt_masters.accessories.map(x => x.code);
    ok('accessories: a Refresh and another PC\'s item during the wait: both items are on the list', r === '' && ['30', 'NEW-1', 'THEIRS'].every(c => codes.includes(c)) && codes.length === 5, JSON.stringify(codes)); }
  { const S = await slow(accPage), real = S.ctx.ptGet; let reads = 0, other = null;
    S.ctx.ptGet = async p => { const v = await real(p); if (p === 'pt_masters/accessories' && ++reads === 2) { S.T.ACC.items = copy(LIST); S.box('acNewTxn').onclick(); other = await S.dlg.onSave({ txnType: 'IN', itemCode: '30', qty: '1', date: TODAY }); } return v; };
    const a = newItem({ code: 'NEW-1' })(S); await tick(); S.go(); const r = await a, codes = S.db.pt_masters.accessories.map(x => x.code);
    ok('accessories: a Refresh that ends during the second read of the list: the new item is still written, and no other save starts then', r === '' && codes.includes('NEW-1') && codes.length === 4 && /still being saved/.test(other), JSON.stringify([codes, other])); }
  { const S = await slow(gdPage); cutting('LOT-003', C => { C.lines = LINES; C.lpick = { L1: true }; C.pick = { 1: true }; })(S); await tick();
    ok('greige: the window is closed and the entry on the desk at once, the write waits', S.G.now().CUT === null && S.held().fab.length === FAB.length + 1 && !S.writes().length && S.sent.length === 1);
    let blocked = 0; S.win.beforeunload({ preventDefault: () => { blocked++; } }); ok('…closing the browser tab now asks first', blocked === 1);
    S.G.cutOpen('LOT-003'); const left = S.G.now().CUT; ok('…the than that went is not offered again', !!left && !/data-cutthan="1"/.test(S.box('cutBody').innerHTML) && /data-cutthan="2"/.test(S.box('cutBody').innerHTML));
    twice((X, b) => X.G.poCancelToggle(NO(2), b))(S); await tick();
    const again = S.G.again(); await tick();
    ok('…a second save waits behind it, and so does reading the desk again', !S.writes().length && S.sent.length === 1 && !S.events.some(e => e.w === 'get'));
    S.go(); await again; await S.idle();
    ok('…both land once, in the order they were made', S.writes().length === 2 && Object.keys(S.writes()[0].v).some(p => /flowDemand\/L1/.test(p)) && same(Object.keys(S.writes()[1].v), ['pt_gdTest/gpo/p2']), JSON.stringify(S.writes().map(w => Object.keys(w.v))));
    ok('…and the desk read again has both', S.held().fab.length === FAB.length + 1 && poRow(S, NO(2)).status === 'cancelled');
    blocked = 0; S.win.beforeunload({ preventDefault: () => { blocked++; } }); ok('…the tab closes freely afterwards', blocked === 0); }
  { const S = await slow(gdPage), a = S.G.gdDateDecide('a6', true, ''); await tick();
    const b = await S.G.gdDateDecide('a6', false, 'late'); S.go(); const r = await a;
    ok('greige: a date is decided once', r === '' && /still being decided/.test(b) && S.db.pt_gdTest.fab.a6.dateAsk.status === 'approved' && S.db.pt_gdTest.fab.a7.date === '2026-12-16', JSON.stringify([r, b])); }
  { const S = await slow(gdPage), a = S.G.gdDateDecide('a6', true, ''); await tick();
    put(S.db, 'pt_gdTest/fab/a6/dateAsk/status', 'refused'); put(S.db, 'pt_gdTest/fab/a7/dateAsk/status', 'refused'); await S.G.again(); S.go(); const r = await a;
    ok('greige: a date somebody else decided during the wait is not decided again', /Already decided/.test(r) && !S.writes().length, r); }

  console.log('== a save that fails still says so ==');
  { const go = async on => { const S = await gdPage({ on, server: 'other', failWrite: true }); S.G.ctsDecide('e3', true, ''); await S.idle(); await tick(); return S; };
    const a = await go(false), b = await go(true); ok('greige: the same words with the check on and off, nothing left waiting', a.say() === b.say() && /Not saved: offline/.test(b.say()) && !b.G.now().queue, a.say() + ' / ' + b.say());
    const acc = async on => { const S = await accPage({ on, server: 'other', failWrite: true }); let m = ''; try { await newMove({})(S); } catch (e) { m = e.message; } return { m, next: await (async () => { try { return await newMove({})(S); } catch (e) { return e.message; } })() }; };
    const c = await acc(false), d = await acc(true); ok('accessories: the same, and the form can be tried again', same(c, d) && d.next === 'offline', JSON.stringify([c, d])); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
