/* ==== LABOUR · ARTICLES TAB · product type → colour → stage (Ravi, 7 Dec 2026) ====
 * Reports & analysis → Labour → Articles (page shell: reports/labour-page.js). For each product type, each colour, each stage
 * (printing, cutting, stitching, QC): pieces, the usual figure (median), the best-25 % figure ("ideal")
 * and reject / waste %. The figures are worked out in the database (core.labour_making_time,
 * supabase/labour_making_time.sql; rules in docs/labour/PLAN.md); this screen only shows them.
 *
 * Errors: a read that fails shows "Could not load" with the reason and a Try again button — never an
 * empty table that looks like "no work done". A figure standing on fewer than LAB_MIN_DAYS days is
 * greyed and marked "few days", never offered as a standard.
 */
const LAB_DB = {
  url: 'https://xkpktnsdmpkwaingvdbd.supabase.co',          // ERP database (Mumbai)
  key: 'sb_publishable_niq2DDjeCaqJl3_ccv0vtQ_BS8bqQ2Q',     // its publishable key: made for browsers, opens only the doors
};
const LAB_MIN_DAYS = 5;         // fewer days than this → "few days", not a standard
const LAB_TIMEOUT_MS = 30000;
const LAB_STAGES = { '1 Printing': 'Printing', '2 Cutting': 'Cutting', '3 Stitching': 'Stitching', '4 QC': 'QC' };
const LAB_BODY = 'lbrBody';       // the table the Labour page shows the open tab in
const LAB = { rows: null, busy: false, error: '', open: new Set() };

function labRender() {
  if (LAB.busy) return ptEmpty(LAB_BODY, 'Loading making times…');
  if (LAB.error) return labShowError();
  if (LAB.rows === null) { labLoad(); return ptEmpty(LAB_BODY, 'Loading making times…'); }
  $(LAB_BODY).innerHTML = labTable(labByProduct(LAB.rows));
}

async function labLoad() {
  LAB.busy = true; LAB.error = '';
  const asked = labRangeKey();
  try { const rows = labClean(await labAsk('labour_making_time', labRange())); if (asked === labRangeKey()) LAB.rows = rows; }
  catch (e) { LAB.error = String((e && e.message) || e); console.warn('Labour & making time: could not load', e); }
  LAB.busy = false;
  lbrDraw();
}

/** The dates the page is set to, as the doors ask for them. */
function labRange() { return { p_from: LBR.from, p_to: LBR.to }; }

/** Names the dates, so an answer that arrives after the dates were changed is thrown away, not shown. */
function labRangeKey() { return LBR.from + '..' + LBR.to; }

/** Asks one of the database's labour report doors (read only). One retry after 3 s.
 * Signed-in person only: the database checks the ERP sign-in itself. Answers the raw list. */
async function labAsk(door, ask) {
  const user = typeof auth !== 'undefined' && auth && auth.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const token = await user.getIdToken();
  for (let attempt = 1; ; attempt++) {
    try { return await labAskOnce(door, ask, token); }
    catch (e) { if (attempt >= 2) throw e; await new Promise(r => setTimeout(r, 3000)); }
  }
}

async function labAskOnce(door, ask, token) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), LAB_TIMEOUT_MS);
  try {
    const r = await fetch(LAB_DB.url + '/rest/v1/rpc/' + door, {
      method: 'POST', signal: stop.signal,
      headers: { apikey: LAB_DB.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
        'Content-Profile': 'core', 'Accept-Profile': 'core' },
      body: JSON.stringify(ask),
    });
    if (!r.ok) throw new Error('database said ' + r.status + ': ' + (await r.text()).slice(0, 120));
    const list = await r.json();
    return Array.isArray(list) ? list : [];
  } finally { clearTimeout(timer); }
}

/** Database rows → plain report rows (numbers as numbers, nothing missing passed on as null). */
function labClean(list) {
  return (Array.isArray(list) ? list : []).map(r => ({
    product: String(r.product || 'Not set'), colour: String(r.colour || 'Not set'),
    stage: LAB_STAGES[r.stage] || String(r.stage || ''), order: String(r.stage || ''),
    pieces: +r.pieces || 0, days: +r.days || 0, unit: String(r.unit || ''),
    median: r.median === null ? null : +r.median, ideal: r.ideal === null ? null : +r.ideal,
    rejectPct: r.reject_pct === null ? null : +r.reject_pct,
  }));
}

/** Product → colours → stage rows; products and colours biggest first (by pieces at the busiest stage). */
function labByProduct(rows) {
  const products = new Map();
  rows.forEach(r => {
    if (!products.has(r.product)) products.set(r.product, new Map());
    const colours = products.get(r.product);
    if (!colours.has(r.colour)) colours.set(r.colour, []);
    colours.get(r.colour).push(r);
  });
  const size = list => Math.max(0, ...list.map(r => r.pieces));
  return [...products].map(([product, colours]) => {
    const list = [...colours].map(([colour, stages]) => ({ colour, stages: stages.sort((a, b) => a.order.localeCompare(b.order)), pieces: size(stages) }))
      .sort((a, b) => b.pieces - a.pieces);
    return { product, colours: list, pieces: list.reduce((s, c) => s + c.pieces, 0) };
  }).sort((a, b) => b.pieces - a.pieces);
}

function labTable(products) {
  const head = '<thead><tr>' + ['Product / colour / stage', 'Pieces', 'Days', 'Usual', 'Ideal', 'Unit', 'Reject / waste %']
    .map((h, i) => `<th${i === 0 ? ' class="frz"' : (i < 5 || i === 6 ? ' class="num"' : '')}>${h}</th>`).join('') + '</tr></thead><tbody>';
  if (!products.length) return head + `<tr><td colspan="7" class="muted">No production between ${esc(LBR.from)} and ${esc(LBR.to)}.</td></tr></tbody>`;
  return head + products.map(labProductRows).join('') + '</tbody>';
}

function labProductRows(p) {
  const open = LAB.open.has(p.product);
  const top = `<tr class="lab-product" data-lab="${esc(p.product)}" style="cursor:pointer;font-weight:700;background:var(--soft,#f6f6f6)">
    <td class="frz">${open ? '▾' : '▸'} ${esc(p.product)}</td><td class="num">${nf(p.pieces)}</td>
    <td colspan="5" class="muted">${nf(p.colours.length)} colours</td></tr>`;
  if (!open) return top;
  return top + p.colours.map(c => `<tr><td class="frz" style="padding-left:22px;font-weight:600">${esc(c.colour)}</td><td colspan="6"></td></tr>`
    + c.stages.map(labStageRow).join('')).join('');
}

function labStageRow(r) {
  const few = r.days < LAB_MIN_DAYS;
  const fig = v => v === null ? '—' : nf(v);
  return `<tr${few ? ' style="opacity:.55"' : ''}>
    <td class="frz" style="padding-left:44px">${esc(r.stage)}${few ? ' <span class="pill pill-out">few days</span>' : ''}</td>
    <td class="num">${nf(r.pieces)}</td><td class="num">${nf(r.days)}</td>
    <td class="num" style="font-weight:700">${fig(r.median)}</td><td class="num">${fig(r.ideal)}</td>
    <td>${esc(r.unit)}</td><td class="num">${fig(r.rejectPct)}</td></tr>`;
}

function labShowError() {
  $(LAB_BODY).innerHTML = `<tbody><tr><td class="bad">Could not load Labour · articles: ${esc(LAB.error)}
    <button type="button" id="labRetry" style="margin-left:8px">Try again</button></td></tr></tbody>`;
}

/** A click inside the Labour page's table, passed on to the tab that is open (called by reports/labour-page.js).
 * Open/close a product, or try the read again. */
function labClick(e) {
  if (e.target.closest('#labRetry')) { LAB.error = ''; LAB.rows = null; return labRender(); }
  const row = e.target.closest('tr.lab-product');
  if (!row) return;
  const name = row.getAttribute('data-lab');
  if (LAB.open.has(name)) LAB.open.delete(name); else LAB.open.add(name);
  labRender();
}
