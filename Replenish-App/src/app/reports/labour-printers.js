/* ==== LABOUR · PRINTERS TAB · printer → running/cut → fabric → colour (Ravi, 7 Dec 2026) ====
 * Reports & analysis → Labour → Printers (page shell: reports/labour-page.js). Asked: what each printer prints (running or cut piece, fabric, colour,
 * product), when it delivered against the order and the due date, when our side took it in and who, so the
 * printer's speed can be seen. Rows come from the database door core.labour_printer_deliveries (one row per
 * delivery; supabase/labour_making_time.sql). Reads and retries through labAsk (reports/labour-time.js).
 *
 * Figures on every level:
 *   Days to deliver = delivery date − order date: usual (median) and ideal (fastest 25 %).
 *   Late %          = deliveries after the line's due date ÷ deliveries that have a due date.
 *   Days to take in = our acceptance date − delivery date (median).
 * Running lines are in metres, cut lines in pieces: the quantity column says which.
 * Errors: same as Labour & making time — a failed read shows the reason and Try again, never an empty table.
 */
const LABP_LEVELS = ['printer', 'kind', 'fabric', 'colour'];
const LABP = { rows: null, busy: false, error: '', open: new Set() };

function labpRender() {
  if (LABP.busy) return ptEmpty(LAB_BODY, 'Loading printer deliveries…');
  if (LABP.error) return labpShowError();
  if (LABP.rows === null) { labpLoad(); return ptEmpty(LAB_BODY, 'Loading printer deliveries…'); }
  $(LAB_BODY).innerHTML = labpTable(LABP.rows);
}

async function labpLoad() {
  LABP.busy = true; LABP.error = '';
  const asked = labRangeKey();
  try { const rows = labpClean(await labAsk('labour_printer_deliveries', labRange())); if (asked === labRangeKey()) LABP.rows = rows; }
  catch (e) { LABP.error = String((e && e.message) || e); console.warn('Labour · printers: could not load', e); }
  LABP.busy = false;
  lbrDraw();
}

/** Database rows → plain delivery rows. Dates stay YYYY-MM-DD text; a missing date or number stays null. */
function labpClean(list) {
  const txt = v => String(v == null || v === '' ? 'Not set' : v);
  const num = v => (v === null || v === undefined || v === '' ? null : +v);
  return (Array.isArray(list) ? list : []).map(r => ({
    printer: txt(r.printer), kind: txt(r.kind), fabric: txt(r.fabric), colour: txt(r.colour), product: txt(r.product),
    orderDate: r.order_date || null, due: r.due || null, deliveredOn: r.delivered_on || null, delivered: num(r.delivered) || 0,
    acceptedOn: r.accepted_on || null, accepted: num(r.accepted), receiver: r.receiver ? String(r.receiver) : '',
  }));
}

/** Whole days between two YYYY-MM-DD dates (b − a); null when either is missing. */
function labpDays(a, b) {
  if (!a || !b) return null;
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

/** The value a share p of the way through the sorted list (0.5 = median), between neighbours like the database. */
function labpPct(values, p) {
  const v = values.filter(x => x !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (v.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return Math.round((v[lo] + (v[hi] - v[lo]) * (i - lo)) * 10) / 10;
}

/** The figures for one group of deliveries. */
function labpFigures(rows) {
  const toDeliver = rows.map(r => labpDays(r.orderDate, r.deliveredOn));
  const withDue = rows.filter(r => r.due && r.deliveredOn);
  const taken = rows.filter(r => r.acceptedOn);
  return {
    deliveries: rows.length, qty: rows.reduce((s, r) => s + r.delivered, 0),
    usual: labpPct(toDeliver, 0.5), ideal: labpPct(toDeliver, 0.25),
    latePct: withDue.length ? Math.round(withDue.filter(r => r.deliveredOn > r.due).length * 100 / withDue.length) : null,
    takenPct: rows.length ? Math.round(taken.length * 100 / rows.length) : null,
    daysToTake: labpPct(taken.map(r => labpDays(r.deliveredOn, r.acceptedOn)), 0.5),
  };
}

/** Rows split by one field, biggest group first. */
function labpGroup(rows, field) {
  const groups = new Map();
  rows.forEach(r => { if (!groups.has(r[field])) groups.set(r[field], []); groups.get(r[field]).push(r); });
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

function labpTable(rows) {
  const head = '<thead><tr>' + ['Printer / running-cut / fabric / colour', 'Deliveries', 'Qty (pcs or m)', 'Days to deliver', 'Ideal', 'Late %', 'Taken in %', 'Days to take in']
    .map((h, i) => `<th${i === 0 ? ' class="frz"' : ' class="num"'}>${h}</th>`).join('') + '</tr></thead><tbody>';
  if (!rows.length) return head + `<tr><td colspan="8" class="muted">No printer deliveries on deliveries between ${esc(LBR.from)} and ${esc(LBR.to)}.</td></tr></tbody>`;
  return head + labpLevelRows(rows, 0, '') + '</tbody>' + labpReceivers(rows);
}

/** One level of the tree; an opened row shows the next level under it. */
function labpLevelRows(rows, depth, parentKey) {
  const field = LABP_LEVELS[depth];
  return labpGroup(rows, field).map(([name, list]) => {
    const key = parentKey + '|' + name;
    const last = depth === LABP_LEVELS.length - 1;
    const open = !last && LABP.open.has(key);
    const f = labpFigures(list), fig = v => (v === null ? '—' : nf(v));
    const mark = last ? '' : (open ? '▾ ' : '▸ ');
    return `<tr${last ? '' : ` class="labp-row" data-labp="${esc(key)}" style="cursor:pointer${depth === 0 ? ';font-weight:700' : ''}"`}>
      <td class="frz" style="padding-left:${8 + depth * 18}px">${mark}${esc(name)}</td>
      <td class="num">${nf(f.deliveries)}</td><td class="num">${nf(Math.round(f.qty))}</td>
      <td class="num" style="font-weight:700">${fig(f.usual)}</td><td class="num">${fig(f.ideal)}</td>
      <td class="num"${f.latePct > 50 ? ' style="color:var(--bad)"' : ''}>${fig(f.latePct)}</td>
      <td class="num">${fig(f.takenPct)}</td><td class="num">${fig(f.daysToTake)}</td></tr>`
      + (open ? labpLevelRows(list, depth + 1, key) : '');
  }).join('');
}

/** Who on our side takes the printers' goods in, and how quickly. */
function labpReceivers(rows) {
  const taken = rows.filter(r => r.acceptedOn && r.receiver);
  if (!taken.length) return '';
  return '<tbody><tr><td colspan="8" style="font-weight:700;padding-top:14px">Taken in by (our side)</td></tr>'
    + labpGroup(taken, 'receiver').map(([who, list]) => {
      const f = labpFigures(list);
      return `<tr><td class="frz" style="padding-left:26px">${esc(who)}</td><td class="num">${nf(f.deliveries)}</td>
        <td class="num">${nf(Math.round(list.reduce((s, r) => s + (r.accepted || 0), 0)))}</td><td colspan="4"></td>
        <td class="num">${f.daysToTake === null ? '—' : nf(f.daysToTake)}</td></tr>`;
    }).join('') + '</tbody>';
}

function labpShowError() {
  $(LAB_BODY).innerHTML = `<tbody><tr><td class="bad">Could not load Labour · printers: ${esc(LABP.error)}
    <button type="button" id="labpRetry" style="margin-left:8px">Try again</button></td></tr></tbody>`;
}

/** Click on the table while the printer view is showing (passed on by reports/labour-page.js). */
function labpClick(e) {
  if (e.target.closest('#labpRetry')) { LABP.error = ''; LABP.rows = null; return labpRender(); }
  const row = e.target.closest('tr.labp-row');
  if (!row) return;
  const key = row.getAttribute('data-labp');
  if (LABP.open.has(key)) LABP.open.delete(key); else LABP.open.add(key);
  labpRender();
}
