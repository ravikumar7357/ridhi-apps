/* Flat File Pro with Amazon's REAL template layout (TABLECLOTH_2.xlsm, 1 Dec 2026): src/app/listing/flat-file.js.
 * The structure of the file the user uploaded: an .xlsm with macros; sheets Changes to the template, Instructions, Images, Data Definitions,
 * Template (345 columns), Browse Data, Conditions List, Valid Values, Dropdown Lists, AttributePTDMAP. Template row 1 = "settings=feedType=256
 * &…&labelRow=4&attributeRow=5&dataRow=7&…" + settings2…N (base64); row 3 groups, row 4 labels, row 5 field codes
 * (contribution_sku#1.value, ::record_action, parentage_level[marketplace_id=ATVPDKIKX0DER]#1.value …), row 6 Amazon's EXAMPLE (ABC123 /
 * Adidas Blue Sneakers), our rows from row 7. Built here byte for byte in that shape; nothing sent to Amazon.
 *   node tests/flat-file-real-test.js */
const zlib = require('zlib');
const { load } = require('./listing-rules-test.js');
const { zipOf } = require('./flat-file-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const col = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MP = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';
// [group, label, code, required?]
const CORE = [
  ['Offer Identity', 'SKU', 'contribution_sku#1.value', 'Required'],
  ['Offer Identity', 'Product Type', 'product_type#1.value', 'Required'],
  ['Offer Identity', 'Listing Action', '::record_action', 'Required'],
  ['Variations', 'Parentage Level', `parentage_level${MP}#1.value`, 'Conditionally Required'],
  ['Variations', 'Child Relationship Type', `child_parent_sku_relationship${MP}#1.child_relationship_type`, 'Conditionally Required'],
  ['Variations', 'Parent SKU', `child_parent_sku_relationship${MP}#1.parent_sku`, 'Conditionally Required'],
  ['Variations', 'Variation Theme Name', 'variation_theme#1.name', 'Conditionally Required'],
  ['Product Identity', 'Item Name', `item_name${MP}${LT}#1.value`, 'Required'],
  ['Product Identity', 'Item Highlight', `title_differentiation${MP}${LT}#1.value`, 'Optional'],
  ['Product Identity', 'Brand Name', `brand${MP}${LT}#1.value`, 'Required'],
  ['Product Identity', 'Product Id Type', 'externally_assigned_product_identifier#1.type', 'Required'],
  ['Product Identity', 'Product Id', 'externally_assigned_product_identifier#1.value', 'Required'],
  ['Product Identity', 'Item Type Keyword', `item_type_keyword${MP}#1.value`, 'Required'],
  ['Product Details', 'Bullet Point', `bullet_point${MP}${LT}#1.value`, 'Recommended'],
  ['Product Details', 'Bullet Point', `bullet_point${MP}${LT}#2.value`, 'Recommended'],
  ['Product Details', 'Bullet Point', `bullet_point${MP}${LT}#3.value`, 'Recommended'],
  ['Product Details', 'Bullet Point', `bullet_point${MP}${LT}#4.value`, 'Recommended'],
  ['Product Details', 'Bullet Point', `bullet_point${MP}${LT}#5.value`, 'Recommended'],
  ['Product Details', 'Product Description', `product_description${MP}${LT}#1.value`, 'Recommended'],
  ['Product Details', 'Generic Keyword', `generic_keyword${MP}${LT}#1.value`, 'Recommended'],
  ['Product Details', 'Color', `color${MP}${LT}#1.value`, 'Required'],
  ['Product Details', 'Color Map', `color${MP}${LT}#1.standardized_values#1`, 'Required'],
  ['Product Details', 'Size', `size${MP}${LT}#1.value`, 'Required'],
  ['Product Details', 'Shape', `item_shape${MP}${LT}#1.value`, 'Required'],
  ['Product Details', 'Material', `material${MP}${LT}#1.value`, 'Recommended'],
  ['Offer', 'Item Condition', `condition_type${MP}#1.value`, 'Required'],
  ['Offer', 'Your Price USD (Sell on Amazon, US)', `purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`, 'Required'],
  ['Offer', 'Fulfillment Channel Code (US)', 'fulfillment_availability#1.fulfillment_channel_code', 'Optional'],
  ['Offer', 'Quantity (US)', 'fulfillment_availability#1.quantity', 'Required'],
  ['Compliance', 'Country of Origin', `country_of_origin${MP}#1.value`, 'Required'],
  ['Offer', 'List Price', `list_price${MP}#1.value`, 'Optional'],
];
const COLS = CORE.concat(Array.from({ length: 345 - CORE.length }, (x, k) => ['Other', `Other Attribute ${k + 1}`, `other_attribute_${k + 1}${MP}#1.value`, 'Optional']));
const IX = code => COLS.findIndex(c => c[2] === code);
const DL = { [`parentage_level${MP}#1.value`]: ['Parent', 'Child'], 'variation_theme#1.name': ['COLOR', 'SIZE', 'COLOR/SIZE'], '::record_action': ['Create or Replace (Full Update)', 'Edit (Partial Update)', 'Delete'],
  [`condition_type${MP}#1.value`]: ['New', 'Used - Like New'], 'externally_assigned_product_identifier#1.type': ['UPC', 'EAN', 'GTIN', 'ASIN'] };
const VV = [['Product Type - [ tablecloth ]', 'TABLECLOTH'], ['Child Relationship Type - [ tablecloth ]', 'Variation'], ['Color Map - [ tablecloth ]', 'Beige', 'Black', 'Blue', 'Green', 'Multicolor', 'Red', 'White']];
const SETTINGS1 = 'settings=feedType=256&headerLanguageTag=en_US&primaryMarketplaceId=amzn1.mp.o.ATVPDKIKX0DER&templateIdentifier=3c9f7e10-1b2a-4c55-9d1e-2f6a8b0c4d11&timestamp=2026-11-28T10%3A12%3A00.000Z&labelRow=4&attributeRow=5&dataRow=7';
const b64 = s => Buffer.from(s).toString('base64');
const rowXml = (r, cells, attrs) => `<row r="${r}"${attrs || ''}>` + cells.map((v, c) => (v === '' || v == null ? '' : typeof v === 'object' ? `<c r="${col(c)}${r}" t="s" s="2"><v>${v.s}</v></c>` : `<c r="${col(c)}${r}" t="inlineStr" s="1"><is><t>${xesc(v)}</t></is></c>`)).join('') + '</row>';
const sheet = (rowsXml, extra) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main">'
  + `<dimension ref="A1:${col(COLS.length - 1)}6"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A7" state="frozen"/></sheetView></sheetViews><sheetData>${rowsXml}</sheetData>${extra || ''}</worksheet>`;
const simple = rows => sheet(rows.map((cells, r) => rowXml(r + 1, cells)).join(''));
/** o: { ptmap (default true), settingsPt, vvPt (Product Type row in Valid Values, default true), macros (default true) } */
function realTemplate(o) {
  o = Object.assign({ ptmap: true, settingsPt: true, vvPt: true, macros: true }, o || {});
  const row1 = [SETTINGS1, 'settings2=' + b64(JSON.stringify(o.settingsPt ? { productTypes: ['TABLECLOTH'], version: '2025.1104' } : { version: '2025.1104' })), 'settings3=' + b64('{"locale":"en_US"}')];
  const tplRows = rowXml(1, row1, ' ht="0" hidden="1" customHeight="1"') + rowXml(2, ['Images | Valid Values | Data Definitions: see the other sheets.'])
    + rowXml(3, COLS.map((c, i) => (i === 0 || COLS[i - 1][0] !== c[0] ? c[0] : ''))) + rowXml(4, COLS.map((c, i) => (i === 0 ? { s: 0 } : c[1]))) + rowXml(5, COLS.map(c => c[2]))
    + rowXml(6, COLS.map(c => ({ 'contribution_sku#1.value': 'ABC123', 'product_type#1.value': 'TABLECLOTH', '::record_action': 'Create or Replace (Full Update)', [`item_name${MP}${LT}#1.value`]: 'Adidas Blue Sneakers', [`brand${MP}${LT}#1.value`]: 'Adidas' }[c[2]] || '')))
    + Array.from({ length: 14 }, (x, k) => `<row r="${7 + k}" s="3" customFormat="1"/>`).join('');
  const dv = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="${col(IX(`parentage_level${MP}#1.value`))}7:${col(IX(`parentage_level${MP}#1.value`))}2000"><formula1>'Dropdown Lists'!$A$2:$A$3</formula1></dataValidation></dataValidations>`;
  const dlCodes = Object.keys(DL);
  const dlRows = [dlCodes].concat(Array.from({ length: 4 }, (x, r) => dlCodes.map(k => DL[k][r] || '')));
  const sheets = ['Changes to the template', 'Instructions', 'Images', 'Data Definitions', 'Template', 'Browse Data', 'Conditions List', 'Valid Values', 'Dropdown Lists'].concat(o.ptmap ? ['AttributePTDMAP'] : []);
  const dd = [['Data Definitions'], ['Group Name', 'Field Name', 'Local Label Name', 'Definition and Use', 'Accepted Values', 'Example', 'Required?']].concat(COLS.map(c => [c[0], c[2], c[1], 'x', '', '', c[3]]));
  const vv = [['Valid Values'], ['', 'Field', 'Values']].concat((o.vvPt ? VV : VV.slice(1)).map(r => [''].concat(r)));
  const parts = {
    'Changes to the template': simple([['Changes'], ['2025-11: new attributes']]), Instructions: simple([['How to use this template']]), Images: simple([['Image guidance']]), 'Data Definitions': simple(dd),
    Template: sheet(tplRows, dv), 'Browse Data': simple([['Browse node', 'Path'], ['1063306', 'Home & Kitchen › Tablecloths']]), 'Conditions List': simple([['Condition'], ['New']]),
    'Valid Values': simple(vv), 'Dropdown Lists': simple(dlRows), AttributePTDMAP: simple([['productType', 'TABLECLOTH'], ['attributes', '345']]),
  };
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + (o.macros ? '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>' : '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>')
    + sheets.map((n, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>';
  const files = [
    ['[Content_Types].xml', ct],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + sheets.map((n, i) => `<sheet name="${xesc(n)}" sheetId="${i + 1}"${/Dropdown|PTDMAP/.test(n) ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((n, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + '<Relationship Id="rId90" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' + (o.macros ? '<Relationship Id="rId91" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>' : '') + '</Relationships>'],
    ['xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><si><t>SKU</t></si></sst>'],
  ].concat(sheets.map((n, i) => [`xl/worksheets/sheet${i + 1}.xml`, parts[n]]))
    .concat(o.macros ? [['xl/vbaProject.bin', Buffer.from(Array.from({ length: 2048 }, (x, i) => (i * 131 + 7) & 255))]] : []);
  return zipOf(files.map(([n, d]) => [n, Buffer.isBuffer(d) ? d : Buffer.from(d, 'utf8')]));
}

async function setup() {
  const store = {}, posts = [];
  const C = load({ ai: true, pr: true, cl: true, le: true, post: b => { posts.push(b); return { ok: true }; },
    setDoc: async (ref, v) => { store[ref.path] = JSON.parse(JSON.stringify(v)); }, getDoc: async ref => ({ exists: () => !!store[ref.path], data: () => JSON.parse(JSON.stringify(store[ref.path])) }),
    baCall: async () => ({}), ctx: { fetch: async () => ({ text: async () => JSON.stringify({ ok: true, ready: false }) }), API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} }, ME: { email: 'vee@example.com' } } });
  C.posts = posts; C.store = store;
  C.HEALTH.SP = { at: new Date(), rows: [] }; C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.clStoreUse({ get: async () => null, put: async () => {}, del: async () => {} });
  return C;
}
const file = (name, bytes) => ({ name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const rowRaw = (xml, r) => (xml.match(new RegExp(`<row r="${r}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`)) || [''])[0];

(async () => {
  const bytes = realTemplate();
  const C = await setup();
  console.log('== reading TABLECLOTH_2.xlsm (Amazon\'s real layout) ==');
  const t = await C.ffParseTemplate(bytes, 'TABLECLOTH_2.xlsm');
  {
    ok('product type found: TABLECLOTH, from AttributePTDMAP B1', t.ok && t.pt === 'TABLECLOTH' && t.ptFrom === 'AttributePTDMAP B1', JSON.stringify({ ok: t.ok, e: t.error, pt: t.pt, from: t.ptFrom }));
    ok('rows from row 1\'s settings (labelRow=4, attributeRow=5, dataRow=7) — no row guessed', t.settings && t.labelRow === 4 && t.attrRow === 5 && t.dataStart === 7);
    ok('345 columns, mapped by their row-5 field codes; labels from row 4', t.cols.length === 345 && t.cols[0].name === 'contribution_sku#1.value' && t.cols[0].label === 'SKU' && t.cols[IX('::record_action')].label === 'Listing Action'
      && t.cols[IX(`parentage_level${MP}#1.value`)].label === 'Parentage Level');
    const req = t.cols.filter(c => c.req === 'required').map(c => c.label);
    ok(`required columns from Data Definitions (by field code): ${t.nReq}`, t.nReq === CORE.filter(c => c[3] === 'Required').length && req.includes('Item Name') && req.includes('Color Map') && !req.includes('Item Highlight'), req.join(', '));
    const v = code => (t.cols[IX(code)] || {}).valid;
    ok(`allowed-value lists: ${t.nValid} — Parentage Level (validation → Dropdown Lists), Listing Action / Variation Theme / Condition / Product Id Type (Dropdown Lists by code), Product Type / Child Relationship Type / Color Map (Valid Values by label)`,
      t.nValid === 8 && JSON.stringify(v(`parentage_level${MP}#1.value`)) === '["Parent","Child"]' && v('::record_action')[0] === 'Create or Replace (Full Update)' && JSON.stringify(v('variation_theme#1.name')) === '["COLOR","SIZE","COLOR/SIZE"]'
      && JSON.stringify(v('product_type#1.value')) === '["TABLECLOTH"]' && JSON.stringify(v(`child_parent_sku_relationship${MP}#1.child_relationship_type`)) === '["Variation"]' && v(`color${MP}${LT}#1.standardized_values#1`).length === 7,
      JSON.stringify(t.cols.filter(c => c.valid).map(c => [c.label, c.valid.slice(0, 3)])));
    ok('Amazon\'s example row 6 (ABC123 / Adidas Blue Sneakers) is not ours: data from row 7; the .txt header blanks it', t.dataStart === 7 && t.head.length === 6 && t.head[5].length === 0 && t.head[4][0] === 'contribution_sku#1.value');
    ok('codes with [marketplace_id=…] map to their meaning; Color Map (standardized values) is NOT the colour', C.ffConcept(`parentage_level${MP}#1.value`).k === 'parentage' && C.ffConcept(`purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`).k === 'price'
      && C.ffConcept(`color${MP}${LT}#1.value`).k === 'colour' && C.ffConcept(`color${MP}${LT}#1.standardized_values#1`).k === '' && C.ffConcept('fulfillment_availability#1.quantity').k === 'qty'
      && C.ffConcept('fulfillment_availability#1.fulfillment_channel_code').k === 'channel' && C.ffConcept(`bullet_point${MP}${LT}#3.value`).n === 3 && C.ffConcept('::record_action').k === 'action');
  }
  console.log('== the product type when the file does not name it there ==');
  {
    const a = await C.ffParseTemplate(realTemplate({ ptmap: false }), 'TABLECLOTH_2.xlsm');
    ok('no AttributePTDMAP: from row 1\'s settings (settings2, base64)', a.pt === 'TABLECLOTH' && a.ptFrom === 'the settings in row 1', a.ptFrom);
    const b = await C.ffParseTemplate(realTemplate({ ptmap: false, settingsPt: false, vvPt: false }), 'TABLECLOTH_2.xlsm');
    ok('…nor the settings, nor a product type list: from the file name (TABLECLOTH_2 → TABLECLOTH)', b.pt === 'TABLECLOTH' && b.ptFrom === 'the file name', b.ptFrom);
    const c = await C.ffParseTemplate(realTemplate({ ptmap: false, settingsPt: false, vvPt: false }), 'flat-file.xlsm');
    ok('…nothing anywhere: no product type — the person types it (the box)', c.ok && !c.pt);
    C.getCL().pt = '';
    await C.ffTemplateUpload(file('flat-file.xlsm', realTemplate({ ptmap: false, settingsPt: false, vvPt: false })));
    ok('…upload: "it does not say its product type: type it below", then kept under the typed one', C.getFF().pendingTpl && /does not say its product type/.test(C.getFF().msg) && (await C.ffTemplatePending('TABLECLOTH'), !!C.getFF().tpl.TABLECLOTH));
  }

  console.log('== 2 colours × 2 sizes → download, re-opened ==');
  {
    const L = C.getCL();
    Object.assign(L, { brand: 'SP', pt: 'TABLECLOTH', colour: 'Natural Sage', size: '120x80', price: '39.99', title: 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 120x80 Inch',
      bullets: ['Hand block printed: every Natural Sage tablecloth is printed by hand, so each piece is a little different from the next one you see.', '', '', '', ''], desc: 'A Natural Sage tablecloth, 120 x 80 inches.', kw: 'ridhi tablecloth',
      fields: { item_type_keyword: 'tablecloths', title_differentiation: 'Natural Sage Hand Block Print Tablecloth' } });
    await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', bytes));
    const s = C.ffS();
    Object.assign(s, { colours: 'Natural Sage = 501\nIndigo = 502', sizes: '120x80\n90x60', prefix: 'RTC', design: '500', parentSku: 'RTC500-P', qty: '5', exempt: true, fills: { [`color${MP}${LT}#1.standardized_values#1`]: 'Green', [`country_of_origin${MP}#1.value`]: 'IN' } });
    C.ffMakeSkus();                                  // SKUs typed (2 Dec 2026): Make SKUs for me
    C.getFF().memo.k = '';
    const chk = C.ffCheck();
    ok('2 × 2 → the parent + 4 rows; Check rows: no error (the template\'s own spellings used)', C.ffRows().length === 5 && chk.errs.length === 0, JSON.stringify(chk.errs.slice(0, 4)));
    const x = await C.ffBuildXlsx();
    ok('downloaded as .xlsm (the template was one): "tablecloth-500-<date>.xlsm"', /^tablecloth-500-\d{4}-\d{2}-\d{2}\.xlsm$/.test(x.name) && x.xlsm, x.name);
    const out = await C.ffUnzip(x.bytes), src = await C.ffUnzip(bytes);
    const same = n => Buffer.compare(Buffer.from(out[n]), Buffer.from(src[n])) === 0;
    const others = Object.keys(src).filter(n => n !== 'xl/worksheets/sheet5.xml');
    ok(`every other part byte for byte the same (${others.length}: the 9 other sheets, the macros, the workbook, the content types, the shared strings)`, others.every(same) && Object.keys(out).length === Object.keys(src).length, others.filter(n => !same(n)).join(', '));
    const tx = new TextDecoder().decode(out['xl/worksheets/sheet5.xml']), sx = new TextDecoder().decode(src['xl/worksheets/sheet5.xml']);
    ok('Template row 1 (settings=…, settings2…N) byte for byte the same; rows 2–6 too (groups, labels, codes, Amazon\'s example)', [1, 2, 3, 4, 5, 6].every(r => rowRaw(tx, r) === rowRaw(sx, r) && rowRaw(sx, r)));
    ok('…the sheet\'s other parts kept (frozen panes, the dropdown validation)', /<pane ySplit="5" topLeftCell="A7" state="frozen"\/>/.test(tx) && /<dataValidations count="1">/.test(tx));
    const re = C.ffRowsOf(tx, C.ffShared(out));
    const at = (r, code) => String((re.find(x => x.r === r) || { cells: [] }).cells[IX(code)] || '');
    ok('our data starts at row 7: row 7 the parent, rows 8–11 the children; nothing after', re.filter(r => r.r >= 7).map(r => r.r).join() === '7,8,9,10,11' && at(7, 'contribution_sku#1.value') === 'RTC500-P' && at(8, 'contribution_sku#1.value') === 'RTC501-12080', re.filter(r => r.r >= 7).map(r => r.r).join());
    ok('…each value in its column by field code: Product Type, Listing Action, Parentage, Parent SKU, Child Relationship, Variation Theme, Brand',
      at(8, 'product_type#1.value') === 'TABLECLOTH' && at(8, '::record_action') === 'Create or Replace (Full Update)' && at(7, `parentage_level${MP}#1.value`) === 'Parent' && at(8, `parentage_level${MP}#1.value`) === 'Child'
      && at(8, `child_parent_sku_relationship${MP}#1.parent_sku`) === 'RTC500-P' && at(8, `child_parent_sku_relationship${MP}#1.child_relationship_type`) === 'Variation' && at(7, 'variation_theme#1.name') === 'COLOR/SIZE' && at(8, `brand${MP}${LT}#1.value`) === 'Ridhi',
      JSON.stringify(re.find(x => x.r === 8).cells.slice(0, 13)));
    ok('…colour / Color Map / size (house style "90x60 Inch") / shape / price / quantity / origin / condition, the row\'s own title', at(11, `color${MP}${LT}#1.value`) === 'Indigo' && at(11, `color${MP}${LT}#1.standardized_values#1`) === 'Green' && at(11, `size${MP}${LT}#1.value`) === '90x60 Inch'
      && at(11, `item_shape${MP}${LT}#1.value`) === 'Rectangle' && at(11, `purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`) === '39.99' && at(11, 'fulfillment_availability#1.quantity') === '5'
      && at(11, `country_of_origin${MP}#1.value`) === 'IN' && at(11, `condition_type${MP}#1.value`) === 'New' && at(11, `item_name${MP}${LT}#1.value`) === 'Ridhi Indigo Hand Block Print Rectangle Tablecloth 90x60 Inch',
      [`color${MP}${LT}#1.value`, `color${MP}${LT}#1.standardized_values#1`, `size${MP}${LT}#1.value`, `item_shape${MP}${LT}#1.value`, `purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`, 'fulfillment_availability#1.quantity', `country_of_origin${MP}#1.value`, `condition_type${MP}#1.value`, `item_name${MP}${LT}#1.value`].map(k => at(11, k)).join(' | '));
    const again = await C.ffParseTemplate(x.bytes, x.name);
    ok('the downloaded file opens again as the same template (TABLECLOTH, 345 columns, data from row 7, still .xlsm)', again.ok && again.pt === 'TABLECLOTH' && again.cols.length === 345 && again.dataStart === 7 && again.xlsm);
    const txt = C.ffBuildTxt().text.split('\r\n');
    ok('.txt: rows 1–5 of the template, row 6 (the example) blank, our 5 rows from line 7', txt[0].startsWith('settings=feedType=256') && txt[4].split('\t')[0] === 'contribution_sku#1.value' && txt[5].replace(/\t/g, '') === '' && txt[6].split('\t')[0] === 'RTC500-P' && txt.filter(Boolean).length === 11 && txt[10].startsWith('RTC502-9060'));
    const xl = await C.ffParseTemplate(realTemplate({ macros: false }), 'TABLECLOTH_2.xlsx');
    ok('an .xlsx template is read the same way (and downloads as .xlsx)', xl.ok && !xl.xlsm && xl.pt === 'TABLECLOTH' && xl.cols.length === 345);
    ok('nothing sent to Amazon', C.posts.length === 0);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
