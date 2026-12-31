/* LEAVING THE NEW SETUP PAGES WITH SOMETHING NOT SAVED (review, 31 Dec). The real showTab, menu link handler and Sign out button,
 * with a pretend page round them. Made-up data, no browser and no network.
 *   node tests/erp2-leaving-test.js
 *   APP=<a folder like src/app holding broken copies> node tests/erp2-leaving-test.js   (the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = process.env.APP || path.join(__dirname, '..', 'src', 'app');
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const between = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); if (a < 0 || b < 0) throw new Error('moved: ' + from); return s.slice(a, b); };

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

/* `answers`: what the person presses when asked. `typed`: something on the page is not saved. */
function erp({ on = true, answers = [] } = {}) {
  const els = {}, asked = [], shownIn = [], log = [];
  const el = id => {
    const cls = new Set();
    return { id, kids: [], style: {}, textContent: '', listeners: {}, offsetHeight: 0, value: '', dispatchEvent() {},
      classList: { add: c => cls.add(c), remove: c => cls.delete(c), toggle: (c, yes) => (yes ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
      appendChild(k) { this.kids.push(k); }, addEventListener(n, f) { this.listeners[n] = f; }, getBoundingClientRect: () => ({ top: 100 }) };
  };
  const $ = id => (els[id] = els[id] || el(id));
  const side = el('side');
  const p = { els, asked, shownIn, log, side, typed: false, frames: 0 };
  const frame = () => {
    p.frames++;
    return Object.assign(el('frame'), { contentWindow: { ridhiErpPages: { show: s => shownIn.push(s) },
      dispatchEvent: e => { if (e.type === 'beforeunload' && p.typed) e.preventDefault(); return !e.defaultPrevented; } } });
  };
  const location = { hash: '#ord' };
  const known = {
    $, console: { warn() {}, log() {} }, Event, URLSearchParams, setTimeout, location,
    history: { state: null, pushState: (s, t, u) => { location.hash = u; log.push('push ' + u); }, replaceState: (s, t, u) => { location.hash = u; log.push('replace ' + u); } },
    localStorage: { getItem: k => (k === 'erp2Setup' && on ? '1' : null) },
    document: { createElement: frame, querySelector: () => side, title: '' },
    confirm: words => { asked.push(words); return answers.shift(); },
    ME: { email: 'demo@example.com', admin: false, tabs: ['pmdb', 'mst', 'ord', 'fgi'] },
    spIsVendor: () => false, FLOW_TABS: [], FLOW_ON: false, TAB_NOW: '', VEND_WAS_ON: false,
    PTG: {}, PT: {}, RECIPE_IX: {}, ptPeek: () => null, ptMasterLanded() {}, ptGet: async () => ({}),
    signOut: () => log.push('signed out'), auth: {}, soCopyWipe: async () => {}, authSharedOn: () => false,
    addEventListener() {}, scrollTo() {}, innerHeight: 900,
  };
  known.window = known;
  /* whatever else showTab calls for the other screens does nothing here */
  const noThing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : noThing), apply: () => noThing });
  const c = vm.createContext(new Proxy(known, { has: () => true, get: (t, k) => (k in t ? t[k] : k in globalThis ? globalThis[k] : typeof k === 'string' ? noThing : undefined) }));
  const nav = read('core/nav.js');
  vm.runInContext([
    between(nav, "document.querySelector('.side') && document.querySelector('.side').addEventListener", '/* The address changed by hand'),
    'var NAV_FROM_HISTORY = false;',
    'function showTab' + between(nav + '\n', 'function showTab(which)', '\n}\n').slice('function showTab'.length) + '\n}',
    read('masters/erp2-pages.js'),
    between(read('core/auth.js'), "$('logoutBtn').onclick", '\n};') + '\n};',
    'window.STATE = ERP2; window.go = showTab; window.openAt = erp2OpenAt; window.openOld = erp2OpenOld; window.back = tab => { NAV_FROM_HISTORY = true; location.hash = "#" + tab; showTab(tab); NAV_FROM_HISTORY = false; };',
  ].join('\n'), c);
  /* a press on a menu link, as the browser does it: the handler on the way down, the link's own, then the address */
  p.press = tab => {
    const e = { ctrlKey: false, button: 0, stopped: false, kept: false, preventDefault() { this.kept = true; }, stopPropagation() { this.stopped = true; } };
    e.target = { closest: () => ({ getAttribute: () => '#' + tab }) };
    side.listeners.click(e);
    if (!e.stopped) known.go(tab);
    if (!e.kept && location.hash !== '#' + tab) known.back(tab);
  };
  return Object.assign(p, { k: known, c, frame: () => $('paneErp2').kids[$('paneErp2').kids.length - 1], isUp: () => !$('paneErp2').classList.contains('hide'), hash: () => location.hash });
}
const wait = ms => new Promise(done => setTimeout(done, ms));

(async () => {
  console.log('== another ERP tab ==');
  let p = erp({ answers: [false] });
  p.k.go('mst'); p.typed = true; p.press('ord');
  ok('asks once, and staying keeps the page, its tab and its address', p.asked.length === 1 && p.isUp() && p.k.TAB_NOW === 'mst' && p.hash() === '#mst' && p.frames === 1, JSON.stringify([p.asked.length, p.isUp(), p.k.TAB_NOW, p.hash()]));
  ok('the screen under the card is not changed', p.shownIn.length === 0, p.shownIn.join());
  p = erp({ answers: [true] });
  p.k.go('mst'); p.typed = true; p.press('ord');
  ok('agreeing goes there, asked once', p.asked.length === 1 && !p.isUp() && p.k.TAB_NOW === 'ord' && p.hash() === '#ord');
  p.typed = false; p.k.go('mst');
  ok('the pages open afresh on the way back', p.frames === 2 && p.asked.length === 1 && p.isUp());
  p = erp(); p.k.go('mst'); p.press('ord'); p.k.go('mst');
  ok('nothing typed: nothing asked, the same page stays loaded', p.asked.length === 0 && p.frames === 1);

  console.log('== the browser\'s Back, a button elsewhere, another Setup screen ==');
  p = erp({ answers: [false] }); p.k.go('mst'); p.typed = true; p.k.back('ord');
  ok('Back asks, and the address is put back', p.asked.length === 1 && p.isUp() && p.hash() === '#mst', p.hash());
  p = erp({ answers: [false] }); p.k.go('mst'); p.typed = true; p.k.go('fgi');
  ok('a button that opens a tab asks too', p.asked.length === 1 && p.isUp() && p.k.TAB_NOW === 'mst');
  p = erp({ answers: [false, true] }); p.k.openAt('sku'); p.typed = true; p.k.openAt('vendors');
  ok('Setup, Vendors: staying leaves the SKU page alone', p.asked.length === 1 && p.shownIn.length === 0 && p.isUp());
  p.k.go('pmdb');
  ok('a redraw of the same tab afterwards asks nothing and moves nothing', p.asked.length === 1 && p.shownIn.length === 0);
  p.k.openAt('vendors');
  ok('agreeing opens Vendors', p.asked.length === 2 && p.frame().src === 'erp2/erp2.html#masters/vendors', p.frame().src);
  p = erp({ answers: [false] }); p.k.go('pmdb'); p.typed = true;
  await p.k.openOld('fabrics');
  ok('staying does not open the old screen', p.asked.length === 1 && p.isUp() && p.k.STATE.old === false && p.k.STATE.stale === false);

  console.log('== switch off ==');
  p = erp({ on: false }); p.k.go('mst'); p.typed = true; p.press('ord'); p.k.back('fgi');
  ok('nothing is asked and every tab opens as before', p.asked.length === 0 && p.frames === 0 && p.k.TAB_NOW === 'fgi');
  await p.els.logoutBtn.onclick();
  ok('Sign out signs out', p.log.includes('signed out') && p.asked.length === 0);

  console.log('== Sign out ==');
  p = erp({ answers: [false, true] }); p.k.go('mst'); p.typed = true;
  await p.els.logoutBtn.onclick();
  ok('typed work: asks, and staying does not sign out', p.asked.length === 1 && !p.log.includes('signed out') && p.isUp());
  await p.els.logoutBtn.onclick();
  ok('agreeing signs out', p.log.includes('signed out'));
  p = erp(); p.k.go('mst');
  const host = p.k.ridhiErpHost;
  p.els.logoutBtn.textContent = 'Sign out';
  p.k.ptGet = async () => { await wait(60); return { a: 1 }; };
  p.k.ptPatch = async () => { await wait(60); p.log.push('saved'); };
  const save = host.get('pt_masterDB').then(() => host.patch({ 'pt_other/a': 1 }));   /* an import still at its reading step */
  const leaving = p.els.logoutBtn.onclick();
  await wait(20);
  ok('the button says why it waits and cannot be pressed twice', p.els.logoutBtn.disabled === true && /Finishing the save/.test(p.els.logoutBtn.textContent));
  await Promise.all([save, leaving]);
  ok('a save under way arrives before the sign-out', p.log.filter(x => /saved|signed out/.test(x)).join() === 'saved,signed out', p.log.join());
  ok('nothing left unsaved: nothing asked, and the button is as it was', p.asked.length === 0 && p.els.logoutBtn.textContent === 'Sign out' && p.els.logoutBtn.disabled === false);
  p = erp(); p.k.go('mst'); p.els.logoutBtn.textContent = 'Sign out';
  p.k.erp2SkuAction = async () => ({ notes: [], go: { label: 'Write', run: async () => { await wait(80); p.log.push('written'); } } });
  const action = await p.k.ridhiErpHost.skuAction('asin', {});
  const run = action.go.run();
  await Promise.all([run, p.els.logoutBtn.onclick()]);
  ok('a SKU action being written is waited for', p.log.filter(x => /written|signed out/.test(x)).join() === 'written,signed out', p.log.join());

  console.log('== the check itself fails ==');
  const broken = () => { const q = erp(); q.k.go('mst'); Object.defineProperty(q.frame(), 'contentWindow', { get() { throw new Error('not ours to look into'); } }); return q; };
  p = broken(); p.press('ord');
  ok('a tab still opens', p.k.TAB_NOW === 'ord' && !p.isUp() && p.asked.length === 0);
  p = broken();
  await p.els.logoutBtn.onclick();
  ok('Sign out still signs out', p.log.includes('signed out'));

  console.log('== Meera opens a cloth ==');
  const meera = q => vm.runInContext('(() => {' + between(read('core/meera-bridge.js'), "if (kind === 'pmdbfab'", 'if (MEERA_DATA_SCREENS') + '})()', q.c);
  p = erp({ answers: [false, false] }); p.k.kind = 'pmdbfab'; p.k.key = 'Demo cloth'; p.k.go('mst'); p.typed = true; meera(p);
  ok('asks once, and staying stays', p.asked.length === 1 && p.isUp() && p.k.TAB_NOW === 'mst', JSON.stringify([p.asked.length, p.k.TAB_NOW]));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
