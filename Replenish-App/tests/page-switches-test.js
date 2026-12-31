/* THE SWITCHES OF THE NEW PRINTER, RECEIVER AND GATE PAGES (vendors/portal/page-switches.js, 31 Dec 2026).
 *   node tests/page-switches-test.js      (teeth/teeth-new-pages.js runs it against broken copies; PSW_SRC / GAT_SRC / NAV_SRC / AUTH_SRC / VP_SRC point at one) */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const file = (env, name) => read(process.env[env] || path.join(APP, name));
const PAGES = [file('PSW_SRC', 'vendors/portal/page-switches.js'), file('VPG_SRC', 'vendors/portal/vendor-page.js'), file('RCV_SRC', 'vendors/portal/receiver-page.js'), file('GAT_SRC', 'vendors/portal/gate-page.js')].join('\n');
const NAV = file('NAV_SRC', 'core/nav.js'), AUTH = file('AUTH_SRC', 'core/auth.js'), PORTAL = file('VP_SRC', 'vendors/portal/vendor-portal.js');
const HTML = read(path.join(__dirname, '../src/index.html')), CSS = read(path.join(__dirname, '../src/styles.css'));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

/** The switch file and the three screen files, with a stand-in browser. who: 'printer', 'office' or 'staff'. */
function app({ store = {}, blocked = false, who = 'staff', site, me = { admin: false, tabs: [] } } = {}) {
  const touched = [], drawn = [], els = {};
  const el = id => els[id] || (els[id] = { classes: new Set(['hide']), classList: { toggle(c, on) { touched.push(id); if (on) els[id].classes.add(c); else els[id].classes.delete(c); } } });
  const ctx = {
    localStorage: blocked ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } }
      : { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    window: site ? { __TEST_ERP: { mode: site } } : {}, console: { warn() {} }, ME: me, $: el,
    NAV_IS_VENDOR: who === 'printer', spIsVendor: () => false, flowVpMayLook: () => who === 'office', drawn,
  };
  const spy = "vpgRender = () => drawn.push('vendor'); rcvRender = () => drawn.push('receiver');";
  const made = new Function(...Object.keys(ctx), `${PAGES}\n${spy}\nreturn { pswOn, pswSaveFlags, pswShowVend, pswVendPage, vpgOn, rcvOn, gatOn, gatMay };`)(...Object.values(ctx));
  return Object.assign(made, { store, touched, drawn, has: (id, cls) => el(id).classes.has(cls) });
}
const ALL_ON = { vendorPageNew: '1', receiverPageNew: '1', gatePage: '1' };

/* ---- the switches ---- */
same('all off until somebody turns them on, on the test website too', ['live', 'test'].map(site => { const a = app({ site }); return [a.vpgOn(), a.rcvOn(), a.gatOn()]; }), [[false, false, false], [false, false, false]]);
same('each has its own name', ['vendorPageNew', 'receiverPageNew', 'gatePage'].map(n => { const a = app({ store: { [n]: '1' } }); return [a.vpgOn(), a.rcvOn(), a.gatOn()]; }), [[true, false, false], [false, true, false], [false, false, true]]);
ok('config/flags turns a switch on for the next page load', (() => { const a = app(); a.pswSaveFlags({ gatePage: true, vendorPageNew: 'yes' }); return a.gatOn() && !a.vpgOn() && !a.rcvOn(); })());
ok('a flag taken away, or no flags at all, turns it off again', (() => { const a = app({ store: { gatePageLast: '1' } }); a.pswSaveFlags({ gatePage: false }); const off = !a.gatOn(); a.pswSaveFlags({ gatePage: true }); a.pswSaveFlags(null); return off && !a.gatOn(); })());
ok('this PC wins over everybody, both ways', !app({ store: { gatePage: '0', gatePageLast: '1' } }).gatOn() && app({ store: { gatePage: '1' } }).gatOn());
ok('a browser that blocks settings keeps the old screen', (() => { const a = app({ blocked: true }); a.pswSaveFlags({ gatePage: true }); return !a.gatOn() && !a.vpgOn(); })());

/* ---- the Vendor tab ---- */
{
  const off = app({ who: 'office' });
  ok('switches off: today\'s screen draws and the page is not touched', off.pswShowVend() === false && off.touched.length === 0 && off.drawn.length === 0);
  const shown = (who, store) => { const a = app({ who, store }); return [a.pswShowVend(), a.drawn, a.has('paneVend', 'vend-new'), a.has('vpgPane', 'hide'), a.has('rcvPane', 'hide')]; };
  same('a printer gets the printer\'s page', shown('printer', ALL_ON), [true, ['vendor'], true, false, true]);
  same('the office gets the receiver\'s page', shown('office', ALL_ON), [true, ['receiver'], true, true, false]);
  same('a printer keeps today\'s screen while only the receiver\'s switch is on', shown('printer', { receiverPageNew: '1' }), [false, [], false, true, true]);
  same('the office keeps today\'s screen while only the printer\'s switch is on', shown('office', { vendorPageNew: '1' }), [false, [], false, true, true]);
  same('an account that may not look as a printer gets neither', shown('staff', ALL_ON), [false, [], false, true, true]);
}

/* ---- the Gate page ---- */
{
  const may = (store, me) => app({ store, me }).gatMay();
  ok('admins and Printed fabric in are offered the Gate', may(ALL_ON, { admin: true, tabs: [] }) && may(ALL_ON, { admin: false, tabs: ['flchl'] }));
  ok('nobody else is', !may(ALL_ON, { admin: false, tabs: ['flwip', 'vend'] }));
  ok('and nobody while it is off', !may({}, { admin: true, tabs: ['flchl'] }));
}

/* ---- the wiring in the app ---- */
ok('sign-in adds the Gate only through gatMay', AUTH.includes("gatMay()) ME.tabs = ME.tabs.concat('gate');"));
ok('the Gate is a factory screen, so no planning data is read for it', /const FACTORY_TABS = \[[^\]]*'gate'\]/.test(AUTH));
ok('sign-in keeps config/flags for the three pages', AUTH.includes('pswSaveFlags(d);'));
ok('the menu link is hidden until sign-in offers it', /<a id="tabGate" class="nav" href="#gate" style="display:none">/.test(HTML));
ok('the menu has one Gate pane', HTML.split('id="paneGate" class="hide"').length === 2);
for (const [what, text] of [['address', '"gate"];'], ['menu map', "gate: 'tabGate' };"], ['pane map', "gate: 'paneGate' };"], ['title', "gate: 'Gate' };"],
  ['draw', "if (which === 'gate') gatRender();"], ['click', "showTab('gate')"], ['Store menu', "'tabAcc', 'tabGate'"]]) ok('the Gate is wired: ' + what, NAV.includes(text));
ok('the Vendor tab hands over before today\'s screen draws anything', /function renderVp\(\) \{\n  if \(typeof pswShowVend === 'function' && pswShowVend\(\)\) return;/.test(PORTAL));
ok('both new panes are inside the Vendor tab, empty and hidden', (() => { const pane = HTML.slice(HTML.indexOf('id="paneVend"'), HTML.indexOf('id="paneVord"'));
  return ['vpgPane', 'rcvPane'].every(id => pane.includes(`<div id="${id}" class="vend-newpane hide"></div>`)); })());
ok('the new page hides everything else in the tab, only while it is on', CSS.includes('#paneVend.vend-new>:not(.vend-newpane){display:none}'));
ok('each page has its own place for styles', ['#vpgPane', '#rcvPane', '#paneGate'].every(id => CSS.includes('page: ' + id + ' ----')));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
