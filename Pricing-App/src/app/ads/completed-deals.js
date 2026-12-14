/* ================= ADS · COMPLETED DEALS: the Deal Calendar's "Completed" list =================
 * Screens: Deal Calendar in its Completed mode (D_MODE === 'done'; ads/hda.js calls renderDone when the calendar
 * redraws): the "how far back" picker (dDoneWeeks), the summary card (dDoneKpis) and the table (dDoneTable). The
 * brand picker (dBrand) and the text filter (dFilter) are the calendar's own. The calendar's Export (hda.js) also
 * uses dDoneRows.
 * Does: lists every planned deal whose run has ENDED (span.end before today), straight from D_PLAN — nothing is
 * stored here. dBrandOf maps parent ASIN → brand (Listing Health first, the latest BSR snapshot second) so the
 * brand filter can work on a plan that only knows its parent; dDoneRows applies the window, brand and text
 * filters and sorts most recently finished first; renderDoneKpis draws the summary card; renderDone the table
 * (the 400 most recent rows), and a click on a row opens the same deal box as the planner (dPlanOpen).
 * Main functions: dBrandOf, dDoneRows, renderDoneKpis, renderDone, and the dDoneTable click and dDoneWeeks
 * change handlers. */

/* ---------- completed deals ============================================================
 *
 * Nothing here is a new store. Every plan ever typed is ALREADY in `D_PLAN`, keyed by the week it
 * starts in, and `saveDeals` has always written the whole map — so no history was ever lost. What
 * was missing is a way to SEE it: `dPlanWeeks()` starts at the current week, so the moment a deal's
 * week passes it falls off the left edge of the grid, out of the KPIs and out of the export.
 *
 * "Completed" means the run has ENDED — span.end is before today. A deal that started last month
 * and is still live is deliberately NOT here; it is still on the planner, where it belongs.
 */

/** parent ASIN → brand, from Listing Health first and the latest BSR snapshot second. */
// Build the parent ASIN → brand map; the first brand that knows a parent wins.
function dBrandOf() {
  const m = new Map();
  myBrands().forEach(b => {
    // --- Listing Health rows ---
    (HEALTH[b]?.rows || []).forEach(r => {
      const p = String(r.parent || r.asin || '').trim().toUpperCase();
      if (p && !m.has(p)) m.set(p, b);
    });
    // --- the latest BSR snapshot ---
    const weeks = Object.keys(BSR[b] || {}).sort();
    Object.keys((BSR[b] || {})[weeks[weeks.length - 1]] || {}).forEach(p => {
      const k = String(p).trim().toUpperCase();
      if (k && !m.has(k)) m.set(k, b);
    });
  });
  return m;
}

// Every finished deal from D_PLAN that passes the window, brand and text filters, most recently finished first.
function dDoneRows() {
  // --- the filters ---
  const today = sdToday();
  const brand = $('dBrand').value, q = $('dFilter').value.trim().toLowerCase();
  const back = Number($('dDoneWeeks').value) || 0;          // 0 = no cut-off, show everything
  const from = back ? sdShift(dSunday(Date.now()), -back * 7) : '';
  const bmap = dBrandOf();
  const hit = q ? dAsinMatch(q) : null;                      // an ASIN typed: also the parent of that ASIN (3 Dec 2026)
  // --- walk every plan ---
  const out = [];
  Object.entries(D_PLAN).forEach(([k, p]) => {
    if (!p || !p.t) return;
    // Parent ASINs contain no "|", but split from the RIGHT anyway so the week is always the tail.
    const i = k.lastIndexOf('|');
    if (i < 0) return;
    const parent = k.slice(0, i), week = k.slice(i + 1);
    const span = dPlanSpan(week, p);
    if (span.end >= today) return;                          // still running, or yet to start
    if (from && span.end < from) return;
    // A parent that has since left the catalogue has no brand. It is kept under "Both brands" —
    // the deal was still run — but a brand filter cannot honestly claim it.
    const b = bmap.get(parent) || '';
    if (brand !== 'ALL' && b !== brand) return;
    const name = (b && parentName(b, parent, '')) || '';
    if (q && !(parent + ' ' + name).toLowerCase().includes(q) && !(hit && hit(parent))) return;
    out.push({ key: k, parent, week, brand: b, name, p, span });
  });
  // --- sort ---
  // Most recently finished first — that is what somebody looking back wants at the top.
  out.sort((a, b2) => b2.span.end.localeCompare(a.span.end) || a.parent.localeCompare(b2.parent));
  return out;
}

// Draw the summary card (dDoneKpis): deals finished, parents, days of discount, average discount, and one
// tile per deal type, all from the rows the table shows.
function renderDoneKpis(rows) {
  // --- add up ---
  const nf = v => Math.round(v || 0).toLocaleString('en-US');
  const byType = {};
  const parents = new Set();
  let discSum = 0, discN = 0;
  rows.forEach(r => {
    byType[r.p.t] = (byType[r.p.t] || 0) + 1;
    parents.add(r.parent);
    if (r.p.v) {
      discSum += Number(r.p.v);
      discN++;
    }
  });
  const days = rows.reduce((s, r) => s + r.span.days, 0);
  // --- the card ---
  const tile = (label, val, colour) =>
    `<div class="metric"><div class="v"${colour ? ` style="color:${colour}"` : ''}>${val}</div><div class="l">${label}</div></div>`;
  const window = Number($('dDoneWeeks').value) ? `last ${$('dDoneWeeks').value} weeks` : 'everything ever run';
  $('dDoneKpis').innerHTML = `<div class="kpi" style="flex-basis:100%">
    <div class="kpihead"><span class="kpiname">Completed deals — ${window}</span>
      <span class="kpiwhen">${rows.length ? rows[0].span.end + ' back to ' + rows[rows.length - 1].span.end : 'nothing finished yet'}</span></div>
    <div class="metrics">
      ${tile('Deals finished', nf(rows.length))}
      ${tile('Parents involved', nf(parents.size))}
      ${tile('Days of discount', nf(days))}
      ${tile('Average discount', discN ? Math.round(discSum / discN) + '%' : '—')}
      ${tile('PED', nf(byType.PED || 0), 'var(--brand-ink)')}
      ${tile('COUPON', nf(byType.COUPON || 0), 'var(--accent-ink)')}
      ${tile('DEAL', nf((byType.DEAL || 0) + (byType['BEST DEAL'] || 0) + (byType.LIGHTNING || 0)), 'var(--act-ink)')}
      ${tile('Price disc.', nf(byType['PRICE DISC'] || 0), 'var(--violet-ink)')}
    </div></div>`;
}

// Draw the Completed view: the summary card, then the table of the 400 most recent finished deals.
function renderDone() {
  const esc = s => String(s == null ? '' : s)
    .replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  // --- rows and the card ---
  const rows = dDoneRows();
  renderDoneKpis(rows);
  // --- build table ---
  const head = '<thead><tr><th>Ran</th><th class="num">Days</th><th>Parent ASIN</th><th>Image</th>'
    + '<th>Product</th><th>Brand</th><th>Type</th><th class="num">Disc %</th><th>Run by</th></tr></thead>';
  const body = rows.slice(0, 400).map(r => {
    const [bg, fg] = (D_PLAN_COLOUR[r.p.t] || '#f1f5f9|#334155').split('|');
    const img = D_IMG[r.parent];
    return `<tr data-dd="${esc(r.key)}" style="cursor:pointer" title="Click to open this deal — the same box as the planner, so a wrong entry can still be corrected.">`
      + `<td style="white-space:nowrap">${esc(r.span.start)} → ${esc(r.span.end)}</td>`
      + `<td class="num">${r.span.days}</td>`
      + `<td style="font-family:ui-monospace,monospace">${pkAsinLink(r.parent)}</td>`
      + `<td style="padding:2px 6px">${img
          ? `<img src="${esc(dThumb(img))}" loading="lazy" decoding="async" style="width:30px;height:30px;object-fit:cover;border-radius:5px;background:var(--hover)" alt="">`
          : '<span class="muted" style="font-size:11px">—</span>'}</td>`
      + `<td title="${esc(r.name)}">${esc(String(r.name).slice(0, 40)) || '<span class="muted">—</span>'}</td>`
      + `<td>${r.brand ? esc(BRAND_NAME[r.brand] || r.brand) : '<span class="muted">—</span>'}</td>`
      + `<td><span style="background:${bg};color:${fg};font-weight:700;font-size:11.5px;padding:2px 7px;border-radius:5px">${esc(r.p.t)}</span></td>`
      + `<td class="num">${r.p.v ? r.p.v + '%' : '<span class="muted">—</span>'}</td>`
      + `<td>${r.p.by ? esc(r.p.by) : '<span class="muted">nobody recorded</span>'}</td></tr>`;
  }).join('');
  $('dDoneTable').innerHTML = head + '<tbody>' + (body
    || '<tr><td colspan="9" class="muted" style="padding:14px">Nothing has finished in this window yet. '
    + 'Plans are kept forever — widen the range, or clear the brand and text filters.</td></tr>')
    + '</tbody>';
  // --- the message line ---
  dMsg(rows.length > 400
    ? `${rows.length} finished deal(s) · showing the 400 most recent · Export covers all of them.`
    : `${rows.length} finished deal(s) · click a row to open it.`);
  if (typeof pkTableKit === 'function') pkTableKit('dDoneTable', { page: 'deals-done', picker: 'dDoneCols' });   // Stage 6: the table's frame
}

// A click on a row opens that deal in the planner's deal box.
$('dDoneTable').addEventListener('click', e => {
  if (e.target.closest('a')) return;                         // the parent ASIN's link opens Amazon, not the deal box
  const tr = e.target.closest('[data-dd]');
  if (!tr) return;
  dPlanOpen(tr.dataset.dd);
});
// Changing "how far back" redraws the list.
$('dDoneWeeks').addEventListener('change', renderDone);
