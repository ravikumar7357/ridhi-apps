/* THE SERVER CHECK OF THE GREIGE DESK, PART 2 (25 Dec): the cloth of a cutting list (greige-cut-pieces: taken off the shelf, put back, and cut-to-size
 * pieces gone to a printer) and the opening cut stock (greige-opening). The real greige-desk.js, flow-cutpiece.js and the loader's own save run here on
 * made-up lots, orders and people. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same and says the same, whatever the server does; the question goes before the desk's write
 *   3. what is sent passes the server's own check, and the server's own code (run for real on a made-up database by its trial code) agrees: "same"
 *   4. a second press while the server is waited for never saves twice, and another save never counts the same lots
 * The two names are switched on here by the test itself until they are on the list in core/erp-server.js.
 *   node tests/erp-server-cloth-2-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), child = require('child_process');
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
const PIECES = 'greige-cut-pieces', OPENING = 'greige-opening', GDF = 'flow/greige-desk.js', DEM = 'flow/flow-demand.js', OCSF = 'inventory/opening-cut-stock.js';
const CHECK = (() => {
  let t = src('core/erp-server.js'); const at = "'greige-ledger': 'Greige ledger',";
  if (t.split(at).length !== 2) throw new Error('erp-server.js: the list of saves moved; update the test');
  for (const n of [PIECES, OPENING]) if (!t.includes(`'${n}':`)) t = t.replace(at, `${at} '${n}': '${n}',`);
  return t + '\n';
})();
const CODE = (() => {
  const code = src(GDF), root = '  var GD_ROOT = null;', anchor = '  return { open: open,';
  if (code.split(root).length !== 2 || code.split(anchor).length !== 2) throw new Error('greige-desk.js: an anchor this test needs moved; update the test');
  const names = ['gdLoad', 'ctsOf', 'ctsSendWrite', 'ctsMetres', 'gdCutCheck', 'lmSaveDb', 'ctsDecide', 'fabEntryCheck'];
  return [CHECK, line('core/gates.js', 'const obUC = '), line('core/setup.js', 'const nf = '), cut('core/history.js', 'function ptSame(', '/** SAVE A WHOLE RECORD'), fn('core/database-read.js', 'ptDtMs'),
    cut('production/whatsapp.js', 'const ptIsoDate = ', 'function bdEdit('), line('flow/flow-ppc.js', 'const flowR2 = '), line(DEM, 'const flowFabKey = '), fn(DEM, 'flowRfdChallanOut'), fn(DEM, 'flowRfdChallanMoves'), line('flow/flow-challan.js', 'const flowChFromShelf = '),
    code.replace(root, '  var GD_ROOT = globalThis.__ROOT;').replace(anchor, () => '  globalThis.__GDT = { ' + names.join(', ') + ', now: function () { return { DB: DB, queue: GD_QUEUE }; } };\n' + anchor),
    src('flow/flow-cutpiece.js'), line(OCSF, 'const OCS = '), line(OCSF, 'const ocsAdminOnly = '), fn(OCSF, 'ocsSave'),
    ';this.T = { srvLog, GD, flowCpAllot, flowCpTakeBack, ocsSave };'].join('\n');
})();

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const NOW = Date.UTC(2026, 11, 24, 19, 30), ME = 'lead@example.test';     // 25 Dec 2026, 01:00 in India: the world date is still the 24th
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

const F = 'Canvas 58', G58 = 'Greige Canvas 63', OPEN = 'OPENING-2026-12-03', PRN = 'Test Printer';
const fb = (id, lot, txnType, qty, date, more) => Object.assign({ id, lot, fabricType: F, txnType, qty, date, party: '', bill: '', orderNo: '', done: false }, more);
const size = (pcs, more) => Object.assign({ cutToSize: true, size: { w: 58, l: 90 }, pcs, approval: { status: 'approved', by: 'Neha', at: 'x' } }, more);
/* Canvas 58, counted 1 Dec. LOT-002: 100 (1 Dec), less a cut of 22.86. LOT-001: 40 back from the processor on 5 Dec. 32.5 m went on challans since, 2.5 came back. */
const FAB = [fb('o1', 'LOT-002', 'OPENING_RFD', 100, '2026-12-01'), fb('g1', 'LOT-001', 'RECEIVE_GREIGE', 50, '2026-11-20', { fabricType: G58 }), fb('g2', 'LOT-001', 'ISSUE_TO_RFD', 42, '2026-11-21', { fabricType: G58 }),
  fb('g3', 'LOT-001', 'RECEIVE_RFD', 40, '2026-12-05', { final: true }), fb('v1', 'LOT-009', 'OPENING_RFD', 500, '2026-12-01', { fabricType: 'Voil 92' }),
  fb('s1', OPEN, 'OPENING_CUT', 45.72, '2026-12-03', size(20)), fb('s2', 'LOT-002', 'ISSUE_TO_CUTTING', 22.86, '2026-12-04', size(10)), fb('s3', 'LOT-001', 'ISSUE_TO_CUTTING', 4.57, '2026-12-06', size(2, { approval: { status: 'pending' } })),
  fb('s4', OPEN, 'CUT_TO_PRINTER', 11.43, '2026-12-07', { size: { w: 58, l: 90 }, pcs: 5, bill: 'RFD-1' }),
  fb('c1', 'LOT-002', 'ISSUE_TO_CUTTING', 3, '2026-12-20', { party: 'Cutting', cutNo: 'cut-old', lineKey: 'B1', remark: 'x' }), fb('c2', 'LOT-001', 'ISSUE_TO_CUTTING', 1.5, '2026-12-20', { party: 'Cutting', cutNo: 'cut-old', lineKey: 'B1', remark: 'x' }),
  fb('c3', 'LOT-001', 'ISSUE_TO_CUTTING', 2, '2026-12-20', { party: 'Cutting', cutNo: 'cut-old', lineKey: 'B2', remark: 'x' })];
const cp = (more) => Object.assign({ no: 'cut-old', status: 'wait', orderNo: 'ORD-B', sku: 'MATB', fabric: F, pcs: 4, metres: 2 }, more);
const mark = (more) => Object.assign({ at: 'x', by: 'y', what: F, metres: 2, note: 'Sent to cutting · LOT-001', lot: 'LOT-001', cutEntry: 'c3' }, more);
const DB0 = { pt_gdTest: { co: { name: 'RIDHI' }, mst: [{ rfd: F, greige: G58, active: true, rfdWidth: '58' }], ven: [], gpo: {}, fab: Object.fromEntries(FAB.map(r => [r.id, r])) },
  pt_flowDemand: { A2: { fabricReady: { at: 'x', by: 'y', what: F, metres: 7.25 } }, B1: { cutPc: cp({ metres: 4.5 }) }, B2: { cutPc: cp({ noPrint: true, was: { what: F, metres: 1.75 } }), fabricReady: mark() }, B3: { cutPc: cp({ noPrint: true }), fabricReady: mark({ cutEntry: 'gone' }) } },
  pt_flowChallans: { 'RFD-1': { no: 'RFD-1', date: '2026-12-02', lines: [{ fabric: 'CANVAS 58', metres: 30 }, { fabric: 'Voil 92', metres: 7 }] }, 'RFD-0': { no: 'RFD-0', date: '2026-11-30', lines: [{ fabric: F, metres: 999 }] },
    'RFD-2': { no: 'RFD-2', date: '2026-12-03', fromCut: 'cut-0', lines: [{ fabric: F, metres: 20 }] }, 'RFD-3': { no: 'RFD-3', date: '2026-12-03', cancelled: { at: 'x' }, lines: [{ fabric: F, metres: 20 }] },
    'RFD-4': { no: 'RFD-4', at: '2026-11-30T19:00:00.000Z', lines: [{ fabric: F, metres: 2.5 }] },                      // no date of its own: 1 Dec in India, the counted day
    'RFD-5': { no: 'RFD-5', date: '2026-12-03', standing: true, lines: [{ fabric: F, metres: 9 }], moved: { m: { fabric: F, settles: { q: { how: 'store', as: 'rfd', metres: 2.5 } } } } },
    'RFD-6': { no: 'RFD-6', date: '2026-12-03', fromPrinterStock: true, lines: [{ fabric: F, metres: 9 }] } } };

const ACTIONS = { [PIECES]: ['greige-cut-pieces', 'greigeCutPieces', 'checkCutPiecesInput'], [OPENING]: ['greige-opening', 'greigeOpening', 'checkOpeningInput'] };
let SERVER = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), out = { DryRun: (await get('dry-run.ts')).DryRun };
  for (const [name, [file, run, check]] of Object.entries(ACTIONS)) {
    const m = await get('actions/' + file + '.ts');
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
      if (/core\.rt_get/.test(text)) return [{ v: copy(at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new SERVER.DryRun(tx);
  try { const answer = await SERVER[name].run(ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- the page: the desk read from the made-up database, the flow's lists beside it ---- */
const stub = () => { const cls = new Set(); return { value: '', textContent: '', innerHTML: '', className: '', hidden: false, style: {}, classList: { add: c => cls.add(c), remove: c => cls.delete(c), toggle: () => {}, contains: c => cls.has(c) }, getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelectorAll: () => [] }; };
/** o: { on (the check), server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, failPatch, wait, mode, off: [names] } */
async function page(o) {
  const db = copy(DB0), events = [], store = {}, els = {}, S = { db, events, sent: [] }, nothing = () => {};
  (o.off || []).forEach(n => { store['srv:' + n] = 'off'; });
  const write = (w, p, v) => events.push({ w, p, v: copy(v) });
  let seed = 0.123456789;                      // the same numbers in the same order on every run, never the same one twice
  const maths = Object.assign(Object.create(Math), { random: () => { seed = (seed * 9301 + 0.49297) % 1; return seed; } });
  const box = id => els[id] || (els[id] = stub());
  const ctx = vm.createContext({
    console: { warn: nothing, info: nothing, log: nothing, error: nothing }, Date: Clock, Math: maths, AbortController, clearTimeout, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { document: {}, addEventListener: (t, f) => { (S.win = S.win || {})[t] = f; }, __TEST_ERP: o.mode ? { mode: o.mode } : o.on ? {} : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, ME: { email: ME, name: 'Lead', admin: o.admin !== false, tabs: ['gdesk'] },
    __ROOT: { getElementById: box, querySelector: () => null, querySelectorAll: () => [], addEventListener: nothing }, pslSlot: () => '', pslFill: nothing,
    FLOW: { ch: copy(db.pt_flowChallans), dem: copy(db.pt_flowDemand) }, flowRows: () => Object.keys(ctx.FLOW.dem).map(key => ({ s: { key }, r: {} })), cutSkuOf: () => ({ size: '58x90', articleType: 'Placemat' }), flowChItem: r => r.item || '', flowShVname: c => 'Printer ' + c, dToday: () => '2026-12-25',
    flowChallanWrite: async ch => { ch.no = 'RFD-9'; await ctx.ptPatch({ 'pt_flowChallans/RFD-9': ch }); return ''; },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); let a;
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      if (typeof o.server === 'function') a = await o.server(name, body, db);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server === 'other' || !SERVER) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = await trial(name, body, db);
      return { status: 200, json: async () => copy(a) };
    },
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); }, ptGetFresh: async p => copy(at(db, p)),
    ptPatch: async m => { if (o.failPatch) throw new Error('offline'); write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
  });
  vm.runInContext(CODE, ctx);
  Object.assign(S, { T: ctx.T, G: ctx.__GDT, ctx, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'get'].includes(e.w)), held: () => ({ fab: S.G.now().DB.fab, dem: ctx.FLOW.dem }) });
  await S.G.gdLoad();
  if (!S.G.now().DB) throw new Error('the desk did not load');
  events.length = 0;
  S.idle = async () => { for (let i = 0; i < 400 && S.G.now().queue; i++) await tick(5); };
  return S;
}
const cpLine = (key, sku, pcs, metres, more) => Object.assign({ key, pcs, perPc: 0.25, metres, to: 'P1', x: { r: { orderNo: 'ORD-' + key, orderDate: '2026-12-10', sku, item: 'Mat' }, s: { key, plan: { fabric: { name: F } } } } }, more);
const plain = (key, metres, was) => cpLine(key, 'mat2', 7, metres, { to: '', noPrint: true, was });
const allot = lines => S => S.T.flowCpAllot(F, copy(lines), 'by hand');
const send = pcs => S => { const z = S.G.ctsOf(F).sizes[0], l = { key: 'P1L', printer: 'P1', print: null, x: { r: { orderNo: 'ORD-P', sku: 'matp', item: 'Mat' }, s: { plan: { fabric: { name: F } } } } };
  return S.G.ctsSendWrite({ code: 'P1', desc: PRN }, F, { picks: [{ line: l, pcs, metres: S.G.ctsMetres(pcs, z.l) }], size: copy(z), pcs, metres: S.G.ctsMetres(pcs, z.l) }, 'tempo'); };
const OL = [{ id: 'OPEN-CUT-SHEETING-62-60X90', rowNo: 3, fabric: 'Sheeting 62"', w: 60, l: 90, pcs: 40 }, { id: 'OPEN-CUT-SHEETING-72-70P5X90', rowNo: 4, fabric: 'Sheeting 72"', w: 70.5, l: 90, pcs: 1200 }];
const opening = lines => S => S.T.ocsSave({ problems: [], fresh: copy(lines) });
/* [what, the server's name, what is pressed, the page's writes, which of them is the first one the question must come before] */
const SAVES = [
  ['a cutting list for two printed products, the first over two lots', PIECES, allot([cpLine('A1', 'mat1', 100, 50.13), cpLine('A3', 'mat3', 8, 2)]), 3, 'patch'],
  ['a line with no printing: marked fabric ready in the same write', PIECES, allot([plain('A2', 7.25, DB0.pt_flowDemand.A2.fabricReady)]), 2, 'patch'],
  ['printed and not printed together, to the last metre on the shelf', PIECES, allot([cpLine('A1', 'mat1', 100, 60.14), plain('A4', 17.5, null)]), 3, 'patch'],
  ['a line taken back: its two rows go', PIECES, S => S.T.flowCpTakeBack('B1'), 2, 'patch'],
  ['a line with no printing taken back: its earlier mark returns', PIECES, S => S.T.flowCpTakeBack('B2'), 2, 'patch'],
  ['…one that had no mark, and no rows left', PIECES, S => S.T.flowCpTakeBack('B3'), 2, 'patch'],
  ['the cloth of a deleted test order\'s line', PIECES, S => { put(S.db, 'pt_flowDemand/B1', null); return S.T.GD.cutReturn('', 'B1'); }, 1, 'patch'],   // flowTestDelete removes the line's record first
  ['cut pieces to a printer, from two lots', PIECES, send(22), 2, 'desk'],
  ['cut pieces to a printer, one lot is enough', PIECES, send(3), 2, 'desk'],
  ['opening cut stock, two lines', OPENING, opening(OL), 2, 'cas'],
];
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }
const slow = async o => { const g = gate(), S = await page(Object.assign({}, o, { on: true, server: g.server, wait: 5000 })); S.go = g.open; return S; };

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    /* Node 22.6 to 22.17 reads .ts only when asked to: once more, asked */
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {
      const r = child.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) }); process.exit(r.status === null ? 1 : r.status);
    }
    if (major > 22 || (major === 22 && minor >= 6)) ok('the server\'s files can be loaded', false, e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only the page's side is checked.`);
  }

  for (const [what, name, act, writes, before] of SAVES) {
    console.log(`== ${name}: ${what} ==`);
    const run = async o => {
      const S = await page(o); let ret;
      try { ret = await act(S); } catch (e) { ret = 'threw: ' + e.message; }
      await S.idle(); S.end = { ret: ret === undefined ? null : ret, writes: S.writes(), db: S.db, held: copy(S.held()) }; return S;
    };
    const off = await run({ server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === writes && !off.sent.length && !off.log().length && !/threw|"err":|could not/.test(JSON.stringify(off.end.ret)), JSON.stringify([off.end.ret, off.writes()]));
    const on = await run({ on: true, server: 'real' });
    ok('on: the same writes, answer and screen', same(on.end, off.end), JSON.stringify(on.end.writes) + ' / ' + JSON.stringify(off.end.writes) + ' / ' + JSON.stringify(on.end.ret));
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), body = (on.sent[0] || {}).body || {};
    const first = on.events.findIndex(e => (before === 'cas' ? e.w === 'cas' : e.w === 'patch' && (before !== 'desk' || Object.keys(e.v).every(p => p.startsWith('pt_gdTest/')))));
    ok('asked once, by its own name, at the trial address, before the desk\'s write', asks.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && first > 0 && asks[0] < first, JSON.stringify(on.events.map(e => e.w)));
    if (SERVER) {
      ok('it passes the action\'s own check', SERVER[name].check(body) === '', SERVER[name].check(body) + JSON.stringify(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
      let moved = '';                                  // one figure of the real answer moved by one (a removal writes none)
      const bump = (v, p) => { for (const k of Object.keys(v || {})) { if (moved) return; if (typeof v[k] === 'number') { v[k] += 1; moved = p + '/' + k; } else if (v[k] && typeof v[k] === 'object') bump(v[k], p + '/' + k); } };
      const M = await run({ on: true, server: async (n, b, db) => { const a = copy(await trial(n, b, db)); a.changes.forEach(c => { if (c.v && typeof c.v === 'object') bump(c.v, c.p); }); return a; } }), m = M.log().slice(-1)[0] || {};
      ok(moved ? 'one figure of it moved by one is found' : '(no figure in this save to move)', m.kind === (moved ? 'differs' : 'same') && same(M.end, off.end), moved + JSON.stringify(m));
      const L = await run({ on: true, server: async (n, b, db) => { const a = copy(await trial(n, b, db)); a.changes.pop(); return a; } }), lm = L.log().slice(-1)[0] || {};
      ok('one write of it left out is found', lm.kind === 'differs' && same(L.end, off.end), JSON.stringify(lm));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, server }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && l.kind === (server === 'down' || server === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, S.end.writes, l]));
    }
  }

  console.log('== nothing is asked ==');
  for (const [what, o] of [['on the live site', { mode: 'live' }], ['with the two connections switched off', { on: true, off: [PIECES, OPENING] }]]) {
    const S = await page(Object.assign({ server: 'other' }, o)); await SAVES[0][2](S); await S.T.flowCpTakeBack('B1'); await send(3)(S); await S.idle(); await opening(OL)(S);
    ok(what, !S.sent.length && !S.log().length && S.writes().length === 9, JSON.stringify(S.writes().map(w => w.w))); }
  { const S = await page({ on: true, server: 'other' });
    const short = await allot([cpLine('A1', 'mat1', 100, 500)])(S); ok('more cloth than the shelf holds: refused by the page', /hold .* m of RFD, less than/.test(short.err) && !S.sent.length && !S.writes().length, JSON.stringify(short));
    ok('a line with no rows to give back', (await S.T.GD.cutReturn('', 'nobody')) === '' && !S.sent.length && !S.writes().length);
    await opening(OL)(S); const n = S.sent.length; const again = await opening(OL)(S); ok('opening stock that is all there already', S.sent.length === n && again.added === 0); }
  { const S = await page({ on: true, server: 'other', admin: false }); let m = ''; try { await S.T.GD.openingCutSave(OL); } catch (e) { m = e.message; } ok('opening stock by somebody who is not an admin', /Only an admin/.test(m) && !S.sent.length && !S.writes().length); }

  console.log('== pressed again while the server is waited for ==');
  { const S = await slow(), one = [cpLine('A1', 'mat1', 100, 30)], a = allot(one)(S); await tick(20);   // enough is left for a second 30 m: only the claim can stop it
    ok('the cloth is not taken yet, and closing the tab asks first', S.sent.length === 1 && S.writes().length === 1 && (() => { let n = 0; S.win.beforeunload({ preventDefault: () => { n++; } }); return n === 1; })(), JSON.stringify(S.writes()));
    const b = allot(one)(S), c = allot([cpLine('A3', 'mat3', 8, 25)])(S);
    S.G.now().DB.fab.find(r => r.id === 'v1').remark = 'typed meanwhile'; S.G.lmSaveDb(); await tick(20);
    ok('a second press, another list and another save of the desk all wait', S.writes().length === 1 && S.sent.length === 1);
    S.go(); const [ra, rb, rc] = await Promise.all([a, b, c]); await S.idle();
    const mine = Object.values(S.db.pt_gdTest.fab).filter(r => r.cutNo && r.cutNo !== 'cut-old');
    ok('the first is saved once, the second press is refused', !ra.err && /already in Cut to size/.test(rb.err) && mine.filter(r => r.lineKey === 'A1').length === mine.filter(r => r.lineKey === 'A1' && r.cutNo === ra.no).length, JSON.stringify([ra.no, rb]));
    ok('the other list took its cloth from what was left, never the same metres twice', !rc.err && same(mine.map(r => [r.lineKey, r.lot, r.qty]), [['A1', 'LOT-002', 30], ['A3', 'LOT-002', 14.14], ['A3', 'LOT-001', 10.86]]), JSON.stringify([rc, mine.map(r => [r.lineKey, r.lot, r.qty])]));
    ok('the desk\'s own save landed too, and nothing is left waiting', S.db.pt_gdTest.fab.v1.remark === 'typed meanwhile' && !S.G.now().queue && S.G.now().DB.fab.length === FAB.length + 3); }
  { const S = await slow(), a = S.T.flowCpTakeBack('B2'); await tick(20); const b = S.T.flowCpTakeBack('B2'); await tick(20); S.go(); const [ra, rb] = await Promise.all([a, b]);
    ok('taken back once', ra === '' && /not yet cut can be taken back|changed this line/.test(rb) && S.writes().filter(w => w.w === 'patch').length === 1, JSON.stringify([ra, rb])); }
  { const S = await slow(), a = opening(OL)(S); await tick(20); let m = ''; try { await opening(OL)(S); } catch (e) { m = e.message; }
    put(S.db, 'pt_gdTest/fab/' + OL[0].id, { id: OL[0].id, txnType: 'OPENING_CUT', by: 'another PC' });   // another PC wrote that line during the wait
    S.go(); const r = await a;
    ok('opening stock: the second press is refused, another PC\'s line stays theirs', /Still saving/.test(m) && r.added === 1 && r.already === 1 && S.db.pt_gdTest.fab[OL[0].id].by === 'another PC', JSON.stringify([m, r])); }
  { const S = await slow(), a = send(3)(S); await tick(20);
    ok('cut pieces to a printer: they are off the desk at once, so they cannot be sent again', S.G.ctsOf(F).sizes[0].sent === 8 && S.writes().length === 1); S.go(); await a; await S.idle(); ok('…and written once', S.writes().length === 2); }

  console.log('== while the cloth of a cutting list is waited for ==');
  { const S = await slow(), entry = () => S.G.fabEntryCheck({ txnType: 'ISSUE_TO_CUTTING', date: '2026-12-25', lot: 'LOT-002', fabric: F, qty: 1 });
    const before = entry(), a = allot([cpLine('A1', 'mat1', 100, 30)])(S); await tick(20);
    const held = entry(), approve = S.G.ctsDecide('s3', true, '');
    ok('a ledger entry, send to cutting and an approval are refused until it is saved', /still being saved/.test(held) && /still being saved/.test(approve) && S.db.pt_gdTest.fab.s3.approval.status === 'pending' && !/still being saved/.test(before), JSON.stringify([before, held, approve]));
    S.go(); await a; await S.idle(); ok('…and can be made afterwards', !/still being saved/.test(entry()), entry()); }
  /* a read of the desk that left before the save and answers during the wait: the page's ptGet is held back until the test says */
  const lateRead = async () => {
    const S = await slow(), real = S.ctx.ptGet; let let_;
    S.ctx.ptGet = async p => { if (p !== 'pt_gdTest') return real(p); const v = await real(p); await new Promise((res, rej) => { let_ = { res, rej }; }); return v; };
    const read = S.T.GD.reload(); await tick(20); S.ctx.ptGet = real;
    return { S, read, answer: async err => { if (err) let_.rej(new Error(err)); else let_.res(); await read; } };
  };
  { const { S, answer } = await lateRead(), a = S.T.GD.cutReturn('', 'B1'); await tick(20); await answer(); S.go(); const r = await a;
    S.G.now().DB.fab.find(x => x.id === 'v1').remark = 'next save'; S.G.lmSaveDb(); await S.idle();
    ok('taken back while a read answers: the rows stay gone, also after the next save of the desk', r === '' && !S.db.pt_gdTest.fab.c1 && !S.db.pt_gdTest.fab.c2 && !S.G.now().DB.fab.some(x => x.id === 'c1' || x.id === 'c2'), JSON.stringify([r, Object.keys(S.db.pt_gdTest.fab)])); }
  for (const [what, act] of [['taking the cloth', S => S.T.GD.cutIssue(F, 'cut-late', [{ key: 'A1', orderNo: 'ORD-A1', sku: 'mat1', pcs: 1, metres: 5 }])], ['giving it back', S => S.T.GD.cutReturn('', 'B1')]]) {
    const { S, answer } = await lateRead(), a = act(S); await tick(20); await answer('offline'); S.go(); let r; try { r = await a; } catch (e) { r = 'threw: ' + e.message; }
    ok(what + ' while a read fails: saved, and no technical error', r === '' && S.writes().length === 1 && !S.G.now().queue, String(r)); }

  console.log('== a save that fails still says so ==');
  for (const [what, act] of [['taking the cloth', SAVES[0][2]], ['giving it back', S => S.T.flowCpTakeBack('B1')]]) {
    const go = async on => { const S = await page({ on, server: 'other', failPatch: true }); const ret = await act(S); await S.idle(); return { S, end: { ret, writes: S.writes(), db: S.db, held: copy(S.held()) } }; };
    const a = await go(false), b = await go(true);
    ok(what + ': the same words and the same desk with the check on and off, nothing left waiting', same(a.end, b.end) && /offline/.test(JSON.stringify(b.end.ret)) && b.S.sent.length === 1 && !b.S.G.now().queue, JSON.stringify([a.end.ret, b.end.ret])); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
