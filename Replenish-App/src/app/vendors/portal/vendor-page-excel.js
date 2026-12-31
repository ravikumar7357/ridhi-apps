/* ================= PRINTER'S NEW PAGE · THE EXCEL FILE =================
 * The one Excel format for every download of the page, as the approved design makes it: a real .xlsx without any outside library.
 * Page 1, Lines: title, who and when, totals that follow the filter, one dark heading row, one ruled row per line.
 * Page 2, Summary: the same quantities added up by colour.
 * sheet: { title, note, columns: [{ group, head, kind, of }], lines, unitOf, flag, summary: { head, of } }
 *   group: columns that belong together; a darker line divides the groups.
 *   kind: text, strong, centre, date (given as YYYY-MM-DD), days or qty (added up in the totals).
 *         due (a date), late (days) and alert (text) turn red on a line that needs attention.
 *   flag: says which lines need attention. Metres and pieces are never added together. */
const VPG_XL_COLOUR = { head: '2F4B73', note: '5F6B7A', total: 'E9EEF5', line: 'D0D7E0', group: '8A99AD', flag: 'FCEBEB', red: 'A32D2D' };
const VPG_XL_FORMAT = { m: 164, pcs: 165, date: 166, whole: 1 };   // metres to two places, pieces whole, 26-Dec-2026
const VPG_XL_UNITS = { m: 'metres', pcs: 'pieces' }, VPG_XL_MAX_WIDTH = 44;
const VPG_XL_ALIGN = { text: 'left', strong: 'left', alert: 'left', qty: 'right' };   // everything else is short, so it sits in the centre
const VPG_XL_ALERTS = ['due', 'late', 'alert'], VPG_XL_DATES = ['date', 'due'];
const vpgXlEsc = v => String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const vpgXlColumn = i => String.fromCharCode(65 + i);   // enough for 26 columns; no file here has more
const vpgXlDay = iso => Date.parse(iso) / 86400000 + 25569;   // Excel counts days from 1900
const vpgXlTabName = name => name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);

/* Looks are kept once each and numbered as the cells ask for them: { bold, size, color, fill, format, align, wrap, edge }.
 * edge: cell (ruled all round), group (ruled, with the darker line on its left) or nothing. */
function vpgXlLooks() {
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border/>'], cells = ['<xf/>'];
  const place = (list, xml) => { if (!list.includes(xml)) list.push(xml); return list.indexOf(xml); };
  const side = (name, color) => `<${name} style="thin"><color rgb="FF${color}"/></${name}>`;
  const ruled = edge => `<border>${side('left', edge === 'group' ? VPG_XL_COLOUR.group : VPG_XL_COLOUR.line)}${['right', 'top', 'bottom'].map(n => side(n, VPG_XL_COLOUR.line)).join('')}</border>`;
  const look = ({ bold, size = 11, color, fill, format = 0, align = 'left', wrap, edge }) => {
    const font = place(fonts, `<font>${bold ? '<b/>' : ''}<sz val="${size}"/>${color ? `<color rgb="FF${color}"/>` : ''}<name val="Calibri"/></font>`);
    const back = fill ? place(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/></patternFill></fill>`) : 0;
    const gap = edge && align !== 'center' ? ' indent="1"' : '';   // so a figure never touches the next column
    return place(cells, `<xf numFmtId="${format}" fontId="${font}" fillId="${back}" borderId="${edge ? place(borders, ruled(edge)) : 0}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${gap}${wrap ? ' wrapText="1"' : ''}/></xf>`);
  };
  const xml = () => `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="${VPG_XL_FORMAT.m}" formatCode="#,##0.00;-#,##0.00;&quot;-&quot;"/><numFmt numFmtId="${VPG_XL_FORMAT.pcs}" formatCode="#,##0;-#,##0;&quot;-&quot;"/><numFmt numFmtId="${VPG_XL_FORMAT.date}" formatCode="dd\\-mmm\\-yyyy"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${cells.length}">${cells.join('')}</cellXfs></styleSheet>`;
  return { look, xml };
}
/* cell: { v, f, ...look }. f is a formula, with v as the answer shown before Excel works it out. */
function vpgXlCell(cell, at, look) {
  const style = look(cell), { v, f } = cell;
  if (v === '' || v == null) return `<c r="${at}" s="${style}"/>`;
  if (typeof v === 'number') return `<c r="${at}" s="${style}">${f ? `<f>${vpgXlEsc(f)}</f>` : ''}<v>${v}</v></c>`;
  return `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${vpgXlEsc(v)}</t></is></c>`;
}

/* ---- the rows of one page ---- */
const vpgXlAlign = column => VPG_XL_ALIGN[column.kind] || 'center';
const vpgXlEdge = (columns, i) => i && columns[i - 1].group !== columns[i].group ? 'group' : 'cell';
function vpgXlLineCell(column, line, sheet, edge) {
  const v = column.of(line), alert = VPG_XL_ALERTS.includes(column.kind) && sheet.flag?.(line), base = { edge, align: vpgXlAlign(column), ...(alert && { fill: VPG_XL_COLOUR.flag, color: VPG_XL_COLOUR.red, bold: true }) };
  if (VPG_XL_DATES.includes(column.kind)) return { ...base, v: v && vpgXlDay(v), format: VPG_XL_FORMAT.date };
  if (column.kind === 'qty') return { ...base, v, format: VPG_XL_FORMAT[sheet.unitOf(line)] };
  if (column.kind === 'days' || column.kind === 'late') return { ...base, v, format: VPG_XL_FORMAT.whole };
  return { ...base, v, bold: base.bold || column.kind === 'strong' };
}
/* One total row per unit. It counts only the lines the filter leaves on screen. */
function vpgXlTotalRow(unit, sheet, first, last) {
  const { columns, lines, unitOf } = sheet, range = c => `${c}$${first}:${c}$${last}`, unitColumn = vpgXlColumn(columns.findIndex(c => c.head === 'Unit'));
  const shown = `SUBTOTAL(103,OFFSET($A$${first},ROW($A$${first}:$A$${last})-ROW($A$${first}),0))`;
  return columns.map((c, i) => {
    const look = { bold: true, fill: VPG_XL_COLOUR.total, color: VPG_XL_COLOUR.head };
    if (!i) return { ...look, v: `Total ${VPG_XL_UNITS[unit]}` };
    if (c.kind !== 'qty') return look;
    const total = lines.filter(l => unitOf(l) === unit).reduce((t, l) => t + (c.of(l) || 0), 0);
    return { ...look, edge: 'cell', align: 'right', v: Math.round(total * 100) / 100, format: VPG_XL_FORMAT[unit], f: `SUMPRODUCT(${shown},--(${range('$' + unitColumn)}="${unit}"),${range(vpgXlColumn(i))})` };
  });
}
/* A column nobody has filled in yet (Printer date, Days late) is left out. Quantities always stay. */
const vpgXlFilled = ({ columns, lines }) => columns.filter(c => c.kind === 'qty' || lines.some(l => (c.of(l) ?? '') !== ''));
function vpgXlPage(given) {
  const numbers = new Map(given.lines.map((l, i) => [l, i + 1])), columns = [{ group: given.columns[0].group, head: 'No', kind: 'days', of: l => numbers.get(l) }, ...vpgXlFilled(given)], sheet = { ...given, columns };
  const wide = (v, look) => columns.map((_, i) => ({ ...look, v: i ? '' : v })), units = Object.keys(VPG_XL_UNITS).filter(u => sheet.lines.some(l => sheet.unitOf(l) === u));
  const head = 2 + units.length + 1, first = head + 1, last = head + sheet.lines.length;
  const rows = [wide(sheet.title, { bold: true, size: 16, color: VPG_XL_COLOUR.head }), wide(sheet.note, { color: VPG_XL_COLOUR.note }),
    ...units.map(u => vpgXlTotalRow(u, sheet, first, last)), columns.map((c, i) => ({ v: c.head, bold: true, color: 'FFFFFF', fill: VPG_XL_COLOUR.head, align: 'center', wrap: true, edge: vpgXlEdge(columns, i) })),
    ...sheet.lines.map(l => columns.map((c, i) => vpgXlLineCell(c, l, sheet, vpgXlEdge(columns, i))))];
  return { ...sheet, rows, head, last };
}
/* Wide enough for the longest value, and for the longest word of the heading beside its filter arrow. */
function vpgXlWidth(column, { lines, unitOf }) {
  const shown = l => { const v = column.of(l) ?? ''; return VPG_XL_DATES.includes(column.kind) ? '26-Dec-2026' : column.kind === 'qty' ? Number(v || 0).toLocaleString('en', { minimumFractionDigits: unitOf(l) === 'm' ? 2 : 0 }) : String(v); };
  /* Bold figures and the total rows need more room, or Excel shows ##### when zoomed out. */
  const bold = column.kind === 'strong' || VPG_XL_ALERTS.includes(column.kind);
  const totals = column.kind !== 'qty' ? [] : Object.keys(VPG_XL_UNITS).map(u => lines.filter(l => unitOf(l) === u).reduce((t, l) => t + (column.of(l) || 0), 0).toLocaleString('en', { minimumFractionDigits: u === 'm' ? 2 : 0, maximumFractionDigits: 2 }));
  return Math.min(VPG_XL_MAX_WIDTH, Math.max(...column.head.split(' ').map(w => w.length + 7), ...totals.map(t => t.length + 7), ...lines.map(l => shown(l).length + (column.kind === 'text' ? 4 : bold ? 8 : 5))));
}
function vpgXlPageXml(page, look) {
  const { rows, columns, head, last } = page, tall = { 1: 30, 2: 22, [head]: 36 }, corner = 'A' + (head + 1), end = vpgXlColumn(columns.length - 1);
  const row = (cells, n) => `<row r="${n}" ht="${tall[n] || 20}" customHeight="1">${cells.map((c, i) => vpgXlCell(c, vpgXlColumn(i) + n, look)).join('')}</row>`;
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${head}" topLeftCell="${corner}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${corner}" sqref="${corner}"/></sheetView></sheetViews><cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${vpgXlWidth(c, page)}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((cells, i) => row(cells, i + 1)).join('')}</sheetData><autoFilter ref="A${head}:${end}${last}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><headerFooter><oddFooter>&amp;L${vpgXlEsc(page.title.replace(/&/g, '&&'))}&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
}
/* The same quantities added up by one thing, metres and pieces on their own rows. */
function vpgXlSummary({ title, note, columns, lines, unitOf, summary }) {
  const groups = new Map();
  lines.forEach(l => { const k = `${summary.of(l)}|${unitOf(l)}`; if (!groups.has(k)) groups.set(k, { name: summary.of(l), unit: unitOf(l), lines: [] }); groups.get(k).lines.push(l); });
  const total = c => g => Math.round(g.lines.reduce((t, l) => t + (c.of(l) || 0), 0) * 100) / 100;
  return { title: `${title}, by ${summary.head.toLowerCase()}`, note, unitOf: g => g.unit, lines: [...groups.values()].sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit)),
    columns: [{ group: 'Summary', head: summary.head, kind: 'strong', of: g => g.name }, { group: 'Quantity', head: 'Lines', kind: 'days', of: g => g.lines.length }, ...columns.filter(c => c.kind === 'qty').map(c => ({ group: 'Quantity', head: c.head, kind: 'qty', of: total(c) })), { group: 'Quantity', head: 'Unit', kind: 'centre', of: g => g.unit }] };
}

/* ---- the file ---- */
const VPG_XL_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', VPG_XL_PACK = 'http://schemas.openxmlformats.org/package/2006', VPG_XL_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
/* tabs: [{ name, page }]. Every page keeps its filter, and prints its headings on each sheet of paper. */
function vpgXlParts(tabs) {
  const looks = vpgXlLooks(), pages = tabs.map(t => vpgXlPageXml(t.page, looks.look));   // before the looks are written, so all of them are known
  const names = tabs.map(({ name, page }, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${name}'!$A$${page.head}:$${vpgXlColumn(page.columns.length - 1)}$${page.last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${name}'!$${page.head}:$${page.head}</definedName>`).join('');
  return {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="${VPG_XL_PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${VPG_XL_MAIN}.sheet.main+xml"/>${tabs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${VPG_XL_MAIN}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${VPG_XL_MAIN}.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${VPG_XL_PACK}/relationships"><Relationship Id="rId1" Type="${VPG_XL_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${VPG_XL_REL}"><sheets>${tabs.map((t, i) => `<sheet name="${vpgXlEsc(t.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${names}</definedNames><calcPr fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${VPG_XL_PACK}/relationships">${tabs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${VPG_XL_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tabs.length + 1}" Type="${VPG_XL_REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': looks.xml(), ...Object.fromEntries(pages.map((xml, i) => [`xl/worksheets/sheet${i + 1}.xml`, xml])),
  };
}
function vpgXlCrc(bytes) {
  let crc = ~0;
  for (const b of bytes) { crc ^= b; for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; }
  return ~crc >>> 0;
}
/* An .xlsx is a zip of small XML files; they are stored as they are, not squeezed. */
function vpgXlZip(files) {
  const le = (n, size) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255), utf8 = new TextEncoder(), chunks = [], index = [];
  let at = 0;
  const push = part => { chunks.push(part); at += part.length; };
  Object.entries(files).forEach(([name, text]) => {
    const nameBytes = utf8.encode(name), data = utf8.encode(text);
    const shared = [...le(20, 2), ...le(0x800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(vpgXlCrc(data), 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nameBytes.length, 2), ...le(0, 2)];
    index.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...le(20, 2), ...shared, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(at, 4), ...nameBytes]));
    push(Uint8Array.from([0x50, 0x4b, 3, 4, ...shared, ...nameBytes])); push(data);
  });
  const start = at; index.forEach(push);
  push(Uint8Array.from([0x50, 0x4b, 5, 6, ...le(0, 4), ...le(index.length, 2), ...le(index.length, 2), ...le(at - start, 4), ...le(start, 4), ...le(0, 2)]));
  const out = new Uint8Array(at); let to = 0;
  chunks.forEach(c => { out.set(c, to); to += c.length; });
  return out;
}
const vpgXlFile = sheet => vpgXlZip(vpgXlParts([{ name: 'Lines', page: vpgXlPage(sheet) }, { name: vpgXlTabName(`By ${sheet.summary.head.toLowerCase()}`), page: vpgXlPage(vpgXlSummary(sheet)) }]));
