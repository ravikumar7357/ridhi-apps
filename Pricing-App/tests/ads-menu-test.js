/* THE ADVERTISING MENU (1 Dec 2026): grouped like the Listing menu — numbered columns 1 · Results, 2 · Optimise, 3 · Plan,
 * 4 · Records, an icon per screen, lines between the groups — on the same rules (styles.css "THE LISTING DROP-DOWN",
 * :is(#secListing,#secSales,#secAds)), opening under its own button like Sales (nav.js NAV_FIT).
 *   node tests/ads-menu-test.js
 * Covers: the groups in this order with their screens; every Advertising tab still in the menu once, with its id, address
 * (TABS), title and right unchanged; a screen the account may not open hidden, a group with none left hidden and the numbers
 * counting only the groups on show; each screen's icon; the narrow-screen and keyboard behaviour shared with Listing. */
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
const nav = fs.readFileSync(path.join(ROOT, 'src', 'app', 'core', 'nav.js'), 'utf8');

const sec = (html.match(/<div class="navsec" id="secAds">([^]*?)\r\n    <\/div><\/div>/) || ['', ''])[1];
const cols = [...sec.matchAll(/<div class="navcol"><div class="navcol-h num">([^<]+)<\/div>([^]*?)<\/div>(?=\r?\n|$)/g)]
  .map(m => ({ h: m[1], tabs: [...m[2].matchAll(/<button id="tab(\w+)" class="nav">([^<]+)<\/button>/g)].map(x => [x[1], x[2]]) }));
console.log('== the groups ==');
ok('four groups in this order: Results · Optimise · Plan · Records (numbered by the browser, class "num")', cols.map(c => c.h).join() === 'Results,Optimise,Plan,Records', cols.map(c => c.h));
ok('1 · Results: Overview, PPC & Organic, Product Performance, Live vs Last Year', JSON.stringify(cols[0].tabs) === JSON.stringify([['Trends', 'Overview'], ['Weekly', 'PPC &amp; Organic'], ['Ppcn', 'Product Performance'], ['Yoy', 'Live vs Last Year']]), cols[0].tabs);
ok('2 · Optimise: Search Term Analysis, N-Gram Analysis, Placement, Dayparting', cols[1].tabs.map(t => t[1]).join() === 'Search Term Analysis,N-Gram Analysis,Placement,Dayparting');
ok('3 · Plan: Inventory Guard (2 Dec 2026), then Deal Calendar · 4 · Records: PPC History', cols[2].tabs.map(t => t[1]).join() === 'Inventory Guard,Deal Calendar' && cols[3].tabs.map(t => t[1]).join() === 'PPC History');

console.log('== every Advertising tab still there, unchanged ==');
const dataTabs = (/data-grp="ads" data-tabs="([^"]+)"/.exec(html) || [])[1].split(',');
const cap = t => t[0].toUpperCase() + t.slice(1);
const inMenu = cols.flatMap(c => c.tabs.map(t => t[0]));
ok('the group owns the same ten tabs plus Inventory Guard (data-tabs)', dataTabs.join() === 'trends,weekly,ppcn,yoy,st,ngram,plc,daypart,ppch,deals,invguard', dataTabs);
ok('each of them in the menu exactly once, under its own id', dataTabs.every(t => inMenu.filter(x => x === cap(t)).length === 1) && inMenu.length === dataTabs.length
  && dataTabs.every(t => (html.match(new RegExp(`id="tab${cap(t)}"`, 'g')) || []).length === 1), inMenu);
const TABS = new Function(nav.slice(nav.indexOf('const TABS'), nav.indexOf(';', nav.indexOf('const TABS')) + 1) + '\nreturn TABS;')();
const title = new Function(nav.slice(nav.indexOf('const TAB_TITLE'), nav.indexOf('};', nav.indexOf('const TAB_TITLE')) + 2) + '\nreturn TAB_TITLE;')();
const inherit = new Function(nav.slice(nav.indexOf('const TAB_INHERIT'), nav.indexOf(';', nav.indexOf('const TAB_INHERIT')) + 1) + '\nreturn TAB_INHERIT;')();
ok('every one still a screen with its address and title (TABS, TAB_TITLE)', dataTabs.every(t => TABS.includes(t) && title[t]), dataTabs.filter(t => !TABS.includes(t) || !title[t]));
ok('…and its right as before (Product Performance with PPC & Organic; N-Gram, Dayparting, PPC History with Search Term Analysis)',
  inherit.ppcn === 'weekly' && inherit.invguard === 'st' && inherit.ngram === 'st' && inherit.daypart === 'st' && inherit.ppch === 'st' && JSON.stringify(inherit.yoy) === '["weekly","sales"]' && !inherit.trends && !inherit.st && !inherit.deals);

console.log('== hidden screens and empty groups ==');
// What the browser shows: a screen the account cannot open is hidden (applyPerms), a group with none left is hidden by the shared
// rule, and the "num" counter counts only the groups on show.
const allowedFor = tabs => t => [].concat(inherit[t] || t).some(x => tabs.includes(x));
const shown = tabs => cols.map(c => ({ h: c.h, tabs: c.tabs.filter(([id]) => allowedFor(tabs)(id[0].toLowerCase() + id.slice(1))) })).filter(c => c.tabs.length).map((c, i) => `${i + 1} · ${c.h}`);
ok('an account with Search Term Analysis only: 1 · Optimise, 2 · Plan (Inventory Guard comes with it), 3 · Records (Results hidden, the numbers never skip)', shown(['st']).join() === '1 · Optimise,2 · Plan,3 · Records', shown(['st']));
ok('an account with the Deal Calendar only: 1 · Plan', shown(['deals']).join() === '1 · Plan');
ok('the shared rule hides a group with no screen on show, and numbers only the groups on show', css.includes(':is(#secListing,#secSales,#secAds) .navcol:not(:has(> .nav:not(.hide))){display:none}')
  && css.includes(':is(#secListing,#secSales,#secAds) .navcol-h.num::before{content:counter(navcol) " · "}') && css.includes(':is(#secListing,#secSales,#secAds) .navcol{counter-increment:navcol}'));
ok('no screen allowed at all: the whole Advertising heading goes (syncNavGroups reads data-tabs, unchanged)', /const dead = !g\.tabs\.some\(/.test(nav));

console.log('== the look and behaviour of the Listing menu ==');
const icon = id => new RegExp(`#tab${id}\\{--ic:url\\("data:image/svg\\+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2'`).test(css);
ok('an icon for every Advertising screen, in the Listing icons\' form (24 × 24 line icons)', inMenu.every(icon), inMenu.filter(id => !icon(id)));
ok('the icon, the columns and the lines between them: the Listing rules, now with #secAds', [':is(#secListing,#secSales,#secAds) .nav::before{', ':is(#secListing,#secSales,#secAds).open{display:grid;grid-auto-flow:column',
  ':is(#secListing,#secSales,#secAds) .navcol:has(> .nav:not(.hide)) ~ .navcol{border-left:1px solid var(--line)}'].every(k => css.includes(k)));
ok('narrow screens: the plain list, headings hidden, as Listing', css.includes('@media (max-width:860px){ :is(#secListing,#secSales,#secAds) .navcol-h{display:none} }'));
ok('opens under its own button, like Sales (NAV_FIT, --nav-left)', /const NAV_FIT = \['secSales', 'secAds'\];/.test(nav) && css.includes(':is(#secSales,#secAds).open{left:var(--nav-left,0px)}'));
ok('keyboard: every item is a real button (Tab reaches it; Escape closes the menu, as for every group)', !/<(a|div) [^>]*class="nav"/.test(sec) && /e\.key === 'Escape'\) NAV_GROUPS\.forEach/.test(nav));
ok('nothing else in the menu bar changed: Listing still 4 columns with its own numbers, Sales 4', (html.match(/<div class="navcol"><div class="navcol-h">\d · /g) || []).length === 4
  && ((html.match(/<div class="navsec" id="secSales">([^]*?)\r\n    <\/div><\/div>/) || ['', ''])[1].match(/class="navcol"/g) || []).length === 4);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
