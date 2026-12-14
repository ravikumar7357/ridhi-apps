/* Create Listing — "Import from stock file" (stock-import.js, 1 Dec 2026).
 * A stock file of the manager's structure (sheet "replenishment-2026-11-30"; SKU, Brand, ASIN, Parent ASIN, Color, Size, Sub-Category, Status,
 * Total Stock, Warehouse, Fulfillable, L7, L14, L30, L90, L90 $, Cat, In Production): Need Listing rows of CPC Autumn Vine Round (6 sizes, on
 * Amazon already), a 72x140 under "Square Tablecloth", a SKU twice, a row with no colour, a Border Napkin, a row with no ASIN, Listed rows.
 * Amazon's real TABLECLOTH template structure (tablecloth2-fixture.js). One imported SKU is in the listing cache (title, bullets, attributes,
 * pictures, price) — the Partial Update / keep-vs-new cases. Nothing is sent to Amazon.
 *   node tests/stock-import-test.js */
const { load } = require('./listing-rules-test.js');
const { zipOf } = require('./flat-file-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000, IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const MP = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };

/* ----- the stock file (the manager's structure; shared strings like Excel writes them) ----- */
const HEAD = ['SKU', 'Brand', 'ASIN', 'Parent ASIN', 'Color', 'Size', 'Sub-Category', 'Status', 'Total Stock', 'Warehouse', 'Fulfillable', 'L7', 'L14', 'L30', 'L90', 'L90 $', 'Cat', 'In Production'];
const R = (sku, brand, asin, pa, color, size, sub, status) => [sku, brand, asin, pa, color, size, sub, status, 40, 10, 30, 2, 5, 9, 30, 912.5, 'B', 0];
const ROWS = [
  R('RCNE508', 'Ridhi', 'B0DS8LL5CP', 'B0DRYGRTF5', 'Strawberry Pink', '18x18', 'Embroidery Napkin', 'Listed'),
  R('CPC043-12R', 'CPC', 'B0HB54MH7R', 'B0FX15TBJM', 'Autumn Vine', '132 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC043-6R', 'CPC', 'B0HB56FWHC', 'B0FX15TBJM', 'Autumn Vine', '90 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC043-4R', 'CPC', 'B0HB55YB49', 'B0FX15TBJM', 'Autumn Vine', '60 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC043-120', 'CPC', 'B0HB58Z6X2', 'B0FX15TBJM', 'Autumn Vine', '120 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC043-8R', 'CPC', 'B0HB55QVG3', 'B0FX15TBJM', 'Autumn Vine', '110 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC043-72', 'CPC', 'B0HB5G39F8', 'B0FX15TBJM', 'Autumn Vine', '72 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC040-6R', 'CPC', 'B0HB55T362', 'B0FX15TBJM', 'Rustic Brown', '90 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC040-4R', 'CPC', 'B0HB56S9G4', 'B0FX15TBJM', 'Rustic Brown', '60 Round', 'Round Tablecloth', 'Need Listing'),
  R('CPC031-6R', 'CPC', 'B0FX1SIB01', 'B0FX15TBJM', 'Sage Garden', '90 Round', 'Round Tablecloth', 'Listed'),
  R('CPC050-6R', 'CPC', '', '', 'Sage Mist', '90 Round', 'Round Tablecloth', 'Need Listing'),
  R('RTC-612-6090', 'Ridhi', 'B0H7JGKCHR', 'B0G2M8QNMD', 'Kashmiri Saffron Paisley', '60x90', 'Rectangular Tablecloth', 'Need Listing'),
  R('RTC-612-6060', 'Ridhi', 'B0H7J95B5P', 'B0G2M8QNMD', 'Kashmiri Saffron Paisley', '60x60', 'Square Tablecloth', 'Need Listing'),
  R('RTC-612-72140', 'Ridhi', 'B0HN4XQC91', 'B0G2M8QNMD', 'Kashmiri Saffron Paisley', '72x140', 'Square Tablecloth', 'Need Listing'),
  R('RTC-626-6090', 'Ridhi', 'B0H7J9HMZR', 'B0G2M8QNMD', 'Amber Marigold', '60x90', 'Rectangular Tablecloth', 'Need Listing'),
  R('RTC-626-6090', 'Ridhi', 'B0H7J9HMZR', 'B0G2M8QNMD', 'Amber Marigold', '60x90', 'Rectangular Tablecloth', 'Need Listing'),
  R('RTC-626-70108', 'Ridhi', 'B0H7JDD2N9', 'B0G2M8QNMD', 'Amber Marigold', '70x108', 'Rectangular Tablecloth', 'Need Listing'),
  R('RTC-700-6090', 'Ridhi', 'B0H7J00001', 'B0G2M8QNMD', '', '60x90', 'Rectangular Tablecloth', 'Need Listing'),
  R('RCNB41', 'Ridhi', 'B0HN227STV', 'B0CTZRX86B', 'Chocolate Cosmos Red', '20x20', 'Border Napkin', 'Need Listing'),
  R('RCNB40', 'Ridhi', 'B0HN22SIB2', 'B0CTZRX86B', 'Cosmos Blue', '20x20', 'Border Napkin', 'Listed'),
  R('RTC211-6090', 'Ridhi', 'B0OURS0001', 'B0OURSPAR1', 'Rust Orange', '60x90', 'Rectangular Tablecloth', 'Listed'),
];
function stockFile(rows) {
  const strings = [], ix = new Map();
  const si = v => { if (!ix.has(v)) { ix.set(v, strings.length); strings.push(v); } return ix.get(v); };
  const rowXml = (r, cells) => `<row r="${r}">` + cells.map((v, c) => (v === '' || v == null ? '' : typeof v === 'number' ? `<c r="${col(c)}${r}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" t="s"><v>${si(v)}</v></c>`)).join('') + '</row>';
  const data = [HEAD].concat(rows).map((cells, k) => rowXml(k + 1, cells)).join('');
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:R${rows.length + 1}"/><sheetData>${data}</sheetData></worksheet>`;
  const sst = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map(s => `<si><t>${xesc(s)}</t></si>`).join('')}</sst>`;
  return zipOf([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="replenishment-2026-11-30" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml', sheet], ['xl/sharedStrings.xml', sst],
  ].map(([n, d]) => [n, Buffer.from(d, 'utf8')]));
}

/* ----- a page (the #ffBox stub of create-step3-test) with our listing cache ----- */
function boxOf(html, id) {
  const at = html.indexOf(`<div id="${id}"`);
  if (at < 0) return null;
  let depth = 0;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = at;
  let m;
  while ((m = re.exec(html))) { depth += m[0] === '</div>' ? -1 : 1; if (!depth) return [at, m.index + 6]; }
  return null;
}
const OLD_TITLE = 'CPC Autumn Vine Hand Block Print Round Tablecloth 90 Inch';
const PIC = n => `https://m.media-amazon.com/images/I/cpc043-6r-${n}.jpg`;
async function setup(o) {
  o = o || {};
  const now = Date.now(), store = o.store ? JSON.parse(JSON.stringify(o.store)) : {}, local = o.local || new Map(), errors = [];   // o.local: this browser's storage kept from another page load
  // (14 Dec 2026) the team answered once how a ROUND tablecloth size is written in a SKU when the Copy-from SKU cannot show it: our Round
  // sizes codes (90 Round → 6R) — the way every test written before sku-size.js expects. o.sizeway: false → a browser that never answered
  // (tests/create-sku-size-test.js); an object → those answers.
  if (o.sizeway !== false && !local.has('sellora.ff.sizeway')) local.set('sellora.ff.sizeway', JSON.stringify(o.sizeway || Object.fromEntries(['Ridhi', 'Whimsical Corner', 'CPC'].map(b => [`${b}|TABLECLOTH|round`, { st: { t: 'T' }, ex: '90 Round → 6R', at: 1 }]))));
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  const it = (sku, asin, b, pt, x) => Object.assign({ sku, asin, b, pt, t: '', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: '', theme: '', va: {}, img: {}, iss: [], readAt: now, rAt: now }, x || {});
  const tabs = { lmMeta: meta,
    lmListings_SP_1_0: { b: 'SP', items: {
      'RTC211-6090': it('RTC211-6090', 'B0OURS0001', 'SP', 'TABLECLOTH', { t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch', bl: ['One.'], psku: 'RTC211-P', theme: 'COLOR/SIZE', va: { color: 'Rust Orange', size: '90x60', material: 'Cotton' } }),
      RCNB40: it('RCNB40', 'B0HN22SIB2', 'SP', 'TABLE_NAPKIN', { t: 'Ridhi Cosmos Blue Border Napkins 20x20 Inch Set of 6', psku: 'RCNB-P' }) } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} },
    lmListings_CPC_1_0: { b: 'CPC', items: {
      // on Amazon, in our cache: a good title, 5 bullets, its attributes, 3 pictures, its parent
      'CPC043-6R': it('CPC043-6R', 'B0HB56FWHC', 'CPC', 'TABLECLOTH', { t: OLD_TITLE, bl: ['Hand block printed.', 'Pure cotton.', 'Machine wash.', 'Fits 6 chairs.', 'Gift ready.'], d: 'A round tablecloth.', kw: 'round tablecloth cotton',
        psku: 'CPC-RT-P', theme: 'COLOR/SIZE', va: { color: 'Autumn Vine', size: '90 Inch Round', item_shape: 'Round', material: 'Cotton' } }),
      // a Listed sibling of the same parent: how the other rows find their parent SKU
      'CPC031-6R': it('CPC031-6R', 'B0FX1SIB01', 'CPC', 'TABLECLOTH', { t: 'CPC Sage Garden Round Tablecloth 90 Inch', psku: 'CPC-RT-P', theme: 'COLOR/SIZE', va: { color: 'Sage Garden', size: '90 Inch Round' } }) } },
    lmCatalog_CPC_1_0: { b: 'CPC', items: { B0HB56FWHC: { asin: 'B0HB56FWHC', t: OLD_TITLE, img: { MAIN: { u: PIC('main'), w: 2000, h: 2000 }, PT01: { u: PIC(1), w: 2000, h: 2000 }, PT02: { u: PIC(2), w: 2000, h: 2000 } }, pa: ['B0FX15TBJM'], kids: [], vals: {}, readAt: now } } } };
  // o.items: more listings for the cache, { SP: { sku: item }, CPC: { … } } (create-three-rules-test: the brands' heading styles)
  if (o.items) ['SP', 'CPC'].forEach(b => Object.entries(o.items[b] || {}).forEach(([sku, x]) => { tabs[`lmListings_${b}_1_0`].items[sku] = it(sku, x.asin || 'B0' + sku.replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(8, 'X').slice(0, 8), b, x.pt || 'TABLECLOTH', x); }));
  let C;
  const pane = () => C.el('clPane');
  const document = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ click() {} }), activeElement: null,
    getElementById: id => (boxOf(pane().innerHTML, id) ? { scrollTop: 0, set outerHTML(v) { const h = pane().innerHTML, b = boxOf(h, id); pane().innerHTML = h.slice(0, b[0]) + v + h.slice(b[1]); } } : null) };
  // o.post: the backend's answer to a POST (imPost); o.ba: its answer to any other GET; o.window: the page's window (the test site's flag)
  // o.fa: + Fix all / Title Fix (title-fix.js ttCheck — the title safety check the page runs)
  C = load({ lm: true, ws: true, sp: true, ai: true, pr: true, cl: true, le: true, wizard: true, fa: !!o.fa, post: o.post, window: o.window, files: o.files,
    baCall: async q => { if (q.cache) return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(tabs[q.cache])) }; if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} }; return o.ba ? o.ba(q) : {}; },
    setDoc: async (ref, v) => { store[ref.path] = JSON.parse(JSON.stringify(v)); }, getDoc: async ref => ({ exists: () => !!store[ref.path], data: () => JSON.parse(JSON.stringify(store[ref.path])) }),
    ctx: { document, fetch: o.fetch || (async () => ({ text: async () => '{"ok":false}' })), API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} }, ME: { email: 'vee@example.com' },
      localStorage: { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) },
      console: { log() {}, warn() {}, info() {}, error: (...a) => errors.push(a.map(String).join(' ')) } } });
  C.errors = errors; C.store = store; C.local = local;
  if (C.setHealthLoaded) C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-6090', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-6090'].t, qty: 5, price: 39.99, status: 'Active', content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [{ brand: 'CPC', sku: 'CPC043-6R', asin: 'B0HB56FWHC', parent: 'B0FX15TBJM', title: OLD_TITLE, qty: 0, price: 54.99, status: 'Inactive', content: {} },
    { brand: 'CPC', sku: 'CPC031-6R', asin: 'B0FX1SIB01', parent: 'B0FX15TBJM', title: 'CPC Sage Garden Round Tablecloth 90 Inch', qty: 9, price: 54.99, status: 'Active', content: {} }] };
  C.lmStoreUse({ get: async () => null, put: async () => true });
  await C.lmEnsure(); await C.lmRefresh();
  let draft = null;
  C.clStoreUse({ get: async () => draft, put: async x => { draft = JSON.parse(JSON.stringify(x)); }, del: async () => { draft = null; } });
  local.set('sellora.cl.tab.vee@example.com', o.tab || 'new');
  await C.cwOpen();
  // Amazon's template per account: CPC's (its Brand list: CPC COTTON PRINT CLUB …) and Ridhi's (Ridhi) — each brand's rows use their own
  if (o.tpl !== false) { await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2({ brands: ['Ridhi'] })))); await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2()))); }
  C.getCL().step = 2;
  return C;
}
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const page = C => C.el('clPane').innerHTML;
const draw = C => { C.clDraw(); return page(C); };
const fam = (C, re) => C.sfFamilies().find(f => re.test(f.name));
const cellsOf = (C, sku) => { const tpl = C.getFF().tpl.TABLECLOTH, rows = C.ffRows(), r = rows.find(x => x.sku === sku), cells = C.ffCells(r, tpl, {}, ''); return code => cells[tpl.cols.findIndex(c => c.name === code)]; };
const STOCK = new Uint8Array(stockFile(ROWS));

module.exports = { stockFile, ROWS, HEAD, setup };
if (require.main === module) (async () => {
  console.log('== the stock file: only Need Listing rows, grouped into families, flags in plain words ==');
  const C = await setup({ tab: 'new' });
  let h = draw(C);
  ok('step 2 (New listing): the "Import from stock file" button', /Import from stock file/.test(h) && /data-sf-file="1"/.test(h));
  await C.sfUpload(file('Stock_Required_Ridhi__CPC_1.xlsx', STOCK));
  const SF = C.SF;
  ok('read: sheet "replenishment-2026-11-30", 21 rows, 17 Need Listing (CPC 9, Ridhi 8) — Listed rows not offered', SF.sheet === 'replenishment-2026-11-30' && SF.total === 21 && SF.rows.length === 17
    && SF.rows.filter(r => r.brand === 'CPC').length === 9 && !SF.rows.some(r => r.sku === 'RCNE508' || r.sku === 'CPC031-6R'), `${SF.sheet} ${SF.total} ${SF.rows.length}`);
  const av = fam(C, /^CPC · Autumn Vine/);
  ok('families by Brand + Color + Sub-Category: "CPC · Autumn Vine · Round Tablecloth · 6 sizes", sizes bigger first', av && av.name === 'CPC · Autumn Vine · Round Tablecloth · 6 sizes' && av.rows.map(r => r.size).join(',') === '132 Round,120 Round,110 Round,90 Round,72 Round,60 Round', av && av.rows.map(r => r.size));
  h = draw(C);
  ok('…the card: the file line (17 Need Listing: CPC 9, Ridhi 8), brand and sub-category filters, a checkbox per family, "6 already on Amazon"', /17 Need Listing<\/b> \(CPC 9, Ridhi 8\)/.test(h) && /data-sf-in="brand"/.test(h) && /data-sf-in="sub"/.test(h) && (h.match(/data-sf-pick=/g) || []).length === C.sfFamilies().length && /All already on Amazon — will be UPDATED/.test(h));
  const sq = fam(C, /Kashmiri Saffron Paisley · Square/);
  ok('FLAG: 72x140 under "Square Tablecloth" — said, not fixed', sq.flags.warn.some(x => /RTC-612-72140: 72x140 is not a square size \(it looks Rectangular\), but the file says "Square Tablecloth"/.test(x.msg)) && sq.rows.some(r => r.size === '72x140' && r.sub === 'Square Tablecloth'), JSON.stringify(sq.flags.warn));
  const am = fam(C, /Amber Marigold/);
  ok('FLAG: a SKU twice — "SKU RTC-626-6090 is in the file 2 times (rows 16, 17)" (Excel\'s row numbers: the header is row 1)', am.flags.err.some(x => /SKU RTC-626-6090 is in the file 2 times \(rows 16, 17\)/.test(x.msg)), JSON.stringify(am.flags.err));
  const nc = C.sfFamilies().find(f => f.rows.some(r => r.sku === 'RTC-700-6090'));
  ok('FLAG: no colour — "Row 19 (RTC-700-6090): no colour in the file"', nc.flags.err.some(x => x.msg === 'Row 19 (RTC-700-6090): no colour in the file'));
  ok('every row with an ASIN: "already on Amazon (…) — this row will UPDATE it"', av.flags.info.length === 6 && /already on Amazon \(B0HB54MH7R\) — this row will UPDATE it/.test(av.flags.info[0].msg));
  SF.brand = 'Ridhi'; SF.sub = 'Square Tablecloth';
  h = draw(C);
  ok('filter Ridhi + Square Tablecloth: only those families shown', (h.match(/data-sf-pick=/g) || []).length === 1 && /Kashmiri Saffron Paisley · Square Tablecloth/.test(h) && /72x140 is not a square size/.test(h));
  SF.brand = ''; SF.sub = '';

  console.log('== Use CPC · Autumn Vine · Round Tablecloth: the file\'s SKUs, ASINs, house-style sizes ==');
  {
    SF.pick.add(av.key);
    await C.sfUse();
    const L = C.getCL(), s = C.ffS();
    ok('basics: brand CPC, colour Autumn Vine, the 6 sizes, product Tablecloth; template TABLECLOTH chosen by the sub-category', L.wb.brandName === 'CPC' && L.wb.colours === 'Autumn Vine' && L.wb.sizes.split('\n').length === 6 && L.wb.product === 'Tablecloth' && L.pt === 'TABLECLOTH' && /The TABLECLOTH template is chosen/.test(L.msg), L.msg);
    ok('…the message: 6 rows, the SKUs are the file\'s own, 6 will be UPDATED (Partial Update)', /Imported 6 rows from Stock_Required_Ridhi__CPC_1\.xlsx/.test(L.msg) && /The SKUs are the file's own/.test(L.msg) && /6 already on Amazon — they will be UPDATED \(Partial Update\)/.test(L.msg));
    s.prefix = 'ZZZ'; s.design = '999'; s.pattern = '{PREFIX}{DESIGN}-{L}{B}';
    const rows = C.ffRows();
    ok('rows: EXACTLY the file\'s 6 SKUs (the SKU generator not run — Prefix ZZZ / Design 999 ignored); no parent row made', rows.length === 6 && rows.map(r => r.sku).join(',') === 'CPC043-12R,CPC043-120,CPC043-8R,CPC043-6R,CPC043-72,CPC043-4R' && !rows.some(r => r.parent), rows.map(r => r.sku).join(','));
    ok('…each with the file\'s ASIN and Parent ASIN; all Partial Update', rows.every(r => r.asin && r.pasin === 'B0FX15TBJM' && r.action === 'partial') && rows.find(r => r.sku === 'CPC043-6R').asin === 'B0HB56FWHC');
    ok('sizes in house style: "132 Inch Round" … "60 Inch Round", shape Round (the SKU never changes)', rows.map(r => C.ffSizeText(r.size)).join(',') === '132 Inch Round,120 Inch Round,110 Inch Round,90 Inch Round,72 Inch Round,60 Inch Round' && rows.every(r => r.shape === 'Round'));
    ok('step 2 is done with the import (Next opens step 3)', C.cwStepState().s2);
    await click(C, { cw: 'next' });
    h = draw(C);
    ok('step 3: the rows table; "SKUs from the stock file — the SKU generator is off"; each row its ASIN and a Listing Action (Partial update)', /id="ffVt"/.test(h) && /SKUs <span class="muted" style="font-weight:400">from the stock file — exactly as written there; the SKU generator is off for these rows/.test(h)
      && /<b class="ui-mono">B0HB56FWHC<\/b> <select data-ff-cell="imp\|CPC043-6R\|4" data-ff-f="action"[^>]*><option value="partial" selected>Partial update/.test(h) && !/data-ff-in="prefix"/.test(h), strip(h.slice(h.indexOf('cwStep3'))).slice(0, 400));
    ok('…the SKU box is read-only ("never changed")', /data-ff-f="sku" value="CPC043-12R"[^>]*readonly/.test(h));
    ok('…the parent SKU found from a sibling of the same Parent ASIN in our cache (CPC-RT-P) — none to type', C.sfParentSku(rows[0]) === 'CPC-RT-P' && !/data-ff-par=/.test(h) && /parent: CPC-RT-P/.test(strip(h)));

    console.log('== Partial Update: only what is missing is written; Amazon\'s title kept until "Use the new" ==');
    C.cwWb().method = 'block'; C.cwSync();          // (5 Dec 2026, print method) the person answers "How is it made?" (Step 2)
    await C.cnGenerate(); await C.cnUse();
    const tpl = C.getFF().tpl.TABLECLOTH;
    const known = cellsOf(C, 'CPC043-6R'), fresh = cellsOf(C, 'CPC043-12R');
    ok('Listing Action "Edit (Partial Update)" (the template\'s words) — never "Create or Replace (Full Update)"', known('::record_action') === 'Edit (Partial Update)' && fresh('::record_action') === 'Edit (Partial Update)');
    ok('Product Id Type "ASIN", Product Id = the file\'s ASIN', known('amzn1.volt.ca.product_id_type') === 'ASIN' && known('amzn1.volt.ca.product_id_value') === 'B0HB56FWHC');
    ok('CPC043-6R (Amazon has a title, bullets, colour, size, shape, a price, its parent): those cells EMPTY — Amazon keeps them',
      !known(`item_name${MP}${LT}#1.value`) && !known(`bullet_point${MP}${LT}#1.value`) && !known(`color${MP}${LT}#1.value`) && !known(`size${MP}${LT}#1.value`) && !known(`item_shape${MP}${LT}#1.value`)
      && !known(`purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`) && !known(`child_parent_sku_relationship${MP}#1.parent_sku`) && !known(`brand${MP}${LT}#1.value`) && known('contribution_sku#1.value') === 'CPC043-6R' && known('product_type#1.value') === 'TABLECLOTH');
    ok('CPC043-12R (nothing in our cache): the new title, bullets, colour, size "132 Inch Round", shape, the parent link written', /Round Tablecloth 132 Inch$/.test(fresh(`item_name${MP}${LT}#1.value`)) && !!fresh(`bullet_point${MP}${LT}#1.value`)
      && fresh(`color${MP}${LT}#1.value`) === 'Autumn Vine' && fresh(`size${MP}${LT}#1.value`) === '132 Inch Round' && fresh(`item_shape${MP}${LT}#1.value`) === 'Round' && fresh(`child_parent_sku_relationship${MP}#1.parent_sku`) === 'CPC-RT-P' && fresh('variation_theme#1.name') === 'COLOR/SIZE',
      [fresh(`item_name${MP}${LT}#1.value`), fresh(`size${MP}${LT}#1.value`), fresh('variation_theme#1.name')].join(' | '));
    const r6 = C.ffRows().find(r => r.sku === 'CPC043-6R');
    C.ffSelect(r6.key);
    h = draw(C);
    ok('the row opened: the stock file line, "On Amazon now" (Inactive · $54.99 · 5 bullets · 3 pictures), Partial / Full radios', /Stock file<\/b> row 4/.test(h) && /On Amazon now<\/b> Inactive · \$54\.99 · 5 bullets · 3 pictures/.test(h) && /value="partial" checked> Partial update — only the filled columns change \(recommended\)/.test(h), strip(h.slice(h.indexOf('id="ffEd"'))).slice(0, 400));
    ok('…the title OLD vs NEW side by side, "Keep Amazon\'s" chosen', new RegExp(`<small>Amazon now</small><p>${OLD_TITLE}</p><small>New</small><p>CPC Autumn Vine Hand Block Print Round Tablecloth 90 Inch`).test(h) && /class="sp-main" data-ff="use" data-ff-f="title" data-ff-v="keep">Keep Amazon's/.test(h));
    C.ffClick({ dataset: { ff: 'use', ffF: 'title', ffV: 'new' } });
    ok('"Use the new" → the title cell now holds the new title (only for this row)', /Round Tablecloth 90 Inch$/.test(cellsOf(C, 'CPC043-6R')(`item_name${MP}${LT}#1.value`)) && !cellsOf(C, 'CPC043-6R')(`bullet_point${MP}${LT}#1.value`));
    C.ffClick({ dataset: { ff: 'use', ffF: 'title', ffV: 'keep' } });

    console.log('== Full Update per row: only on purpose, with a warning; Amazon\'s own pictures and text written back ==');
    C.ffInput({ dataset: { ffCell: r6.key, ffF: 'action' }, value: 'full', type: 'radio', checked: true });
    await wait(10);
    const full = cellsOf(C, 'CPC043-6R');
    ok('Full update: "Create or Replace (Full Update)"; Amazon\'s title, 5 bullets and 3 pictures written back (nothing wiped by an empty cell)', full('::record_action') === 'Create or Replace (Full Update)' && full(`item_name${MP}${LT}#1.value`) === OLD_TITLE
      && full(`bullet_point${MP}${LT}#5.value`) === 'Gift ready.' && full(`main_product_image_locator${MP}#1.media_location`) === PIC('main') && full(`other_product_image_locator_2${MP}#1.media_location`) === PIC(2), [full('::record_action'), full(`main_product_image_locator${MP}#1.media_location`)].join(' | '));
    let chk = C.ffCheck();
    ok('…Check rows WARNS: "Full Update on B0HB56FWHC: it REPLACES the whole listing on Amazon …"', chk.warns.some(w => w.sku === 'CPC043-6R' && /^Full Update on B0HB56FWHC: it REPLACES the whole listing on Amazon/.test(w.msg)));
    h = draw(C);
    ok('…and the row says so in red', /Full update REPLACES the whole listing/.test(h));
    C.ffInput({ dataset: { ffCell: r6.key, ffF: 'action' }, value: 'partial', type: 'radio', checked: true });
    await wait(10);

    console.log('== Check rows with imported rows ==');
    chk = C.ffCheck();
    const errs = [...new Set(chk.errs.map(e => e.msg))];
    ok('errors only where Amazon has nothing: "No price — Amazon has none for this SKU: type one" for the 5 rows with no price (not CPC043-6R)', chk.errs.filter(e => /^No price — Amazon has none/.test(e.msg)).length === 5 && !chk.errs.some(e => e.sku === 'CPC043-6R'), errs.join(' | '));
    ok('…a Partial Update asks no other "Required" column (Amazon keeps the rest)', !chk.errs.some(e => /^Required:/.test(e.msg)), errs.join(' | '));
    C.ffS().price['90 round'] = ''; ['132 round', '120 round', '110 round', '72 round', '60 round'].forEach(z => { C.ffS().price[z] = '59.99'; });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    ok('prices typed → no error; Download opens', !chk.errs.length, chk.errs.map(e => e.sku + ': ' + e.msg).join(' | '));
  }

  console.log('== other picks: one template per file, one brand, the napkin, a row with no ASIN, Remove the import ==');
  {
    const D = await setup({ tab: 'new' });
    await D.sfUpload(file('stock.xlsx', STOCK));
    D.SF.pick.add(fam(D, /^CPC · Autumn Vine/).key); D.SF.pick.add(fam(D, /Chocolate Cosmos Red/).key);
    await D.sfUse();
    ok('CPC + Ridhi ticked: "One brand per file" — nothing imported', /^One brand per file — you ticked CPC and Ridhi families/.test(D.SF.msg) && !D.sfRows().length, D.SF.msg);
    D.SF.pick.clear(); D.SF.pick.add(fam(D, /Chocolate Cosmos Red/).key); D.SF.pick.add(fam(D, /Kashmiri Saffron Paisley · Rectangular/).key);
    await D.sfUse();
    ok('Border Napkin + a tablecloth: "These families need different Amazon templates (Border Napkin: TABLE_NAPKIN, Rectangular Tablecloth: TABLECLOTH)"', /different Amazon templates \(Border Napkin: TABLE_NAPKIN, Rectangular Tablecloth: TABLECLOTH\)/.test(D.SF.msg), D.SF.msg);
    D.SF.pick.clear(); D.SF.pick.add(fam(D, /Chocolate Cosmos Red/).key);
    await D.sfUse();
    ok('the napkin alone: its product type from our Listed napkin (TABLE_NAPKIN) — "No saved TABLE_NAPKIN template yet — upload Amazon\'s TABLE_NAPKIN template in Step 1"', D.getCL().pt === 'TABLE_NAPKIN' && /No saved TABLE_NAPKIN template yet — upload Amazon's TABLE_NAPKIN template in Step 1/.test(D.getCL().msg), D.getCL().msg);
    D.getCL().step = 3;
    ok('…step 3 then says "Choose Amazon\'s TABLE_NAPKIN template in Step 1"', /Choose Amazon's TABLE_NAPKIN template in Step 1/.test(strip(draw(D))));

    const E = await setup({ tab: 'new' });
    await E.sfUpload(file('stock.xlsx', STOCK));
    E.SF.pick.add(fam(E, /Sage Mist/).key);
    await E.sfUse();
    const r = E.ffRows()[0];
    ok('a row with NO ASIN: a new listing — Full Update, its file SKU CPC050-6R, the parent from the family (none) …', r.sku === 'CPC050-6R' && !r.asin && r.action === 'full' && cellsOf(E, 'CPC050-6R')('::record_action') === 'Create or Replace (Full Update)');
    E.SF.pick.clear(); E.SF.pick.add(fam(E, /Kashmiri Saffron Paisley · Rectangular/).key);
    E.sfClick({ dataset: { sf: 'again' } });
    await E.sfUse();
    const k = E.ffRows()[0];
    ok('Ridhi 60x90 (Rectangular): size "60x90 Inch" — exactly as the stock file writes it (2 Dec 2026), shape Rectangle → the template\'s "Rectangular"; the SKU stays RTC-612-6090', k.sku === 'RTC-612-6090' && E.ffSizeText(k.size) === '60x90 Inch' && cellsOf(E, 'RTC-612-6090')(`item_shape${MP}${LT}#1.value`) === 'Rectangular' && cellsOf(E, 'RTC-612-6090')(`size${MP}${LT}#1.value`) === '60x90 Inch');
    E.SF.pick.clear(); E.SF.pick.add(fam(E, /Kashmiri Saffron Paisley · Square/).key);
    E.sfClick({ dataset: { sf: 'again' } });
    await E.sfUse();
    let chk = E.ffCheck();
    ok('72x140 imported anyway: Check rows WARNS (never fixed): "… 72x140 is not a square size …"; the size stays 72x140 → "72x140 Inch" (as written, never turned round)', chk.warns.some(w => w.sku === 'RTC-612-72140' && /72x140 is not a square size/.test(w.msg)) && E.ffSizeText(E.ffRows().find(x => x.sku === 'RTC-612-72140').size) === '72x140 Inch');
    E.SF.pick.clear(); E.SF.pick.add(fam(E, /Amber Marigold/).key);
    E.sfClick({ dataset: { sf: 'again' } });
    await E.sfUse();
    chk = E.ffCheck();
    ok('the SKU twice in the file → Check rows ERROR "RTC-626-6090 is in the file more than once" (download blocked)', chk.errs.some(e => e.sku === 'RTC-626-6090' && e.msg === 'RTC-626-6090 is in the file more than once'));
    E.sfClear();
    ok('Remove the import: back to typed colours × sizes (the generator again)', !E.sfRows().length && /Import removed/.test(E.getCL().msg));
  }

  console.log('== the Existing listing tab: the same button and rows ==');
  {
    const X = await setup({ tab: 'clone' });
    const h2 = draw(X);
    ok('Existing listing step 2: "Import from stock file" above "Our SKU"', h2.indexOf('Import from stock file') > 0 && h2.indexOf('Import from stock file') < h2.indexOf('Our SKU'));
    await X.sfUpload(file('stock.xlsx', STOCK));
    X.SF.pick.add(fam(X, /^CPC · Rustic Brown/).key);
    await X.sfUse();
    ok('…Rustic Brown: 2 rows CPC040-6R, CPC040-4R, Partial Update, step 2 done', X.ffRows().map(r => r.sku).join(',') === 'CPC040-6R,CPC040-4R' && X.ffRows().every(r => r.action === 'partial') && X.cwStepState().s2);
    ok('…no console error anywhere', !C.errors.length && !X.errors.length, C.errors.concat(X.errors).join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
