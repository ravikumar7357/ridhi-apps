/* THE NEW MASTER DATABASE AND MASTERS PAGES, the ERP's side of them (Ravi, 30 Dec). The switch, who may do what, every way into
 * the database, and the old screens giving way. A pretend database in memory, made-up records, no browser and no network.
 *   node tests/erp2-pages-test.js
 *   PAGES=<a broken copy of erp2-pages.js> node tests/erp2-pages-test.js   (the teeth check; MENU= the same for erp2-menu.js) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const codeOf = (broken, file) => fs.readFileSync(broken ? path.resolve(broken) : path.join(SRC, 'app', 'masters', file), 'utf8');
const CODE = codeOf(process.env.PAGES, 'erp2-pages.js') + '\n' + codeOf(process.env.MENU, 'erp2-menu.js');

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
    erp2WithBomBoxes: rec => rec,
    recipeFillBlanks: async keys => (c.fillErr ? { err: c.fillErr } : { skus: keys.length * 2 }),
    showTab: which => { shown.push(which); c.erp2Show(which); },
    erp2SkuAction: () => {}, prPicturesBehind: async pages => ({ [pages[0]]: 'https://example.com/photo.jpg' }),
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

  p = page({ mine: '1', me: { tabs: ['pmdb'], setupScreens: ['vendors'] } }); p.c.erp2Instead();
  ok('without the SKU tick the old SKU buttons still ask for the SKU page, so the page can say why not', frameOf(p).src === 'erp2/erp2.html#masters/sku', frameOf(p).src);

  console.log('== who may ==');
  p = page({ mine: '1', me: { mdbEdit: true, tabs: ['pmdb'] } });
  let h = p.c.erp2Host();
  ok('rights and page keys are the signed-in person\'s', JSON.stringify(h.user) === JSON.stringify({ email: 'demo@example.com', pages: ['pmdb'], screens: ['sku', 'recipe', 'greige-rfd', 'vendors'], rights: { admin: false, mdbEdit: true, accEdit: false, prodEdit: false } }), JSON.stringify(h.user));
  h = page({ vendor: true, me: { admin: true, mdbEdit: true, accEdit: true, prodEdit: true } }).c.erp2Host();
  ok('a vendor login holds no right', Object.values(h.user.rights).every(v => v === false));

  console.log('== Setup\'s drop-down ==');
  /* a Setup menu with its three old links, and enough of the page to make and press the panel */
  const setupMenu = opts => {
    const q = page(opts), closed = [];
    const node = tag => {
      const cls = new Set();
      return { tag, kids: [], style: {}, className: '', textContent: '', innerHTML: '', listeners: {},
        classList: { toggle: (n, on) => (on ? cls.add(n) : cls.delete(n)), contains: n => cls.has(n) },
        appendChild(k) { k.parent = this; this.kids.push(k); }, addEventListener(n, f) { this.listeners[n] = f; },
        remove() { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); },
        querySelector(sel) { return this.kids.find(k => '.' + k.className === sel) || null; } };
    };
    const menu = node('div');
    ['tabPmdb', 'tabMst', 'tabPoSet'].forEach(() => menu.appendChild(node('a')));
    Object.assign(q.c, { document: { createElement: tag => (tag === 'iframe' ? Object.assign(node(tag), { getBoundingClientRect: () => ({ top: 100 }), contentWindow: null }) : node(tag)) },
      NAV_GROUPS: ['orders', 'setup'], setGroupOpen: (g, open) => closed.push(g + ' ' + open) });
    const all = n => [n, ...n.kids.flatMap(all)];
    q.menu = menu; q.closed = closed;
    q.of = cls => all(menu).filter(n => n.className === cls);
    q.words = n => all(n).map(x => x.textContent).filter(Boolean).join(' ');
    q.groups = () => q.of('erp2-menu-group').map(q.words);
    q.press = name => q.of('erp2-menu-screen').concat(q.of('erp2-menu-front')).find(b => q.words(b) === name).listeners.click();
    return q;
  };
  let m = setupMenu(); m.c.erp2SetupMenu(m.menu);
  ok('switch off: the three old links and nothing else', m.menu.kids.length === 3 && !m.menu.classList.contains('erp2-menu'));
  m.c.erp2SaveFlag(true); m.c.erp2SetupMenu(m.menu);
  ok('the switch learnt after the menu was built: the panel shows at the next opening', m.menu.kids.length === 4 && m.menu.classList.contains('erp2-menu'));
  m.c.erp2SetupMenu(m.menu);
  ok('opened again, one panel, the old links still in the page', m.of('erp2-menu-panel').length === 1 && m.menu.kids.filter(k => k.tag === 'a').length === 3);
  ok('the panel is headed Masters, with its line and its page', m.words(m.of('erp2-menu-head')[0]) === 'Masters SKUs, fabrics, printers and other lists. Open Masters page', m.words(m.of('erp2-menu-head')[0]));
  ok('the new pages\' groups and names, numbered', m.groups().join('|') === '1 Products SKU master BOM|2 Fabric and printing Greige and RFD fabric|3 Vendors Vendors|4 Accessories Accessories|5 Company Company details', m.groups().join('|'));
  ok('every entry has its drawing', m.of('erp2-menu-icon').length === 6 && m.of('erp2-menu-icon').every(n => /<path d="M/.test(n.innerHTML)) && /<path d="M/.test(m.of('erp2-menu-badge')[0].innerHTML));
  ok('every entry is a button the keyboard reaches', m.of('erp2-menu-screen').concat(m.of('erp2-menu-front')).every(n => n.tag === 'button' && n.type === 'button'));
  m.c.erp2SaveFlag(false); m.menu.style.top = '60px'; m.c.erp2SetupMenu(m.menu);
  ok('switched off again: the old drop-down is back where it hung', m.menu.kids.length === 3 && !m.menu.classList.contains('erp2-menu') && m.menu.style.top === '');
  m = setupMenu({ mine: '1', vendor: true }); m.c.erp2SetupMenu(m.menu);
  ok('a vendor never sees the panel', m.menu.kids.length === 3);
  m = setupMenu({ mine: '1', me: { tabs: [] } }); m.c.erp2SetupMenu(m.menu);
  ok('no list of tabs: everything', m.of('erp2-menu-screen').length === 6);
  m = setupMenu({ mine: '1', me: { tabs: ['pmdb', 'ord'] } }); m.c.erp2SetupMenu(m.menu);
  ok('Master Database alone: its four screens, no empty group', m.groups().join('|') === '1 Products SKU master BOM|2 Fabric and printing Greige and RFD fabric|3 Vendors Vendors', m.groups().join('|'));
  m.press('Open Masters page');
  ok('...and the front page opens under the page they hold', m.shown.join() === 'pmdb');
  m = setupMenu({ mine: '1', me: { tabs: ['mst'] } }); m.c.erp2SetupMenu(m.menu);
  ok('Masters alone: the groups left are numbered from 1', m.groups().join('|') === '1 Accessories Accessories|2 Company Company details', m.groups().join('|'));
  m.press('Accessories');
  ok('Accessories opens under the Masters page', m.shown.join() === 'mst' && frameOf(m).src === 'erp2/erp2.html#masters/accessories', m.shown.join());

  for (const [name, screen, key] of [['SKU master', 'sku', 'pmdb'], ['BOM', 'recipe', 'pmdb'], ['Greige and RFD fabric', 'greige-rfd', 'pmdb'], ['Vendors', 'vendors', 'pmdb'], ['Accessories', 'accessories', 'mst'], ['Company details', 'company', 'mst']]) {
    m = setupMenu({ mine: '1' }); m.c.erp2SetupMenu(m.menu); m.press(name);
    ok(name + ' opens from another tab, and the menu closes', m.shown.join() === key && frameOf(m).src === 'erp2/erp2.html#masters/' + screen && m.closed.join() === 'orders false,setup false', m.shown.join() + ' ' + frameOf(m).src);
  }
  m = setupMenu({ mine: '1' }); m.c.erp2SetupMenu(m.menu); m.press('SKU master');
  const went = []; frameOf(m).contentWindow = { ridhiErpPages: { show: s => went.push(s) } };
  m.press('BOM'); m.press('Open Masters page');
  ok('already on the new pages: they move to the screen picked, then to the front page', went.join('|') === 'recipe|' && went.length === 2 && m.els.paneErp2.kids.length === 1, went.join('|'));

  console.log('== one tick per screen ==');
  const SIX = ['sku', 'recipe', 'greige-rfd', 'vendors', 'accessories', 'company'];
  const held = me => page({ mine: '1', me }).c.erp2Host().user.screens.join();
  ok('a record with no list of screens opens all its keys opened before', held({}) === SIX.join() && held({ tabs: ['pmdb'] }) === SIX.slice(0, 4).join() && held({ tabs: ['mst'] }) === 'accessories,company');
  ok('only the ticked screens open', held({ setupScreens: ['recipe', 'company'] }) === 'recipe,company', held({ setupScreens: ['recipe', 'company'] }));
  ok('a ticked screen without its key stays shut', held({ tabs: ['mst'], setupScreens: ['sku', 'accessories'] }) === 'accessories');
  ok('a key given later by a screen that knows only keys opens all of it', held({ setupScreens: ['company'] }) === 'sku,recipe,greige-rfd,vendors,company', held({ setupScreens: ['company'] }));
  ok('admins open everything whatever the list says', held({ admin: true, setupScreens: ['company'] }) === SIX.join());
  ok('no list of tabs means everything whatever the list says', held({ tabs: [], setupScreens: ['company'] }) === SIX.join());
  ok('a person with no key holds no screen', held({ tabs: ['ord'] }) === '');
  m = setupMenu({ mine: '1', me: { setupScreens: ['recipe', 'accessories'] } }); m.c.erp2SetupMenu(m.menu);
  ok('the Setup panel offers only the ticked screens', m.groups().join('|') === '1 Products BOM|2 Accessories Accessories', m.groups().join('|'));
  p = page({ mine: '1', me: { setupScreens: ['vendors', 'company'] } }); p.c.erp2Show('pmdb');
  ok('Master Database opens at a screen the person holds', frameOf(p).src === 'erp2/erp2.html#masters/vendors', frameOf(p).src);
  p = page({ mine: '1', me: { setupScreens: ['sku', 'company'] } }); p.c.erp2Show('mst');
  ok('Masters still opens its front page', frameOf(p).src === 'erp2/erp2.html#masters');
  p = page({ mine: '1', me: { setupScreens: ['recipe', 'company'] } });
  ok('the word lists go by the Masters key, the six by their tick', p.c.erp2MayOpen('colour') === true && p.c.erp2MayOpen('sku') === false && p.c.erp2MayOpen('recipe') === true);

  console.log('== reading and writing ==');
  p = page({ me: { admin: true }, tree: { pt_masterDB: { a: { sku: 'DEMO-1', color: 'Red', keep: 'x' } } } });
  h = p.c.erp2Host();
  ok('nothing there reads as null', (await h.get('pt_masters/none')) === null);
  p.c.PTG.mdb = [{ sku: 'OLD' }]; p.c.PT.mdb = p.c.PTG.mdb;
  await h.patch({ 'pt_masterDB/a/color': 'Blue' });
  ok('the new pages can ask for the photo behind a share page', (await p.c.erp2Host().picturesBehind(['https://ibb.co/abc']))['https://ibb.co/abc'] === 'https://example.com/photo.jpg');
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
  const extras = { label: 'Gold', embroidery: 'Yes', 'shop-etsy': 'No', zipThere: 'No', 'r1-there': 'No', accessoryLines: [{ kind: 'Lace' }], pictures: ['https://example.com/a.jpg'], bucket: 'B1' };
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
  Object.assign(p.c, { mdbCanEdit: () => true, recKey: r => [r.articleType, r.subtype, r.size].join('|').toLowerCase(), recPath: k => k, recipeOf: () => null, recipeMap: () => new Map(),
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
  {
    /* the old import's own button, run on made-up rows: somebody saves a new box while it is running */
    const src = read('app/masters/asin-from-amazon.js'), from = src.indexOf("$('ptmImpGo').onclick = async");
    const button = src.slice(from, src.indexOf('\n};', from) + 3);
    const tree = { a: { sku: 'A', color: 'Red', label: 'CPC', addedAt: 'then' }, b: { sku: 'B', color: 'Red' } };
    const rows = [{ _key: 'a', sku: 'A' }, { _key: 'b', sku: 'B', label: 'on screen' }], el = {}, calls = [];
    const env = { $: id => (el[id] = el[id] || { classList: { add() {} } }), nf: String, obUC: v => String(v || '').toUpperCase(), renderPmdb() {}, PT: {}, PTG: { mdb: rows },
      MDB_IMP: { add: [], upd: rows.map(r => ({ v: { sku: r.sku, color: 'Blue' }, existing: r })) }, mdbRecord: v => ({ sku: v.sku, color: v.color, isZip: false }),
      recipeFill: rec => ({ rec }), mdbImportPhotos: async () => 0, ptGetFresh: async () => { calls.push('read'); return tree; }, ptGet: async () => { calls.push('read'); return tree; },
      ptPut: async (at, v) => { calls.push('put'); tree[at.split('/')[1]] = v; },
      ptPatch: async u => { calls.push('patch'); Object.keys(u).forEach(k => { const [, key, field] = k.split('/'); tree[key][field] = u[k]; }); tree.b.bucket = 'typed meanwhile'; } };
    new Function(...Object.keys(env), button)(...Object.values(env));
    await env.$('ptmImpGo').onclick();
    ok('the old import writes each row without reading it', calls.join() === 'patch,patch', calls.join() + ' ' + env.$('ptmImpMsg').textContent);
    ok('it changes its own fields and leaves the new boxes, those saved meanwhile too', tree.a.color === 'Blue' && tree.a.label === 'CPC' && tree.a.addedAt === 'then'
      && tree.b.color === 'Blue' && tree.b.bucket === 'typed meanwhile', JSON.stringify(tree));
    ok('the screen\'s own copy keeps them too', env.PTG.mdb[1].label === 'on screen' && env.PTG.mdb[1].color === 'Blue');
    /* the picture links (2 Jan): only the file's own are looked up, and Cancel during the lookup writes nothing */
    const looked = [], writes = calls.length;
    const run = async (rows, meanwhile) => {
      const e = Object.assign({}, env, { MDB_IMP: { add: [], upd: rows } });
      const holder = new Function(...Object.keys(e), 'let first = true; return { set: v => { MDB_IMP = v; } , run: () => { ' + button + ' } };');
      const h = holder(...Object.values(Object.assign(e, { mdbImportPhotos: async v => { looked.push(v.length); if (meanwhile) h.set(null); return 0; } })));
      h.run(); await e.$('ptmImpGo').onclick();
    };
    await run([{ v: { sku: 'A', imageUrl: 'stored' }, existing: { _key: 'a', sku: 'A' } }]);
    ok('a file with no image cells looks nothing up', looked.join() === '0');
    const before = calls.length;
    await run([{ v: { sku: 'A', imageUrl: 'https://ibb.co/x' }, existing: { _key: 'a', sku: 'A' }, image: 'https://ibb.co/x' }], true);
    ok('Cancel while the links are looked up writes nothing', calls.length === before && looked.join() === '0,1', calls.join());
  }
  {
    const q = page();
    const sibling = { sku: 'A', color: 'Blue', label: 'CPC', bucket: 'x', 'shop-1': 'Yes', zipThere: 'No', accessoryLines: [], printer: 'P' };
    q.c.erp2DropNewBoxes(sibling);
    ok('a sibling hands a new SKU none of the new boxes', JSON.stringify(sibling) === '{"sku":"A","color":"Blue"}', JSON.stringify(sibling));
  }
  ok('SKU codes drops them from the sibling', has('app/masters/sku-codes.js', /delete base\.pictures;[^\n]*\n\s*if \(typeof erp2DropNewBoxes === 'function'\) erp2DropNewBoxes\(base\);/));
  ok('so does a custom SKU made a new master SKU', has('app/orders/custom-order-skus.js', /delete rec\.pictures;\n\s*if \(typeof erp2DropNewBoxes === 'function'\) erp2DropNewBoxes\(rec\);/));
  ok('a SKU made from another does not take its pictures', has('app/masters/sku-codes.js', /delete base\.pictures/) && has('app/orders/custom-order-skus.js', /delete rec\.pictures/));
  ok('Setup makes its panel as it opens', has('app/core/nav.js', /if \(open && g\.key === 'setup' && typeof erp2SetupMenu === 'function'\) erp2SetupMenu\(g\.sec\);/));
  ok('the wide panel hangs from the bar', has('app/core/nav.js', /classList\.contains\('erp2-menu'\)\) && g\.head\.getBoundingClientRect/));
  ok('the old links are out of sight under the panel', has('styles.css', /\.navsec\.erp2-menu > \.nav\{display:none\}/));
  ok('the menu file is joined into the page', has('app/ORDER', /^masters\/erp2-menu\.js\r?$/m));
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
