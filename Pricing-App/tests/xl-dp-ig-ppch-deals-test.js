/* "Download Excel" on Dayparting, Inventory Guard, PPC History and the Deal Calendar, and the ASIN on them (3 Dec 2026, the
 * page kit), over the real files.
 *   node tests/xl-dp-ig-ppch-deals-test.js
 * The sandboxes are the pages' own tests' (tests/daypart-test.js, tests/inv-guard-test.js, tests/ppc-history-test.js); the
 * Deal Calendar has its own here (page kit, sales dashboard, ads numbers and the four calendar files). Each download is kept
 * (Blob, a link's click) and opened again: unzipped, every XML part parsed, each sheet read back cell by cell.
 * Covers, per page:
 *   Dayparting ('daypart'): one sheet per card (Hours, Campaigns, Hourly proposal, Schedule rules); the 168 hours; the
 *     proposal = the box; totals = the boxes; the Summary's window = the period's dates, its filters; demo data: DEMO in the
 *     file name and the Summary.
 *   Inventory Guard ('invguard'): one sheet per card on show (items = the card's count, each row its proposed action and now →
 *     after), then Next 14 days and Products (= the table on screen, in its order); product rows start with ASIN; totals = the
 *     boxes; the Summary's window and filters; search by ASIN or parent ASIN in any case (other searches as before); the
 *     parent ASIN filter; demo data: DEMO in the name.
 *   PPC History ('ppch'): By change and Every step (the view on screen first) = the rows on screen; ASIN columns where the
 *     product is known (a stock change, an ASIN target) and the parent; bids and placements as numbers; totals = the strip;
 *     search by ASIN, parent ASIN or an ASIN advertised in the ad group (other searches as before); the ASIN on screen.
 *   Deal Calendar ('deals'): each mode (Planner, Completed, HDA, Events) = its table, all rows; parent rows' ASIN = the parent;
 *     totals = the mode's summary card; window dates; filters; a child ASIN typed finds its parent's rows (other searches as
 *     before); the parent ASIN linked on screen, and a click on the link does not open the deal box.
 *   Every file: numbers stored as numbers (typed cells), the Summary's From / To as dates, and well-formed XML. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DPT = require('./daypart-test.js'), IGT = require('./inv-guard-test.js'), PHT = require('./ppc-history-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const APP = path.join(__dirname, '..', 'src', 'app');
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

/* ---------- the download, kept and opened again ---------- */
// The real zip and XML helpers (Listing Content's); the sandboxes have none.
const LCS = fs.readFileSync(path.join(APP, 'listing', 'listing-content.js'), 'utf8');
const LC = new Function(LCS.slice(LCS.indexOf('const LC_CRC'), LCS.indexOf('/** One sheet, a bold frozen heading')) + '\nreturn { lcZip, lcXml, lcColName };')();
// The globals a download needs, keeping every file in dl.files: [{ name, bytes }].
function dlGlobals(dl, doc) {
  let last = null;
  return { lcZip: LC.lcZip, lcXml: LC.lcXml, lcColName: LC.lcColName,
    Blob: class { constructor(p, o) { this.p = p; this.type = o && o.type; } },
    URL: { createObjectURL: b => { last = b; return 'blob:x'; }, revokeObjectURL() {} },
    document: Object.assign({}, doc || { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null }, {
      createElement: () => { const a = { click() { dl.files.push({ name: a.download, bytes: last.p[0] }); } }; return a; } }) };
}
function capture(C) {
  const dl = { files: [] };
  Object.assign(C, dlGlobals(dl, C.document));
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
// A sheet's XML → rows of cells { v, s, n } by column (s: 2 money, 3 percent, 4 whole number, 5 number, 6 date; n: a number).
function sheetRows(xml) {
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/g)].map(m => {
    const row = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"( t="inlineStr")?(?: s="(\d+)")?>(?:<v>(.*?)<\/v>|<is><t[^>]*>(.*?)<\/t><\/is>)<\/c>/g)) {
      row[colIx(c[1])] = { v: c[2] ? unXml(c[5]) : Number(c[4]), s: Number(c[3] || 0), n: !c[2] };
    }
    return row;
  });
}
// Every tag closed in order, one root, no bare &.
function wellFormed(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>/, '');
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(body)) return 'a bare &';
  const stack = [];
  let roots = 0;
  for (const m of body.matchAll(/<(\/?)([A-Za-z_:][\w:.-]*)([^>]*?)(\/?)>/g)) {
    if (!stack.length && !m[1]) roots++;
    if (m[4]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return 'closes ' + m[2] + ' out of order'; } else stack.push(m[2]);
  }
  return stack.length ? 'left open: ' + stack.join(',') : roots !== 1 ? roots + ' roots' : '';
}
// A downloaded .xlsx: { names, sheets: { name: rows }, z, bad (the parts that do not parse) }.
function book(bytes) {
  const z = unzip(bytes);
  const names = [...(z['xl/workbook.xml'] || '').matchAll(/<sheet name="([^"]+)"/g)].map(m => unXml(m[1]));
  const sheets = {};
  names.forEach((n, i) => { sheets[n] = sheetRows(z[`xl/worksheets/sheet${i + 1}.xml`] || ''); });
  const bad = Object.entries(z).filter(([k]) => /\.(xml|rels)$/.test(k)).map(([k, v]) => [k, wellFormed(v)]).filter(x => x[1]);
  return { names, sheets, z, bad, parts: Object.keys(z) };
}
const head = rows => rows[0].map(c => (c ? c.v : ''));
const col = (rows, h) => head(rows).indexOf(h);
const cells = (rows, h) => rows.slice(1).map(r => r[col(rows, h)]);
const vals = (rows, h) => cells(rows, h).map(c => (c ? c.v : null));
// The Summary as { what: cell }.
const summary = b => Object.fromEntries(b.sheets.Summary.slice(1).map(r => [r[0].v, r[1]]));
const xlDate = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5 + 25569;
const isDate = (c, d) => !!c && c.n && c.s === 6 && c.v === xlDate(d);
// Every filled cell of a column a number with that style (s), and at least one filled.
const typed = (rows, h, s) => { const c = cells(rows, h).filter(Boolean); return c.length > 0 && c.every(x => x.n && x.s === s); };
const wellMade = b => !!b && b.bad.length === 0 && ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml'].every(p => b.parts.includes(p)) && b.names[0] === 'Summary';
const n0 = s => Number(String(s).replace(/[^0-9.-]/g, ''));
// Download a page's Excel through its button's path (pkExportRun): the file, opened again.
function download(run, dl, page) {
  const n = dl.files.length;
  const ret = run(`pkExportRun('${page}')`);
  const f = dl.files[n];
  return f ? Object.assign(book(f.bytes), { file: f.name, ret }) : { ret, names: [], sheets: {}, bad: ['no file'], parts: [] };
}

/* ---------- the Deal Calendar's sandbox ---------- */
const DFILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/deal-calendar.js', 'ads/planner.js', 'ads/completed-deals.js', 'ads/hda.js'];
const DSRC = DFILES.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');
function dEl(id) {
  const cls = new Set(/Modal$/.test(id) ? ['hide'] : []);
  return { id, value: { dBrand: 'ALL', dWeeks: '26', dDoneWeeks: '0', dHdaMin: '30' }[id] || '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: {}, disabled: false,
    title: '', placeholder: '', options: [], listeners: {}, min: '', max: '',
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null, insertAdjacentHTML() {}, appendChild() {}, scrollIntoView() {}, click() {} };
}
const dStub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : dStub()), apply: () => dStub() });
let DSTUBS = [];
const NAMES = { B0PARENTA1: 'Runner set A', B0PARENTB1: 'Napkins B', B0CPCPAR01: 'CPC throw', B0SOLO0001: 'Solo mat' };
function deals() {
  for (let tries = 0; tries < 300; tries++) {
    const els = {};
    const $ = id => els[id] || (els[id] = dEl(id));
    const base = {
      __now: Date.parse('2026-12-03T20:00:00Z'), $, els, console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap, Number, String, Object,
      Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, TextEncoder, TextDecoder, Uint8Array,
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => dEl('a'), getElementById: () => null }, window: { addEventListener() {} },
      navigator: { userAgent: '' }, location: { search: '', hash: '' }, ME: { email: 'asha.verma@example.com', admin: true, tabs: ['deals'] },
      db: {}, doc: (d, c, id) => ({ c, id }), getDoc: async () => ({ exists: () => false, data: () => ({}) }), setDoc: async () => {}, serverTimestamp: () => 0,
      HEALTH: { SP: null, CPC: null }, H_LOADED: true, BSR: { SP: {}, CPC: {} }, BSR_LOADED: true, BRAND_NAME: { SP: 'Ridhi', CPC: 'CPC' }, myBrands: () => ['SP', 'CPC'],
      parentName: (b, p, d) => NAMES[p] || d, W_MON: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], wKeyOfDate: d => d,
    };
    DSTUBS.forEach(n => { if (!(n in base)) base[n] = dStub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(DSRC, ctx, { filename: 'deals.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !DSTUBS.includes(m[1])) { DSTUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}
// Listing Health and BSR for two brands; plans this week, ahead, and finished; typed HDA records; events.
function dealsFixture(C) {
  C.HEALTH.SP = { at: new Date(Date.UTC(2026, 11, 2, 5, 0)), rows: [
    { asin: 'B0KIDA0001', parent: 'B0PARENTA1', sku: 'KA1', title: 'Runner set A, 13 x 72' },
    { asin: 'B0KIDA0002', parent: 'B0PARENTA1', sku: 'KA2', title: 'Runner set A, 13 x 90' },
    { asin: 'B0KIDB0001', parent: 'B0PARENTB1', sku: 'KB1', title: 'Napkins B, set of 6' },
    { asin: 'B0SOLO0001', parent: '', sku: 'KS1', title: 'Solo mat' },
    { asin: 'B0NAPA0001', parent: 'N/A', sku: 'KN1', title: 'A listing whose parent reads N/A' }] };
  C.HEALTH.CPC = { at: new Date(Date.UTC(2026, 11, 1, 5, 0)), rows: [{ asin: 'B0CPCK0001', parent: 'B0CPCPAR01', sku: 'C1', title: 'CPC throw, grey' }] };
  C.BSR.SP = { '2026-11-22': { B0PARENTA1: { rank: 80 } }, '2026-11-29': { B0PARENTA1: { rank: 50, cat: 'Kitchen' }, B0PARENTB1: { rank: 900, cat: 'Kitchen' } } };
  C.run(`D_PLAN = {
      'B0PARENTA1|2026-11-29': { t: 'PED', v: 20, by: 'Asha' },
      'B0PARENTA1|2026-12-13': { t: 'COUPON', v: 10, s: '2026-12-15', d: 10 },
      'B0PARENTB1|2026-12-06': { t: 'DEAL', v: 35 },
      'B0PARENTA1|2026-11-01': { t: 'PED', v: 15, by: 'Ravi' },
      'B0PARENTB1|2026-10-04': { t: 'LIGHTNING', v: 40 },
      'B0CPCPAR01|2026-11-15': { t: 'COUPON', v: 5 } };
    D_HDA = [{ id: 'h1', asin: 'B0KIDA0002', t: 'PED', v: 45, s: '2026-11-20', e: '2026-11-25', by: 'Asha', note: 'Black Friday' },
      { id: 'h2', asin: 'B0GONE0001', parent: '', brand: 'SP', t: 'COUPON', v: 30, s: '2026-12-01', e: '2026-12-10' }];
    D_HDA_MIN = 30;
    D_EVENTS = { 'Prime Big Deal Days': { start: '2026-10-07', end: '2026-10-08' } };
    DEALS.recs = [{ schedule: 'Prime Big Deal Days' }, { schedule: 'Black Friday Week' }, { schedule: 'Mon (2026-08-03 - 2026-08-09)' }];
    DEALS.at = '2026-11-30T10:00:00.000Z';`);
}
// The summary card's tiles: { label: number }.
const tiles = html => Object.fromEntries([...String(html).matchAll(/<div class="v"[^>]*>([^<]*)<\/div><div class="l">([^<]*)<\/div>/g)].map(m => [m[2], m[1]]));

(async () => {
  /* ================= 1. Dayparting ================= */
  console.log('== 1. Dayparting: one sheet per card, the hours, the proposal, totals = the boxes, the window ==');
  {
    const C = DPT.app();
    const dl = capture(C);
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 1;`);
    const rows = DPT.sample((d, w, h) => [10, 2 + (h % 5), h % 3 ? 20 : 0, h % 3 ? 1 : 0]);
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.parse('2026-12-01T09:30:00Z'), of: 1, trail: [], rows: ${JSON.stringify(rows)} }; DPX.brand = 'SP'; DPX.period = 30;
      DPX.sched.SP = { key: 'SP', brand: 'SP', cells: { '0|3': -20, '0|4': -20, '5|19': 10 }, cids: null, mode: 'review', status: 'saved', trail: [] };`);
    C.run(`$('paneDaypart').classList.remove('hide'); renderDaypart();`);
    const html = C.els.dpMain.innerHTML, sp = C.run(`dpSpan('SP', 30)`);
    const B = download(C.run, dl, 'daypart');
    ok('a well-formed file: unzips, every XML part parses, Summary first', wellMade(B), B.bad.concat([B.ret]));
    ok('file name: Sellora_Dayparting_Ridhi_<from>_<to>.xlsx (the period on screen), no DEMO', B.file === `Sellora_Dayparting_Ridhi_${sp.from}_${sp.to}.xlsx`, B.file);
    ok('one sheet per card: Hours (the heatmap), Campaigns, Hourly proposal, Schedule rules', ['Hours', 'Campaigns', 'Hourly proposal', 'Schedule rules'].every(n => B.names.includes(n)), B.names);
    const H = B.sheets.Hours, Pr = B.sheets['Hourly proposal'], R = B.sheets['Schedule rules'], Cp = B.sheets.Campaigns;
    ok('Hours: the 168 slots, Mon 00 first, Sun 23 last', H.length === 169 && H[1][0].v === 'Mon' && H[1][1].v === '00:00' && H[168][0].v === 'Sun' && H[168][1].v === '23:00', H.length);
    const boxN = k => { const m = new RegExp(`data-box="${k}"[\\s\\S]*?<b>([\\s\\S]*?)</b>`).exec(html); return m ? m[1] : null; };
    ok('Hourly proposal: one row per proposed hour = the box "Proposed hour changes"', Pr.length - 1 === n0(boxN('prop')) && Pr.length > 1, [Pr.length - 1, boxN('prop')]);
    ok('…each with its proposed action, now → after', vals(Pr, 'Proposed action').every(v => /^(Bids [+−-]?\d+% in this hour|Pause the bids in this hour)$/.test(v))
      && vals(Pr, 'State now').every(v => v === 'Normal (bids as set)') && vals(Pr, 'After').every(v => / on \w+s at \d\d:00$/.test(v)), vals(Pr, 'Proposed action').slice(0, 3));
    ok('Schedule rules: the saved schedule\'s rules (two runs: Mon 03–05 −20%, Sat 19 +10%)', R.length - 1 === 2 && vals(R, 'Change').join() === '+10%,−20%'
      && vals(R, 'Days').join() === 'Sat,Mon' && vals(R, 'From (US Pacific)').join() === '19:00,03:00' && vals(R, 'Hours a day').join() === '1,2' && vals(R, 'Change %').join() === '0.1,-0.2',
    [vals(R, 'Change'), vals(R, 'Days'), vals(R, 'From (US Pacific)'), vals(R, 'Hours a day'), vals(R, 'Change %')]);
    ok('Campaigns: ad rows start with Campaign, Campaign ID, Campaign state', head(Cp).slice(0, 3).join() === 'Campaign,Campaign ID,Campaign state' && vals(Cp, 'Campaign')[0] === 'SP - Runner - Broad', head(Cp));
    ok('numbers stored as numbers: spend money, orders whole, ACoS / CVR percent, change % percent', typed(H, 'Spend', 2) && typed(H, 'Orders (7-day)', 4) && typed(H, 'ACoS', 3)
      && typed(H, 'CVR', 3) && typed(Pr, 'Spend 30 d', 2) && typed(Pr, 'Change %', 3) && typed(R, 'Hours a day', 4));
    const S = summary(B);
    ok('totals = the boxes: Ad spend, Ad sales, Orders, ACoS', `$${Math.round(S['Ad spend'].v).toLocaleString('en-US')}` === boxN('sp') && `$${Math.round(S['Ad sales'].v).toLocaleString('en-US')}` === boxN('s')
      && new RegExp(`${S.Orders.v.toLocaleString('en-US')} orders`).test(html) && strip(boxN('acos')) === (S.ACoS.v * 100).toFixed(1) + '%' && S['Ad spend'].s === 2 && S.ACoS.s === 3,
    [S['Ad spend'].v, boxN('sp'), S.ACoS.v, strip(boxN('acos'))]);
    ok('…the hours add up to the totals (spend)', Math.abs(vals(H, 'Spend').reduce((a, v) => a + (v || 0), 0) - S['Ad spend'].v) < 0.05);
    ok('Summary: window = the period\'s dates (From / To as dates), the proposal and upload spans named', isDate(S.From, sp.from) && isDate(S.To, sp.to)
      && /the last 30 days of the uploaded hourly data/.test(S.Window.v) && /the upload holds/.test(S.Window.v), S.Window.v);
    ok('Summary: sources with as-of (the upload\'s time and last day), the filters read from the page', /2026-12-01 09:30 UTC · data to 2026-12-01/.test(S['Data as of · Hourly report (uploaded)'].v)
      && /Period: 30 days/.test(S['Filters applied'].v) && /Campaigns in the schedule: 1 of 1/.test(S['Filters applied'].v) && /Min spend a slot: \$/.test(S['Filters applied'].v), S['Filters applied'].v);
    ok('Summary: rows per sheet', S['Rows · Hours'].v === 168 && S['Rows · Hourly proposal'].v === Pr.length - 1);
  }
  {
    // DEMO DATA: DEMO in the file name and first in the Summary.
    const D = DPT.app({ cfg: { on: true, dryRun: false, editor: true, route: true } });
    const dl = capture(D);
    D.run(`$('paneDaypart').classList.remove('hide'); DSC.ready = true;`);
    await D.run('dpDemoSet(true)');
    const B = download(D.run, dl, 'daypart'), S = B.sheets.Summary ? summary(B) : {};
    ok('Demo data: DEMO in the file name (Sellora_Dayparting_DEMO_Ridhi_…)', /^Sellora_Dayparting_DEMO_Ridhi_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx$/.test(B.file || ''), B.file || B.ret);
    ok('…and first in the Summary, the source says demo data', wellMade(B) && B.sheets.Summary[1][0].v === 'DEMO' && /demo data/.test((S['Data as of · Hourly report (uploaded)'] || {}).v || ''));
  }

  /* ================= 2. Inventory Guard ================= */
  console.log('== 2. Inventory Guard: one sheet per card, Products = the table, totals = the boxes, ASIN search, the parent filter ==');
  {
    const C = IGT.app();
    const dl = capture(C);
    IGT.fixture(C);
    // one more product with a real-length ASIN and a parent: out of stock, alone in its running campaign
    C.run(`(() => {
      const S = VI.data.stock.SP, a = 'B0KIDS0001', sku = 'SKID1';
      S.m[sku] = 0; S.rsv[sku] = [0, 0]; S.skuOf[a] = [sku];
      const days = {}; Object.keys(WDAY.rows.B0A1.days).forEach(d => { days[d] = { u: 3, rev: 75, clicks: 6, spend: 6, adOrders: 1, adSales: 15 }; });
      WDAY.rows[a] = { days };
      WEEKLY.rows[a] = { brand: 'SP', parent: 'B0PARENT01', weeks: {} };
      ST.ag.SP.rows.push({ ag: 'AGK', cid: 'CPK', a, sku, i: 300, c: 20, sp: 40, o: 4, s: 120, st: 'E' });
      const E = ST.ent.d.SP;
      E.cp.CPK = ['Ridhi · CPK', 'ENABLED', 20, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', Date.parse('2026-08-01')]; E.ag.AGK = ['CPK', 'Group AGK', 0.75, 'ENABLED'];
      E.kw.push(['KAGK', 'AGK', 'CPK', 'kw agk', 'EXACT', 1, 'ENABLED', 0]);
      for (const k in STA_ENTX) delete STA_ENTX[k];
      PX_MEMO = new Map(); PX_ADEND = null;
    })()`);
    const draw = () => C.run(`IG.shown = {}; renderInvGuard();`);
    C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true;`);
    draw();
    const html = () => C.els.igMain.innerHTML;
    const M = () => C.run('IG_M');
    ok('the added product is on the page, out of stock (its campaign in Campaign safety)', !!M().products.find(p => p.asin === 'B0KIDS0001' && p.card === 'oos') && M().cards.camp.some(c => c.cid === 'CPK'));
    const B = download(C.run, dl, 'invguard');
    ok('a well-formed file: unzips, every XML part parses, Summary first', wellMade(B), B.bad.concat([B.ret]));
    const S = summary(B), lo = C.run(`(() => { const S = igSources(); let lo = sdShift(S.today, -IG_M.set.win); if (S.wFrom && lo < S.wFrom) lo = S.wFrom; return [lo, sdShift(S.today, -1), sdShift(S.today, -7)]; })()`);
    ok('file name: Sellora_InventoryGuard_Ridhi_<velocity window>.xlsx, no DEMO', B.file === `Sellora_InventoryGuard_Ridhi_${lo[0]}_${lo[1]}.xlsx`, B.file);
    // the cards on screen, with their counts
    const shown = [...html().matchAll(/data-igcard="(\w+)"><div class="ig-chead"><div class="tt"><b>([^<]+?) <span class="rb-count">([\d,]+)<\/span>/g)].map(m => ({ k: m[1], t: m[2].replace(/&amp;/g, '&'), n: n0(m[3]) }));
    ok('one sheet per card on show, named as the card, in screen order; then Next 14 days and Products',
      shown.length >= 6 && JSON.stringify(B.names) === JSON.stringify(['Summary'].concat(shown.map(c => c.t.slice(0, 31)), ['Next 14 days', 'Products'])), [B.names, shown.map(c => c.t)]);
    const byCard = shown.map(c => ({ c, rows: B.sheets[c.t.slice(0, 31)] }));
    ok('each card sheet: its items = the card\'s count (one row per change, "#" numbers the items)', byCard.every(({ c, rows }) => new Set(vals(rows, '#')).size === c.n),
      byCard.map(({ c, rows }) => [c.k, c.n, new Set(vals(rows, '#')).size]));
    const oos = byCard.find(x => x.c.k === 'oos').rows;
    ok('product cards start with ASIN, Parent ASIN, SKU, Title; every row has its ASIN', byCard.filter(x => x.c.k !== 'camp').every(({ rows }) => head(rows).slice(0, 4).join() === 'ASIN,Parent ASIN,SKU,Title'
      && vals(rows, 'ASIN').every(Boolean)), head(oos).slice(0, 6));
    ok('…and each change its proposed action, now → after, the campaign and ad group', vals(oos, 'Proposed action').filter(Boolean).every(v => v === 'Pause product ad' || v === 'Pause campaign')
      && cells(oos, 'Proposed action').some(Boolean) && oos.slice(1).filter(r => r[col(oos, 'Proposed action')]).every(r => r[col(oos, 'State now')] && r[col(oos, 'After')] && r[col(oos, 'Campaign')]),
    oos.slice(1, 3).map(r => [r[col(oos, 'Proposed action')], r[col(oos, 'State now')], r[col(oos, 'After')]].map(c => c && c.v)));
    ok('…the added product: ASIN B0KIDS0001, its parent B0PARENT01, SKU SKID1', oos.slice(1).some(r => r[0].v === 'B0KIDS0001' && r[1].v === 'B0PARENT01' && r[2].v === 'SKID1'));
    const camp = byCard.find(x => x.c.k === 'camp');
    ok('Campaign safety: rows start with Campaign, Campaign ID, Campaign state; the ASINs it advertises', !!camp && head(camp.rows).slice(0, 3).join() === 'Campaign,Campaign ID,Campaign state'
      && vals(camp.rows, 'Advertised ASINs').includes('B0KIDS0001'), camp && head(camp.rows).slice(0, 4));
    // the product table on screen
    const tableAsins = [...html().matchAll(/class="rb-row ig-tr" data-igopen="([^"]+)"/g)].map(m => m[1]);
    const P = B.sheets.Products;
    ok('Products = the table on screen: same rows, same order, ASIN first', JSON.stringify(vals(P, 'ASIN')) === JSON.stringify(tableAsins) && tableAsins.length === M().products.length && head(P)[0] === 'ASIN',
      [vals(P, 'ASIN'), tableAsins]);
    ok('numbers stored as numbers: units whole, money, percent, dates', typed(P, 'Fulfillable', 4) && typed(P, 'Ad spend 7 d', 2) && typed(P, 'ACoS 7 d', 3) && typed(P, 'Runs out', 6)
      && typed(P, 'Cover (days)', 5) && typed(B.sheets['Next 14 days'], 'Date', 6) && typed(oos, 'Spend 30 d (this ad)', 2));
    const box = k => { const m = new RegExp(`data-igbox="${k}"[\\s\\S]*?<b>([^<]*)</b>`).exec(html()); return m ? m[1] : null; };
    const sk = p => S[Object.keys(S).find(k => k.startsWith(p))] || {};
    ok('totals = the boxes: out of stock, low cover, FC transfer, ready, back in stock, overstock, spend at risk', n0(box('oos')) === S['Out of stock & advertised'].v
      && n0(box('low')) === sk('Low cover (<').v && n0(box('fc')) === S['In FC transfer'].v && n0(box('ready')) === sk('Ready to advertise (≥').v
      && n0(box('back')) === S['Back in stock'].v && n0(box('over')) === S['Overstock'].v && box('risk') === `$${Math.round(S['Spend at risk, 7 days'].v).toLocaleString('en-US')}`,
    [box('oos'), S['Out of stock & advertised'] && S['Out of stock & advertised'].v, box('risk')]);
    ok('…and the card counts, the products in the table', shown.every(c => (S[`Card · ${c.t}`] || {}).v === c.n) && S['Products in the table'].v === tableAsins.length);
    ok('Summary: the velocity window\'s dates (From / To), the 7-day spend dates named, the sources with as-of', isDate(S.From, lo[0]) && isDate(S.To, lo[1])
      && /velocity: units over the 30-day window/.test(S.Window.v) && S.Window.v.includes('ad spend and sales: 7 days') && /h old\)$/.test(S['Data as of · Stock (the Forecast\'s store)'].v), S.Window.v);
    // the ASIN on screen: the card's product line and the table's small line
    ok('the ASIN shown and linked on each card item and table row (with its parent)', /class="pk-asin"[^>]*>B0KIDS0001</.test(html()) && /ASIN <a class="pk-asin"[^>]*>B0KIDS0001<\/a> · parent <a class="pk-asin"[^>]*>B0PARENT01<\/a>/.test(html()));
    // search: an ASIN in any case finds the product, its parent finds it, the campaign that advertises it; other text as before
    const tbl = () => [...html().matchAll(/class="rb-row ig-tr" data-igopen="([^"]+)"/g)].map(m => m[1]);
    C.run(`IG.q = 'b0parent01';`); draw();
    ok('search "b0parent01" (a parent ASIN, lower case): its child in the table and in the cards, and the campaign advertising it', tbl().join() === 'B0KIDS0001'
      && C.run('igVisible(IG_M)').camp.items.concat(C.run('igVisible(IG_M)').camp.idle).some(c => c.cid === 'CPK'), tbl());
    const B2 = download(C.run, dl, 'invguard'), S2 = summary(B2);
    ok('…the file follows the search: Products = 1 row, "Search: b0parent01" in the filters', vals(B2.sheets.Products, 'ASIN').join() === 'B0KIDS0001' && /Search: b0parent01/.test(S2['Filters applied'].v));
    C.run(`IG.q = 'B0kids0001';`); draw();
    ok('search "B0kids0001" (mixed case): the product', tbl().join() === 'B0KIDS0001');
    const before = q => C.run(`IG_M.products.filter(p => ![p.asin, p.title, p.cpn || '', ...p.skus].join(' ').toLowerCase().includes(${JSON.stringify(q)}) === false).map(p => p.asin).join()`);
    const now = q => { C.run(`IG.q = ${JSON.stringify(q)};`); return C.run(`IG_M.products.filter(p => igPass(p, IG_M)).map(p => p.asin).join()`); };
    ok('other searches match exactly what they matched before (s1, b0a1, b0p10, runner, kw)', ['s1', 'b0a1', 'b0p10', 'runner', 'kw'].every(q => now(q) === before(q)), ['s1', 'b0p10'].map(q => [now(q), before(q)]));
    C.run(`IG.q = '';`);
    // the parent ASIN filter: its select in the filter row, the table and the file follow it
    draw();
    const F = C.els.igFilters.innerHTML;
    ok('the parent ASIN filter: a select in the filter row, "Any parent" and each parent with its product count', /<select data-igfparent="1"[^>]*>/.test(F) && />Any parent</.test(F)
      && /value="B0PARENT01"[^>]*>B0PARENT01 \(1\)</.test(F) && /value="B0P10"/.test(F), F.slice(F.indexOf('data-igfparent') - 20, F.indexOf('data-igfparent') + 400));
    C.run(`IG.f.parent = 'B0P10';`); draw();
    const B3 = download(C.run, dl, 'invguard'), S3 = summary(B3);
    ok('…picked: the table and the file only that parent\'s products; "Parent ASIN: B0P10" in the filters', tbl().join() === 'B0A10' && vals(B3.sheets.Products, 'ASIN').join() === 'B0A10'
      && /Parent ASIN: B0P10/.test(S3['Filters applied'].v), [tbl(), S3['Filters applied'].v]);
    C.run(`IG.f.parent = '';`);
  }
  {
    const Dm = IGT.app();
    const dl = capture(Dm);
    Dm.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; igDemoSet(true);`);
    const B = download(Dm.run, dl, 'invguard');
    ok('Demo data: DEMO in the file name and first in the Summary', /^Sellora_InventoryGuard_DEMO_/.test(B.file || '') && wellMade(B) && B.sheets.Summary[1][0].v === 'DEMO', B.file || B.ret);
  }

  /* ================= 3. PPC History ================= */
  console.log('== 3. PPC History: both views, ASIN columns, numbers, totals = the strip, ASIN search ==');
  {
    const dl = { files: [] };
    const { C, $, store } = PHT.setup({ ctx: dlGlobals(dl), names: ['ST', 'pkExportRun', 'ppchAsinQ', 'ppchModel', 'ppchItemOk'] });
    const run = code => new Function('C', `with (C) { return ${code}; }`)(C);
    const now = Date.now(), H = 3600000;
    const ev = (t, act, person, email, more) => Object.assign({ t, act, person, email, uid: 'u', dev: { id: 'd-' + person, label: 'Windows · Chrome 131', name: '' } }, more || {});
    C.ST.ag = { SP: { rows: [{ ag: 'a1', cid: 'c1', a: 'B0ADV00001', sku: 'ADV-1' }, { ag: 'a9', cid: 'c9', a: 'B0ADV00002' }], parent: { B0STOCK001: 'B0PARENT01' }, stAt: '2026-12-03 05:00' } };
    store.staReview = JSON.stringify([
      { id: 'p1', brand: 'SP', kind: 'bid', target: 'runner (exact)', cn: 'SP - Runner', agn: 'Exact', cid: 'c1', ag: 'a1', bid: { from: 0.95, to: 0.6 }, what: '$0.95 → $0.60', status: 'approved', at: now - H,
        trail: [ev(now - H, 'added', 'Asha', 'v@x.com'), ev(now - H / 2, 'approved', 'Ravi', 'r@x.com')] },
      { id: 'p2', brand: 'SP', kind: 'asinT', term: 'b0abcdefgh', target: 'runner (broad)', newBid: 0.8, cn: 'SP - Runner', agn: 'Broad', what: 'New ASIN target', status: 'review', at: now - 2 * H,
        trail: [ev(now - 2 * H, 'added', 'Asha', 'v@x.com')] },
      { id: 'p3', brand: 'SP', kind: 'stock', stock: { act: 'pause-ad', asin: 'B0STOCK001', sku: 'SKU-1' }, cn: 'SP - Auto', agn: 'Auto', what: 'Pause product ad', status: 'applied', at: now - 3 * H,
        trail: [ev(now - 3 * H, 'added', 'Asha', 'v@x.com'), ev(now - 2.5 * H, 'applied', 'Asha', 'v@x.com')] },
      { id: 'p4', brand: 'SP', kind: 'plc', target: 'Top of Search', cn: 'SP - Auto', agn: '', plc: { name: 'Top of Search', from: 10, to: 20 }, what: 'Top of Search +10% → +20%', status: 'applied', at: now - 4 * H,
        trail: [ev(now - 4 * H, 'added', 'Asha', 'v@x.com'), ev(now - 3.5 * H, 'applied', 'Asha', 'v@x.com')] },
    ]);
    $('panePpch').classList.remove('hide');
    await C.ensurePpch();
    const rowsOnScreen = () => ($('ppchTable').innerHTML.match(/class="ppch-row/g) || []).length;
    const B = download(code => run(code), dl, 'ppch');
    ok('a well-formed file: unzips, every XML part parses, Summary first', wellMade(B), B.bad.concat([B.ret]));
    const p2 = n => String(n).padStart(2, '0'), fd = new Date(C.PPCH.from), from = `${fd.getFullYear()}-${p2(fd.getMonth() + 1)}-${p2(fd.getDate())}`, td = new Date(), to = `${td.getFullYear()}-${p2(td.getMonth() + 1)}-${p2(td.getDate())}`;
    ok('file name: Sellora_PPCHistory_All_<from>_<to>.xlsx (the range on screen)', B.file === `Sellora_PPCHistory_All_${from}_${to}.xlsx`, B.file);
    ok('both views as sheets, the one on screen (By change) first', B.names.join() === 'Summary,By change,Every step', B.names);
    const I = B.sheets['By change'], St = B.sheets['Every step'];
    ok('By change = the rows on screen (4); Every step = every step of them (7)', I.length - 1 === rowsOnScreen() && rowsOnScreen() === 4 && St.length - 1 === 7, [I.length - 1, rowsOnScreen(), St.length - 1]);
    ok('rows start with ASIN, Parent ASIN, SKU, Title, then Campaign, Ad group', head(I).slice(0, 6).join() === 'ASIN,Parent ASIN,SKU,Title,Campaign,Ad group' && head(St).slice(0, 6).join() === head(I).slice(0, 6).join());
    const rowOf = id => I.slice(1).find(r => r[col(I, 'Item ID')].v === id);
    ok('a stock change: its ASIN, its parent (the adGroup cache), its SKU', rowOf('p3')[0].v === 'B0STOCK001' && rowOf('p3')[1].v === 'B0PARENT01' && rowOf('p3')[2].v === 'SKU-1');
    ok('an ASIN target: the ASIN in capitals; a bid change: no ASIN of its own, the ASINs its ad group advertises', rowOf('p2')[0].v === 'B0ABCDEFGH' && !rowOf('p1')[0]
      && rowOf('p1')[col(I, 'Advertised ASINs (where it runs)')].v === 'B0ADV00001');
    ok('numbers stored as numbers: bids money, placements percent, steps whole, the day a date', rowOf('p1')[col(I, 'Bid from')].v === 0.95 && rowOf('p1')[col(I, 'Bid from')].s === 2
      && rowOf('p4')[col(I, 'Placement to')].v === 0.2 && rowOf('p4')[col(I, 'Placement to')].s === 3 && typed(I, 'Steps', 4) && typed(I, 'Added', 6) && typed(St, 'When', 6) && typed(St, 'Bid to', 2));
    const S = summary(B), strip0 = strip($('ppchSum').innerHTML);
    ok('totals = the summary strip: Changes, Reached Amazon, Waiting, steps', new RegExp(`Changes ${S.Changes.v} ${S['Steps in those changes'].v} steps`).test(strip0)
      && new RegExp(`Reached Amazon ${S['Reached Amazon'].v} `).test(strip0) && new RegExp(`Waiting ${S.Waiting.v} `).test(strip0) && S.Changes.s === 4, [strip0, S.Changes.v, S['Reached Amazon'].v]);
    ok('Summary: window = the range\'s dates (From / To as dates), the source with its time', isDate(S.From, from) && isDate(S.To, to) && /the last 90 days/.test(S.Window.v)
      && /this browser only/.test(S['Data as of · Sellora\'s record of ad changes (adsActions)'].v), S.Window.v);
    ok('the ASIN on screen: linked under the change (By change and Every step)', /ASIN <a class="pk-asin"[^>]*>B0STOCK001<\/a> · SKU SKU-1/.test($('ppchTable').innerHTML)
      && (C.PPCH.view = 'step', C.renderPpch(), /<a class="pk-asin"[^>]*>B0ABCDEFGH<\/a>/.test($('ppchTable').innerHTML)));
    const B2 = download(code => run(code), dl, 'ppch');
    ok('Every step on screen: its sheet first, "View on screen: Every step" in the filters', B2.names.join() === 'Summary,Every step,By change' && /View on screen: Every step/.test(summary(B2)['Filters applied'].v));
    C.PPCH.view = 'item';
    // search: an ASIN in any case — the product's own, its parent, an ASIN its ad group advertises; other text as before
    const ids = () => { C.renderPpch(); return [...$('ppchTable').innerHTML.matchAll(/class="ppch-row[^"]*" data-row="([^"]+)"/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i).sort().join(); };
    const idsXl = () => vals(download(code => run(code), dl, 'ppch').sheets['By change'], 'Item ID').sort().join();
    const search = q => { $('ppchFilter').value = q; return [ids(), idsXl()]; };
    ok('search "b0stock001" (lower case): the stock change, on screen and in the file', search('b0stock001').join('|') === 'p3|p3', search('b0stock001'));
    ok('search "B0PARENT01" (its parent): the stock change', search('B0PARENT01').join('|') === 'p3|p3', search('B0PARENT01'));
    ok('search "b0adv00001" (advertised in the ad group): the bid change there', search('b0adv00001').join('|') === 'p1|p1', search('b0adv00001'));
    const models = () => C.ppchAll().map(C.ppchModel);
    const old = q => models().filter(m => m.hay.includes(q)).map(m => m.id).sort().join();
    ok('other searches match exactly what they matched before (runner, sp - auto, asha, top)', ['runner', 'sp - auto', 'asha', 'top'].every(q => search(q)[1] === old(q)), ['runner', 'asha'].map(q => [search(q)[1], old(q)]));
    $('ppchFilter').value = 'B0STOCK001';
    $('ppchFAmz').checked = true;
    C.renderPpch();
    const S3 = summary(download(code => run(code), dl, 'ppch'));
    ok('Summary filters read from the page: the search, "only reached Amazon"', /Search: B0STOCK001/.test(S3['Filters applied'].v) && /Only changes that reached Amazon: on/.test(S3['Filters applied'].v) && S3.Changes.v === 1, S3['Filters applied'].v);
  }

  /* ================= 4. Deal Calendar ================= */
  console.log('== 4. Deal Calendar: each mode = its table, parent ASIN first, totals = the card, child ASIN search ==');
  {
    const E = deals();
    const dl0 = capture(E);
    const none = download(E.run, dl0, 'deals');
    ok('nothing loaded yet: no file, "Nothing to download yet"', !dl0.files.length && /Nothing to download yet/.test(none.ret), none.ret);
  }
  {
    const C = deals();
    const dl = capture(C);
    dealsFixture(C);
    const $ = C.$;
    // --- Planner ---
    C.run(`dSetMode('plan')`);
    const grid = () => [...C.els.dPlanTable.innerHTML.matchAll(/<tr><td class="frz pfz" data-pf="0"[^>]*>(.*?)<\/td>/g)].map(m => strip(m[1]));
    ok('Planner on screen: the parent ASIN linked to Amazon in the frozen column', /<td class="frz pfz" data-pf="0"[^>]*><a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0PARENTA1"/.test(C.els.dPlanTable.innerHTML), C.els.dPlanTable.innerHTML.slice(0, 200));
    const B = download(C.run, dl, 'deals'), S = summary(B), weeks = C.run('dPlanWeeks()');
    ok('a well-formed file: unzips, every XML part parses, Summary first', wellMade(B), B.bad.concat([B.ret]));
    ok('file name: Sellora_DealCalendar_All_<first week>_<last week\'s Saturday>.xlsx', B.file === `Sellora_DealCalendar_All_2026-11-29_${C.run(`sdShift('${weeks[25]}', 6)`)}.xlsx`, B.file);
    ok('Planner sheets: the grid, then one row per planned deal', B.names.join() === 'Summary,Planner,Planned deals', B.names);
    const G = B.sheets.Planner, PD = B.sheets['Planned deals'];
    ok('Planner = the grid on screen: same parents, same order (by rank), parent ASIN as ASIN and Parent ASIN', JSON.stringify(vals(G, 'ASIN')) === JSON.stringify(grid())
      && JSON.stringify(vals(G, 'Parent ASIN')) === JSON.stringify(grid()) && grid()[0] === 'B0PARENTA1' && head(G).slice(0, 4).join() === 'ASIN,Parent ASIN,SKU,Title', [vals(G, 'ASIN'), grid()]);
    const gA = G.slice(1).find(r => r[0].v === 'B0PARENTA1');
    ok('…every week a column, the cell as on screen (a deal, its owner; a run carried into the next week)', head(G).filter(h => / → /.test(h)).length === 26
      && gA[col(G, '2026-11-29 → 2026-12-05')].v === 'PED 20% · run by Asha' && /^COUPON 10% · 2026-12-15 → 2026-12-24 \(10 d\)$/.test(gA[col(G, '2026-12-13 → 2026-12-19')].v)
      && gA[col(G, '2026-12-20 → 2026-12-26')].v === '→ COUPON (running 2026-12-15 → 2026-12-24)' && /→ COUPON/.test(C.els.dPlanTable.innerHTML), gA.map(c => c && c.v).slice(0, 14));
    ok('Planned deals: the 3 deals in the weeks shown; numbers and dates typed (discount percent, days whole, BSR whole)', PD.length - 1 === 3 && typed(PD, 'Discount', 3)
      && vals(PD, 'Discount').includes(0.35) && typed(PD, 'Starts', 6) && typed(PD, 'Days', 4) && typed(G, 'BSR', 4) && vals(PD, 'ASIN').every(Boolean), vals(PD, 'Discount'));
    const T = tiles(C.els.dKpis.innerHTML);
    ok('totals = the planner card: parents per brand, with a plan, per type, nothing planned, shown of all', ['Ridhi parents', 'CPC parents', 'Parents with a plan', 'PED', 'COUPON', 'Price disc.', 'Nothing planned'].every(k => n0(T[k]) === S[k].v)
      && n0(T.DEAL) === S['DEAL (deal, best deal, lightning)'].v && new RegExp(`${S['Parents shown'].v} shown of ${S['Parents in all'].v} parents`).test(C.els.dKpis.innerHTML), [T, S['Parents with a plan'].v]);
    ok('Summary: window = the weeks on screen (From / To as dates), the sources with as-of', isDate(S.From, '2026-11-29') && isDate(S.To, C.run(`sdShift('${weeks[25]}', 6)`))
      && /the next 26 weeks/.test(S.Window.v) && /Ridhi 2026-12-02 05:00 UTC/.test(S['Data as of · Listing Health snapshot (parents, names, brands)'].v)
      && /Ridhi week of 2026-11-29/.test(S['Data as of · BSR snapshot (the Planner\'s parents and rank)'].v) && /Mode: Planner/.test(S['Filters applied'].v), S.Window.v);
    // search: a child ASIN (any case) finds its parent's row; other text as before
    const oldPlan = q => C.run(`(() => { const f = $('dFilter').value; $('dFilter').value = ''; const r = dPlanParents().filter(r => (r.parent + ' ' + r.name).toLowerCase().includes(${JSON.stringify(q)})).map(r => r.parent).join(); $('dFilter').value = f; return r; })()`);
    const plan = q => { $('dFilter').value = q; C.run('renderDealsAny()'); return grid().join(); };
    ok('search "b0kida0002" (a child, lower case): its parent\'s row, on screen and in the file', plan('b0kida0002') === 'B0PARENTA1' && vals(download(C.run, dl, 'deals').sheets.Planner, 'ASIN').join() === 'B0PARENTA1');
    ok('search "B0KIDB0001": its parent B0PARENTB1; "B0SOLO0001" (no parent): its own row', plan('B0KIDB0001') === 'B0PARENTB1' && plan('B0SOLO0001') === 'B0SOLO0001');
    ok('other searches match exactly what they matched before (b0parenta1, runner, napkins, b0kid)', ['b0parenta1', 'runner', 'napkins', 'b0kid'].every(q => plan(q) === oldPlan(q)), ['runner', 'b0kid'].map(q => [plan(q), oldPlan(q)]));
    $('dFilter').value = 'B0KIDA0001';
    $('dBrand').value = 'SP';
    $('dPlanFilter').value = 'has';
    $('dPlanFilter').options = [{ value: '', text: 'Every parent' }, { value: 'has', text: 'Has a plan' }];
    C.run('renderDealsAny()');
    const SF = summary(download(C.run, dl, 'deals'));
    ok('Summary filters read from the page: brand, search, the plan filter', /Brand: Ridhi/.test(SF['Filters applied'].v) && /Search: B0KIDA0001/.test(SF['Filters applied'].v) && /Show: Has a plan/.test(SF['Filters applied'].v), SF['Filters applied'].v);
    $('dFilter').value = ''; $('dBrand').value = 'ALL'; $('dPlanFilter').value = '';

    // --- Completed ---
    C.run(`dSetMode('done')`);
    const doneRows = () => [...C.els.dDoneTable.innerHTML.matchAll(/<tr data-dd="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
    const BD = download(C.run, dl, 'deals'), SD = summary(BD), D1 = BD.sheets['Completed deals'];
    ok('Completed: the parent ASIN linked on screen; the sheet = the table\'s rows, same order, parent ASIN first', /<a class="pk-asin"[^>]*>B0PARENTA1<\/a>/.test(C.els.dDoneTable.innerHTML)
      && JSON.stringify(D1.slice(1).map(r => r[0].v + '|' + r[col(D1, 'Planned in the week of')].v)) === JSON.stringify(doneRows().map(k => k.split('|')[0] + '|' + xlDate(k.split('|')[1])))
      && doneRows().length === 3 && wellMade(BD), [doneRows(), D1.length - 1]);
    const TD = tiles(C.els.dDoneKpis.innerHTML);
    ok('totals = the Completed card (finished, parents, days, average discount, per type)', ['Deals finished', 'Parents involved', 'Days of discount', 'PED', 'COUPON', 'Price disc.'].every(k => n0(TD[k]) === SD[k].v)
      && TD['Average discount'] === Math.round(SD['Average discount'].v * 100) + '%' && n0(TD.DEAL) === SD['DEAL (deal, best deal, lightning)'].v && SD['Average discount'].s === 3, [TD, SD['Average discount'].v]);
    ok('numbers and dates typed: discount percent, started / ended dates, days whole', typed(D1, 'Discount', 3) && typed(D1, 'Started', 6) && typed(D1, 'Ended', 6) && typed(D1, 'Days', 4));
    ok('Summary window: from the first finished run to yesterday', isDate(SD.From, '2026-10-04') && isDate(SD.To, '2026-12-02') && /everything ever run/.test(SD.Window.v), SD.Window.v);
    $('dDoneWeeks').value = '4';
    C.run('renderDealsAny()');
    const SD4 = summary(download(C.run, dl, 'deals'));
    ok('"How far back: 4 weeks": the window from that Sunday, the filter named, the rows cut as on screen', isDate(SD4.From, '2026-11-01') && /How far back: last 4 weeks/.test(SD4['Filters applied'].v)
      && SD4['Deals finished'].v === doneRows().length && doneRows().length === 2, [SD4['Deals finished'].v, doneRows()]);
    $('dDoneWeeks').value = '0';
    $('dFilter').value = 'b0kida0001';
    C.run('renderDealsAny()');
    ok('search "b0kida0001" (a child): its parent\'s finished deal', doneRows().join() === 'B0PARENTA1|2026-11-01', doneRows());
    $('dFilter').value = 'runner';
    C.run('renderDealsAny()');
    ok('…other text as before ("runner": the name)', doneRows().join() === 'B0PARENTA1|2026-11-01');
    $('dFilter').value = '';
    C.run('renderDealsAny()');
    // a click on the ASIN link opens Amazon only; a click elsewhere on the row still opens the deal box
    const clickDone = C.els.dDoneTable.listeners.click[0];
    clickDone({ target: { closest: s => (s === 'a' ? {} : null) } });
    const linkOpened = C.run('D_PLAN_EDIT');
    clickDone({ target: { closest: s => (s === '[data-dd]' ? { dataset: { dd: 'B0PARENTA1|2026-11-01' } } : null) } });
    ok('a click on the parent ASIN\'s link does not open the deal box; a click on the row still does', linkOpened === null && C.run('D_PLAN_EDIT') === 'B0PARENTA1|2026-11-01', [linkOpened, C.run('D_PLAN_EDIT')]);
    C.run('D_PLAN_EDIT = null');

    // --- HDA ---
    C.run(`dSetMode('hda')`);
    const hdaRows = () => [...C.els.dHdaTable.innerHTML.matchAll(/<tr data-hda(?:plan)?="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
    const BH = download(C.run, dl, 'deals'), SH = summary(BH), HR = BH.sheets['HDA records'];
    ok('HDA: the sheet = the table\'s records, same order', JSON.stringify(vals(HR, 'Record')) === JSON.stringify(hdaRows()) && hdaRows().length === 4 && wellMade(BH), [vals(HR, 'Record'), hdaRows()]);
    const h1 = HR.slice(1).find(r => r[col(HR, 'Record')].v === 'h1'), pl = HR.slice(1).find(r => r[col(HR, 'Record')].v === 'B0PARENTB1|2026-12-06');
    ok('a typed record: its ASIN, parent and SKU (Listing Health); a planner row: the parent ASIN, "whole parent"', h1[0].v === 'B0KIDA0002' && h1[1].v === 'B0PARENTA1' && h1[2].v === 'KA2'
      && h1[col(HR, 'Applies to')].v === 'this ASIN' && pl[0].v === 'B0PARENTB1' && pl[col(HR, 'Applies to')].v === 'whole parent');
    ok('on screen: the ASIN and its parent linked; "whole parent" rows link the parent', /<a class="pk-asin"[^>]*>B0KIDA0002<\/a> <span class="muted"[^>]*>· parent<\/span> <a class="pk-asin"[^>]*>B0PARENTA1<\/a>/.test(C.els.dHdaTable.innerHTML)
      && /whole parent<\/span><br><a class="pk-asin"[^>]*>B0PARENTB1<\/a>/.test(C.els.dHdaTable.innerHTML));
    const TH = tiles(C.els.dHdaKpis.innerHTML);
    ok('totals = the HDA card (records, ASINs / parents, days, average, deepest, running now, typed, from planner)', ['Records', 'ASINs / parents', 'Days of discount', 'Running now', 'Typed here', 'From planner'].every(k => n0(TH[k]) === SH[k].v)
      && TH['Average discount'] === Math.round(SH['Average discount'].v * 100) + '%' && TH.Deepest === Math.round(SH.Deepest.v * 100) + '%', [TH, SH.Records.v]);
    ok('numbers and dates typed; the window from the first start to the last end; the threshold in the filters', typed(HR, 'Discount', 3) && typed(HR, 'Started', 6) && typed(HR, 'Days', 4)
      && isDate(SH.From, '2026-10-04') && isDate(SH.To, '2026-12-12') && /Planner deals pulled in: typed records \+ every plan at 30% or more/.test(SH['Filters applied'].v), SH['Filters applied'].v);
    $('dFilter').value = 'b0kidb0001';
    C.run('renderDealsAny()');
    ok('search "b0kidb0001" (a child): the Planner rows of its parent', hdaRows().sort().join() === 'B0PARENTB1|2026-10-04,B0PARENTB1|2026-12-06', hdaRows());
    $('dFilter').value = 'B0KIDA0002';
    C.run('renderDealsAny()');
    ok('search "B0KIDA0002": its own typed record (a sibling\'s or the parent\'s planner rows are not this ASIN\'s)', hdaRows().join() === 'h1', hdaRows());
    $('dFilter').value = '';
    C.run('renderDealsAny()');
    const clickHda = C.els.dHdaTable.listeners.click[0];
    let opened = 0;
    C.hdaOpen = () => { opened++; };
    clickHda({ target: { closest: s => (s === 'a' ? {} : null) } });
    ok('a click on an ASIN link in HDA opens Amazon only', opened === 0 && C.run('D_PLAN_EDIT') === null);

    // --- Events ---
    C.run(`dSetMode('events')`);
    const BE = download(C.run, dl, 'deals'), SE = summary(BE), EV = BE.sheets.Events;
    ok('Events: the named windows (Amazon\'s dated schedules left out), dates typed, totals', wellMade(BE) && vals(EV, 'Event').join() === 'Black Friday Week,Prime Big Deal Days'
      && typed(EV, 'Starts', 6) && typed(EV, 'Recommendation rows', 4) && SE.Events.v === 2 && SE['Events not dated yet'].v === 1 && SE['Recommendation rows'].v === 3
      && isDate(SE.From, '2026-10-07') && isDate(SE.To, '2026-10-08') && /2026-11-30 10:00 UTC · 3 rows/.test(SE['Data as of · Amazon deal recommendations (imported)'].v), vals(EV, 'Event'));
  }

  /* ================= Stage 4 ================= */
  console.log('== Stage 4: Dayparting and Inventory Guard: dated period chips, window and scope on the money boxes, why Spend at risk differs ==');
  {
    const C = DPT.app();
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 1;`);
    const rows = DPT.sample((d, w, h) => [10, 2 + (h % 5), h % 3 ? 20 : 0, h % 3 ? 1 : 0]);   // 2 Nov – 1 Dec
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.parse('2026-12-01T09:30:00Z'), of: 1, trail: [], rows: ${JSON.stringify(rows)} }; DPX.brand = 'SP'; DPX.period = 30;`);
    C.run(`$('paneDaypart').classList.remove('hide'); renderDaypart();`);
    const chips = [...C.els.dpPeriod.innerHTML.matchAll(/data-dpp="(\d+)"[^>]*>([\s\S]*?)<\/button>/g)].map(m => m[1] + ':' + strip(m[2]));
    ok('Dayparting: each period chip says its calendar days, ending on the last uploaded day (1 Dec)', chips.join(' | ') === '7:7 days calendar 25 Nov–1 Dec | 14:14 days calendar 18 Nov–1 Dec | 30:30 days calendar 2 Nov–1 Dec'
      && JSON.stringify(C.run(`[dpSpan('SP', 7), dpSpan('SP', 30)]`)) === JSON.stringify([{ from: '2026-11-25', to: '2026-12-01' }, { from: '2026-11-02', to: '2026-12-01' }]), chips);
    const main = strip(C.els.dpMain.innerHTML);
    ok('…Ad spend and Ad sales say the period and the brand ("calendar 2 Nov–1 Dec · Ridhi")', /Ad spend · calendar 2 Nov–1 Dec · Ridhi \$2,820 /.test(main) && /Ad sales · calendar 2 Nov–1 Dec · Ridhi \$9,600 /.test(main), main.slice(0, 200));
    C.run(`DPX.period = 7; renderDaypart();`);
    ok('…pick 7 days: the boxes follow ("calendar 25 Nov–1 Dec")', /Ad spend · calendar 25 Nov–1 Dec · Ridhi \$/.test(strip(C.els.dpMain.innerHTML)), strip(C.els.dpMain.innerHTML).slice(0, 120));
  }
  {
    const C = IGT.app();
    IGT.fixture(C);
    C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; IG.shown = {}; renderInvGuard();`);
    const h = C.els.igMain.innerHTML, M = C.run('({ risk: IG_M.boxes.risk, n: IG_M.boxes.riskN, lo7: IG_M.lo7, hi7: IG_M.hi7, ok: IG_M.lo7 === sdShift(igSources().today, -7) && IG_M.hi7 === sdShift(igSources().today, -1) })');
    const box = (/data-igbox="risk"[\s\S]*?<\/button>/.exec(h) || [''])[0];
    ok(`Inventory Guard: Spend at risk says what it looks at: "ahead, at the spend of <the last 7 days> · Ridhi", and has an "i"`, M.ok
      && /<span>Spend at risk, 7 days<span class="pk-scope"> · ahead, at the spend of \d+ \w{3}–\d+ \w{3} · Ridhi<\/span><span class="pk-why"[^>]*data-pkwhy="ig-risk"/.test(box), strip(box));
    ok(`…its figure unchanged: ${'$' + M.risk} on ${M.n} products`, box.includes(`<b>$${M.risk.toLocaleString('en-US')}</b>`) && M.risk > 0, strip(box));
    const why = () => strip(C.run('PK_WHY["ig-risk"]()'));
    ok('…its "i": Inventory Guard\'s own figure, and the Overview\'s "not worked out yet" until the Overview is opened', why().includes(`Inventory Guard · Spend at risk, 7 days $${M.risk} (${M.n} products, Ridhi)`)
      && why().includes('Overview · Out of stock, still spending not worked out yet: open the Overview'), why().slice(0, 300));
    C.run('ADS_OOS_FIG = { v: 42.5, n: 2, brands: ["SP"] }');   // what the Overview's check leaves behind once it has run
    ok('…once the Overview has run: its figure beside Inventory Guard\'s, and why they differ', why().includes('Overview · Out of stock, still spending $43 (2 SKUs, Ridhi)')
      && why().includes('One looks back 30 days, the other 7 days ahead'), why().slice(0, 300));
  }
  console.log('== Stage 5: Dayparting — Both brands on the hourly part, the seven ranges, the address ==');
  {
    const C = DPT.app();
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 1;`);
    const rows = DPT.sample((d, w, h) => [10, 2 + (h % 5), h % 3 ? 20 : 0, h % 3 ? 1 : 0]);   // 2 Nov – 1 Dec
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.parse('2026-12-01T09:30:00Z'), of: 1, trail: [], rows: ${JSON.stringify(rows)} };
      DPX.hourly.CPC = { key: 'CPC', brand: 'CPC', uploadedAt: Date.parse('2026-12-01T10:30:00Z'), of: 1, trail: [], rows: ${JSON.stringify(rows)}.map(r => Object.assign({}, r, { cid: 'c' + r.cid, sp: r.sp / 2 })) };
      DPX.brand = 'SP'; DPX.period = 30;`);
    C.run(`$('paneDaypart').classList.remove('hide'); renderDaypart();`);
    const spOne = /Ad spend · calendar 2 Nov–1 Dec · Ridhi \$([\d,]+)/.exec(strip(C.els.dpMain.innerHTML));
    const per = C.els.dpPeriod.innerHTML;
    ok('the period bar: the Ads pages\' seven ranges in order; 7, 14 and 30 days on (data-pkr), the others off with their days and why',
      (per.match(/<button/g) || []).length === 7 && /^<button[^>]*pk-roff[^>]*>Yesterday<small>/.test(per) && /data-dpp="30" data-pkr="30"/.test(per)
      && /title="60 days \([^)]+\): not on this page: it reads the last 7, 14 or 30 days of the hourly upload/.test(per) && per.indexOf('60 days') > per.indexOf('data-dpp="30"') && /13 weeks<small>[^<]+<\/small><\/button>$/.test(per), per.slice(0, 200));
    C.run(`DPX.brand = 'ALL'; renderDaypart();`);
    const main = strip(C.els.dpMain.innerHTML);
    const both = /Ad spend · calendar 2 Nov–1 Dec · both brands \$([\d,]+)/.exec(main);
    ok('Both brands: Ad spend is the two uploads\' hours together (Ridhi $2,820 + Cotton Print Club half of it)', spOne && both && Number(both[1].replace(/,/g, '')) === Math.round(Number(spOne[1].replace(/,/g, '')) * 1.5), [spOne && spOne[1], both && both[1]].join(' / '));
    ok('…the heatmap is drawn; ACoS has no one target to colour by; proposals are each brand\'s own ("—")', /data-dpd="0" data-dph="0"/.test(C.els.dpMain.innerHTML) && /Proposed hour changes — Each brand's own: pick one/.test(main)
      && /Each brand has its own target, schedule and proposals/.test(main) && !/data-dped/.test(C.els.dpMain.innerHTML), main.slice(0, 400));
    ok('…Observe / Review off (a schedule is one brand\'s), Upload off; the data line names both uploads', /data-dpmode="review"[^>]*disabled title="A schedule is one brand's/.test(C.els.dpModeSeg.innerHTML) && C.els.dpUpBtn.disabled === true
      && /Ridhi: to <b>1 Dec<\/b>[\s\S]*Cotton Print Club: to <b>1 Dec<\/b>/.test(C.els.dpDataLine.innerHTML));
    const X = C.run(`dpXlSpec()`);
    ok('…Download Excel: both brands\' files as one ("Ridhi + Cotton Print Club"), a Brand column first', X && X.brand === 'Ridhi + Cotton Print Club' && X.sheets.every(s => !s.cols || s.cols[0].h === 'Brand' || s.cols.some(c => c.h === 'Brand'))
      && X.sheets.some(s => s.rows.some(r => r[0] === 'Ridhi')) && X.sheets.some(s => s.rows.some(r => r[0] === 'Cotton Print Club')), X && X.sheets.map(s => s.name).join());
    // the shared range, from another Ads page
    C.run(`globalThis.__ss = new Map(); globalThis.sessionStorage = { getItem: k => (__ss.has(k) ? __ss.get(k) : null), setItem: (k, v) => __ss.set(k, String(v)) };`);
    C.run(`sessionStorage.setItem('sellora.adsRange', '14'); DPX.period = 30; pkRangeAdopt(String(DPX.period), k => DP.PERIODS.includes(Number(k)), k => { DPX.period = Number(k); });`);
    ok('opening on "14 days" picked on another Ads page: the period follows', C.run('DPX.period') === 14);
    C.run(`sessionStorage.setItem('sellora.adsRange', 'lw'); pkRangeAdopt(String(DPX.period), k => DP.PERIODS.includes(Number(k)), k => { DPX.period = Number(k); });`);
    ok('…"Last full week" (not a period here): stays on 14 days', C.run('DPX.period') === 14);
  }  {
    // Stage 5: with Demo data on, Auto opens as a preview (one brand); off again with the demo, locked on real data.
    const D = DPT.app();
    D.run(`$('paneDaypart').classList.remove('hide'); DSC.ready = true; DPX.brand = 'SP'; renderDaypart();`);
    ok('Stage 5 · Auto on real data: locked as before (disabled, 🔒)', /data-dpmode="auto"[^>]*disabled title="Needs Sellora's hourly job/.test(D.els.dpModeSeg.innerHTML) && /Auto 🔒/.test(D.els.dpModeSeg.innerHTML));
    await D.run('dpDemoSet(true)');
    D.run(`DPX.brand = 'SP'; renderDaypart();`);
    ok('…Demo data on: Auto can be opened ("Auto · preview")', !/data-dpmode="auto"[^>]*disabled/.test(D.els.dpModeSeg.innerHTML) && /Auto · preview/.test(D.els.dpModeSeg.innerHTML));
    D.run(`DPX.autoPrev = true; renderDaypart();`);
    ok('…picked: Auto shown on, the note says what it would do and that nothing runs; the saved mode unchanged', /data-dpmode="auto" aria-pressed="true"/.test(D.els.dpModeSeg.innerHTML)
      && /Auto · demo preview: each hour Sellora's job would apply/.test(D.els.dpModeNote.textContent) && /nothing runs/.test(D.els.dpModeNote.textContent) && D.run(`dpMode('SP')`) !== 'auto');
    await D.run('dpDemoSet(false)');
    D.run(`renderDaypart();`);
    ok('…Back to real data: the preview gone, Auto locked again', D.run('DPX.autoPrev') === false && /data-dpmode="auto"[^>]*disabled/.test(D.els.dpModeSeg.innerHTML));
  }  console.log('== Stage 6: one page layout — Inventory Guard, Deal Calendar, PPC History ==');
  {
    // The order of each pane's blocks in index.html: Header · Data line · Controls · Tiles · … · Footer.
    const html = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const kids = pane => {
      const at = html.indexOf(`id="${pane}"`), re = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g;
      re.lastIndex = html.lastIndexOf('<', at);
      const out = []; let depth = 0, m;
      while ((m = re.exec(html))) {
        const t = m[2].toLowerCase();
        if (['input', 'br', 'img', 'hr'].includes(t) || m[4]) continue;
        if (m[1]) { depth--; if (depth === 0) break; continue; }
        if (depth === 1) out.push(((/\bid="([^"]+)"/.exec(m[3]) || [])[1] ? '#' + /\bid="([^"]+)"/.exec(m[3])[1] : '') + ((/\bclass="([^"]+)"/.exec(m[3]) || [])[1] ? '.' + /\bclass="([^"]+)"/.exec(m[3])[1].split(/\s+/).join('.') : '')
          + ((/data-pk(head|foot)="([^"]+)"/.exec(m[3]) || [])[0] ? '[' + /data-pk(head|foot)="([^"]+)"/.exec(m[3])[0] + ']' : ''));
        depth++;
      }
      return out;
    };
    const I = kids('paneInvguard'), D = kids('paneDeals'), P = kids('panePpch');
    ok('Inventory Guard: Header · Data line · the demo note · Controls (sticky) · the page (boxes, cards, forecast, the table) · Footer', I[0] === '.pk-head[data-pkhead="invguard"]' && I[1] === '#igAsOf.ads-asofs'
      && I[2] === '#igDemoNote.dp-demo.hide' && I[3] === '.card.sta-barcard.pk-controls' && I[4] === '#igMain' && I[5] === '.pk-foot[data-pkfoot="invguard"]', I.join(' '));
    ok('Deal Calendar: Header · Data line · Controls (sticky) · the summary tiles · the modes\' tables · Footer', D[0] === '.pk-head[data-pkhead="deals"]' && D[1] === '#dDataLine' && D[2] === '.card.pk-controls'
      && D[3] === '#dKpis.kpis' && D[D.length - 1] === '.pk-foot[data-pkfoot="deals"]', D.join(' '));
    ok('PPC History: Header · Data line · Controls (sticky) · the strip · the table · Footer', P[0] === '.pk-head[data-pkhead="ppch"]' && P[1] === '#ppchAsOf.ads-asofs' && P[2] === '.card.pk-controls'
      && P[3] === '#ppchSum.sta-sum' && P[4] === '.card.sta-tcard' && P[5] === '.pk-foot[data-pkfoot="ppch"]', P.join(' '));
    ok('…every id once (the new ones too)', ['igAsOf', 'igDemoNote', 'igMain', 'igSel', 'dDataLine', 'dKpis', 'dPlanTable', 'dDoneCols', 'dHdaCols', 'ppchAsOf', 'ppchSum', 'ppchTable', 'ppchCols']
      .every(id => (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
  }
  {
    // Inventory Guard: the table framed (Status, its last column, never hidden), the picker in its heading; past 500
    // products, pages of 500 — back to the first when the sort changes.
    const C = IGT.app();
    IGT.fixture(C);
    C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; IG.shown = {}; renderInvGuard();`);
    const h0 = C.els.igMain.innerHTML;
    ok('Inventory Guard: the table has its id and the Columns picker\'s place; framed after each draw (Status never hidden)', /<table id="igTable" class="xl ig-table">/.test(h0) && /<span id="igCols" class="pk-colhost"><\/span><\/div>/.test(h0)
      && C.run(`JSON.stringify(PK_TBL.igTable)`) === JSON.stringify({ page: 'invguard', act: true, picker: 'igCols' }) && !/data-pkpg/.test(h0), C.run(`JSON.stringify(PK_TBL.igTable)`));
    const real = C.run(`igTableRows(IG_M).length`);
    C.run(`(() => { const one = igTableRows; igTableRows = M => { const r = one(M); return Array.from({ length: 1203 }, (_, i) => Object.assign({}, r[i % r.length], { asin: 'B0X' + String(i).padStart(7, '0') })); }; })()`);
    C.run(`IG.shown = {}; renderInvGuard();`);
    const rows = h => (h.match(/<tr class="rb-row ig-tr"/g) || []).length;
    const h1 = C.els.igMain.innerHTML;
    ok('…1,203 products: 500 on the page, "Rows 1–500 of 1,203 products · 500 a page", the count in the heading all 1,203', rows(h1) === 500 && /Rows 1–500 of 1,203 products · 500 a page/.test(h1)
      && /<b>Products <span class="rb-count">1,203<\/span><\/b>/.test(h1) && /<div data-igpgt="igTable"><nav class="pk-pager"/.test(h1), [rows(h1), real]);
    C.run(`IG.pgs.igTable.pg = 2; IG.shown = {}; renderInvGuard();`);
    const h2 = C.els.igMain.innerHTML;
    ok('…page 3: rows 1,001–1,203, the 203 left', rows(h2) === 203 && /Rows 1,001–1,203 of 1,203 products/.test(h2) && /data-igopen="B0X0001000"/.test(h2) && !/data-igopen="B0X0000999"/.test(h2));
    C.run(`IG.sort = { k: 'title', dir: 1 }; IG.shown = {}; renderInvGuard();`);
    ok('…another sort: back to the first page', /Rows 1–500 of 1,203 products/.test(C.els.igMain.innerHTML) && C.run('IG.pgs.igTable.pg') === 0);
    const src = fs.readFileSync(path.join(APP, 'ads', 'inv-guard.js'), 'utf8');
    ok('…the page buttons are wired (data-pkpg inside the table\'s data-igpgt); under Both brands the picker and the pages do not open a brand', /e\.target\.closest\('\[data-igpgt\] \[data-pkpg\]'\)/.test(src)
      && /\[data-igrs\],\[data-igfo\],\.pk-colpick,\[data-pkpg\]'\)\) return false;/.test(src));
    C.run(`IG.brand = 'ALL'; IG.shown = {}; renderInvGuard();`);
    const hb = C.els.igMain.innerHTML;
    ok('…Both brands: each brand\'s table its own id and picker (no id twice)', /<table id="igTableSP" class="xl ig-table">/.test(hb) && /<span id="igColsSP" class="pk-colhost">/.test(hb) && !/id="igTable"/.test(hb) && !/id="igCols"/.test(hb));
  }
  {
    // PPC History: framed after each draw, Open (its last column) never hidden, the picker in #ppchCols.
    const { C, $ } = PHT.setup({ names: ['PK_TBL'] });
    $('panePpch').classList.remove('hide');
    C.renderPpch();
    ok('PPC History: the table framed, Open never hidden, the picker beside the title', JSON.stringify(C.PK_TBL.ppchTable) === JSON.stringify({ page: 'ppch', act: true, picker: 'ppchCols' }), JSON.stringify(C.PK_TBL.ppchTable));
  }
  {
    // Deal Calendar: the data line; Completed and HDA framed with their pickers.
    const C = deals();
    dealsFixture(C);
    C.run(`DEALS.at = '2026-12-01 09:30'; dSetMode('done')`);
    const dl = C.els.dDataLine.innerHTML;
    ok('Deal Calendar: the data line — the trends (not read here: grey), the recommendations file uploaded (no age flag), the BSR week', /pk-dline/.test(dl) && /Sales and ad trends <b>not read yet<\/b>/.test(dl)
      && /title="Recommendations file: up to date"><i class="pk-dot" aria-hidden="true"><\/i>Recommendations file <b>uploaded 1 Dec, /.test(dl) && /BSR snapshot/.test(dl) && !/over 24 h old/.test(dl), dl);
    ok('…Completed framed, its picker in #dDoneCols', C.run(`JSON.stringify(PK_TBL.dDoneTable)`) === JSON.stringify({ page: 'deals-done', picker: 'dDoneCols' }));
    C.run(`dSetMode('hda')`);
    ok('…HDA framed, its picker in #dHdaCols', C.run(`JSON.stringify(PK_TBL.dHdaTable)`) === JSON.stringify({ page: 'deals-hda', picker: 'dHdaCols' }));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
