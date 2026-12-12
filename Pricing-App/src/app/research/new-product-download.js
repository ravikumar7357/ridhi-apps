/* ================= RESEARCH · NEW PRODUCT · DOWNLOAD: the three tabs in one Excel file =================
 * Screens: Research → New Product, the "Download Excel" button beside Reset and beside Calculate both (Ravi,
 * 12 Dec 2026).
 * Does: one .xlsx with a sheet each for Find my cost, Find my price and Compare. Each sheet lists the reference
 * product, every box as typed and the whole result, money in the ₹ | $ chosen. A tab not calculated yet still
 * lists its boxes, with "Not calculated" for the result; a tab never opened says so. Compare not opened yet shows
 * the two screens, which is what opening it would show.
 * Errors: nothing is fetched or saved; only making the file or the browser's own download can fail, and that shows
 * in an alert box, with the details in the console.
 * Main functions: npDownload, npDownloadTabs, npTabRows, npWorkbook. The zip and XML helpers are Listing
 * content's (lcZip, lcXml, lcColName). */

$('nDownload').onclick = npDownload;
$('npcDownload').onclick = npDownload;

// Download the three tabs as one Excel file named after the reference ASIN and today's date (India).
function npDownload() {
  try {
    const sheets = npDownloadTabs().map(tab => ({ name: tab.name, rows: npTabRows(tab.sides) }));
    const blob = new Blob([npWorkbook(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = `New Product - ${NREF ? NREF.asin : 'no reference'} - ${npIndiaDay()}.xlsx`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
  } catch (err) {
    console.error('New Product download failed', err);
    alert('The Excel file could not be made: ' + err.message + '. Please try again.');
  }
}

/* ---------- what goes in: each tab and the screens on it ---------- */
// The three tabs, each with the screens it shows side by side.
function npDownloadTabs() {
  const compare = NP_COMPARE.built ? NP_COMPARE_SIDES.map(npCompareSideNow) : NP_COMPARE_SIDES.map(npScreenNow);
  return [
    { name: 'Find my cost', sides: [npScreenNow('cost')] },
    { name: 'Find my price', sides: [npScreenNow('price')] },
    { name: 'Compare', sides: compare },
  ];
}
const NP_TAB_TITLES = { cost: 'Find my cost', price: 'Find my price' };
// Find my cost or Find my price now: read off the page when it is on show, else as it was put aside.
function npScreenNow(mode) {
  return { title: NP_TAB_TITLES[mode], mode, sheet: mode === NP_MODE ? npTakeSheet() : NP_SHEETS[mode] };
}
// One Compare half now, with the result on show in it.
function npCompareSideNow(side) {
  return { title: NP_TAB_TITLES[side], mode: side, sheet: npTakeSheet(npCompareBox(side), NP_COMPARE.last[side]) };
}

/* ---------- the rows of one sheet ---------- */
// rows[0] is the heading: one column of labels, then one column per screen. Section rows have only a label.
function npTabRows(sides) {
  const row = (label, valueOf) => [label, ...sides.map(valueOf)];
  return [
    row('', side => side.title),
    row('Money in', () => `${npMark()} (at $1 = ${money(npFx(), '₹')})`),
    ['Reference product'],
    ...npRefRows().map(([label, value]) => row(label, () => value)),
    ['What was typed'],
    ...npTypedRows().map(([label, valueOf]) => row(label, side => (side.sheet ? valueOf(side) : ''))),
    ['Result'],
    ...npResultRows().map(([label, valueOf], i) => row(label, side => npResultCell(side, valueOf, i))),
  ];
}
// The shared reference product, as the line under the ASIN shows it.
function npRefRows() {
  if (!NREF) return [['ASIN', 'none']];
  const dims = NREF.dims && NREF.dims.l > 0
    ? `${npRound2(NREF.dims.l)} × ${npRound2(NREF.dims.w)} × ${npRound2(NREF.dims.h)} ${NREF.dims.unit || 'in'}` : '';
  return [
    ['ASIN', NREF.asin],
    ['Title', NREF.title || ''],
    ['Category', NREF.category || ''],
    [`Priced at (${npMark()})`, NREF.atPrice > 0 ? npShownMoney(NREF.atPrice, npFx()) : ''],
    ['Referral %', NREF.refPct != null ? npRound2(NREF.refPct) : ''],
    [`FBA fee (${npMark()})`, npShownMoney(NREF.fba, npFx())],
    ['Weight (lb)', NREF.weight ? npRound2(NREF.weight) : ''],
    ['Package size', dims],
  ];
}
// Every box of a screen, as typed. The box a screen does not ask for (the price on Find my price, the cost on Find
// my cost) stays empty, so the rows line up in Compare.
function npTypedRows() {
  const mark = npMark();
  const typed = id => side => npTypedValue(side.sheet.boxes[id]);
  const freightMode = (key, pctText) => side => (side.sheet[key] === 'usd' ? `${mark} / unit` : pctText);
  return [
    [`Target selling price (${mark})`, side => (side.mode === 'cost' ? typed('n_price')(side) : '')],
    [`Product cost (${mark})`, side => (side.mode === 'price' ? typed('n_cost')(side) : '')],
    ['Target profit margin %', typed('n_margin')],
    ['Referral % (category chosen)', side => npRoundIfNumber(npNumberOrText(side.sheet.cat))],
    ['Weight (lb)', typed('n_wt')],
    ['Length (in)', typed('n_l')],
    ['Width (in)', typed('n_w')],
    ['Height (in)', typed('n_h')],
    ['Target TACOS %', typed('n_tacos')],
    ['Amazon overheads %', typed('n_oh')],
    ['Employee salary %', typed('n_sal')],
    ['Return loss % (of landed cost)', typed('n_ret')],
    ['Shipping', typed('n_ship')],
    ['Shipping is', freightMode('shipMode', '% of product cost')],
    ['Duty & taxes', typed('n_duty')],
    ['Duty & taxes is', freightMode('dutyMode', '% of base cost')],
    ['P.M (markup ×)', typed('n_pm')],
  ];
}
// Every line of the result card, money at the rate the result was worked out at (as the card shows it).
function npResultRows() {
  const mark = npMark();
  const cash = pick => result => npShownMoney(pick(result), result.fx);
  const share = (part, whole) => result => (whole(result) > 0 ? npRound2(part(result) / whole(result) * 100) : '');
  return [
    [`Selling price (${mark})`, cash(r => r.price)],
    [`List at, .99 price (${mark})`, cash(r => r.listPrice)],
    [`Profit at the .99 price (${mark})`, r => (r.mode === 'price' ? npShownMoney(r.listProfit, r.fx) : '')],
    [`Product cost (${mark})`, r => (r.mode === 'cost' && r.productUsd <= 0 ? 'Not viable' : npShownMoney(r.productUsd, r.fx))],
    [`Max factory quote (${mark})`, r => (r.productUsd > 0 ? npShownMoney(r.productUsd / r.bd, r.fx) : '')],
    [`Referral fee (${mark})`, cash(r => r.referral)],
    ['Referral %', share(r => r.referral, r => r.price)],
    [`FBA fee (${mark})`, cash(r => r.fba)],
    ['FBA fee from', r => r.fbaSrc],
    [`TACOS (${mark})`, cash(r => r.tacos)],
    [`Return loss (${mark})`, cash(r => r.ret)],
    [`Amazon overheads (${mark})`, cash(r => r.oh)],
    [`Employee salary (${mark})`, cash(r => r.sal)],
    [`Total expenses (${mark})`, cash(r => r.totalExp)],
    [`Your profit (${mark})`, cash(r => r.profit)],
    ['Your profit %', r => r.profitPct],
    [`Left for the goods, landed (${mark})`, cash(r => r.landed)],
    [`Shipping (${mark})`, cash(r => r.shipping)],
    [`Duty & taxes (${mark})`, cash(r => r.duty)],
    ['ROI on landed cost %', share(r => r.profit, r => r.landed)],
  ];
}
// One result cell: the figure, or on the first result line why there is none.
function npResultCell(side, valueOf, lineIx) {
  const result = side.sheet && side.sheet.last;
  if (result) return valueOf(result);
  if (lineIx > 0) return '';
  return side.sheet ? 'Not calculated' : 'Not opened yet';
}

/* ---------- figures ---------- */
// A box as put aside: money boxes hold their exact $, shown in the money chosen; other boxes as typed.
function npTypedValue(saved) {
  if (!saved) return '';
  if ('usd' in saved) return Number.isFinite(saved.usd) ? npShownMoney(saved.usd, npFx()) : '';
  return npNumberOrText(saved.value);
}
// A $ amount in the money chosen, to the paisa or cent, as a number Excel can add up.
function npShownMoney(usd, fx) {
  return npRound2(NP_CURRENCY === 'inr' ? usd * fx : usd);
}
// A typed figure as a number when it is one, so Excel can work with it; anything else as it was typed.
function npNumberOrText(value) {
  const text = String(value == null ? '' : value).trim();
  return text !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
}
// To 2 decimals when it is a number: the Auto category carries Amazon's exact referral % (15.010006…).
function npRoundIfNumber(value) {
  return typeof value === 'number' ? npRound2(value) : value;
}
// Today in India, YYYY-MM-DD, for the file name.
function npIndiaDay() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/* ---------- the Excel file ---------- */
// An .xlsx of [{ name, rows }]: one sheet each, the heading row and section rows in bold, the labels column wide.
// A section row is one with only a label (see npTabRows).
function npWorkbook(sheets) {
  const sheetXml = rows => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + '<cols><col min="1" max="1" width="36" customWidth="1"/><col min="2" max="3" width="22" customWidth="1"/></cols>'
    + '<sheetData>' + rows.map((cells, i) => `<row r="${i + 1}">`
      + cells.map((value, j) => npCellXml(value, lcColName(j) + (i + 1), i === 0 || cells.length === 1)).join('')
      + '</row>').join('') + '</sheetData></worksheet>';
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
      + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + sheets.map((sheet, i) => `<sheet name="${lcXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'],
    ...sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet.rows)]),
  ];
  return lcZip(files);
}
// One cell: numbers stay numbers; text goes in as text (an Amazon title is never read as markup).
function npCellXml(value, ref, bold) {
  const style = bold ? ' s="1"' : '';
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"${style}><v>${value}</v></c>`;
  const text = String(value == null ? '' : value);
  if (text === '') return '';
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${lcXml(text)}</t></is></c>`;
}
