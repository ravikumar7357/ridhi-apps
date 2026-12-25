/* THE MASTER DATA BESIDE THE R-ONE SERVER, PART 2 (25 Dec): the recipes (save, sheet, seed, apply) and the new items a B2B or Online order puts on
 * the Custom SKUs list. The page's real files run on made-up SKUs and people, the server's real actions on the same made-up database.
 *   1. with the check off (live ERP) nothing is asked, and the page reads and writes exactly what it does without core/erp-server.js
 *   2. with it on the page writes the same and says the same, whatever the server does
 *   3. the server's own code, run for real, writes the same: "same"; what the page REALLY wrote is what it told the check it would write
 *   4. another figure is found; a second press never saves twice; a closed window, reloaded lists or somebody else's entry are not written over
 *   node tests/erp-server-masters-2-test.js      (Node 22.18+: it reads the server's .ts files) */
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
const DB = 'core/database-read.js', LA = 'core/look-alike-skus.js', H = 'core/helpers.js';
const CODE = [line('core/setup.js', 'const nf = '), line('core/setup.js', 'const esc = '), line('core/gates.js', 'const obUC = '), fn(DB, 'ptList'), fn(DB, 'ptDtMs'), line(DB, 'const ptNum = '), line(DB, 'const ptCi = '),
  line(H, 'function csvCell('), line(H, 'const colIdx = '), line(H, 'const dDiff = '), line(H, 'const PT_DATE_BACK_DAYS = '), line(H, 'const dTodayIndia = '), line(H, 'const ptDayWords = '), fn(H, 'ptDateErr'), line(H, 'const PT_NUM_BIG = '),
  fn(H, 'ptNumErr'), fn(H, 'ptNumBig'), fn('replenishment/follow-ups.js', 'csvDelimiter'), fn('replenishment/follow-ups.js', 'parseCsv'),
  cut(LA, 'const skuParts = ', '\nfunction obWhat('), fn(LA, 'ptTcCutReq'), line(LA, 'let CUST_ARTS = '), fn(LA, 'ptArticleNamed'), 'let CUST_PRE = { src: null, map: null };\n', fn(LA, 'ptCustomPrefixArt'), fn(LA, 'cutFabrics'),
  src('inventory/store.js').slice(src('inventory/store.js').indexOf('const RECIPE_FIELDS = [')), src('vendors/printing/printed-on-what.js'), src('masters/masters.js'), src('masters/master-database-edit.js'),
  line('masters/asin-from-amazon.js', 'const mdbYes = '), cut('masters/asin-from-amazon.js', 'const MDB_YN = ', '/** A master row as the form'), line('orders/sales-orders.js', 'const soLines = '), line('orders/sales-orders.js', 'const soStatus = '), src('orders/raise-sales-order.js')].join('\n');
const SERVER_JS = src('core/erp-server.js');

/* ---- a made-up database, for the page and for the server ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

const M = o => Object.assign({ brand: 'Ridhi', packOf: '1', fabric: '', manufacturer: '', cuttingRequired: true, consumption: null, isZip: false, chainLength: null, zipQty: null, isRuffle: false, ruffleMeters: null, ruffleFabric: '',
  isPiping: false, pipingMeters: null, packType: '', packMaterial: '', fillerFabricRequired: false, standardFillingQty: null, isCustom: false }, o);
const TC = 'tablecloth|plain tablecloth|60x60';
const WORLD = {
  pt_masters: {
    fabricType: { r0: { code: 'V92', desc: 'Voil 92' }, r1: { code: 'C62', desc: 'Cotton 62' }, r2: { code: 'OLD', desc: 'Old Cloth', active: false } },
    recipe: { [TC]: { articleType: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x60', fabric: 'Voil 92', consumption: '1.6', packType: 'Box', isZip: 'no', cuttingRequired: 'yes', seededBy: 'old@example.test', seededAt: '2026-12-01T00:00:00.000Z' } },
  },
  pt_masterDB: {
    m1: M({ sku: 'RTC327-6060', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Sage', size: '60x60', isZip: 'no' }),
    m2: M({ sku: 'RTC632-6060', articleType: 'Tablecloth', subtype: 'Plain Tablecloth', color: 'Red', size: '60 X 60', fabric: 'Cotton 62', consumption: 1.7, isZip: 'yes', chainLength: 18, zipQty: 1 }),
    m3: M({ sku: 'RQ327-6090', articleType: 'Quilt', subtype: 'Ruffle Quilt', color: 'Sage', size: '60x90', isRuffle: true, ruffleMeters: 0.504, ruffleFabric: 'Voil 92', consumption: 2.254 }),
    m4: M({ sku: 'RQ632-6090', articleType: 'Quilt', subtype: 'Ruffle Quilt', color: 'Red', size: '60x90', isRuffle: 'yes', ruffleMeters: 0.5, ruffleFabric: 'Voil 92', consumption: 2.25 }),
    m5: M({ sku: 'APRON-1', articleType: 'Apron', subtype: '', size: '' }),
    m6: M({ sku: 'EMB-18', articleType: 'Embroidery Cushion', subtype: 'Sq', size: '18x18', cuttingRequired: 'yes' }),
  },
  pt_customSkus: { 'WHOLE-1': { sku: 'WHOLE-1', shopName: 'Completed by somebody' } },
  pt_salesOrders: {},
};
/* a recipe that switches the zip on: the page empties the size and count it writes with it */
const ZIP = copy(WORLD); Object.assign(ZIP.pt_masters.recipe[TC], { isZip: 'yes', chainLength: '20', zipQty: '2' });

/* ---- the server, run for real ---- */
let TS = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href), r = await get('actions/recipes.ts'), c = await get('actions/custom-skus.ts');
  return { DryRun: (await get('dry-run.ts')).DryRun, recipes: [r.recipes, r.checkRecipes], 'custom-skus': [c.customSkus, c.checkCsk] };
}
async function trial(name, body, db) {
  const tx = async work => { const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) return [{ v: copy(at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }); };
  const dry = new TS.DryRun(tx), looks = page({ db });                       // the server runs the page's own soGuessOf on its own copy of the data (job-work-page.ts)
  try { const answer = await TS[name][0](ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => NOW, guessOf: async (sql, sku) => looks.ev('soGuessOf')(sku) }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}
const spoiled = async (name, body, db) => { const a = await trial(name, body, db), c = (a.changes || [])[0]; if (c && c.v && typeof c.v === 'object') c.v = Object.assign({}, c.v, { extraField: 'x' }); else if (c) c.v = 987; return a; };

/* ---- one page ---- */
const MISS = new Set();                              // names of the page that are not here and were used all the same: listed at the end, a rule must not be one of them
/** o: { on, server: 'real' | 'down' | 'silent' | 'refuses' | 'spoiled' | a function, db, wait, harness (erp-server.js is not there), failWrite, failGet } */
function page(o) {
  const db = copy(o.db || WORLD), els = {}, events = [], store = {}, S = { db, events, sent: [], dlg: null, pics: [] };
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', style: {}, dataset: {}, disabled: false, checked: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null, appendChild() {}, setAttribute() {}, addEventListener() {} });
  const box = id => els[id] || (els[id] = el());
  const write = (w, p, v) => { if (o.failWrite && o.failWrite(p, v)) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const real = S.g = {
    $: box, Date: Clock, console: { warn() {}, info() {}, log() {}, error() {} }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || (o.server === 'silent' ? 30 : 1500))), setInterval: () => 0,
    document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: el, getElementById: () => null },
    window: { __TEST_ERP: o.on ? {} : undefined, addEventListener() {} }, AUDIT: { on: true }, auditId: () => 'made-up-id-1', auth: { currentUser: { getIdToken: async () => 'tok' } }, spIsVendor: () => false,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body); events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a; const mode = o.server || 'real', q = Object.assign({}, body); delete q.idToken;
      if (typeof mode === 'function') a = await mode(name, q, db);
      else if (mode === 'down') throw new Error('Failed to fetch');
      else if (mode === 'silent') a = await new Promise(() => {});
      else if (mode === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else a = await (mode === 'spoiled' ? spoiled : trial)(name, q, db);
      return { status: 200, json: async () => copy(a) };
    },
    ME: { email: ME, admin: true }, mdbCanEdit: () => S.mayNot !== true, MDB_NO_EDIT: 'no right', confirm: () => true, PT_NONE: [], dToday: () => '2026-12-22', renderPmdb() {}, renderSox() {}, PTD: null,
    fabListOr: v => { const l = S.ev('cutFabrics')(), t = String(v == null ? '' : v).trim(); return t && !l.includes(t) ? l.concat(t) : l; },
    PTG: { masters: copy(db.pt_masters), mdb: [], ob: [], busy: false, err: '' }, PT: { mdb: null, busy: {}, err: {}, at: {} }, PTE: {}, SOX: { rows: [] },
    ptGet: async p => { events.push({ w: 'get', p }); if (o.failGet && o.failGet(p, S)) throw new Error('offline'); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptOpenDialog: c => { S.dlg = c; real.PTD = c; },
    b2bImgSave: async (list, no) => { S.pics.push({ no, skus: list.map(x => x.sku) }); return { saved: list.length, failed: 0, ok: new Set(list.map(x => x.sku)) }; },
  };
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !(o.harness && /^(srv|SRV)/.test(k)))), get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : (MISS.add(k), () => '')), set: (t, k, v) => { real[k] = v; return true; } });
  S.ev = new Function('G', 'with (G) {\n' + (o.harness ? '' : SERVER_JS) + '\n' + CODE + '\n;return s => eval(s);\n}')(G);
  real.PTG.mdb = S.ev('ptList')(copy(db.pt_masterDB)).map(S.ev('mdbYnFix')); real.PT.mdb = real.PTG.mdb;
  Object.assign(S, { box, log: () => JSON.parse(store.srvLog || '[]'), last: () => JSON.parse(store.srvLog || '[]').slice(-1)[0] || {}, writes: () => events.filter(e => !['ask', 'get'].includes(e.w)), gets: () => events.filter(e => e.w === 'get'),
    said: () => ['ptmMsg', 'sxMsg'].map(id => [box(id).textContent, box(id).className]) });
  return S;
}
const doIt = async (S, act) => { let ret; try { ret = await act(S); } catch (e) { ret = 'stopped: ' + e.message; } return ret === undefined ? null : ret; };
const run = async (o, act) => { const S = page(o); S.ret = await doIt(S, act); S.end = { ret: S.ret, writes: S.writes(), said: S.said(), db: S.db }; return S; };
const gate = () => { let open; const wait = new Promise(r => { open = r; }); return { open, server: async (n, b, db) => { await wait; return trial(n, b, db); } }; };
/** Everything a run wrote, as a server that would write exactly that. */
const echo = writes => async () => ({ ok: true, dryRun: true, changes: writes.flatMap(e => (e.w === 'patch' ? Object.keys(e.v).map(p => ({ p, v: e.v[p] })) : [{ p: e.p, v: e.v }])) });

/* ---- the recipes ---- */
const form = (S, more) => Object.assign(Object.fromEntries(S.dlg.fields.map(f => [f.key, f.value])), more);
const edit = (key, more) => S => { S.ev('recipeEdit')(key); return S.dlg.onSave(form(S, more)); };
const button = id => async S => { await S.box(id).onclick(); return S.dlg ? S.dlg.onSave() : null; };
const sheet = rows => async S => { await S.box('ptmRecFile').onchange({ target: { value: '', files: [{ name: 'r.csv', text: async () => rows.map(r => r.join(',')).join('\n') }] } }); return S.dlg ? S.dlg.onSave() : null; };
const HEAD = ['Article', 'Subtype', 'Size', 'Fabric', 'Consumption (m)', 'Packing', 'Zip', 'Filling qty'];
/* [what, act, { db, found, n }] */
const RECIPES = [
  ['a recipe is changed, blanks of its SKUs filled', edit(TC, { fabric: 'Cotton 62', consumption: '1.655', packMaterial: ' 12x16 ', packOf: '2.0' })],
  ['a recipe is emptied', edit(TC, { fabric: '', consumption: '', packType: '', isZip: '', cuttingRequired: '' })],
  ['a recipe for a combination that has none', edit('quilt|ruffle quilt|60x90', { ruffleMeters: '0.75', fabric: 'Voil 92', standardFillingQty: '1.50', fillerFabricRequired: 'yes' })],
  ['a combination without a subtype and a size', edit('apron||', { fabric: 'Cotton 62', packType: 'Polythene' })],
  ['a sheet: set, changed, refused, said twice', sheet([HEAD, ['Tablecloth', 'Plain Tablecloth', '60 x 60', 'cotton 62', '1.655', 'box', 'no', ''], ['Quilt', 'Ruffle Quilt', '60x90', 'voil 92', '2.50', 'poly bag', 'maybe', '1.20'],
    ['Nothing', 'X', '1x1', 'Voil 92', '', '', '', ''], ['Quilt', 'Ruffle Quilt', '60X90', 'Made Up Cloth', '2.75 m', '', 'No', '']])],
  ['the recipes are seeded', button('ptmRecSeed')],
  ['the recipes go onto the SKUs', button('ptmRecApply')],
  ['...one that switches the zip on: the known page bug shows', button('ptmRecApply'), { db: ZIP, found: /m1\/(chainLength|zipQty): page nothing \/ server (20|2)$/, n: 2 }],
];

/* ---- the new items of an order ---- */
const order = (channel, lines, place) => S => { S.ev('SOF = { id: null, page: 0, lines: ' + JSON.stringify(lines) + ' }');
  Object.entries({ sof_date: '2026-12-22', sof_channel: channel, sof_type: 'regular' }).forEach(([k, v]) => { S.box(k).value = v; }); return S.ev('soFormSave')(!!place); };
const B2B = [{ sku: '', itemName: 'tablecloth', subtype: ' Ruffle Round ', brand: 'Home Decor Co', qty: '5', color: 'Ivory', size: '60x90', material: 'Cotton', label: 'L1', customization: 'Logo', img: 'http://x/1.jpg', extra: { a: '1' } },
  { sku: 'tote-1', itemName: 'Tote Bag', subtype: 'Canvas', brand: 'Acme', qty: '3', imgData: 'data:made-up', priority: 'P1' }, { sku: 'TOTE-1', itemName: 'Other words', qty: '2', deliveryDate: '2027-01-10' },
  { sku: 'PLAIN-1', itemName: 'Tablecloth', qty: '4' }, { sku: 'WHOLE-1', itemName: 'New words', qty: 1 }, { sku: 'RTC327-6060', qty: 2 }];
const ONL = [{ sku: 'RTC327-60120', qty: 2 }, { sku: 'rq632-6090x', qty: 1 }, { sku: 'ZZZ', qty: 1 }, { sku: 'WHOLE-1', qty: 1 }, { sku: 'RTC327-6060', qty: 1 }];
const ORDERS = [['a B2B order, saved', order('B2B', B2B)], ['a B2B order, placed', order('B2B', B2B, true)], ['an Online order', order('ONL', ONL)]];

(async () => {
  const SAY = { down: 'is down', silent: 'never answers', refuses: 'says no', spoiled: 'would write something else' };
  const four = async (act, db, off, end) => { for (const [server, kind] of [['down', 'none'], ['silent', 'none'], ['refuses', 'differs'], ['spoiled', 'differs']]) {
    const S = await run({ on: true, server, db }, act); ok(`the server ${SAY[server]}: the page saves the same, the log says ${kind}`, same(end(S), end(off)) && S.last().kind === kind, JSON.stringify([S.ret, S.last()])); } };
  try { TS = await loadServer(); } catch (e) { console.log('  FAIL the server\'s files could not be read (Node 22.18 or newer is needed): ' + e.message); process.exit(1); }

  for (const [what, act, more] of RECIPES) {
    console.log(`== recipes: ${what} ==`);
    const o = more || {}, db = o.db, off = await run({ db }, act), bare = await run({ db, harness: true }, act), end = S => S.end;
    ok('off: it is saved and nothing is asked', off.writes().length > 0 && !off.sent.length && !off.log().length && !off.ret, JSON.stringify([off.ret, off.said(), off.writes().length]));
    ok('off: the same as without the check\'s file', same(bare.end, off.end) && same(bare.events, off.events), JSON.stringify([bare.ret, off.ret]));
    const on = await run({ on: true, db }, act), body = Object.assign({}, (on.sent[0] || {}).body); delete body.idToken;
    ok('on: the same writes, words and answer', same(on.end, off.end), JSON.stringify([on.ret, on.said(), on.writes()]).slice(0, 600));
    ok('asked once, at the trial address, before the first write', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/dry/recipes') && on.events[0].w === 'ask', JSON.stringify(on.events.map(e => e.w)));
    ok('it passes the action\'s own check', !!on.sent.length && TS.recipes[1](body) === '', on.sent.length ? TS.recipes[1](body) : 'not asked');
    if (o.found) ok('what differs is that one thing, and nothing else', on.last().kind === 'differs' && on.last().n === o.n && on.last().first.every(t => o.found.test(t)), JSON.stringify(on.last()));
    else ok('the action, run for real, writes the same', on.last().kind === 'same', JSON.stringify(on.last()));
    const E = await run({ on: true, db, server: echo(off.writes()) }, act);
    ok('what it told the check it would write is what it wrote', E.last().kind === 'same', JSON.stringify(E.last()));
    await four(act, db, off, end);
    { const g = gate(), S = page({ on: true, db, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10); const d = S.dlg, b = await doIt(S, () => d.onSave(d.fields ? form(S, {}) : undefined)); g.open(); const r = await a;
      ok('pressed again meanwhile: told to wait, saved once, nothing stays held', /still being saved/.test(String(b)) && same(r, off.ret) && same(S.writes(), off.writes()) && S.ev('MST_ASKING') === false, JSON.stringify([r, b, S.writes().length])); }
    { const g = gate(), S = page({ on: true, db, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10); S.g.PTG.masters = copy(S.g.PTG.masters); g.open(); const r = await a;
      ok('the lists were loaded again meanwhile: nothing is written, and it says so', !S.writes().length && /loaded again/.test(String(r)), JSON.stringify([r, S.writes().length]));
      const d = S.dlg, b = await doIt(S, () => d.onSave(d.fields ? form(S, {}) : undefined));
      ok('...pressed once more in that window: its old plan is still not written', !S.writes().length && /Close it, open it again/.test(String(b)), JSON.stringify([b, S.writes().length]));
      const c = await doIt(S, act); ok('...opened again: it is saved', same(c, off.ret) && same(S.writes(), off.writes()), JSON.stringify([c, S.writes().length])); }
    { const g = gate(), S = page({ on: true, db, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10); S.g.PTD = null; g.open(); const r = await a;
      ok('the window was closed meanwhile: nothing is written, and the screen says so', !S.writes().length && /was closed/.test(String(r)) && /was closed/.test(S.box('ptmMsg').textContent), JSON.stringify([r, S.said()])); }
    { const f = () => true, a = await run({ db, failWrite: f }, act), b = await run({ on: true, db, failWrite: f }, act);
      ok('a write that fails says so as before', same(a.end, b.end) && /offline/.test(String(a.ret)) && b.ev('MST_ASKING') === false, JSON.stringify([a.ret, b.ret])); }
  }
  console.log('== recipes: not asked, and nothing left changed ==');
  { const S = page({ on: true }), before = [S.ev('recipeMap')(), JSON.stringify([...S.ev('recipeMap')()])];
    S.ev('recipeFillPatch')(new Map([[TC, { articleType: 'Tablecloth', subtype: 'Plain Tablecloth', size: '60x60', fabric: 'Cotton 62' }]]));
    ok('working out the blanks leaves the recipes in force as they were', S.ev('recipeMap')() === before[0] && JSON.stringify([...S.ev('recipeMap')()]) === before[1] && !S.writes().length); }
  for (const [what, act] of [['seed', button('ptmRecSeed')], ['apply', button('ptmRecApply')]]) { const S = await run({ on: true }, async T => { T.mayNot = true; return act(T); }); ok('no right to the master: ' + what, !S.sent.length && !S.writes().length && S.ret === 'no right', JSON.stringify(S.ret)); }
  { const db = copy(WORLD); db.pt_masterDB = { x: M({ sku: 'NONE-1', articleType: '', subtype: '', size: '' }) }; const S = await run({ on: true, db }, edit('||', { fabric: 'Voil 92' })); ok('a combination that says nothing at all is refused by the page', !S.sent.length && !S.writes().length && /needs an article/.test(S.ret), S.ret); }

  for (const [what, act] of ORDERS) {
    console.log(`== custom-skus: ${what} ==`);
    const off = await run({}, act), bare = await run({ harness: true }, act), end = S => [S.end, S.pics];
    ok('off: the order and its new items are saved, nothing is asked', off.writes().length === 2 && !off.sent.length && !off.ret && /new item\(s\) went on the Custom SKUs list/.test(off.said()[1][0]), JSON.stringify([off.ret, off.said(), off.writes().length]));
    ok('off: the same reads and writes as without the check\'s file', same(end(bare), end(off)) && same(bare.events, off.events));
    const on = await run({ on: true }, act), body = Object.assign({}, (on.sent[0] || {}).body), seq = on.events.filter(e => e.w !== 'get').map(e => e.w); delete body.idToken;
    ok('on: the same writes, words, pictures and answer', same(end(on), end(off)), JSON.stringify([on.ret, on.said(), on.writes()]).slice(0, 600));
    ok('asked once, at the trial address, after the order and before its items', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/dry/custom-skus') && same(seq, ['patch', 'ask', 'patch']), JSON.stringify(seq));
    ok('it passes the action\'s own check, and carries only what the master lacks', !!on.sent.length && TS['custom-skus'][1](body) === '' && !body.lines.some(l => l.sku === 'RTC327-6060' || l.extra || l.imgData), JSON.stringify(body));
    ok('the action, run for real, writes the same', on.last().kind === 'same', JSON.stringify(on.last()));
    const E = await run({ on: true, server: echo(off.writes().slice(1)) }, act); ok('what it told the check it would write is what it wrote', E.last().kind === 'same', JSON.stringify(E.last()));
    await four(act, undefined, off, end);
    const items = off.writes()[1].v, first = Object.keys(items)[0];
    { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10); const b = await S.ev('soFormSave')(false), c = await S.ev('soFormSave')(true); g.open(); const r = await a;
      ok('Save and Place pressed meanwhile: told to wait, saved once, nothing stays held', /still being saved/.test(b) && /still being saved/.test(c) && r === '' && same(S.writes(), off.writes()) && S.ev('SOF_ASKING') === false, JSON.stringify([r, b, c, S.writes().length])); }
    { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10); put(S.db, first, { sku: 'x', shopName: 'Somebody was faster' }); g.open(); await a; const w = S.writes()[1].v;
      ok('an entry somebody made meanwhile is not written over, the others are', !(first in w) && Object.keys(w).length === Object.keys(items).length - 1 && at(S.db, first).shopName === 'Somebody was faster', JSON.stringify(Object.keys(w))); }
    { const S = await run({ on: true, failGet: (p, T) => p === first && T.sent.length > 0 }, act);
      ok('an entry that cannot be read again is not written, and it says so', !(first in S.writes()[1].v) && /could NOT be put on the Custom SKUs list/.test(S.said()[1][0]), JSON.stringify(S.said())); }
    { const f = (p, v) => first in (v || {}), a = await run({ failWrite: f }, act), b = await run({ on: true, failWrite: f }, act); ok('a write that fails says so as before', same(end(a), end(b)) && /could NOT/.test(b.said()[1][0])); }
    { const S = await run({ on: true, failGet: p => p === first }, act); ok('an entry the page could not read is not asked about either', S.last().kind === 'same' && !S.sent[0].body.lines.some(l => first.endsWith('/' + l.sku)), JSON.stringify(S.last())); }
    { const g = gate(), S = page({ on: true, server: g.server, wait: 5000 }), a = doIt(S, act); await tick(10);
      S.ev('SOF = { id: null, page: 0, lines: [{ sku: "TOTE-1", qty: 9, imgData: "another order" }] }'); S.g.PTD = { title: 'another order' }; g.open(); const r = await a;
      ok('another order opened meanwhile: the first is saved whole, and the new window stays open', /The order before this one is saved/.test(r) && same(S.writes(), off.writes()) && same(S.pics, off.pics) && S.ev('SOF').lines.length === 1 && !S.ev('SOF').lines[0].imgSaved, JSON.stringify([r, S.pics])); }
  }
  console.log('== custom-skus: nothing new, not asked ==');
  for (const [what, act] of [['a B2B order of SKUs the master has', order('B2B', [{ sku: 'RTC327-6060', qty: 2 }])], ['an Online order whose item is on the list already', order('ONL', [{ sku: 'WHOLE-1', qty: 2 }])], ['another channel', order('SPY', [{ sku: 'RTC327-6060', qty: 2 }])]]) {
    const a = await run({}, act), S = await run({ on: true }, act); ok(what, !S.sent.length && S.writes().length === 1 && same(a.end, S.end) && same(a.events, S.events), JSON.stringify([S.ret, S.writes().length])); }

  console.log('not in this test: ' + [...MISS].sort().join(', '));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
