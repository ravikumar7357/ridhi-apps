/* Amazon's REAL TABLECLOTH template, rebuilt from its structure (tests/fixtures/tablecloth-2-structure.json — extracted from the
 * TABLECLOTH_2.xlsm downloaded from Seller Central on 30 Nov 2026: its 10 sheets, Template rows 3–6 (groups, labels, the 345 field codes,
 * Amazon's example row), Data Definitions as Amazon writes it, every allowed-value list Sellora reads, AttributePTDMAP B1). No data.
 * The template's own rules too (the named formulas form_rg… / nreq_row… and the Conditions List they count in).
 * Row 1 carries settings like the real file's (labelRow=4&attributeRow=5&dataRow=7 + base64 settings2/3); macros (vbaProject.bin).
 *   const { tablecloth2, T2 } = require('./tablecloth2-fixture.js'); tablecloth2() → the .xlsm bytes (Buffer) */
const path = require('path');
const { zipOf } = require('./flat-file-test.js');
const T2 = require(path.join(__dirname, 'fixtures', 'tablecloth-2-structure.json'));
const col = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SETTINGS1 = 'settings=feedType=256&headerLanguageTag=en_US&primaryMarketplaceId=amzn1.mp.o.ATVPDKIKX0DER&templateIdentifier=0e7d3f55-1c40-4b8e-9a3e-5f2b9c6d7a10&timestamp=2026-11-30T12%3A00%3A44.979Z&labelRow=4&attributeRow=5&dataRow=7';
const rowXml = (r, cells, attrs) => `<row r="${r}"${attrs || ''}>` + cells.map((v, c) => (v === '' || v == null ? '' : `<c r="${col(c)}${r}" t="inlineStr" s="1"><is><t>${xesc(v)}</t></is></c>`)).join('') + '</row>';
const sheet = (rowsXml, extra) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
  + `<sheetData>${rowsXml}</sheetData>${extra || ''}</worksheet>`;
const simple = rows => sheet(rows.map((cells, r) => rowXml(r + 1, cells)).join(''));
const SETTINGS = [SETTINGS1, 'settings2=' + Buffer.from(JSON.stringify({ version: '2026.1130', productTypes: ['TABLECLOTH'] })).toString('base64'), 'settings3=' + Buffer.from('{"locale":"en_US"}').toString('base64')];

/** o: { pt (another product type — the same columns and rules, as Amazon's templates share them), brands (the account's brand list),
 *  valid ({ field code: [allowed values] } — a list of its own, e.g. TOTE_BAG's Size words), addCols ([[group, label, code, example,
 *  Required?]] — columns another type's template has, e.g. TOTE_BAG's item_length_width_height), browse ([[node, path]] — its Browse Data) } */
function tablecloth2(o) {
  o = o || {};
  const pt = o.pt || T2.ptB1;
  // another product type: its own name where the rules test the product type (PTList0 … Template!$B1="TABLECLOTH")
  const ptIn = v => (o.pt ? String(v).split('"' + T2.ptB1 + '"').join('"' + pt + '"') : v);
  const valid = Object.assign({}, T2.valid, o.valid || {});
  Object.keys(valid).forEach(k => { if (/^product_type#1\.value$/.test(k)) valid[k] = [pt]; if (o.brands && /^brand\[/.test(k)) valid[k] = o.brands; });
  const cols = T2.cols.concat((o.addCols || []).map(c => c.slice(0, 4)));
  const dd = T2.dd.concat((o.addCols || []).map(c => [c[0], c[2], c[1], c[4] || 'Optional']));
  const codes = cols.map(c => c[2]);
  const tplRows = rowXml(1, SETTINGS, ' ht="0" hidden="1" customHeight="1"')
    + rowXml(2, ['     Use ENGLISH to fill this template. DO NOT modify or delete the rows above the data.'])
    + rowXml(3, cols.map(c => c[0])) + rowXml(4, cols.map(c => c[1])) + rowXml(5, codes) + rowXml(6, cols.map(c => c[3]))
    + Array.from({ length: 10 }, (x, k) => `<row r="${7 + k}" s="3" customFormat="1"/>`).join('');
  // the lists: one "Dropdown Lists" column per field (values from row 4; rows 1–3 hold no field name), tied to its Template column by a
  // list validation — as the real file; the dependent ones (INDIRECT) as the real file writes them
  const lists = Object.entries(valid);
  const depth = Math.max(...lists.map(([, v]) => v.length));
  const dl = [['Dropdown Lists'], [], []].concat(Array.from({ length: depth }, (x, r) => lists.map(([, v]) => v[r] || '')));
  const dv = lists.map(([k, v], j) => { const c = col(codes.indexOf(k)); return `<dataValidation type="list" allowBlank="1" sqref="${c}7:${c}2000"><formula1>'Dropdown Lists'!$${col(j)}$4:$${col(j)}$${v.length + 3}</formula1></dataValidation>`; })
    .concat(T2.dep.map(k => { const c = col(codes.indexOf(k)); return `<dataValidation type="list" allowBlank="1" sqref="${c}7:${c}2000"><formula1>INDIRECT(SUBSTITUTE($B7," ","_"))</formula1></dataValidation>`; }));
  const parts = {
    'Changes to the template': simple([['⚠️ Important! This Product spreadsheet has changed.']]), Instructions: simple([['Using your Inventory File Template']]), Images: simple([['Image Standards']]),
    'Data Definitions': simple([['How to complete your inventory template'], ['Group Name', 'Field Name', 'Local Label Name', 'Accepted Values', 'Example', 'Required?']].concat(dd.slice(1).map(r => [r[0], r[1], r[2], '', '', r[3]]))),
    // what Excel shows red: each column's conditional-formatting rules, in their priority, style 0 (red border) or 1 (grey) — as the real file
    Template: sheet(tplRows, Object.entries(T2.cf || {}).map(([code, rules]) => { const c = col(codes.indexOf(code)); return `<conditionalFormatting sqref="${c}7:${c}1048576">${rules.map(([p, fm, red, stop]) => `<cfRule type="expression" dxfId="${red ? 0 : 1}" priority="${p}"${stop ? ' stopIfTrue="1"' : ''}><formula>${xesc(ptIn(fm))}</formula></cfRule>`).join('')}</conditionalFormatting>`; }).join('')
      + `<dataValidations count="${dv.length}">${dv.join('')}</dataValidations>`),'Browse Data': simple([['Browse Node', 'Browse Path']].concat(o.browse || [['tablecloths', 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Tablecloths']])),
    // the Conditions List as Amazon wrote it (the values the rules count in), at its own row numbers
    'Conditions List': sheet(T2.conditions.map(([r, cells]) => rowXml(r, cells)).join('')), 'Valid Values': simple([['Listing Identity']]), 'Dropdown Lists': simple(dl), AttributePTDMAP: simple([['', pt]]),
  };
  const sheets = T2.sheets;
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>'
    + sheets.map((n, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const files = [
    ['[Content_Types].xml', ct],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + sheets.map((n, i) => `<sheet name="${xesc(n)}" sheetId="${i + 1}"${T2.hidden.includes(n) ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('') + '</sheets>'
      // the template's own rules (form_rg / nreq_row per field code, CONDITION_LIST_n), as named formulas
      + `<definedNames>${Object.entries(Object.assign({}, T2.names, T2.fnames || {})).map(([n, v]) => `<definedName name="${xesc(n)}">${xesc(ptIn(v))}</definedName>`).join('')}</definedNames></workbook>`],
    // two conditional-formatting styles: 0 the red border Amazon uses for "required and empty", 1 a grey one
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dxfs count="2"><dxf><border><left style="thin"><color rgb="FFFF0000"/></left><right style="thin"><color rgb="FFFF0000"/></right><top style="thin"><color rgb="FFFF0000"/></top><bottom style="thin"><color rgb="FFFF0000"/></bottom></border></dxf><dxf><border><left style="thin"><color rgb="FFD4D4D4"/></left></border></dxf></dxfs></styleSheet>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((n, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + '<Relationship Id="rId91" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/><Relationship Id="rId92" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
  ].concat(sheets.map((n, i) => [`xl/worksheets/sheet${i + 1}.xml`, parts[n]]))
    .concat([['xl/vbaProject.bin', Buffer.from(Array.from({ length: 4096 }, (x, i) => (i * 131 + 7) & 255))]]);
  return zipOf(files.map(([n, d]) => [n, Buffer.isBuffer(d) ? d : Buffer.from(d, 'utf8')]));
}
module.exports = { tablecloth2, T2, SETTINGS };
