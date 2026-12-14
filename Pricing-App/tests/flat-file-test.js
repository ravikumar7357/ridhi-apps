/* Create Listing — Bulk variations + flat file ("Flat File Pro" phase 2, 30 Nov 2026): src/app/listing/flat-file.js.
 * A sample TABLECLOTH category template (.xlsm, built here like Seller Central's: Instructions, Template, Data Definitions, Dropdown
 * Lists; dropdowns by named range, inline list, sheet range (x14) and INDIRECT; a macro part and a calculation chain; deflated parts) →
 * parse, rows, SKUs, per-row content, checks, the filled .xlsx / .txt. Shared storage mocked (getDoc / setDoc). NOTHING sent to Amazon.
 *   node tests/flat-file-test.js */
const zlib = require('zlib');
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };

/* ---------- the sample template ---------- */
const ATTRS = ['feed_product_type', 'item_sku', 'brand_name', 'item_name', 'external_product_id', 'external_product_id_type', 'item_type', 'standard_price', 'quantity',
  'parent_child', 'parent_sku', 'relationship_type', 'variation_theme', 'color_name', 'color_map', 'size_name', 'size_map', 'item_shape', 'material_type',
  'bullet_point1', 'bullet_point2', 'bullet_point3', 'bullet_point4', 'bullet_point5', 'product_description', 'generic_keywords', 'country_of_origin', 'update_delete', 'condition_type'];
const LABELS = ['Product Type', 'Seller SKU', 'Brand Name', 'Product Name', 'Product ID', 'Product ID Type', 'Item Type Keyword', 'Your Price', 'Quantity', 'Parentage',
  'Parent SKU', 'Relationship Type', 'Variation Theme', 'Color', 'Color Map', 'Size', 'Size Map', 'Shape', 'Material Type', 'Key Product Features', 'Key Product Features',
  'Key Product Features', 'Key Product Features', 'Key Product Features', 'Product Description', 'Search Terms', 'Country of Origin', 'Update Delete', 'Item Condition'];
const REQUIRED = ['feed_product_type', 'item_sku', 'brand_name', 'item_name', 'external_product_id', 'external_product_id_type', 'item_type', 'standard_price', 'quantity', 'color_name', 'color_map', 'size_name', 'item_shape', 'country_of_origin'];
const PREFERRED = ['bullet_point1', 'bullet_point2', 'bullet_point3', 'bullet_point4', 'bullet_point5', 'product_description', 'generic_keywords'];
const LISTS = { parent_child: ['Parent', 'Child'], variation_theme: ['Color', 'Size', 'SizeColor'], color_map: ['Beige', 'Black', 'Blue', 'Green', 'Multicolor', 'Red', 'White'],
  item_shape: ['Oval', 'Rectangle', 'Round', 'Square'], external_product_id_type: ['UPC', 'EAN', 'GTIN'], update_delete: ['Update', 'PartialUpdate', 'Delete'], condition_type: ['New', 'Used'] };
const col = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function sheetXml(rows, extra) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main">'
    + `<dimension ref="A1:${col(30)}3"/><sheetData>` + rows.map((cells, r) => `<row r="${r + 1}">` + cells.map((v, c) => (v === '' || v == null ? '' : typeof v === 'object' ? `<c r="${col(c)}${r + 1}" t="s"><v>${v.s}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"><is><t>${xesc(v)}</t></is></c>`)).join('') + '</row>').join('')
    + '</sheetData>' + (extra || '') + '</worksheet>';
}
const IX = n => ATTRS.indexOf(n);
const SHARED = ['TemplateType=fptcustom', 'Version=2024.1101', 'Seller SKU'];
function templateBytes(o) {
  o = o || {};
  const cv = (name, sq, f) => `<dataValidation type="list" allowBlank="1" sqref="${col(IX(name))}4:${col(IX(name))}5000"><formula1>${xesc(f)}</formula1></dataValidation>`;
  const dv = '<dataValidations count="8">' + cv('parent_child', '', 'parent_child') + cv('variation_theme', '', 'variation_theme') + cv('color_map', '', 'color_map')
    + cv('external_product_id_type', '', 'external_product_id_type') + cv('update_delete', '', 'update_delete') + cv('relationship_type', '', '"Variation"') + cv('feed_product_type', '', '"' + (o.pt || 'tablecloth') + '"')
    + cv('size_map', '', 'INDIRECT(P4)') + cv('condition_type', '', "'Dropdown Lists'!$G$2:$G$3") + '</dataValidations>';
  const x14 = '<extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}"><x14:dataValidations count="1"><x14:dataValidation type="list" allowBlank="1"><x14:formula1><xm:f>\'Dropdown Lists\'!$D$2:$D$5</xm:f></x14:formula1>'
    + `<xm:sqref>${col(IX('item_shape'))}4:${col(IX('item_shape'))}5000</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst>`;
  const row1 = [{ s: 0 }, { s: 1 }, 'The top 3 rows are for Amazon.com use only. Do not modify or delete the top 3 rows.'];
  const row2 = LABELS.map((l, i) => (i === 1 ? { s: 2 } : l));
  const tpl = sheetXml([row1, row2, ATTRS.slice(), ...(o.example ? [['tablecloth', 'Example: ABC-123']] : [])], dv + x14);
  const ddRows = [['Data Definitions for Tablecloth'], ['Group Name', 'Field Name', 'Local Label Name', 'Definition and Use', 'Accepted Values', 'Example', 'Required?']]
    .concat(ATTRS.map((a, i) => ['Basic', a, LABELS[i], 'x', '', '', REQUIRED.includes(a) ? 'Required' : PREFERRED.includes(a) ? 'Preferred' : 'Optional']));
  const dl = [['parent_child', 'variation_theme', 'color_map', 'item_shape', 'external_product_id_type', 'update_delete', 'condition_type']];
  for (let r = 0; r < 7; r++) dl.push([LISTS.parent_child[r] || '', LISTS.variation_theme[r] || '', LISTS.color_map[r] || '', LISTS.item_shape[r] || '', LISTS.external_product_id_type[r] || '', LISTS.update_delete[r] || '', LISTS.condition_type[r] || '']);
  const names = [['parent_child', '$A$2:$A$3'], ['variation_theme', '$B$2:$B$4'], ['color_map', '$C$2:$C$8'], ['external_product_id_type', '$E$2:$E$4'], ['update_delete', '$F$2:$F$4']]
    .map(([n, r]) => `<definedName name="${n}">'Dropdown Lists'!${r}</definedName>`).join('');
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>' + [1, 2, 3, 4].map(n => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + '<sheet name="Instructions" sheetId="1" r:id="rId1"/><sheet name="Template" sheetId="2" r:id="rId2"/><sheet name="Data Definitions" sheetId="3" r:id="rId3"/><sheet name="Dropdown Lists" sheetId="4" state="hidden" r:id="rId4"/></sheets>'
      + `<definedNames>${names}<definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">Template!$A$3:$AC$3</definedName></definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + [1, 2, 3, 4].map(n => `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')
      + '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId6" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/calcChain" Target="calcChain.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3">' + SHARED.map(s => `<si><t>${xesc(s)}</t></si>`).join('') + '</sst>'],
    ['xl/worksheets/sheet1.xml', sheetXml([['How to use this template'], ['Fill the Template sheet.']])],
    ['xl/worksheets/sheet2.xml', tpl],
    ['xl/worksheets/sheet3.xml', sheetXml(ddRows)],
    ['xl/worksheets/sheet4.xml', sheetXml(dl)],
    ['xl/calcChain.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><c r="A1" i="1"/></calcChain>'],
    ['xl/vbaProject.bin', Buffer.from(Array.from({ length: 300 }, (x, i) => (i * 37) & 255))],
  ];
  return zipOf(files.map(([n, d]) => [n, Buffer.isBuffer(d) ? d : Buffer.from(d, 'utf8')]));
}
function zipOf(files) {
  const parts = [], central = [];
  let off = 0;
  files.forEach(([name, data], k) => {
    const nm = Buffer.from(name), deflate = k % 2 === 0;          // half deflated, half stored (as real files mix them)
    const body = deflate ? zlib.deflateRawSync(data) : data, crc = zlib.crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(deflate ? 8 : 0, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(deflate ? 8 : 0, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, nm, body); central.push(c, nm); off += 30 + nm.length + body.length;
  });
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat(parts.concat([cd, e])));
}

/* ---------- the page ---------- */
const COLOURS = ['Natural Sage', 'Indigo', 'Rust Orange', 'Moss Green', 'Sky Blue', 'Rose Pink', 'Mustard', 'Charcoal', 'Ivory', 'Teal', 'Coral', 'Plum'];
const SIZES = ['120x80', '80x120', '90x60', '108x60', '70x52', '54x54', '60x60', '70x70', '144x60', '70 Round'];   // 80x120 → 120x80 (once), so 9 + one more:
const SIZES10 = ['120x80', '90x60', '108x60', '70x52', '54x54', '60x60', '70x70', '144x60', '84x60', '70 Round'];
const BL = ['Hand block printed: every Natural Sage tablecloth is printed by hand with carved wooden blocks, so each piece is a little different from the next.',
  'Made to fit: this rectangle tablecloth measures 120 x 80 inches, made for a long dining table that seats six to eight people for dinner with family.',
  'Soft cotton: a soft, thick cotton that feels good in the hand and gets softer with every wash, the way a good tablecloth should feel at home.',
  'Easy care: machine wash cold with like colours and tumble dry low; iron warm if you like a crisp, smooth table for a dinner with friends at home.',
  'For every table: everyday meals, holidays and brunch — the Natural Sage colour goes well with plain plates and with patterned ones as well.'];
async function setup() {
  const store = {};
  const posts = [];
  const C = load({ lm: true, ai: true, pr: true, cl: true, le: true, post: body => { posts.push(body); return { ok: true }; },
    setDoc: async (ref, v) => { store[ref.path] = JSON.parse(JSON.stringify(v)); },
    getDoc: async ref => ({ exists: () => !!store[ref.path], data: () => JSON.parse(JSON.stringify(store[ref.path])) }),
    baCall: async q => { if (q.cache) throw new Error('nothing cached'); return {}; },
    ctx: { fetch: async () => ({ text: async () => JSON.stringify({ ok: true, ready: false }) }), API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} }, ME: { email: 'Vee@Example.com' } } });
  C.store = store; C.posts = posts;
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-12080', asin: 'B0OURS0001', title: 'x', content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [{ brand: 'CPC', sku: 'CPC9-9060', asin: 'B0OURS0002', title: 'y', content: {} }] };
  C.clStoreUse({ get: async () => null, put: async () => {}, del: async () => {} });
  const L = C.getCL();
  Object.assign(L, { brand: 'SP', mode: 'new', cn: { used: true }, pt: 'TABLECLOTH', colour: 'Natural Sage', size: '120x80', price: '39.99', newFamily: true, theme: 'COLOR/SIZE',
    title: 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 120x80 Inch', bullets: BL.slice(), desc: 'A Natural Sage tablecloth, 120 x 80 inches, printed by hand on soft cotton.',
    kw: 'ridhi natural sage hand block print tablecloth rectangle 120x80 cotton dining', fields: { title_differentiation: 'Natural Sage Hand Block Print Tablecloth 120x80 Inch', material: '100% Cotton', item_type_keyword: 'tablecloths' } });
  return C;
}
const sends = C => C.posts.length;

module.exports = { templateBytes, zipOf };
if (require.main === module) (async () => {
  const bytes = templateBytes();
  const C = await setup();
  console.log('== 1. reading Amazon\'s template (.xlsm): the Template sheet, required columns, valid values ==');
  const t = await C.ffParseTemplate(bytes);
  {
    ok('read: the "Template" sheet, attribute names in row 3, data from row 4, header rows 1–3 kept', t.ok && t.sheet === 'Template' && t.attrRow === 3 && t.dataStart === 4 && t.head.length === 3 && t.head[0][0] === 'TemplateType=fptcustom', JSON.stringify({ ok: t.ok, e: t.error, a: t.attrRow, d: t.dataStart }));
    ok('…every column, by its exact attribute name and label (shared strings read too)', t.cols.length === ATTRS.length && t.cols.every((c, i) => c.name === ATTRS[i] && c.i === i) && t.cols[1].label === 'Seller SKU' && t.cols[3].label === 'Product Name');
    ok('…required / preferred / optional from "Data Definitions" (14 required)', t.nReq === 14 && t.cols.find(c => c.name === 'color_map').req === 'required' && t.cols.find(c => c.name === 'bullet_point1').req === 'preferred' && t.cols.find(c => c.name === 'parent_sku').req === 'optional');
    const v = n => (t.cols.find(c => c.name === n) || {}).valid;
    ok('…valid values through named ranges (parent_child, variation_theme, color_map, product id type, update_delete)', JSON.stringify(v('parent_child')) === '["Parent","Child"]' && JSON.stringify(v('variation_theme')) === '["Color","Size","SizeColor"]'
      && v('color_map').length === 7 && JSON.stringify(v('external_product_id_type')) === '["UPC","EAN","GTIN"]' && v('update_delete').includes('Update'));
    ok('…an inline list ("Variation", "tablecloth"), a sheet range (condition_type), an x14 range (item_shape)', JSON.stringify(v('relationship_type')) === '["Variation"]' && JSON.stringify(v('feed_product_type')) === '["tablecloth"]'
      && JSON.stringify(v('condition_type')) === '["New","Used"]' && JSON.stringify(v('item_shape')) === '["Oval","Rectangle","Round","Square"]');
    ok('…a dependent list (INDIRECT) is known as such, never checked as a fixed list', t.cols.find(c => c.name === 'size_map').dep === true && !v('size_map'));
    ok('…the template\'s product type (its one feed_product_type value, TABLECLOTH) and that it is an .xlsm', t.pt === 'TABLECLOTH' && t.ptFrom === 'its product type column' && t.xlsm === true, t.pt + ' ' + t.ptFrom);
    const t2 = await C.ffParseTemplate(templateBytes({ example: true }));
    ok('an "Example:" row under the names is skipped: data from row 5', t2.dataStart === 5, t2.dataStart);
    const bad = await C.ffParseTemplate(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]));
    ok('not an Excel file → said in plain words', !bad.ok && /not an Excel file/.test(bad.error), bad.error);
  }

  console.log('== 2. kept per product type, shared (history/fftpl_<PT>_<n>) ==');
  {
    await C.ffTemplateUpload({ name: 'Tablecloth.xlsm', arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
    const d0 = C.store['history/fftpl_TABLECLOTH_0'];
    ok('saved: chunk 0 with who / when / the file name, the file in base64', d0 && d0.kind === 'fftpl' && d0.pt === 'TABLECLOTH' && d0.of >= 1 && d0.meta.file === 'Tablecloth.xlsm' && d0.meta.by === 'Vee@Example.com' && d0.part.length > 100, JSON.stringify(Object.keys(d0 || {})));
    ok('…"template from <date>" + Replace on the card', /template from \d{1,2} \w{3} \d{4}/.test(C.ffHtml()) && />Replace<input type="file"/.test(C.ffHtml()));
    const D = await setup();
    Object.assign(D.store, C.store);
    await D.ffTemplateLoad('TABLECLOTH');
    const kept = D.getFF().tpl.TABLECLOTH;
    ok('another person / browser: the same template read back from the shared copy', kept && kept.cols.length === ATTRS.length && kept.nReq === 14 && kept.meta.file === 'Tablecloth.xlsm');
  }

  console.log('== 3. rows: 12 colours × 10 sizes → 120 + the parent; each size as typed, once; shapes ==');
  const s = C.ffS();
  Object.assign(s, { colours: COLOURS.join('\n'), sizes: SIZES10.concat(['80x120']).join('\n'), prefix: 'RTC', design: '305', parentSku: 'RTC305-P' }); C.ffMakeSkus();     // SKUs typed (2 Dec 2026)
  let rows = C.ffRows();
  ok('121 rows: the parent first, then 120 children (80x120 typed after 120x80 = the same size, counted once — the first one typed is kept, 2 Dec 2026)', rows.length === 121 && rows[0].parent && rows.filter(r => !r.parent).length === 120, rows.length);
  ok('…each size as first typed (120x80 — the later 80x120 is the same size); shapes from the size (Rectangle / Square / Round)', rows.find(r => r.size === '120x80') && !rows.some(r => r.size === '80x120') && rows.find(r => r.size === '54x54').shape === 'Square'
    && rows.find(r => r.size === '70 Round').shape === 'Round' && rows.find(r => r.size === '90x60').shape === 'Rectangle');
  ok('…price per size defaults to the form\'s price, editable per size', rows[1].price === '39.99' && (s.price['90x60'] = '29.99', C.getFF().memo.k = '', C.ffRows().find(r => r.size === '90x60').price === '29.99'));
  rows = C.ffRows();
  console.log('== 4. the SKU generator and duplicates ==');
  {
    ok('{PREFIX}{DESIGN}-{L}{B}: RTC305-12080 (SKU tokens unchanged: L × B bigger first); the parent RTC305-P; a round size RTC305-70', rows[0].sku === 'RTC305-P' && rows[1].sku === 'RTC305-12080' && rows.find(r => r.size === '70 Round').sku === 'RTC305-70', rows.slice(0, 3).map(r => r.sku).join());
    const dups = rows.filter(r => r.dup).length;
    ok('…12 colours with one design code: the same SKU 12 times per size — all 120 children red as duplicates', dups === 120, dups);
    ok('…shown in the preview line', /120 SKUs already used — fix the pattern/.test(C.ffHtml()) || /SKUs? already used/.test(C.ffHtml()));
    s.colours = COLOURS.map((c, i) => `${c} = ${i === 0 ? 211 : 300 + i}`).join('\n');
    C.ffMakeSkus();                                   // Make SKUs for me again (the codes changed)
    C.getFF().memo.k = '';
    rows = C.ffRows();
    ok('each colour its own design code ("Indigo = 301"): no duplicates in the file', rows.filter(r => r.dup).length === 0 && rows.find(r => r.colour === 'Indigo' && r.size === '90x60').sku === 'RTC301-9060');
    ok('…but "Natural Sage = 211" makes RTC211-12080 — already a listing of ours (Ridhi): red', rows.find(r => r.sku === 'RTC211-12080').taken === true && rows.filter(r => r.taken).length === 1);
    ok('…CPC SKUs count too (both brands)', C.ffRows && (() => { s.pattern = 'CPC9-{L}{B}'; C.ffMakeSkus(); C.getFF().memo.k = ''; const x = C.ffRows().some(r => r.sku === 'CPC9-9060' && r.taken); s.pattern = '{PREFIX}{DESIGN}-{L}{B}'; C.ffMakeSkus(); C.getFF().memo.k = ''; return x; })());
    // (2 Dec 2026) round sizes: our stock file's codes, the diameter never repeated (never CPC305-120120)
    const rs = z => C.ffSku('{PREFIX}{DESIGN}-{L}{B}', { prefix: 'CPC', design: '305', size: z });
    ok('round sizes in SKUs, our style: 60 Round → CPC305-4R · 90 → 6R · 110 → 8R · 132 → 12R · 72 → 72 · 120 → 120 (never 120120)',
      rs('60 Round') === 'CPC305-4R' && rs('90 Inch Round') === 'CPC305-6R' && rs('110 Round') === 'CPC305-8R' && rs('132" Round') === 'CPC305-12R' && rs('72 Round') === 'CPC305-72' && rs('120 Round') === 'CPC305-120',
      ['60 Round', '90 Inch Round', '110 Round', '132" Round', '72 Round', '120 Round'].map(rs).join());
    ok('…"120x120 Round" and {SIZE}: one code too (CPC305-120, CPC4R-IND, no "-" after the prefix); a diameter not listed: its number (70 Round → 70); rectangles unchanged',
      rs('120x120 Round') === 'CPC305-120' && C.ffSku('{PREFIX}-{SIZE}-{COLOR_CODE}', { prefix: 'CPC', size: '60 Round', colour: 'Indigo' }) === 'CPC4R-IND' && rs('70 Round') === 'CPC305-70' && rs('120x80') === 'CPC305-12080' && rs('54x54') === 'CPC305-5454' && rs('10.5 oz') === 'CPC305-105');
    // (14 Dec 2026) the box shows only while round sizes ARE written in its codes: here the team's answer for round sizes (sku-size.js)
    C.skzPick('round', { t: 'T' }, '90 Round'); C.getFF().memo.k = '';
    ok('…the "Round sizes" box in the SKUs step, our codes as its placeholder', /data-ff-in="round" value="" placeholder="60=4R, 90=6R, 110=8R, 132=12R, 72=72, 120=120"/.test(C.ffHtml()));
    C.ffInput({ dataset: { ffIn: 'round' }, value: '60=4R, 70=5R, 120=10R', type: 'text' }); C.ffMakeSkus();     // Make SKUs for me again
    ok('…edited ("70=5R, 120=10R"): 70 Round → CPC305-5R, 120 Round → CPC305-10R; the rows follow', rs('70 Round') === 'CPC305-5R' && rs('120 Round') === 'CPC305-10R' && (C.getFF().memo.k = '', C.ffRows().find(r => r.size === '70 Round').sku.endsWith('-5R')), rs('70 Round'));
    C.ffInput({ dataset: { ffIn: 'round' }, value: '', type: 'text' }); C.ffMakeSkus();
    C.getFF().memo.k = '';
    rows = C.ffRows();
    ok('{COLOR_CODE}, {SIZE}, {N} tokens', C.ffSku('{PREFIX}-{COLOR_CODE}-{SIZE}-{N}', { prefix: 'RT', colour: 'Natural Sage', size: '80x120', n: 7 }) === 'RT-NS-12080-07' && C.ffSku('{COLOR_CODE}', { colour: 'Indigo' }) === 'IND');
    s.colours = COLOURS.map((c, i) => `${c} = ${400 + i}`).join('\n');
    C.ffMakeSkus();
    C.getFF().memo.k = '';
    rows = C.ffRows();
  }

  console.log('== 5. each row\'s content: the chosen text with its colour, size and shape ==');
  {
    const r = rows.find(x => x.colour === 'Indigo' && x.size === '90x60');
    const c = C.ffContent(r);
    ok('title: Indigo, 90x60 Inch, Rectangle — in our order', c.title === 'Ridhi Indigo Hand Block Print Rectangle Tablecloth 90x60 Inch', c.title);
    ok('…bullets / description / keywords / Item Highlights: colour and size swapped (120 x 80 inches → 90 x 60 inches)', /every Indigo tablecloth/.test(c.bullets[0]) && /90 x 60 inches/.test(c.bullets[1]) && /Indigo tablecloth, 90 x 60 inches/.test(c.desc) && /90x60/.test(c.kw) && /^Indigo Hand Block Print Tablecloth 90x60 Inch$/.test(c.hl), JSON.stringify(c).slice(0, 600));
    const sq = C.ffContent(rows.find(x => x.colour === 'Teal' && x.size === '54x54'));
    // (5 Dec 2026) a row's title under 60 is made 60–75 in our format with true words (here its material)
    ok('a square size: "Square" in the title and bullets', /Teal Hand Block Print Square 100% Cotton Tablecloth 54x54 Inch/.test(sq.title) && sq.title.length >= 60 && /this square tablecloth measures 54 x 54 inches/.test(sq.bullets[1]), sq.title + ' | ' + sq.bullets[1]);
    const p = C.ffContent(rows[0]);
    ok('the parent: no colour, size, shape or Inch in its title', p.title === 'Ridhi Hand Block Print Tablecloth', p.title);
    s.over[r.key] = { title: 'Ridhi Indigo Hand Block Print Rectangle Tablecloth 90x60 Inch Set' };
    C.getFF().memo.k = '';
    ok('per-row override: the row\'s own title wins, the rest stays swapped', C.ffContent(C.ffRows().find(x => x.key === r.key)).title.endsWith('Set') && /90 x 60 inches/.test(C.ffContent(C.ffRows().find(x => x.key === r.key)).bullets[1]));
    delete s.over[r.key]; C.getFF().memo.k = '';
  }

  console.log('== 6. Check rows: required columns, valid values, SKUs — download blocked only by errors ==');
  {
    const tpl = C.getFF().tpl.TABLECLOTH;
    const extra = C.ffExtraCols(tpl).map(c => c.name);
    ok('the required columns the family gives no value for become table columns: color_map (country_of_origin has our default, India)', JSON.stringify(extra) === '["color_map"]', JSON.stringify(extra));
    const t0 = Date.now();
    let chk = C.ffCheck();
    const ms = Date.now() - t0;
    console.log(`     (Check rows on 121 rows: ${ms} ms)`);
    const msgs = col => chk.errs.filter(e => e.col === col);
    ok('errors: Color Map required (every child), Product ID (no UPC, not exempt); Country of Origin filled by our default (India)', msgs('color_map').length === 120 && msgs('country_of_origin').length === 0 && msgs('external_product_id').length === 120 && /Required: Color Map/.test(msgs('color_map')[0].msg), JSON.stringify(chk.errs.slice(0, 3)));
    ok('…the parent is not asked for a colour, UPC or price', !chk.errs.some(e => e.key === 'parent'), JSON.stringify(chk.errs.filter(e => e.key === 'parent').slice(0, 3)));
    // (14 Dec 2026) the download is never blocked: "Download anyway — N errors", both buttons work, the file is made
    const hDl = C.ffHtml(), nDl = chk.errs.length;
    ok('…download NOT blocked: "Download anyway — N errors" on the button, .txt too, the file made with "N errors still in it"', new RegExp(`data-ff="dl"[^>]*>Download anyway — ${nDl} errors</button>`).test(hDl) && !/data-ff="dl"[^>]*disabled/.test(hDl) && !/data-ff="dltxt"[^>]*disabled/.test(hDl)
      && !!((await C.ffDownload('xlsx')) || {}).name && new RegExp(`${nDl} errors still in it \\(downloaded anyway\\)`).test(C.getFF().msg) && !!((await C.ffDownload('txt')) || {}).name, C.getFF().msg);
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'ff-errors.html'), C.ffHtml());
    ok('…Quantity required too (every child, the box is empty)', msgs('quantity').length === 120);
    s.fills.color_map = 'blue'; s.fills.country_of_origin = 'India'; s.exempt = true; s.qty = '10';
    C.getFF().memo.k = '';
    chk = C.ffCheck();
    // (14 Dec 2026) MY HAND EDITS ALWAYS WIN: a typed value not exactly in the list is written as typed — a warning, never an error
    ok('a value typed not exactly in the template\'s list: "blue" → kept as typed, a WARNING on every child (never an error, never changed by itself)', chk.errs.length === 0 && chk.warns.filter(w => w.col === 'color_map' && /^"blue" is not in Amazon's list for Color Map — kept as you typed$/.test(w.msg)).length === 120 && C.ffMatrix(tpl)[1][ATTRS.indexOf('color_map')] === 'blue', JSON.stringify(chk.errs.slice(0, 2)));
    s.fills.color_map = 'Blue';
    s.over[C.ffRows()[5].key] = { cells: { item_shape: 'Rectangular' } };
    C.getFF().memo.k = '';
    chk = C.ffCheck();
    ok('…a row\'s own cell outside the list (Rectangular): kept as typed — one warning on that row, no error', chk.errs.length === 0 && chk.warns.filter(w => /^"Rectangular" is not in Amazon's list for Shape — kept as you typed$/.test(w.msg)).length === 1, JSON.stringify(chk.errs));
    delete s.over[C.ffRows()[5].key]; C.getFF().memo.k = '';
    chk = C.ffCheck();
    ok('fixed: no errors (warnings allowed) → Download enabled', chk.errs.length === 0 && !/data-ff="dl"[^>]*disabled/.test(C.ffHtml()), JSON.stringify(chk.errs.slice(0, 3)));
    ok('the values written as the template spells them: Parent / Child, Variation, SizeColor, Rectangle, Update, New', (() => { const m = C.ffMatrix(tpl); const at = n => ATTRS.indexOf(n);
      return m[0][at('parent_child')] === 'Parent' && m[1][at('parent_child')] === 'Child' && m[1][at('relationship_type')] === 'Variation' && m[0][at('variation_theme')] === 'SizeColor' && m[1][at('item_shape')] === 'Rectangle'
        && m[1][at('update_delete')] === 'Update' && m[1][at('condition_type')] === 'New' && m[1][at('feed_product_type')] === 'tablecloth' && m[1][at('parent_sku')] === 'RTC305-P' && m[0][at('parent_sku')] === ''; })());
  }

  console.log('== 7. the flat file: the template\'s own sheet filled, everything else kept ==');
  {
    const tpl = C.getFF().tpl.TABLECLOTH;
    const x = await C.ffBuildXlsx();
    ok('named "<product type>-<design>-<date>.xlsm" (the template was an .xlsm: it stays one)', /^tablecloth-305-\d{4}-\d{2}-\d{2}\.xlsm$/.test(x.name) && x.xlsm, x.name);
    const files = await C.ffUnzip(x.bytes), srcFiles = await C.ffUnzip(bytes);
    const txt = n => new TextDecoder().decode(files[n]);
    const sameB = n => Buffer.compare(Buffer.from(files[n]), Buffer.from(srcFiles[n])) === 0;
    ok('the macros kept byte for byte, the workbook still macro-enabled; the calculation chain (other sheets only) kept', sameB('xl/vbaProject.bin') && sameB('[Content_Types].xml') && sameB('xl/_rels/workbook.xml.rels')
      && /macroEnabled/.test(txt('[Content_Types].xml')) && sameB('xl/calcChain.xml'));
    const same = n => Buffer.compare(Buffer.from(files[n]), Buffer.from(srcFiles[n])) === 0;
    ok('…the other sheets kept exactly (Instructions, Data Definitions, Dropdown Lists, shared strings, workbook)', ['xl/worksheets/sheet1.xml', 'xl/worksheets/sheet3.xml', 'xl/worksheets/sheet4.xml', 'xl/sharedStrings.xml', 'xl/workbook.xml'].every(same));
    const out = C.ffRowsOf(txt('xl/worksheets/sheet2.xml'), C.ffShared(files));
    ok('…the header rows 1–3 as they were', JSON.stringify(out.slice(0, 3).map(r => r.cells)) === JSON.stringify(C.ffRowsOf(new TextDecoder().decode(srcFiles['xl/worksheets/sheet2.xml']), C.ffShared(srcFiles)).slice(0, 3).map(r => r.cells)));
    ok('…121 data rows from row 4, the parent first', out.length === 124 && out[3].r === 4 && out[3].cells[ATTRS.indexOf('item_sku')] === 'RTC305-P' && out[123].r === 124);
    const m = C.ffMatrix(tpl);
    ok('…every cell in its exact column (the matrix = the sheet, column by column)', out.slice(3).every((r, k) => ATTRS.every((a, j) => String(r.cells[j] == null ? '' : r.cells[j]) === String(m[k][j]))));
    ok('…price and quantity as numbers; the data validations kept', /<c r="H5"><v>39\.99<\/v><\/c>/.test(txt('xl/worksheets/sheet2.xml')) && /<dataValidations count="8">/.test(txt('xl/worksheets/sheet2.xml')) && /x14:dataValidations/.test(txt('xl/worksheets/sheet2.xml')));
    const reread = await C.ffParseTemplate(x.bytes);
    ok('…Sellora reads its own file back as a template (it opens as a workbook)', reread.ok && reread.cols.length === ATTRS.length && reread.dataStart === 4 && reread.xlsm);
    const tx = C.ffBuildTxt();
    const lines = tx.text.split('\r\n').filter(Boolean);
    ok('.txt (tab-delimited): the 3 header rows, then 121 rows, every line the template\'s width', /\.txt$/.test(tx.name) && lines.length === 124 && lines.every(l => l.split('\t').length === ATTRS.length) && lines[2].split('\t')[1] === 'item_sku' && lines[4].split('\t')[1] === 'RTC400-12080', lines[4].slice(0, 80));
  }

  console.log('== 8. the table, the draft, nothing sent ==');
  {
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'ff-ok.html'), C.ffHtml());
    C.getFF().sel = C.ffRows()[14].key;
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'ff-row.html'), C.ffHtml());
    C.getFF().sel = '';
    const h = C.ffHtml();
    const drawn = (h.match(/data-ff-row=/g) || []).length;
    ok('virtualised: of 121 rows only the ones in view are drawn', drawn > 10 && drawn < 40, drawn);
    ok('…rows keyboard-reachable (tabindex), each with its SKU, price, qty inputs; the parent row marked', /class="ff-tr is-parent"[^>]*tabindex="0"/.test(h) && /data-ff-f="price"/.test(h) && /data-ff-f="qty"/.test(h));
    ok('…plain-English help on each step', (h.match(/class="cn-help muted"/g) || []).length === 5);
    await C.ffDraftSave();
    const d = C.store['history/ffdraft_vee_example_com'];
    ok('draft saved, shared per person: history/ffdraft_<person>', d && d.kind === 'ffdraft' && d.ff.colours.includes('Indigo = 401') && d.pt === 'TABLECLOTH');
    const D = await setup();
    Object.assign(D.store, C.store);
    D.getCL().ff = null;
    await D.ffDraftLoad();
    ok('…continued later on another browser: the colours, sizes, pattern, fills come back', D.getCL().ff && D.getCL().ff.colours === s.colours && D.getCL().ff.fills.color_map === 'Blue' && D.ffRows().length === 121);
    ok('nothing was sent to Amazon (no POST, no create)', sends(C) === 0 && sends(D) === 0);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
