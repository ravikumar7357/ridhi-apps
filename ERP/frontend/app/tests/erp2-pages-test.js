/* THE NEW MASTER DATABASE AND MASTERS PAGES, the ERP's side of them (Ravi, 30 Dec). The switch, who may do what, every way into
 * the database, and the old screens giving way. A pretend database in memory, made-up records, no browser and no network.
 *   node tests/erp2-pages-test.js
 *   PAGES=<a broken copy of erp2-pages.js> node tests/erp2-pages-test.js   (the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const CODE = fs.readFileSync(process.env.PAGES ? path.resolve(process.env.PAGES) : path.join(SRC, 'app', 'masters', 'erp2-pages.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

/* a page with just enough on it, and an ERP whose helpers write to an object in memory */
function page({ flag, mine, vendor = false, me = {}, tree = {} } = {}) {
  const store = {}; if (flag) store.erp2FlagLast = flag; if (mine) store.erp2Setup = mine;
  const el = () => {
    const cls = new Set(['hide']);
    return { kids: [], style: {}, textContent: '', listeners: {}, offsetHeight: 0,
      classList: { add: c => cls.add(c), remove: c => cls.delete(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
      appendChild(k) { this.kids.push(k); }, addEventListener(n, f) { this.listeners[n] = f; }, getBoundingClientRect: () => ({ top: 100 }) };
  };
  const els = { paneErp2: el(), panePmdb: el(), paneMst: el() };
  els.panePmdb.classList.remove('hide'); els.paneMst.classList.remove('hide');   /* showTab has just unhidden the tab's own pane */
  const calls = [], shown = [];
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const at = p => p.split('/').reduce((n, k) => (n == null ? n : n[k]), tree);
  const set = (p, v) => { const ks = p.split('/'), last = ks.pop(); let n = tree; ks.forEach(k => { n = n[k] = n[k] || {}; }); if (v === null) delete n[last]; else n[last] = clone(v); };
  const c = {
    console: { warn() {}, log() {} }, setTimeout: f => f(), Promise, Error, TypeError, Object, Array, Math, String,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    $: id => els[id] || null,
    document: { createElement: () => { const f = el(); f.contentWindow = null; return f; } },
    ME: Object.assign({ email: 'demo@example.com', admin: false, mdbEdit: false, accEdit: false, prodEdit: false, tabs: ['pmdb', 'mst'] }, me),
    spIsVendor: () => vendor,
    PTG: { mdb: null, masters: null, err: '' }, PT: { mdb: null }, QC: { checks: null, issue: null }, GPO: { settings: null }, PTG_ALL: ['all'],
    RECIPE_IX: { src: 1, map: 1 },
    ptList: raw => Object.keys(raw || {}).map(k => Object.assign({ _key: k }, raw[k])),
    mdbYnFix: r => r,
    ptPeek: r => c.PTG[r], ptMasterLanded() {},
    ptGetFresh: async p => { if (c.down) throw new TypeError('Failed to fetch'); const v = at(p); return v === undefined ? null : clone(v); },
    ptGet: async p => { calls.push('get ' + p); if (c.down) throw new TypeError('Failed to fetch'); const v = at(p); return v === undefined ? null : clone(v); },
    ptPatch: async (u, o) => { calls.push('patch ' + Object.keys(u).join(' ') + ' ' + (o && o.timeoutMs)); if (c.refuse) throw new Error(c.refuse); Object.keys(u).forEach(k => set(k, u[k])); },
    ptPut: async (p, v) => { calls.push('put ' + p); set(p, v); },
    ptDelete: async p => { calls.push('delete ' + p); set(p, null); },
    ptCas: async (p, expect, next) => { calls.push('cas ' + p); if (JSON.stringify(at(p) == null ? null : at(p)) !== JSON.stringify(expect)) return 'changed'; set(p, next); return ''; },
    ptNeed: async (set_, o) => { calls.push('need ' + set_.join() + (o.force ? ' afresh' : '')); if (c.needFails) c.PTG.err = c.needFails; },
    mdbUsage: sku => ({ total: c.QC.checks.filter(r => r.sku === sku).length, breakdown: {} }),
    recipeFill: rec => ({ rec: Object.assign({ fabric: ((c.PTG.masters || {}).recipe || {}).r1 ? c.PTG.masters.recipe.r1.fabric : '' }, rec) }),
    recipeFillBlanks: async keys => (c.fillErr ? { err: c.fillErr } : { skus: keys.length * 2 }),
    showTab: which => { shown.push(which); c.erp2Show(which); },
    erp2SkuAction: () => {},
    addEventListener() {}, scrollTo() {}, innerHeight: 900,
  };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(CODE + '\nthis.ERP2_STATE = ERP2;', c);
  return { c, els, calls, shown, store, tree };
}
const frameOf = p => p.els.paneErp2.kids[0];
const rejects = async f => { try { await f(); return ''; } catch (e) { return e.message; } };

(async () => {
  console.log('== the switch ==');
  let p = page();
  ok('off by default: the old screens open', p.c.erp2On() === false && p.c.erp2Show('pmdb') === false && p.els.paneErp2.classList.contains('hide') && !frameOf(p));
  ok('off: the old SKU window, import and PO settings carry on', p.c.erp2Instead() === false && p.c.erp2OpenCompany() === false && p.shown.length === 0);
  ok('on from the flag for everybody', page({ flag: '1' }).c.erp2On() === true);
  ok('this device can be switched off against the flag', page({ flag: '1', mine: '0' }).c.erp2On() === false);
  ok('this device alone can be switched on', page({ mine: '1' }).c.erp2On() === true);
  ok('never for a vendor', page({ mine: '1', vendor: true }).c.erp2On() === false);
  p = page(); p.c.erp2SaveFlag(true); const kept = p.c.erp2On(); p.c.erp2SaveFlag(false);
  ok('the flag answer is kept, and taken back', kept === true && p.c.erp2On() === false);

  console.log('== showing the pages ==');
  p = page({ mine: '1' });
  ok('Master Database opens the new pages at SKUs, loaded only now', p.c.erp2Show('pmdb') === true && frameOf(p).src === 'erp2/erp2.html#masters/sku' && !p.els.paneErp2.classList.contains('hide'));
  ok('the old panes are put away', p.els.panePmdb.classList.contains('hide') && p.els.paneMst.classList.contains('hide'));
  ok('the host is there before the page runs', !!p.c.ridhiErpHost);
  const shownIn = []; frameOf(p).contentWindow = { ridhiErpPages: { show: s => shownIn.push(s) } };
  p.c.erp2Show('pmdb');
  ok('the same tab drawn again leaves the person where they are', shownIn.length === 0);
  p.c.erp2Show('mst');
  ok('Masters shows the front page in the same frame', shownIn.join('|') === '' && shownIn.length === 1 && p.els.paneErp2.kids.length === 1);
  p.c.erp2OpenCompany();
  ok('PO settings opens Company details', shownIn[shownIn.length - 1] === 'company' && p.shown.join() === 'mst');
  p.c.erp2Instead();
  ok('the old SKU window and import open the SKU page instead', shownIn[shownIn.length - 1] === 'sku');
  ok('another tab hides the pages', p.c.erp2Show('ord') === false && p.els.paneErp2.classList.contains('hide'));
  p = page({ mine: '1' }); p.c.erp2OpenCompany();
  ok('PO settings as the first opening starts on Company details', frameOf(p).src === 'erp2/erp2.html#masters/company');
  frameOf(p).contentWindow = {}; frameOf(p).listeners.load();
  ok('files that did not load are said in words, and the next opening tries again', /could not be loaded/.test(p.els.paneErp2.textContent) && p.c.ERP2_STATE.frame === null);

  console.log('== who may ==');
  p = page({ mine: '1', me: { mdbEdit: true, tabs: ['pmdb'] } });
  let h = p.c.erp2Host();
  ok('rights and page keys are the signed-in person\'s', JSON.stringify(h.user) === JSON.stringify({ email: 'demo@example.com', pages: ['pmdb'], rights: { admin: false, mdbEdit: true, accEdit: false, prodEdit: false } }), JSON.stringify(h.user));
  h = page({ vendor: true, me: { admin: true, mdbEdit: true, accEdit: true, prodEdit: true } }).c.erp2Host();
  ok('a vendor login holds no right', Object.values(h.user.rights).every(v => v === false));

  console.log('== reading and writing ==');
  p = page({ me: { admin: true }, tree: { pt_masterDB: { a: { sku: 'DEMO-1', color: 'Red', keep: 'x' } } } });
  h = p.c.erp2Host();
  ok('nothing there reads as null', (await h.get('pt_masters/none')) === null);
  p.c.PTG.mdb = [{ sku: 'OLD' }]; p.c.PT.mdb = p.c.PTG.mdb;
  await h.patch({ 'pt_masterDB/a/color': 'Blue' });
  ok('a patch writes only its fields, with a time limit', p.tree.pt_masterDB.a.color === 'Blue' && p.tree.pt_masterDB.a.keep === 'x' && p.calls.includes('patch pt_masterDB/a/color 45000'));
  ok('the old screens then hold what was saved', p.c.PTG.mdb[0].color === 'Blue' && p.c.PT.mdb === p.c.PTG.mdb);
  p.calls.length = 0; p.c.PTG.mdb = null; p.c.PT.mdb = null;
  await h.patch({ 'pt_masterDB/a/color': 'Green' });
  ok('a copy nobody had read is not read for it', !p.calls.some(x => x.startsWith('get')));
  p.c.refuse = 'The production database refused the change.';
  ok('a refused write rejects with the ERP\'s own words', (await rejects(() => h.patch({ 'pt_masterDB/a/color': 'Red' }))) === p.c.refuse);
  p.c.refuse = ''; p.c.down = true;
  ok('a lost connection is said in a plain sentence', /did not answer/.test(await rejects(() => h.get('pt_masterDB'))));
  p.c.down = false;
  p.c.GPO.settings = { company: 'Old' };
  await h.put('pt_poSettings', { company: 'Demo Co', terms: 'Demo terms' });
  ok('saved company details reach the purchase-order screen', p.c.GPO.settings.company === 'Demo Co' && p.c.GPO.settings.terms === 'Demo terms');
  p.c.PTG.masters = {}; p.c.RECIPE_IX = 1;
  ok('compare-and-set writes a free place and says when it was taken', (await h.cas('pt_masters/recipe/r1', null, { fabric: 'Cotton' })) === '' && (await h.cas('pt_masters/recipe/r1', null, { fabric: 'Silk' })) === 'changed');
  ok('the recipes the old screens hold are refreshed', p.c.PTG.masters.recipe.r1.fabric === 'Cotton');
  await h.remove('pt_masterDB/a');
  ok('a delete goes through the ERP\'s delete (recycle bin)', p.calls.includes('delete pt_masterDB/a') && !p.tree.pt_masterDB.a);

  console.log('== where a SKU is used, and recipes ==');
  p = page({ tree: { pt_qcChecks: { q: { sku: 'DEMO-1' } }, pt_masters: { recipe: { r1: { fabric: 'Cotton' } } } } });
  h = p.c.erp2Host();
  const use = await h.skuUsage('DEMO-1');
  ok('usage reads the registers afresh, QC checks too', use.total === 1 && p.calls.includes('need all afresh'));
  p.c.needFails = 'no answer';
  ok('usage that cannot be read rejects, naming the SKU', /DEMO-1.*no answer/.test(await rejects(() => h.skuUsage('DEMO-1'))));
  ok('a new SKU is filled from a freshly read recipe', (await h.fillFromRecipe({ sku: 'DEMO-2' })).fabric === 'Cotton');
  ok('a saved recipe fills its SKUs and counts them', (await h.fillSkusFromRecipes(['a|b|c'])) === 2);
  p.c.fillErr = 'Not saved: refused';
  ok('a fill that did not happen rejects', (await rejects(() => h.fillSkusFromRecipes(['a|b|c']))) === 'Not saved: refused');

  console.log('== old whole-record saves keep the new boxes ==');
  const extras = { label: 'Gold', 'shop-etsy': 'No', zipThere: 'No', 'r1-there': 'No', accessoryLines: [{ kind: 'Lace' }], pictures: ['https://example.com/a.jpg'], bucket: 'B1' };
  p = page({ tree: { pt_masterDB: { a: Object.assign({ sku: 'DEMO-1', color: 'Red', mergedFrom: 'OLD' }, extras) } } });
  let back = await p.c.erp2KeepNewBoxes('pt_masterDB/a', { sku: 'DEMO-1', color: 'Blue' }, null);
  ok('every new box of the stored record is carried over', Object.keys(extras).every(k => JSON.stringify(back[k]) === JSON.stringify(extras[k])), JSON.stringify(back));
  ok('the old screen\'s own fields win, and nothing else is brought back', back.color === 'Blue' && !('mergedFrom' in back));
  ok('a record with no new box is written as the old screen made it', JSON.stringify(await page({ tree: { pt_masterDB: { a: { sku: 'X', mergedFrom: 'Y' } } } }).c.erp2KeepNewBoxes('pt_masterDB/a', { sku: 'X' }, null)) === '{"sku":"X"}');
  p.c.down = true;
  back = await p.c.erp2KeepNewBoxes('pt_masterDB/a', { sku: 'DEMO-1' }, { label: 'held' });
  ok('a database that cannot be asked: kept from the screen\'s own copy', back.label === 'held');
  ok('saving a new box it was handed wins over the stored one', (await page({ tree: { pt_masterDB: { a: { label: 'old' } } } }).c.erp2KeepNewBoxes('pt_masterDB/a', { label: 'new' }, null)).label === 'new');

  /* the old recipe save itself, run on a recipe that has new boxes */
  p = page({ tree: { pt_masters: { recipe: { 'cushion|plain|18x18': { fabric: 'Cotton', fabricDyeing: 'Printing', box: 'Yes' } } } } });
  const store = read('app/inventory/store.js').replace(/\r\n/g, '\n');
  Object.assign(p.c, { mdbCanEdit: () => true, recKey: r => [r.articleType, r.subtype, r.size].join('|').toLowerCase(), recPath: k => k, recipeOf: () => null,
    RECIPE_FIELDS: [['fabric', 'Fabric', 'fab']], MDB_M2: [], mdbM2: v => v, recSaid: v => !!v, recNorm: v => v });
  vm.runInContext(store.slice(store.indexOf('async function recipeSave'), store.indexOf('/** Write a whole seed')), p.c);
  await p.c.recipeSave({ articleType: 'Cushion', subtype: 'Plain', size: '18x18', fabric: 'Silk' });
  const saved = p.tree.pt_masters.recipe['cushion|plain|18x18'];
  ok('the old recipe window keeps the recipe\'s new boxes', saved.fabric === 'Silk' && saved.fabricDyeing === 'Printing' && saved.box === 'Yes', JSON.stringify(saved));

  console.log('== an import of many new SKUs ==');
  p = page({ tree: { pt_masters: { recipe: { r1: { fabric: 'Cotton' } } } } });
  h = p.c.erp2Host();
  await h.fillFromRecipe({ sku: 'A' }); await h.fillFromRecipe({ sku: 'B' });
  ok('asks the database for the recipes once', p.calls.filter(x => x === 'get pt_masters').length === 1, p.calls.join());

  console.log('== the old screens give way ==');
  const has = (f, re) => re.test(read(f));
  ok('showTab asks the new pages and then does not open the old two', has('app/core/nav.js', /erp2Took = typeof erp2Show === 'function' && erp2Show\(which\)/) && has('app/core/nav.js', /which === 'pmdb' && !erp2Took\) ensurePmdb/) && has('app/core/nav.js', /which === 'mst' && !erp2Took\) ensureMst/));
  ok('old SKU edit window is off with the switch', has('app/masters/master-database-edit.js', /function mdbEdit\(sku\) \{\s*if \(typeof erp2Instead === 'function' && erp2Instead\(\)\) return;/));
  ok('old New SKU window too', has('app/masters/master-database-edit.js', /function mdbAddNew\(\) \{\s*if \(typeof erp2Instead === 'function' && erp2Instead\(\)\) return;/));
  ok('old SKU import is off with the switch', has('app/masters/asin-from-amazon.js', /\$\('ptmImport'\)\.onclick = \(\) => \{[\s\S]{0,400}?erp2Instead\(\)\) return;[\s\S]{0,400}?\$\('ptmFile'\)\.click\(\);/));
  ok('PO settings gives way to Company details', has('app/vendors/greige/greige-po.js', /function gpoSettingsOpen\(\) \{\s*if \(typeof erp2OpenCompany === 'function' && erp2OpenCompany\(\)\) return;/));
  ok('the flag is read with the other switches', has('app/core/auth.js', /erp2SaveFlag\(!!d && \(d\.erp2Setup === true/));
  ok('the old edit window keeps the new boxes', has('app/masters/master-database-edit.js', /const rec = [^\n]*erp2KeepNewBoxes\('pt_masterDB\/' \+ r\._key, made, r\)[^\n]*\n\s*await ptPut\('pt_masterDB\/' \+ r\._key, rec\)/));
  ok('the old import keeps them on the rows it updates', has('app/masters/asin-from-amazon.js', /const rec = [^\n]*erp2KeepNewBoxes\('pt_masterDB\/' \+ existing\._key, made, existing\)[^\n]*\n\s*await ptPut\('pt_masterDB\/' \+ existing\._key, rec\)/));
  ok('a SKU made from another does not take its pictures', has('app/masters/sku-codes.js', /delete base\.pictures/) && has('app/orders/custom-order-skus.js', /delete rec\.pictures/));
  ok('the pane is in the page', has('index.html', /id="paneErp2" class="hide"/) && has('index.html', /id="erp2Back" class="ghost hide"/));

  console.log('== what the new pages have not rebuilt stays on the old screens ==');
  const old = () => {
    const q = page({ mine: '1' }), seen = [], pick = { value: 'master', dispatchEvent: () => seen.push('view ' + pick.value) };
    q.els.erp2Back = { cls: new Set(['hide']) };
    q.els.erp2Back.classList = { toggle: (n, on) => (on ? q.els.erp2Back.cls.add(n) : q.els.erp2Back.cls.delete(n)) };
    q.els.ptmView = pick;
    Object.assign(q.c, { fmSetView: v => seen.push('page ' + v), vmOpen: () => seen.push('printers'), Event: function () {} });
    q.seen = seen;
    return q;
  };
  p = old(); p.c.erp2Show('pmdb');
  await p.c.erp2OpenOld('recipes');
  ok('recipe upload opens the old recipe view', p.seen.join() === 'page table,view recipe' && p.els.paneErp2.classList.contains('hide') && !p.els.erp2Back.cls.has('hide'), p.seen.join());
  ok('a redraw of the tab leaves the old screen up', p.c.erp2Show('pmdb') === false);
  const before = frameOf(p); p.els.paneErp2.kids.length = 0;
  ok('another tab leaves it, and the new pages are read again on the way back', p.c.erp2Show('mst') === true && p.els.erp2Back.cls.has('hide') && !!frameOf(p) && frameOf(p) !== before);
  for (const [tool, what] of [['customSkus', 'page table,view custom'], ['customCodes', 'page table,view master'], ['fabricPrinting', 'page table,view fabric'], ['fabrics', 'page fabric'], ['printers', 'printers']]) {
    p = old(); await p.c.erp2OpenOld(tool);
    ok('the old screen for ' + tool, p.seen.join() === what, p.seen.join());
  }
  ok('a vendor opens none of them', /not available/.test(await rejects(() => page({ mine: '1', vendor: true }).c.erp2OpenOld('printers'))));
  p = old(); await p.c.erp2OpenOld('customSkus'); p.c.erp2Instead();
  ok('the old edit window still gives way from there', !p.els.paneErp2.classList.contains('hide') && p.els.erp2Back.cls.has('hide'));
  p = page({ mine: '1' });
  ok('a link to a SKU opens the new page searched for it', p.c.erp2OpenAt('sku', 'DEMO 1/2') === true && frameOf(p).src === 'erp2/erp2.html#masters/sku/DEMO%201%2F2');
  p = page({ mine: '1' });
  ok('a link to the vendors opens that page', p.c.erp2OpenAt('vendors') === true && frameOf(p).src === 'erp2/erp2.html#masters/vendors' && p.shown.join() === 'pmdb');
  ok('off, a link goes where it always did', page().c.erp2OpenAt('sku', 'X') === false && page().c.erp2OldScreen() === false);
  ok('the phone search and the Greige Desk use the link', has('app/core/mobile.js', /erp2OpenAt\('sku', v\)\) return;/) && has('app/flow/greige-desk.js', /erp2OpenAt\(view === 'vendors' \? 'vendors' : 'greige-rfd'\)\) return;/));
  ok('Meera opens a cloth on the old screen', has('app/core/meera-bridge.js', /if \(!\(typeof erp2OldScreen === 'function' && erp2OldScreen\(\)\)\) showTab\('pmdb'\);/));
  ok('the other uploads of the old screen are not switched off', has('app/masters/asin-from-amazon.js', /\['recipe', 'fabric', 'skucode'\]\.includes/) && has('app/masters/asin-from-amazon.js', /!otherUpload && typeof erp2Instead === 'function' && erp2Instead\(\)\) return;/));

  console.log('== many recipes written at once keep the new boxes ==');
  p = page({ tree: { pt_masters: { recipe: { 'a|b|c': { fabric: 'Cotton', box: 'Yes', 'shop-etsy': 'No', oldNote: 'x' } } } } });
  const many = { 'pt_masters/recipe/a|b|c': { fabric: 'Silk', box: 'No' }, 'pt_masters/recipe/d|e|f': { fabric: 'Silk' } };
  await p.c.erp2KeepNewRecipeBoxes(many);
  ok('the stored new boxes are kept, what is being written wins', JSON.stringify(many['pt_masters/recipe/a|b|c']) === '{"fabric":"Silk","box":"No","shop-etsy":"No"}' && JSON.stringify(many['pt_masters/recipe/d|e|f']) === '{"fabric":"Silk"}', JSON.stringify(many));
  p.c.down = true; p.c.PTG.masters = { recipe: { 'a|b|c': { label: 'held' } } };
  const offline = { 'pt_masters/recipe/a|b|c': {} };
  await p.c.erp2KeepNewRecipeBoxes(offline);
  ok('unreadable: kept from the screen\'s own copy', offline['pt_masters/recipe/a|b|c'].label === 'held');
  ok('the recipe upload and the seeding ask for it', has('app/inventory/store.js', /await erp2KeepNewRecipeBoxes\(patch\);[^\n]*\n\s*try \{ await ptPatch\(patch\); \}/) && has('app/vendors/printing/printed-on-what.js', /await erp2KeepNewRecipeBoxes\(patch\);[^\n]*\n\s*try \{ await ptPatch\(patch\); \}/));
  ok('the built pages are with the ERP', fs.existsSync(path.join(__dirname, '..', 'public', 'erp2', 'erp2.html')));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
