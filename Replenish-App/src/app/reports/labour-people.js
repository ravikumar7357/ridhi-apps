/* ==== LABOUR · PEOPLE TAB · department → person → product → colour (Ravi, 7 Dec 2026) ====
 * Reports & analysis → Labour → People (page shell: reports/labour-page.js). Asked: "isme labours ka data bhi ho" — each person's output,
 * speed and quality, for the dates chosen on the page. Rows come from the database door core.labour_people
 * (one row per person, day, product, colour; supabase/labour_making_time.sql), read through labAsk
 * (reports/labour-time.js); grouping and middles use labpGroup / labpPct (reports/labour-printers.js).
 *
 * Figures on every level:
 *   Days worked      = days with any pieces.
 *   Pieces per day   = that person's pieces on a day: usual (median) and best (busiest 25 %).
 *   Min per piece    = stitching only: 480 working minutes ÷ pieces, on days the person did only this one
 *                      product + colour (other days would mix two kinds of work). Usual and ideal (fastest 25 %).
 *   Reject %         = QC: rejected ÷ checked. Stitching: rejected ÷ (handed in + rejected).
 *   Waste            = cutting: fabric waste entered with the cut.
 * Cutting is by the person who ENTERED the cut: no cutter name is kept yet (PLAN.md).
 * Errors: a failed read shows the reason and Try again, never an empty table.
 */
const LABPE_LEVELS = ['dept', 'person', 'product', 'colour'];
const LABPE_WORK_MINUTES = 480;
const LABPE = { rows: null, busy: false, error: '', open: new Set() };

function labpeRender() {
  if (LABPE.busy) return ptEmpty(LAB_BODY, 'Loading people…');
  if (LABPE.error) return labpeShowError();
  if (LABPE.rows === null) { labpeLoad(); return ptEmpty(LAB_BODY, 'Loading people…'); }
  $(LAB_BODY).innerHTML = labpeTable(LABPE.rows);
}

async function labpeLoad() {
  LABPE.busy = true; LABPE.error = '';
  const asked = labRangeKey();
  try { const rows = labpeMarkSingleDays(labpeClean(await labAsk('labour_people', labRange()))); if (asked === labRangeKey()) LABPE.rows = rows; }
  catch (e) { LABPE.error = String((e && e.message) || e); console.warn('Labour · people: could not load', e); }
  LABPE.busy = false;
  lbrDraw();
}

function labpeClean(list) {
  const txt = v => String(v == null || v === '' ? 'Not set' : v);
  return (Array.isArray(list) ? list : []).map(r => ({
    dept: txt(r.dept), person: txt(r.person), product: txt(r.product), colour: txt(r.colour), day: String(r.day || ''),
    pieces: +r.pieces || 0, rejected: +r.rejected || 0, waste: r.waste === null || r.waste === undefined ? null : +r.waste,
  }));
}

/** Marks each row whose person, on that day, worked on this one product + colour only. Returns new rows. */
function labpeMarkSingleDays(rows) {
  const kinds = new Map();
  rows.forEach(r => {
    const k = r.dept + '|' + r.person + '|' + r.day;
    if (!kinds.has(k)) kinds.set(k, new Set());
    if (r.pieces > 0) kinds.get(k).add(r.product + '|' + r.colour);
  });
  return rows.map(r => Object.assign({}, r, { singleDay: kinds.get(r.dept + '|' + r.person + '|' + r.day).size === 1 }));
}

/** Pieces per person-day for a group of rows (several products on one day add up). */
function labpeDayTotals(rows) {
  const days = new Map();
  rows.forEach(r => { const k = r.person + '|' + r.day; days.set(k, (days.get(k) || 0) + r.pieces); });
  return [...days.values()].filter(q => q > 0);
}

function labpeFigures(rows) {
  const pieces = rows.reduce((s, r) => s + r.pieces, 0), rejected = rows.reduce((s, r) => s + r.rejected, 0);
  const perDay = labpeDayTotals(rows);
  const stitch = rows.filter(r => r.dept === 'Stitching');
  const single = labpeDayTotals(stitch.filter(r => r.singleDay));
  const minutes = q => (q ? Math.round(LABPE_WORK_MINUTES / q * 10) / 10 : null);
  const usualDay = labpPct(single, 0.5), bestDay = labpPct(single, 0.75);
  const qc = rows.every(r => r.dept === 'QC');
  const rejectBase = qc ? pieces : pieces + rejected;
  const wasted = rows.filter(r => r.waste !== null);
  return {
    days: new Set(rows.filter(r => r.pieces > 0).map(r => r.person + '|' + r.day)).size, pieces, rejected,
    usualPerDay: labpPct(perDay, 0.5), bestPerDay: labpPct(perDay, 0.75),
    minUsual: stitch.length ? minutes(usualDay) : null, minIdeal: stitch.length ? minutes(bestDay) : null,
    rejectPct: rejectBase ? Math.round(rejected * 1000 / rejectBase) / 10 : null,
    waste: wasted.length ? Math.round(wasted.reduce((s, r) => s + r.waste, 0) * 10) / 10 : null,
  };
}

function labpeTable(rows) {
  const head = '<thead><tr>' + ['Department / person / product / colour', 'Days', 'Pieces', 'Pieces/day', 'Best/day', 'Min/piece', 'Ideal min', 'Reject %', 'Waste']
    .map((h, i) => `<th${i === 0 ? ' class="frz"' : ' class="num"'}>${h}</th>`).join('') + '</tr></thead><tbody>';
  if (!rows.length) return head + `<tr><td colspan="9" class="muted">No work entered between ${esc(LBR.from)} and ${esc(LBR.to)}.</td></tr></tbody>`;
  return head + labpeLevelRows(rows, 0, '') + '</tbody>';
}

function labpeLevelRows(rows, depth, parentKey) {
  const field = LABPE_LEVELS[depth];
  return labpGroup(rows, field).map(([name, list]) => {
    const key = parentKey + '|' + name;
    const last = depth === LABPE_LEVELS.length - 1;
    const open = !last && LABPE.open.has(key);
    const f = labpeFigures(list), fig = v => (v === null ? '—' : nf(v));
    const mark = last ? '' : (open ? '▾ ' : '▸ ');
    return `<tr${last ? '' : ` class="labpe-row" data-labpe="${esc(key)}" style="cursor:pointer${depth === 0 ? ';font-weight:700' : ''}"`}>
      <td class="frz" style="padding-left:${8 + depth * 18}px">${mark}${esc(name)}</td>
      <td class="num">${nf(f.days)}</td><td class="num">${nf(Math.round(f.pieces))}</td>
      <td class="num" style="font-weight:700">${fig(f.usualPerDay)}</td><td class="num">${fig(f.bestPerDay)}</td>
      <td class="num">${fig(f.minUsual)}</td><td class="num">${fig(f.minIdeal)}</td>
      <td class="num"${f.rejectPct > 2 ? ' style="color:var(--bad)"' : ''}>${fig(f.rejectPct)}</td><td class="num">${fig(f.waste)}</td></tr>`
      + (open ? labpeLevelRows(list, depth + 1, key) : '');
  }).join('');
}

function labpeShowError() {
  $(LAB_BODY).innerHTML = `<tbody><tr><td class="bad">Could not load Labour · people: ${esc(LABPE.error)}
    <button type="button" id="labpeRetry" style="margin-left:8px">Try again</button></td></tr></tbody>`;
}

/** Click on the table while the people view is showing (passed on by reports/labour-page.js). */
function labpeClick(e) {
  if (e.target.closest('#labpeRetry')) { LABPE.error = ''; LABPE.rows = null; return labpeRender(); }
  const row = e.target.closest('tr.labpe-row');
  if (!row) return;
  const key = row.getAttribute('data-labpe');
  if (LABPE.open.has(key)) LABPE.open.delete(key); else LABPE.open.add(key);
  labpeRender();
}
