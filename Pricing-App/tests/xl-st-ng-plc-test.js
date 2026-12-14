/* Download Excel and ASINs on Search Term Analysis, N-Gram Analysis and Placement (the page kit, stage 3, 3 Dec 2026), over
 * the real files in the stub page ppc-history-test.js uses (core/page-kit.js, ads/search-terms.js, ads/ngram.js,
 * ads/placement.js, ads/placement-decide.js), with a small sample account whose campaigns, ad groups and keywords are in
 * Amazon's record (adEntities) and whose products have parents.
 *   node tests/xl-st-ng-plc-test.js
 * Covers, per page: the file itself (unzipped, every XML part well formed, the content types and relationships naming every
 * sheet); the main sheet holds every row on screen in the screen's order (not only the page shown); ad rows start with the
 * campaign and ad group and their states, and carry the advertised ASINs (product rows: ASIN, parent, SKU, title first);
 * money, percentages and counts are number cells with their formats, never text; the Summary's window dates are date cells,
 * its filters say what is on, and its totals are the page's own (Burning money = staBurnSum, the boxes, the cards); an
 * ASIN typed in the search finds the rows that advertise it (any case, the parent too) while other searches match as
 * before; the parent filter narrows each page and its file; the ASIN links (a search term that is an ASIN, Campaign ×
 * Product, Competing paths). */
const { setup } = require('./ppc-history-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const nowIst = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');

// The real zip and XML helpers (Listing Content's), for the Excel files; the stub page has empty ones.
const LCS = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'app', 'listing', 'listing-content.js'), 'utf8');
const LC = new Function(LCS.slice(LCS.indexOf('const LC_CRC'), LCS.indexOf('/** One sheet, a bold frozen heading')) + '\nreturn { lcZip, lcXml, lcColName };')();
// A stub page that keeps every download: dl.files [{ name, bytes }].
function dlCtx(dl) {
  let last = null;
  return { lcZip: LC.lcZip, lcXml: LC.lcXml, lcColName: LC.lcColName,
    Blob: class { constructor(p, o) { this.p = p; this.type = o && o.type; } },
    URL: { createObjectURL: b => { last = b; return 'blob:' + dl.files.length; }, revokeObjectURL: u => dl.revoked.push(u) },
    document: { addEventListener() {}, querySelectorAll: () => [], createElement: () => { const a = { click() { dl.files.push({ name: a.download, href: a.href, bytes: last.p[0], type: last.type }); } }; return a; } },
    setTimeout: (f, ms) => { dl.timers.push(ms); if (!(ms > 2000)) Promise.resolve().then(f); return 0; } };
}
// A stored zip (no compression) → { name: text }.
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
const unXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
// A sheet's XML → rows of cells { v (a number for a number cell, else the text), s (style), text (an inline string) }.
function sheetRows(xml) {
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/g)].map(m => {
    const row = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"( t="inlineStr")?(?: s="(\d+)")?>(?:<v>(.*?)<\/v>|<is><t[^>]*>(.*?)<\/t><\/is>)<\/c>/g)) {
      row[colIx(c[1])] = { v: c[2] ? unXml(c[5]) : Number(c[4]), s: Number(c[3] || 0), text: !!c[2] };
    }
    return row;
  });
}
function book(bytes) {
  const z = unzip(bytes);
  const names = [...z['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => unXml(m[1]));
  const sheets = {};
  names.forEach((n, i) => { sheets[n] = sheetRows(z[`xl/worksheets/sheet${i + 1}.xml`]); });
  return { names, sheets, z };
}
// Is this XML well formed? Every tag closed in order, one root, no bare "&" or "<" in text.
function xmlOk(s) {
  const body = s.replace(/^<\?xml[^>]*\?>/, '');
  const stack = [];
  let roots = 0;
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  let m;
  while ((m = re.exec(body))) {
    if (!m[2]) return false;   // a bare "<" or "&"
    if (m[1]) { if (stack.pop() !== m[2]) return false; continue; }
    if (!stack.length) roots++;
    if (!m[4]) stack.push(m[2]);
  }
  return !stack.length && roots === 1;
}
// The whole file: every part well formed, and the workbook, its relationships and the content types naming the same sheets.
function fileOk(z, names) {
  const parts = Object.keys(z);
  const bad = parts.filter(p => !xmlOk(z[p]));
  const sheetsIn = parts.filter(p => /^xl\/worksheets\/sheet\d+\.xml$/.test(p)).length;
  const ct = z['[Content_Types].xml'] || '', rels = z['xl/_rels/workbook.xml.rels'] || '';
  const named = names.every((n, i) => ct.includes(`/xl/worksheets/sheet${i + 1}.xml`) && rels.includes(`Target="worksheets/sheet${i + 1}.xml"`)
    && new RegExp(`<sheet name="[^"]+" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).test(z['xl/workbook.xml']));
  return { ok: !bad.length && sheetsIn === names.length && named && !!z['xl/styles.xml'] && !!z['_rels/.rels'], bad, sheetsIn };
}
const TS = { money: 2, pct: 3, int: 4, num: 5, date: 6 };
// Every typed column of a spec's sheet: number cells with its style, never text. → '' when right, else the first wrong cell.
function typedOk(sheetSpec, rows) {
  for (let j = 0; j < sheetSpec.cols.length; j++) {
    const t = sheetSpec.cols[j].t;
    if (!TS[t]) continue;
    for (let i = 1; i < rows.length; i++) {
      const c = rows[i][j];
      if (c && (c.text || typeof c.v !== 'number' || c.s !== TS[t])) return `${sheetSpec.cols[j].h} row ${i + 1}: ${JSON.stringify(c)}`;
    }
  }
  return '';
}
const head = rows => (rows[0] || []).map(c => (c ? c.v : ''));
const colOf = (rows, h) => head(rows).indexOf(h);
const cellOf = (rows, i, h) => { const c = rows[i] && rows[i][colOf(rows, h)]; return c ? c.v : null; };
const sumOf = (S, label) => { const r = (S || []).find(x => x[0] && x[0].v === label); return r && r[1] ? r[1].v : undefined; };
const sumCell = (S, label) => { const r = (S || []).find(x => x[0] && x[0].v === label); return r ? r[1] : undefined; };
const xlDay = iso => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.005;
const specTot = (spec, label) => { const t = spec.totals.find(x => x[0] === label); return t ? t[1] : undefined; };

const T = (t, cid, ag, c, sp, o, s, kw, mt) => ({ t, cid, ag, c, sp, o: o || 0, s: s || 0, i: c * 20, kw: kw || 'close-match', mt: mt || 'TARGETING_EXPRESSION_PREDEFINED' });
const NAMES = ['ST', 'STS', 'STA', 'STA_SET_DEF', 'STA_F', 'staModel', 'renderSt', 'staLists', 'staBurnSum', 'staAsinIn', 'staRowAsins', 'staCpAsins', 'pkExportRun',
  'staXlSpec', 'ngXlSpec', 'plxXlSpec', 'renderCp', 'NGS', 'renderNg', 'renderPlx', 'renderPlc', 'plxAsinHit',
  'setView: (v, s) => { ST_VIEW = v; ST_SUB = s || ST_SUB; ST_PG = 0; }', 'getLast: () => ST_LAST', 'getAllG: () => STA_ALLG', 'getCpLast: () => CP_LAST',
  'getNGLAST: () => NG_LAST', 'getPlx: () => PLX_LAST', 'setPlc: v => { PLC = v; }', 'setPlxAct: v => { PLX_ACT = v; }',
  'adsBurnWhyHtml', 'ngWasteFig', 'plxSpendDiff', 'PK_WHY', 'staBurnSum',
  'staStGet', 'staStSet', 'staFromHash', 'staRangeAdopt', 'getWin: () => STA_WIN', 'setWin: v => { STA_WIN = v; }', 'getAct: () => ST_ACT', 'pkViewSave', 'pkViewPick', 'pkRangeGet', 'pkRangeSet'];
const TITLES = { B0RUNNER01: 'Plastic table runner, 14 x 72 in', B0NAPKIN01: 'Linen napkins, set of 6' };

// Ridhi (SP): a runner campaign (c1, ad group a1) and an auto napkins campaign (c2, a2, the ad group paused); a third
// campaign (c3, a3) advertises the runner too and sells "table runner" far worse than c1 (a competing path), and a fourth
// (c4) advertises a placemat and has no search terms. Every product has a parent.
function account(C) {
  const SP = [
    T('table runner', 'c1', 'a1', 200, 100, 20, 500, 'table runner', 'BROAD'),
    T('table runner', 'c3', 'a3', 120, 90, 3, 110, 'runner', 'PHRASE'),
    T('plastic table runner', 'c1', 'a1', 90, 27, 0, 0, 'table runner', 'BROAD'),
    T('plastic table runner', 'c2', 'a2', 60, 18, 0, 0),
    T('linen napkins', 'c2', 'a2', 40, 20, 6, 120),
    T('linen placemats', 'c2', 'a2', 10, 6, 3, 60),
    T('cotton throw', 'c2', 'a2', 12, 6, 0, 0),
    T('plastic tablecloth', 'c2', 'a2', 140, 21, 0, 0),
    T('vinyl runner', 'c1', 'a1', 90, 27, 0, 0, 'table runner', 'BROAD'),
    T('vinyl runner', 'c2', 'a2', 160, 32, 0, 0),
    T('plastic napkins', 'c2', 'a2', 150, 30, 0, 0),
    T('b0zzz99999', 'c2', 'a2', 40, 16, 0, 0),
  ];
  const names = { c1: 'SP - Runner - Broad', c2: 'SP - Napkins - Auto', c3: 'SP - Runner - Phrase', c4: 'SP - Placemat - Launch', a1: 'Runner broad', a2: 'Napkins auto', a3: 'Runner phrase', a4: 'Placemat' };
  const ST = C.ST;
  ST.set = { at: nowIst(), d: { SP: { rows: SP, from: '2026-10-14', to: '2026-11-12', names, grams: [] } } };
  ST.rec = { at: nowIst(), d: { SP: { rows: [{ ag: 'a1', t: 'plastic table runner', c: 12, sp: 3.6, o: 0, s: 0, i: 300 }], from: '2026-11-26', to: '2026-12-02' } } };
  ST.tgts = { SP: { rows: [{ t: 'table runner', mt: 'BROAD', ag: 'a1', cid: 'c1', c: 290, sp: 127, o: 20, s: 500 }, { t: 'runner', mt: 'PHRASE', ag: 'a3', cid: 'c3', c: 120, sp: 90, o: 3, s: 110 },
    { t: 'close-match', mt: 'TARGETING_EXPRESSION_PREDEFINED', ag: 'a2', cid: 'c2', c: 612, sp: 149, o: 9, s: 180 }], names } };
  ST.terms = {};
  ST.ag = { SP: { rows: [{ ag: 'a1', cid: 'c1', a: 'B0RUNNER01', sku: 'RUN-01', s: 500, sp: 127, c: 290, o: 20, i: 5800, st: 'E' },
    { ag: 'a2', cid: 'c2', a: 'B0NAPKIN01', sku: 'NAP-01', s: 180, sp: 149, c: 612, o: 9, i: 12000, st: 'E' },
    { ag: 'a3', cid: 'c3', a: 'B0RUNNER01', sku: 'RUN-01', s: 110, sp: 90, c: 120, o: 3, i: 2400, st: 'E' },
    { ag: 'a4', cid: 'c4', a: 'B0MAT00001', sku: 'MAT-01', s: 0, sp: 0, c: 0, o: 0, i: 0, st: 'E' }],
    groups: { a1: { a: ['B0RUNNER01'] }, a2: { a: ['B0NAPKIN01'] }, a3: { a: ['B0RUNNER01'] }, a4: { a: ['B0MAT00001'] } },
    parent: { B0RUNNER01: 'B0RUNPAR01', B0NAPKIN01: 'B0NAPPAR01', B0MAT00001: 'B0MATPAR01' }, names } };
  ST.ent = { at: nowIst(), d: { SP: {
    kw: [['k1', 'a1', 'c1', 'table runner', 'BROAD', 0.9, 'ENABLED', 0], ['k3', 'a3', 'c3', 'runner', 'PHRASE', 0.8, 'ENABLED', 0]],
    tg: [['t1', 'a2', 'c2', 'close-match', 0.6, 'ENABLED', 0]], neg: [],
    cp: { c1: ['SP - Runner - Broad', 'ENABLED', 25, 'LEGACY_FOR_SALES', 20, 10, 10, 'MANUAL', '20260101'], c2: ['SP - Napkins - Auto', 'ENABLED', 15, 'LEGACY_FOR_SALES', 0, 0, 0, 'AUTO', '20260101'],
      c3: ['SP - Runner - Phrase', 'PAUSED', 10, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', '20260101'], c4: ['SP - Placemat - Launch', 'ENABLED', 10, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', '20260101'] },
    ag: { a1: ['c1', 'Runner broad', 0.75, 'ENABLED'], a2: ['c2', 'Napkins auto', 0.5, 'PAUSED'], a3: ['c3', 'Runner phrase', 0.5, 'ENABLED'], a4: ['c4', 'Placemat', 0.5, 'ENABLED'] } } } };
  // Placement's settled report (the decisions) for the same campaigns.
  ST.plc = { at: nowIst(), from: '2026-10-14', to: '2026-11-12', d: { SP: { from: '2026-10-14', to: '2026-11-12', rows: [
    { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Top of Search on-Amazon', i: 5000, c: 200, sp: 150, o: 12, s: 600 },
    { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Other on-Amazon', i: 3000, c: 100, sp: 60, o: 0, s: 0 },
    { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Detail Page on-Amazon', i: 2000, c: 50, sp: 20, o: 1, s: 40 },
    { cid: 'c2', cn: 'SP - Napkins - Auto', p: 'Top of Search on-Amazon', i: 4000, c: 150, sp: 80, o: 9, s: 180 },
    { cid: 'c2', cn: 'SP - Napkins - Auto', p: 'Other on-Amazon', i: 9000, c: 400, sp: 69, o: 0, s: 0 },
  ] } } };
  ST.plcr = { d: { SP: { rows: [{ cid: 'c1', p: 'Other on-Amazon', sp: 14.6, c: 20, o: 0, s: 0 }] } } };
  ST.loaded = true; ST.extra = true; ST.costs = false;
  const fresh = { ok: true, at: nowIst(), err: {} };
  ST.src = { srchTerm: fresh, targeting: fresh, adGroup: fresh, adEntities: fresh, stSettled: fresh, tgtSettled: fresh, plcSettled: fresh };
  C.STS.SP = Object.assign({}, C.STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 });
  C.STS.where = 'fs';
  C.STS.stamp = (C.STS.stamp || 0) + 1;
}
// The nightly placement cache (the lower half of Placement): 30 days.
const NIGHTLY = { at: '03 Dec, 06:10', loaded: true, d: { SP: {
  byPlace: { 'Top of Search on-Amazon': [30000, 9000, 1400, 60, 3000], 'Other on-Amazon': [24000, 6000, 900, 5, 150] },
  mis: { 'Other on-Amazon': 700, 'Top of Search on-Amazon': 120 },
  byDate: { '2026-11-01': { 'Top of Search on-Amazon': [1000, 300, 46, 2, 100] } },
  worst: [{ cn: 'SP - Napkins - Auto', cid: 'c2', p: 'Other on-Amazon', c: 4000, sp: 700 }, { cn: 'SP - Runner - Broad', p: 'Top of Search on-Amazon', c: 400, sp: 120 }] } } };

// extra: more of a browser for a test (Stage 5: storage, the address).
function page(extra) {
  const dl = { files: [], revoked: [], timers: [] };
  const S = setup({ ngram: true, plc: true, names: NAMES,
    ctx: Object.assign(dlCtx(dl), { wTitle: a => TITLES[a] || '', WEEKLY: { rows: {}, weeks: [] }, wWeekDone: () => true, pfCostOf: () => null, BRAND_NAME: { SP: 'Ridhi' } }, extra || {}) });
  account(S.C);
  S.$('stBrand').value = 'SP';
  S.$('paneSt').classList.remove('hide');
  S.dl = dl;
  // Download a page's file through the bar's own route (pkExportRun) → the workbook read back, and the spec it was made from.
  S.download = (key, specFn) => {
    const spec = specFn();
    const n = dl.files.length;
    S.C.pkExportRun(key);
    const f = dl.files[n];
    return f ? Object.assign(book(f.bytes), { file: f, spec }) : { spec, names: [], sheets: {}, z: {} };
  };
  return S;
}
const clearF = C => { ['par', 'asin', 'cp'].forEach(k => C.STA_F[k].clear()); C.STA_F.stock = ''; C.STS.stamp = (C.STS.stamp || 0) + 1; };

console.log('== Search Term Analysis: All terms ==');
{
  const S = page(), { C, $ } = S;
  C.setView('all');
  C.renderSt();
  const groups = C.getAllG();
  const nPaths = groups.reduce((t, g) => t + g.paths.length, 0);
  const B = S.download('st', C.staXlSpec), sh = B.sheets['All terms'] || [], spec = B.spec;
  ok('the file: Sellora_SearchTermAnalysis_Ridhi_<from>_<to>.xlsx, a Summary and one sheet named after the view', /^Sellora_SearchTermAnalysis_Ridhi_2026-10-14_2026-11-12\.xlsx$/.test(B.file.name)
    && B.names.join('|') === 'Summary|All terms', B.file && B.file.name + ' ' + B.names.join('|'));
  const F = fileOk(B.z, B.names);
  ok('the file is well formed: every XML part parses, and the workbook, its relationships and the content types name every sheet', F.ok, JSON.stringify(F));
  ok(`every path of every search term on screen, every page: ${nPaths} rows (the screen's ${C.getLast().length} term rows)`, sh.length - 1 === nPaths && nPaths === C.getLast().length && nPaths > 0, `${sh.length - 1} vs ${nPaths}`);
  const order = groups.flatMap(g => g.paths.slice().sort((a, z) => z.sp - a.sp).map(r => r.term + '|' + r.ag));
  ok('in the screen\'s order (search terms by spend, each one\'s paths together)', sh.slice(1).map((r, i) => cellOf(sh, i + 1, 'Search term') + '|' + cellOf(sh, i + 1, 'Ad group ID')).join(',') === order.join(','),
    sh.slice(1, 4).map((r, i) => cellOf(sh, i + 1, 'Search term')).join(','));
  ok('an ad row starts with Campaign, its state, Ad group, its state, the keyword\'s state; then the term', head(sh).slice(0, 6).join('|') === 'Campaign|Campaign state|Ad group|Ad group state|Keyword / target state|Search term', head(sh).slice(0, 7).join('|'));
  const iNap = sh.findIndex((r, i) => i && cellOf(sh, i, 'Search term') === 'linen napkins'), iRun = sh.findIndex((r, i) => i && cellOf(sh, i, 'Search term') === 'table runner' && cellOf(sh, i, 'Ad group ID') === 'a1');
  ok('the states are Amazon\'s (adEntities): campaign enabled, ad group paused, keyword enabled', cellOf(sh, iNap, 'Campaign state') === 'enabled' && cellOf(sh, iNap, 'Ad group state') === 'paused'
    && cellOf(sh, iRun, 'Keyword / target state') === 'enabled' && cellOf(sh, iRun, 'Campaign') === 'SP - Runner - Broad', [cellOf(sh, iNap, 'Campaign state'), cellOf(sh, iNap, 'Ad group state'), cellOf(sh, iRun, 'Keyword / target state')].join());
  ok('Advertised ASINs and their parents on every ad row', cellOf(sh, iNap, 'Advertised ASINs') === 'B0NAPKIN01' && cellOf(sh, iNap, 'Parent ASINs') === 'B0NAPPAR01'
    && cellOf(sh, iRun, 'Advertised ASINs') === 'B0RUNNER01' && sh.slice(1).every((r, i) => /^B0/.test(cellOf(sh, i + 1, 'Advertised ASINs') || '')));
  ok('a search term that is an ASIN says so in its own column', sh.some((r, i) => i && cellOf(sh, i, 'Search term is an ASIN') === 'B0ZZZ99999'));
  ok('money, % and counts are number cells with their formats (money #,##0.00, % 0.0%, counts whole), never text', !typedOk(spec.sheets[0], sh), typedOk(spec.sheets[0], sh));
  ok('…a figure as a number: Spend 100, ACoS 20% stored as 0.2, Clicks 200', cellOf(sh, iRun, 'Spend') === 100 && near(cellOf(sh, iRun, 'ACoS'), 0.2) && cellOf(sh, iRun, 'Clicks') === 200
    && sh[iRun][colOf(sh, 'ACoS')].s === 3 && sh[iRun][colOf(sh, 'Spend')].s === 2 && sh[iRun][colOf(sh, 'Clicks')].s === 4);
  ok('no sales → no ACoS: an empty cell, never 0', cellOf(sh, iNap, 'ACoS') != null && sh.some((r, i) => i && cellOf(sh, i, 'Ad sales') === 0 && cellOf(sh, i, 'ACoS') === null));
  const Sm = B.sheets.Summary;
  ok('the Summary\'s From and To are date cells (14 Oct and 12 Nov 2026)', sumOf(Sm, 'From') === xlDay('2026-10-14') && sumCell(Sm, 'From').s === 6 && sumOf(Sm, 'To') === xlDay('2026-11-12'), JSON.stringify(sumCell(Sm, 'From')));
  ok('…its window says its days and which report (settled, the last 7 days beside it)', /^14 Oct.12 Nov · settled 14 Oct – 12 Nov \(30 days\)/.test(String(sumOf(Sm, 'Window'))), sumOf(Sm, 'Window'));
  ok('…the sources with their times', Sm.some(r => r[0] && /^Data as of · Search terms, nightly/.test(r[0].v)) && Sm.some(r => r[0] && /adEntities/.test(r[0].v)));
  ok('…the filters: brand and view', /Brand: Ridhi/.test(sumOf(Sm, 'Filters applied')) && /View: All terms/.test(sumOf(Sm, 'Filters applied')), sumOf(Sm, 'Filters applied'));
  const L = C.staLists(), sp = L.all.reduce((t, r) => t + r.sp, 0);
  ok('…totals: the rows\' spend, and the boxes as the page counts them (Burning money = staBurnSum, Worth scaling, Competing paths)', near(sumOf(Sm, 'Spend'), sp)
    && near(sumOf(Sm, 'Burning money (box)'), C.staBurnSum(L.burn).sp) && sumOf(Sm, 'Worth scaling: term rows (box)') === L.scale.length && sumOf(Sm, 'Competing paths: search terms (box)') === L.groups.length
    && sumOf(Sm, 'Search terms (one row each on screen)') === groups.length, [sumOf(Sm, 'Spend'), sp, sumOf(Sm, 'Burning money (box)')].join());
  const onStrip = k => Number(((strip($('stSum').innerHTML).match(new RegExp(k + '(?: · [^$]*?)? \\$([\\d,]+)')) || [])[1] || 'NaN').replace(/,/g, ''));
  ok('…and the strip: money at stake and the ad spend (the strip shows whole dollars)', Math.abs(sumOf(Sm, 'Money at stake (summary)') - onStrip('Money at stake')) <= 0.5
    && Math.abs(sumOf(Sm, 'Ad spend (summary)') - onStrip('Ad spend')) <= 0.5, strip($('stSum').innerHTML).slice(0, 120));
  // The ASIN link on a search term that is an ASIN.
  const t = $('stTable').innerHTML;
  ok('a search term that is an ASIN links to its Amazon page in a new tab, with a copy button (class sta-asin kept)',
    /<span class="sta-asin"><a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0ZZZ99999" target="_blank" rel="noopener"[^>]*>B0ZZZ99999<\/a><button type="button" class="pk-copy" data-pkcopy="B0ZZZ99999"/.test(t), (t.match(/<span class="sta-asin">.{0,300}/) || [''])[0]);
  ok('nothing to download while nothing is read: null', (() => { const was = C.ST.loaded; C.ST.loaded = false; const had = C.ST.had; C.ST.had = false; const v = C.staXlSpec(); C.ST.loaded = was; C.ST.had = had; return v === null; })());
}

console.log('== Search Term Analysis: Burning money, the other views ==');
{
  const S = page(), { C, $ } = S;
  C.setView('burn', 'term');
  C.renderSt();
  const B = S.download('st', C.staXlSpec), sh = B.sheets['Burning money · by search term'] || [], Sm = B.sheets.Summary;
  ok('Burning money by search term: its own sheet, every term row on screen', sh.length - 1 === C.getLast().length && C.getLast().length > 0, `${sh.length - 1} vs ${C.getLast().length}`);
  ok('…the Summary\'s Money burned = staBurnSum of the rows = the box', near(sumOf(Sm, 'Money burned'), C.staBurnSum(C.getLast()).sp) && near(sumOf(Sm, 'Burning money (box)'), C.staBurnSum(C.staLists().burn).sp)
    && near(sumOf(Sm, 'Money burned'), sh.slice(1).reduce((t, r, i) => t + (cellOf(sh, i + 1, 'Money burned') || 0), 0)), [sumOf(Sm, 'Money burned'), C.staBurnSum(C.getLast()).sp].join());
  ok('…typed and well formed', !typedOk(B.spec.sheets[0], sh) && fileOk(B.z, B.names).ok, typedOk(B.spec.sheets[0], sh));
  C.setView('burn', 'target');
  C.renderSt();
  const B2 = S.download('st', C.staXlSpec), sh2 = B2.sheets['Burning money · by target'] || [];
  ok('By target: one row per keyword or target, with Advertised ASINs and the keyword\'s state', sh2.length - 1 === C.getLast().length && sh2.length > 1
    && sh2.slice(1).every((r, i) => /^B0/.test(cellOf(sh2, i + 1, 'Advertised ASINs') || '')) && !typedOk(B2.spec.sheets[0], sh2), `${sh2.length - 1} vs ${C.getLast().length}`);
  C.setView('burn', 'word');
  C.renderSt();
  const B3 = S.download('st', C.staXlSpec), sh3 = B3.sheets['Burning money · by word'] || [];
  ok('By word: campaigns first, and the products of those campaigns', sh3.length - 1 === C.getLast().length && head(sh3)[0] === 'Campaign'
    && (sh3.length === 1 || sh3.slice(1).every((r, i) => /^B0/.test(cellOf(sh3, i + 1, 'Advertised ASINs') || ''))), `${sh3.length - 1} vs ${C.getLast().length}`);
  C.setView('paths');
  C.renderSt();
  const gs = C.getLast(), B4 = S.download('st', C.staXlSpec), sh4 = B4.sheets['Competing paths'] || [];
  ok('Competing paths: every path of every group on screen, with its role and the product of its lead', gs.length > 0 && sh4.length - 1 === gs.reduce((t, g) => t + g.shown.length, 0)
    && cellOf(sh4, 1, 'Product (lead path)') === 'B0RUNPAR01' && sh4.slice(1).some((r, i) => cellOf(sh4, i + 1, 'Role') === 'Lead'), `${gs.length} groups, ${sh4.length - 1} rows`);
  ok('…the group\'s product links to its Amazon page', /<a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0RUNPAR01"/.test($('stTable').innerHTML), strip($('stTable').innerHTML).slice(0, 200));
  C.setView('new');
  C.renderSt();
  const B5 = S.download('st', C.staXlSpec), sh5 = B5.sheets.New || [];
  ok('New: its own sheet, the rows on screen (dates as date cells)', sh5.length - 1 === C.getLast().length && !typedOk(B5.spec.sheets[0], sh5), `${sh5.length - 1} vs ${C.getLast().length}`);
}

console.log('== Search Term Analysis: an ASIN in the search, the parent filter ==');
{
  const S = page(), { C, $ } = S;
  // By target: a keyword or target row's own text has no ASIN in it; the ASIN of its ad group finds it now.
  C.setView('burn', 'target');
  $('stFilter').value = '';
  C.renderSt();
  const allT = C.getLast().length;
  $('stFilter').value = 'B0NAPKIN01';
  C.renderSt();
  const napT = C.getLast();
  ok(`an ASIN typed in capitals finds the keywords and targets of the ad groups advertising it (By target: ${napT.length} of ${allT})`, napT.length > 0 && napT.every(g => g.ag === 'a2'), napT.map(g => g.ag).join());
  $('stFilter').value = 'b0nappar01';
  C.renderSt();
  ok('…its parent, in any case, too', C.getLast().length === napT.length);
  $('stFilter').value = 'b0runner01';
  C.setView('all');
  C.renderSt();
  ok('All terms: the runner\'s ASIN finds every path of the ad groups advertising it (a1, a3)', C.getLast().length > 0 && C.getLast().every(r => r.ag === 'a1' || r.ag === 'a3'));
  $('stFilter').value = 'runner';
  C.renderSt();
  ok('another search matches as before (the term, keyword, campaign or ad group text)', C.getLast().every(r => r.hay.includes('runner')) && C.getLast().length === C.staModel().rows.filter(r => r.hay.includes('runner')).length);
  $('stFilter').value = 'B0MAT00001';
  ok('a campaign with no search terms yet (New) is found by the ASIN it advertises', C.staAsinIn({ brand: 'SP', cid: 'c4', type: 'new' }, 'b0mat00001') && !C.staAsinIn({ brand: 'SP', cid: 'c4', type: 'new' }, 'b0runner01'));
  ok('…and a word through its campaigns', C.staAsinIn({ brand: 'SP', type: 'word', cps: [{ cid: 'c2' }] }, 'b0napkin01') && !C.staAsinIn({ brand: 'SP', type: 'word', cps: [{ cid: 'c2' }] }, 'b0runner01'));
  $('stFilter').value = '';
  // The parent filter.
  C.STA_F.par.add('SP|B0NAPPAR01'); C.STS.stamp++;
  C.setView('all');
  C.renderSt();
  const B = S.download('st', C.staXlSpec), sh = B.sheets['All terms'] || [];
  ok('the parent filter narrows the view and its file to that product', C.getLast().length > 0 && C.getLast().every(r => r.ag === 'a2') && sh.length - 1 === C.getLast().length
    && sh.slice(1).every((r, i) => cellOf(sh, i + 1, 'Parent ASINs') === 'B0NAPPAR01'), `${sh.length - 1} rows`);
  ok('…and the Summary says so', /Parent product: /.test(sumOf(B.sheets.Summary, 'Filters applied')), sumOf(B.sheets.Summary, 'Filters applied'));
  clearF(C);
}

console.log('== Search Term Analysis: Campaign × Product ==');
{
  const S = page(), { C, $ } = S;
  C.setView('cp');
  C.renderCp();
  const t = $('stTable').innerHTML;
  ok('the ASIN links to its Amazon page, with copy buttons for the ASIN and the SKU', /<a class="pk-asin" href="https:\/\/www\.amazon\.com\/dp\/B0RUNNER01" target="_blank"/.test(t)
    && /data-pkcopy="B0RUNNER01"/.test(t) && /RUN-01<button type="button" class="pk-copy" data-pkcopy="RUN-01"/.test(t), strip(t).slice(0, 200));
  const B = S.download('st', C.staXlSpec), sh = B.sheets['Campaign × Product'] || [];
  ok('product rows: ASIN, Parent ASIN, SKU, Title first, then the campaign with its state', head(sh).slice(0, 6).join('|') === 'ASIN|Parent ASIN|SKU|Title|Campaign|Campaign state', head(sh).slice(0, 6).join('|'));
  const i = sh.findIndex((r, k) => k && cellOf(sh, k, 'ASIN') === 'B0NAPKIN01');
  ok('…the ASIN, its parent, SKU and title', i > 0 && cellOf(sh, i, 'Parent ASIN') === 'B0NAPPAR01' && cellOf(sh, i, 'SKU') === 'NAP-01' && cellOf(sh, i, 'Title') === 'Linen napkins, set of 6'
    && cellOf(sh, i, 'Ad group state') === 'paused');
  ok('every row on screen (CP_LAST, not only the first 300), typed', sh.length - 1 === C.getCpLast().length && !typedOk(B.spec.sheets[0], sh) && fileOk(B.z, B.names).ok, typedOk(B.spec.sheets[0], sh));
  const Sm = B.sheets.Summary;
  ok('…the Summary\'s counts are the footer\'s (bad / watch / good, running)', sumOf(Sm, 'Running') === C.getCpLast().filter(r => r.st === 'E').length
    && near(sumOf(Sm, 'Spend'), C.getCpLast().reduce((a, r) => a + r.sp, 0)));
}

console.log('== N-Gram Analysis ==');
{
  const S = page(), { C, $ } = S;
  $('paneNgram').classList.remove('hide');
  $('ngBrand').value = 'SP';
  C.NGS.size = 1; C.NGS.min = 1;
  C.renderNg();
  const rows = C.getNGLAST();
  const B = S.download('ngram', C.ngXlSpec), sh = B.sheets['1-word patterns'] || [], Sm = B.sheets.Summary;
  ok('the file: Summary and "1-word patterns", well formed', B.names.join('|') === 'Summary|1-word patterns' && fileOk(B.z, B.names).ok, B.names.join('|'));
  ok(`every pattern on screen, in the table's order (${rows.length})`, rows.length > 0 && sh.length - 1 === rows.length && sh.slice(1).every((r, i) => cellOf(sh, i + 1, 'N-gram') === rows[i].term));
  ok('a row starts with its campaigns and ad groups and their states, then the pattern', head(sh).slice(0, 5).join('|') === 'Campaign|Campaign state|Ad group|Ad group state|N-gram', head(sh).slice(0, 5).join('|'));
  const iN = sh.findIndex((r, i) => i && cellOf(sh, i, 'N-gram') === 'napkins');
  ok('…"napkins": the napkins campaign (enabled), its ad group (paused), its ASIN and parent', iN > 0 && cellOf(sh, iN, 'Campaign') === 'SP - Napkins - Auto' && cellOf(sh, iN, 'Campaign state') === 'enabled'
    && cellOf(sh, iN, 'Ad group state') === 'paused' && cellOf(sh, iN, 'Advertised ASINs') === 'B0NAPKIN01' && cellOf(sh, iN, 'Parent ASINs') === 'B0NAPPAR01', iN > 0 ? sh[iN].map(c => c && c.v).slice(0, 14).join('|') : 'no row');
  const iR = sh.findIndex((r, i) => i && cellOf(sh, i, 'N-gram') === 'runner');
  ok('…"runner", in three campaigns: their states counted ("2 enabled · 1 paused"), every ASIN they advertise, the campaign IDs', iR > 0
    && /2 enabled/.test(cellOf(sh, iR, 'Campaign state')) && /1 paused/.test(cellOf(sh, iR, 'Campaign state'))
    && cellOf(sh, iR, 'Advertised ASINs').split(', ').sort().join() === 'B0NAPKIN01,B0RUNNER01' && cellOf(sh, iR, 'Campaign IDs').split(', ').sort().join() === 'c1,c2,c3',
  iR > 0 ? [cellOf(sh, iR, 'Campaign state'), cellOf(sh, iR, 'Advertised ASINs'), cellOf(sh, iR, 'Campaign IDs')].join(' | ') : 'no row');
  ok('typed: spend, ACoS, counts as numbers with their formats', !typedOk(B.spec.sheets[0], sh), typedOk(B.spec.sheets[0], sh));
  const box = k => Number((($('ngBoxes').innerHTML.match(new RegExp(`aria-label="${k}: (\\d+) patterns`)) || [])[1]));
  ok('the Summary\'s boxes are the page\'s (Waste, Winner, Mixed, Needs data)', sumOf(Sm, 'Waste patterns (box)') === box('Waste patterns') && sumOf(Sm, 'Winner patterns (box)') === box('Winner patterns')
    && sumOf(Sm, 'Mixed (box)') === box('Mixed') && sumOf(Sm, 'Needs data (box)') === box('Needs data'), [sumOf(Sm, 'Waste patterns (box)'), box('Waste patterns')].join());
  ok('…the rows\' totals: patterns and spend', sumOf(Sm, 'Patterns') === rows.length && near(sumOf(Sm, 'Ad spend (patterns overlap)'), rows.reduce((t, g) => t + g.sp, 0)));
  ok('…the window\'s dates as date cells, and the filters', sumOf(Sm, 'From') === xlDay('2026-10-14') && sumCell(Sm, 'To').s === 6 && /Pattern size: 1-word/.test(sumOf(Sm, 'Filters applied'))
    && /Minimum clicks: 1/.test(sumOf(Sm, 'Filters applied')), sumOf(Sm, 'Filters applied'));
  // An ASIN in the search.
  $('ngFilter').value = 'B0NAPKIN01';
  C.renderNg();
  const B2 = S.download('ngram', C.ngXlSpec), sh2 = B2.sheets['1-word patterns'] || [];
  ok('an ASIN typed in capitals finds the patterns of the search terms advertising it, and the file follows', C.getNGLAST().length > 0 && sh2.length - 1 === C.getNGLAST().length
    && sh2.slice(1).every((r, i) => (cellOf(sh2, i + 1, 'Advertised ASINs') || '').includes('B0NAPKIN01')) && /Search: B0NAPKIN01/.test(sumOf(B2.sheets.Summary, 'Filters applied')));
  $('ngFilter').value = 'b0nappar01';
  C.renderNg();
  ok('…its parent too', C.getNGLAST().length === sh2.length - 1);
  $('ngFilter').value = '';
  // The parent filter.
  C.STA_F.par.add('SP|B0RUNPAR01'); C.STS.stamp++;
  C.renderNg();
  const B3 = S.download('ngram', C.ngXlSpec), sh3 = B3.sheets['1-word patterns'] || [];
  ok('the parent filter narrows the patterns and the file to that product\'s search terms', C.getNGLAST().length > 0 && sh3.length - 1 === C.getNGLAST().length
    && sh3.slice(1).every((r, i) => cellOf(sh3, i + 1, 'Parent ASINs') === 'B0RUNPAR01') && /Parent product: /.test(sumOf(B3.sheets.Summary, 'Filters applied')), `${sh3.length - 1} rows`);
  clearF(C);
}

console.log('== Placement ==');
{
  const S = page(), { C, $ } = S;
  C.setPlc(JSON.parse(JSON.stringify(NIGHTLY)));
  $('plcBrand').value = 'SP';
  $('panePlc').classList.remove('hide');
  C.renderPlc();
  C.renderPlx();
  const P = C.getPlx(), shown = P.sorted.flatMap(c => c.rowsShown);
  const B = S.download('plc', C.plxXlSpec), Sm = B.sheets.Summary, sh = B.sheets.Decisions || [];
  ok('the file: Summary, Decisions, Campaigns, Placement totals, Spend with no orders; well formed', B.names.join('|') === 'Summary|Decisions|Campaigns|Placement totals|Spend with no orders' && fileOk(B.z, B.names).ok, B.names.join('|'));
  ok(`Decisions: every campaign × placement row on screen, in the table's order (${shown.length})`, shown.length > 0 && sh.length - 1 === shown.length
    && sh.slice(1).every((r, i) => cellOf(sh, i + 1, 'Placement') === shown[i].name && cellOf(sh, i + 1, 'Campaign ID') === String(shown[i].cid))
    && ($('plxTable').innerHTML.match(/class="sta-subrow/g) || []).length === shown.length);
  ok('a row starts with the campaign and its state; the advertised ASINs and parents are on it', head(sh).slice(0, 2).join('|') === 'Campaign|Campaign state'
    && sh.slice(1).every((r, i) => /^B0/.test(cellOf(sh, i + 1, 'Advertised ASINs') || '')) && sh.some((r, i) => i && cellOf(sh, i, 'Advertised ASINs') === 'B0NAPKIN01' && cellOf(sh, i, 'Parent ASINs') === 'B0NAPPAR01'));
  const iTos = sh.findIndex((r, i) => i && cellOf(sh, i, 'Campaign ID') === 'c1' && cellOf(sh, i, 'Placement') === 'Top of Search');
  ok('the adjustment now is a % cell (+20% → 0.2), spend money, clicks whole numbers', near(cellOf(sh, iTos, 'Adjustment now'), 0.2) && sh[iTos][colOf(sh, 'Adjustment now')].s === 3
    && cellOf(sh, iTos, 'Spend') === 150 && sh[iTos][colOf(sh, 'Clicks')].s === 4 && !typedOk(B.spec.sheets[0], sh), typedOk(B.spec.sheets[0], sh));
  ok('Campaigns, Placement totals and Spend with no orders are typed too', [1, 2, 3].every(k => !typedOk(B.spec.sheets[k], B.sheets[B.names[k + 1]])));
  const worst = B.sheets['Spend with no orders'];
  ok('Spend with no orders: every row (not only the 200 shown), with the campaign\'s state and ASINs where its campaign is known', worst.length - 1 === 2
    && cellOf(worst, 1, 'Advertised ASINs') === 'B0NAPKIN01' && cellOf(worst, 1, 'Campaign state') === 'enabled' && cellOf(worst, 2, 'Campaign ID') === 'c1');
  ok('Placement totals: the nightly report, no TOTAL row (the Summary has it)', B.sheets['Placement totals'].length - 1 === 2 && !B.sheets['Placement totals'].some(r => r[0] && r[0].v === 'TOTAL'));
  ok('the Summary\'s window: the decisions\' days as date cells, and what they are', sumOf(Sm, 'From') === xlDay('2026-10-14') && sumOf(Sm, 'To') === xlDay('2026-11-12') && /Settled/.test(sumOf(Sm, 'Window')), sumOf(Sm, 'Window'));
  const kpi = strip($('plxKpis').innerHTML);
  const share = Number((kpi.match(/Top of Search share(?: · [^%]*?)? ([\d.]+)%/) || [])[1]), props = Number((kpi.match(/Placement proposals (\d+)/) || [])[1]);
  ok('…the cards\' figures (Top of Search share, proposals)', Math.abs(sumOf(Sm, 'Top of Search share (card)') * 100 - share) < 0.1 && sumOf(Sm, 'Placement proposals (card)') === props, `${sumOf(Sm, 'Top of Search share (card)')} vs ${share}; ${sumOf(Sm, 'Placement proposals (card)')} vs ${props}`);
  ok('…the nightly totals (spend with no orders = the table\'s TOTAL)', sumOf(Sm, 'Nightly: spend with no orders') === 820 && sumOf(Sm, 'Nightly: ad spend') === 2300);
  ok('…the filters', /Brand: Ridhi/.test(sumOf(Sm, 'Filters applied')), sumOf(Sm, 'Filters applied'));
  // An ASIN in the search.
  $('plxFilter').value = 'B0NAPKIN01';
  C.renderPlx();
  ok('an ASIN typed in capitals finds the campaigns advertising it', C.getPlx().all.length === 1 && C.getPlx().all[0].cid === 'c2', C.getPlx().all.map(c => c.cid).join());
  $('plxFilter').value = 'b0runpar01';
  C.renderPlx();
  ok('…its parent, in lower case, too', C.getPlx().all.map(c => c.cid).join() === 'c1');
  $('plxFilter').value = 'napkins';
  C.renderPlx();
  ok('another search matches the campaign name as before', C.getPlx().all.map(c => c.cid).join() === 'c2');
  $('plxFilter').value = 'B0ZZZ00000';
  C.renderPlx();
  ok('an ASIN no campaign advertises finds none', C.getPlx().all.length === 0);
  $('plxFilter').value = '';
  // The parent filter.
  C.STA_F.par.add('SP|B0NAPPAR01'); C.STS.stamp++;
  C.renderPlc();
  C.renderPlx();
  const B2 = S.download('plc', C.plxXlSpec), sh2 = B2.sheets.Decisions || [];
  ok('the parent filter narrows the decisions and the file to the campaigns advertising it', C.getPlx().all.map(c => c.cid).join() === 'c2' && sh2.length - 1 === C.getPlx().sorted.flatMap(c => c.rowsShown).length
    && sh2.slice(1).every((r, i) => cellOf(sh2, i + 1, 'Campaign ID') === 'c2') && /Parent product: /.test(sumOf(B2.sheets.Summary, 'Filters applied')));
  ok('…and the spend with no orders follows it', (B2.sheets['Spend with no orders'] || []).length - 1 === 1);
  clearF(C);
  // A decision chip: only its rows.
  C.setPlxAct('thin');
  C.renderPlx();
  const B3 = S.download('plc', C.plxXlSpec);
  ok('a decision chip: the Decisions sheet holds its rows only, and the Summary says it', (B3.sheets.Decisions || []).slice(1).every((r, i) => cellOf(B3.sheets.Decisions, i + 1, 'Decision') === 'Not enough data')
    && /Decision: Not enough data/.test(sumOf(B3.sheets.Summary, 'Filters applied')), sumOf(B3.sheets.Summary, 'Filters applied'));
  C.setPlxAct('');
}

console.log('== Stage 4: window and scope on the money tiles, dated chips, small terms, why Burning money and Waste differ, Placement vs STA spend ==');
{
  const S = page(), { C, $ } = S;
  C.ST.set.d.SP.dropped = 4; C.ST.set.d.SP.dropSpend = 12.5;   // four small terms, $12.50, not judged
  C.STS.stamp++;
  C.setView('all');
  C.renderSt();
  const sum = strip($('stSum').innerHTML), win = ' · settled 14 Oct–12 Nov · Ridhi ';
  ok('STA strip: Money at stake, Ad spend, Ad sales and Not listed say their window and brand ("settled 14 Oct–12 Nov · Ridhi")',
    ['Money at stake', 'Ad spend', 'Ad sales', 'Not listed'].every(k => sum.includes(k + win + '$')), sum.slice(0, 300));
  ok('…Money at stake adds "+ $13 in small terms not judged yet" (the report\'s small terms, $12.50)', /Money at stake · [^$]*\$122 each term counted once · \+ \$13 in small terms not judged yet/.test(sum), sum.slice(0, 200));
  ok('…and the "Data as of" bar says it beside the figure', /Money at stake \$122 \+ \$13 in small terms not judged yet/.test(strip($('stAsOf').innerHTML)), strip($('stAsOf').innerHTML));
  const chip = k => (new RegExp(`data-win="${k}"[^>]*>([\\s\\S]*?)</button>`).exec($('stWin').innerHTML) || [])[1] || '';
  ok('the window chips show their real days: 30 days "settled 14 Oct–12 Nov", 7 days "calendar 26 Nov–2 Dec"',
    chip('30') === '30 days<small class="pk-chipd">settled 14 Oct–12 Nov</small>' && chip('7') === '7 days<small class="pk-chipd">calendar 26 Nov–2 Dec</small>', chip('30') + ' | ' + chip('7'));
  ok('…a chip with no report yet still says "coming soon"', chip('14') === '14 days<small>coming soon</small>', chip('14'));
  const box = strip($('stBoxes').innerHTML);
  ok('Burning money: its window and brand, and an "i"', box.startsWith(' Burning money · settled 14 Oct–12 Nov · Ridhi i $95 on 3 term rows') && /data-pkwhy="sta-burn"/.test($('stBoxes').innerHTML), box.slice(0, 120));
  const why = strip(C.PK_WHY['sta-burn']()), G = C.ngWasteFig('SP');
  ok('…the "i": Burning money = the box ($95, 3 term rows), N-Gram\'s Waste = N-Gram\'s own figure ($345, 8 terms, 3 patterns)',
    why.includes('Search Term Analysis · Burning money $95 (3 term rows)') && G.sp === 345 && why.includes(`N-Gram · Waste patterns $345 (${G.n} search terms, ${G.pats} patterns)`), why.slice(0, 300));
  ok('…and names the window, the brand and the small terms neither counts', why.includes('settled 14 Oct–12 Nov · Ridhi, before each page\'s own filters') && why.includes('Neither counts the small terms ($13, not judged yet)'), why.slice(-300));
  // N-Gram: the same two figures from the other side.
  $('paneNgram').classList.remove('hide');
  $('ngBrand').value = 'SP';
  C.NGS.size = 1; C.NGS.min = 1;
  C.renderNg();
  const ng = strip($('ngBoxes').innerHTML);
  ok('N-Gram: Waste patterns and Winner patterns say their window and brand; Waste has the "i"', ng.includes('Waste patterns · settled 14 Oct–12 Nov · Ridhi i 3 patterns $345 spend in 8 search terms')
    && ng.includes('Winner patterns · settled 14 Oct–12 Nov · Ridhi ') && /data-pkwhy="ng-waste"/.test($('ngBoxes').innerHTML), ng.slice(0, 260));
  ok('…its "i" opens the same answer as Search Term Analysis\'s', strip(C.PK_WHY['ng-waste']()) === why);
  ok('…the box\'s figure is N-Gram\'s Waste figure in the answer', C.getNGLAST().filter(g => g.sp > 0).length > 0 && /\$345 spend/.test(ng));
}
{
  const S = page(), { C, $ } = S;
  C.setPlc(JSON.parse(JSON.stringify(NIGHTLY)));
  $('plcBrand').value = 'SP';
  $('panePlc').classList.remove('hide');
  C.renderPlc();
  C.renderPlx();
  const P = C.getPlx();
  const plcSp = P.camps.reduce((t, c) => t + c.sp, 0);
  const msg = strip($('plcMsg').innerHTML);
  ok(`Placement: ad spend ($${plcSp}) differs from Search Term Analysis's ($366): the data line names the gap, both figures, the days and why`, plcSp === 379
    && msg.includes('Ad spend differs from Search Term Analysis\'s by $13 (3.6%): $379 here, Amazon\'s placement report for every campaign, against $366 there')
    && msg.includes('over the same days (14 Oct – 12 Nov)') && msg.includes('Why: two separate Amazon reports'), msg.slice(0, 400));
  // The same spend in both reports: no line.
  C.ST.plc.d.SP.rows[4].sp -= 13; C.STS.stamp++;
  C.renderPlx();
  ok('…when the two reports agree (within $1), no line', C.getPlx().settled && C.getPlx().camps.reduce((t, c) => t + c.sp, 0) === 366 && !C.plxSpendDiff(C.getPlx()) && !/differs from Search Term Analysis/.test($('plcMsg').innerHTML), strip(C.plxSpendDiff(C.getPlx())));
  const kpi = strip($('plxKpis').innerHTML);
  ok('…the share and ACoS cards say their window and brand', /Top of Search share · settled 14 Oct–12 Nov · Ridhi [\d.]+%/.test(kpi) && /Top of Search ACoS · settled 14 Oct–12 Nov · Ridhi /.test(kpi), kpi.slice(0, 200));
  const c30 = (/data-win="30"[^>]*>([\s\S]*?)<\/button>/.exec($('plcWinSeg').innerHTML) || [])[1];
  ok('…the 30 days chip: "settled 14 Oct–12 Nov"', c30 === '30 days<small class="pk-chipd">settled 14 Oct–12 Nov</small>', c30);
}

console.log('== Stage 5: Search Term Analysis\'s More filters, the address, saved views, one date range across the Ads pages ==');
// A browser's storage and address for the page.
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
// The real choices of the lists the tests set (the stub page gives every element the brand's).
const lists = $ => { $('stFChg').tagName = 'SELECT'; $('stFChg').options = [{ value: '' }, { value: '14' }]; $('stBrand').tagName = 'SELECT'; };
function browser(hash, ss) {
  const loc = { hash: hash || '#st', pathname: '/', search: '' };
  return { location: loc, history: { state: null, replaceState: (st, t, u) => { loc.hash = u.slice(u.indexOf('#')); } }, sessionStorage: ss || mem(), localStorage: mem(), TAB_NOW: 'st', window: { prompt: () => 'Runner check', addEventListener() {} } };
}
{
  const B = browser(), S = page(B), { C, $ } = S;
  lists($);
  C.setView('all');
  C.renderSt();
  const rows = () => C.staLists().all;
  const all = rows().length;
  $('stFMinI').value = '2000';
  C.renderSt();
  ok(`Min impressions 2,000: only the term rows with 2,000 or more (${rows().length} of ${all}); a chip "Min impressions: 2,000"; the button counts 1`,
    rows().length === 5 && all === 12 && rows().every(r => r.i >= 2000) && /Min impressions: 2,000/.test(strip($('stChips').innerHTML)) && $('stMoreN').textContent === 1, rows().map(r => r.i).join());
  $('stFMinI').value = '';
  $('stFAcosLo').value = '15'; $('stFAcosHi').value = '25';
  C.renderSt();
  ok('ACoS 15–25%: the rows whose ACoS is in it (20.0%, 16.7%); a chip "ACoS 15–25%"', rows().map(r => r.acos.toFixed(1)).sort().join() === '16.7,20.0' && /ACoS: 15–25%/.test(strip($('stChips').innerHTML)), rows().map(r => r.acos).join());
  $('stFAcosLo').value = '80'; $('stFAcosHi').value = '';
  C.renderSt();
  ok('ACoS from 80%: 81.8%, and the 8 rows with spend and no sales (no ceiling)', rows().length === 9 && rows().every(r => r.acos == null ? r.sp > 0 : r.acos >= 80), rows().map(r => r.acos).join());
  $('stFAcosLo').value = ''; $('stFAcosHi').value = '50';
  C.renderSt();
  ok('ACoS to 50%: never a row with no sales', rows().length === 3 && rows().every(r => r.acos != null && r.acos <= 50), rows().map(r => r.acos).join());
  $('stFAcosHi').value = '';
  // Changed by Sellora in the last 14 days: a bid sent 3 days ago on table runner's broad keyword, one 20 days ago on the auto target.
  C.ST_RL.items.push({ kind: 'bid', pathKey: 'p:SP|a1|table runner|broad', status: 'done', doneAt: Date.now() - 3 * 86400000 },
    { kind: 'bid', pathKey: 'p:SP|a2|close-match|targeting_expression_predefined', status: 'done', doneAt: Date.now() - 20 * 86400000 });
  $('stFChg').value = '14';
  C.renderSt();
  ok('Changed by Sellora in the last 14 days: the rows of the keyword changed 3 days ago, not the target changed 20 days ago', rows().length === 3 && rows().every(r => r.pathKey === 'p:SP|a1|table runner|broad')
    && /Changed: by Sellora, last 14 days/.test(strip($('stChips').innerHTML)), rows().map(r => r.pathKey).join());
  // The address: the filters after "#st?", defaults left out.
  ok('the filters go into the address: "#st?brand=SP&chg=14"', B.location.hash === '#st?brand=SP&chg=14', B.location.hash);
  C.staStSet({ chg: '' }, false);
  $('stFilter').value = 'runner';
  C.setWin('7');
  C.renderSt();
  ok('…the search and the window too ("#st?brand=SP&q=runner&win=7")', B.location.hash === '#st?brand=SP&q=runner&win=7', B.location.hash);
  // A saved view, then other filters, then the view back.
  ok('Save view keeps them under a name (asked)', C.pkViewSave('st', 'Runner check') === true);
  C.staStSet({ brand: 'ALL', q: '', mini: '500', view: 'burn' }, true);
  C.renderSt();
  ok('…other filters set (a view replaced: every filter not named back to its default)', $('stFilter').value === '' && $('stFMinI').value === '500' && C.getWin() === '30' && $('stBrand').value === 'ALL'
    && B.location.hash === '#st?mini=500&view=burn', B.location.hash);
  C.pkViewPick('st', 'v:Runner check');
  ok('…picking the view puts its filters back (brand, search, window, view)', $('stBrand').value === 'SP' && $('stFilter').value === 'runner' && $('stFMinI').value === '' && C.getWin() === '7'
    && B.location.hash === '#st?brand=SP&q=runner&win=7', B.location.hash);
  ok('…the Views menu lists it', /<option value="v:Runner check">Runner check<\/option>/.test($('stViews').innerHTML), $('stViews').innerHTML.slice(0, 200));
}
{
  // A link with filters opens the page with them.
  const B = browser('#st?brand=SP&q=vinyl&mini=2000&win=30&act=neg'), S = page(B), { C, $ } = S;
  lists($);
  $('stBrand').value = 'ALL';
  C.staFromHash();
  ok('a link "#st?brand=SP&q=vinyl&mini=2000&act=neg" opens with those filters, More filters open', $('stBrand').value === 'SP' && $('stFilter').value === 'vinyl' && $('stFMinI').value === '2000' && C.getAct() === 'neg'
    && !$('stMore').classList.contains('hide'));
  ok('…an unknown value in the link is ignored (brand=XX keeps the brand)', (C.staStSet({ brand: 'XX' }, false), $('stBrand').value === 'SP'));
}
{
  // One date range across the Ads pages: a pick here is kept for the visit; another Ads page's pick is adopted here when it is one of these windows.
  const ss = mem(), B = browser('#st', ss), S = page(B), { C, $ } = S;
  C.ST.wx = Object.assign(C.ST.wx || {}, {});
  C.renderSt();
  const chips = $('stWin').innerHTML;
  ok('the window bar: the seven ranges in order; Yesterday, Last full week and 13 weeks greyed with their days, saying why',
    (chips.match(/<button/g) || []).length === 7 && /^<button[^>]*pk-roff[^>]*title="Yesterday \([^)]+\): not on this page: it reads Amazon&#39;s 7-, 14-, 30- and 60-day reports">Yesterday<small>/.test(chips)
    && /Last full week<small>[^<]+<\/small><\/button><button[^>]*pk-roff[^>]*>13 weeks<small>/.test(chips) && /data-win="30" data-pkr="30"/.test(chips), chips.slice(0, 300));
  C.renderSt();
  ok('…a chip that can be picked carries data-pkr (the kit keeps the pick); a coming one does not', /data-win="7" data-pkr="7"/.test($('stWin').innerHTML) && !/data-win="14" data-pkr/.test($('stWin').innerHTML));
  ss.setItem('sellora.adsRange', '7');
  C.setWin('30');
  ok('opening with "7 days" picked on another Ads page: adopted', C.staRangeAdopt() === true && C.getWin() === '7');
  ss.setItem('sellora.adsRange', 'lw');
  ok('…"Last full week" (not a window here): the window stays', C.staRangeAdopt() === false && C.getWin() === '7');
}

{
  // N-Gram: min impressions and the ACoS range over the patterns (their search terms' impressions summed); the classes only
  // in the boxes; its filters in the address.
  const B = browser('#ngram'); B.TAB_NOW = 'ngram';
  const S = page(B), { C, $ } = S;
  $('paneNgram').classList.remove('hide');
  $('ngBrand').value = 'SP';
  C.NGS.size = 1; C.NGS.min = 1;
  C.renderNg();
  const grams = () => C.getNGLAST().map(g => g.gram).join();
  ok('N-Gram: a pattern\'s impressions are its search terms\' ("runner" 14,400)', C.getNGLAST().find(g => g.gram === 'runner').i === 14400);
  $('ngMinI').value = '5000';
  C.renderNg();
  ok('…Min impressions 5,000: runner, table, plastic, vinyl; a chip "Min impressions: 5,000"; the boxes count the same patterns', grams() === 'runner,table,plastic,vinyl'
    && /Min impressions: 5,000/.test(strip($('ngChips').innerHTML)) && [...$('ngBoxes').innerHTML.matchAll(/<div class="sta-big"><b>(\d+)<\/b>/g)].reduce((t, m) => t + Number(m[1]), 0) === 4, grams());
  $('ngMinI').value = ''; $('ngAcosLo').value = '40'; $('ngAcosHi').value = '50';
  C.renderNg();
  ok('…ACoS 40–50%: runner (48.2%) and napkins (41.7%), no pattern without sales', grams() === 'runner,napkins' && /ACoS: 40–50%/.test(strip($('ngChips').innerHTML)), grams());
  ok('…the filters in the address: "#ngram?brand=SP&size=1&min=1&alo=40&ahi=50"', B.location.hash === '#ngram?brand=SP&alo=40&ahi=50&min=1', B.location.hash);
  ok('the classes are picked in one place, the boxes: no Classification list and no class chips on screen', !/data-a=/.test($('ngActBar').innerHTML)
    && /<div class="hide"><label class="sta-fld"><span class="sta-lab">Classification<\/span>/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'index.html'), 'utf8')));
  $('ngAcosLo').value = ''; $('ngAcosHi').value = '';
  ok('…a saved view keeps the box picked', (() => { C.NGS.cls = 'winner'; C.renderNg(); const r = C.pkViewSave('ngram', 'Winners'); C.NGS.cls = ''; C.pkViewPick('ngram', 'v:Winners'); return r === true && C.NGS.cls === 'winner'; })());
}
{
  // Placement: the State filter — enabled campaigns' on-Amazon placements by default; paused campaigns and Off Amazon on request.
  const B = browser('#plc'); B.TAB_NOW = 'plc';
  const S = page(B), { C, $ } = S;
  C.setPlc(JSON.parse(JSON.stringify(NIGHTLY)));
  $('plcBrand').value = 'SP';
  $('panePlc').classList.remove('hide');
  C.ST.plc.d.SP.rows.push({ cid: 'c3', cn: 'SP - Runner - Phrase', p: 'Top of Search on-Amazon', i: 900, c: 30, sp: 12, o: 1, s: 30 }, { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Off Amazon', i: 700, c: 10, sp: 5, o: 0, s: 0 });
  C.STS.stamp++;
  $('plxState').tagName = 'SELECT';
  $('plxState').options = ['enabled', 'paused', 'off', ''].map(value => ({ value, textContent: '' }));
  $('plxState').value = 'enabled';
  C.renderPlc(); C.renderPlx();
  const P = C.getPlx(), shown = () => C.getPlx().shown.flatMap(c => c.rowsShown.map(r => r.cid + ':' + r.pk)).sort().join();
  ok('Placement, State "Enabled · on Amazon" (the default): the paused campaign\'s row and the Off Amazon row are not in the table', shown() === 'c1:pp,c1:ros,c1:tos,c2:ros,c2:tos', shown());
  ok('…the cards still count every row (7), the decision chips leave out Paused and Off Amazon', P.rowsAll.length === 7 && !/data-a="paused"|data-a="off"/.test($('plxActBar').innerHTML)
    && /data-a=""[^>]*>All<span>5<\/span>/.test($('plxActBar').innerHTML), $('plxActBar').innerHTML.slice(0, 300));
  ok('…the State list says how many each holds', $('plxState').options.map(o => o.textContent).join(' | ') === 'Enabled · on Amazon (5) | Paused campaigns (1) | Off Amazon (1) | Every state (7)', $('plxState').options.map(o => o.textContent).join(' | '));
  $('plxState').value = 'paused'; C.renderPlx();
  ok('…"Paused campaigns": only c3', shown() === 'c3:tos' && B.location.hash === '#plc?brand=SP&state=paused', shown() + ' ' + B.location.hash);
  $('plxState').value = 'off'; C.renderPlx();
  ok('…"Off Amazon": only that row', shown() === 'c1:off');
  $('plxState').value = ''; C.renderPlx();
  ok('…"Every state": all 7, as before Stage 5', shown().split(',').length === 7 && B.location.hash === '#plc?brand=SP', B.location.hash);
  const spec = C.plxXlSpec();
  ok('…Download Excel names the State in its filters', JSON.stringify(spec.filters).includes('["State","Every state"]'), JSON.stringify(spec.filters));
}
console.log('== Stage 6: one page layout — Search Term Analysis, N-Gram, Placement, Dayparting ==');
{
  // The order of each pane's blocks in index.html: Header · Data line (the no-target warning under it) · Controls · … · Footer.
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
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
  const St = kids('paneSt'), Ng = kids('paneNgram'), Pl = kids('panePlc'), Dp = kids('paneDaypart');
  const fits = (K, key, asOf, warn) => /data-pkhead="/.test(K[0]) && K[0].includes(`"${key}"`) && K[1] === asOf && (!warn || K[2] === warn) && /pk-controls/.test(K[warn ? 3 : 2]) && K.some(x => x.includes(`data-pkfoot="${key}"`));
  ok('Search Term Analysis: Header · Data line · the no-target warning · Controls (sticky) · At a glance · Where to act · the table · Footer', fits(St, 'st', '#stAsOf.ads-asofs', '#stTgtWarn.sta-tgtwarns.hide')
    && St.indexOf('#stSum.sta-sum') < St.indexOf('#stBoxes.sta-boxes') && St.indexOf('#stBoxes.sta-boxes') < St.indexOf('.card.sta-tcard') && St.findIndex(x => /pkfoot/.test(x)) > St.indexOf('.card.sta-tcard'), St.join(' '));
  ok('N-Gram: Header · Data line · the no-target warning · Controls · the boxes · the table · Footer', fits(Ng, 'ngram', '#ngAsOf.ads-asofs', '#ngTgtWarn.sta-tgtwarns.hide') && Ng.findIndex(x => /pkfoot/.test(x)) > Ng.indexOf('.card.sta-tcard'), Ng.join(' '));
  ok('Placement: Header · Data line · the no-target warning · Controls · tiles · the decisions · the chart · the tables · Footer', fits(Pl, 'plc', '#plcAsOf.ads-asofs', '#plcTgtWarn.sta-tgtwarns.hide')
    && Pl.indexOf('#plxKpis.plx-kpis') < Pl.indexOf('.card.plx-chcard') && Pl.findIndex(x => /pkfoot/.test(x)) > Pl.lastIndexOf('.card.sta-tcard'), Pl.join(' '));
  ok('Dayparting: Header · Data line (the Ads bar, the hourly data\'s own line) · the demo note · Controls · the page · Sales calendar · Footer', Dp[0] === '.pk-head[data-pkhead="daypart"]' && Dp[1] === '#dpAsOf.ads-asofs' && Dp[2] === '#dpDataLine.ads-asof.dp-dataline'
    && Dp[3] === '#dpDemoNote.dp-demo.hide' && /pk-controls/.test(Dp[4]) && Dp.findIndex(x => /pkfoot/.test(x)) === Dp.indexOf('#dpCal.dsc-sec') + 1, Dp.join(' '));
  ok('…the warning still above the bar (24 Nov), every id once', html.indexOf('id="stTgtWarn"') < html.indexOf('id="stWin"') && html.indexOf('id="ngTgtWarn"') < html.indexOf('id="ngWin"')
    && ['stTgtWarn', 'stAsOf', 'stCols', 'ngTgtWarn', 'ngAsOf', 'ngCols', 'plcTgtWarn', 'plcAsOf', 'plxCols', 'dpAsOf', 'dpDataLine', 'dpDemoNote', 'dpCal'].every(id => (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
  ok('…a Columns picker beside each main table\'s title (before How Sellora decides)', /<span id="stCols" class="pk-colhost"><\/span>\s*<button id="stLegendBtn"/.test(html) && /<span id="plxCols" class="pk-colhost"><\/span>\s*<button id="plxLegendBtn"/.test(html)
    && /<b id="ngTitle">Word patterns<\/b><small id="ngSub"><\/small><\/div>\s*<span id="ngCols" class="pk-colhost"><\/span>/.test(html));
}
{
  // The table's frame after each draw: the action column by name (never hidden), the picker beside the title. PK_TBL: the
  // options each table was last framed with (the stub page's code is local to it).
  NAMES.push('PK_TBL');
  const S = page(), { C, $ } = S;
  C.setView('all');
  C.renderSt();
  const st = C.PK_TBL.stTable && ['stTable', C.PK_TBL.stTable];
  ok('Search Term Analysis: the table framed after each draw (pk-tbl); Next step / What to do never hidden; the picker in #stCols', !!st && st[1].page === 'st' && st[1].act.join() === 'Next step,What to do' && st[1].picker === 'stCols' && $('stTable').classList.contains('pk-tbl'), JSON.stringify(st));
  ok('…its footer: "Showing 1–N of N …"', /<span>Showing 1–\d+ of \d+ /.test($('stFoot').innerHTML), $('stFoot').innerHTML.slice(0, 120));
  $('paneNgram').classList.remove('hide');
  $('ngBrand').value = 'SP';
  C.NGS.size = 1; C.NGS.min = 1;
  C.renderNg();
  const ng = C.PK_TBL.ngTable && ['ngTable', C.PK_TBL.ngTable];
  ok('N-Gram: framed, Next step (its last column) never hidden, the picker in #ngCols; "Showing …" in its footer', !!ng && ng[1].page === 'ngram' && ng[1].act.join() === 'Next step' && ng[1].picker === 'ngCols' && /Showing 1–/.test($('ngFoot').innerHTML), JSON.stringify(ng));
}
{
  const S = page(), { C, $ } = S;
  const N = JSON.parse(JSON.stringify(NIGHTLY));
  for (let i = 0; i < 230; i++) N.d.SP.worst.push({ cn: 'SP - Extra ' + i, p: 'Rest of Search on-Amazon', c: 10, sp: 1 + i / 100 });
  C.setPlc(N);
  $('plcBrand').value = 'SP';
  $('panePlc').classList.remove('hide');
  C.renderPlc();
  C.renderPlx();
  const px = C.PK_TBL.plxTable && ['plxTable', C.PK_TBL.plxTable];
  ok('Placement: the decisions framed, Action never hidden, the picker in #plxCols', !!px && px[1].page === 'plc' && px[1].act.join() === 'Action' && px[1].picker === 'plxCols', JSON.stringify(px));
  const w = $('plcWorst').innerHTML;
  ok('…the spend with no orders past 200 rows: "Showing 200 of 232 · the most spent first" (the list itself as before: 200 rows)', /<tr class="pk-more"><td colspan="5" class="muted">Showing 200 of 232 · the most spent first<\/td><\/tr><\/tbody>$/.test(w)
    && (w.match(/<tr><td><div class="sta-pl">/g) || []).length === 200, w.slice(-200));
}
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'app', 'ads', 'daypart.js'), 'utf8');
  ok('Dayparting: the proposals table has an id and the frame after each draw (Change never hidden)', /<table id="dpPropTable" class="xl dp-prop">/.test(src) && /pkTableKit\('dpPropTable', \{ page: 'daypart', act: \['Change'\] \}\)/.test(src));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
