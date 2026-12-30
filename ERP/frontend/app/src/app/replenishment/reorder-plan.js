/* ================= REORDER PLAN — a NEW planning screen beside Replenishment (26 Dec 2026) =================
 *
 * Ravi, 26 Dec: "ab is link ko live krdo but replace mat krna, isko naya tab live krna h; jab ye perfect ho jayega hum
 * purane replenish tab ko band kar denge". The plan he approved as a preview page — Total Required Qty per SKU with a
 * month-wise split (projection: v17 till Apr '27 then target, or v17 for every month), shortage to produce, parent / child view,
 * Trend multipliers, hand-typed projections, the hidden list — is shown here in a frame: public/reorder-plan/.
 *
 * THE REPLENISHMENT TAB IS NOT TOUCHED. This file adds one menu item under "Replenishment & planning" and one page, and
 * only READS what Replenishment already has in hand: the full snapshot (REPL), the MSLs, the hidden list, the US-listing
 * set. Nothing here changes a row, a requirement or a lane of the old tab.
 *
 * WHO SEES IT: whoever may see the full Replenishment snapshot (replFull()). WHO MAY CHANGE: "Edit projections"
 * (ME.projEdit; admins have it) — typed projections, Trend multipliers, hide / unhide.
 *
 * WHAT IT SAVES:
 *   repl/reorderplan  { hand: { SKU: { "year*12+month": units } }, mult: { a|c|s: { name: × }, m: { a|c|s: { name: { 0..11: × } } } }, at, by }
 *                     and hs: { SKU: sells-from, sells-to and in-plan-from month as one number, 101206 = Oct, Dec, Jun } = hidden for part of every year;
 *                     merged leaf by leaf (fsSetDoc … { merge: true }); a cleared entry is null, as in the hidden list.
 *   repl/prodstatus.hidden   the SAME hidden list the Replenishment tab uses (priority.js) — one list, two screens.
 * Names in a saved key have their dots and slashes written as %2E, %2F (public/reorder-plan/boot.js).
 *
 * SELF-CONTAINED, like creator-orders.js: the menu item and the page are made here and showTab is wrapped for this page
 * only. Remove this file, its line in ORDER and public/reorder-plan/ and nothing of it is left.
 */
const RPL_URL = (() => { try { return new URL('reorder-plan/index.html', location.href).href; } catch (e) { return ''; } })();
const RPL_START = (() => { try { return String(location.hash || ''); } catch (e) { return ''; } })();
const RPL_STATUS = { 'Listed': 'L', 'Need Listing': 'N', 'Use In Mix': 'M', 'Etsy': 'E', 'Need Picture': 'P' };

/** Pieces still to be made for AMAZON orders only, per SKU (Ravi, 28 Dec: "in production me only wahi qty jo amazon ke liye open h"). Shopify (SHP, SPY),
 *  B2B and Online orders are promised to somebody else, so they are not stock for this plan. The order number says whose it is: AMZ-… = Amazon.
 *  The Replenishment tab's own map (inProdMap, every order) is not changed. Pure. */
function rplAmzProd(rows) {
  const m = {};
  (rows || []).forEach(r => {
    const k = String((r && r.sku) || '').trim().toUpperCase(); if (!k || !/^AMZ-/i.test(String(r.orderNo || '').trim())) return;
    (m[k] = m[k] || { qty: 0 }).qty += Number(r.qty) || 0;
  });
  return m;
}
/** The signed-in person may open the page: the same people who may read the full Replenishment snapshot. */
function rplMay() {
  if (typeof ME === 'undefined' || !ME || !ME.email) return false;
  return typeof replFull === 'function' ? replFull() : !!ME.admin;
}
const rplCanEdit = () => !!(typeof ME !== 'undefined' && ME && (ME.admin || ME.projEdit));

/**
 * The rows as the page reads them — the same packed form the approved preview was built on (one string per brand,
 * fields joined by ^, rows by ;), so the page's own arithmetic is byte for byte what Ravi checked.
 *
 * `rowsBy` = { SP: [...], CPC: [...] } of Replenishment rows; `x` = { msl, hidden, nonUs(row), thumb(url), today, canEdit, saved }.
 * Pure: no page, no database (tests/reorder-plan-test.js calls it with made-up rows).
 */
function rplBuild(rowsBy, x) {
  x = x || {};
  const txt = v => String(v == null ? '' : v).replace(/[\^;|]/g, ' ').trim();
  const nz = v => { const n = Number(v) || 0; return n ? String(Math.round(n * 100) / 100) : ''; };
  const kept = {};
  ['SP', 'CPC'].forEach(b => { kept[b] = (rowsBy[b] || []).filter(r => r && txt(r.sku) && !(x.nonUs && x.nonUs(r))); });
  /* the small dictionaries: each text is written once and a row carries its number */
  const dict = f => { const n = new Map(); ['SP', 'CPC'].forEach(b => kept[b].forEach(r => { const k = txt(r[f]); n.set(k, (n.get(k) || 0) + 1); }));
    const list = [...n.keys()].sort((p, q) => n.get(q) - n.get(p) || (p < q ? -1 : 1)); const ix = new Map(list.map((k, i) => [k, i])); return { list, of: r => ix.get(txt(r[f])) }; };
  const colors = dict('color'), subs = dict('subcat'), parents = dict('parent'), sizes = dict('size');
  /* the receipt columns: each brand's snapshot names its own months; the page shows up to six, from this month on */
  const recAll = []; ['SP', 'CPC'].forEach(b => ((x.recCols || {})[b] || []).forEach(c => { if (c && !recAll.includes(c)) recAll.push(c); }));
  const recT = c => { const m = /^([A-Za-z]{3})[a-z]*\s*'?(\d{2})/.exec(String(c)); const i = m ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase()) : -1; return m && i >= 0 ? (+m[2]) * 12 + i : 1e9; };
  /* A month that is over cannot still receive (Ravi, 28 Dec: "back month me receive hoga kese kah sakte h"). What the snapshot still holds in one is a
   * shipment past its date that Amazon never checked in: shown as "Overdue", and NOT counted as stock — the Replenishment tab's forecast skips it too. */
  const now = x.today || new Date(), nowT = (now.getFullYear() % 100) * 12 + now.getMonth();
  const late = recAll.filter(c => recT(c) < nowT);
  const recL = recAll.filter(c => !late.includes(c)).sort((p, q) => recT(p) - recT(q)).slice(0, 6);
  /* today / yesterday sale: { SP|CPC: { day, at, s: { SKU: [units on day, units the day before] } } } or nothing → no such columns */
  const day = {}, MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dl = t => t.getUTCDate() + ' ' + MO[t.getUTCMonth()];
  const dset = ['SP', 'CPC'].filter(b => x.day && x.day[b] && x.day[b].day && x.day[b].s);
  dset.forEach(b => { day[b] = {}; Object.keys(x.day[b].s).forEach(k => { day[b][k.trim().toUpperCase()] = x.day[b].s[k]; }); });
  const dn = back => [...new Set(dset.map(b => dl(new Date(Date.parse(x.day[b].day) - back * 864e5))))].join(' / ');
  const imgu = {}, lyx = [];
  const pack = b => kept[b].slice().sort((p, q) => (Number(q.last90) || 0) - (Number(p.last90) || 0) || (txt(p.sku) < txt(q.sku) ? -1 : 1)).map(r => {
    const sku = txt(r.sku), msl = x.msl ? x.msl[sku.toUpperCase()] : null, rec = r.rec || {};
    const img = x.thumb && r.image ? x.thumb(r.image) : (r.image || ''); if (img) imgu[sku] = String(img);
    const dv = (day[b] || {})[sku.toUpperCase()] || [];
    if (Number(r.lyw90) || Number(r.lyw30) || dv[0] || dv[1]) lyx.push([sku, nz(dv[0]), nz(dv[1]), nz(r.lyw90), nz(r.lyw30)].join('^'));
    const lym = Array.isArray(r.lym) ? r.lym.slice(0, 12).map(v => (Number(v) || 0) ? String(Number(v)) : '').join(',') : '';
    const recV = Array.from({ length: 6 }, (_, i) => (recL[i] ? nz(rec[recL[i]]) : ''));
    return [sku, txt(r.asin), parents.of(r), colors.of(r), sizes.of(r), subs.of(r), RPL_STATUS[txt(r.status)] || '', txt(r.category),
      r.avgSale == null ? '' : String(Math.round((Number(r.avgSale) || 0) * 100) / 100), r.avgHist ? '1' : '',
      nz(r.last14), nz(r.last30), nz(r.last90), nz(r.totalStock), nz(r.warehouse), nz(r.fulfillable), msl > 0 ? String(msl) : '',
      ...recV, nz(r.inbReceiving), nz(r.awdAvail), nz(r.awdTransit), (Number(r.l90amt) || 0) ? String(Math.round(Number(r.l90amt))) : '', lym,
      Number(r.awdTransit) > 0 && r.inflow && r.inflow.awdDay != null ? String(Math.round(Number(r.inflow.awdDay) || 0)) : '',   // days until the AWD transit lands
      nz(late.reduce((t, c) => t + (Number(rec[c]) || 0), 0))].join('^');   // overdue shipments, held inside totalStock
  }).join(';');
  return { live: 1, asOf: x.asOf || '', today: [now.getFullYear(), now.getMonth(), now.getDate()],
    colors: colors.list.join('|'), subs: subs.list.join('|'), parents: parents.list.join('|'), sizes: sizes.list.join('|'),
    SP: pack('SP'), CPC: pack('CPC'), X: lyx.join(';'), IMGU: imgu, recL: recL.map(c => String(c).replace(/\.$/, '')),
    H: Object.keys(x.hidden || {}).filter(k => x.hidden[k]).map(k => txt(k).toUpperCase()).join('|'),
    daily: dset.length ? { t: dn(0) + ' · so far', y: dn(1), note: 'Today = Amazon.com units ordered on ' + dn(0) + ' (US Pacific day) up to when the orders were last read'
      + ' (' + [...new Set(dset.map(b => x.day[b].at).filter(Boolean).map(a => new Date(a).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' IST'))].slice(0, 1).join('') + '), so it is not a full day. Yesterday = ' + dn(1) + '. Cancelled orders left out.' } : null,
    ...(x.supply ? { sup: ['SP', 'CPC'].flatMap(b => kept[b].map(r => { const k = txt(r.sku).toUpperCase(), p = x.supply.prod[k] || {}; const a = [nz(x.supply.india[k]), nz(p.qty), nz(x.supply.pack(k))];
      return a[0] || a[1] || a[2] !== '1' ? [txt(r.sku), ...a].join('^') : ''; })).filter(Boolean).join(';') } : { supErr: x.supErr || '' }),
    canEdit: !!x.canEdit, saved: x.saved || {}, locks: x.locks || {} };
}

if (typeof document !== 'undefined' && typeof document.createElement === 'function' && $('secPlan') && $('paneRepl') && $('tabRepl') && typeof $('paneRepl').after === 'function') {
  const link = document.createElement('a');
  link.id = 'tabRplan'; link.className = 'nav'; link.href = '#rplan'; link.style.display = 'none';
  link.innerHTML = 'Reorder plan <span class="navbadge" style="background:#7c3aed">NEW</span>';
  if ($('tabRepl').nextSibling) $('secPlan').insertBefore(link, $('tabRepl').nextSibling); else $('secPlan').appendChild(link);

  const pane = document.createElement('div');
  pane.id = 'paneRplan'; pane.className = 'hide';
  pane.innerHTML = `<div class="card" style="padding:7px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      <span style="font-weight:700">Reorder plan</span>
      <span id="rplState" class="muted" style="font-size:12.5px;margin-left:auto"></span>
      <button type="button" class="ghost" id="rplSet" style="padding:7px 13px;font-size:12.5px" title="Production, sea and safety days, plan months, the formulas and the notes">⚙ Settings</button>
      <button type="button" class="ghost" id="rplXlsx" style="padding:7px 13px;font-size:12.5px" title="Download the SKUs in the list below (all of them, after the filters) with the columns that are on">⤓ Export Excel</button>
      <button type="button" class="ghost" id="rplReload" style="padding:7px 13px;font-size:12.5px" title="Read the snapshot and what was saved again, and draw the plan again">Reload</button>
    </div>
    <iframe id="rplFrame" title="Reorder plan" style="width:100%;height:calc(100vh - 170px);min-height:560px;border:0;border-radius:18px;background:#fff"></iframe>`;
  $('paneRepl').after(pane);

  const rplOrigin = () => { try { return new URL(RPL_URL).origin; } catch (e) { return location.origin; } };
  const rplSend = m => { const fr = $('rplFrame'); try { if (fr && fr.contentWindow) fr.contentWindow.postMessage(m, rplOrigin()); } catch (e) { /* frame gone */ } };
  const rplSay = t => { if ($('rplState')) $('rplState').textContent = t || ''; };
  let rplData = null, rplBusy = null, rplShown = false;

  /** Today / yesterday sale per SKU from ERP data (core.repl_day_sales, ERP/database/changes/015). Not there, refused or slow: the plan opens without the two columns. */
  async function rplDay() {
    try {
      const R = window.__R1; if (!R || !R.rpc || typeof auth === 'undefined' || !auth || !auth.currentUser) return null;
      const tok = await auth.currentUser.getIdToken();
      return await Promise.race([R.rpc('repl_day_sales', {}, tok, R.origFetch), new Promise(r => setTimeout(() => r(null), 8000))]);
    } catch (e) { console.warn('[reorder plan] today / yesterday sale not read:', e.message || e); return null; }
  }
  /** India stock (units) and what is being made for Amazon orders (pieces), through Replenishment's own loaders. Either one not
   *  read = null and the reason, and the page says so and shows no shortage — a zero here would ask for goods already being made. */
  async function rplSupply() {
    try {
      if (INDIA_LOADED && !INDIA_AT) { INDIA_LOADED = false; INDIA_PROMISE = null; }      // the last read failed: ask again
      if (INPROD_LOADED && INPROD_ERR) INPROD_LOADED = false;
      const late = await Promise.race([Promise.all([loadIndiaStock(), loadInProdOnce()]).then(() => ''), new Promise(r => setTimeout(() => r('it took more than a minute'), 60000))]);
      const err = late || INPROD_ERR || (INDIA_AT ? '' : 'Finished Goods was not read') || (INPROD_ROWS.length ? '' : 'the order book came back empty');
      return err ? { err } : { supply: { india: INDIA_STOCK, prod: rplAmzProd(INPROD_ROWS), pack: fgiPackOf } };
    } catch (e) { return { err: e.message || String(e) }; }
  }
  /** A saved lock as the page uses it: the units per SKU and the day it was locked. */
  const rplLock = d => ({ q: JSON.parse(d.q), at: new Date(d.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) });
  /** What the page needs, read once per open / Reload: the snapshot, the notes (hidden, MSL), the US set, what was saved. */
  async function rplRead() {
    rplSay('Reading the Replenishment snapshot…');
    await ensureReplData();
    if (typeof ACCESS_ERR !== 'undefined' && ACCESS_ERR) throw new Error(ACCESS_ERR);
    if (!(REPL.SP && REPL.SP.rows && REPL.SP.rows.length) && !(REPL.CPC && REPL.CPC.rows && REPL.CPC.rows.length)) throw new Error('There is no Replenishment snapshot to read yet.');
    /* SKUs that are not on the US marketplace are left out as in Replenishment; that set is 2.6 MB, so 25 s at most. */
    if (typeof loadUsSkus === 'function') { try { await Promise.race([loadUsSkus(), new Promise(r => setTimeout(r, 25000))]); } catch (e) { /* nothing left out then */ } }
    let saved = {}, lockKeys = [];
    try { const s = await getDoc(doc(db, 'repl', 'reorderplan')); if (s.exists()) { const d = s.data() || {}; saved = { hand: d.hand || {}, mult: d.mult || {}, hs: d.hs || {} }; const nowK = new Date().getFullYear() * 12 + new Date().getMonth(); lockKeys = Object.keys(d.lock || {}).filter(k => d.lock[k] && +k >= nowK); } }
    catch (e) { throw new Error('What was saved for this plan could not be read (' + (e.message || e) + ').'); }
    /* a locked month that cannot be read stops the plan: showing it calculated would look as if it had been unlocked */
    const locks = {};
    await Promise.all(lockKeys.map(async k => {
      try { const s = await getDoc(doc(db, 'repl', 'reorderlock_' + k)); locks[k] = rplLock(s.data()); }
      catch (e) { throw new Error('A locked month could not be read (' + (e.message || e) + ').'); }
    }));
    rplSay('Reading India stock and what is in production…');
    const [day, sup] = await Promise.all([rplDay(), rplSupply()]);
    const at = ['SP', 'CPC'].map(b => REPL[b] && REPL[b].at).filter(Boolean).sort((p, q) => q - p)[0];
    return rplBuild({ SP: (REPL.SP && REPL.SP.rows) || [], CPC: (REPL.CPC && REPL.CPC.rows) || [] }, {
      msl: typeof MSL !== 'undefined' ? MSL : {}, hidden: typeof HIDDEN !== 'undefined' ? HIDDEN : {},
      nonUs: typeof isNonUsSku === 'function' ? isNonUsSku : null, thumb: typeof thumbUrl === 'function' ? thumbUrl : null,
      recCols: { SP: (REPL.SP && REPL.SP.recCols) || [], CPC: (REPL.CPC && REPL.CPC.recCols) || [] },
      asOf: at && at.toLocaleDateString ? at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '', canEdit: rplCanEdit(), saved, locks, day, supply: sup.supply, supErr: sup.err });
  }
  /** Open (or Reload): read, then show the frame; the page asks for the data when it has loaded. */
  function rplLoad(force) {
    if (rplBusy) return rplBusy;
    if (rplShown && !force) return Promise.resolve();
    rplBusy = rplRead().then(d => {
      rplData = d; rplShown = true;
      const n = (d.SP ? d.SP.split(';').length : 0) + (d.CPC ? d.CPC.split(';').length : 0);
      rplSay(`Snapshot of ${d.asOf || '—'} · ${n.toLocaleString('en-IN')} SKUs · ${d.canEdit ? 'you can edit' : 'view only'}`);
      $('rplFrame').src = RPL_URL + '?t=' + Date.now();
    }).catch(e => { rplData = null; rplSay('Could not open: ' + (e.message || e)); rplSend({ type: 'rplan-error', error: e.message || String(e) }); })
      .finally(() => { rplBusy = null; });
    return rplBusy;
  }
  /* Reload reads what was saved again and draws again. The snapshot in hand is kept: Replenishment's own Refresh is what reads Amazon. */
  $('rplReload').onclick = () => rplLoad(true);
  /* These two act inside the plan page. */
  $('rplSet').onclick = () => rplSend({ type: 'rplan-do', what: 'settings' });
  $('rplXlsx').onclick = () => rplSend({ type: 'rplan-do', what: 'xlsx' });

  /* Saves, one after another, so two quick changes cannot overtake each other. */
  let rplChain = Promise.resolve();
  const rplQueue = work => { rplChain = rplChain.then(work).then(() => rplSend({ type: 'rplan-saved', ok: true }), e => rplSend({ type: 'rplan-saved', ok: false, error: e.message || String(e) })); };
  const rplPlain = (o, depth) => !!o && typeof o === 'object' && !Array.isArray(o) && (depth || 0) < 6 && Object.keys(o).every(k => { const v = o[k];
    return typeof k === 'string' && k.length <= 200 && !/[\/.]/.test(k) && (v === null || typeof v === 'number' || (typeof v === 'object' && rplPlain(v, (depth || 0) + 1))); });
  window.addEventListener('message', e => {
    if (e.origin !== rplOrigin() || e.source !== $('rplFrame').contentWindow || !e.data) return;
    const d = e.data;
    if (d.type === 'rplan-ready') { if (rplData) rplSend({ type: 'rplan-data', rd: rplData }); else rplSend({ type: 'rplan-wait', text: 'Reading the Replenishment data…' }); return; }
    if (d.type === 'rplan-xlsx') {
      try {
        const s = d.sheet || {}, head = (s.head || []).map(String), rows = (s.rows || []).map(r => r.map(v => (typeof v === 'number' ? v : String(v == null ? '' : v))));
        if (!head.length || !rows.length) throw new Error('there is nothing to export');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([p1Xlsx([{ name: 'Reorder plan', head, rows }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        const now = new Date();
        a.download = String(s.name || 'reorder-plan').replace(/[^a-z0-9-]+/gi, '-') + '-' + [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-') + '.xlsx';
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        rplSend({ type: 'rplan-xlsx-done', ok: true, n: rows.length });
      } catch (x) { rplSend({ type: 'rplan-xlsx-done', ok: false, error: x.message || String(x) }); }
      return;
    }
    if (d.type === 'rplan-lock') {
      /* one document per month (all its SKUs, ~100 KB); repl/reorderplan.lock says which months are locked. Unlock only takes the month off that list. */
      const no = error => rplSend({ type: 'rplan-locked', ok: false, error }), key = d.key;
      if (!rplCanEdit()) return no('you do not have “Edit projections”');
      if (!Number.isInteger(key) || key < 24000 || key > 25200) return no('that month is not known');
      let q = null;
      if (d.q != null) {
        try { q = JSON.parse(d.q); } catch (x) { q = null; }
        if (!q || typeof q !== 'object' || Array.isArray(q) || !Object.keys(q).length || String(d.q).length > 700000 || !Object.keys(q).every(k => typeof q[k] === 'number' && q[k] >= 0)) return no('the numbers to lock were not in a form the ERP takes');
      }
      const at = new Date().toISOString(), by = ME.email || '', body = { q: d.q, at, by };
      rplChain = rplChain.then(async () => {
        if (q) await fsSetDoc(doc(db, 'repl', 'reorderlock_' + key), body);
        await fsSetDoc(doc(db, 'repl', 'reorderplan'), { lock: { [key]: q ? 1 : null }, at, by }, { merge: true });
      }).then(() => rplSend({ type: 'rplan-locked', ok: true, lock: q ? rplLock(body) : null }), x => no(x.message || String(x)));
      return;
    }
    if (d.type !== 'rplan-save' && d.type !== 'rplan-hide') return;
    if (!rplCanEdit()) { rplSend({ type: 'rplan-saved', ok: false, error: 'you do not have “Edit projections”' }); return; }
    if (!rplPlain(d.patch)) { rplSend({ type: 'rplan-saved', ok: false, error: 'the change was not in a form the ERP takes' }); return; }
    if (d.type === 'rplan-save' && (d.key === 'hand' || d.key === 'mult' || d.key === 'hs')) {
      rplQueue(() => fsSetDoc(doc(db, 'repl', 'reorderplan'), { [d.key]: d.patch, at: new Date().toISOString(), by: ME.email || '' }, { merge: true }));
    } else if (d.type === 'rplan-hide') {
      /* the Replenishment tab's own list: the same write as its "Edit hidden list" (priority.js saveHidden) */
      const patch = {}; Object.keys(d.patch).forEach(k => { let sku = k; try { sku = decodeURIComponent(k); } catch (x) { /* as sent */ } sku = String(sku).trim().toUpperCase(); if (sku && !/[\/.]/.test(sku)) patch[sku] = d.patch[k] ? 1 : null; });
      if (!Object.keys(patch).length) { rplSend({ type: 'rplan-saved', ok: false, error: 'a SKU with a dot or a slash cannot be hidden from here — use Replenishment → Edit hidden list' }); return; }
      rplQueue(async () => {
        await fsSetDoc(doc(db, 'repl', 'prodstatus'), { hidden: patch }, { merge: true });
        if (typeof HIDDEN !== 'undefined') Object.keys(patch).forEach(k => { if (patch[k]) HIDDEN[k] = 1; else delete HIDDEN[k]; });
        if (typeof R_VER !== 'undefined') R_VER++;      // Replenishment draws its rows again the next time it is opened
      });
    }
  });

  const rplIsMine = h => /^#rplan(\?|$)/.test(String(h || ''));
  const rplShowTabReal = showTab;
  let rplBooted = false;
  showTab = function (which) {
    link.style.display = rplMay() ? '' : 'none';
    /* the first screen after sign-in: a link to #rplan lands here, not on the default */
    if (!rplBooted && typeof ME !== 'undefined' && ME && ME.email) { rplBooted = true; if (rplIsMine(RPL_START) && rplMay() && which !== 'rplan') which = 'rplan'; }
    if (which !== 'rplan' || !rplMay()) {
      pane.classList.add('hide'); link.classList.remove('on');
      return rplShowTabReal(which === 'rplan' ? 'repl' : which);
    }
    document.querySelectorAll('[id^="pane"]').forEach(el => el.classList.toggle('hide', el !== pane));
    document.querySelectorAll('.side a.nav.on, #secPlan a.nav.on').forEach(el => el.classList.remove('on'));
    link.classList.add('on');
    if (TAB_NOW && TAB_NOW !== 'rplan' && typeof tabShed === 'function') tabShed(TAB_NOW);
    TAB_NOW = 'rplan';
    $('pageTitle').textContent = 'Reorder plan';
    try { document.title = 'Reorder plan · Ridhi Operations'; if (!rplIsMine(location.hash)) history.pushState(null, '', '#rplan'); } catch (e) { /* only the address */ }
    if (typeof navOpenFor === 'function') navOpenFor('repl');
    if (typeof topbarSync === 'function') topbarSync();
    if (typeof mobSync === 'function') { try { mobSync('repl'); } catch (e) { /* the phone bar only */ } }
    rplLoad(false);
  };
  link.onclick = e => { e.preventDefault(); showTab('rplan'); };
  /* Back / Forward, or a link pasted into this tab: nav.js does not know #rplan. */
  window.addEventListener('hashchange', () => { if (rplIsMine(location.hash) && typeof ME !== 'undefined' && ME && ME.email && TAB_NOW !== 'rplan') showTab('rplan'); });
}
