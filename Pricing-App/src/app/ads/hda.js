/* ================= ADS · HDA: high discounted ASINs, the calendar's mode switch and its Export =================
 * Screens: Deal Calendar in HDA mode (D_MODE 'hda'): the threshold picker (dHdaMin), + Add ASIN (dHdaAdd), Import
 * (dHdaImp), the summary card (dHdaKpis) and the table (dHdaTable); the record box (hdaModal: hdaAsin, hdaType,
 * hdaVal, hdaStart, hdaEnd, hdaBy, hdaNote, hdaSave, hdaDelete, hdaCancel) and the import box (hdaImpModal:
 * hdaImpTemplate, hdaImpPick, hdaImpFile, hdaImpPrev, hdaImpErr, hdaImpSave). Also, for the whole calendar: the
 * four mode buttons (dModePlan, dModeEvents, dModeDone, dModeHda → dSetMode), renderDealsAny — the one redraw every
 * mode goes through — the brand, plan-filter and text-filter events, and Export (dExport), one CSV per mode.
 * Does: D_HDA (declared in ads/deal-calendar.js) holds heavy discounts typed by hand against the child ASIN that
 * carried them; dHdaRows lists them together with every Planner deal at or over D_HDA_MIN (the threshold), names
 * the overlaps, filters and sorts; renderHdaKpis and renderHda draw the card and the table. hdaOpen, hdaSave and
 * hdaDelete edit one record. The import reads a CSV by column name (HDA_IMP_COLS, HDA_TYPES), settles numeric
 * dates once for the whole file (hdaDateParts, hdaDateOrder, hdaIso), previews, then ADDS — the same ASIN + type +
 * dates updates the record it matches (hdaKeyOf).
 * Main functions: dAsinIndex, dHdaStatus, dHdaDays, dHdaRows, renderHdaKpis, renderHda, hdaErr, hdaWhoNote,
 * hdaSpanNote, hdaOpen, hdaSave, hdaDelete, hdaDateParts, hdaDateOrder, hdaIso, hdaKeyOf, dSetMode,
 * renderDealsAny, and the record-box, import and Export handlers. */

/* ---------- HDA — high discounted ASINs ================================================
 *
 * Two kinds of row, labelled apart on every line and never merged:
 *
 *   TYPED HERE — a heavy discount that was set up in Seller Central and recorded by hand, against
 *   the CHILD ASIN that actually carried it. Amazon publishes no export for coupons, Prime
 *   Exclusive Discounts or deals, so nothing else in this app can know these ever happened.
 *
 *   FROM THE PLANNER — a plan already on the Planner whose discount reaches the threshold. Those
 *   are PARENT-level, because a parent × week grid is all the planner can hold. The table says
 *   "whole parent" on those rows rather than presenting a parent as the discounted ASIN.
 *
 * The threshold decides ONLY which planner deals are pulled in. A row typed here is always shown,
 * whatever its size: a record that disappears because somebody moved a dropdown is worse than no
 * record at all.
 */

/** child ASIN → { brand, parent, title, sku }, from the Listing Health snapshot. */
// Build the child ASIN → { brand, parent, title } map over both brands; a listing with no parent is its own.
function dAsinIndex() {
  const m = new Map();
  myBrands().forEach(b => (HEALTH[b]?.rows || []).forEach(r => {
    const a = String(r.asin || '').trim().toUpperCase();
    if (!D_ASIN_RE.test(a) || m.has(a)) return;
    const p = String(r.parent || '').trim().toUpperCase();
    // A standalone listing is its own parent — that is what the rest of the calendar assumes too.
    m.set(a, { brand: b, parent: D_ASIN_RE.test(p) ? p : a, title: r.title || '', sku: r.sku || '' });
  }));
  return m;
}

/** Where a run sits relative to today. A finished deal and one still live are not the same fact. */
// 'Finished', 'Upcoming' or 'Running' for a start and end date (yyyy-MM-dd), against the marketplace's today.
function dHdaStatus(start, end) {
  const t = sdToday();
  return end < t ? 'Finished' : (start > t ? 'Upcoming' : 'Running');
}

// Days from s to e inclusive, never less than 1.
const dHdaDays = (s, e) =>
  Math.max(1, Math.round((new Date(e + 'T00:00:00Z') - new Date(s + 'T00:00:00Z')) / 86400000) + 1);

// Every HDA row: the typed records plus the planner deals at or over the threshold, filtered and sorted.
function dHdaRows() {
  // --- the filters and the lookups ---
  const brand = $('dBrand').value, q = $('dFilter').value.trim().toLowerCase();
  const idx = dAsinIndex(), bmap = dBrandOf();
  const out = [];

  // --- typed records ---
  D_HDA.forEach(h => {
    if (!h || !h.asin || !h.s || !h.e) return;
    const info = idx.get(h.asin) || {};
    // The brand and parent stored on the record win: the ASIN may since have left the snapshot, and
    // the deal was still run on it. The index only fills in what was never stored.
    const b = h.brand || info.brand || '';
    const parent = h.parent || info.parent || '';
    const name = info.title || (b && parent ? parentName(b, parent, '') : '') || '';
    out.push({
      src: 'typed', id: h.id, asin: h.asin, sku: info.sku || '', parent, brand: b, name,
      t: h.t || 'PED', v: Number(h.v) || 0, start: h.s, end: h.e, by: h.by || '', note: h.note || '',
      known: !!info.brand
    });
  });

  // --- planner deals at or over the threshold ---
  if (D_HDA_MIN >= 0) {
    Object.entries(D_PLAN).forEach(([k, p]) => {
      if (!p || !p.t) return;
      // A plan with no percentage typed is not evidence of a discount, let alone a heavy one.
      const v = Number(p.v) || 0;
      if (v <= 0 || v < D_HDA_MIN) return;
      const i = k.lastIndexOf('|');
      if (i < 0) return;
      const parent = k.slice(0, i), week = k.slice(i + 1);
      const span = dPlanSpan(week, p);
      const b = bmap.get(parent) || '';
      out.push({
        src: 'plan', key: k, asin: '', parent, brand: b,
        name: (b && parentName(b, parent, '')) || '', t: p.t, v, start: span.start, end: span.end,
        by: p.by || '', note: '', known: true
      });
    });
  }

  // --- name the overlaps between the two ---
  // A typed row and a planner row can be the same discount entered twice. Neither is dropped —
  // which one is the truth is not something this screen can know — but the overlap is named.
  const planned = out.filter(r => r.src === 'plan');
  out.forEach(r => {
    if (r.src !== 'typed') return;
    // An ASIN that is no longer in the snapshot has no parent to compare against, so it is false —
    // not "unknown". Leaving the field off entirely put an undefined into the row and the export.
    r.alsoPlanned = !!r.parent
      && planned.some(p => p.parent === r.parent && p.start <= r.end && r.start <= p.end);
  });

  // --- filter and sort ---
  let rows = out;
  if (brand !== 'ALL') rows = rows.filter(r => r.brand === brand);
  // An ASIN typed (3 Dec 2026): also the Planner's rows of its parent.
  const hit = q ? dAsinMatch(q) : null;
  if (q) rows = rows.filter(r => (r.asin + ' ' + r.parent + ' ' + r.name).toLowerCase().includes(q) || (!!hit && hit(r.parent, r.asin)));
  // Most recent first, by the day the run ended.
  rows.sort((a, b) => b.end.localeCompare(a.end)
    || String(a.asin || a.parent).localeCompare(String(b.asin || b.parent)));
  return rows;
}

// Draw the summary card (dHdaKpis): records, ASINs, days, average and deepest discount, running now, typed vs planner.
function renderHdaKpis(rows) {
  // --- add up ---
  const nf = v => Math.round(v || 0).toLocaleString('en-US');
  const asins = new Set(rows.map(r => r.asin || r.parent).filter(Boolean));
  const typed = rows.filter(r => r.src === 'typed').length;
  const live = rows.filter(r => dHdaStatus(r.start, r.end) === 'Running').length;
  const days = rows.reduce((s, r) => s + dHdaDays(r.start, r.end), 0);
  const discs = rows.map(r => r.v).filter(v => v > 0);
  const avg = discs.length ? Math.round(discs.reduce((a, b) => a + b, 0) / discs.length) : 0;
  const deepest = discs.length ? Math.max(...discs) : 0;
  // --- the card ---
  const tile = (label, val, colour) =>
    `<div class="metric"><div class="v"${colour ? ` style="color:${colour}"` : ''}>${val}</div><div class="l">${label}</div></div>`;
  const rule = D_HDA_MIN < 0 ? 'typed records only'
    : (D_HDA_MIN ? `typed records + every plan at ${D_HDA_MIN}% or more` : 'typed records + every plan with a discount');
  $('dHdaKpis').innerHTML = `<div class="kpi" style="flex-basis:100%">
    <div class="kpihead"><span class="kpiname">High discounted ASINs</span>
      <span class="kpiwhen">${rule}</span></div>
    <div class="metrics">
      ${tile('Records', nf(rows.length))}
      ${tile('ASINs / parents', nf(asins.size))}
      ${tile('Days of discount', nf(days))}
      ${tile('Average discount', avg ? avg + '%' : '—')}
      ${tile('Deepest', deepest ? deepest + '%' : '—', deepest >= 50 ? 'var(--bad-ink)' : '')}
      ${tile('Running now', nf(live), live ? 'var(--accent-ink)' : '')}
      ${tile('Typed here', nf(typed))}
      ${tile('From planner', nf(rows.length - typed))}
    </div></div>`;
}

// Draw the HDA view: the threshold dropdown, the card, and the table of the 400 most recent records.
function renderHda() {
  const esc = s => String(s == null ? '' : s)
    .replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  // --- the threshold dropdown ---
  // A threshold saved before these options existed must not leave the dropdown blank.
  const sel = $('dHdaMin');
  if (![...sel.options].some(o => Number(o.value) === D_HDA_MIN)) {
    sel.insertAdjacentHTML('beforeend', `<option value="${D_HDA_MIN}">Planner: ${D_HDA_MIN}% and above</option>`);
  }
  sel.value = String(D_HDA_MIN);

  // --- rows and the card ---
  const rows = dHdaRows();
  renderHdaKpis(rows);
  // --- build table ---
  const head = '<thead><tr><th>Ran</th><th class="num">Days</th><th>Status</th><th>ASIN</th><th>Image</th>'
    + '<th>Product</th><th>Brand</th><th>Type</th><th class="num">Disc %</th><th>Where from</th>'
    + '<th>Run by</th><th>Note</th></tr></thead>';
  const body = rows.slice(0, 400).map(r => {
    const [bg, fg] = (D_PLAN_COLOUR[r.t] || '#f1f5f9|#334155').split('|');
    const img = D_IMG[r.parent];
    const st = dHdaStatus(r.start, r.end);
    const stCol = st === 'Running' ? '#166534' : (st === 'Upcoming' ? '#92400e' : '');
    const attr = r.src === 'typed' ? `data-hda="${esc(r.id)}"` : `data-hdaplan="${esc(r.key)}"`;
    const tip = r.src === 'typed'
      ? 'Typed here. Click to edit or delete it.'
      : 'Comes from the Planner — click to open it there. It covers the whole parent, not one child.';
    return `<tr ${attr} style="cursor:pointer" title="${esc(tip)}">`
      + `<td style="white-space:nowrap">${esc(r.start)} → ${esc(r.end)}</td>`
      + `<td class="num">${dHdaDays(r.start, r.end)}</td>`
      + `<td${stCol ? ` style="color:${stCol};font-weight:600"` : ''}>${st}</td>`
      + `<td style="font-family:ui-monospace,monospace">${r.asin
          ? pkAsinLink(r.asin) + (r.parent && r.parent !== r.asin ? ' <span class="muted" style="font-family:inherit;font-size:11px">· parent</span> ' + pkAsinLink(r.parent) : '') + (r.known ? '' : ' <span class="muted" style="font-family:inherit;font-size:11px" title="This ASIN is not in the Listing Health snapshot — it may have been removed, or belong to a brand you cannot see. The record is kept either way.">not in snapshot</span>')
          : `<span class="muted" style="font-size:11px">whole parent</span><br>${pkAsinLink(r.parent)}`}</td>`
      + `<td style="padding:2px 6px">${img
          ? `<img src="${esc(dThumb(img))}" loading="lazy" decoding="async" style="width:30px;height:30px;object-fit:cover;border-radius:5px;background:var(--hover)" alt="">`
          : '<span class="muted" style="font-size:11px">—</span>'}</td>`
      + `<td title="${esc(r.name)}">${esc(String(r.name).slice(0, 34)) || '<span class="muted">—</span>'}</td>`
      + `<td>${r.brand ? esc(BRAND_NAME[r.brand] || r.brand) : '<span class="muted">—</span>'}</td>`
      + `<td><span style="background:${bg};color:${fg};font-weight:700;font-size:11.5px;padding:2px 7px;border-radius:5px">${esc(r.t)}</span></td>`
      + `<td class="num"${r.v >= 50 ? ' style="color:var(--bad-ink);font-weight:700"' : ''}>${r.v ? r.v + '%' : '<span class="muted">—</span>'}</td>`
      + `<td style="font-size:11.5px">${r.src === 'typed'
          ? 'Typed here' + (r.alsoPlanned ? ' <span class="muted" title="A planner deal on the same parent overlaps these dates. Both are shown — this screen cannot tell whether it is the same discount entered twice.">· also on planner</span>' : '')
          : '<span class="muted">From planner</span>'}</td>`
      + `<td>${r.by ? esc(r.by) : '<span class="muted">—</span>'}</td>`
      + `<td title="${esc(r.note)}">${esc(String(r.note).slice(0, 40)) || '<span class="muted">—</span>'}</td></tr>`;
  }).join('');
  $('dHdaTable').innerHTML = head + '<tbody>' + (body
    || `<tr><td colspan="12" class="muted" style="padding:14px">Nothing recorded yet. Press <b>+ Add ASIN</b> to record a discount you ran${D_HDA_MIN < 0 ? '' : ', or widen the threshold to pull in what is already on the planner'}.</td></tr>`)
    + '</tbody>';
  // --- the message line ---
  dMsg(rows.length > 400
    ? `${rows.length} record(s) · showing the 400 most recent · Export covers all of them.`
    : `${rows.length} record(s) · click a row to open it.`);
  if (typeof pkTableKit === 'function') pkTableKit('dHdaTable', { page: 'deals-hda', picker: 'dHdaCols' });   // Stage 6: the table's frame
}

/* ---------- the HDA record box ---------- */
// The id of the record open in the box; null for a new one.
let D_HDA_EDIT = null;

// Write the record box's error line.
function hdaErr(t) { $('hdaErr').textContent = t || ''; }

/** Say who the typed ASIN belongs to, as it is typed — so a wrong paste is caught before saving. */
// Write the "who" line under the ASIN box: brand, name and parent from the snapshot, or why there is none.
function hdaWhoNote() {
  const a = $('hdaAsin').value.trim().toUpperCase();
  const el = $('hdaWho');
  if (!a) {
    el.textContent = '';
    return;
  }
  if (!D_ASIN_RE.test(a)) {
    el.textContent = 'An ASIN is 10 letters and digits.';
    return;
  }
  const info = dAsinIndex().get(a);
  if (!info) {
    el.textContent = 'Not in the Listing Health snapshot. It will still be saved — the name and brand will just be blank.';
    return;
  }
  const name = info.title || parentName(info.brand, info.parent, '') || '(no name)';
  el.textContent = `${BRAND_NAME[info.brand] || info.brand} · ${String(name).slice(0, 46)}${info.parent !== a ? ' · parent ' + info.parent : ' · standalone'}`;
}
// Write the span line under the dates: how many days, and whether it is finished, running or upcoming.
function hdaSpanNote() {
  const s = $('hdaStart').value, e = $('hdaEnd').value;
  $('hdaSpan').textContent = (s && e && e >= s)
    ? `${dHdaDays(s, e)} day(s) · ${dHdaStatus(s, e).toLowerCase()}` : '';
}
// Typing an ASIN or a date updates those lines.
['hdaAsin'].forEach(id => $(id).addEventListener('input', hdaWhoNote));
['hdaStart', 'hdaEnd'].forEach(id => $(id).addEventListener('input', hdaSpanNote));

// Open the record box for an existing record (by id) or, with null, for a new one.
function hdaOpen(id) {
  const h = id ? D_HDA.find(x => x && x.id === id) : null;
  D_HDA_EDIT = h ? h.id : null;
  // --- fill the box ---
  $('hdaTitle').textContent = h ? 'High discount — ' + h.asin : 'Record a high discount';
  $('hdaAsin').value = h ? h.asin : '';
  $('hdaType').value = (h && h.t) || 'PED';
  $('hdaVal').value = h ? (h.v || '') : '';
  $('hdaStart').value = h ? h.s : '';
  $('hdaEnd').value = h ? h.e : '';
  $('hdaBy').value = h ? (h.by || '') : '';
  $('hdaNote').value = h ? (h.note || '') : '';
  $('hdaDelete').classList.toggle('hide', !h);
  // --- the "run by" suggestions, then show ---
  // Names already used anywhere on this tab, so the same person is not spelt three ways.
  const names = [...new Set([...D_HDA.map(x => x && x.by), ...Object.values(D_PLAN).map(p => p && p.by)]
    .filter(Boolean))].sort();
  $('hdaByList').innerHTML = names.map(n => `<option value="${String(n).replace(/"/g, '&quot;')}">`).join('');
  hdaErr('');
  hdaWhoNote();
  hdaSpanNote();
  $('hdaModal').classList.remove('hide');
  $('hdaAsin').focus();
}

// Save the record in the box (new or edited) after checking it, then redraw and save the calendar.
async function hdaSave() {
  // --- read and check the box ---
  const asin = $('hdaAsin').value.trim().toUpperCase();
  const s = $('hdaStart').value, e = $('hdaEnd').value;
  const v = Number($('hdaVal').value) || 0;
  if (!D_ASIN_RE.test(asin)) {
    hdaErr('An ASIN is 10 letters and digits — check the one pasted in.');
    return;
  }
  if (!s || !e) {
    hdaErr('Both dates are needed. This records something that already ran.');
    return;
  }
  if (e < s) {
    hdaErr('The end date is before the start date.');
    return;
  }
  if (v < 1 || v > 90) {
    hdaErr('Give the discount as a percentage between 1 and 90.');
    return;
  }
  // --- the record ---
  const info = dAsinIndex().get(asin) || {};
  const rec = {
    id: D_HDA_EDIT || 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    asin, parent: info.parent || '', brand: info.brand || '',
    t: $('hdaType').value, v, s, e,
    by: $('hdaBy').value.trim(), note: $('hdaNote').value.trim(),
    at: sdToday(), byUser: ME.email,
  };
  const i = D_HDA.findIndex(x => x && x.id === rec.id);
  if (i >= 0) D_HDA[i] = { ...D_HDA[i], ...rec };
  else D_HDA.push(rec);
  // --- close, redraw, save ---
  $('hdaModal').classList.add('hide');
  D_HDA_EDIT = null;
  renderDealsAny();
  try {
    await saveDeals(false);
    dMsg('Saved.');
  } catch (err) { dMsg('Could not save: ' + (err.message || err), true); }
}

// Delete the record open in the box, after a confirm; then redraw and save the calendar.
async function hdaDelete() {
  if (!D_HDA_EDIT) return;
  const h = D_HDA.find(x => x && x.id === D_HDA_EDIT);
  if (!confirm(`Delete the ${h ? h.t + ' on ' + h.asin : 'record'}? This is the only copy — Amazon has no export to get it back from.`)) return;
  D_HDA = D_HDA.filter(x => x && x.id !== D_HDA_EDIT);
  $('hdaModal').classList.add('hide');
  D_HDA_EDIT = null;
  renderDealsAny();
  try {
    await saveDeals(false);
    dMsg('Deleted.');
  } catch (err) { dMsg('Could not save: ' + (err.message || err), true); }
}

// The record box's buttons, + Add ASIN, and a click on a table row (a typed record opens here, a planner row in the planner).
$('hdaSave').onclick = hdaSave;
$('hdaDelete').onclick = hdaDelete;
$('hdaCancel').onclick = () => {
  $('hdaModal').classList.add('hide');
  D_HDA_EDIT = null;
};
$('dHdaAdd').onclick = () => hdaOpen(null);
$('dHdaTable').addEventListener('click', e => {
  if (e.target.closest('a')) return;                         // an ASIN's link opens Amazon, not the record box
  const typed = e.target.closest('[data-hda]');
  if (typed) {
    hdaOpen(typed.dataset.hda);
    return;
  }
  const fromPlan = e.target.closest('[data-hdaplan]');
  if (fromPlan) dPlanOpen(fromPlan.dataset.hdaplan);
});
// Changing the threshold redraws and saves it for everyone.
$('dHdaMin').addEventListener('change', async () => {
  D_HDA_MIN = Number($('dHdaMin').value);
  renderHda();
  // Saved, because "high" has to mean the same thing to everyone looking at this tab.
  try {
    await saveDeals(false);
  } catch (err) { dMsg('Could not save the threshold: ' + (err.message || err), true); }
});

/* ---------- importing HDA records from a sheet =========================================
 *
 * ADDS, never replaces. The orders import beside this one replaces its channel because each export
 * is a full picture of that shop; a discount log is not — it is built up over months, and a file is
 * one more page of it. Replacing here would delete last quarter's records because this quarter's
 * sheet does not mention them.
 *
 * Same ASIN + type + start + end is treated as the SAME record and updated, so re-uploading a sheet
 * that has grown by three rows adds three rows, not forty duplicates.
 */
// The columns the import looks for: record key, column title in the template, whether required, other names accepted.
const HDA_IMP_COLS = [
  { k: 'asin', t: 'ASIN', need: true, alias: ['child asin', 'product asin', 'asin1', 'asin '] },
  { k: 't', t: 'Type', need: false, alias: ['deal type', 'discount type', 'promotion', 'promo type'] },
  { k: 'v', t: 'Discount %', need: true, alias: ['discount', 'discount percent', 'disc %', 'disc', 'discount%', '%'] },
  { k: 's', t: 'Started', need: true, alias: ['start', 'start date', 'started on', 'from'] },
  { k: 'e', t: 'Ended', need: true, alias: ['end', 'end date', 'ended on', 'to'] },
  { k: 'by', t: 'Run by', need: false, alias: ['by', 'owner', 'run_by'] },
  { k: 'note', t: 'Note', need: false, alias: ['notes', 'remark', 'remarks', 'comment'] },
];

/** The six types the calendar knows, plus the names people actually write for them. */
const HDA_TYPES = {
  PED: 'PED', 'PRIME EXCLUSIVE DISCOUNT': 'PED', 'PRIME EXCLUSIVE': 'PED', 'PRIME DISCOUNT': 'PED',
  COUPON: 'COUPON', COUPONS: 'COUPON',
  DEAL: 'DEAL', 'DEAL OF THE DAY': 'DEAL', DOTD: 'DEAL',
  'BEST DEAL': 'BEST DEAL', BESTDEAL: 'BEST DEAL',
  LIGHTNING: 'LIGHTNING', 'LIGHTNING DEAL': 'LIGHTNING', LD: 'LIGHTNING',
  'PRICE DISC': 'PRICE DISC', 'PRICE DISCOUNT': 'PRICE DISC', 'SALE PRICE': 'PRICE DISC', 'PRICE DROP': 'PRICE DISC',
};

// Month name (first three letters) → month number, for dates written with a month name.
const HDA_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/**
 * Take a date apart WITHOUT deciding what 01/02/2026 means.
 *
 * Anything with a month NAME, or written the ISO way, is unambiguous and comes back finished. A
 * purely numeric date comes back as its two numbers and is settled later, from the whole column —
 * because guessing day-first or month-first per row is how a sheet ends up with half its deals
 * eleven months out, all of them looking perfectly reasonable.
 */
// Parse one date cell: { kind: 'fixed', y, mo, d } when unambiguous, { kind: 'numeric', a, b, y } when not, else null.
function hdaDateParts(v) {
  const t = String(v == null ? '' : v).trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return { kind: 'fixed', y: +m[1], mo: +m[2], d: +m[3] };
  m = /^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s,]*(\d{4})$/.exec(t);              // 23-Aug-2026, 23 August 2026
  if (m) {
    const mo = HDA_MON[m[2].slice(0, 3).toLowerCase()];
    return mo ? { kind: 'fixed', y: +m[3], mo, d: +m[1] } : null;
  }
  m = /^([A-Za-z]{3,9})[-\s]+(\d{1,2}),?[-\s]+(\d{4})$/.exec(t);            // Aug 23, 2026
  if (m) {
    const mo = HDA_MON[m[1].slice(0, 3).toLowerCase()];
    return mo ? { kind: 'fixed', y: +m[3], mo, d: +m[2] } : null;
  }
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t);                  // 01/02/2026 — not yet decided
  if (m) return { kind: 'numeric', a: +m[1], b: +m[2], y: +m[3] };
  return null;
}

/** Which way round the numeric dates in THIS file are written. Decided once, from all of them. */
// 'dmy', 'mdy', 'ambiguous' (could be either), 'mixed' (contradictory) or 'none' for a file's numeric dates.
function hdaDateOrder(numeric) {
  let dayFirst = false, monthFirst = false;
  numeric.forEach(p => {
    if (p.a > 12) dayFirst = true;
    if (p.b > 12) monthFirst = true;
  });
  if (dayFirst && monthFirst) return 'mixed';
  if (dayFirst) return 'dmy';
  if (monthFirst) return 'mdy';
  return numeric.length ? 'ambiguous' : 'none';
}

/** A real calendar day, or ''. Catches 31 February, which every naive builder accepts as 3 March. */
// yyyy-MM-dd from year, month and day numbers, or '' when they are not a real date between 2000 and 2100.
function hdaIso(y, mo, d) {
  if (!(y >= 2000 && y <= 2100) || !(mo >= 1 && mo <= 12) || !(d >= 1 && d <= 31)) return '';
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) === iso ? iso : '';
}

/** The identity of a record for import: the same discount, on the same ASIN, over the same days. */
// 'asin|type|start|end' of a record.
const hdaKeyOf = r => [r.asin, r.t, r.s, r.e].join('|');

// The records read from the chosen file and shown in the preview, waiting for Import to be pressed.
let HDA_IMP_STAGED = null;

// Import opens the import box, cleared.
$('dHdaImp').onclick = () => {
  HDA_IMP_STAGED = null;
  $('hdaImpPrev').classList.add('hide');
  $('hdaImpErr').classList.add('hide');
  $('hdaImpSave').disabled = true;
  $('hdaImpModal').classList.remove('hide');
};
// Close, a click on the backdrop, and Choose CSV (opens the hidden file picker).
$('hdaImpCancel').onclick = () => $('hdaImpModal').classList.add('hide');
$('hdaImpModal').onclick = e => { if (e.target === $('hdaImpModal')) $('hdaImpModal').classList.add('hide'); };
$('hdaImpPick').onclick = () => $('hdaImpFile').click();

// Download template: the column titles and two example rows as a CSV.
$('hdaImpTemplate').onclick = () => {
  const cell = v => {
    const t = String(v == null ? '' : v);
    return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  // Two examples: one filled in completely, one with only what is required — so it is obvious which
  // columns may be left empty. The dates are written the one way that can never be misread.
  const ex = [
    ['B0CR91CFCJ', 'PED', '40', '2026-07-06', '2026-07-12', 'Ravi', 'Prime Day. BSR 12k → 3k, held two weeks.'],
    ['B0C625C9RP', 'COUPON', '25', '2026-08-03', '2026-08-16', '', ''],
  ];
  const lines = [HDA_IMP_COLS.map(c => c.t).map(cell).join(',')].concat(ex.map(r => r.map(cell).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hda-import-template.csv';
  a.click();
  URL.revokeObjectURL(a.href);
};

// A file was chosen: read it, match the columns by name, settle the date order, check every row, and show the preview.
$('hdaImpFile').onchange = async ev => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const esc = s => String(s == null ? '' : s)
    .replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const err = t => {
    $('hdaImpErr').innerHTML = t;
    $('hdaImpErr').classList.remove('hide');
    $('hdaImpSave').disabled = true;
  };
  $('hdaImpErr').classList.add('hide');
  $('hdaImpPrev').classList.add('hide');
  HDA_IMP_STAGED = null;
  try {
    // --- read the file and match the columns ---
    const rows = dParseCsv(await file.text());
    if (rows.length < 2) {
      err('That file has no rows under its header.');
      return;
    }
    const head = rows[0].map(h => String(h).trim().toLowerCase());

    // BY NAME, never by position — an extra column inserted at the front would otherwise move every
    // value one place across, and the import would look like it worked.
    const at = {};
    HDA_IMP_COLS.forEach(c => {
      let idx = head.indexOf(c.t.toLowerCase());
      if (idx < 0) for (const a of c.alias) {
        const i = head.indexOf(a);
        if (i >= 0) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) at[c.k] = idx;
    });
    const missing = HDA_IMP_COLS.filter(c => c.need && at[c.k] == null).map(c => c.t);
    if (missing.length) {
      err('These columns are required and were not found: <b>' + esc(missing.join(', ')) + '</b>.'
        + ' The file has: ' + esc(head.filter(Boolean).slice(0, 18).join(', '))
        + '. Download the template to see the names it looks for.');
      return;
    }

    const cellOf = (row, k) => (at[k] == null ? '' : String(row[at[k]] == null ? '' : row[at[k]]).trim());
    const body = rows.slice(1).filter(r => r.some(c => String(c || '').trim()));

    // --- settle the date order for the whole file ---
    /* THE DATE QUESTION IS SETTLED ONCE, FOR THE WHOLE FILE, BEFORE A SINGLE ROW IS BUILT.
     * If every numeric date could be read either way, nothing is imported and it says so — an
     * import that silently picks a convention is the one that puts a July deal in a January week. */
    const numeric = [];
    body.forEach(r => ['s', 'e'].forEach(k => {
      const p = hdaDateParts(cellOf(r, k));
      if (p && p.kind === 'numeric') numeric.push(p);
    }));
    const order = hdaDateOrder(numeric);
    if (order === 'ambiguous' || order === 'mixed') {
      err(order === 'mixed'
        ? 'The dates in this file contradict each other — some can only be day-first, others only month-first.'
          + ' Nothing has been imported. Write them as <b>yyyy-mm-dd</b> and try again.'
        : 'The dates are written as numbers only (for example <b>'
          + esc(String(numeric[0].a).padStart(2, '0') + '/' + String(numeric[0].b).padStart(2, '0') + '/' + numeric[0].y)
          + '</b>) and every one of them could be read either way round. Nothing has been imported, because'
          + ' guessing would silently move deals by months. Write the dates as <b>yyyy-mm-dd</b>'
          + ' — in Excel, set the column to Text first, or it will reformat them back.');
      return;
    }
    const toIso = v => {
      const p = hdaDateParts(v);
      if (!p) return '';
      if (p.kind === 'fixed') return hdaIso(p.y, p.mo, p.d);
      return order === 'dmy' ? hdaIso(p.y, p.b, p.a) : hdaIso(p.y, p.a, p.b);
    };

    // --- check every row ---
    const good = [], bad = [];
    let noType = 0;
    body.forEach((r, i) => {
      const line = i + 2;                                   // as numbered in the file, header included
      const asin = cellOf(r, 'asin').toUpperCase();
      const rawT = cellOf(r, 't').toUpperCase().replace(/\s+/g, ' ');
      const s = toIso(cellOf(r, 's')), e = toIso(cellOf(r, 'e'));
      const v = Math.round(Number(cellOf(r, 'v').replace(/[^0-9.\-]/g, '')) || 0);
      if (!D_ASIN_RE.test(asin)) {
        bad.push(`line ${line}: “${cellOf(r, 'asin').slice(0, 14)}” is not an ASIN`);
        return;
      }
      if (rawT && !HDA_TYPES[rawT]) {
        bad.push(`line ${line}: type “${rawT.slice(0, 18)}” is not one this calendar knows`);
        return;
      }
      if (!rawT) noType++;
      if (!s || !e) {
        bad.push(`line ${line}: ${!s ? 'the start' : 'the end'} date could not be read`);
        return;
      }
      if (e < s) {
        bad.push(`line ${line}: it ends before it starts`);
        return;
      }
      if (v < 1 || v > 90) {
        bad.push(`line ${line}: discount “${cellOf(r, 'v').slice(0, 10)}” is not between 1 and 90`);
        return;
      }
      good.push({ asin, t: rawT ? HDA_TYPES[rawT] : 'PED', v, s, e,
        by: cellOf(r, 'by'), note: cellOf(r, 'note') });
    });

    if (!good.length) {
      err('Nothing in that file could be used.<br>' + esc(bad.slice(0, 8).join(' · '))
        + (bad.length > 8 ? ' …' : ''));
      return;
    }

    // --- one record per key, then the preview ---
    // The same discount twice in one file is one record — the later line wins, and it is said out loud.
    const byKey = new Map();
    let dupInFile = 0;
    good.forEach(g => {
      if (byKey.has(hdaKeyOf(g))) dupInFile++;
      byKey.set(hdaKeyOf(g), g);
    });
    const list = [...byKey.values()];
    const have = new Set(D_HDA.map(h => hdaKeyOf({ asin: h.asin, t: h.t, s: h.s, e: h.e })));
    const updating = list.filter(g => have.has(hdaKeyOf(g))).length;
    const idx = dAsinIndex();
    const unknown = list.filter(g => !idx.has(g.asin));

    HDA_IMP_STAGED = list;
    $('hdaImpPrev').classList.remove('hide');
    $('hdaImpPrev').innerHTML =
      `<div><b>${list.length} record(s)</b> ready — ${list.length - updating} new, ${updating} updating one already recorded.</div>`
      + `<div class="muted" style="font-size:12px;margin-top:4px">Matched columns: ${HDA_IMP_COLS.filter(c => at[c.k] != null).map(c => esc(c.t)).join(', ')}.`
      + (order === 'dmy' || order === 'mdy' ? ` Numeric dates read as ${order === 'dmy' ? 'day/month/year' : 'month/day/year'} — the file itself made that unambiguous.` : '')
      + `</div>`
      + (noType ? `<div class="muted" style="font-size:12px;margin-top:4px">${noType} row(s) had no Type and will be recorded as <b>PED</b>.</div>` : '')
      + (dupInFile ? `<div class="muted" style="font-size:12px;margin-top:4px">${dupInFile} row(s) repeat an earlier line in the same file (same ASIN, type and dates) — the last one wins.</div>` : '')
      + (unknown.length ? `<div style="color:var(--bad-ink);font-size:12px;margin-top:4px">${unknown.length} ASIN(s) are not in the Listing Health snapshot (${unknown.slice(0, 3).map(g => esc(g.asin)).join(', ')}${unknown.length > 3 ? '…' : ''}). They will import, but with no name, brand or picture.</div>` : '')
      + (bad.length ? `<div style="color:var(--bad-ink);font-size:12px;margin-top:4px">${bad.length} row(s) will be skipped — ${esc(bad.slice(0, 5).join(' · '))}${bad.length > 5 ? ' …' : ''}</div>` : '')
      + `<div class="muted" style="font-size:12px;margin-top:6px">This ADDS to the ${D_HDA.length} record(s) already kept. Nothing is deleted.</div>`;
    $('hdaImpSave').disabled = false;
  } catch (e2) { err('Could not read that file: ' + esc(e2.message || e2)); }
};

// Import pressed: add the staged records to D_HDA (updating the ones already there), redraw and save.
$('hdaImpSave').onclick = async () => {
  if (!HDA_IMP_STAGED || !HDA_IMP_STAGED.length) return;
  const idx = dAsinIndex();
  let added = 0, updated = 0;
  // --- add or update each record ---
  // The row's position goes into the id: a whole file lands inside one millisecond, so the clock
  // alone would hand several records the same id and the last one would swallow the rest.
  const stamp = Date.now().toString(36);
  HDA_IMP_STAGED.forEach((g, n) => {
    const info = idx.get(g.asin) || {};
    const rec = {
      asin: g.asin, parent: info.parent || '', brand: info.brand || '',
      t: g.t, v: g.v, s: g.s, e: g.e, by: g.by, note: g.note, at: sdToday(), byUser: ME.email };
    const i = D_HDA.findIndex(h => h
      && hdaKeyOf({ asin: h.asin, t: h.t, s: h.s, e: h.e }) === hdaKeyOf(g));
    if (i >= 0) {
      D_HDA[i] = { ...D_HDA[i], ...rec };
      updated++;
    } else {
      D_HDA.push({ id: 'h' + stamp + '-' + n.toString(36), ...rec });
      added++;
    }
  });
  // --- close, redraw, save ---
  HDA_IMP_STAGED = null;
  $('hdaImpModal').classList.add('hide');
  renderDealsAny();
  try {
    await saveDeals(false);
    dMsg(`Imported — ${added} added, ${updated} updated.`);
  } catch (err2) { dMsg('Could not save the import: ' + (err2.message || err2), true); }
};

// Switch the calendar to one of its four modes: the buttons, the cards and the mode-only controls, then redraw.
function dSetMode(m) {
  D_MODE = m;
  // --- the mode buttons ---
  $('dModePlan').classList.toggle('on', m === 'plan');
  $('dModeEvents').classList.toggle('on', m === 'events');
  $('dModeDone').classList.toggle('on', m === 'done');
  $('dModeHda').classList.toggle('on', m === 'hda');
  // --- the cards and the controls that belong to one mode ---
  $('dPlanCard').classList.toggle('hide', m !== 'plan');
  $('dKpis').classList.toggle('hide', m !== 'plan');
  $('dEventsCard').classList.toggle('hide', m !== 'events');
  $('dDoneCard').classList.toggle('hide', m !== 'done');
  $('dHdaCard').classList.toggle('hide', m !== 'hda');
  document.querySelectorAll('#paneDeals .planOnly').forEach(el => el.classList.toggle('hide', m !== 'plan'));
  document.querySelectorAll('#paneDeals .doneOnly').forEach(el => el.classList.toggle('hide', m !== 'done'));
  document.querySelectorAll('#paneDeals .hdaOnly').forEach(el => el.classList.toggle('hide', m !== 'hda'));
  // HDA rows are keyed on the CHILD ASIN, so the box searches one more thing here and says so.
  $('dFilter').placeholder = m === 'hda' ? 'Filter ASIN / parent / name' : 'Filter parent ASIN / name';
  renderDealsAny();
}
// Redraw whichever mode is open.
function renderDealsAny() {
  if (typeof dDataLine === 'function') dDataLine();
  if (D_MODE === 'events') renderEvents();
  else if (D_MODE === 'done') renderDone();
  else if (D_MODE === 'hda') renderHda();
  else renderPlanner();
}
// The four mode buttons.
$('dModePlan').onclick = () => dSetMode('plan');
$('dModeEvents').onclick = () => dSetMode('events');
$('dModeDone').onclick = () => dSetMode('done');
$('dModeHda').onclick = () => dSetMode('hda');

// The brand and plan-filter pickers redraw at once; the text filter after a short pause.
['dBrand', 'dPlanFilter'].forEach(id => $(id).addEventListener('change', renderDealsAny));
let D_FILTER_T = null;
$('dFilter').addEventListener('input', () => {
  clearTimeout(D_FILTER_T);
  D_FILTER_T = setTimeout(renderDealsAny, 250);
});
// Export: a CSV of whichever mode is open — the planner grid, the completed deals, the HDA records or the events.
$('dExport').onclick = () => {
  // --- Planner: the grid as you see it ---
  // The planner exports as the grid you see — that is the thing people paste into a sheet or send on.
  if (D_MODE === 'plan') {
    const weeks = dPlanWeeks(), rows = dPlanParents();
    const cell = v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const endOf = w => new Date(new Date(w + 'T00:00:00Z').getTime() + 6 * 86400000).toISOString().slice(0, 10);
    const lines = [
      ['', '', '', 'Start Date', ...weeks].map(cell).join(','),
      ['Parent ASIN', 'Product', 'BSR', 'End Date', ...weeks.map(endOf)].map(cell).join(','),
    ];
    rows.forEach(r => lines.push([r.parent, r.name, r.rank || '', '',
      ...weeks.map(w => {
        const p = D_PLAN[r.parent + '|' + w];
        return p && p.t ? p.t + (p.v ? ' ' + p.v + '%' : '') : '';
      })].map(cell).join(',')));
    const blob0 = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a0 = document.createElement('a');
    a0.href = URL.createObjectURL(blob0);
    a0.download = `deal-planner-${dToday()}.csv`;
    a0.click();
    URL.revokeObjectURL(a0.href);
    return;
  }
  // --- Completed: every finished deal in the range ---
  // Completed view: one row per finished deal, every row in the range — not just the 400 drawn.
  if (D_MODE === 'done') {
    const cell1 = v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines1 = [['Started', 'Ended', 'Days', 'Parent ASIN', 'Product', 'Brand', 'Type', 'Discount %', 'Run by']
      .map(cell1).join(',')];
    dDoneRows().forEach(r => lines1.push([r.span.start, r.span.end, r.span.days, r.parent, r.name,
      r.brand ? (BRAND_NAME[r.brand] || r.brand) : '', r.p.t, r.p.v || '', r.p.by || ''].map(cell1).join(',')));
    const blob1 = new Blob(['﻿' + lines1.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a1 = document.createElement('a');
    a1.href = URL.createObjectURL(blob1);
    a1.download = `deals-completed-${dToday()}.csv`;
    a1.click();
    URL.revokeObjectURL(a1.href);
    return;
  }
  // --- HDA: every record in the view ---
  // HDA: every record in the view, typed and pulled alike — with the column that says which, because
  // a parent-level planner row and an ASIN-level record are not the same claim.
  if (D_MODE === 'hda') {
    const cell2 = v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines2 = [['Started', 'Ended', 'Days', 'Status', 'ASIN', 'Parent ASIN', 'Applies to', 'Product',
      'Brand', 'Type', 'Discount %', 'Where from', 'Run by', 'Note'].map(cell2).join(',')];
    dHdaRows().forEach(r => lines2.push([r.start, r.end, dHdaDays(r.start, r.end), dHdaStatus(r.start, r.end),
      r.asin, r.parent, r.asin ? 'this ASIN' : 'whole parent', r.name,
      r.brand ? (BRAND_NAME[r.brand] || r.brand) : '', r.t, r.v || '',
      r.src === 'typed' ? 'Typed here' : 'From planner', r.by || '', r.note || ''].map(cell2).join(',')));
    const blob2 = new Blob(['﻿' + lines2.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a2 = document.createElement('a');
    a2.href = URL.createObjectURL(blob2);
    a2.download = `deals-hda-${dToday()}.csv`;
    a2.click();
    URL.revokeObjectURL(a2.href);
    return;
  }
  // --- Events: the windows and their recommendation counts ---
  // Events view: the windows and how many recommendations sit in each.
  const cell = v => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const named = new Set(Object.keys(D_EVENTS));
  DEALS.recs.forEach(r => {
    const s = String(r.schedule || '').trim();
    if (s && !D_DATE_RE.test(s)) named.add(s);
  });
  const lines = [['Event', 'Starts', 'Ends', 'Recommendation rows'].map(cell).join(',')];
  [...named].sort().forEach(n => {
    const ev = D_EVENTS[n] || {};
    lines.push([n, ev.start || '', ev.end || '',
      DEALS.recs.filter(r => String(r.schedule || '').trim() === n).length].map(cell).join(','));
  });
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `deal-events-${dToday()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
};

/* ---------- Download Excel (3 Dec 2026, the page kit's pkExport; the button dXl, data-pkxl="deals") ----------
 * The mode on screen, as the brand and text filters leave it: EVERY row (not only the 300 / 400 drawn, as the CSV), a
 * product row's ASIN columns first (a parent row: the parent ASIN), dates as dates, discounts as percentages, counts as
 * numbers. The Summary: the dates the view covers, the filters, and the numbers of the mode's summary card. */
// A stored time (a Date, a Firestore time, ms or text) as 'YYYY-MM-DD HH:mm UTC'; '' when there is none.
const dXlWhen = v => {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(v.toDate ? v.toDate() : v);
  return isNaN(d) ? String(v) : d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
};
// The Planner's summary card (renderPlannerKpis), counted the same way: every parent of the account, and the plans that
// fall in the weeks on screen.
function dXlPlanCounts(weeks) {
  const all = new Map();
  myBrands().forEach(b => {
    (HEALTH[b]?.rows || []).forEach(r => {
      const p = String(r.parent || r.asin || '').trim().toUpperCase();
      if (p && !all.has(p)) all.set(p, b);
    });
    Object.keys((BSR[b] || {})[Object.keys(BSR[b] || {}).sort().slice(-1)[0]] || {}).forEach(p => {
      const k = String(p).toUpperCase();
      if (!all.has(k)) all.set(k, b);
    });
  });
  const wset = new Set(weeks), byType = {}, withPlan = new Set();
  Object.entries(D_PLAN).forEach(([k, v]) => {
    if (!v || !v.t) return;
    const [p, w] = k.split('|');
    if (!wset.has(w)) return;
    (byType[v.t] = byType[v.t] || new Set()).add(p);
    withPlan.add(p);
  });
  const n = t => (byType[t] || new Set()).size, brands = [...all.values()];
  return { all: all.size, sp: brands.filter(b => b === 'SP').length, cpc: brands.filter(b => b === 'CPC').length, withPlan: withPlan.size,
    ped: n('PED'), coupon: n('COUPON'), deal: n('DEAL') + n('BEST DEAL') + n('LIGHTNING'), price: n('PRICE DISC') };
}
// What each week's cell of the grid says (renderPlanner): the deal that starts there ('PED 15%', its own dates when it is
// not the plain week, who runs it), or one still running from an earlier week ('→ PED …'); null for an empty week.
function dXlWeekCells(parent, weeks) {
  const into = {};
  weeks.forEach(w => {
    const p = D_PLAN[parent + '|' + w];
    if (!p || !p.t) return;
    const span = dPlanSpan(w, p);
    weeks.forEach(w2 => { if (w2 > w && w2 <= span.end && sdShift(w2, 6) >= span.start) into[w2] = { p, span }; });
  });
  return weeks.map(w => {
    const p = D_PLAN[parent + '|' + w];
    if (p && p.t) {
      const span = dPlanSpan(w, p);
      return `${p.t}${p.v ? ' ' + p.v + '%' : ''}${span.days !== 7 || span.start !== w ? ` · ${span.start} → ${span.end} (${span.days} d)` : ''}${p.by ? ' · run by ' + p.by : ''}`;
    }
    const c = into[w];
    return c ? `→ ${c.p.t} (running ${c.span.start} → ${c.span.end})` : null;
  });
}
function dXlSpec() {
  const any = myBrands().some(b => (HEALTH[b]?.rows || []).length || Object.keys(BSR[b] || {}).length)
    || Object.keys(D_PLAN).length || D_HDA.length || DEALS.recs.length || Object.keys(D_EVENTS).length;
  if (!any) return null;
  const mode = D_MODE, brand = $('dBrand').value || 'ALL', q = String($('dFilter').value || '').trim();
  const bName = b => (b ? BRAND_NAME[b] || b : null);
  const optText = id => {
    const s = $(id), o = Array.from((s && s.options) || []).find(x => String(x.value) === String(s.value));
    return o ? String(o.text || o.textContent || o.value).trim() : String((s && s.value) || '');
  };
  const prodP = r => ({ asin: r.parent, parent: r.parent, title: r.name, brand: r.brand });
  const health = myBrands().map(b => (HEALTH[b] && HEALTH[b].at ? `${BRAND_NAME[b] || b} ${dXlWhen(HEALTH[b].at)}` : '')).filter(Boolean).join(' · ');
  const bsr = myBrands().map(b => { const w = Object.keys(BSR[b] || {}).sort().slice(-1)[0]; return w ? `${BRAND_NAME[b] || b} week of ${w}` : ''; }).filter(Boolean).join(' · ');
  const base = { page: 'Deal Calendar', brand: brand === 'ALL' ? 'All' : bName(brand) };
  const modeF = ['Mode', { plan: 'Planner', events: 'Events', done: 'Completed', hda: 'HDA' }[mode] || mode];
  const commonF = [modeF, ['Brand', brand === 'ALL' ? '' : bName(brand)], ['Search', q]];
  const healthSrc = ['Listing Health snapshot (parents, names, brands)', health];
  const bsrSrc = ['BSR snapshot (the Planner\'s parents and rank)', bsr];
  const planSrc = ['Plans and HDA records (audit/deals)', `${Object.keys(D_PLAN).length} plans · ${D_HDA.length} typed records, read when the tab opened`];

  // --- Events: the named windows and their recommendation rows (not cut by brand or text, as on screen) ---
  if (mode === 'events') {
    const named = new Set(Object.keys(D_EVENTS));
    DEALS.recs.forEach(r => { const s = String(r.schedule || '').trim(); if (s && !D_DATE_RE.test(s)) named.add(s); });
    const list = [...named].sort().map(n => ({ n, ev: D_EVENTS[n] || {}, recs: DEALS.recs.filter(r => String(r.schedule || '').trim() === n).length }));
    const starts = list.map(x => x.ev.start).filter(Boolean).sort(), ends = list.map(x => x.ev.end).filter(Boolean).sort();
    const dated = list.filter(x => x.ev.start && x.ev.end).length;
    return Object.assign(base, { brand: 'All', from: starts[0] || '', to: ends[ends.length - 1] || '',
      winNote: 'from the first event\'s start to the last event\'s end',
      sources: [['Amazon deal recommendations (imported)', DEALS.at ? `${dXlWhen(DEALS.at)} · ${DEALS.recs.length} rows` : (DEALS.recs.length ? `${DEALS.recs.length} rows` : '')], planSrc],
      filters: [modeF],
      totals: [['Events', list.length, 'int'], ['Events with both dates', dated, 'int'], ['Events not dated yet', list.length - dated, 'int'], ['Recommendation rows', DEALS.recs.length, 'int']],
      sheets: [pkSheet('Events', [['Event', 'text', x => x.n], ['Starts', 'date', x => x.ev.start], ['Ends', 'date', x => x.ev.end],
        ['Days', 'int', x => (x.ev.start && x.ev.end ? dHdaDays(x.ev.start, x.ev.end) : null)], ['Dates', 'text', x => (x.ev.start && x.ev.end ? 'set' : 'not set')],
        ['Recommendation rows', 'int', x => x.recs]], list)] });
  }

  // --- Completed: every finished deal in the range (dDoneRows), the card's numbers (renderDoneKpis) ---
  if (mode === 'done') {
    const rows = dDoneRows(), back = Number($('dDoneWeeks').value) || 0;
    const cut = back ? sdShift(dSunday(Date.now()), -back * 7) : '';
    const first = rows.reduce((m, r) => (!m || r.span.start < m ? r.span.start : m), '');
    const parents = new Set(rows.map(r => r.parent)), byType = {};
    let discSum = 0, discN = 0;
    rows.forEach(r => { byType[r.p.t] = (byType[r.p.t] || 0) + 1; if (r.p.v) { discSum += Number(r.p.v); discN++; } });
    return Object.assign(base, { from: cut || first, to: sdShift(sdToday(), -1),
      winNote: back ? `the last ${back} weeks: deals whose run ended from ${cut} to yesterday` : 'everything ever run: deals whose run ended before today',
      sources: [planSrc, healthSrc, bsrSrc],
      filters: commonF.concat([['How far back', back ? `last ${back} weeks` : 'everything ever run']]),
      totals: [['Deals finished', rows.length, 'int'], ['Parents involved', parents.size, 'int'], ['Days of discount', rows.reduce((s, r) => s + r.span.days, 0), 'int'],
        ['Average discount', discN ? Math.round(discSum / discN) : null, 'pct'], ['PED', byType.PED || 0, 'int'], ['COUPON', byType.COUPON || 0, 'int'],
        ['DEAL (deal, best deal, lightning)', (byType.DEAL || 0) + (byType['BEST DEAL'] || 0) + (byType.LIGHTNING || 0), 'int'], ['Price disc.', byType['PRICE DISC'] || 0, 'int']],
      note: rows.length > 400 ? `The table draws the 400 most recent; this file has all ${rows.length}.` : '',
      sheets: [pkSheet('Completed deals', pkProdCols(prodP).concat([['Brand', 'text', r => bName(r.brand)], ['Type', 'text', r => r.p.t],
        ['Discount', 'pct', r => (r.p.v ? Number(r.p.v) : null)], ['Started', 'date', r => r.span.start], ['Ended', 'date', r => r.span.end], ['Days', 'int', r => r.span.days],
        ['Planned in the week of', 'date', r => r.week], ['Run by', 'text', r => r.p.by], ['Image', 'text', r => D_IMG[r.parent]]]), rows)] });
  }

  // --- HDA: every record in the view (dHdaRows), typed and pulled from the Planner; the card's numbers (renderHdaKpis) ---
  if (mode === 'hda') {
    const rows = dHdaRows();
    const typed = rows.filter(r => r.src === 'typed').length, discs = rows.map(r => r.v).filter(v => v > 0);
    const rule = D_HDA_MIN < 0 ? 'typed records only' : (D_HDA_MIN ? `typed records + every plan at ${D_HDA_MIN}% or more` : 'typed records + every plan with a discount');
    const starts = rows.map(r => r.start).sort(), ends = rows.map(r => r.end).sort();
    return Object.assign(base, { from: starts[0] || '', to: ends[ends.length - 1] || '',
      winNote: `from the first record's start to the last one's end · ${rule}`,
      sources: [planSrc, healthSrc],
      filters: commonF.concat([['Planner deals pulled in', rule]]),
      totals: [['Records', rows.length, 'int'], ['ASINs / parents', new Set(rows.map(r => r.asin || r.parent).filter(Boolean)).size, 'int'],
        ['Days of discount', rows.reduce((s, r) => s + dHdaDays(r.start, r.end), 0), 'int'],
        ['Average discount', discs.length ? Math.round(discs.reduce((a, b) => a + b, 0) / discs.length) : null, 'pct'], ['Deepest', discs.length ? Math.max(...discs) : null, 'pct'],
        ['Running now', rows.filter(r => dHdaStatus(r.start, r.end) === 'Running').length, 'int'], ['Typed here', typed, 'int'], ['From planner', rows.length - typed, 'int']],
      note: rows.length > 400 ? `The table draws the 400 most recent; this file has all ${rows.length}.` : '',
      sheets: [pkSheet('HDA records', pkProdCols(r => ({ asin: r.asin || r.parent, parent: r.parent, sku: r.sku, title: r.name, brand: r.brand })).concat([
        ['Applies to', 'text', r => (r.asin ? 'this ASIN' : 'whole parent')], ['Brand', 'text', r => bName(r.brand)], ['Type', 'text', r => r.t], ['Discount', 'pct', r => r.v || null],
        ['Started', 'date', r => r.start], ['Ended', 'date', r => r.end], ['Days', 'int', r => dHdaDays(r.start, r.end)], ['Status', 'text', r => dHdaStatus(r.start, r.end)],
        ['Where from', 'text', r => (r.src === 'typed' ? 'Typed here' : 'From planner')], ['Also on the planner', 'text', r => (r.src === 'typed' ? (r.alsoPlanned ? 'yes' : 'no') : null)],
        ['In the Listing Health snapshot', 'text', r => (r.src === 'typed' ? (r.known ? 'yes' : 'no') : null)], ['Run by', 'text', r => r.by], ['Note', 'text', r => r.note],
        ['Record', 'text', r => (r.src === 'typed' ? r.id : r.key)]]), rows)] });
  }

  // --- Planner: the grid as you see it (every parent the filters leave), then one row per planned deal ---
  const weeks = dPlanWeeks(), rows = dPlanParents(), C = dXlPlanCounts(weeks), endOf = w => sdShift(w, 6);
  const cells = new Map(rows.map(r => [r.parent, dXlWeekCells(r.parent, weeks)]));
  const plans = [];
  rows.forEach(r => weeks.forEach(w => { const p = D_PLAN[r.parent + '|' + w]; if (p && p.t) plans.push({ r, w, p, span: dPlanSpan(w, p) }); }));
  return Object.assign(base, { from: weeks[0], to: endOf(weeks[weeks.length - 1]),
    winNote: `the next ${weeks.length} weeks, Sunday to Saturday`,
    sources: [planSrc, healthSrc, bsrSrc],
    filters: commonF.concat([['Show', $('dPlanFilter').value ? optText('dPlanFilter') : ''], ['Weeks', String(weeks.length)]]),
    totals: [['Parents shown', rows.length, 'int'], ['Parents in all', C.all, 'int'], ['Ridhi parents', C.sp, 'int'], ['CPC parents', C.cpc, 'int'],
      ['Parents with a plan', C.withPlan, 'int'], ['PED', C.ped, 'int'], ['COUPON', C.coupon, 'int'], ['DEAL (deal, best deal, lightning)', C.deal, 'int'],
      ['Price disc.', C.price, 'int'], ['Nothing planned', C.all - C.withPlan, 'int'], ['Deals planned on the parents shown', plans.length, 'int']],
    note: rows.length > 300 ? `The grid draws the first 300 parents; this file has all ${rows.length}.` : '',
    sheets: [
      pkSheet('Planner', pkProdCols(prodP).concat([['Brand', 'text', r => bName(r.brand)], ['BSR', 'int', r => r.rank || null], ['Category', 'text', r => r.cat],
        ['Listings in Listing Health', 'int', r => r.kids], ['Deal types planned', 'text', r => [...dPlanTypes(r.parent)].join(', ')], ['Image', 'text', r => D_IMG[r.parent]]],
        weeks.map((w, i) => [`${w} → ${endOf(w)}`, 'text', r => cells.get(r.parent)[i]])), rows),
      pkSheet('Planned deals', pkProdCols(x => prodP(x.r)).concat([['Brand', 'text', x => bName(x.r.brand)], ['Week of', 'date', x => x.w], ['Starts', 'date', x => x.span.start],
        ['Ends', 'date', x => x.span.end], ['Days', 'int', x => x.span.days], ['Type', 'text', x => x.p.t], ['Discount', 'pct', x => (x.p.v ? Number(x.p.v) : null)],
        ['Run by', 'text', x => x.p.by], ['BSR', 'int', x => x.r.rank || null]]), plans),
    ] });
}
pkExportReg('deals', dXlSpec);
