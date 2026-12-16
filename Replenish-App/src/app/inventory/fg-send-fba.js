/* ================= FINISHED GOODS: THE SEND TO FBA TAB =================
 * Business rule (Umesh, 16 Dec): Send to FBA is only for Amazon's FBA. It shows the SKUs that have an Amazon FBA need — the Air, Sea
 * and AWD requirement — with what is in stock, and nothing else: no Custom, Photoshoot, Excess or FBA Packed column, and no Entry,
 * Edit or Delete on the rows. The FBA team ticks SKUs and presses Make FBA list (a part of the need is fine: each box takes fewer
 * pieces), or imports a list from Excel.
 *
 * TWO ACCOUNTS, NEVER MIXED. The box on the right picks Ridhi FBA, CPC FBA or both. With one picked, only that account's SKUs show;
 * a SKU of the other brand cannot be ticked because it is not there. With both shown, ticking a SKU of the other account than the
 * ones already ticked is refused with the reason, and so is "tick all". The same rule stands behind the form and the Excel import
 * (fblAccountWhy in fba-lists.js), so a wrong list cannot be made from anywhere.
 *
 * IMPORT FROM EXCEL: Account · Lane · SKU · Pieces, one row per SKU. Every row is checked as the Make FBA list box checks it
 * (SKU in the master, whole pieces, account is the SKU's own, lane Air / Sea / AWD, pieces within what the lane may take). One bad
 * row writes nothing. A list is made per account and lane; each has an id made from the file name, so pressing Save twice after a
 * dropped connection makes nothing twice.
 *
 * WHEN SOMETHING GOES WRONG:
 *   loud, to the user — a refused tick says why on the message line; a bad sheet row says why in the preview; a list the store
 *   cannot give is refused by the same check as the form's, naming the list that was refused and the ones already made.
 *   quiet, with a console line — the "can it be given" look-ahead in the preview (stock not read): the save checks it again.
 * Everything here is shown only on the new page's Send to FBA tab with FBA lists on (fgtShown + fblvMayList). */
const FGS_ACCOUNT_OF = { SP: 'Ridhi FBA', CPC: 'CPC FBA' };
const FGS_LANE_WORD = { air: 'air', sea: 'sea', awd: 'awd' };

const fgsTab = () => typeof fgtShown === 'function' && fgtShown() && FGTAB.tab === 'send';
/** The account picked on the right: 'Ridhi FBA', 'CPC FBA', or '' for both. */
const fgsPicked = () => FGS_ACCOUNT_OF[($('fgaView') || {}).value] || '';
const fgsMay = () => typeof fblvMayList === 'function' && fblvMayList();
const fgsSay = (text, bad) => { const el = $('fgMsg'); if (el) { el.className = bad ? 'err' : 'muted'; el.textContent = text; } };
/** 'Ridhi FBA' / 'CPC FBA' for a SKU by its brand, '' when its brand names neither. */
const fgsAccountOfSku = sku => (typeof fgiFbaAcctFor === 'function' ? fgiFbaAcctFor(obUC(sku)) : '');

/** The rows this tab lists: SKUs with an Air, Sea or AWD need (for the account picked), of that account's brand. */
function fgsRows(rows) {
  const picked = fgsPicked();
  return rows.filter(r => r.alloc && (r.alloc.air + r.alloc.sea + r.alloc.awd) > 0)
    .filter(r => { const a = fgsAccountOfSku(r.sku); return !picked || !a || a === picked; });
}

/** Show or hide this tab's own button; called by renderFgi. */
function fgsSync() {
  const b = $('fgFbaImport');
  if (b) b.classList.toggle('hide', !(fgsTab() && fgsMay()));
  /* ONE ACCOUNT AT A TIME (Umesh, 16 Dec: "only Ridhi and CPC"): on this tab the box has no "both" choice. It opens on Ridhi FBA;
   * on the other tabs the box is as it was. Setting it here redraws once, with the account named. */
  const sel = $('fgaView'); if (!sel || !sel.options) return;
  const both = [...sel.options].find(o => o.value === '');
  if (!both) return;
  const send = fgsTab();
  both.disabled = send; both.hidden = send;
  if (send && sel.value === '') { sel.value = 'SP'; if (typeof renderFgi === 'function') renderFgi(); }
}

/* ---- the list ---- */
function fgsDrawList(rows, sought) {
  const canTick = fgsMay();
  const allOn = canTick && rows.slice(0, 600).length > 0 && rows.slice(0, 600).every(r => FGI_PICK.stock.has(r.sku));
  const head = fgiStockHead(['SKU', 'Image', 'Brand', 'Item', 'Colour', 'Size', 'In Stock', 'FBA Air', 'FBA Sea', 'FBA AWD'],
    canTick ? `<th><input type="checkbox" data-fgall="stock"${allOn ? ' checked' : ''} title="Tick every SKU shown"></th>` : '');
  const tick = r => (canTick ? `<input type="checkbox" data-fgpick="${esc(r.sku)}"${FGI_PICK.stock.has(r.sku) ? ' checked' : ''} aria-label="Tick ${esc(r.sku)}">` : '<span></span>');
  const row = r => '<tr>' + (canTick ? `<td>${tick(r)}</td>` : '')
    + `<td class="frz" style="text-align:left;font-family:ui-monospace,monospace">${esc(r.sku)}</td>`
    + ptImgCell(r.sku)
    + `<td>${esc(r.brand)}</td><td>${esc(r.subtype || r.articleType) || '<span class="muted">not in the master DB</span>'}</td>`
    + `<td>${esc(r.color)}</td><td>${esc(r.size)}</td>`
    + `<td class="num" style="font-weight:700">${nf(Math.max(0, r.current))}${fgaScannedNote(r)}</td>`
    + ['air', 'sea', 'awd'].map(k => `<td class="num">${fgaNum(r.alloc[k])}</td>`).join('') + '</tr>';
  const card = r => '<tr><td class="fg-mc">' + tick(r)
    + `<div class="fg-mc-img" data-img="${esc(obUC(r.sku))}" data-imgpx="64">${ptImgInner(r.sku, 64)}</div>`
    + `<div class="fg-mc-main"><div class="fg-mc-sku">${esc(r.sku)}</div><div class="fg-mc-what">${esc([r.subtype || r.articleType, r.color, r.size].filter(Boolean).join(' · '))}</div>`
    + `<div class="fg-mc-tags">${r.brand ? `<span class="muted">${esc(r.brand)}</span>` : ''}</div></div>`
    + `<div class="fg-mc-qty">${nf(Math.max(0, r.current))}<small>in stock</small>${fgaScannedNote(r)}</div>`
    + `<div class="fg-mc-figs"><span>Air <b>${nf(r.alloc.air)}</b></span><span>Sea <b>${nf(r.alloc.sea)}</b></span><span>AWD <b>${nf(r.alloc.awd)}</b></span></div></td></tr>`;
  fgiDrawRows(rows, { head, row, card, sought });
}
/** The line above the list, after fgiStockNote has written its own. */
function fgsNote(rows) {
  const need = ['air', 'sea', 'awd'].map(k => rows.reduce((t, r) => t + r.alloc[k], 0));
  fgsSay(`${nf(rows.length)} SKU(s) with an FBA need${fgsPicked() ? ' for ' + fgsPicked() : ' (Ridhi FBA and CPC FBA)'} · need: Air ${nf(need[0])} · Sea ${nf(need[1])} · AWD ${nf(need[2])}`
    + ' · tick SKUs and press Make FBA list — a part of the need is fine, or import a list from Excel'
    + (fgsPicked() ? '' : ' · pick Ridhi FBA or CPC FBA on the right to tick a whole account'));
}

/* ---- ticks that would mix the two accounts ---- */
/** Why this tick (a SKU) or "tick all" cannot be made now, or ''. */
function fgsTickWhy(target) {
  const picked = fgsPicked();
  /* A checkbox is already in its new state when its click is heard: checked now means this press is a tick. */
  const all = target.closest('[data-fgall]');
  if (all) return picked || !all.checked ? '' : 'Pick Ridhi FBA or CPC FBA on the right first — one list is for one account, so "tick all" needs one account.';
  const box = target.closest('[data-fgpick]'); if (!box || !box.checked) return '';   // un-ticking is always fine
  const sku = box.getAttribute('data-fgpick'), mine = fgsAccountOfSku(sku);
  const other = [...FGI_PICK.stock].map(fgsAccountOfSku).find(a => a && mine && a !== mine);
  return other ? `${sku} is a ${mine === 'CPC FBA' ? 'CPC' : 'Ridhi'} article and the SKUs ticked are for ${other} — one list is for one account. Make that list first, or un-tick them.` : '';
}
if ($('fgTable') && $('fgTable').addEventListener) $('fgTable').addEventListener('click', e => {
  if (!fgsTab()) return;
  let why = '';
  try { why = fgsTickWhy(e.target); } catch (err) { console.warn('Send to FBA: the tick check could not run:', err && err.message || err); }
  if (!why) return;
  e.preventDefault(); e.stopImmediatePropagation();
  fgsSay(why, true);
}, true);

/* ---- import a list from Excel ---- */
let FGS_XL = null;
const FGS_COLS = [['account', 'Account', ['account', 'fba account', 'fba']], ['lane', 'Lane', ['lane', 'mode', 'air/sea/awd']],
  ['sku', 'SKU', ['sku']], ['qty', 'Pieces', ['pieces', 'pcs', 'qty', 'quantity']]];
function fgsTemplate() {
  const bytes = recipeXlsx([FGS_COLS.map(c => c[1])], { name: 'FBA list', freeze: 1, cols: {} });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `fba-list-${dToday()}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}
/** The sheet's rows read into { line, account, lane, sku, qty }, or { err }. */
function fgsRead(rows) {
  let h = -1;
  for (let i = 0; i < Math.min(15, (rows || []).length); i++) {
    const low = (rows[i] || []).map(x => String(x == null ? '' : x).trim().toLowerCase());
    if (low.includes('sku') && (low.includes('pieces') || low.includes('qty') || low.includes('pcs') || low.includes('quantity'))) { h = i; break; }
  }
  if (h < 0) return { err: 'No header row with SKU and Pieces — download the template and fill that.' };
  const low = rows[h].map(x => String(x == null ? '' : x).trim().toLowerCase()), ix = {};
  FGS_COLS.forEach(([k, , names]) => { ix[k] = -1; for (const n of names) { const i = low.indexOf(n); if (i >= 0) { ix[k] = i; break; } } });
  if (ix.sku < 0 || ix.qty < 0) return { err: 'The sheet needs a SKU column and a Pieces column — download the template and fill that.' };
  const cell = (r, k) => (ix[k] >= 0 ? String(r[ix[k]] == null ? '' : r[ix[k]]).trim() : '');
  const out = [];
  rows.slice(h + 1).forEach((r, i) => {
    if (!(r || []).some(x => String(x == null ? '' : x).trim())) return;
    out.push({ line: h + 2 + i, account: cell(r, 'account'), lane: cell(r, 'lane'), sku: obUC(cell(r, 'sku')), qty: cell(r, 'qty') });
  });
  return { rows: out };
}
const fgsAccountWord = t => (/cpc/i.test(t) ? 'CPC FBA' : (/ridhi|rbp/i.test(t) || /^sp$/i.test(String(t).trim()) ? 'Ridhi FBA' : ''));
const fgsLaneWord = t => { const s = String(t || '').toLowerCase(); return /awd/.test(s) ? 'awd' : (/sea/.test(s) ? 'sea' : (/air/.test(s) ? 'air' : '')); };

/** Every row checked; the lists to make, one per account and lane. */
function fgsPlan(list, fileName) {
  const known = new Set((PTG.mdb || []).map(r => r && obUC(r.sku)));
  let book = null; try { book = fgaBook(); } catch (e) { console.warn('Send to FBA: the stock look-ahead could not be read; the save checks it:', e && e.message || e); }
  const taken = new Map(), groups = new Map();
  const items = (list || []).map(v => {
    const it = { v, err: '' };
    const qty = /^\d+$/.test(String(v.qty).replace(/\.0+$/, '')) ? parseInt(v.qty, 10) : NaN;
    const own = fgsAccountOfSku(v.sku), said = v.account ? fgsAccountWord(v.account) : '';
    const account = said || own, lane = fgsLaneWord(v.lane);
    if (!v.sku) it.err = 'Put in the SKU.';
    else if (!known.has(v.sku)) it.err = `${v.sku} is not in the master database.`;
    else if (!isFinite(qty) || qty < 1) it.err = 'Put in how many pieces — a whole number, 1 or more.';
    else if (v.account && !said) it.err = `"${v.account}" is not an FBA account — write Ridhi FBA or CPC FBA.`;
    else if (!account) it.err = 'Say the account — Ridhi FBA or CPC FBA (this SKU\'s brand does not name one).';
    else if (own && own !== account) it.err = `${v.sku} is a ${own === 'CPC FBA' ? 'CPC' : 'Ridhi'} article — it can only go on ${own}, not ${account}.`;
    else if (!lane) it.err = 'Say the lane — Air, Sea or AWD.';
    if (!it.err && book && typeof fblvCap === 'function') {
      try {
        const key = `${v.sku}|${account}|${lane}`, cap = fblvCap(v.sku, account, lane, book) - (taken.get(key) || 0);
        if (qty > cap) it.err = `${v.sku} can take ${nf(Math.max(0, cap))} piece(s) for ${account} ${FBLV_LANE_NAMES[lane]}, not ${nf(qty)}.`;
        else taken.set(key, (taken.get(key) || 0) + qty);
      } catch (e) { console.warn('Send to FBA: a row could not be looked ahead; the save checks it:', e && e.message || e); }
    }
    if (it.err) return it;
    it.rec = { account, lane, sku: v.sku, qty };
    const gk = account + '|' + lane;
    if (!groups.has(gk)) groups.set(gk, { account, lane, id: lstKey(`FBL-XL-${fileName || 'sheet'}-${account}-${lane}`), lines: [] });
    groups.get(gk).lines.push({ sku: v.sku, qty });
    return it;
  });
  const bad = items.filter(x => x.err), good = items.filter(x => !x.err);
  return { items, good, bad, groups: bad.length ? [] : [...groups.values()] };
}

function fgsShow(name) {
  const p = FGS_XL; if (!p || !$('fgsOut')) return;
  const pcs = p.good.reduce((t, x) => t + x.rec.qty, 0);
  $('fgsOut').innerHTML = `<div style="margin-bottom:8px;font-size:13px"><b>${esc(name || '')}</b> · ${nf(p.items.length)} row(s) · `
    + `<span style="color:var(--accent);font-weight:700">${nf(p.good.length)} ready (${nf(pcs)} pcs)</span>`
    + (p.bad.length ? ` · <span style="color:var(--bad);font-weight:700">${nf(p.bad.length)} to fix — nothing is saved until they are</span>`
      : ` · ${nf(p.groups.length)} list(s) will be made`) + '</div>'
    + '<div class="xlwrap" style="max-height:52vh;overflow:auto"><table class="xl" style="font-size:12px"><thead><tr>'
    + '<th class="num">Row</th><th style="text-align:left">Account</th><th>Lane</th><th style="text-align:left">SKU</th><th class="num">Pieces</th><th style="text-align:left">Result</th></tr></thead><tbody>'
    + p.items.map(x => { const r = x.rec, v = x.v;
      return `<tr><td class="num">${v.line}</td><td style="text-align:left">${esc(r ? r.account : v.account)}</td><td>${esc(r ? FBLV_LANE_NAMES[r.lane] : v.lane)}</td>`
        + `<td style="text-align:left;font-family:ui-monospace,monospace">${esc(v.sku)}</td><td class="num">${esc(r ? nf(r.qty) : v.qty)}</td>`
        + `<td style="text-align:left;white-space:normal;max-width:420px">${x.err ? `<span style="color:var(--bad)">${esc(x.err)}</span>` : '<span style="color:var(--accent);font-weight:700">ok</span>'}</td></tr>`; }).join('')
    + '</tbody></table></div>';
}

function fgsImportOpen() {
  if (!fgsMay()) return fgsSay('Only the FBA team can make FBA lists.', true);
  FGS_XL = null;
  ptOpenDialog({
    title: 'Import FBA lists from Excel',
    wide: true,
    note: 'One row per SKU: Account (Ridhi FBA or CPC FBA), Lane (Air, Sea or AWD), SKU, Pieces. A list is made for each account and lane. '
      + 'Every row is checked as Make FBA list checks it, a SKU can only go on its own account, and nothing is written unless every row passes. '
      + 'Fewer pieces than the need is fine.',
    html: `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" id="fgsTpl" class="ghost">Download template</button>
        <button type="button" id="fgsPick">Choose the filled sheet…</button>
        <input id="fgsFile" type="file" accept=".xlsx,.csv" style="display:none"></div>
      <div id="fgsOut" style="margin-top:12px"></div>`,
    onSave: () => fgsImportSave(),
    saveLabel: 'Make the lists',
  });
  $('fgsTpl').onclick = fgsTemplate;
  $('fgsPick').onclick = () => $('fgsFile').click();
  $('fgsFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    let rows;
    try { rows = await pkReadFile(file); } catch (err) { ptDlgMsg('Could not read that file: ' + (err.message || err), true); return; }
    const read = fgsRead(rows);
    if (read.err) { FGS_XL = null; $('fgsOut').innerHTML = ''; ptDlgMsg(read.err, true); return; }
    FGS_XL = fgsPlan(read.rows, file.name);
    ptDlgMsg('');
    fgsShow(file.name);
  };
}

async function fgsImportSave() {
  if (!fgsMay()) return 'Only the FBA team can make FBA lists.';
  const p = FGS_XL;
  if (!p) return 'Choose the filled sheet first.';
  if (p.bad.length) return `${nf(p.bad.length)} row(s) need fixing — correct them in the sheet and choose it again. Nothing has been saved.`;
  if (!p.groups.length) return 'The sheet has no rows.';
  const unread = typeof fblvReread === 'function' ? await fblvReread() : '';   // the stock and the lists, as they are now
  if (unread) return unread;
  const made = [];
  for (const g of p.groups) {
    const refused = await fblMake({ id: g.id, account: g.account, lane: g.lane, lines: g.lines });
    if (refused) return (made.length ? `${nf(made.length)} list(s) were made (${made.join(', ')}). ` : 'Nothing was saved. ')
      + `${g.account} · ${FBLV_LANE_NAMES[g.lane]} was refused: ${refused}`;
    made.push(`${g.account} · ${FBLV_LANE_NAMES[g.lane]}`);
  }
  renderFgi();
  fgsSay(`${nf(made.length)} FBA list(s) made from the sheet: ${made.join(', ')}. Pack and ship them on FBA Dispatch.`);
  return '';
}
if ($('fgFbaImport')) $('fgFbaImport').addEventListener('click', fgsImportOpen);
