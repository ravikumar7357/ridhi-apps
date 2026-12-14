/* REIMBURSEMENT · "DOWNLOAD EXCEL", THE ASIN ON EVERY PRODUCT, THE PARENT ASIN FILTER (3 Dec 2026): Overview (rbXlSpec, 'reimb'),
 * To Claim (rbqXlSpec, 'rbclaim') and Shipments (rbshXlSpec, 'rbship'), over the real files in one sandbox (core/page-kit first,
 * then sales-dashboard, ads-numbers, search-terms, ppc-history, reimb-core, -sample, -data, -overview, -claim, -ship). The .xlsx
 * is written by the page kit with the REAL zip helpers (lcZip, lcXml, lcColName, sliced from listing/listing-content.js) and
 * caught at the download, then unzipped and read back.
 *   node tests/xl-reimb-test.js
 * Covers, per page: the ASIN on every product row (the sheet and the screen's links); the same rows, in the same order, as the
 * screen (every row, not only the first 10 / 50) and totals equal to the boxes; numbers stored as numbers (money, int, date,
 * pct styles, not text); the Summary's window dates and the filters applied; DEMO in the file name and the Summary for the demo
 * data (and not for real data); one sheet per card on Overview; a well-formed file (every XML part parses). And: the search
 * finds a parent ASIN typed in lower case, other searches find what they found before, and the Parent ASIN filter narrows the
 * rows (never the boxes). */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const read = p => fs.readFileSync(path.join(APP, p), 'utf8');
const FILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/search-terms.js', 'ads/ppc-history.js', 'reimb/reimb-core.js', 'reimb/reimb-sample.js',
  'reimb/reimb-data.js', 'reimb/reimb-overview.js', 'reimb/reimb-claim.js', 'reimb/reimb-ship.js'];
const SRC = FILES.map(f => `/* ${f} */\n` + read(f)).join('\n;\n');

// The real zip writer the app uses (listing-content.js), as tests/ngram-test.js takes it.
const LCS = read('listing/listing-content.js');
const LC = new Function(LCS.slice(LCS.indexOf('const LC_CRC'), LCS.indexOf('/** One sheet, a bold frozen heading')) + '\nreturn { lcZip, lcXml, lcColName };')();

function makeEl(id) {
  const cls = new Set(/^pane|Dlg$|Drawer$|Legend$|^pkToast$/.test(id) ? ['hide'] : []);
  return { id, value: '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, disabled: false, title: '', options: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null,
    insertAdjacentHTML() {}, appendChild() {}, scrollIntoView() {} };
}
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
let STUBS = [];
// The sandbox: every download is kept in ctx.dl ({ name, bytes, type }); the clock is 24 Nov 2026 (the sample's day).
function app(o) {
  o = o || {};
  for (let tries = 0; tries < 300; tries++) {
    const els = {}, store = {}, dl = [];
    let last = null;
    const $ = id => els[id] || (els[id] = makeEl(id));
    class DlURL extends URL {}
    DlURL.createObjectURL = b => { last = b; return 'blob:' + dl.length; };
    DlURL.revokeObjectURL = () => {};
    const base = {
      __now: Date.parse('2026-11-24T12:00:00Z'), $, els, store, dl, console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap, Number, String, Object,
      Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, TextEncoder, TextDecoder, Uint8Array, DataView, ArrayBuffer,
      lcZip: LC.lcZip, lcXml: LC.lcXml, lcColName: LC.lcColName,
      Blob: class { constructor(p, op) { this.p = p; this.type = op && op.type; } },
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: makeEl('body'),
        createElement: () => { const a = makeEl('a'); a.click = () => dl.push({ name: a.download, bytes: last && last.p[0], type: last && last.type }); return a; } },
      window: { addEventListener() {}, open() {} },
      navigator: { userAgent: '', userAgentData: { platform: 'Windows', brands: [{ brand: 'Google Chrome', version: '158' }] } }, location: { search: o.search || '', pathname: '/', hash: '#reimb', href: 'http://localhost:5000/' + (o.search || '') + '#reimb' }, URL: DlURL,
      history: { state: null, replaceState(st, t, u) { this.last = u; base.location.search = (String(u).match(/\?[^#]*/) || [''])[0]; } },
      ME: { email: 'asha.verma@example.com', admin: true, tabs: ['reimb'] }, auth: { currentUser: { uid: 'u1', getIdToken: async () => 'tok' } },
      fetch: async () => { throw new Error('nothing may call out'); }, db: {}, doc: (d, c, id) => ({ c, id }), collection: (d, c) => ({ c }),
      getDoc: async () => ({ exists: () => false, data: () => ({}) }), getDocs: async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
      setDoc: async () => { throw new Error('not expected'); }, deleteDoc: async () => {}, onSnapshot: () => () => {},
      indexedDB: { open: () => { throw new Error('no IndexedDB here'); } }, baCall: async () => { throw new Error('nothing cached'); }, COST: {},
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(SRC, ctx, { filename: 'xl-reimb.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      ctx.run(`RBC.where = 'local'; RBC.recs = new Map();`);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !STUBS.includes(m[1])) { STUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}

/* ---------- reading the .xlsx back ---------- */
// A stored zip (lcZip writes it uncompressed) → { name: text }.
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
// Well-formed XML: every tag closed in order, no stray "&" (as tests/page-kit-test.js checks it).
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
const colIx = s => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const unXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
// A sheet's XML → rows of cells { v, s, num } by column (num: written as a number, not as text).
function sheetRows(xml) {
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/g)].map(m => {
    const row = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"( t="inlineStr")?(?: s="(\d+)")?>(?:<v>(.*?)<\/v>|<is><t[^>]*>(.*?)<\/t><\/is>)<\/c>/g)) {
      row[colIx(c[1])] = { v: c[2] ? unXml(c[5]) : Number(c[4]), s: Number(c[3] || 0), num: !c[2] };
    }
    return row;
  });
}
// Run a page's "Download Excel" (the kit's pkExportRun, as a click on [data-pkxl] does) → the file read back:
// { name, names, raw: { sheet: rows }, rows: { sheet: [{ heading: cell }] }, sum: { label: cell }, z }.
function xl(C, key) {
  C.dl.length = 0;
  const msg = C.run(`(() => { const b = pkExportRun(${JSON.stringify(key)}); return typeof b === 'string' ? b : ''; })()`);
  const f = C.dl[0];
  if (!f) throw new Error('no download for ' + key + ': ' + msg);
  const z = unzip(f.bytes);
  const names = [...z['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => unXml(m[1]));
  const raw = {}, rows = {};
  names.forEach((n, i) => {
    raw[n] = sheetRows(z[`xl/worksheets/sheet${i + 1}.xml`]);
    const head = (raw[n][0] || []).map(c => (c ? c.v : ''));
    rows[n] = raw[n].slice(1).map(r => Object.fromEntries(head.map((h, j) => [h, r[j] || null])));
  });
  const sum = {};
  raw.Summary.slice(1).forEach(r => { if (r[0]) sum[r[0].v] = r[1] || null; });
  return { name: f.name, type: f.type, names, raw, rows, sum, z };
}
const V = c => (c ? c.v : null);
const col = (rows, h) => rows.map(r => V(r[h]));
const total = (rows, h) => Math.round(rows.reduce((t, r) => t + (Number(V(r[h])) || 0), 0) * 100) / 100;
const near = (a, b, tol) => Math.abs((Number(a) || 0) - (Number(b) || 0)) <= (tol == null ? 0.011 : tol);
const serial = iso => (Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;
const isoOf = ms => new Date(ms).toISOString().slice(0, 10);
// Every part of the zip is well-formed XML.
const allWell = f => Object.entries(f.z).filter(([n]) => /\.(xml|rels)$/.test(n)).map(([n, x]) => [n, wellFormed(x)]).filter(([, e]) => e);
// The cells of a heading that hold something are all numbers with this style.
const typed = (rows, h, s) => { const cs = rows.map(r => r[h]).filter(Boolean); return cs.length > 0 && cs.every(c => c.num && c.s === s && typeof c.v === 'number' && isFinite(c.v)); };
const fails = C => Object.values(C.els).filter(e => /rb-fail/.test(e.innerHTML)).map(e => e.id + ': ' + e.innerHTML.replace(/<[^>]+>/g, ' ').slice(0, 160));

// The sample (demo) on every page, its case records too (as rbCasesLoad loads them for the sample).
function sampleApp() {
  const C = app({ search: '?sample=1' });
  C.run(`RBD = rbSampleData(); RBC.where = 'sample'; RBC.recs = new Map(RBD.sampleCases.map(r => [r.id, r]));`);
  return C;
}

// A small real account (not the demo), today 24 Nov 2026: one brand, a shipment short on two SKUs, a lost unit, a payout; the
// parent ASINs come from the app's own cache (Search Term Analysis's ad groups), not from the data.
const TODAY = '2026-11-24', D = 864e5, t0 = Date.parse(TODAY + 'T00:00:00Z');
const ago = n => new Date(t0 - n * D).toISOString().slice(0, 10);
function realApp() {
  const C = app();
  const item = (a, s, r) => ({ sku: 'S-' + a, asin: a, fnsku: 'F' + a, title: 'Title ' + a, shipped: s, received: r, recvExport: r, recvLedger: null, foundLater: 0 });
  const d = { sample: false, source: 'upload', asOf: TODAY, costs: { A1: { sourcing: 5, landed: 7 }, A2: { sourcing: 4, landed: 6 }, A3: { sourcing: 3, landed: 4 } },
    have: { inbound: true, payouts: true, ledger: true }, from: { inbound: 'upload', payouts: 'upload', ledger: 'upload' },
    inbound: [{ brand: 'SP', shipmentId: 'FBAREAL1', name: 'Restock 1', status: 'CLOSED', createdAt: ago(40), deliveredAt: ago(30), closedAt: ago(27), items: [item('A1', 100, 90), item('A2', 50, 47), item('A3', 20, 20)] },
      { brand: 'SP', shipmentId: 'FBAREAL2', name: 'Restock 2', status: 'CLOSED', createdAt: ago(35), deliveredAt: ago(25), closedAt: ago(22), items: [item('A3', 30, 28)] }],
    payouts: [{ brand: 'SP', date: ago(5), reimbId: 'R1', caseId: null, orderId: null, sku: 'S-A3', asin: 'A3', fnsku: 'FA3', title: 'T', reason: 'Lost_Warehouse', cashUnits: 1, invUnits: 0, amount: 4, original: null }],
    ledger: [{ brand: 'SP', date: ago(20), fnsku: 'FA2', sku: 'S-A2', asin: 'A2', title: 'T', kind: 'lost', units: -1, qty: -1, txnId: 'L1' }] };
  C.run(`RBD = ${JSON.stringify(d)}; ST.ag = { SP: { parent: { A1: 'PX', A2: 'PX', A3: 'PY' } } };`);
  return C;
}

(async () => {
  console.log('== 1. Overview (the sample): Do this week, one sheet per card, the Summary ==');
  {
    const C = sampleApp();
    C.run(`$('paneReimb').classList.remove('hide'); renderReimb();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const today = C.run('rbToday()'), P = C.run('rbPeriod(RBS.period, rbToday(), RBS.from, RBS.to)');
    const items = C.run('rbItems(RBD, RBC.recs, rbToday())'), o = C.run("rbOverview(rbItems(RBD, RBC.recs, rbToday()), RBD, RBC.recs, rbPeriod(RBS.period, rbToday(), RBS.from, RBS.to), rbToday(), 'ALL')"), rows = C.rbWeekRows(items);
    const f = xl(C, 'reimb');
    ok('the file: Sellora_<page>_DEMO_<brand>_<from>_<to>.xlsx, the period\'s own dates', f.name === `Sellora_ReimbursementOverview_DEMO_All_${isoOf(P.from)}_${isoOf(P.to)}.xlsx`, f.name);
    ok('…a spreadsheet', /spreadsheetml/.test(f.type));
    ok('well-formed: every XML part parses', allWell(f).length === 0 && Object.keys(f.z).length >= 6, allWell(f));
    const CARDS = ['Do this week', 'Owed now', 'Expiring in 14 days', 'Recovered', 'Underpaid', 'Open cases', 'Lost to deadlines', 'Payouts by month', 'Most-lost products'];
    ok('one sheet per card, after the Summary: ' + CARDS.join(', '), JSON.stringify(f.names) === JSON.stringify(['Summary'].concat(CARDS)), f.names);
    const W = f.rows['Do this week'];
    ok('Do this week: every row (not only the 10 shown), in the screen\'s order', rows.length > 10 && W.length === rows.length && col(W, 'Item').join() === rows.map(i => i.itemKey).join(), [W.length, rows.length]);
    ok('…the product first: ASIN, Parent ASIN, SKU, Title', f.raw['Do this week'][0].slice(0, 4).map(V).join() === 'ASIN,Parent ASIN,SKU,Title');
    ok('…an ASIN on every row', W.every(r => /^B0SAMPLE\d\d(, B0SAMPLE\d\d)*$/.test(V(r.ASIN) || '')), col(W, 'ASIN').filter(a => !/^B0SAMPLE/.test(a || '')));
    ok('…the parent ASIN where the product has one (the sample\'s families)', W.some(r => V(r['Parent ASIN']) === 'B0SAMPLEPA') && W.filter(r => V(r.ASIN) === 'B0SAMPLE07').every(r => V(r['Parent ASIN']) == null));
    ok('…a next step on every row', W.every(r => (V(r['Next step']) || '').length > 5));
    ok('…numbers as numbers: Value $ money, Units int, Deadline a date', typed(W, 'Value $', 2) && typed(W, 'Units still owed', 4) && typed(W, 'Deadline', 6));
    ok('…a deadline read back is the item\'s day', W.every((r, i) => !r.Deadline || r.Deadline.v === serial(isoOf(rows[i].deadline))));
    const S = f.sum;
    ok('Summary: DEMO first, and says so', V(f.raw.Summary[1][0]) === 'DEMO' && /Demo data/.test(V(S.DEMO)));
    ok('…page, brand, the window with its dates (From / To as dates)', V(S.Page) === 'Reimbursement · Overview' && V(S.Brand) === 'All' && /the last 30 days/.test(V(S.Window))
      && S.From.s === 6 && S.From.v === serial(isoOf(P.from)) && S.To.v === serial(isoOf(P.to)) && isoOf(P.to) === TODAY);
    ok('…the sources with their as-of', /rows up to 2026-1\d-\d\d · demo data/.test(V(S['Data as of · Shipment contents'])) && /demo data/.test(V(S['Data as of · Reimbursements report'])) && !!S['Data as of · Case records']);
    ok('…no filter: "none"', V(S['Filters applied']) === 'none', V(S['Filters applied']));
    ok('…rows per sheet', V(S['Rows · Do this week']) === rows.length && V(S['Rows · Owed now']) === o.owed.n);
    ok('totals = the boxes: Owed now $, items, units', near(V(S['Owed now $']), o.owed.v) && V(S['Owed now · items']) === o.owed.n && V(S['Owed now · units']) === o.owed.units && S['Owed now $'].s === 2 && S['Owed now · items'].s === 4);
    ok('…the box on screen says the same', C.els.rbBoxes.innerHTML.includes(C.run('rbM0')(V(S['Owed now $']))) && C.els.rbBoxes.innerHTML.includes(C.run('rbM0')(V(S['Recovered $']))));
    ok('…Expiring, Recovered (both parts), Open cases, Lost to deadlines', near(V(S['Expiring in 14 days $']), o.expiring.v) && near(V(S['Recovered $']), o.recovered.all)
      && near(V(S['Recovered · through our cases $']) + V(S['Recovered · paid by Amazon itself $']), o.recovered.all) && V(S['Open cases']) === o.open.n && near(V(S['Lost to deadlines $']), o.lost.v));
    ok('each card\'s sheet adds up to its box: Owed now, Expiring, Recovered, Lost to deadlines, Open cases', near(total(f.rows['Owed now'], 'Value $'), o.owed.v, 0.05) && total(f.rows['Owed now'], 'Units still owed') === o.owed.units
      && f.rows['Expiring in 14 days'].length === o.expiring.n && near(total(f.rows.Recovered, 'Amount $'), o.recovered.all, 0.05) && f.rows.Recovered.length === o.recovered.n
      && f.rows['Lost to deadlines'].length === o.lost.n && near(total(f.rows['Lost to deadlines'], 'Value $'), o.lost.v, 0.05) && f.rows['Open cases'].length === o.open.n,
    [total(f.rows['Owed now'], 'Value $'), o.owed.v, f.rows.Recovered.length, o.recovered.n]);
    ok('…Do this week\'s total in the Summary', V(S['Do this week · rows']) === rows.length && near(V(S['Do this week · value $']), total(W, 'Value $'), 0.05));
    ok('…the Recovered payouts: ASIN, a date, the amount as money', f.rows.Recovered.every(r => /^B0SAMPLE/.test(V(r.ASIN) || '')) && typed(f.rows.Recovered, 'Date', 6) && typed(f.rows.Recovered, 'Amount $', 2));
    ok('…Payouts by month: 12 months, the months as dates', f.rows['Payouts by month'].length === 12 && typed(f.rows['Payouts by month'], 'Month', 6) && typed(f.rows['Payouts by month'], 'Paid in all $', 2));
    const ML = f.rows['Most-lost products'], ml = C.run("rbMostLost(RBD, rbToday(), 'ALL', 10)");
    ok('…Most-lost products: the ASIN, % paid back as a percent (points / 100), a next step', ML.length === ml.length && ML.every(r => /^B0SAMPLE/.test(V(r.ASIN) || '') && V(r['Next step']))
      && typed(ML, '% paid back', 3) && ML.every((r, i) => !r['% paid back'] || near(r['% paid back'].v, ml[i].pct / 100, 1e-9)));
    ok('…Open cases: the product, the case ID, the estimate as money', f.rows['Open cases'].every(r => V(r['Case ID']) && /^B0SAMPLE/.test(V(r.ASIN) || '')) && typed(f.rows['Open cases'], 'Estimate $', 2));
    // The screen: the ASIN linked on every product row; the Parent ASIN filter with the chips.
    ok('the screen: the ASIN linked on the rows (pk-asin, amazon.com/dp)', /class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0SAMPLE\d\d"/.test(C.els.rbTable.innerHTML)
      && (C.els.rbTable.innerHTML.match(/class="pk-asin"/g) || []).length >= 10);
    ok('…the Parent ASIN filter drawn with the chips: All and the parents', /<select data-rbpar="1" aria-label="Parent ASIN">/.test(C.els.rbChips.innerHTML) && /<option value="B0SAMPLEPA">/.test(C.els.rbChips.innerHTML));
    // The filter: a parent picked narrows the list and the sheet; the boxes stay the brand's.
    const boxes = C.els.rbBoxes.innerHTML;
    C.run(`RBS.par = 'B0SAMPLEPB'; RBS.type = ''; renderReimb();`);
    const rowsP = C.rbWeekRows(items), fP = xl(C, 'reimb');
    ok('Parent ASIN B0SAMPLEPB: only its products (B0SAMPLE03, 04), fewer rows', rowsP.length > 0 && rowsP.length < rows.length
      && rowsP.every(i => C.run('rbAsinsOf')(i).some(a => a === 'B0SAMPLE03' || a === 'B0SAMPLE04')), rowsP.map(i => i.itemKey));
    ok('…the sheet is those rows, the filter named in the Summary, the boxes unchanged', fP.rows['Do this week'].length === rowsP.length
      && /Do this week · parent ASIN: B0SAMPLEPB/.test(V(fP.sum['Filters applied'])) && C.els.rbBoxes.innerHTML === boxes && near(V(fP.sum['Owed now $']), o.owed.v));
    ok('…the select shows it picked', /<option value="B0SAMPLEPB" selected>/.test(C.els.rbChips.innerHTML));
    C.run(`RBS.par = 'B0NOTHERE'; renderReimb();`);
    ok('…a parent not among the products goes back to All', C.run('RBS.par') === '' && C.rbWeekRows(items).length === rows.length);
    C.run(`RBS.type = 'lost'; RBS.expired = true; renderReimb();`);
    const fT = xl(C, 'reimb');
    ok('…the list\'s own choices named: type, expired', /Do this week · type: Lost in the warehouse/.test(V(fT.sum['Filters applied'])) && /Do this week · expired: shown/.test(V(fT.sum['Filters applied'])), V(fT.sum['Filters applied']));
    C.run(`RBS.type = ''; RBS.expired = false; RBS.period = '90'; renderReimb();`);
    const P90 = C.run('rbPeriod(RBS.period, rbToday(), RBS.from, RBS.to)'), f90 = xl(C, 'reimb');
    ok('…another period: its own From in the name and the Summary', f90.name.includes(`_${isoOf(P90.from)}_${TODAY}.xlsx`) && f90.sum.From.v === serial(isoOf(P90.from)) && /the last 90 days/.test(V(f90.sum.Window)));
    ok('no data loaded: nothing to download (the kit says so)', (() => { const E = app(); return E.run(`RBD = null; String(pkExportRun('reimb'))`) .includes('Nothing to download') && E.dl.length === 0; })());
  }

  console.log('== 2. Overview on real data: no DEMO, the parent from the app\'s cache ==');
  {
    const C = realApp();
    C.run(`RBS.brand = 'SP'; $('paneReimb').classList.remove('hide'); renderReimb();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const f = xl(C, 'reimb'), W = f.rows['Do this week'];
    ok('no DEMO in the file name or the Summary; the brand named (Ridhi)', !/DEMO/.test(f.name) && !f.sum.DEMO && V(f.sum.Brand) === 'Ridhi' && /^Sellora_ReimbursementOverview_Ridhi_/.test(f.name), f.name);
    ok('…the sources: uploaded, with their last day', /rows up to 2026-1\d-\d\d · uploaded/.test(V(f.sum['Data as of · Shipment contents'])), V(f.sum['Data as of · Shipment contents']));
    const inb = W.find(r => V(r.Type) === 'Inbound shortage' || /FBAREAL1/.test(V(r.Item) || ''));
    ok('the inbound row: both short ASINs, their parent from Search Term Analysis\'s cache (pkParent)', inb && V(inb.ASIN) === 'A1, A2' && V(inb['Parent ASIN']) === 'PX' && V(inb.SKU) === 'S-A1, S-A2', inb && [V(inb.ASIN), V(inb['Parent ASIN'])]);
    ok('well-formed', allWell(f).length === 0, allWell(f));
  }

  console.log('== 3. To Claim (the sample): the table as filtered, SKU lines, the boxes, search and the parent filter ==');
  {
    const C = sampleApp();
    C.run(`$('paneRbclaim').classList.remove('hide'); renderRbclaim();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const items = C.run('rbItems(RBD, RBC.recs, rbToday())'), rows = C.rbqRows(items), mine = C.run('rbqMine')(items);
    const f = xl(C, 'rbclaim'), T = f.rows['Inbound shortages'];
    ok('the file: DEMO, today (no From: To Claim has no period)', f.name === `Sellora_ReimbursementToClaim_DEMO_All_${TODAY}.xlsx` && !f.sum.From && f.sum.To.v === serial(TODAY) && f.sum.To.s === 6, f.name);
    ok('well-formed: every XML part parses', allWell(f).length === 0, allWell(f));
    ok('sheets: Summary, the type\'s table, its SKU lines', JSON.stringify(f.names) === JSON.stringify(['Summary', 'Inbound shortages', 'SKU lines']), f.names);
    ok('the table: the rows of the screen, in its order', rows.length > 0 && T.length === rows.length && col(T, 'Item').join() === rows.map(i => i.itemKey).join());
    ok('…the product first, the ASIN on every row', f.raw['Inbound shortages'][0].slice(0, 4).map(V).join() === 'ASIN,Parent ASIN,SKU,Title' && T.every(r => /^B0SAMPLE/.test(V(r.ASIN) || '')));
    ok('…numbers as numbers (Value $, Units, Shipped, Deadline)', typed(T, 'Value $', 2) && typed(T, 'Units still owed', 4) && typed(T, 'Shipped', 4) && typed(T, 'Deadline', 6));
    const SK = f.rows['SKU lines'];
    ok('SKU lines: every SKU of those shipments, the shipment first, then the product', SK.length === rows.reduce((t, i) => t + (i.allSkus || []).length, 0)
      && f.raw['SKU lines'][0].slice(0, 6).map(V).join() === 'Shipment ID,Start date,ASIN,Parent ASIN,SKU,Title' && SK.every(r => /^B0SAMPLE/.test(V(r.ASIN) || '')) && typed(SK, 'Shipped', 4));
    const claim = mine.filter(i => i.status === 'claim'), exp = claim.filter(i => i.daysLeft <= 14), wait = mine.filter(i => i.status === 'wait');
    const sv = l => l.reduce((t, i) => t + (i.value || 0), 0);
    ok('totals = the boxes: Can claim now, Expiring, Waiting (and the box shows it)', near(V(f.sum['Can claim now $']), sv(claim)) && V(f.sum['Can claim now · items']) === claim.length
      && near(V(f.sum['Expiring in 14 days $']), sv(exp)) && V(f.sum['Waiting on Amazon · items']) === wait.length && C.els.rbqBoxes.innerHTML.includes(C.run('rbM0')(V(f.sum['Can claim now $']))));
    ok('…the table\'s own totals', V(f.sum['Table · rows']) === rows.length && near(V(f.sum['Table · value $']), total(T, 'Value $'), 0.05) && V(f.sum['Table · units still owed']) === total(T, 'Units still owed'));
    ok('…the filters: type and status named', /Type: Inbound shortages/.test(V(f.sum['Filters applied'])) && /Status: Claim now/.test(V(f.sum['Filters applied'])), V(f.sum['Filters applied']));
    ok('the screen: the ASIN linked; the Parent ASIN filter with the table\'s tools', /class="pk-asin"/.test(C.els.rbqTable.innerHTML) && /<select data-rbqpar="1"/.test(C.els.rbqFocus.innerHTML));
    // Search: a parent ASIN typed in lower case finds its products' rows; an ASIN in lower case; other searches unchanged.
    const all = C.rbqRows(items, { st: 'claim', expired: true, arch: true, q: '' });
    const pa = C.rbqRows(items, { q: 'b0samplepa', expired: true, arch: true });
    ok('search "b0samplepa" (a parent, lower case): the rows of B0SAMPLE01 / 02', pa.length > 0 && pa.every(i => (i.allSkus || i.skus || []).some(x => /B0SAMPLE0[12]/.test(x.asin))), pa.map(i => i.itemKey));
    const a4 = C.rbqRows(items, { q: '  b0sample04 ' });
    ok('search "b0sample04" (an ASIN, lower case): the shipments holding it', a4.length > 0 && a4.every(i => (i.allSkus || []).some(x => x.asin === 'B0SAMPLE04')));
    const hay = q => C.rbqRows(items, { q: '' }).filter(i => C.rbqHay(i).includes(q));
    ok('other searches find what they found before (a SKU part, a shipment ID part)', ['rh-tc', 'sample03'].every(q => C.rbqRows(items, { q }).map(i => i.key).join() === hay(q).map(i => i.key).join()));
    C.run(`RBQ.par = 'B0SAMPLEPA'; renderRbclaim();`);
    const rP = C.rbqRows(items), fP = xl(C, 'rbclaim');
    ok('Parent ASIN B0SAMPLEPA: fewer rows, each holding one of its products; the sheet the same; named in the Summary', rP.length > 0 && rP.length <= rows.length
      && rP.every(i => C.run('rbAsinsOf')(i).some(a => C.rbParentOf(a, i.brand) === 'B0SAMPLEPA')) && fP.rows['Inbound shortages'].length === rP.length
      && /Parent ASIN: B0SAMPLEPA/.test(V(fP.sum['Filters applied'])) && near(V(fP.sum['Can claim now $']), sv(claim)));
    C.run(`RBQ.par = ''; RBQ.type = 'lost'; renderRbclaim();`);
    const fL = xl(C, 'rbclaim'), L = fL.rows['Lost in the warehouse'], rL = C.rbqRows(items);
    ok('another type: its own sheet (no SKU lines), every row, the ASIN and the event', JSON.stringify(fL.names) === JSON.stringify(['Summary', 'Lost in the warehouse']) && L.length === rL.length
      && L.every(r => /^B0SAMPLE/.test(V(r.ASIN) || '') && V(r.Event)) && /Type: Lost in the warehouse/.test(V(fL.sum['Filters applied'])));
  }

  console.log('== 4. Shipments (the sample): the table as sorted, SKU lines, Find missing units, the boxes ==');
  {
    const C = sampleApp();
    C.run(`RBSH.period = '12'; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const M = C.run('RBSH_M'), rows = C.rbshSort(C.rbshRows(M), C.run('RBSH.sort'));
    const from = isoOf(C.run('rbshFrom')(M.t0, '12'));
    const f = xl(C, 'rbship'), SH = f.rows.Shipments, SK = f.rows['SKU lines'];
    ok('the file: DEMO, the period\'s own dates (created in the last 12 months)', f.name === `Sellora_ReimbursementShipments_DEMO_All_${from}_${TODAY}.xlsx` && f.sum.From.v === serial(from) && f.sum.To.v === serial(TODAY)
      && /last 12 months/.test(V(f.sum.Window)), f.name);
    ok('well-formed: every XML part parses', allWell(f).length === 0, allWell(f));
    ok('sheets: Summary, Shipments, SKU lines', JSON.stringify(f.names) === JSON.stringify(['Summary', 'Shipments', 'SKU lines']), f.names);
    ok('Shipments: every row, in the screen\'s sort', rows.length > 0 && SH.length === rows.length && col(SH, 'Shipment ID').join() === rows.map(s => s.id).join());
    ok('…the shipment and its dates first, then the products', f.raw.Shipments[0].slice(0, 13).map(V).join() === 'Shipment ID,Shipment name,Created,Delivered,Closed,First received,Last received,Start date,Start from,ASIN,Parent ASIN,SKU,Title');
    ok('…numbers as numbers (Shipped, Missing, Shortage value $, Created, Deadline)', typed(SH, 'Shipped', 4) && typed(SH, 'Missing', 4) && typed(SH, 'Shortage value $', 2) && typed(SH, 'Created', 6) && typed(SH, 'Deadline', 6));
    ok('…a next step on every shipment', SH.every(r => (V(r['Next step']) || '').length > 5));
    ok('SKU lines: one per SKU, the shipment id / dates then the product; the ASIN on every line', SK.length === rows.reduce((t, s) => t + s.skus.length, 0)
      && f.raw['SKU lines'][0].slice(0, 10).map(V).join() === 'Shipment ID,Shipment name,Created,Closed,Last received,Start date,ASIN,Parent ASIN,SKU,Title' && SK.every(r => /^B0SAMPLE\d\d$/.test(V(r.ASIN) || '')));
    ok('…everything the CSV has (FNSKU, received from export and ledger, found later, already reimbursed, value, case, why)', ['FNSKU', 'Received (export)', 'Received (ledger)', 'Found later', 'Difference',
      'Already reimbursed (units)', 'Claimable', 'Unit value $', 'Value source', 'Claimable value $', 'Deadline', 'Days left', 'Case', 'Case ID', 'Why'].every(h => f.raw['SKU lines'][0].some(c => V(c) === h)));
    const box = C.rbshRows(M, { st: [], q: '', par: '' }), sum = (l, g) => l.reduce((t, x) => t + (Number(g(x)) || 0), 0), claim = box.filter(s => s.claim > 0);
    ok('totals = the boxes: Shipments, Units shipped / received, Missing units, Claimable now', V(f.sum.Shipments) === box.length && V(f.sum['Units shipped']) === sum(box, s => s.shipped)
      && V(f.sum['Units received']) === sum(box, s => s.received) && V(f.sum['Missing units']) === sum(box, s => s.short) && near(V(f.sum['Claimable now $']), sum(claim, s => s.claimVal))
      && V(f.sum['Claimable now · shipments']) === claim.length);
    const bx = C.els.rbshBoxes.innerHTML;
    ok('…the boxes on screen say the same', bx.includes(`<b>${C.run('staInt')(V(f.sum.Shipments))}</b>`) && bx.includes(`<b>${C.run('staInt')(V(f.sum['Missing units']))}</b>`) && bx.includes(C.run('rbM0')(V(f.sum['Claimable now $']))));
    ok('…the table\'s totals add up from its sheet', V(f.sum['Table · shipments']) === SH.length && V(f.sum['Table · missing units']) === total(SH, 'Missing') && near(V(f.sum['Table · shortage value $']), total(SH, 'Shortage value $'), 0.05)
      && V(f.sum['Table · missing units']) === total(SK, 'Missing'));
    ok('…the filters: none, and the sort named', /^Sorted by: Created descending$/.test(V(f.sum['Filters applied'])), V(f.sum['Filters applied']));
    // The screen: ASINs linked in the SKU table; the Parent ASIN filter after the status chips.
    C.run(`RBSH.open.add(${JSON.stringify(rows[0].key)}); renderReimbShip();`);
    ok('the screen: a shipment\'s SKU lines link the ASIN; the Parent ASIN filter after the status chips', /class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0SAMPLE\d\d"/.test(C.els.rbshTable.innerHTML)
      && /data-rbshst="closed"[\s\S]*<select data-rbshpar="1" aria-label="Parent ASIN">/.test(C.els.rbshSt.innerHTML));
    // Search and the parent filter.
    const pb = C.rbshRows(M, { q: 'b0samplepb' });
    ok('search "b0samplepb" (a parent, lower case): the shipments holding B0SAMPLE03 / 04', pb.length > 0 && pb.every(s => s.skus.some(x => /B0SAMPLE0[34]/.test(x.asin))), pb.map(s => s.id));
    const hay = q => C.rbshRows(M, { q: '' }).filter(s => C.rbshHay(s).includes(q));
    ok('other searches find what they found before (an ASIN part, a shipment ID, a SKU part)', ['b0sample0', 'fba19sample04', 'rh-rn'].every(q => C.rbshRows(M, { q }).map(s => s.id).join() === hay(q).map(s => s.id).join()));
    C.run(`RBSH.par = 'B0SAMPLEPA'; renderReimbShip();`);
    const rP = C.rbshRows(C.run('RBSH_M')), fP = xl(C, 'rbship');
    ok('Parent ASIN B0SAMPLEPA: only the shipments holding B0SAMPLE01 / 02; the sheet the same; the boxes unchanged', rP.length > 0 && rP.length < rows.length
      && rP.every(s => s.skus.some(x => /B0SAMPLE0[12]/.test(x.asin))) && fP.rows.Shipments.length === rP.length && C.els.rbshBoxes.innerHTML === bx
      && /Parent ASIN: B0SAMPLEPA/.test(V(fP.sum['Filters applied'])) && V(fP.sum.Shipments) === box.length);
    C.run(`RBSH.par = ''; RBSH.find = true; RBSH.st = ['closed']; renderReimbShip();`);
    const M2 = C.run('RBSH_M'), fl = C.rbshFindList(C.rbshRows(M2)), fF = xl(C, 'rbship'), FM = fF.rows['Missing units to claim'];
    ok('Find missing units: its list as the first sheet (one row per claimable SKU, the screen\'s order), then their SKU lines', JSON.stringify(fF.names) === JSON.stringify(['Summary', 'Missing units to claim', 'SKU lines'])
      && fl.length > 0 && FM.length === fl.length && FM.map(r => V(r['Shipment ID']) + '/' + V(r.SKU)).join() === fl.map(e => e.sh.id + '/' + e.x.sku).join());
    ok('…claimable units and value as numbers, adding up to the Summary', typed(FM, 'Claimable', 4) && V(fF.sum['Table · claimable units']) === total(FM, 'Claimable') && near(V(fF.sum['Table · claimable value $']), total(FM, 'Claimable value $'), 0.05));
    ok('…the filters named: status, find', /Status: Closed/.test(V(fF.sum['Filters applied'])) && /Find missing units: on/.test(V(fF.sum['Filters applied'])), V(fF.sum['Filters applied']));
  }

  console.log('== 5. Shipments and To Claim on real data: no DEMO, the brand, the parent from the cache ==');
  {
    const C = realApp();
    C.run(`RBSH.brand = 'SP'; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const f = xl(C, 'rbship'), SK = f.rows['SKU lines'];
    ok('no DEMO; the brand (Ridhi) in the name and the Summary', !/DEMO/.test(f.name) && !f.sum.DEMO && V(f.sum.Brand) === 'Ridhi' && /^Sellora_ReimbursementShipments_Ridhi_/.test(f.name), f.name);
    ok('SKU lines: each SKU\'s ASIN and its parent from Search Term Analysis\'s cache', SK.length === 4 && col(SK, 'Shipment ID').join() === 'FBAREAL2,FBAREAL1,FBAREAL1,FBAREAL1'
      && col(SK, 'ASIN').join() === 'A3,A1,A2,A3' && col(SK, 'Parent ASIN').join() === 'PY,PX,PX,PY', [col(SK, 'ASIN'), col(SK, 'Parent ASIN')]);
    const r1 = f.rows.Shipments.find(r => V(r['Shipment ID']) === 'FBAREAL1');
    ok('…the shipment row: its products joined (A1, A2, A3), parents PX, PY', r1 && V(r1.ASIN) === 'A1, A2, A3' && V(r1['Parent ASIN']) === 'PX, PY' && V(r1.Missing) === 13, r1 && [V(r1.ASIN), V(r1['Parent ASIN']), V(r1.Missing)]);
    ok('…a claimable shipment says to open a case, by its deadline', /^Open a case: 13 units on 2 SKUs, by /.test(V(r1['Next step'])), V(r1['Next step']));
    const sq = q => C.rbshRows(C.run('RBSH_M'), { q }).map(s => s.id).join();
    ok('search "py" (a parent from the cache, lower case): both shipments holding A3; a part of it ("p") finds nothing', sq('py') === 'FBAREAL1,FBAREAL2' && sq('p') === '', [sq('py'), sq('p')]);
    C.run(`RBSH.par = 'PX'; renderReimbShip();`);
    ok('the parent filter from the cache: PX keeps FBAREAL1 only', C.rbshRows(C.run('RBSH_M')).map(s => s.id).join() === 'FBAREAL1' && /<option value="PX" selected>/.test(C.els.rbshSt.innerHTML));
    C.run(`RBQ.brand = 'SP'; $('paneRbclaim').classList.remove('hide'); renderRbclaim();`);
    const q = xl(C, 'rbclaim');
    ok('To Claim on real data: no DEMO, the brand named, well-formed', !/DEMO/.test(q.name) && !q.sum.DEMO && V(q.sum.Brand) === 'Ridhi' && allWell(q).length === 0, q.name);
  }

  console.log('== 6. the files ==');
  {
    const lf = f => { const s = fs.readFileSync(f, 'utf8'); return !/\r\n/.test(s); };
    ok('LF line endings: this test and every Reimbursement file', [__filename].concat(['core', 'sample', 'data', 'overview', 'claim', 'ship'].map(n => path.join(APP, 'reimb', `reimb-${n}.js`))).every(lf));
    const all = ['reimb/reimb-overview.js', 'reimb/reimb-claim.js', 'reimb/reimb-ship.js'].map(read).join('\n');
    ok('each page registers its Excel once, with the page kit (no second writer, no library)', (all.match(/pkExportReg\('reimb', rbXlSpec\)/g) || []).length === 1 && (all.match(/pkExportReg\('rbclaim', rbqXlSpec\)/g) || []).length === 1
      && (all.match(/pkExportReg\('rbship', rbshXlSpec\)/g) || []).length === 1 && !/lcZip|JSZip|SheetJS|XLSX\./.test(all));
    ok('the exports only read: no case saved, nothing sent', !/rbCaseSave|setDoc|baCall|fetch\(/.test(['rbXlSpec', 'rbqXlSpec', 'rbshXlSpec'].map(n => { const s = all.indexOf('function ' + n + '('); return all.slice(s, all.indexOf('\n}\n', s)); }).join('\n')));
    ok('no !important added', !/!important/.test(all));
  }

  console.log('== Stage 4: window and scope on the tiles, what the period sets, why the three claimable figures differ ==');
  {
    const C = sampleApp();
    C.run(`$('paneReimb').classList.remove('hide'); renderReimb(); $('paneRbclaim').classList.remove('hide'); renderRbclaim(); $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    const ov = C.els.rbBoxes.innerHTML, q = C.els.rbqBoxes.innerHTML, sh = C.els.rbshBoxes.innerHTML;
    const per = C.run(`(() => { const P = rbPeriod(RBS.period, rbToday(), RBS.from, RBS.to); return pkWinTxt('calendar', rbIso(P.from), rbIso(P.to)); })()`);
    const tag = (h, label, t) => h.includes(`${label}<span class="pk-scope"> · ${t}</span>`);
    ok(`Overview: Owed now, Expiring, Underpaid and Open cases say "today · both brands"; Recovered and Lost to deadlines the period's days ("${per}")`,
      ['Owed now', 'Expiring in 14 days', 'Underpaid', 'Open cases'].every(l => tag(ov, l, 'today · both brands')) && ['Recovered', 'Lost to deadlines'].every(l => tag(ov, l, per + ' · both brands')) && /^calendar \d+ \w+–\d+ \w+$/.test(per), ov.replace(/\s+/g, ' ').slice(0, 400));
    ok('To Claim: every tile "today · both brands"; Shipments: its tiles name the shipments\' creation dates', ['Can claim now', 'Expiring in 14 days', 'Waiting on Amazon', 'Needs proof'].every(l => tag(q, l, 'today · both brands'))
      && /Shipments<span class="pk-scope"> · created \d+ \w+–\d+ \w+ · both brands<\/span>/.test(sh) && /Claimable now<span class="pk-scope"> · today · created \d+ \w+–\d+ \w+ · both brands<\/span>/.test(sh) && /Missing units<span class="pk-scope"> · created /.test(sh));
    C.run(`RBS.brand = 'SP'; renderReimb();`);
    ok('…the brand picked is named ("today · Ridhi")', tag(C.els.rbBoxes.innerHTML, 'Owed now', 'today · Ridhi'));
    C.run(`RBS.brand = 'ALL'; renderReimb();`);
    // Shipments, per shipment: "14 shipments · 14 short, 1 over (1 both)".
    const M = C.run('RBSH_M'), L = C.rbshRows(M, { st: [], q: '', par: '' });
    const nS = L.filter(s => s.short > 0).length, nO = L.filter(s => s.over > 0).length, nB = L.filter(s => s.short > 0 && s.over > 0).length;
    const want = `${L.length} shipments · ${nS} short, ${nO} over${nB ? ` (${nB} both)` : ''}`;
    ok(`Shipments tile, per shipment: "${want}"`, sh.includes(want) && L.length > 0, sh.replace(/\s+/g, ' ').slice(0, 300));
    // The period chips say their own days; the label says which tiles the period sets.
    const btn = p => ({ dataset: { p }, textContent: { 30: '30 days', 90: '90 days', 365: '12 months', custom: 'Custom' }[p], innerHTML: '', classList: { toggle() {}, add() {} }, setAttribute() {} });
    const chips = ['30', '90', '365', 'custom'].map(btn);
    C.els.rbPeriod.querySelectorAll = () => chips;
    C.run('rbDrawBar()');
    ok('each period chip says its calendar days ("30 days" over "calendar 26 Oct–24 Nov"); Custom without dates says none', /^30 days<small class="pk-chipd">calendar 26 Oct–24 Nov<\/small>$/.test(chips[0].innerHTML)
      && /^12 months<small class="pk-chipd">calendar 25 Nov 2025–24 Nov 2026<\/small>$/.test(chips[2].innerHTML) && chips[3].innerHTML === 'Custom', chips.map(c => c.innerHTML).join(' | '));
    const page = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    ok('the Period label says what it sets: "· sets Recovered and Lost to deadlines (the rest: today)"', /Period <span class="rb-plab">· sets Recovered and Lost to deadlines \(the rest: today\)<\/span>/.test(page));
    // "Why these differ": the same three figures from each of the three tiles, each equal to its own page's tile.
    const big = (h, k) => { const m = new RegExp(`data-(?:box|qbox|rbshbox)="${k}"[\\s\\S]*?<b[^>]*>([^<]*)</b>`).exec(h); return m ? m[1].replace(/^≈ /, '') : null; };
    const open = id => { C.run(`pkWhyOpen('${id}', null)`); const h = C.els.pkWhyPop.innerHTML; return { h, ul: (/<ul[\s\S]*<\/ul>/.exec(h) || [''])[0] }; };
    const A = open('rb-why-owed'), B = open('rbq-why-claim'), Z = open('rbsh-why-claim');
    const fig = (h, name) => ((new RegExp(name + '</b> <span class="pk-whyv">(\\$[\\d,.]+)').exec(h) || [])[1]);
    ok('the i on Owed now, Can claim now and Claimable now: one answer, the same three figures', A.ul && A.ul === B.ul && B.ul === Z.ul, [A.ul.length, B.ul.length, Z.ul.length].join());
    ok(`…each = its own page's tile: Owed now ${big(ov, 'owed')}, Can claim now ${big(q, 'claim')}, Claimable now ${big(sh, 'claim')}`, fig(A.h, 'Overview · Owed now') === big(ov, 'owed')
      && fig(A.h, 'To Claim · Can claim now') === big(q, 'claim') && fig(A.h, 'Shipments · Claimable now') === big(sh, 'claim'), [fig(A.h, 'Overview · Owed now'), fig(A.h, 'To Claim · Can claim now'), fig(A.h, 'Shipments · Claimable now')].join());
    ok('…and says what each counts and that one rule decides claimable / waiting / expired', /every type owed today/.test(A.h) && /what can be filed as a case today/.test(A.h) && /inbound shortages only/.test(A.h) && /One rule says claimable, waiting or expired on all three pages/.test(A.h) && /Items you can claim today/.test(A.h));
  }  console.log('== Stage 5: To Claim — one filter bar, More filters, the address and saved views; Shipments "In progress"; the demo preview ==');
  {
    const C = sampleApp();
    C.URLSearchParams = URLSearchParams; C.decodeURIComponent = decodeURIComponent; C.encodeURIComponent = encodeURIComponent;
    C.run(`globalThis.TAB_NOW = 'rbclaim'; $('paneRbclaim').classList.remove('hide'); RBQ.type = 'lost'; renderRbclaim();`);
    ok('the page draws (no card failed)', !fails(C).length, fails(C));
    const page = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    const bar = page.slice(page.indexOf('id="rbqQ"'), page.indexOf('id="rbqCard"'));
    ok('one filter bar: the Parent ASIN and box picked (rbqFocus) beside the search, More filters and Views; none left in the table head', /id="rbqFocus"/.test(bar) && /id="rbqMoreBtn"/.test(bar) && /id="rbqViews"/.test(bar)
      && (page.match(/id="rbqFocus"/g) || []).length === 1 && !/id="rbqFocus"/.test(page.slice(page.indexOf('id="rbqCard"'), page.indexOf('id="rbqCard"') + 600)));
    const items = C.run('rbItems(RBD, RBC.recs, rbToday())'), L = C.rbqRows(items, { mf: {} });
    const code = (L.find(i => i.code) || {}).code;
    ok('the lost rows hold reason codes (the sample), so the filter has something to pick', L.length > 1 && !!code, L.map(i => i.code).join());
    const run = mf => C.rbqRows(items, { mf });
    const byCode = run({ rc: String(code) });
    ok(`reason code ${code}: only its rows, all of them`, byCode.length > 0 && byCode.length === L.filter(i => String(i.code) === String(code)).length && byCode.every(i => String(i.code) === String(code)));
    const dl = L.map(i => i.daysLeft).filter(d => d != null).sort((a, b) => a - b), lo = dl[0], hi = dl[Math.floor(dl.length / 2)];
    const byDays = run({ dlo: String(lo), dhi: String(hi) });
    ok(`days left ${lo}–${hi}: the rows within, ends included`, byDays.length === L.filter(i => i.daysLeft != null && i.daysLeft >= lo && i.daysLeft <= hi).length && byDays.every(i => i.daysLeft >= lo && i.daysLeft <= hi));
    const v = L.map(i => i.value || 0).sort((a, b) => a - b)[Math.floor(L.length / 2)];
    ok(`value at least ${v}: the rows worth that or more`, run({ minv: String(v) }).length === L.filter(i => i.value != null && i.value >= v).length);
    ok('no unit cost only: the rows with units that have no unit cost', run({ nocost: '1' }).length === L.filter(i => i.noCostUnits > 0).length);
    ok('case status "No case yet": the rows with no case record; "In a case": those in one', run({ cs: 'none' }).length === L.filter(i => !i.rec || !i.rec.status).length
      && run({ cs: 'in_case' }).length === L.filter(i => i.rec && i.rec.status === 'in_case').length);
    ok('nothing picked: the same rows as before Stage 5', run({ cs: '', rc: '', dlo: '', dhi: '', minv: '', nocost: '' }).map(i => i.key).join() === C.rbqRows(items).map(i => i.key).join());
    C.run(`RBQ.mf = Object.assign({}, RBQ_MF_DEF, { rc: ${JSON.stringify(String(code))}, minv: '1' }); renderRbclaim();`);
    const f = xl(C, 'rbclaim'), sheet = f.rows['Lost in the warehouse'], shown = C.rbqRows(items);
    ok('…Download Excel: the rows as filtered, the filters named (Reason code, Value at least)', sheet.length === shown.length && new RegExp(`Reason code: ${code}`).test(V(f.sum['Filters applied'])) && /Value at least: \$1/.test(V(f.sum['Filters applied'])), V(f.sum['Filters applied']));
    ok('…the More filters button counts them (2); the row lists this type\'s reason codes', C.els.rbqMoreN.textContent === 2 && new RegExp(`<option value="${code}" selected>`).test(C.els.rbqMore.innerHTML) && /data-rbqmf="nocost"/.test(C.els.rbqMore.innerHTML));
    ok('…the boxes stay the brand\'s (the More filters narrow the table only)', near(V(f.sum['Can claim now $']), C.run('rbqMine')(items).filter(i => i.status === 'claim').reduce((t, i) => t + (i.value || 0), 0)));
    ok('the address: "#rbclaim?type=lost&rc=…&minv=1" (only what differs from the defaults)', new RegExp(`#rbclaim\\?type=lost&rc=${code}&minv=1$`).test(C.run('history.last') || ''), C.run('history.last'));
    C.run(`location.hash = '#rbclaim?type=inbound&dlo=5&nocost=1'; RBQ_F.read();`);
    ok('…read back on opening: the type and More filters from the address', C.run('RBQ.type') === 'inbound' && C.run('RBQ.mf.dlo') === '5' && C.run('RBQ.mf.nocost') === '1' && C.run('RBQ.mf.rc') === String(code));
    C.run(`pkViewSave('rbclaim', 'Lost, one code'); RBQ_F.set({}, true);`);
    ok('…Save view, then everything back to the defaults', C.run('RBQ.type') === 'inbound' && C.run('rbqMfTxt(RBQ.mf).length') === 0);
    C.run(`pkViewPick('rbclaim', 'v:Lost, one code')`);
    ok('…the saved view picked: its filters back', C.run('RBQ.type') === 'inbound' && C.run('RBQ.mf.dlo') === '5' && C.run('RBQ.mf.nocost') === '1');
    C.run(`globalThis.showTab = () => {}; RBQ.par = 'B0SAMPLEPA'; rbqGo({ brand: 'ALL', focus: '', type: 'lost', par: '' });`);
    ok('Overview\'s "See all in To Claim →": its type and parent handed over, the More filters cleared', C.run('RBQ.type') === 'lost' && C.run('RBQ.par') === '' && C.run('rbqMfTxt(RBQ.mf).length') === 0);
    const ovSrc = fs.readFileSync(path.join(APP, 'reimb', 'reimb-overview.js'), 'utf8');
    ok('…the link passes Do this week\'s type and parent', /rbqGo\(\{ brand: RBS\.brand, focus: '', type: RBS\.type, par: RBS\.par \}\)/.test(ovSrc));
    // The coming types: a demo preview with Demo data, off on real data.
    C.run(`renderRbclaim();`);
    ok('Demo data: Removals / Disposals / Returns open a preview ("demo preview", not disabled)', /data-qsoon="removal"[^>]*>Removals<small>demo preview<\/small>/.test(C.els.rbqTypes.innerHTML) && !/data-qsoon="removal"[^>]*disabled/.test(C.els.rbqTypes.innerHTML));
    C.run(`RBQ_SOONP = 'returns'; rbqDrawChips(RBQ_ITEMS);`);
    ok('…Returns picked: made-up rows, said so, counted nowhere', !C.els.rbqSoonPrev.classList.contains('hide') && /Returns · demo preview/.test(C.els.rbqSoonPrev.innerHTML)
      && (C.els.rbqSoonPrev.innerHTML.match(/<tr>/g) || []).length === 4 && /counted in no box, total or download/.test(C.els.rbqSoonPrev.innerHTML));
    const R = realApp();
    R.run(`$('paneRbclaim').classList.remove('hide'); renderRbclaim();`);
    ok('…real data: still "coming soon", disabled, no preview', /data-qsoon="returns"[^>]*disabled[^>]*>Returns<small>coming soon<\/small>/.test(R.els.rbqTypes.innerHTML) && R.els.rbqSoonPrev.classList.contains('hide'));
    // Shipments: Working and Shipped are one "In progress".
    const H = sampleApp();
    H.run(`RBSH.period = '12'; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    const M = H.run('RBSH_M'), all = H.rbshRows(M, { st: [], q: '', par: '' });
    const prog = all.filter(sh => ['WORKING', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED'].includes(sh.status));
    ok('Shipments status chips: In progress, Receiving, Closed (Working and Shipped one chip, counted together)', (H.els.rbshSt.innerHTML.match(/data-rbshst=/g) || []).length === 3
      && new RegExp(`data-rbshst="progress"[^>]*>In progress<span>${prog.length}</span>`).test(H.els.rbshSt.innerHTML) && !/data-rbshst="working"/.test(H.els.rbshSt.innerHTML), H.els.rbshSt.innerHTML.slice(0, 300));
    ok('…In progress picked: those shipments only', H.rbshRows(M, { st: ['progress'], q: '', par: '' }).length === prog.length);
    ok('…a choice kept from before ("working", "shipped") reads as In progress', JSON.stringify(H.run(`rbshStKeys(['working', 'shipped', 'closed', 'nope'])`)) === '["progress","closed"]');
    ok('…each row still says Amazon\'s own status, Working coloured as before', H.run(`rbshCls({ status: 'WORKING', group: 'progress' })`) === 'rb-st-wait' && H.run(`rbshCls({ status: 'SHIPPED', group: 'progress' })`) === 'rb-st-case');
  }  {
    // Stage 5: Shipments' filters in the address and as a saved view.
    const H = sampleApp();
    H.URLSearchParams = URLSearchParams; H.decodeURIComponent = decodeURIComponent;
    H.run(`globalThis.TAB_NOW = 'reimbShip'; RBSH.period = '12'; RBSH.st = ['progress', 'closed']; RBSH.q = 'fba'; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('Shipments · the address: "#reimbShip?period=12&st=progress%2Cclosed&q=fba"', /#reimbShip\?period=12&st=progress%2Cclosed&q=fba$/.test(H.run('history.last') || ''), H.run('history.last'));
    H.run(`pkViewSave('reimbShip', 'Year, done'); location.hash = '#reimbShip?st=working&brand=SP'; RBSH_F.read();`);
    ok('…read back: an old "working" link opens on In progress; the brand from the address', JSON.stringify(H.run('RBSH.st')) === '["progress"]' && H.run('RBSH.brand') === 'SP' && H.run('RBSH.period') === '12');
    H.run(`pkViewPick('reimbShip', 'v:Year, done')`);
    ok('…the saved view picked: its filters back, the brand to the default', JSON.stringify(H.run('RBSH.st')) === '["progress","closed"]' && H.run('RBSH.q') === 'fba' && H.run('RBSH.brand') === 'ALL');
  }  console.log('== Stage 6: one page layout — Reimbursement Overview, To Claim, Shipments ==');
  {
    // The order of each pane's blocks in index.html: Header · Data line · Controls · … · Footer.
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
    const O = kids('paneReimb'), Q = kids('paneRbclaim'), H = kids('paneReimbShip');
    ok('Overview: Header · Data line · Controls (sticky) · the page · Footer', O[0] === '.pk-head[data-pkhead="reimb"]' && O[1] === '#rbDataLine' && O[2] === '.card.sta-barcard.pk-controls'
      && O[O.length - 1] === '.pk-foot[data-pkfoot="reimb"]', O.join(' '));
    ok('To Claim: Header · Data line · Controls (sticky) · the boxes · the table · Footer (the selection bar after it)', Q[0] === '.pk-head[data-pkhead="rbclaim"]' && Q[1] === '#rbqDataLine'
      && Q[2] === '.card.sta-barcard.pk-controls' && Q[3] === '#rbqBoxes.rb-boxes.rbq-boxes' && Q[Q.length - 2] === '.pk-foot[data-pkfoot="rbclaim"]' && Q[Q.length - 1] === '#rbqSel.sta-selbar.rbq-selbar.hide', Q.join(' '));
    ok('Shipments: Header · its "Data as of" bar (the data line, out of the bar card) · Controls (sticky) · the page · Footer', H[0] === '.pk-head[data-pkhead="reimbShip"]' && H[1] === '#rbshAsOf.rbsh-asof'
      && H[2] === '.card.sta-barcard.pk-controls' && H.indexOf('.pk-foot[data-pkfoot="reimbShip"]') === H.indexOf('#rbshDrawer.rbsh-drawer.hide') - 1, H.join(' '));
    ok('…every id once (the new ones too)', ['rbDataLine', 'rbCols', 'rbTable', 'rbFoot', 'rbqDataLine', 'rbqCols', 'rbqTable', 'rbqFoot', 'rbshAsOf', 'rbshCols', 'rbshTable', 'rbshFoot', 'rbAsOf', 'rbqAsOf']
      .every(id => (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
  }
  {
    // Overview, the demo: the data line says so; the tables framed; "Showing 10 of N rows"; Show all past 500: pages of 500.
    const C = sampleApp();
    C.run(`$('paneReimb').classList.remove('hide'); renderReimb();`);
    const dl = C.els.rbDataLine.innerHTML;
    ok('Overview · the data line: one source, the demo data and its day', /pk-dline/.test(dl) && /Demo data <b>as of \d+ \w{3} 2026<\/b>/.test(dl) && (dl.match(/pk-dsrc/g) || []).length === 1, dl);
    ok('…Do this week framed: Item pinned after Type, Action on the right, the picker in #rbCols; Most-lost framed (no picker)', C.run(`JSON.stringify(PK_TBL.rbTable)`) === JSON.stringify({ page: 'reimb', act: ['Item', 'Action'], picker: 'rbCols' })
      && C.run(`JSON.stringify(PK_TBL.rbLost)`) === JSON.stringify({ page: 'reimb-lost' }));
    const n = C.run(`rbWeekRows(rbItems(RBD, RBC.recs, rbToday())).length`);
    ok('…its foot: "Showing 10 of N rows", Show all', n > 10 && new RegExp(`<span>Showing 10 of ${n} rows</span><button type="button" class="ghost" data-rball="1">Show all \\(${n}\\)`).test(C.els.rbFoot.innerHTML), [n, C.els.rbFoot.innerHTML]);
    C.run(`(() => { const one = rbWeekRows; rbWeekRows = items => { const r = one(items); return !r.length ? r : Array.from({ length: 1203 }, (_, i) => Object.assign({}, r[i % r.length], { itemKey: 'IT' + String(i).padStart(5, '0'), key: 'k' + i })); }; })()`);
    const rows = () => (C.els.rbTable.innerHTML.match(/<tr class="rb-row /g) || []).length;
    C.run(`RBS.all = true; renderReimb();`);
    ok('…1,203 rows, Show all: 500 on the page, the pager ("Rows 1–500 of 1,203 rows"), Show the first 10 still there', rows() === 500 && /Rows 1–500 of 1,203 rows · 500 a page/.test(C.els.rbFoot.innerHTML)
      && /data-rball="1">Show the first 10/.test(C.els.rbFoot.innerHTML) && C.els.rbWeekN.textContent === '1,203', [rows(), C.els.rbFoot.innerHTML.slice(0, 200)]);
    C.run(`RBS.pgs.pg = 2; renderReimb();`);
    ok('…page 3: the 203 left', rows() === 203 && /Rows 1,001–1,203 of 1,203 rows/.test(C.els.rbFoot.innerHTML) && /IT01000/.test(C.els.rbTable.innerHTML) && !/IT00999/.test(C.els.rbTable.innerHTML));
    C.run(`RBS.period = '90'; renderReimb();`);
    ok('…a choice changed: back to the first page', /Rows 1–500 of/.test(C.els.rbFoot.innerHTML) && C.run('RBS.pgs.pg') === 0);
    C.run(`RBS.all = false; renderReimb();`);
    ok('…Show the first 10: 10 rows, no pager', rows() === 10 && !/data-pkpg/.test(C.els.rbFoot.innerHTML) && C.run('RBS.pgs') === null);
    const src = fs.readFileSync(path.join(APP, 'reimb', 'reimb-overview.js'), 'utf8');
    ok('…the page buttons are wired in each foot (rbPgClick)', /\$\('rbFoot'\)\.addEventListener\('click', e => \{ if \(rbPgClick\(e, RBS, rbRedraw\)\) return;/.test(src)
      && /\$\('rbqFoot'\)\.addEventListener\('click', e => \{ if \(rbPgClick\(e, RBQ,/.test(fs.readFileSync(path.join(APP, 'reimb', 'reimb-claim.js'), 'utf8'))
      && /\$\('rbshFoot'\)\.addEventListener\('click', e => \{ if \(rbPgClick\(e, RBSH,/.test(fs.readFileSync(path.join(APP, 'reimb', 'reimb-ship.js'), 'utf8')));
  }
  {
    // The data line on real data: uploaded reports (the shipment contents and the ledger red past 7 days; the payouts not
    // flagged), one read by the backend (red past 24 h), one not connected (grey).
    const R = realApp();
    R.run(`$('paneReimb').classList.remove('hide'); renderReimb();`);
    let dl = R.els.rbDataLine.innerHTML;
    ok('Overview · real data, uploaded: the shipment contents to 2 Nov and the ledger to 4 Nov, over 7 days old (red, "2 out of date"); the payouts to 19 Nov, not flagged',
      /<span class="pk-dsrc is-old" title="Shipment contents: over 7 days old"><i class="pk-dot" aria-hidden="true"><\/i>Shipment contents <b>to 2 Nov 2026 · uploaded<\/b>/.test(dl)
      && /<span class="pk-dsrc is-old" title="Inventory Ledger: over 7 days old">[\s\S]*?Inventory Ledger <b>to 4 Nov 2026 · uploaded<\/b>/.test(dl)
      && /<span class="pk-dsrc" title="Reimbursements report: up to date">[\s\S]*?Reimbursements report <b>to 19 Nov 2026 · uploaded<\/b>/.test(dl) && /2 out of date/.test(dl), dl);
    R.run(`RBD.from.payouts = 'backend 2026-11-22T12:00:00Z'; RBD.have.inbound = false; renderReimb();`);
    dl = R.els.rbDataLine.innerHTML;
    ok('…the payouts read by the backend 2 days ago: red (over 24 h); the shipment contents not connected: grey', /<span class="pk-dsrc is-old" title="Reimbursements report: over 24 h old">[\s\S]*?Reimbursements report <b>to 19 Nov 2026 · read 22 Nov, /.test(dl)
      && /<span class="pk-dsrc is-none" title="Shipment contents: not connected">[\s\S]*?Shipment contents <b>not connected<\/b>/.test(dl), dl);
    R.run(`RBD.from.payouts = 'backend 2026-11-24T10:00:00Z'; renderReimb();`);
    ok('…read by the backend today: green', /<span class="pk-dsrc" title="Reimbursements report: up to date">/.test(R.els.rbDataLine.innerHTML));
    R.run(`$('paneRbclaim').classList.remove('hide'); renderRbclaim();`);
    ok('To Claim: the same data line in #rbqDataLine', /pk-dline/.test(R.els.rbqDataLine.innerHTML) && /Inventory Ledger <b>to 4 Nov 2026 · uploaded<\/b>/.test(R.els.rbqDataLine.innerHTML));
  }
  {
    // To Claim: framed per type; "Show more" up to 500, then pages of 500; a new choice starts again at 50.
    const C = sampleApp();
    C.run(`$('paneRbclaim').classList.remove('hide'); renderRbclaim();`);
    ok('To Claim: the table framed — the tick first, Shipment / Product pinned after it, Action on the right; columns kept per type', C.run(`JSON.stringify(PK_TBL.rbqTable)`) === JSON.stringify({ page: 'rbclaim-' + C.run('RBQ.type'), act: ['Shipment', 'Product', 'Action'], picker: 'rbqCols' }));
    C.run(`(() => { const one = rbqRows; rbqRows = (items, o) => { const r = one(items, o); return o || !r.length ? r : Array.from({ length: 1203 }, (_, i) => Object.assign({}, r[i % r.length], { itemKey: 'Q' + String(i).padStart(5, '0'), key: 'q' + i })); }; })()`);
    const rows = () => (C.els.rbqTable.innerHTML.match(/<tr class="rb-row /g) || []).length;
    C.run(`RBQ.st = 'claim'; RBQ.shown = 450; renderRbclaim();`);
    ok('…450 shown of 1,203: "Showing 450 of 1,203 rows", Show more (50)', rows() === 450 && /<span>Showing 450 of 1,203 rows<\/span><button type="button" class="ghost" data-rbqmore="1">Show more \(50\)/.test(C.els.rbqFoot.innerHTML), [rows(), C.els.rbqFoot.innerHTML]);
    C.run(`RBQ.shown += RBQ_STEP; rbqDrawTable(RBQ_ITEMS);`);
    ok('…Show more to 500: pages of 500 from here ("Rows 1–500 of 1,203 rows")', rows() === 500 && /Rows 1–500 of 1,203 rows · 500 a page/.test(C.els.rbqFoot.innerHTML) && !/data-rbqmore/.test(C.els.rbqFoot.innerHTML));
    C.run(`RBQ.pgs.pg = 2; rbqDrawTable(RBQ_ITEMS);`);
    ok('…page 3: the 203 left', rows() === 203 && /Rows 1,001–1,203 of 1,203 rows/.test(C.els.rbqFoot.innerHTML));
    C.run(`RBQ.shown = RBQ_STEP; rbqDrawTable(RBQ_ITEMS);`);
    ok('…a new choice (back to 50): 50 rows, "Showing 50 of 1,203 rows", no pager', rows() === 50 && /Showing 50 of 1,203 rows/.test(C.els.rbqFoot.innerHTML) && C.run('RBQ.pgs') === null);
  }
  {
    // Shipments: the bar's dots; framed (Open first, Shipment pinned, Action right); Find missing framed; pages of 500.
    const H = sampleApp();
    H.run(`RBSH.period = '12'; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('Shipments: the "Data as of" bar with a dot, as the data line', /<span class="ads-asof-i"><i class="pk-dot" aria-hidden="true"><\/i><b>Sample data<\/b>/.test(H.els.rbshAsOf.innerHTML), H.els.rbshAsOf.innerHTML);
    ok('…the table framed: Shipment pinned after Open, Action on the right, the picker in #rbshCols', H.run(`JSON.stringify(PK_TBL.rbshTable)`) === JSON.stringify({ page: 'rbship', act: ['Shipment', 'Action'], picker: 'rbshCols' }));
    const R = realApp();
    R.run(`RBD.have.payouts = false; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('…real data: each report its dot, red when late, grey when not connected', /<span class="ads-asof-i is-late"><i class="pk-dot" aria-hidden="true"><\/i><b>Shipments<\/b> to/.test(R.els.rbshAsOf.innerHTML)
      && /<span class="ads-asof-i is-none"><i class="pk-dot" aria-hidden="true"><\/i><b>Reimbursements<\/b> <em class="sta-dash">not connected<\/em>/.test(R.els.rbshAsOf.innerHTML), R.els.rbshAsOf.innerHTML);
    H.run(`(() => { const one = rbshSort; rbshSort = (rows, s) => { const r = one(rows, s); return !r.length ? r : Array.from({ length: 1203 }, (_, i) => Object.assign({}, r[i % r.length], { id: 'FBAX' + String(i).padStart(5, '0'), key: 'x' + i })); }; })()`);
    const rows = () => (H.els.rbshTable.innerHTML.match(/<tr class="rb-row /g) || []).length;
    H.run(`RBSH.shown = 500; rbshDrawTable(RBSH_M);`);
    ok('…1,203 shipments, shown to 500: pages of 500 ("Rows 1–500 of 1,203 shipments")', rows() === 500 && /Rows 1–500 of 1,203 shipments · 500 a page/.test(H.els.rbshFoot.innerHTML), [rows(), H.els.rbshFoot.innerHTML.slice(0, 200)]);
    H.run(`RBSH.pgs.pg = 2; rbshDrawTable(RBSH_M);`);
    ok('…page 3: the 203 left', rows() === 203 && /Rows 1,001–1,203 of 1,203 shipments/.test(H.els.rbshFoot.innerHTML));
    H.run(`RBSH.sort = { k: 'id', dir: 1 }; rbshDrawTable(RBSH_M);`);
    ok('…another sort: back to the first page', /Rows 1–500 of 1,203 shipments/.test(H.els.rbshFoot.innerHTML) && H.run('RBSH.pgs.pg') === 0);
    H.run(`RBSH.shown = RBSH_STEP; rbshDrawTable(RBSH_M);`);
    ok('…back to 50: "Showing 50 of 1,203 shipments", Show more (50)', rows() === 50 && /<span>Showing 50 of 1,203 shipments<\/span><button type="button" class="ghost" data-rbshmore="1">Show more \(50\)/.test(H.els.rbshFoot.innerHTML), H.els.rbshFoot.innerHTML);
    H.run(`RBSH.find = true; rbshDrawTable(RBSH_M);`);
    ok('…Find missing framed on its own (Action on the right)', H.run(`JSON.stringify(PK_TBL.rbshTable)`) === JSON.stringify({ page: 'rbship-find', act: ['Action'], picker: 'rbshCols' }));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
