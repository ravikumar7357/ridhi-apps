/* Create Listing — a FULL RUN on Amazon's real TABLECLOTH template structure (1 Dec 2026).
 * TABLECLOTH_2.xlsm rebuilt from its structure (tablecloth2-fixture.js — parses identically to the real file) → product type from
 * AttributePTDMAP B1, rows from row 1's settings (labelRow=4, attributeRow=5, dataRow=7), row 6 = Amazon's example (never ours).
 * Import 1 family from a stock file (CPC · Autumn Vine · Round Tablecloth, 6 sizes) → Prepare → Use → Step 3 → Check rows → Download →
 * re-open: row 1 and every other part byte for byte, the macros kept, an .xlsm stays an .xlsm, our rows 7–12, nothing after them.
 * Rows 1–12 are printed in words. Nothing is sent to Amazon.
 *   node tests/flat-file-fullrun-test.js */
const { tablecloth2 } = require('./tablecloth2-fixture.js');
const { stockFile, ROWS, setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const td = new TextDecoder();
const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

(async () => {
  const T2 = new Uint8Array(tablecloth2());
  const C = await setup({ tab: 'new' });
  const tpl = C.getFF().tpl.TABLECLOTH;

  console.log('== the real template structure ==');
  ok('product type TABLECLOTH from AttributePTDMAP B1', tpl && tpl.pt === 'TABLECLOTH' && tpl.ptFrom === 'AttributePTDMAP B1', tpl && tpl.ptFrom);
  ok('rows from row 1\'s settings: labels row 4, field codes row 5, our data from row 7', tpl.settings && tpl.labelRow === 4 && tpl.attrRow === 5 && tpl.dataStart === 7);
  ok('row 6 (Amazon\'s example: ABC123 / Adidas Blue Sneakers) is never ours — blank in the header rows we write', tpl.head.length === 6 && !tpl.head[5].length && tpl.head[4][0] === 'contribution_sku#1.value');
  ok('345 columns, 10 required, 179 lists (Valid Values for every column of a field: Dangerous Goods #1, Material #1 …; the lists that depend on the product type — Style, Pattern … — resolved), macro-enabled', tpl.cols.length === 345 && tpl.nReq === 10 && tpl.nValid === 179 && tpl.xlsm, `${tpl.cols.length} ${tpl.nReq} ${tpl.nValid}`);

  console.log('== import CPC · Autumn Vine · Round Tablecloth → Step 3 → Check rows ==');
  await C.sfUpload(file('Stock_Required_Ridhi__CPC_1.xlsx', new Uint8Array(stockFile(ROWS))));
  C.SF.pick.add(C.sfFamilies().find(f => /^CPC · Autumn Vine · Round Tablecloth/.test(f.name)).key);
  await C.sfUse();
  await C.cnGenerate(); await C.cnUse();
  await C.cwClick({ dataset: { cw: 'next' }, disabled: false });
  ok('step 3 with the 6 imported rows', C.getCL().step === 3 && C.ffRows().length === 6);
  const s = C.ffS();
  ['132 round', '120 round', '110 round', '72 round', '60 round'].forEach((z, i) => { s.price[z] = ['64.99', '59.99', '54.99', '49.99', '44.99'][i]; });
  s.fills[tpl.cols.find(c => /^country_of_origin/.test(c.name)).name] = 'India';
  C.ffChanged(); await wait(10);
  const chk = C.ffCheck();
  ok('Check rows: no error (warnings allowed)', !chk.errs.length, chk.errs.map(e => e.sku + ': ' + e.msg).join(' | '));

  console.log('== Download → re-open ==');
  const x = await C.ffBuildXlsx();
  ok('the file: "tablecloth-…-YYYY-MM-DD.xlsm", 6 rows, still an .xlsm', /^tablecloth-[A-Za-z0-9_-]+-\d{4}-\d{2}-\d{2}\.xlsm$/.test(x.name) && x.rows === 6 && x.xlsm, x.name);
  const a = await C.ffUnzip(T2), b = await C.ffUnzip(x.bytes);
  const parts = [...new Set(Object.keys(a).concat(Object.keys(b)))];
  const changed = parts.filter(n => !same(a[n], b[n]));
  ok('every part byte for byte except the Template sheet (the other 9 sheets, the workbook, styles, content types)', changed.length === 1 && changed[0] === 'xl/worksheets/sheet5.xml', changed.join(', '));
  ok('the macros (xl/vbaProject.bin) kept byte for byte; the workbook still macro-enabled', same(a['xl/vbaProject.bin'], b['xl/vbaProject.bin']) && /macroEnabled\.main/.test(td.decode(b['[Content_Types].xml'])));
  const shared = C.ffShared(b);
  const rowsA = C.ffRowsOf(td.decode(a['xl/worksheets/sheet5.xml']), C.ffShared(a)), rowsB = C.ffRowsOf(td.decode(b['xl/worksheets/sheet5.xml']), shared);
  const at = (rows, r) => (rows.find(z => z.r === r) || { cells: [] }).cells;
  const rawRow = (xml, r) => (xml.match(new RegExp(`<row r="${r}"[^>]*>[\\s\\S]*?</row>|<row r="${r}"[^>]*/>`)) || [''])[0];
  const xa = td.decode(a['xl/worksheets/sheet5.xml']), xb = td.decode(b['xl/worksheets/sheet5.xml']);
  ok('rows 1–6 byte for byte as the template (row 1 = its settings, row 6 = Amazon\'s example ABC123)', [1, 2, 3, 4, 5, 6].every(r => rawRow(xa, r) && rawRow(xa, r) === rawRow(xb, r)) && at(rowsB, 6)[0] === 'ABC123' && /^settings=feedType=256/.test(at(rowsB, 1)[0]));
  const codes = at(rowsB, 5), labels = at(rowsB, 4);
  const val = (r, code) => at(rowsB, r)[codes.findIndex(c => c === code)] || '';
  const MP = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';
  const ours = [7, 8, 9, 10, 11, 12].map(r => val(r, 'contribution_sku#1.value'));
  ok('our rows start at row 7: CPC043-12R, -120, -8R, -6R, -72, -4R (the file\'s SKUs) — nothing after row 12', ours.join(',') === 'CPC043-12R,CPC043-120,CPC043-8R,CPC043-6R,CPC043-72,CPC043-4R' && !rowsB.some(r => r.r > 12 && r.cells.some(Boolean)), ours.join(','));
  ok('each: TABLECLOTH, "Edit (Partial Update)", Product Id Type ASIN + its ASIN, size "… Inch Round", shape Round, brand "CPC COTTON PRINT CLUB"', [7, 8, 9, 11, 12].every(r => val(r, 'product_type#1.value') === 'TABLECLOTH' && val(r, '::record_action') === 'Edit (Partial Update)' && val(r, 'amzn1.volt.ca.product_id_type') === 'ASIN' && /^B0/.test(val(r, 'amzn1.volt.ca.product_id_value'))
    && / Inch Round$/.test(val(r, `size${MP}${LT}#1.value`)) && val(r, `item_shape${MP}${LT}#1.value`) === 'Round' && val(r, `brand${MP}${LT}#1.value`) === 'CPC COTTON PRINT CLUB'));
  ok('row 10 (CPC043-6R, Amazon already has its title / bullets / colour / size / price): those cells EMPTY — Amazon keeps them', !val(10, `item_name${MP}${LT}#1.value`) && !val(10, `bullet_point${MP}${LT}#1.value`) && !val(10, `size${MP}${LT}#1.value`) && !val(10, `purchasable_offer${MP}[audience=ALL]#1.our_price#1.schedule#1.value_with_tax`) && val(10, '::record_action') === 'Edit (Partial Update)');
  const again = await C.ffParseTemplate(x.bytes, x.name);
  ok('the download opens again as the same template (TABLECLOTH, 345 columns, data from row 7)', again.ok && again.pt === 'TABLECLOTH' && again.cols.length === 345 && again.dataStart === 7 && again.xlsm);
  const txt = C.ffBuildTxt().text.split('\r\n');
  ok('.txt: rows 1–5 of the template, row 6 blank, our 6 rows from line 7', /^settings=feedType=256/.test(txt[0]) && txt[4].split('\t')[0] === 'contribution_sku#1.value' && !txt[5].replace(/\t/g, '') && txt[6].split('\t')[0] === 'CPC043-12R' && txt[11].split('\t')[0] === 'CPC043-4R' && !txt[12]);

  console.log('\n== rows 1–12 of the downloaded file, in words ==');
  const filled = r => at(rowsB, r).map((v, i) => [labels[i] || codes[i], v]).filter(([, v]) => String(v).trim());
  const say = r => {
    const f = filled(r);
    if (r === 1) return `row 1: Amazon's settings (${f.length} cells, starting "${String(f[0][1]).slice(0, 60)}…") — unchanged`;
    if (r === 2) return `row 2: Amazon's instruction line "${String(f[0] ? f[0][1] : '').trim().slice(0, 70)}…" — unchanged`;
    if (r === 3) return `row 3: the column groups (${f.map(([, v]) => v).join(', ')}) — unchanged`;
    if (r === 4) return `row 4: the column labels (${f.length}: ${f.slice(0, 5).map(([, v]) => v).join(', ')} …) — unchanged`;
    if (r === 5) return `row 5: the field codes (${f.length}: ${f.slice(0, 3).map(([, v]) => v).join(', ')} …) — unchanged`;
    if (r === 6) return `row 6: Amazon's example row (SKU ${val(6, 'contribution_sku#1.value')}, "${val(6, `item_name${MP}${LT}#1.value`)}") — unchanged, not ours`;
    return `row ${r}: ${f.length} cells — ` + f.map(([k, v]) => `${k} "${String(v).slice(0, 48)}${String(v).length > 48 ? '…' : ''}"`).join('; ');
  };
  for (let r = 1; r <= 12; r++) console.log('  ' + say(r));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
