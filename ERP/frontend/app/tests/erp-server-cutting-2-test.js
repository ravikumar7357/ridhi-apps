/* THE SERVER CHECK OF CUTTING (25 Dec): a NEW cutting entry (the form, and the Cutting Desk that saves through it), the Cutting Data list in
 * both looks, and "Cut, not yet issued". The edit and delete of an entry are in erp-server-floor-test.js. The real functions of the page are
 * cut out of their files and run on made-up SKUs and people, against the server's real code. What must hold:
 *   1. with the check off nothing is asked, and the page writes and draws what it always did
 *   2. with it on the page writes, says and draws exactly the same, whatever the server does; a save's question goes before its write
 *   3. the server, run for real, agrees with the page: "same" in the log; a figure that differs is named
 *   4. a second press while the server is waited for saves nothing twice, and the order's room is looked at again after the wait
 *   node tests/erp-server-cutting-2-test.js      (Node 22.6 or newer: it reads the server's .ts files) */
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
const HL = 'core/helpers.js', DB = 'core/database-read.js', LK = 'core/lookups.js', LA = 'core/look-alike-skus.js', ED = 'core/edit-dialog.js', FC = 'vendors/printing/fabric-catalogue.js', CD = 'flow/flow-cutting-desk.js';
const SERVER_CHECK = src('core/erp-server.js');
const BASICS = [line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), line(DB, 'const ptNum = '), line(DB, 'const ptCi = '), line(DB, 'const ptDate = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'), fn(DB, 'ptFill'), fn(DB, 'ptLoad'),
  cut('production/whatsapp.js', 'const ptIsoDate = ', 'function bdEdit('), line(LK, 'const obKeyOf ='), cut(LK, 'let CUT_IX', '/* MADE, per order and SKU'), cut(LK, 'let BASE_IX', '/** Rejected and scrapped at QC'), fn(LA, 'obCutQty')].join('\n');
const SAVE_CODE = [line(HL, 'const dDiff = '), line(HL, 'const PT_DATE_BACK_DAYS = '), line(HL, 'const dTodayIndia = '), line(HL, 'const ptDayWords = '), fn(HL, 'ptDateErr'), fn(HL, 'ptDateOrderErr'), fn(HL, 'ptNumErr'),
  fn('core/history.js', 'lineHoldOn'), src('core/line-hold.js'), line('masters/master-database-edit.js', 'const mdbNum = '),
  cut(LA, 'const obCutKept = ', '/** Article / subtype'), fn(LA, 'cutFabrics'), line(LA, 'const CUT_OTHER_CLOTH = '), line(LA, "let CUT_FROM = ''"), line(LA, 'const CUT_DRAFT_LIFE_MS'), line(LA, 'const CUT_DRAFTS'), fn(LA, 'cutEntryId'),
  fn(LA, 'cutWrite'), fn(LA, 'cutSaveHeld'), fn(LA, 'cutAddTry'), cut(LA, 'const cutWasteWhy = ', "$('cwSave').onclick"), handler(LA, 'cwSave'), fn(LA, 'cutFabFields'), fn(LA, 'ptStampDate'), line(LA, 'function cutFormMsg('),
  line(ED, 'const CUT_ASKING = '), line(ED, 'const CUT_WAIT = '), fn('orders/order-console-table.js', 'spCutReal'),
  line(CD, 'const CDK_FORM = '), fn(CD, 'cdkFabric'), fn(CD, 'cdkPerPiece'), fn(CD, 'cdkCutSave'), fn('orders/shp-board.js', 'shpbDrive'),
  ';this.T = { srvLog, CUT_ASKING, spCutReal, cdkCutSave, from: v => { CUT_FROM = v; } };'].join('\n');
const READ_CODE = [line('production/job-work.js', 'const whoShort = '), cut('production/job-work.js', 'const whoTouched =', 'function whoCell('), line('production/job-work.js', 'const whoList = '), cut(FC, 'const PC_PLAT', '/* ---------------- wiring'), src('vendors/printing/cutting-data-look.js'),
  ';this.T = { renderPcut, log: typeof srvLog === "function" ? srvLog : () => [] };'].join('\n');

/* ---- a made-up database, for the page and for the server ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const where = (node, by, eq) => Object.fromEntries(Object.entries(node || {}).filter(([, r]) => r && String(r[by]) === String(eq)));
const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'cutter@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

let SERVER = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href);
  return { DryRun: (await get('dry-run.ts')).DryRun, act: await get('actions/cutting.ts'), read: await get('reads/cutting-issue.ts') };
}
/** The action run for real on a copy of the made-up database, by the server's own trial code. Its clock is two minutes on: the server is asked a little later. */
async function trial(body, db) {
  const dry = new SERVER.DryRun(async work => { const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) return [{ v: copy(a[1] ? where(at(d, a[0]), a[1], JSON.parse(a[2])) : at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }); });
  const deps = { tx: dry.tx, now: () => NOW + 120000, perms: async () => ({ tabs: ['pcut'] }), skuOf: async (sql, sku) => skuRow(sku), cutGuard: async () => '', belowIssued: async () => '', qcDirect: async (sql, no) => no === 'ORD-EMB' };
  try { const answer = await SERVER.act.cutting(ME, body, deps); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/** What every page here has. o: { on, mode, server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | function } */
function common(o, S, real) {
  const nothing = () => {}, boxes = {}, store = {};
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false, dataset: {}, style: {}, options: [], insertAdjacentHTML: nothing, addEventListener: nothing, appendChild: nothing,
    classList: { toggle: nothing, add: nothing, remove: nothing, contains: () => false }, parentElement: { insertAdjacentHTML: nothing, classList: { contains: () => false } } });
  Object.assign(S, { boxes, box, store });
  return { console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, AbortController, clearTimeout, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),   // the time limits pass at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, window: { __TEST_ERP: o.on ? { mode: o.mode || 'test' } : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt',
    auth: { currentUser: { email: ME, getIdToken: async () => 'tok' } }, ME: { email: ME }, $: box, esc: String, document: { createElement: () => ({}) },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); S.events.push({ w: 'ask' }); S.sent.push({ url, body });
      let a;
      if (typeof o.server === 'function') a = await o.server(body);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other') a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }], total: 0, rows: [] };
      else a = await real(body);
      return { status: 200, json: async () => copy(a) };
    } };
}

/* ================= THE SAVE ================= */
/* a blank after the colour, as some master rows have: the page stores it as it is */
const MASTER = { m1: { sku: 'TESTSKU1', articleType: 'Quilt', subtype: 'AC', color: 'Red ', size: 'Queen', fabric: 'Voil 92' }, m2: { sku: 'TESTSKU2', articleType: 'Sheet', subtype: '', articleSubtype: 'Old field', color: 'Blue', size: 'Twin', fabric: 'Sheeting 82' } };
const skuRow = sku => Object.values(MASTER).find(m => m.sku === String(sku).trim().toUpperCase()) || null;
const world = () => ({ pt_cuttingData: { cut_1: { id: 'cut_1', sku: 'TESTSKU1', orderNo: 'ORD-1', pieces: 10, cutDate: '05/12/2026, 09:15' } }, pt_masterDB: MASTER,
  pt_masters: { fabricType: { f1: { code: 'S82', desc: 'Sheeting 82' }, f2: { code: 'V92', desc: 'Voil 92' }, f3: { desc: 'Old Cloth', active: false } } }, pt_ppc: { 'ORD-1__TESTSKU1': { fabric: { name: 'Plan Cloth 60' } } } });
const FORM = { cwSku: 'testsku1', cwOrd: 'ORD-1', cwPcs: '8', cwFabric: 'Voil 92', cwDate: '2026-12-21', cwUsed: '18.5', cwWaste: '1.25', cwWasteW: '12', cwRemarks: ' second lot ' };

/** o: also { hold: false (the switch lineHold off), failWrite } */
function savePage(o) {
  const db = world(), events = [], S = { db, events, sent: [] }, nothing = () => {};
  S.toasts = [];
  let ids = 0;   // every page gives out the same made-up ids in the same order
  const ctx = Object.assign(common(o, S, b => trial(b, db)), {
    Math: Object.assign(Object.create(Math), { random: () => (++ids * 0.123456789) % 1 }), PT: { cut: Object.values(copy(db.pt_cuttingData)), busy: {}, err: {}, at: {} }, PTG: { masters: copy(db.pt_masters), freeze: {} },
    prOn: () => false, obOrderedQty: () => 40, flowRejOf: () => ({ scrap: 0 }), cutSkuOf: skuRow, validateAgainstMasters: () => [], cutFabPlan: () => null, wpRefuse: t => t, ptConsPlan: () => ({ why: 'not known' }), flowPlanQcDirect: no => no === 'ORD-EMB',
    ptCanEdit: () => true, PT_NO_EDIT: 'no right', ordLines: () => [{ orderNo: 'ORD-1', sku: 'TESTSKU1', articleType: 'Quilt' }], dToday: () => '2026-12-22', SP_QUIET: true, renderOrd: nothing, PTD: null, toast: t => S.toasts.push(t),
    ensureCutForm: async () => {}, renderPcut: nothing, renderCutPick: nothing, renderCutForm: nothing, frmRemember: nothing, flowEmbedRefresh: nothing, flowEmbedRender: nothing,
    ptGet: async p => copy(at(db, p)), ptGetFresh: async p => copy(at(db, p)), ptGetFreshWhere: async (p, by, eq) => copy(where(at(db, p), by, eq)),
    ptPut: async (p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w: 'put', p, v: copy(v) }); put(db, p, v); },
    ptCas: async (p, expect, next) => { events.push({ w: 'hold', p }); put(db, p, next && Object.assign({}, next, { at: NOW })); return ''; },   // only the line hold uses it here
  });
  if (o.hold !== false) S.store.lineHold = '1';
  vm.createContext(ctx); vm.runInContext(SERVER_CHECK + '\n' + BASICS + '\n' + SAVE_CODE, ctx);
  return Object.assign(S, { ctx, T: ctx.T, log: () => ctx.T.srvLog(), puts: () => events.filter(e => e.w === 'put'), said: () => S.box('cwMsg').textContent });
}
const fill = (S, more) => Object.entries(Object.assign({}, FORM, more)).forEach(([id, v]) => { S.box(id).value = v; });
const press = more => async S => { fill(S, more); await S.box('cwSave').onclick(); };
const LINE = { r: { orderNo: 'ORD-1', sku: 'TESTSKU1' }, s: { plan: { fabric: { name: 'Plan Cloth 60' } } } };
const desk = S => S.T.cdkCutSave(LINE, { pcs: '6', used: '9', waste: '', wasteW: '', remarks: 'Printed fabric P1' });
const SAVES = [
  ['the form, with the cloth figures', {}, press()],
  ['no cloth figures and no remark', {}, press({ cwUsed: '', cwWaste: '', cwWasteW: '', cwRemarks: '' })],
  ['an item with no subtype in the master', {}, press({ cwSku: 'TESTSKU2', cwFabric: 'Sheeting 82' })],
  ['with the switch lineHold off', { hold: false }, press()],
  ['cut from wastage cloth', {}, S => { S.T.from('waste'); return press()(S); }],
  ['an embroidered line, straight to QC', {}, press({ cwOrd: 'ORD-EMB' })],
  ['the Cutting Desk, with the plan\'s own cloth that no master lists', {}, desk],
];
/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }

async function saves() {
  for (const [what, o, act] of SAVES) {
    console.log(`== a new entry: ${what} ==`);
    const run = async more => { const S = savePage(Object.assign({}, o, more)), ret = await act(S);
      S.end = { ret: ret === undefined ? null : ret, said: S.said(), off: S.box('cwSave').disabled, boxes: Object.keys(FORM).map(k => S.box(k).value), db: copy(S.db), list: copy(S.ctx.PT.cut), steps: S.events.filter(e => e.w !== 'ask') }; return S; };
    const off = await run({ server: 'other' });
    ok('off: one entry is written, nothing is asked or logged', off.puts().length === 1 && !off.sent.length && !off.log().length && !off.end.ret && /^Saved/.test(off.end.said), JSON.stringify([off.end.ret, off.end.said, off.puts()]));
    const on = await run({ on: true, server: 'real' }), l = on.log().slice(-1)[0] || {};
    ok('on: the same writes in the same order, the same words and list', same(on.end, off.end), JSON.stringify(on.end) + ' / ' + JSON.stringify(off.end));
    ok('asked once, at the trial address, before the write', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/dry/cutting') && on.events.findIndex(e => e.w === 'ask') < on.events.findIndex(e => e.w === 'put'), JSON.stringify(on.events.map(e => e.w)));
    ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), x = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`, same(S.end, off.end) && x.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.said, x]));
    }
  }

  console.log('== a new entry: a difference is found; what is not asked ==');
  { const db = world(), S = savePage({ on: true, server: async b => { const a = await trial(b, db); a.changes[0].v.pieces++; return a; } }); await press()(S);
    const l = S.log().slice(-1)[0] || {}; ok('one piece more on the server is named', l.kind === 'differs' && l.n === 1 && /pieces: page 8 \/ server 9/.test(l.first[0]), JSON.stringify(l)); }
  { const S = savePage({ on: true, mode: 'live', server: 'other' }); await press()(S); ok('live: saved, no question', S.puts().length === 1 && !S.sent.length); }
  { const S = savePage({ on: true, server: 'other' }), r = await S.T.spCutReal('ORD-1', 'TESTSKU1', '3', '2026-12-21', 'Voil 92', '', '');
    ok('an entry from the order screens is saved and not asked', r === '' && S.puts().length === 1 && !S.sent.length, JSON.stringify([r, S.sent])); }
  for (const [what, more] of [['more than the order has room for', { cwPcs: '31' }], ['a cloth no master lists', { cwFabric: 'Made-up Cloth' }], ['a date ahead', { cwDate: '2026-12-23' }]]) {
    const S = savePage({ on: true, server: 'other' }); await press(more)(S); ok(`the page says no (${what}): nothing is asked, nothing is written`, !S.sent.length && !S.puts().length && S.box('cwMsg').className === 'err', S.said()); }

  console.log('== a new entry: pressed again, or the room taken, while the server is waited for ==');
  const slow = o => { const g = gate(), S = savePage(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.open = g.open; return S; };
  for (const hold of [true, false]) {
    const S = slow({ hold }), a = press()(S); await tick(); await S.box('cwSave').onclick(); const b = S.said(); await press({ cwPcs: '9' })(S); const c = S.said(); S.open(); await a;
    ok(`lineHold ${hold ? 'on' : 'off'}: the same entry and another one of the line are told to wait, one is written`, /still being saved/.test(b) && /still being saved/.test(c) && S.puts().length === 1 && S.puts()[0].v.pieces === 8 && !S.T.CUT_ASKING.size, JSON.stringify([b, c, S.puts()]));
    await press({ cwPcs: '9' })(S); ok('…and afterwards the other one can be saved', S.puts().length === 2 && /^Saved/.test(S.said()), S.said());
    const R = slow({ hold }), r = press()(R); await tick(); R.ctx.PT.cut = R.ctx.PT.cut.concat({ id: 'cut_x', sku: 'TESTSKU1', orderNo: 'ORD-1', pieces: 25 }); R.open(); await r;
    ok('…the order\'s room went meanwhile: nothing is saved, it says why, and nothing is held', /^Not saved — .*already cut 35/.test(R.said()) && !R.puts().length && !R.T.CUT_ASKING.size && !R.box('cwSave').disabled && same(at(R.db, 'pt_lineHold/cutting') || {}, {}), R.said());
  }
  { const S = slow(), a = desk(S); await tick(); const b = await desk(S); S.open(); const r = await a;
    ok('the desk pressed twice: one entry', r === '' && /still being saved/.test(b) && S.puts().length === 1, JSON.stringify([r, b])); }

  console.log('== a pop-up closed, or another one opened, while the server is waited for ==');
  const LINE2 = { r: { orderNo: 'ORD-2', sku: 'TESTSKU2' }, s: { plan: null } }, desk2 = S => S.T.cdkCutSave(LINE2, { pcs: '4', used: '', waste: '', wasteW: '', remarks: '' });
  for (const hold of [true, false]) for (const [what, next] of [['closed', null], ['closed and another line opened', { title: 'B' }]]) {
    const S = slow({ hold }); S.ctx.PTD = { title: 'A' }; const a = desk(S); await tick(); S.ctx.PTD = next; S.open(); const r = await a;
    ok(`lineHold ${hold ? 'on' : 'off'}, ${what}: nothing is saved, it says which line and why, nothing is held`, /^Not saved — the window of ORD-1 · TESTSKU1 was closed/.test(r) && !S.puts().length && S.toasts.length === 1 && S.toasts[0] === r && !S.T.CUT_ASKING.size && same(at(S.db, 'pt_lineHold/cutting') || {}, {}), JSON.stringify([r, S.puts()])); }
  { const S = slow(); S.ctx.PTD = { title: 'A' }; const a = desk(S); await tick(); S.open(); const r = await a; ok('the same pop-up still open: saved', r === '' && S.puts().length === 1 && !S.toasts.length, r); }
  { const S = slow(), a = press()(S); await tick(); S.ctx.PTD = { title: 'B' }; S.open(); await a; ok('the form itself has no pop-up: one opened meanwhile does not stop it', /^Saved/.test(S.said()) && S.puts().length === 1, S.said()); }
  { const S = savePage({ server: 'other' }), put0 = S.ctx.ptPut; S.ctx.PTD = { title: 'A' }; S.ctx.ptPut = async (...x) => { S.ctx.PTD = null; return put0(...x); };
    ok('off: a pop-up closed during the save changes nothing, it is saved as always', (await desk(S)) === '' && S.puts().length === 1 && !S.toasts.length); }
  { const S = slow(), mine = { cwSku: 'MINE', cwOrd: 'ORD-9', cwPcs: '3', cwRemarks: 'half typed' }; Object.entries(mine).forEach(([id, v]) => { S.box(id).value = v; });
    const a = desk(S); await tick(); const b = desk2(S); await tick(); S.open(); const r = [await a, await b];
    ok('another line from the desk waits for the first; the form is left as it was, not filled with the entry just saved', r[0] === '' && /still being saved/.test(r[1]) && S.puts().length === 1 && Object.keys(mine).every(id => S.box(id).value === mine[id]), JSON.stringify([r, S.box('cwSku').value, S.puts().length]));
    const c = await desk2(S); ok('…and it can be saved afterwards', c === '' && S.puts().length === 2 && S.puts()[1].v.sku === 'TESTSKU2' && S.box('cwSku').value === 'MINE', c); }
  { const S = slow(), a = press()(S); await tick(); const b = desk2(S); await tick(); S.open(); await a; const r = await b;
    ok('the form\'s own entry being saved: the desk waits too, and does not put that entry back into the form', /still being saved/.test(r) && S.puts().length === 1 && S.box('cwSku').value === '', JSON.stringify([r, S.box('cwSku').value])); }
  { const go = async on => { const S = savePage({ on, server: 'other', failWrite: true }); await press()(S); return [S.said(), S.box('cwSave').disabled, S.T.CUT_ASKING.size]; }, a = await go(false), b = await go(true);
    ok('a write that fails: the same words with the check on and off, nothing left held', same(a, b) && /offline/.test(a[0]) && !b[1] && !b[2], JSON.stringify([a, b])); }
}

/* ================= THE TWO LISTS ================= */
/* AMZ-1 / S1: 10 + 8 + 20 (5 rejected) cut, 15 issued (3 of them on a completed entry). SHP-2 / S2: 6 cut, 9 issued. ONL-3 / S3: 4 cut. */
const regs = () => ({
  pt_cuttingData: { c1: { id: 'c1', orderNo: 'AMZ-1', sku: 's1', pieces: 10, cutDate: '01/12/2026, 02:00', articleType: 'Quilt', articleSubtype: 'AC', color: 'Red', size: '60x90', fabricWidth: 'Voil 92', fabricUsed: 20, fabricWaste: 3, addedBy: 'cutter@example.test' },
    c2: { id: 'c2', orderNo: 'AMZ-1', sku: 'S1', pieces: '20', cutDate: '05/12/2026, 02:00', rejected: true, rejPieces: 5, articleType: 'Quilt', color: 'Red', size: '60x90', fabricWidth: 'Voil 92', remarks: 'look' },
    c3: { id: 'c3', orderNo: 'AMZ-1', sku: 'S1', pieces: 8, cutDate: '03/12/2026', articleType: 'Quilt', color: 'Red', size: '60x90', fabricWidth: 'Voil 92', fabricUsed: 10, fabricWaste: 2, fabricWasteWidth: 12 },
    c4: { id: 'c4', orderNo: 'SHP-2', sku: 'S2', pieces: 6, cutDate: '02/12/2026', articleType: 'Pillow', color: 'Blue', size: '16x16' },
    c5: { orderNo: 'ONL-3', sku: 'S3', pieces: 4, cutDate: '08/12/2026', articleType: 'Pillow', color: 'Blue', size: '16x16', lastEditedBy: 'lead@example.test' } },
  pt_baseData: { b1: { id: 'b1', orderNo: 'AMZ-1', sku: 'S1', issuePieces: 12 }, b3: { id: 'b3', orderNo: 'SHP-2', sku: 'S2', issuePieces: '9' } },
  pt_baseDone: { '2026-12-06': { b2: { id: 'b2', orderNo: 'AMZ-1', sku: 'S1', issuePieces: 3 } } },
});
/** o: also { look: the new look is on, bare: core/erp-server.js is not on the page, boxes, late: the registers are read by the page itself } */
function listPage(o) {
  const S = { db: o.db || regs(), events: [], sent: [], spoil: null };
  const answer = body => { const q = SERVER.read.checkCuttingIssueQuery(body); if (q.error) return { ok: false, error: q.error };
    const a = copy(Object.assign({ ok: true }, SERVER.read.buildCuttingIssue(SERVER.read.cuttingRegisters(S.db), q.q, NOW))); if (S.spoil) S.spoil(a); return a; };
  const nothing = () => {}, base = () => Object.entries(S.db.pt_baseData).concat(...Object.values(S.db.pt_baseDone || {}).map(d => Object.entries(d))).map(([k, v]) => Object.assign({ _key: k }, copy(v)));
  const cutRows = () => Object.entries(S.db.pt_cuttingData).map(([k, v]) => Object.assign({ _key: k }, copy(v)));
  const ctx = Object.assign(common(o, S, answer), { PT: { cut: cutRows(), base: base(), busy: {}, err: {}, at: {} }, PC_CAP: 300, cdkSwitchOn: () => !!o.look, VO: { rows: [] }, ordVendorOf: () => ({ given: 5, back: 0 }),
    ptCanEdit: () => true, ptEmpty: (id, m) => { S.box(id).innerHTML = m; }, ptStamp: () => '22 Dec, 11:00', ptMoreBtn: () => '', ptImgFill: nothing, ptImgPatch: nothing, ptIfTab: () => nothing, ptImgCell: () => '<td></td>', ptImgSpan: () => '', whoCell: r => `<td>${r.addedBy || ''}</td>`,
    ptGet: async p => (p === 'pt_baseData' ? Object.fromEntries(base().map(r => [r._key, r])) : copy(at(S.db, p))) });
  Object.entries(o.boxes || {}).forEach(([id, v]) => { S.box(id).value = v; });
  vm.createContext(ctx); vm.runInContext((o.bare ? '' : SERVER_CHECK) + '\n' + BASICS + '\n' + READ_CODE, ctx);
  return Object.assign(S, { ctx, draw: () => ctx.T.renderPcut(), log: () => ctx.T.log(), last: () => ctx.T.log().slice(-1)[0] || {}, reread: () => { ctx.PT.cut = cutRows(); ctx.PT.base = base(); },
    look: () => JSON.stringify(['pcKpis', 'pcTable', 'pcMsg', 'pcMore', 'pcdPager'].map(id => [S.box(id).innerHTML, S.box(id).textContent, S.box(id).className])) });
}

async function lists() {
  const VIEWS = [['the list, old look', {}, /c1|S1/], ['the list, new look', { look: true }, /Pieces cut/], ['the list, part used only', { look: true, boxes: { pcUse: 'part' } }, /c3/], ['the list, filtered', { boxes: { pcQ: ' VOIL ', pcD1: '2026-12-02', pcD2: '2026-12-05', pcPlat: 'Amazon' } }, /c2/],
    ['cut, not yet issued', { boxes: { pcView: 'wait' } }, /Pieces waiting to issue/], ['cut, not yet issued, one article', { look: true, boxes: { pcView: 'wait', pcArt: 'Pillow', pcUse: 'part' } }, /ONL-3/]];
  for (const [what, o, drawn] of VIEWS) {
    console.log(`== ${what} ==`);
    const make = async more => { const S = listPage(Object.assign({}, o, more)); S.draw(); S.first = S.look(); await tick(120); return S; };
    const bare = await make({ bare: true }), live = await make({ on: true, mode: 'live' });
    ok('it draws, and the live ERP asks nothing', drawn.test(bare.first) && live.first === bare.first && !live.sent.length && !live.log().length, bare.first.slice(0, 300));
    const S = await make({ on: true });
    ok('on: the same screen, before and after the answer', S.first === bare.first && S.look() === bare.first);
    ok('one question, and the server agrees', S.sent.length === 1 && S.sent[0].url.endsWith('/erp/read/cutting-issue') && S.last().kind === 'same' && !/ 0 row/.test(S.last().text), JSON.stringify([S.sent.length, S.last()]));
    S.draw(); await tick(60); ok('drawn again with nothing new: not asked again', S.sent.length === 1);
    S.db.pt_cuttingData.c5.pieces = 7; S.db.pt_baseData.b1.issuePieces = 11; S.reread(); S.draw(); await tick(120);
    ok('after a save: asked again, still the same', S.sent.length === 2 && S.last().kind === 'same', JSON.stringify([S.sent.length, S.last()]));
    const wait = /not yet/.test(what), X = listPage(Object.assign({}, o, { on: true }));
    X.spoil = a => { if (wait) { a.rows[0].cut++; a.totals.waitingPieces++; } else { a.rows[0].use.used++; a.totals.pieces++; } }; X.draw(); await tick(200);
    ok('another figure on the server is found, in the row and in the tile', X.last().kind === 'differs' && X.last().n === 2 && (wait ? /· cut: page/ : /· use used: page/).test(X.last().first[0]) && /^tile /.test(X.last().first[1]) && X.look() === bare.first, JSON.stringify(X.last()));
    for (const server of ['down', 'silent', 'refuses', 'other']) { const D = await make({ on: true, server }); ok(`the server ${server}: the same screen`, D.look() === bare.first && D.log().length === 1 && D.last().kind === (server === 'other' ? 'differs' : 'none'), JSON.stringify(D.log())); }
    for (const [why, set] of [['Job Work could not be read', P => { P.PT.base = []; P.PT.err.base = 'no'; }], ['the cutting is still read', P => { P.PT.busy.cut = true; }], ['the cutting could not be read', P => { P.PT.err.cut = 'no'; }]]) {
      const D = listPage(Object.assign({}, o, { on: true })); set(D.ctx); D.draw(); await tick(60); ok('not asked: ' + why, !D.sent.length); }
  }

  console.log('== the Job Work Register read by the screen itself, and a long list ==');
  for (const boxes of [{}, { pcView: 'wait' }]) { const S = listPage({ on: true, boxes }); S.ctx.PT.base = null; S.draw(); const early = S.sent.length; await tick(120);
    ok('asked once it is in, not before', early === 0 && S.sent.length === 1 && S.last().kind === 'same', JSON.stringify([early, S.sent.length, S.last()])); }
  for (const boxes of [{}, { pcView: 'wait' }]) {
    const db = regs(); for (let i = 0; i < 700; i++) db.pt_cuttingData['x' + i] = { id: 'x' + i, orderNo: 'B2B-' + i, sku: 'S9', pieces: 1 + (i % 7), cutDate: `${10 + (i % 9)}/12/2026, 10:00` };
    const S = listPage({ on: true, db, look: true, boxes }); S.draw(); await tick(200);
    ok('700 more entries: two pages are fetched and all of them agree', S.sent.length === 2 && S.last().kind === 'same', JSON.stringify([S.sent.length, S.last()])); }
}

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {   // Node 22.6 to 22.17 reads .ts only when asked to
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    console.log('  FAIL the server\'s files could not be read (Node 22.6 or newer is needed): ' + e.message); process.exit(1);
  }
  await saves(); await lists();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
