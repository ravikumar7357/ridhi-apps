/* "Download Excel" on three Ads pages and Live vs Last Year, and the ASIN on them (3 Dec 2026, the page kit), over the real files.
 *   node tests/xl-overview-weekly-ppcn-test.js
 * The Ads files in one sandbox (tests/ads-audit-test.js's, page kit first), every other global stubbed; each download is kept
 * (Blob, a link's click) and opened again: unzipped, every XML part parsed, each sheet read back cell by cell.
 * Covers, per page:
 *   Overview (#tXl, 'trends'): Summary (page, brand, window with its dates, the day each source reaches, the filters, the
 *     metrics table's Total / Avg = the KPI card); Periods = the table's periods; Campaign performance = the campaigns of the
 *     filter on screen (all of them, not the first 8); Campaign products start with ASIN; one sheet per Recommendation
 *     suggestion with the rows of its table and a proposed action per row; ASIN links in the suggestions' tables and in an
 *     opened campaign; a click on an ASIN link does not also open Campaign performance.
 *   PPC & Organic (#wXl, 'weekly'): the grid's rows (brand, view, search, parent filter) with ASIN first and every week a
 *     number, totals = the KPI cards; the range report's rows and its TOTAL row; search by ASIN, parent ASIN or child ASIN in
 *     any case; the parent ASIN filter (when the page has its select).
 *   Product Performance ('ppcn', its toolbar's Download Excel): the rows as filtered and sorted (chip, search, parent),
 *     ASIN, parent ASIN and SKU first, totals = the strip; one sheet per recommendation with its proposed action; the ASIN
 *     shown on each row; search by ASIN in any case; the parent ASIN filter in the toolbar.
 *   Live vs Last Year ('yoy', the page kit's button by #yoyRefresh): the day by the hour (24 rows, the hour under way marked,
 *     running totals), the From–To run day by day; Summary totals = the cards (by the same time on a live day), the ad figures
 *     and the run's four figures; one brand alone.
 *   Every file: numbers stored as numbers (typed cells), the Summary's From / To as dates, and well-formed XML. */
const fs = require('fs'), path = require('path');
const { stAccount, ads, trendStore, strip, tick } = require('./ads-audit-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const APP = path.join(__dirname, '..', 'src', 'app');

/* ---------- the download, kept and opened again ---------- */
// The real zip and XML helpers (Listing Content's); the sandbox has none.
const LCS = fs.readFileSync(path.join(APP, 'listing', 'listing-content.js'), 'utf8');
const LC = new Function(LCS.slice(LCS.indexOf('const LC_CRC'), LCS.indexOf('/** One sheet, a bold frozen heading')) + '\nreturn { lcZip, lcXml, lcColName };')();
// Keep every file the page downloads: { files: [{ name, bytes }] }.
function capture(C) {
  const dl = { files: [] };
  let last = null;
  C.lcZip = LC.lcZip;
  C.lcXml = LC.lcXml;
  C.lcColName = LC.lcColName;
  C.Blob = class { constructor(p, o) { this.p = p; this.type = o && o.type; } };
  C.URL = { createObjectURL: b => { last = b; return 'blob:x'; }, revokeObjectURL() {} };
  const mk = C.document.createElement;
  C.document.createElement = tag => {
    if (tag !== 'a') return mk(tag);
    const a = { click() { dl.files.push({ name: a.download, bytes: last.p[0] }); } };
    return a;
  };
  return dl;
}
function unzip(u8) {
  const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let i = 0;
  while (i + 4 <= u8.length && dv.getUint32(i, true) === 0x04034b50) {
    const size = dv.getUint32(i + 18, true), nl = dv.getUint16(i + 26, true), xl = dv.getUint16(i + 28, true);
    const name = Buffer.from(u8.slice(i + 30, i + 30 + nl)).toString();
    out[name] = Buffer.from(u8.slice(i + 30 + nl + xl, i + 30 + nl + xl + size)).toString('utf8');
    i += 30 + nl + xl + size;
  }
  return out;
}
const colIx = s => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const unXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// A sheet's XML → rows of cells { v, s } by column (s: 2 money, 3 percent, 4 whole number, 5 number, 6 date).
function sheetRows(xml) {
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/g)].map(m => {
    const row = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"( t="inlineStr")?(?: s="(\d+)")?>(?:<v>(.*?)<\/v>|<is><t[^>]*>(.*?)<\/t><\/is>)<\/c>/g)) {
      row[colIx(c[1])] = { v: c[2] ? unXml(c[5]) : Number(c[4]), s: Number(c[3] || 0), n: !c[2] };
    }
    return row;
  });
}
// Every tag closed in order, no bare &.
function wellFormed(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>/, '');
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(body)) return 'a bare &';
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z_:][\w:.-]*)([^>]*?)(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return 'closes ' + m[2] + ' out of order'; } else stack.push(m[2]);
  }
  return stack.length ? 'left open: ' + stack.join(',') : '';
}
// A downloaded .xlsx: { names, sheets: { name: rows }, z, bad (the parts that do not parse) }.
function book(bytes) {
  const z = unzip(bytes);
  const names = [...z['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => unXml(m[1]));
  const sheets = {};
  names.forEach((n, i) => { sheets[n] = sheetRows(z[`xl/worksheets/sheet${i + 1}.xml`]); });
  const bad = Object.entries(z).map(([k, v]) => [k, wellFormed(v)]).filter(x => x[1]);
  return { names, sheets, z, bad };
}
const head = rows => rows[0].map(c => (c ? c.v : ''));
const col = (rows, h) => head(rows).indexOf(h);
const cells = (rows, h) => rows.slice(1).map(r => r[col(rows, h)]);
// The Summary as { what: cell }.
const summary = b => Object.fromEntries(b.sheets.Summary.slice(1).map(r => [r[0].v, r[1]]));
const money0 = v => '$' + Math.round(v).toLocaleString('en-US');
/* The catalogue for PPC & Organic and Product Performance: a family (B0PAR00001: a red and a blue runner), a stand-alone
 * listing (napkins) and Cotton Print Club's napkins, in Listing Health; 13 weeks of figures, and every day since 1 Oct — the
 * blue runner halves in the last 7 complete days, the napkins spend $10 a day on ads and sell nothing through them. */
function catalog(C) {
  C.run(`HEALTH = { SP: { rows: [{ asin: 'B0KID00001', sku: 'KID-1', title: 'Runner red', parent: 'B0PAR00001' },
      { asin: 'B0KID00002', sku: 'KID-2', title: 'Runner blue', parent: 'B0PAR00001' }, { asin: 'B0SOLO0001', sku: 'SOLO-1', title: 'Napkins plain' }] },
    CPC: { rows: [{ asin: 'B0CPC00001', sku: 'CPC-1', title: 'Print napkins' }] } };
    W_TITLES = null; PX_LOOK = null; PX_KIND = null;`);
  const weeks = C.run('wWeeksList(13)'), today = C.run('pxToday()');
  const A = { B0KID00001: ['SP', 900], B0KID00002: ['SP', 500], B0SOLO0001: ['SP', 300], B0CPC00001: ['CPC', 200] };
  const rows = {}, days = {};
  Object.entries(A).forEach(([a, [b, base]], j) => {
    const wk = {};
    weeks.forEach((w, i) => { const rev = base + i * 10; wk[w] = { u: Math.round(rev / 20), rev, spend: rev / 5, adSales: rev / 2, clicks: 100 + i, adOrders: 5 + j, sessions: 400 + i * 3 }; });
    rows[a] = { brand: b, weeks: wk };
    const d = {};
    for (let x = '2026-10-01'; x < today; x = new Date(Date.parse(x + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)) {
      const late = x >= '2026-11-23';
      const rev = a === 'B0KID00002' && late ? 50 : base / 5;
      d[x] = a === 'B0SOLO0001' ? { u: 3, rev, spend: 10, adSales: 0, clicks: 20, adOrders: 0 } : { u: Math.round(rev / 20), rev, spend: rev / 5, adSales: rev / 2, clicks: 30, adOrders: 2 };
    }
    days[a] = { days: d };
  });
  C.run(`WEEKLY.weeks = ${JSON.stringify(weeks)}; WEEKLY.rows = ${JSON.stringify(rows)}; WEEKLY.at = '2026-11-30 06:10'; WEEKLY.adAt = '2026-11-30 07:20';
    WDAY = { from: '2026-10-01', at: '2026-11-30 06:15', rows: ${JSON.stringify(days)} };
    PXN = { wk: {}, day: {}, acct: {}, miss: [], cov: { oWk: '2026-01-04', oDay: '2026-10-01', ad: '2026-09-01' }, oAt: '2026-11-30 15:40', run: 1 };
    PX_MEMO = new Map();`);
}
// Download a page's Excel: the file, opened again.
function download(C, dl, page) {
  const n = dl.files.length;
  C.run(`pkExportRun('${page}')`);
  const f = dl.files[n];
  return f ? Object.assign(book(f.bytes), { file: f.name }) : null;
}

// Live vs Last Year's own sandbox: the page kit, the sales dashboard (sdToday, sdPT, sdShift) and live-yoy.js; every other
// global it reaches for at load is a do-nothing stub. now: the clock (ISO).
function yoySandbox(now) {
  const vm = require('vm');
  const SRC = ['core/page-kit.js', 'sales/sales-dashboard.js', 'sales/live-yoy.js'].map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');
  const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
  const miss = [];
  for (let tries = 0; tries < 200; tries++) {
    const els = {};
    const el = id => ({ id, value: '', textContent: '', innerHTML: '', dataset: {}, style: {}, hidden: false, className: '', options: [],
      classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, addEventListener() {}, setAttribute() {}, getAttribute: () => null,
      querySelector: () => null, querySelectorAll: () => [], appendChild() {}, closest: () => null });
    const base = { __now: Date.parse(now), $: id => els[id] || (els[id] = el(id)), console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map,
      Number, String, Object, Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, encodeURIComponent, decodeURIComponent,
      setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, innerWidth: 1200,
      document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: () => el('x'), body: el('body'), visibilityState: 'visible' },
      window: { addEventListener() {} }, navigator: { userAgent: '' }, MutationObserver: function () { this.observe = () => {}; }, ResizeObserver: undefined };
    miss.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(SRC, ctx, { filename: 'yoy.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !miss.includes(m[1])) { miss.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('yoy sandbox: too many missing globals');
}

(async () => {
  /* ================= 1. Overview ================= */
  console.log('== 1. Overview: Summary, Periods, Campaign performance, one sheet per suggestion ==');
  {
    const O = ads();
    O.run('ST.set = null');
    stAccount(O.run('ST'), O.run('STS'), O.run('STA_SET_DEF'));
    // two more campaigns (one spending with no order, one above the ACoS range) and the weekly store, where the dead
    // campaign's product spent more on ads than it sold over four finished weeks (Ad spend above sales)
    O.run(`ST.ag.SP.rows.push({ ag: 'a9', cid: 'c9', a: 'B0DEAD0001', sku: 'DEAD-1', c: 90, sp: 70, s: 0, o: 0, st: 'E' }, { ag: 'a8', cid: 'c8', a: 'B0HIGH0001', sku: 'HIGH-1', c: 400, sp: 300, s: 320, o: 12, st: 'E' });
      ST.ag.SP.names = Object.assign(ST.ag.SP.names || {}, { c9: 'SP - Dead - Auto', c8: 'SP - High - Broad' });
      ST.ent.d.SP.cp = { c9: ['SP - Dead - Auto', 'ENABLED', 20, 'LEGACY_FOR_SALES', 0, 0, 0, 'AUTO', '20250101'], c8: ['SP - High - Broad', 'ENABLED', 30, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', '20250101'] };
      ST.ent.d.SP.ag = { a9: ['c9', 'Dead auto', 0.6, 'ENABLED'], a8: ['c8', 'High broad', 0.9, 'ENABLED'] }; Object.keys(STA_ENTX).forEach(k => delete STA_ENTX[k]);
      WEEKLY.rows = { B0DEAD0001: { brand: 'SP', weeks: { '2026-11-01': { spend: 20, rev: 5 }, '2026-11-08': { spend: 20, rev: 5 }, '2026-11-15': { spend: 20, rev: 0 }, '2026-11-22': { spend: 20, rev: 0 } } } };`);
    trendStore(O, '2026-11-29', '2026-11-28');
    O.run('STM = null; renderTrends(); ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    O.run('ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    const dl = capture(O);
    const B = download(O, dl, 'trends');
    ok('Download Excel writes a file, named for the page, brand and dates', !!B && /^Sellora_AdsOverview_All_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx$/.test(B.file), B && B.file);
    ok('…well formed: unzips, and every XML part parses', B && B.bad.length === 0 && Object.keys(B.z).length >= 6, B && B.bad);
    const found = O.run(`ADSH.list().filter(f => f.st === 'found').sort((p, q) => ({ crit: 0, high: 1, med: 2, low: 3 }[p.sev] - { crit: 0, high: 1, med: 2, low: 3 }[q.sev]) || Math.abs(q.money.v || 0) - Math.abs(p.money.v || 0)).map(f => ({ id: f.id, n: f.ev.rows.length }))`);
    ok('sheets: Summary, Periods, Campaign performance, Campaign products, then one per suggestion in the bar\'s order', B.names.slice(0, 4).join('|') === 'Summary|Periods|Campaign performance|Campaign products'
      && B.names.length === 4 + found.length && found.length >= 3 && found.some(f => f.id === 'lower'), B.names.join('|') + ' / ' + found.map(f => f.id).join(','));
    // --- Summary ---
    const S = summary(B), keys = O.run('tSeries().keys');
    const win = O.run(`(() => { const k = tSeries().keys; return { from: k[0], to: tKeyEnd(k[k.length - 1]) }; })()`);
    ok('Summary: page and brand', S.Page.v === 'Ads Overview' && S.Brand.v === 'All');
    const xd = s => Math.round((Date.parse(s + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
    ok('…the window with its dates: From / To are date cells, the KPI card\'s days', S.From && S.From.s === 6 && S.From.v === xd(win.from) && S.To.s === 6 && S.To.v === xd(win.to)
      && /last 13 weeks, by week/.test(S.Window.v), JSON.stringify([S.From, S.To, S.Window && S.Window.v, win]));
    ok('…the filters as the page has them: brand, period, stretch', /Brand: Both brands/.test(S['Filters applied'].v) && /Period: week/.test(S['Filters applied'].v) && /Stretch: last 13 weeks/.test(S['Filters applied'].v), S['Filters applied'].v);
    ok('…the day each source reaches', /2026-11-30 06:10/.test(S['Data as of · Sales (daily store)'].v) && /2026-08-20 to 2026-11-28/.test(S['Data as of · Ad figures (daily store)'].v));
    const kpi = strip(O.els.tKpis.innerHTML);
    const kSales = (/(\$[\d,]+) Sales/.exec(kpi) || [])[1], kSpend = (/(\$[\d,]+) Ad Spend/.exec(kpi) || [])[1], kAcos = (/([\d.]+%) ACOS/.exec(kpi) || [])[1];
    const tot = k => Object.entries(S).find(([l]) => l.startsWith(k) && l.endsWith('· Total / Avg'));
    ok('…totals = the KPI card: Sales, Ad Spend, ACOS (the metrics table\'s Total / Avg column)', money0(tot('Sales')[1].v) === kSales && money0(tot('Ad Spend')[1].v) === kSpend
      && (tot('ACOS')[1].v * 100).toFixed(1) + '%' === kAcos && tot('Sales')[1].s === 2 && tot('ACOS')[1].s === 3, JSON.stringify([kSales, kSpend, kAcos, tot('Sales'), tot('ACOS')]));
    const thN = (O.els.tTable.innerHTML.match(/<th class="num">/g) || []).length - 1;
    const P = B.sheets.Periods;
    ok('Periods: one row per period of the metrics table, every metric a number', P.length - 1 === keys.length && keys.length === thN
      && cells(P, 'Sales').every(c => c && c.n && c.s === 2) && cells(P, 'Order items').every(c => c && c.n && c.s === 4) && cells(P, 'From').every(c => c && c.s === 6), `${P.length - 1} / ${keys.length} / ${thN}`);
    const sumSales = cells(P, 'Sales').reduce((t, c) => t + c.v, 0);
    ok('…its Sales add up to the Total / Avg', Math.abs(sumSales - tot('Sales')[1].v) < 0.01);
    // --- Campaign performance ---
    const foot = strip(O.els.tCamp.innerHTML), m = /(\d+) of (\d+) campaigns with spend/.exec(foot);
    const CP = B.sheets['Campaign performance'];
    ok('Campaign performance: every campaign of the filter on screen (the screen lists the first of them)', m && CP.length - 1 === Number(m[2]), `${CP.length - 1} / ${m && m[0]}`);
    ok('…Campaign and its state first; spend biggest first; ACoS a percent, spend money', head(CP).slice(0, 4).join('|') === 'Campaign|State|Brand|Campaign ID'
      && cells(CP, 'Spend').every((c, i, a) => c.s === 2 && (!i || a[i - 1].v >= c.v)) && cells(CP, 'ACoS').filter(Boolean).every(c => c.s === 3), head(CP).join('|'));
    const dead = CP.slice(1).find(r => r[0] && r[0].v === 'SP - Dead - Auto');
    ok('…the dead campaign: Enabled (Amazon\'s record), its advertised ASIN, spend 70', dead && dead[col(CP, 'State')].v === 'Enabled' && dead[col(CP, 'Advertised ASINs')].v === 'B0DEAD0001' && dead[col(CP, 'Spend')].v === 70);
    const CPP = B.sheets['Campaign products'];
    ok('Campaign products: ASIN, Parent ASIN, SKU, Title first; every product row has its ASIN', head(CPP).slice(0, 4).join('|') === 'ASIN|Parent ASIN|SKU|Title'
      && CPP.length > 1 && CPP.slice(1).every(r => r[0] && /^B0/.test(r[0].v)), head(CPP).join('|'));
    // --- one sheet per suggestion ---
    const hh = O.els.tHealth.innerHTML;
    const rowsOnScreen = id => (hh.match(new RegExp(`data-adhdr="${id}\\|\\d+"`, 'g')) || []).length;
    const recs = B.names.slice(4);
    ok('one sheet per suggestion: its rows = the rows of its table on screen, each with a proposed action', found.every((f, i) => {
      const R = B.sheets[recs[i]];
      return R && R.length - 1 === f.n && f.n === rowsOnScreen(f.id) && col(R, 'Proposed action') >= 0 && cells(R, 'Proposed action').every(c => c && c.v.length > 10);
    }), found.map((f, i) => `${f.id}:${f.n}/${rowsOnScreen(f.id)}/${B.sheets[recs[i]] ? B.sheets[recs[i]].length - 1 : 'none'}`).join(' '));
    const ixOf = id => found.findIndex(f => f.id === id);
    const pause = B.sheets[recs[ixOf('pause')]], tac = B.sheets[recs[ixOf('tacos')]];
    ok('…Pause campaigns: the campaign, its state, what it advertises, "Pause the campaign…"', !!pause && pause[1][0] && pause[1][0].v === 'SP - Dead - Auto' && pause[1][col(pause, 'State')].v === 'Enabled'
      && pause[1][col(pause, 'Advertised ASINs')].v === 'B0DEAD0001' && /^Pause the campaign/.test(pause[1][col(pause, 'Proposed action')].v) && pause[1][col(pause, 'Spend')].s === 2);
    ok('…Ad spend above sales (a product): ASIN, parent ASIN, SKU first — the ASIN and its SKU; TACoS a percent', !!tac && head(tac).slice(0, 4).join('|') === 'ASIN|Parent ASIN|SKU|Title'
      && tac[1][0].v === 'B0DEAD0001' && tac[1][2].v === 'DEAD-1' && tac[1][col(tac, 'TACoS')].s === 3 && Math.abs(tac[1][col(tac, 'TACoS')].v - 8) < 1e-9 && tac[1][col(tac, 'Above sales')].v === 70,
    tac && JSON.stringify(tac.slice(0, 2).map(r => r.map(c => c && c.v))));
    ok('…Summary: rows per sheet, the suggestions and the money they name', S['Rows · Campaign performance'].v === CP.length - 1 && S['Recommendation · suggestions'].v === found.length
      && S['Money named by the suggestions (every suggestion added up)'].s === 2);
    // --- the ASIN on the page ---
    ok('the ASIN on screen: Ad spend above sales lists it as a link to its Amazon page, with its SKU', /<a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0DEAD0001"/.test(hh) && /DEAD-1/.test(strip(hh.slice(hh.indexOf('data-f="tacos"')))));
    O.run(`ADSX.focus(['SP|c9'], 'test')`);
    ok('…an opened campaign lists each product\'s ASIN as a link', /<a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0DEAD0001"/.test(O.els.tCamp.innerHTML));
    const B2 = download(O, dl, 'trends');
    ok('…narrowed by Recommendation, the file has only those campaigns, and says so', B2.sheets['Campaign performance'].length === 2 && /only the 1 campaigns from test/.test(summary(B2)['Filters applied'].v), summary(B2)['Filters applied'].v);
    const src = fs.readFileSync(path.join(APP, 'ads', 'ads-health.js'), 'utf8');
    ok('a click on an ASIN link in a suggestion\'s table opens Amazon only (not Campaign performance as well)', /if \(e\.target\.closest\('a\[href\]'\)\) return;\r?\n\s*const tr = e\.target\.closest\('tr\[data-k\]'\);/.test(src));
  }

  /* ================= 2. PPC & Organic ================= */
  console.log('== 2. PPC & Organic: the grid, every weekly figure, the range report; search by ASIN; the parent filter ==');
  const W = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
  catalog(W);
  W.run('renderWeekly()');
  {
    const dl = capture(W);
    const html = W.els.wTable.innerHTML, nRows = (html.match(/<tr><td class="frz"/g) || []).length;
    ok('the grid lists each ASIN as a link to its Amazon page', nRows === 4 && /<a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0KID00001"/.test(html), nRows);
    const B = download(W, dl, 'weekly');
    ok('Download Excel writes a file, named for the page and the weeks', !!B && /^Sellora_PPCOrganic_All_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx$/.test(B.file), B && B.file);
    ok('…well formed: unzips, and every XML part parses', B.bad.length === 0, B.bad);
    ok('sheets: Summary, the grid (the view on screen), every weekly figure, the range report', B.names.join('|') === 'Summary|Weekly Total sales|Weekly figures|Range report', B.names.join('|'));
    const G = B.sheets['Weekly Total sales'];
    ok('the grid: the same rows as the screen, biggest sellers first; ASIN, Parent ASIN, SKU, Title first', G.length - 1 === nRows && head(G).slice(0, 4).join('|') === 'ASIN|Parent ASIN|SKU|Title'
      && cells(G, 'Total / Avg').every((c, i, a) => !i || a[i - 1].v >= c.v), head(G).slice(0, 7).join('|'));
    const k1 = G.slice(1).find(r => r[0].v === 'B0KID00001');
    ok('…a child: its parent ASIN and SKU from Listing Health; every week a money cell', k1 && k1[1].v === 'B0PAR00001' && k1[2].v === 'KID-1' && k1.slice(col(G, 'Total / Avg')).every(c => c && c.n && c.s === 2), k1 && k1.slice(0, 6).map(c => c && c.v));
    const weeks = W.run('wWeeksList(13)'), tot1 = weeks.reduce((t, w, i) => t + 900 + i * 10, 0);
    ok('…its Total / Avg = the grid\'s (the sum of its weeks)', k1[col(G, 'Total / Avg')].v === tot1, `${k1[col(G, 'Total / Avg')].v} / ${tot1}`);
    const F = B.sheets['Weekly figures'];
    ok('every weekly figure: one row per row and week, ASIN first, units, sales, ad spend, sessions as numbers', F.length - 1 === nRows * 13 && head(F)[0] === 'ASIN'
      && cells(F, 'Total sales').every(c => c.s === 2) && cells(F, 'Sessions').every(c => c.s === 4) && cells(F, 'Week from').every(c => c.s === 6), F.length);
    const S = summary(B), kp = strip(W.els.wKpis.innerHTML);
    const kSales = (/(\$[\d,]+) Total sales/.exec(kp) || [])[1], kTacos = (/TACoS (\d+%)/.exec(kp) || [])[1];
    const ls = Object.entries(S).find(([l]) => /^Latest week \(.*\) · total sales$/.test(l));
    ok('Summary totals = the card: the latest week\'s sales and TACoS', ls && money0(ls[1].v) === kSales && Math.round(S['Latest week · TACoS'].v * 100) + '%' === kTacos, JSON.stringify([kSales, kTacos, ls && ls[1], S['Latest week · TACoS']]));
    const xd = s => Math.round((Date.parse(s + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
    ok('…the window: the 13 weeks shown, From / To as dates', S.From.s === 6 && S.From.v === xd(weeks[0]) && S.To.v === xd(W.run('sdToday()')) && /the last 13 weeks/.test(S.Window.v), S.Window.v);
    ok('…the filters: brand, view, metric, weeks', /Brand: All · View: Child \(ASIN\) · Metric: Total sales · Weeks: 13/.test(S['Filters applied'].v), S['Filters applied'].v);
    const RR = B.sheets['Range report'], rh = W.els.wRangeTable.innerHTML;
    const rN = (rh.match(/<tr><td class="frz"/g) || []).length, rTot = (/<tr class="subtot"><th class="frz">TOTAL<\/th><th>\d+ ASINs<\/th><th class="num">[\d,]+<\/th><th class="num">(\$[\d,]+)/.exec(rh) || [])[1];
    ok('the range report: its rows, and its TOTAL in the Summary', RR.length - 1 === rN && rN > 0 && money0(S['Range report · TOTAL sales'].v) === rTot && cells(RR, 'ACOS').every(c => c.s === 3), `${RR.length - 1}/${rN} ${rTot}`);
    // --- search by ASIN, any case ---
    const rowsOf = () => W.run('wRows().map(r => r.asin)');
    W.els.wFilter.value = 'b0par00001';
    ok('search: a parent ASIN typed in lower case finds its children (child view)', rowsOf().sort().join(',') === 'B0KID00001,B0KID00002', rowsOf());
    W.els.wFilter.value = 'B0kid00002';
    W.els.wView.value = 'parent';
    ok('…a child ASIN finds its parent (parent view)', rowsOf().join(',') === 'B0PAR00001', rowsOf());
    W.els.wView.value = 'asin';
    W.els.wFilter.value = 'runner';
    ok('…other searches match as before: a word of the title', rowsOf().sort().join(',') === 'B0KID00001,B0KID00002', rowsOf());
    W.els.wFilter.value = 'b0kid';
    ok('…and part of an ASIN', rowsOf().length === 2);
    W.els.wFilter.value = '';
    // --- the parent filter (#wParentF, when the page has it) ---
    W.run('renderWeekly()');
    ok('the parent ASIN filter lists the parents, biggest sellers first', /<option value="">All parent ASINs<\/option><option value="B0PAR00001">B0PAR00001 · 2 ASINs<\/option>/.test(W.els.wParentF.innerHTML), W.els.wParentF.innerHTML.slice(0, 160));
    W.els.wParentF.value = 'B0PAR00001';
    W.run('renderWeekly()');
    const B3 = download(W, dl, 'weekly');
    ok('…picked: the grid, the file and its Summary keep to that parent', (W.els.wTable.innerHTML.match(/<tr><td class="frz"/g) || []).length === 2 && B3.sheets['Weekly Total sales'].length === 3
      && /Parent ASIN: B0PAR00001/.test(summary(B3)['Filters applied'].v), summary(B3)['Filters applied'].v);
    W.els.wParentF.value = '';
    // --- the range report on screen: its sheet first, its dates the window ---
    W.els.wFrom.value = weeks[8];
    W.els.wTo.value = W.run(`sdShift('${weeks[11]}', 6)`);
    W.els.wModeRange.classList.add('on');
    W.run('renderWeekly()');
    const B4 = download(W, dl, 'weekly'), S4 = summary(B4);
    ok('the range report on screen: its sheet first, its dates the window', B4.names[1] === 'Range report' && S4.From.v === xd(weeks[8]) && S4.To.v === xd(W.run(`sdShift('${weeks[11]}', 6)`))
      && /Shown: Range report/.test(S4['Filters applied'].v), B4.names.join('|') + ' ' + S4.Window.v);
  }

  /* ================= 3. Product Performance ================= */
  console.log('== 3. Product Performance: the rows as filtered and sorted, one sheet per recommendation; search by ASIN; the parent filter ==');
  const X = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
  catalog(X);
  X.run(`PX.brand = 'ALL'; PX.level = 'parent'; PX.mode = 'range'; PX.dkey = 'c7'; PX.q = ''; PX.chip = 'all'; PX.par = ''; PX.recOpen = true; pxRender()`);
  {
    const dl = capture(X);
    const pane = () => X.els.panePpcn.innerHTML;
    ok('the toolbar: Download Excel beside Download, and the parent ASIN filter', /data-px="csv">Download<\/button><button type="button" class="ghost pk-xl" id="pxXl" data-pkxl="ppcn">Download Excel<\/button>/.test(pane())
      && /<select id="pxPar"[^>]*><option value="">All parent ASINs<\/option><option value="B0PAR00001">B0PAR00001 · 2 sizes/.test(pane()), (pane().match(/<select id="pxPar".{0,200}/) || [''])[0]);
    ok('each row shows its ASIN as a link to its Amazon page', /<small><a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0PAR00001"/.test(pane()) && /<small><a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0SOLO0001"/.test(pane()));
    const R = X.run('PX.recLast.found.map(f => ({ id: f.id, n: f.n, act: f.act }))');
    ok('…and each recommendation\'s product its ASIN and SKU, beside its picture and name', R.length > 0 && /<\/button><small class="px-dim"> <a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\//.test(pane()), R.map(f => f.id).join(','));
    const B = download(X, dl, 'ppcn');
    ok('Download Excel writes a file, named for the page and the dates', !!B && /^Sellora_ProductPerformance_All_2026-11-23_2026-11-29\.xlsx$/.test(B.file), B && B.file);
    ok('…well formed: unzips, and every XML part parses', B.bad.length === 0, B.bad);
    ok('sheets: Summary, the rows, their sizes, then one per recommendation', B.names.slice(0, 3).join('|') === 'Summary|Products - parents|Sizes of those parents' && B.names.length === 3 + R.length, B.names.join('|'));
    const P = B.sheets['Products - parents'], foot = strip(pane()).match(/(\d+) of (\d+) parents shown/);
    ok('the rows: as many as the table has (its footer), ASIN, Parent ASIN, SKU, Title first', foot && P.length - 1 === Number(foot[2]) && head(P).slice(0, 4).join('|') === 'ASIN|Parent ASIN|SKU|Title', `${P.length - 1} / ${foot && foot[0]}`);
    const par = P.slice(1).find(r => r[0] && r[0].v === 'B0PAR00001');
    ok('…a family: its parent ASIN, its sizes\' SKUs; sales money, ACoS a percent, units a count', par && par[1].v === 'B0PAR00001' && par[2].v === 'KID-1, KID-2'
      && par[col(P, 'Sales')].s === 2 && par[col(P, 'SP ACoS')].s === 3 && par[col(P, 'Units')].s === 4, par && par.slice(0, 4).map(c => c && c.v));
    ok('…in the table\'s sort (Sales, high to low)', cells(P, 'Sales').every((c, i, a) => !i || (a[i - 1] ? a[i - 1].v : 0) >= (c ? c.v : 0)));
    const S = summary(B), st = strip((pane().match(/<div class="px-strip px-strip6">[\s\S]*?<\/div><\/div>/) || [''])[0]);
    const sSales = (/^Sales (\$[\d,]+)/.exec(st) || [])[1], sAcos = (/SP ACoS ([\d.]+%)/.exec(st) || [])[1];
    ok('Summary totals = the strip: Sales and SP ACoS', money0(S.Sales.v) === sSales && (S['SP ACoS'].v * 100).toFixed(1) + '%' === sAcos, JSON.stringify([sSales, sAcos, S.Sales, S['SP ACoS']]));
    ok('…the window (the last 7 complete days) and the filters', S.From.s === 6 && /Last 7 complete days/.test(S.Window.v) && /Brand: Both · Level: Parent · View: Range report/.test(S['Filters applied'].v), S.Window.v + ' | ' + S['Filters applied'].v);
    const recs = B.names.slice(3);
    ok('one sheet per recommendation: its rows, the product columns first, the proposed action', R.every((f, i) => {
      const s = B.sheets[recs[i]];
      return s && s.length - 1 === f.n && head(s)[0] === 'ASIN' && cells(s, 'Proposed action').every(c => c.v === f.act);
    }), R.map((f, i) => `${f.id}:${f.n}/${B.sheets[recs[i]] ? B.sheets[recs[i]].length - 1 : '-'}`).join(' '));
    const ns = R.findIndex(f => f.id === 'nosale'), nsS = ns >= 0 ? B.sheets[recs[ns]] : null;
    ok('…Ad spend, no ad sales: the stand-alone listing, its SKU, its spend as money', !!nsS && nsS[1][0].v === 'B0SOLO0001' && nsS[1][2].v === 'SOLO-1' && nsS[1][col(nsS, 'SP ad spend')].s === 2 && nsS[1][col(nsS, 'SP ad spend')].v === 70,
      nsS && JSON.stringify(nsS.slice(0, 2).map(r => r.map(c => c && c.v))));
    // --- search by ASIN, any case ---
    X.run(`PX.level = 'child'; PX.q = 'b0par00001'; pxRender()`);
    const B2 = download(X, dl, 'ppcn'), P2 = B2.sheets['Products - child ASINs'];
    ok('search: a parent ASIN typed in lower case finds its sizes (child level), on screen and in the file', P2.length === 3 && P2.slice(1).map(r => r[0].v).sort().join(',') === 'B0KID00001,B0KID00002'
      && /Search: b0par00001/.test(summary(B2)['Filters applied'].v), P2.length);
    X.run(`PX.level = 'parent'; PX.q = 'B0kid00002'; pxRender()`);
    ok('…a size\'s ASIN finds its parent (parent level), as before', X.run('pxCtx().found.map(e => e.key).join()') === 'B0PAR00001');
    X.run(`PX.q = 'napkins'; pxRender()`);
    ok('…other searches match as before: a word of the title', X.run('pxCtx().found.map(e => e.key).sort().join()') === 'B0CPC00001,B0SOLO0001', X.run('pxCtx().found.map(e => e.key).join()'));
    // --- the parent filter ---
    X.run(`PX.q = ''; PX.par = 'B0PAR00001'; pxRender()`);
    const B3 = download(X, dl, 'ppcn');
    ok('the parent ASIN filter: one parent on screen and in the file, said in the Summary', X.run('pxCtx().found.length') === 1 && B3.sheets['Products - parents'].length === 2
      && /Parent ASIN: B0PAR00001/.test(summary(B3)['Filters applied'].v));
    X.run(`PX.level = 'child'; pxRender()`);
    ok('…at child level: its sizes', X.run('pxCtx().found.map(e => e.key).sort().join()') === 'B0KID00001,B0KID00002');
    X.run(`PX.level = 'parent'; PX.par = ''; PX.mode = 'cols'; pxRender()`);
    const B4 = download(X, dl, 'ppcn'), C4 = B4.sheets['Products - parents'];
    ok('Columns by date: one column per date range, the metric as money', head(C4).filter(h => /^Sales · \d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}$/.test(h)).length === X.run('pxCtx().cols.length')
      && C4.slice(1).every(r => r[col(C4, head(C4).find(h => /^Sales · /.test(h)))].s === 2), head(C4).join('|'));
  }

  /* ================= 4. Live vs Last Year ================= */
  console.log('\n== 4. Live vs Last Year (\'yoy\'): Hours, Days of the run, Summary = the cards ==');
  {
    const Y = yoySandbox('2026-11-30T20:30:00Z');                   // 12:30 PT on 30 Nov: a live day, half of the 12p hour gone
    const dl = capture(Y);
    ok('no figures yet: nothing to download (the spec is null)', Y.run('yoyXlSpec()') === null);
    const hrs = (n, k) => [...Array(n).keys()].map(h => ({ sales: k * (h + 1), orders: h + 1, units: h + 2 }));
    const ads = { at: '2026-11-30T19:45:00Z', days: { '2026-11-30': { impressions: 5000, clicks: 200, spend: 120, orders: 9, sales: 300 } } };
    const yo = k => ({ day: '2026-11-30', ly: '2025-12-01', lw: '2026-11-23', asOf: '2026-11-30T20:30:00Z', now: hrs(13, 10 * k), last: hrs(24, 8 * k), lastWeek: hrs(24, 9 * k), ads });
    const run = k => ({ dates: ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01'], lyDates: ['2025-11-28', '2025-11-29', '2025-11-30', '2025-12-01', '2025-12-02'],
      now: { '2026-11-27': { sales: 1000 * k, orders: 40, units: 50 }, '2026-11-28': { sales: 800 * k, orders: 30, units: 35 }, '2026-11-29': { sales: 600 * k, orders: 20, units: 25 }, '2026-11-30': { sales: 910 * k, orders: 91, units: 104 } },
      last: { '2025-11-28': { sales: 900 * k, orders: 35, units: 40 }, '2025-11-29': { sales: 700 * k, orders: 28, units: 30 }, '2025-11-30': { sales: 500 * k, orders: 19, units: 22 }, '2025-12-01': { sales: 1200 * k, orders: 50, units: 60 }, '2025-12-02': { sales: 400 * k, orders: 15, units: 17 } } });
    Y.run(`YOY = { SP: ${JSON.stringify(yo(1))}, CPC: ${JSON.stringify(yo(2))} }; YOY_R = { SP: ${JSON.stringify(run(1))}, CPC: ${JSON.stringify(run(2))} };
      YOY_BRAND = 'ALL'; $('yoyMode').value = 'weekday'; $('yoyFrom').value = '2026-11-27'; $('yoyTo').value = '2026-12-01'; $('paneYoy').dataset.view = 'both';`);
    const B = download(Y, dl, 'yoy');
    ok('the file: Summary, Hours, Days of the run; well-formed', !!B && B.names.join('|') === 'Summary|Hours|Days of the run' && !B.bad.length, B && (B.names.join('|') + ' ' + JSON.stringify(B.bad)));
    const H = B.sheets.Hours, S = summary(B);
    ok('Hours: 24 rows, the hour, today\'s sales as money, orders a count', H.length === 25 && H[1][0].v === '12a–1a' && H[13][0].v === '12p–1p' && H[1][col(H, 'Sales')].s === 2 && H[1][col(H, 'Sales')].v === 30
      && H[1][col(H, 'Orders')].s === 4 && H[1][col(H, 'Orders')].v === 2, H.length + ' ' + JSON.stringify(H[1] && H[1].map(c => c && c.v)));
    ok('…hours still to come: no figure for today (empty cells), last year\'s and last week\'s are there', !H[14][col(H, 'Sales')] && H[14][col(H, 'Last year · sales')].v === 24 * 14 && H[14][col(H, 'Last week · sales')].v === 27 * 14);
    ok('…the hour under way: "no, so far" and no change; a finished hour: its change as a percent', H[13][col(H, 'Hour finished')].v === 'no, so far' && !H[13][col(H, 'Change vs last year')]
      && H[1][col(H, 'Change vs last year')].s === 3 && Math.abs(H[1][col(H, 'Change vs last year')].v - 0.25) < 1e-9, JSON.stringify(H[1][col(H, 'Change vs last year')]));
    const todayS = 30 * (13 * 14 / 2), lyS = 24 * (12 * 13 / 2) + 24 * 13 * 0.5;    // 12 whole hours + half of the 13th
    ok('…running totals, as the line chart draws them', H[13][col(H, 'Running total')].v === todayS && !H[14][col(H, 'Running total')] && H[24][col(H, 'Running total · last year')].v === 24 * 300);
    ok('Summary: page, brand, window (the day, to 12:30 PT) and the filters', S.Page.v === 'Live vs Last Year' && S.Brand.v === 'All' && S.From.s === 6 && S.To.s === 6
      && /today to 12:30 PM PT/.test(S.Window.v) && /2025-12-01/.test(S.Window.v) && /Brand: Ridhi \+ CPC · Compared with: same weekday last year · Run: 2026-11-27 to 2026-12-01/.test(S['Filters applied'].v), S.Window.v + ' | ' + S['Filters applied'].v);
    ok('Summary totals: sales, last year by the same time and the change (as yoyRender works them out)', S.Sales.v === todayS && Math.abs(S['Last year, by the same time · sales'].v - lyS) < 1e-9
      && Math.abs(S['vs last year'].v - (todayS / lyS - 1)) < 1e-9 && S['Last year · the whole day'].v === 24 * 300, JSON.stringify([S.Sales, S['Last year, by the same time · sales'], S['vs last year']]));
    ok('…the day\'s ad figures: spend, TACoS, ACoS', S['Ad spend'].v === 240 && Math.abs(S.TACoS.v - 240 / todayS) < 1e-9 && Math.abs(S.ACoS.v - 0.4) < 1e-9);
    const D = B.sheets['Days of the run'];
    ok('Days of the run: every day of the run, as dates; Black Friday marked; a day still to come has no figure', D.length === 6 && D[1][0].s === 6 && D[1][col(D, 'Event')].v === 'Black Friday'
      && D[4][col(D, 'Day finished')].v === 'no, so far' && !D[5][col(D, 'Sales')] && D[5][col(D, 'Last year · sales')].v === 1200, JSON.stringify(D.map(r => r.map(c => c && c.v))));
    ok('…the run\'s figures: the three finished days against the same days last year', S['Run · this year, 3 days done · sales'].v === 7200 && S['Run · last year, the same days · sales'].v === 6300
      && Math.abs(S['Run · change'].v - (7200 / 6300 - 1)) < 1e-9 && S['Run · last year, all 5 days · sales'].v === 11100, JSON.stringify(Object.keys(S).filter(k => /^Run/.test(k))));
    let shown = '';
    try { Y.run('yoyBars = () => {}; yoyRenderRange()'); shown = [Y.run("$('yoyRsNow').textContent"), Y.run("$('yoyRsLy').textContent"), Y.run("$('yoyRsChg').textContent"), Y.run("$('yoyRsLyAll').textContent")].join(' '); } catch (e) { shown = 'yoyRenderRange: ' + e.message; }
    ok('…the same as the run\'s four boxes on screen', shown === [money0(S['Run · this year, 3 days done · sales'].v), money0(S['Run · last year, the same days · sales'].v),
      '+' + Math.round(S['Run · change'].v * 100) + '%', money0(S['Run · last year, all 5 days · sales'].v)].join(' '), shown);
    Y.run(`YOY_BRAND = 'CPC'`);
    const B2 = download(Y, dl, 'yoy'), S2 = summary(B2);
    ok('one brand: CPC\'s figures only, said in the Summary and the file name', S2.Brand.v === 'CPC' && S2.Sales.v === todayS * 2 / 3 && /_CPC_/.test(B2.file), B2.file);
  }

  /* ================= Stage 4 ================= */
  console.log('== Stage 4: Overview and Product Performance: window and scope, small terms, why out-of-stock spend differs from Inventory Guard ==');
  {
    const O = ads();
    O.run('ST.set = null');
    stAccount(O.run('ST'), O.run('STS'), O.run('STA_SET_DEF'));
    O.run(`ST.ag.SP.rows.push({ ag: 'a9', cid: 'c9', a: 'B0DEAD0001', sku: 'DEAD-1', c: 90, sp: 70, s: 0, o: 0, st: 'E' });`);
    trendStore(O, '2026-11-29', '2026-11-28');
    O.run(`CP.loaded = true; CP.stock = { SP: { 'DEAD-1': 0 } }; CP.stockAt = {};`);   // DEAD-1 is out of FBA stock and its ad still spends
    O.run('STM = null; renderTrends(); ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    O.run('ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    const sk = O.els.tStake.innerHTML, F = O.run('ADS_FIG.v');
    ok('Overview: Money at stake says its window and scope ("settled 14 Oct–12 Nov · both brands"), the same days as Search Term Analysis',
      /Money at stake<span class="pk-scope"> · settled 14 Oct–12 Nov · both brands<\/span>/.test(sk) && F.from === '2026-10-14' && F.to === '2026-11-12', (/Money at stake.{0,120}/.exec(sk) || [''])[0]);
    ok(`…and "+ $100 in small terms not judged yet" (Search Term Analysis's small terms: $${F.small})`, F.small === 100 && /<small class="adt-sk-small"[^>]*>\+ \$100 in small terms not judged yet<\/small>/.test(sk));
    ok('…the "Data as of" bar says it beside Money at stake', /<b class="ads-asof-stake">\$121<\/b> <span class="ads-asof-small"[^>]*>\+ \$100 in small terms not judged yet<\/span>/.test(O.els.tAsOf.innerHTML));
    const f = O.run('(() => { const f = ADSH.list().find(f => f.id === "oosSpend"); return f && { st: f.st, v: f.money.v }; })()');
    ok('Out of stock, still spending: its chip has an "i"; the figure the "i" explains = the suggestion\'s ($70, 1 SKU)', !!f && f.st === 'found' && f.v === 70
      && JSON.stringify(O.run('ADS_OOS_FIG')) === JSON.stringify({ v: 70, n: 1, brands: ['SP', 'CPC'] })
      && /data-f="oosSpend"[^>]*><span>Out of stock, still spending<\/span><b>\$70<\/b><span class="pk-why"[^>]*data-pkwhy="ov-oos"/.test(sk), f);
    const why = strip(O.run('PK_WHY["ov-oos"]()'));
    ok('…its answer: the Overview\'s $70 (1 SKU, both brands); Inventory Guard "not worked out yet" until it is opened', why.includes('Overview · Out of stock, still spending $70 (1 SKU, both brands)')
      && why.includes('Inventory Guard · Spend at risk, 7 days not worked out yet: open Inventory Guard'), why.slice(0, 300));
    ok('Money burned: its window and brands', /Money burned<span class="pk-scope"> · [^<]+ · both brands<\/span>/.test(O.els.tHealth.innerHTML));
  }
  {
    const X = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
    catalog(X);
    X.run(`PX.brand = 'ALL'; PX.level = 'parent'; PX.mode = 'range'; PX.dkey = 'c7'; PX.q = ''; PX.chip = 'all'; PX.par = ''; PX.recOpen = true; pxRender()`);
    const pl = X.run('[PX.recLast.plan.lo, PX.recLast.plan.hi]');
    ok('Product Performance: Money at stake says its days and brands ("calendar 23 Nov–29 Nov · both brands", the recommendations\' week)', pl.join() === '2026-11-23,2026-11-29'
      && /Money at stake<span class="pk-scope"> · calendar 23 Nov–29 Nov · both brands<\/span><\/div><b>\$70<\/b>/.test(X.els.panePpcn.innerHTML), pl);
  }
  console.log('== Stage 4: Live vs Last Year and PPC & Organic: window and scope after the money labels ==');
  {
    const W = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
    catalog(W);
    W.run('renderWeekly()');
    const lbl = [...W.els.wKpis.innerHTML.matchAll(/<div class="l">([\s\S]*?)<\/div>/g)].map(m => m[1]);
    ok('PPC & Organic: Total sales and Ad spend say the latest week\'s days so far and the brands (a running week, 1 day in: "calendar 29 Nov")',
      lbl[0] === 'Total sales<span class="pk-scope"> · calendar 29 Nov · both brands</span>' && lbl[1] === 'Ad spend<span class="pk-scope"> · calendar 29 Nov · both brands</span>'
      && lbl[2] === 'Organic share' && lbl[3] === 'Sessions', lbl);
    const Y = yoySandbox('2026-11-30T20:30:00Z');
    const hrs = (n, k) => [...Array(n).keys()].map(h => ({ sales: k * (h + 1), orders: h + 1, units: h + 2 }));
    const adz = { at: '2026-11-30T19:45:00Z', days: { '2026-11-30': { impressions: 5000, clicks: 200, spend: 120, orders: 9, sales: 300 } } };
    const yo = k => ({ day: '2026-11-30', ly: '2025-12-01', lw: '2026-11-23', asOf: '2026-11-30T20:30:00Z', now: hrs(13, 10 * k), last: hrs(24, 8 * k), lastWeek: hrs(24, 9 * k), ads: adz });
    Y.run(`YOY = { SP: ${JSON.stringify(yo(1))}, CPC: ${JSON.stringify(yo(2))} }; YOY_BRAND = 'ALL'; $('yoyMode').value = 'weekday'; $('paneYoy').dataset.view = 'both'; yoyBars = () => {}; yoyLines = () => {};
      $('yoyMetaSpend').closest = () => ({});`);   // its card, so the Shopify & Meta part goes on to the Total cards
    try { Y.run('yoyRender()'); } catch (e) { /* the sandbox's DOM stops it after the cards; the cards are what is checked */ }
    const L = id => Y.run(`$('${id}').innerHTML`);
    ok('…the Total cards (Amazon + Shopify) too: "Sales today" and "Ad spend · TACoS", "to 12:30 PM PT · both brands"',
      L('yoyAllSalesLbl') === '<span>Sales today<span class="pk-scope"> · to 12:30 PM PT · both brands</span></span>'
      && L('yoyAllSpendLbl') === '<span>Ad spend · TACoS<span class="pk-scope"> · to 12:30 PM PT · both brands</span></span>', [L('yoyAllSalesLbl'), L('yoyAllSpendLbl')]);
    ok('Live vs Last Year, a live day: "Sales today · to 12:30 PM PT · both brands", the ad cards "today · both brands", Pace "whole day"',
      L('yoyTodayLbl') === '<span>Sales today<span class="pk-scope"> · to 12:30 PM PT · both brands</span></span>'
      && L('yoyAdSpendLbl') === '<span>Ad spend<span class="pk-scope"> · today · both brands</span></span>' && L('yoyAdSalesLbl') === '<span>Ad sales<span class="pk-scope"> · today · both brands</span></span>'
      && L('yoyPaceLbl') === '<span>Pace for the day<span class="pk-scope"> · whole day · both brands</span></span>', [L('yoyTodayLbl'), L('yoyAdSpendLbl'), L('yoyPaceLbl')]);
    ok('…the figures under them unchanged', Y.run(`$('yoyToday').textContent`) === money0(30 * 13 * 14 / 2) && Y.run(`$('yoyAdSpend').textContent`) === '$240', Y.run(`$('yoyToday').textContent`));
    ok('…the period and trend cards\' tag: the calendar days and the brand on view', Y.run(`YOY_BRAND = 'CPC'; yoyScope('2026-11-27', '2026-12-01')`) === '<span class="pk-scope"> · calendar 27 Nov–1 Dec · CPC</span>'
      && Y.run(`YOY_BRAND = 'ALL'; yoyLbl('This week sales', yoyScope('2026-11-29', '2026-11-30'))`) === '<span>This week sales<span class="pk-scope"> · calendar 29 Nov–30 Nov · both brands</span></span>');
  }  console.log('== Stage 5: Overview — one date range (the Ads pages\' seven, with their days), one period control; Product Performance: brand in one place; PPC & Organic: Fetch off the screen ==');
  {
    const O = ads();
    O.run('ST.set = null');
    stAccount(O.run('ST'), O.run('STS'), O.run('STA_SET_DEF'));
    trendStore(O, '2026-11-29', '2026-11-28');
    O.run(`globalThis.__ss = new Map(); globalThis.sessionStorage = { getItem: k => (__ss.has(k) ? __ss.get(k) : null), setItem: (k, v) => __ss.set(k, String(v)) };`);
    O.run('STM = null; renderTrends(); ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    const seg = O.els.tRangeSeg.innerHTML;
    ok('the range row: the seven ranges in order, each a chip with its own days (or off, saying why)', (seg.match(/<button/g) || []).length === 7
      && ['Yesterday', '7 days', '14 days', '30 days', '60 days', 'Last full week', '13 weeks'].every((t, i, a) => i === 0 || seg.indexOf('>' + t) > seg.indexOf('>' + a[i - 1])) && /data-trange="7"[^>]*>7 days<small class="pk-chipd">calendar /.test(seg), seg.slice(0, 300));
    O.run(`tRangePick('13w')`);
    ok('…"13 weeks" picked: the period is Week, the stretch 13, and it is the visit\'s range for the other Ads pages', O.run('T_GRAN') === 'week' && String(O.els.tSpan.value) === '13' && O.run('pkRangeGet()') === '13w' && O.run('tRangeKey()') === '13w');
    O.run(`tRangePick('7')`);
    ok('…"7 days": Day, 7', O.run('T_GRAN') === 'day' && String(O.els.tSpan.value) === '7' && O.run('pkRangeGet()') === '7');
    O.run(`sessionStorage.setItem('sellora.adsRange', '30'); pkRangeAdopt(tRangeKey(), k => k in T_RANGE, tRangeApply);`);
    ok('…opening on "30 days" picked on another Ads page: the Overview follows', O.run('T_GRAN') === 'day' && String(O.els.tSpan.value) === '30');
    ok('one Day / Week / Month / Quarter control: the charts\' own period buttons are off (T_CH_OWN false)', /const T_CH_OWN = false;/.test(fs.readFileSync(path.join(APP, 'ads', 'ads-charts.js'), 'utf8')) && /\$\{T_CH_OWN \? ctlHtml\(id\) : ''\}/.test(fs.readFileSync(path.join(APP, 'ads', 'ads-charts.js'), 'utf8')));
    const page = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8');
    ok('PPC & Organic: the Fetch dropdown off the screen (kept, hidden: wScope)', /<select id="wScope" class="hide"/.test(page) && /id="tRangeSeg"/.test(page));
  }
  {
    const X = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
    catalog(X);
    X.run(`PX.brand = 'ALL'; PX.level = 'parent'; PX.mode = 'range'; PX.dkey = 'c7'; PX.q = ''; PX.chip = 'all'; PX.par = ''; pxRender()`);
    const h = X.els.panePpcn.innerHTML, cards = (/<div class="px-bcards"[\s\S]*?<\/div><\/div><\/div>/.exec(h) || [''])[0];
    ok('Product Performance: the brand cards only show (no buttons): the brand is picked in the bar alone', /class="px-bcard px-bc-ro/.test(h) && !/<button[^>]*px-bcard/.test(h) && /aria-current="true"/.test(h), cards.slice(0, 300));
  }  console.log('== Stage 6: one page layout — Overview, Product Performance, Live vs Last Year, PPC & Organic ==');
  {
    // The order of each pane's blocks in index.html: Header · Data line · Controls · … · Footer.
    const page = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const kids = pane => {
      const at = page.indexOf(`id="${pane}"`), re = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g;
      re.lastIndex = page.lastIndexOf('<', at);
      const out = []; let depth = 0, m;
      while ((m = re.exec(page))) {
        const t = m[2].toLowerCase();
        if (['input', 'br', 'img', 'hr'].includes(t) || m[4]) continue;
        if (m[1]) { depth--; if (depth === 0) break; continue; }
        if (depth === 1) out.push(((/\bid="([^"]+)"/.exec(m[3]) || [])[1] ? '#' + /\bid="([^"]+)"/.exec(m[3])[1] : '') + ((/\bclass="([^"]+)"/.exec(m[3]) || [])[1] ? '.' + /\bclass="([^"]+)"/.exec(m[3])[1].split(/\s+/).join('.') : '')
          + ((/data-pk(head|foot)="([^"]+)"/.exec(m[3]) || [])[0] ? '[' + /data-pk(head|foot)="([^"]+)"/.exec(m[3])[0] + ']' : ''));
        depth++;
      }
      return out;
    };
    const T = kids('paneTrends'), Y = kids('paneYoy'), W = kids('paneWeekly');
    ok('Overview: Header · Data line · Controls (sticky) · tiles · suggestions · charts · the table · Footer', /data-pkhead="trends"/.test(T[0]) && T[1] === '#tAsOf.ads-asofs' && /pk-controls/.test(T[2])
      && T.indexOf('#tKpis.kpis') < T.indexOf('#tHealth.card.adh.hide') && T.indexOf('#tHealth.card.adh.hide') < T.indexOf('#tCharts.adx-charts.hide') && T.indexOf('#tCharts.adx-charts.hide') < T.indexOf('#tPerf.card.adx-fold')
      && /data-pkfoot="trends"/.test(T[T.length - 1]), T.join(' '));
    ok('Live vs Last Year: Header · Data line · Controls (the bar, sticky) · the sections · Footer', /data-pkhead="yoy"/.test(Y[0]) && Y[1] === '#yoyDataLine' && /pk-controls/.test(Y[2]) && Y.some(x => /data-pkfoot="yoy"/.test(x)), Y.join(' '));
    ok('PPC & Organic: Header · Data line · Controls (the mode row joined the bar) · tiles · warnings and alerts · the tables · the log · Footer', /data-pkhead="weekly"/.test(W[0]) && W[1] === '#wAsOf.ads-asofs' && /pk-controls/.test(W[2]) && W[3] === '#wKpis.kpis'
      && W.indexOf('#wCheckBanner.card.hide') > 3 && W.indexOf('#wUnassigned.card.hide') < W.indexOf('#wGridCard.card.xlwrap') && /data-pkfoot="weekly"/.test(W[W.length - 1])
      && /id="wModeGrid"/.test(page.slice(page.indexOf('class="card pk-controls"', page.indexOf('id="paneWeekly"')), page.indexOf('id="wKpis"'))), W.join(' '));
    const al = page.indexOf('id="wAlerts"'), gc = page.indexOf('id="wGridCard"');
    ok('…the Alerts (what moved against you) above the week table: Do this first', al > 0 && al < gc);
    ok('…every id kept (wScope, wMsg, wModeGrid, wModeRange, wFrom, wTo, wRangeNote, wCheckBanner, wUnassigned, wAlerts, wLog)', ['wScope', 'wMsg', 'wModeGrid', 'wModeRange', 'wFrom', 'wTo', 'wRangeNote', 'wCheckBanner', 'wUnassigned', 'wAlerts', 'wLog'].every(id => (page.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
  }
  {
    const X = ads({ vals: { wBrand: 'ALL', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
    catalog(X);
    X.run(`PX.brand = 'ALL'; PX.level = 'parent'; PX.mode = 'range'; PX.dkey = 'c7'; PX.q = ''; PX.chip = 'all'; PX.par = ''; pxRender()`);
    const h = X.els.panePpcn.innerHTML;
    ok('Product Performance: the header first (title, its question, How Sellora decides)', /^<div class="px-main"><div class="pk-head"><div class="pk-hdr">[\s\S]*Product Performance<\/h2><p class="pk-q">Which products are weak or growing\?<\/p>[\s\S]*data-pkhow="ppcn"/.test(h), h.slice(0, 300));
    const ia = h.indexOf('id="pxAsOf"'), it = h.indexOf('px-toolbar'), ie = h.indexOf('<section class="px-end"'), itb = h.lastIndexOf('<div class="px-card px-flush">'), ift = h.indexOf('<div class="pk-foot">');
    ok('…then the data line, the controls, …, Trends & what moved (analysis) above the table, the footer last', ia > 0 && ia < it && (ie < 0 || ie < itb) && itb > it && ift > itb, [ia, it, ie, itb, ift].join());
    const W = ads({ vals: { wBrand: 'SP', wView: 'asin', wMetric: 'sales', wWeeks: '13', wFilter: '' } });
    catalog(W);
    W.run('renderWeekly()');
    ok('PPC & Organic: its data line is the Ads pages\' "Data as of" bar, for the brand picked', /class="ads-asof/.test(W.els.wAsOf.innerHTML) && (W.run(`ADS_ASOF.bars.get('wAsOf').brands`) || []).join() === 'SP');
    ok('the shared bar: a dot per source (red when late)', /<span class="ads-asof-i[^"]*"><i class="pk-dot" aria-hidden="true"><\/i><b>/.test(fs.readFileSync(path.join(APP, 'ads', 'ads-numbers.js'), 'utf8').replace(/\$\{[^}]*\}/g, '')) || /ads-asof-i\$\{sl \|\| al \? ' is-late' : ''\}"><i class="pk-dot" aria-hidden="true"><\/i>/.test(fs.readFileSync(path.join(APP, 'ads', 'ads-numbers.js'), 'utf8')));
  }
  {
    const Y = yoySandbox('2026-11-30T20:30:00Z');
    const hrs = (n, k) => [...Array(n).keys()].map(h => ({ sales: k * (h + 1), orders: h + 1, units: h + 2 }));
    const adz = { at: '2026-11-30T19:45:00Z', days: { '2026-11-30': { impressions: 5000, clicks: 200, spend: 120, orders: 9, sales: 300 } } };
    const yo = k => ({ day: '2026-11-30', ly: '2025-12-01', lw: '2026-11-23', asOf: '2026-11-30T20:30:00Z', now: hrs(13, 10 * k), last: hrs(24, 8 * k), lastWeek: hrs(24, 9 * k), ads: adz });
    Y.run(`YOY = { SP: ${JSON.stringify(yo(1))}, CPC: ${JSON.stringify(yo(2))} }; YOY_BRAND = 'ALL'; $('yoyMode').value = 'weekday'; $('paneYoy').dataset.view = 'both'; yoyBars = () => {}; yoyLines = () => {};`);
    try { Y.run('yoyRender()'); } catch (e) { /* stops after the cards in this sandbox */ }
    const d = Y.run(`$('yoyDataLine').innerHTML`);
    ok('Live vs Last Year: the data line — Amazon orders to 12:30 PM PT, the ad report asked 11:45 AM PT, each with its dot', /pk-dline/.test(d) && /<i class="pk-dot" aria-hidden="true"><\/i>Amazon orders <b>to 12:30 PM PT<\/b>/.test(d) && /Ad report <b>asked 11:45 AM PT<\/b>/.test(d) && !/is-old/.test(d), d);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
