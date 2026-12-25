/* REPLENISHMENT'S SAVES LAID BESIDE THE R-ONE SERVER (25 Dec), through srvTry of core/erp-server.js:
 *   the status picked for a SKU, the hidden list, projections typed by hand (cell, uploaded month, month cleared), and a new purchase order.
 * The real handlers are cut out of the source and pressed on made-up SKUs. The page's Firestore saves become ERP data's own places with the real
 * code of shared/erp-data/build.js; the server side is its real action (R-one/backend/src/erp/actions/replen-saves.ts) run by its real trial
 * code (dry-run.ts) on the same made-up database. What must hold:
 *   - off (the live ERP), or without erp-server.js: nothing is asked, the same writes, and nothing is waited for before them
 *   - on: STILL the same writes and the same words, also when the server is down, refuses or never answers
 *   - the same work gives "same"; a changed figure is found; a second press during the wait saves nothing twice
 *   - two values picked for one SKU during the wait are saved in the order they were picked
 *   node tests/erp-server-replen-2-test.js      (it reads the server's .ts files: Node 22.18 or newer, 22.6+ is started again asked to) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), cp = require('child_process'), { pathToFileURL } = require('url');
const APP = process.env.APP_DIR || path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), app = f => read(path.join(APP, f));
/** The text from `a` up to `b` (not with it). A mark that moved is said by name. */
const cut = (src, a, b) => { const i = src.indexOf(a), j = i < 0 ? -1 : src.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('not found in the source: ' + (i < 0 ? a : b)); return src.slice(i, j) + '\n'; };

const NAMES = ['replen-notes', 'replen-projection', 'replen-po'];
let SERVER = app('core/erp-server.js');
/* the names may not be in the list yet: a name that is not there is never asked, which is tried too (below) */
const UNLISTED = SERVER.replace(/\n[^\n]*'replen-(notes|projection|po)'[^\n]*/g, '');
if (!NAMES.every(n => SERVER.includes(`'${n}'`))) SERVER = SERVER.replace('const SRV_SAVES = Object.freeze({', `const SRV_SAVES = Object.freeze({ ${NAMES.map(n => `'${n}': 'x'`).join(', ')},`);
const RP = app('replenishment/replenishment.js'), PR = app('replenishment/priority.js'), HL = app('core/helpers.js'), FU = app('replenishment/follow-ups.js');
const CODE = cut(RP, '/* THE SERVER CHECK OF THESE SAVES', "$('rClear').addEventListener(") + cut(PR, 'const skuKey =', '\n') + cut(PR, 'function renderHideList()', 'let REPL_SHOW_HIDDEN')
  + cut(PR, "$('hideAdd').onclick", '/**\n * Flag the SKUs') + app('replenishment/purchase-orders.js') + cut(HL, 'function ptDateOrderErr(', 'function csvCell(') + cut(HL, 'const colIdx =', '\n') + cut(HL, 'const cellAt =', '\n')
  + cut(FU, 'function csvDelimiter(', "$('fuExport')") + cut(read(path.join(APP, '..', '..', '..', 'shared', 'erp-data', 'build.js')), 'const __r1Plain =', 'async function __r1FsSave(');

const ME = 'made.up@example.test';
const DOCS = () => ({
  'repl/prodstatus': { statusOverride: { 'AAA-1': 'Listed' }, hidden: { 'OLD-1': 1, 'OLD-2': 1 }, projOverride: { 'OLD-9|2026-12': 7 } },
  'repl/projoverride': { map: { 'AAA-1|2026-12': 10, 'BBB-2|2026-12': 0, 'AAA-1|2027-01': 5 } },
});
/** ERP data's own way with fs/ places: a patch of null removes the field. */
function put(docs, c) {
  const [, coll, id, ...rest] = c.p.split('/'), doc = coll + '/' + id;
  if (!rest.length) { if (c.v == null) delete docs[doc]; else docs[doc] = copy(c.v); return; }
  let n = docs[doc] || (docs[doc] = {}); const last = rest.pop();
  rest.forEach(k => { n = n[k] || (n[k] = {}); }); if (c.v == null) delete n[last]; else n[last] = copy(c.v);
}

/** The screen. mode: 'live' | 'test' (the check is on) | 'unlisted' (on, but the names are not in the list) | 'harness' (erp-server.js is not there at all). */
function build(mode, answer) {
  const E = { store: {}, sent: [], els: {}, docs: DOCS(), writes: [], order: [], down: null, spoil: null, cap: 40, ids: 0, failWrite: false };
  const el = id => ({ id, value: '', innerHTML: '', textContent: '', className: '', disabled: false, style: {}, dataset: {}, on: {}, hidden: id.endsWith('Modal'), firstElementChild: { inert: false },
    classList: { add(c) { if (c === 'hide') E.els[id].hidden = true; }, remove(c) { if (c === 'hide') E.els[id].hidden = false; }, toggle(c, v) { if (c === 'hide') E.els[id].hidden = !!v; } },
    querySelector: () => null, querySelectorAll: () => [], addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }, click() {}, focus() {} });
  const save = async list => { E.order.push('write'); await wait(1); if (E.failWrite) throw new Error('offline'); E.writes.push(copy(list)); list.forEach(c => put(E.docs, c)); };
  const ref = (a, b, c) => ({ path: b + '/' + c, id: c });
  const real = E.real = {
    $: id => E.els[id] || (E.els[id] = el(id)), nf: String, esc: s => String(s == null ? '' : s), ME: { email: ME, projEdit: true }, dToday: () => '2026-12-25', BRAND_NAME: { SP: 'Ridhi', CPC: 'CPC' },
    STATUS_OVR: { 'AAA-1': 'Listed' }, HIDDEN: { 'OLD-1': 1, 'OLD-2': 1 }, PROJ_OVR: { 'OLD-9|2026-12': 7, 'AAA-1|2026-12': 10, 'BBB-2|2026-12': 0, 'AAA-1|2027-01': 5 }, PROJ_VER: 0, R_VER: 0,
    PO: [], REPL: {}, INDIA_LOADED: true, INDIA_STOCK: {}, FBA_STOCK: {}, STATUS_OPTS: ['Listed', 'Need Listing', 'Discontinue', 'Use In Mix'], FC_PLAN: [{ key: '2026-12', label: "Dec '26" }, { key: '2027-01', label: "Jan '27" }],
    renderRepl: () => { E.order.push('draw'); }, rMsg: (t, bad) => { E.said = [t, !!bad]; }, wpShow: (a, b) => { E.shown = b; }, confirm: () => true, serverTimestamp: () => ({ _methodName: 'serverTimestamp' }), db: {},
    doc: ref, collection: (a, c) => ({ path: c }), mdbIndex: () => ({ size: 0 }), setTimeout: (f, ms) => setTimeout(f, Math.min(ms, E.cap)), catalogSet: () => new Set(), loadReplCache: async () => {},
    getDocs: async () => ({ forEach: f => Object.keys(E.docs).filter(k => k.startsWith('po/')).forEach(k => f({ id: k.slice(3), data: () => copy(E.docs[k]) })) }),
    fsSetDoc: (r, data, o) => save(o && o.merge ? E.T.leaves(data, 'fs/' + r.path, [], 1) : [{ k: 'put', p: 'fs/' + r.path, v: E.T.plain(data) }]),
    addDoc: async (c, data) => { const id = 'made-by-page-' + (++E.ids); await save([{ k: 'put', p: 'fs/' + c.path + '/' + id, v: E.T.plain(data) }]); return { path: c.path + '/' + id, id }; },
    console: { warn() {}, info() {}, error() {}, log() {} }, window: { __TEST_ERP: mode === 'live' ? undefined : {} }, AUDIT: { on: true }, spIsVendor: () => false, auditId: () => 'made-up-id-' + E.sent.length,
    auth: { currentUser: { getIdToken: async () => 'tok' } }, localStorage: { getItem: k => (k in E.store ? E.store[k] : null), setItem: (k, v) => { E.store[k] = String(v); } },
    fetch: async (url, init) => { const body = JSON.parse(init.body); E.sent.push({ url, body }); E.order.push('ask');
      if (E.down) return E.down(body);
      const out = copy(await answer(E, url.split('/').pop(), body)); if (E.spoil) E.spoil(out);
      return { status: 200, json: async () => out }; },
  };
  real.setDoc = real.fsSetDoc;
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !/^(srv|SRV|fsMirror)/.test(k))),
    get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''), set: (t, k, v) => { real[k] = v; return true; } });
  E.T = new Function('G', 'with (G) {\n' + (mode === 'harness' ? '' : mode === 'unlisted' ? UNLISTED : SERVER) + '\n' + CODE + '\n;return { leaves: __r1Leaves, plain: __r1Plain, open: openPoEditor, hide: saveHidden, cell: saveProjOvr, lines: () => PM_LINES };\n}')(G);
  E.log = () => JSON.parse(E.store.srvLog || '[]'); E.last = () => E.log().slice(-1)[0] || {};
  /* the presses */
  const $ = real.$;
  E.status = (sku, value) => Promise.all($('rTable').on.change.map(f => f({ target: { closest: q => (q === '.stsel' ? { dataset: { sku }, value } : null) } })));
  E.type = (sku, mk, value) => E.T.cell({ dataset: { sku, mk }, value });
  E.upload = (mk, text) => { $('pjMonth').value = mk; const f = $('pjFile'); f.files = [{ text: async () => text }]; return f.onchange({ target: f }); };
  E.clear = mk => { $('pjMonth').value = mk; return $('pjClear').onclick(); };
  E.hideAdd = text => { $('hidePaste').value = text; return $('hideAdd').onclick(); };
  E.po = (over, lines) => { E.T.open(null, { brand: 'CPC', mode: 'air', lines: lines || LINES() }); $('pmSupplier').value = ' Made Up Mill '; $('pmNote').value = ' for the fair '; $('pmEta').value = '2027-01-20'; Object.entries(over || {}).forEach(([k, v]) => { $(k).value = v; }); return $('pmSave').onclick(); };
  return E;
}
const LINES = () => [{ sku: 'AAA-1', subcat: 'A made up sub-category that is longer than forty letters', color: 'Olive', size: '60x90', airQty: 5, seaQty: 20, qty: 25, note: '3 already in India' }, { sku: 'BBB-2', subcat: '', color: '', size: '', airQty: 0, seaQty: 7, qty: 7 }];

(async () => {
  let TS;
  try { const get = f => import(pathToFileURL(path.join(ERP, f)).href); TS = { a: await get('actions/replen-saves.ts'), DryRun: (await get('dry-run.ts')).DryRun }; }
  catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {   // Node 22.6 to 22.17 reads .ts only when asked to
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    console.log('  FAIL the server\'s files could not be read (Node 22.6 or newer is needed): ' + e.message); process.exit(1);
  }
  const ACTIONS = { 'replen-notes': TS.a.replenNotes, 'replen-projection': TS.a.replenProjection, 'replen-po': TS.a.replenPo };
  /** The action run for real on the made-up database, by the server's own trial code. */
  const answer = async (E, name, body) => {
    const dry = new TS.DryRun(async todo => todo({ query: async (text, a) => {
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/core\.fs_get/.test(text)) { const d = copy(E.docs[a[0] + '/' + a[1]]) || null; return [{ v: /-> 'requestKey'/.test(text) ? (d && d.requestKey) || null : d }]; }
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }));
    try { const out = await ACTIONS[name](ME, body, { tx: dry.tx, perms: async () => E.perms || { admin: true }, now: () => Date.now() }); return { ok: true, dryRun: true, answer: out, changes: dry.changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
  /* the page stamps the moment of saving and makes its own ids: the only things that may differ between two runs */
  const bare = w => w.map(l => l.filter(c => !/\/at$/.test(c.p)).map(c => [c.k, c.p, c.v && c.v.at ? Object.assign({}, c.v, { at: 0 }) : c.v]));
  const end = E => [bare(E.writes), E.said, ['pjErr', 'hideMsg', 'hideList', 'pmErr', 'poMsg', 'pjHave'].map(k => E.real.$(k).textContent + E.real.$(k).innerHTML), E.real.$('poModal').hidden, E.real.$('projModal').hidden, E.real.$('pmSave').disabled];
  const run = async (mode, press, more) => { const E = build(mode, answer); if (more) more(E); await press(E); E.end = end(E); return E; };
  const answers = { 'is down': async () => { throw new Error('Failed to fetch'); }, 'never answers': () => new Promise(() => {}), 'says no': async () => ({ status: 200, json: async () => ({ ok: false, code: 'refused', error: 'No.' }) }) };

  const FILE = 'SKU,QTY\nccc-3,"1,200"\nAAA-1,0\nBBB-2,-4\nCCC-3,900\nDDD-4,\n';
  const SAVES = [
    ['a status picked', 'replen-notes', E => E.status('bbb-2', 'Discontinue'), [['fs/repl/prodstatus/statusOverride/BBB-2', 'Discontinue']]],
    ['a status back to Auto', 'replen-notes', E => E.status('AAA-1', ''), [['fs/repl/prodstatus/statusOverride/AAA-1', null]]],
    ['SKUs pasted into the hidden list', 'replen-notes', E => E.hideAdd('new-1\nNEW-2, new-1; OLD-1'), [['fs/repl/prodstatus/hidden/NEW-1', 1], ['fs/repl/prodstatus/hidden/NEW-2', 1]]],
    ['one SKU shown again', 'replen-notes', E => E.T.hide({ 'OLD-1': null }), [['fs/repl/prodstatus/hidden/OLD-1', null]]],
    ['the hidden list emptied', 'replen-notes', E => E.real.$('hideClear').onclick(), [['fs/repl/prodstatus/hidden/OLD-1', null], ['fs/repl/prodstatus/hidden/OLD-2', null]]],
    ['a projection typed', 'replen-projection', E => E.type('bbb-2', '2027-01', '120.4'), [['fs/repl/projoverride/map/BBB-2|2027-01', 120]]],
    ['a projection typed as 0', 'replen-projection', E => E.type('BBB-2', '2027-01', '0'), [['fs/repl/projoverride/map/BBB-2|2027-01', 0]]],
    ['a typed projection emptied', 'replen-projection', E => E.type('AAA-1', '2026-12', ''), [['fs/repl/projoverride/map/AAA-1|2026-12', null]]],
    ['a month from Excel', 'replen-projection', E => E.upload('2027-01', FILE), [['fs/repl/projoverride/map/CCC-3|2027-01', 900], ['fs/repl/projoverride/map/AAA-1|2027-01', 0], ['fs/repl/projoverride/map/BBB-2|2027-01', 0]]],
    ['a month cleared', 'replen-projection', E => E.clear('2026-12'), [['fs/repl/projoverride/map/OLD-9|2026-12', null], ['fs/repl/projoverride/map/AAA-1|2026-12', null], ['fs/repl/projoverride/map/BBB-2|2026-12', null]]],
    ['a new purchase order', 'replen-po', E => E.po(), null],
  ];
  for (const [what, name, press, places] of SAVES) {
    console.log(`== ${what} ==`);
    const H = await run('harness', press), off = await run('live', press), on = await run('test', press), un = await run('unlisted', press);
    const wrote = (off.writes[0] || []).filter(c => !/\/(at|by)$/.test(c.p)).map(c => [c.p, c.v]);
    ok('off: one save, of these places, nothing asked', off.writes.length === 1 && (places ? same(wrote, places) : /^fs\/po\/made-by-page-1$/.test(wrote[0][0])) && !off.sent.length && !off.log().length && same(H.end, off.end), JSON.stringify([wrote, off.end, H.end]));
    ok('a name that is not in the list: nothing asked, the same save', !un.sent.length && same(un.end, off.end), JSON.stringify(un.sent));
    ok('on: the same save and the same words', same(on.end, off.end), JSON.stringify([on.end, off.end]));
    ok('on: asked once, at the trial address, before the save', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/dry/' + name) && on.order.indexOf('ask') < on.order.indexOf('write'), JSON.stringify([on.sent, on.order]));
    ok('the server\'s action, run for real, writes the same', on.log().length === 1 && on.last().name === name && on.last().kind === 'same', JSON.stringify(on.last()));
    const X = await run('test', press, E => { E.spoil = out => { const c = out.changes[0]; if (c.v && typeof c.v === 'object') c.v.lines[1].qty += 1; else c.v = c.v === 5 ? 6 : 5; }; });
    ok('another value on the server is found, and the page saves its own', X.last().kind === 'differs' && X.last().n === 1 && same(X.end, off.end), JSON.stringify(X.last()));
    for (const [how, down] of Object.entries(answers)) {
      const D = await run('test', press, E => { E.down = down; });
      ok(`the server ${how}: the page saves the same`, same(D.end, off.end) && D.last().kind === (how === 'says no' ? 'differs' : 'none'), JSON.stringify([D.end, D.last()]));
    }
    const bad = E => { E.failWrite = true; }, F = await run('live', press, bad), G = await run('test', press, bad);
    /* known page fault, the same with and without the check: hideAdd and hideClear write their own "done" words over the error */
    const saysDone = /pasted|emptied$/.test(what) && name === 'replen-notes';
    ok('a save that fails says the same words as before', same(F.end, G.end) && !G.writes.length && /offline/.test(JSON.stringify(G.end)) === !saysDone,JSON.stringify([F.end, G.end]));
  }

  console.log('== nothing waited for while the check is off ==');
  for (const [what, , press] of SAVES.filter(x => !/Excel|purchase/.test(x[0]))) {
    const E = build('live', answer); press(E);   // not awaited: the save must have left already
    ok(what, E.order.includes('write'), JSON.stringify(E.order)); await wait(5);
  }
  { const E = build('live', answer); E.po(); ok('a new purchase order', E.order.includes('write'), JSON.stringify(E.order)); await wait(5); }

  console.log('== what the server finds ==');
  {
    let E = await run('test', D => D.clear('2026-12'), D => { D.docs['repl/projoverride'].map['ZZZ-5|2026-12'] = 44; });
    ok('a projection somebody typed meanwhile: neither side clears it, nobody was asked about it', E.last().kind === 'same' && !E.sent[0].body.month && !('ZZZ-5|2026-12' in E.sent[0].body.map) && E.docs['repl/projoverride'].map['ZZZ-5|2026-12'] === 44, JSON.stringify([E.last(), E.sent]));
    E = await run('test', async D => { await D.clear('2026-12'); await D.type('BBB-2', '2026-12', '9'); await D.clear('2026-12'); });
    ok('cleared, one typed again, cleared again: the older field\'s numbers are not found as a difference', E.log().length === 3 && E.log().every(l => l.kind === 'same') && same(Object.keys(E.sent[2].body.map), ['BBB-2|2026-12']), JSON.stringify(E.log()));
    E = await run('test', D => D.type('AAA-1', '2027-01', '9'), D => { D.perms = { repl: true, replTabs: ['repl'] }; });
    ok('no right to projections on the server: found', E.last().kind === 'differs' && /the server refuses: You do not have permission/.test(E.last().text), JSON.stringify(E.last()));
    E = await run('test', D => D.status('A/1', 'Listed'));
    ok('a SKU with "/": the page cuts its place in two, the server refuses', E.last().kind === 'differs' && /not a SKU/.test(E.last().text) && E.writes.length === 1, JSON.stringify(E.last()));
    E = await run('test', D => D.po({ pmSupplier: ' ' })); const N = await run('test', D => D.upload('2027-01', 'SKU,QTY\nAAA-1,1.5\n'));
    ok('what the page itself refuses is not asked and not saved', !E.sent.length && !E.writes.length && !N.sent.length && !N.writes.length && /whole pieces/.test(N.shown), JSON.stringify([E.end, N.end]));
  }

  console.log('== a second press during the wait ==');
  const slow = () => { let open; const gate = new Promise(r => { open = r; }), E = build('test', answer); E.cap = 5000; E.down = async () => { await gate; return { status: 200, json: async () => ({ ok: true, dryRun: true, changes: [] }) }; }; return { E, open }; };
  {
    let { E, open } = slow(); const a = E.T.hide({ 'OLD-1': null }), b = E.T.hide({ 'OLD-1': null }), c = E.T.hide({ 'OLD-2': null }); await wait(5);
    ok('the hidden list: nothing saved yet, asked twice (two SKUs)', !E.writes.length && E.sent.length === 2, String(E.sent.length)); open(); await Promise.all([a, b, c]);
    ok('…each SKU saved once', same(E.writes.map(w => w[0].p), ['fs/repl/prodstatus/hidden/OLD-1', 'fs/repl/prodstatus/hidden/OLD-2']), JSON.stringify(E.writes));
    ({ E, open } = slow()); const first = E.upload('2027-01', FILE); await wait(5); await E.upload('2027-01', FILE);
    ok('the same file twice: the second is told to wait', /still being saved/.test(E.real.$('pjErr').textContent) && E.sent.length === 1, E.real.$('pjErr').textContent); open(); await first;
    ok('…and it is saved once; then another file goes through', E.writes.length === 1); E.down = null; await E.upload('2027-01', FILE); ok('…', E.writes.length === 2 && E.last().kind === 'same', JSON.stringify(E.last()));
    ({ E, open } = slow()); const c1 = E.clear('2026-12'); await wait(5); await E.clear('2026-12');
    ok('Clear twice: nothing left to clear', /Nothing to clear/.test(E.real.$('pjErr').textContent)); open(); await c1; ok('…cleared once', E.writes.length === 1);
    ({ E, open } = slow()); const inp = { dataset: { sku: 'AAA-1', mk: '2027-01' }, value: '8' }, t1 = E.T.cell(inp), t2 = E.T.cell(inp); await wait(5); open(); await Promise.all([t1, t2]);
    ok('Enter and then leaving the cell: saved once', E.writes.length === 1 && E.sent.length === 1);
  }
  {
    const E = build('test', answer); E.cap = 5000; let n = 0;
    E.down = async () => { await wait(n++ ? 1 : 40); return { status: 200, json: async () => ({ ok: true, dryRun: true, changes: [] }) }; };   // the first answer comes last
    await Promise.all([E.status('AAA-1', 'Discontinue'), E.status('AAA-1', 'Use In Mix')]);
    ok('two statuses for one SKU: saved in the order they were picked', same(E.writes.map(w => w[0].v), ['Discontinue', 'Use In Mix']) && E.docs['repl/prodstatus'].statusOverride['AAA-1'] === 'Use In Mix', JSON.stringify(E.writes));
  }
  /* the same when it is the first WRITE that is slow: the second is not sent before the first has ended, also when the first fails */
  for (const [what, press] of [['two statuses', E => [E.status('AAA-1', 'Discontinue'), E.status('AAA-1', 'Use In Mix')]], ['two projections', E => [E.type('AAA-1', '2027-01', '8'), E.type('AAA-1', '2027-01', '9')]],
    ['a month uploaded, then cleared', E => [E.upload('2027-01', FILE), wait(5).then(() => E.clear('2027-01'))]], ['a SKU hidden, then shown', E => [E.T.hide({ 'N-1': 1 }), E.T.hide({ 'N-1': null })]]]) for (const breaks of [false, true]) {
    const E = build('test', answer); E.cap = 5000; let n = 0; const steps = [], put = E.real.fsSetDoc;
    E.real.fsSetDoc = async (...a) => { const i = ++n; steps.push('start ' + i); await wait(i === 1 ? 40 : 1); steps.push('end ' + i); if (breaks && i === 1) throw new Error('offline'); return put(...a); };
    await Promise.all(press(E));
    ok(`${what}, the first write slow${breaks ? ' and failing' : ''}: one after the other`, same(steps, ['start 1', 'end 1', 'start 2', 'end 2']), JSON.stringify(steps));
  }
  { const E = build('test', answer); let n = 0; const put = E.real.fsSetDoc; E.real.fsSetDoc = (...a) => (n++ ? put(...a) : new Promise(() => {}));
    E.status('AAA-1', 'Discontinue'); await Promise.race([E.status('BBB-2', 'Listed'), wait(1000)]); ok('a write that never ends does not hold the next save for ever', E.writes.length === 1, JSON.stringify(E.writes)); }
  {
    const { E, open } = slow(), m = E.real.$('projModal'), card = m.firstElementChild, btn = E.real.$('pjImport'); btn.textContent = 'Choose'; m.hidden = false; const a = E.upload('2027-01', FILE); await wait(5); m.onclick({ target: m });
    ok('an uploaded month: its window is held still during the wait', card.inert === true && !m.hidden && btn.textContent === 'Checking…'); open(); await a;
    ok('…and let go after it', card.inert === false && m.held === false && m.hidden && btn.textContent === 'Choose' && E.writes.length === 1);
    const L = build('live', answer), lm = L.real.$('projModal'); lm.hidden = false; const p = L.upload('2027-01', FILE); ok('with the check off no window is held', lm.firstElementChild.inert === false && !lm.held); await p;
    lm.hidden = false; lm.onclick({ target: lm }); ok('…and a press beside it closes it', lm.hidden);
  }
  {
    let { E, open } = slow(); const save = E.real.$('pmSave'), m = E.real.$('poModal'); save.textContent = 'Save PO'; const a = E.po(); await wait(5); m.onclick({ target: m });
    ok('a purchase order: Save is off and the window is held still during the wait', save.disabled === true && save.textContent === 'Checking…' && m.firstElementChild.inert === true && !m.hidden && !E.writes.length); open(); await a;
    ok('…then the order that was pressed is saved, once, and the window let go', E.writes.length === 1 && E.writes[0][0].v.supplier === 'Made Up Mill' && save.disabled === false && save.textContent === 'Save PO' && m.firstElementChild.inert === false && m.held === false && m.hidden);
    ({ E, open } = slow()); const b = E.po(); await wait(5); E.real.$('pmCancel').onclick(); E.T.open(null, { brand: 'SP', lines: [{ sku: 'NEXT-1', airQty: 1, seaQty: 0, qty: 1 }] }); E.real.$('pmSupplier').value = 'Next Mill'; open(); await b;
    ok('…another order opened meanwhile: the first is saved as it was, the open one is left open', E.writes.length === 1 && E.writes[0][0].v.lines.length === 2 && E.writes[0][0].v.supplier === 'Made Up Mill'
      && !E.real.$('poModal').hidden && E.real.$('pmSupplier').value === 'Next Mill' && E.T.lines()[0].sku === 'NEXT-1' && !E.real.$('pmSave').disabled, JSON.stringify(E.writes));
    { const S = slow(), X = S.E; X.failWrite = true; const p = X.po(); await wait(5); X.real.$('pmCancel').onclick(); X.T.open(null, { brand: 'SP', lines: [{ sku: 'NEXT-1', airQty: 1, seaQty: 0, qty: 1 }] }); S.open(); await p;
      ok('…if the first cannot be saved, it is said by name and not in the open window', /Made Up Mill could not be saved: offline/.test(X.said[0]) && !X.real.$('pmErr').textContent && !X.real.$('poModal').hidden, JSON.stringify(X.said)); }
    E.down = null; await E.real.$('pmSave').onclick(); ok('…and is then saved by its own press', E.writes.length === 2 && E.writes[1][0].v.supplier === 'Next Mill' && E.last().kind === 'same', JSON.stringify(E.last()));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
