/* RECEIVE: PREVIOUS STOCK (NO QC) — stock that is already on the shelf but never went through QC here (Umesh, 17 Dec).
 *
 * A form on the Receive tab: a date, where the stock came from, a note, and as many lines of "SKU, pieces" as needed. Each line is saved as an
 * OPENING row in pt_fgiLedger marked prevStock + noQc, so it counts as stock, shows in History as "previous stock (no QC)", and is deleted or
 * corrected like any other row. It never touches QC, an order or the "From QC — to accept" list.
 *
 * Rules (each refusal is a sentence that names the line):
 *   - Only who may edit the ledger (admin / fgiEdit) — the same people as the Opening stock box: stock that skipped QC is a decision.
 *   - Where it came from is required; the date must be a real day, not in the future.
 *   - Every SKU must be in the master database (an article name that fits one SKU is accepted; one that fits several must be picked).
 *   - Pieces: a whole number, 1 or more, and not above FGP_MAX (a typo guard). The same SKU on two lines is refused, not added up silently.
 *   - All lines are written in ONE save: all of them, or none. A press on "save" that already went through is harmless — the row ids are fixed
 *     per form, so a repeat writes the same rows again, not new ones.
 *   - The same SKU, pieces and date already entered as previous stock: asked once ("press again if it is a second lot").
 * The outside calls are the app's own (ptPatch, the master, the ledger); a test passes made-up ones. */
const FGP_MAX = 100000;
const FGP_ROWS = 6;
/** One form's state: the id stem (fixed for the form), and whether the duplicate question was already asked. */
let FGP = { stem: '', asked: false };

/* The master lookups this form needs, its own, so it depends on nothing that exists only on one branch. */
const fgpMasterText = r => [r && r.articleType, r && r.subtype, r && r.color, r && r.size, r && r.brand].filter(Boolean).join(' · ');
/** SKUs whose article name holds every word typed (SKU, type, subtype, colour, size, brand). */
function fgpSkuFind(raw) {
  const words = String(raw || '').toLowerCase().split(/[\s·,]+/).filter(Boolean);
  if (!words.length || String(raw).trim().length < 2) return [];
  return (PTG.mdb || []).filter(r => r && r.sku && words.every(w => (obUC(r.sku) + ' ' + fgpMasterText(r)).toLowerCase().includes(w)))
    .map(r => obUC(r.sku)).slice(0, 40);
}
const fgpSkuOptionsHtml = () => (PTG.mdb || []).filter(r => r && r.sku).slice(0, 4000)
  .map(r => `<option value="${esc(obUC(r.sku))}">${esc(fgpMasterText(r))}</option>`).join('');

/** dd/mm/yyyy from yyyy-mm-dd, or '' when it is not a real day. */
function fgpDay(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** The SKU a typed box means: an exact master SKU, else the one article its words fit. { sku } or { err }. */
function fgpResolve(raw, n) {
  const typed = String(raw || '').trim();
  const known = (PTG.mdb || []);
  const up = obUC(typed);
  if (known.some(r => r && obUC(r.sku) === up)) return { sku: up };
  const f = fgpSkuFind(typed);
  if (f.length === 1) return { sku: f[0] };
  if (f.length > 1) return { err: `Line ${n}: "${typed}" fits ${f.length} articles — pick one from the list (type more of the SKU).` };
  return { err: `Line ${n}: ${up} is not in the master database. Add it there first, or take the line out.` };
}

/** What a form holds, checked: { lines:[{sku,qty}], date (dd/mm/yyyy), from, note } or { err }. Nothing is saved here. */
function fgpPlan(form, today) {
  if (!fgiCanEdit()) return { err: FGI_NO_EDIT };
  const from = String(form.from || '').trim();
  if (!from) return { err: 'Say where this stock came from (for example "old godown stock" or a name) — stock with no source cannot be traced.' };
  const date = fgpDay(form.iso);
  if (!date) return { err: 'Put in the date this stock is counted from.' };
  if (today && String(form.iso) > String(today)) return { err: 'That date is in the future. Use today or an earlier day.' };
  const lines = [], seen = new Map();
  let n = 0;
  for (const r of form.rows || []) {
    n++;
    const rawSku = String((r && r.sku) || '').trim(), rawQty = String((r && r.qty) == null ? '' : r.qty).trim();
    if (!rawSku && !rawQty) continue;
    if (!rawSku) return { err: `Line ${n}: put in the SKU.` };
    const hit = fgpResolve(rawSku, n);
    if (hit.err) return { err: hit.err };
    const qty = fgigPieces(rawQty);
    if (qty < 1) return { err: `Line ${n} (${hit.sku}): ${FGIG_PIECES_WHY}` };
    if (qty > FGP_MAX) return { err: `Line ${n} (${hit.sku}): ${qty} pieces is more than ${FGP_MAX} in one line — check the figure.` };
    if (seen.has(hit.sku)) return { err: `${hit.sku} is on lines ${seen.get(hit.sku)} and ${n} — put it on one line with the total.` };
    seen.set(hit.sku, n);
    lines.push({ sku: hit.sku, qty });
  }
  if (!lines.length) return { err: 'Nothing to add — put in at least one SKU with its pieces.' };
  return { lines, date, from, note: String(form.note || '').trim() };
}

/** SKUs of the plan that were already entered as previous stock on this date with the same pieces — likely a second paste. */
function fgpTwins(plan) {
  return plan.lines.filter(l => (FGI.rows || []).some(r => r && r.prevStock === true && obUC(r.sku) === l.sku && r.date === plan.date && fgiNum(r.qty) === l.qty))
    .map(l => l.sku);
}

/** Saves the form: '' when it went through, else the sentence to show (and nothing was written). */
async function fgpSave(form = fgpRead()) {
  const plan = fgpPlan(form, typeof dToday === 'function' ? dToday() : '');
  if (plan.err) return plan.err;
  await fgiNeedMaster();
  if (!(PTG.mdb || []).length) return 'Nothing was saved — the master database could not be read just now, so the SKUs cannot be checked. Try again.';
  const twins = fgpTwins(plan);
  if (twins.length && !FGP.asked) {
    FGP.asked = true;
    return `${twins.slice(0, 5).join(', ')}${twins.length > 5 ? ` and ${twins.length - 5} more` : ''} already entered as previous stock on ${plan.date} with the same pieces. `
      + 'If this is a second, separate lot, press save again.';
  }
  if (!FGP.stem) FGP.stem = fgiNewId('PRV');
  const now = new Date().toISOString();
  const recs = plan.lines.map((l, i) => ({ _id: FGP.stem + '-' + (i + 1), txnType: 'OPENING', prevStock: true, noQc: true, sku: l.sku, qty: l.qty,
    date: plan.date, receivedFrom: plan.from, remarks: plan.note, createdAt: now, createdBy: ME.email }));
  const updates = {};
  recs.forEach(r => { updates['pt_fgiLedger/' + r._id] = r; });
  try { await ptPatch(updates); }
  catch (e) { return `Nothing was saved (${e && e.message || e}). Check the connection and press save again.`; }
  const ids = new Set(recs.map(r => r._id));
  FGI.rows = (FGI.rows || []).filter(r => !(r && ids.has(r._id))).concat(recs);
  if (typeof fgiSrvStale === 'function') fgiSrvStale();
  if (typeof renderFgi === 'function') renderFgi();
  const msg = $('fgMsg');
  if (msg) {
    msg.className = 'muted';
    msg.textContent = `Previous stock added: ${recs.length} SKU(s), ${recs.reduce((s, r) => s + r.qty, 0)} piece(s), from "${plan.from}" — not QC-passed. It is in the stock now and in History.`;
  }
  return '';
}

/* ---- the form ---- */
const fgpRowHtml = () => `<div class="fgpRow" style="display:grid;grid-template-columns:minmax(0,1fr) 110px;gap:8px;align-items:start">
    <div><input class="fgpSku" list="fgpSkuList" placeholder="SKU or article name" autocomplete="off" style="width:100%;font-family:ui-monospace,monospace;text-transform:uppercase">
      <div class="fgpName muted" style="font-size:11.5px;min-height:14px"></div></div>
    <input class="fgpQty" type="number" min="1" step="1" placeholder="pieces"></div>`;

/** What the form's boxes hold now, as the plan reads them. */
function fgpRead() {
  const box = $('fgpBox');
  const rows = box ? [...box.querySelectorAll('.fgpRow')].map(r => ({ sku: r.querySelector('.fgpSku').value, qty: r.querySelector('.fgpQty').value })) : [];
  return { rows, iso: ($('fgpDate') || {}).value, from: ($('fgpFrom') || {}).value, note: ($('fgpNote') || {}).value };
}

/** Each line's article name under its box, and one line saying what would be saved (or what is wrong). */
function fgpPreview() {
  const box = $('fgpBox'); if (!box) return;
  [...box.querySelectorAll('.fgpRow')].forEach(r => {
    const raw = r.querySelector('.fgpSku').value, name = r.querySelector('.fgpName');
    const hit = String(raw).trim() ? fgpResolve(raw, 0) : null;
    name.textContent = !hit ? '' : hit.sku ? fgpMasterText(fgiMaster(hit.sku)) : 'Not found — pick one from the list.';
  });
  const el = $('fgpPrev'); if (!el) return;
  const plan = fgpPlan(fgpRead(), typeof dToday === 'function' ? dToday() : '');
  const quiet = !plan.err || /Nothing to add/.test(plan.err);
  el.className = quiet ? 'muted' : 'err';
  el.textContent = plan.err && /Nothing to add/.test(plan.err) ? '' : plan.err
    ? plan.err
    : `${plan.lines.length} line(s) · ${plan.lines.reduce((s, l) => s + l.qty, 0)} piece(s) will be added as previous stock (no QC).`;
}

function fgpOpen() {
  if (!fgiCanEdit()) { if ($('fgMsg')) { $('fgMsg').className = 'err'; $('fgMsg').textContent = FGI_NO_EDIT; } return; }
  FGP = { stem: fgiNewId('PRV'), asked: false };
  ptOpenDialog({
    title: 'Previous stock (no QC)',
    subtitle: 'Stock already on the shelf that never went through QC here',
    note: 'Each line goes straight into the store as stock. It does not touch QC or any order, and shows in History as "previous stock (no QC)". '
      + 'Wrong line? Delete it from History — it comes straight back out.',
    html: `<div class="ptgrid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <label><span>Date <b style="color:var(--bad)">*</b></span><input id="fgpDate" type="date" value="${esc(dToday())}" max="${esc(dToday())}"></label>
        <label><span>Where it came from <b style="color:var(--bad)">*</b></span><input id="fgpFrom" list="fgpFromList" placeholder="e.g. old godown stock" autocomplete="off">
          <datalist id="fgpFromList">${fgiSeen('receivedFrom').map(r => `<option value="${esc(r)}">`).join('')}</datalist></label>
        <label style="grid-column:1/-1">Note<input id="fgpNote" type="text" placeholder="optional"></label>
      </div>
      <datalist id="fgpSkuList">${fgpSkuOptionsHtml()}</datalist>
      <div id="fgpBox" style="display:grid;gap:8px;margin-top:10px;max-height:46vh;overflow:auto">${Array.from({ length: FGP_ROWS }, fgpRowHtml).join('')}</div>
      <button type="button" id="fgpMore" class="ghost" style="margin-top:8px">+ 5 more lines</button>
      <div id="fgpPrev" class="muted" style="margin-top:8px;font-size:12.5px"></div>`,
    onSave: () => fgpSave(),
    memory: 'fgPrevStock',
    saveLabel: 'Add to the store',
  });
  const box = $('fgpBox');
  if (box && box.addEventListener) box.addEventListener('input', fgpPreview);
  ['fgpDate', 'fgpFrom'].forEach(id => { if ($(id) && $(id).addEventListener) $(id).addEventListener('input', fgpPreview); });
  if ($('fgpMore')) $('fgpMore').onclick = () => { for (let i = 0; i < 5; i++) box.insertAdjacentHTML('beforeend', fgpRowHtml()); };
  fgiNeedMaster().then(fgpPreview);
}

if (typeof $ === 'function' && $('fgPrev')) $('fgPrev').onclick = () => fgpOpen();
