/* ================= FINISHED GOODS: PHOTOSHOOT DEMAND (Ravi, 14 Dec) =================
 * Ravi: "jis sku me mujhe photoshoot ke liye product chahiye uske liye sales team apni demand add kar sake — abhi jo data h wo kam ka nahi h".
 * The Photoshoot screen (fg-shoot-requests.js) listed every SKU that can be shot, 1,269 of them, nearly all with nothing to do. Now the
 * sales team says WHICH SKUs it needs a product for, how many pieces, by when and why — Add demand on that screen — and the screen opens on
 * those SKUs. A demand is a wish, not a movement: nothing is issued by it. The photo shoot team still asks for the pieces with Request and
 * the store still approves, as before.
 *
 * A demand for a SKU with NO stock (Ravi, 14 Dec: "yes") is a need for production: the line says "Needs making", with the pieces still to
 * make (demand less what the store holds). The "Needs making" view and Export give production that list.
 *   pt_fgiSettings/_shootDemand/<id> = { id, sku, pcs, needBy (yyyy-mm-dd or ''), why, by, at, status: open | done | cancelled,
 *                                        closedBy, closedAt }
 * Who: the right fgshootdemand (Access page: "Finished Goods — add photoshoot demand") or an admin adds. The person who added a demand,
 * anyone who may enter stock, or an admin closes it: Shot (done) or Cancel. Several demands for one SKU add up.
 *
 * WHEN SOMETHING GOES WRONG: loud, to the user — a demand that cannot be saved (nothing changes), a SKU not in the Master Database, a
 * close that cannot be saved, a demand somebody else already closed.
 * Needs the photoshoot-requests switch (shrOn): without it the screen, and so this, is not offered. */
const SHD_PATH = 'pt_fgiSettings/_shootDemand';
const SHD_RIGHT = 'fgshootdemand';
const SHD_SAVE_MS = 30 * 1000;
const SHD_NO_ADD = 'Only the sales team can add photoshoot demand. Ask an admin to tick "Finished Goods — add photoshoot demand" on the Access page.';

const shdCanAdd = () => !spIsVendor() && !!(ME.admin || (ME.tabs || []).includes(SHD_RIGHT));
const shdAll = () => Object.values((FGI.set || {})._shootDemand || {}).filter(q => q && q.id && q.sku);
const shdById = id => shdAll().find(q => q.id === id) || null;
const shdOpen = () => shdAll().filter(q => q.status === 'open');
const shdOpenOf = sku => shdOpen().filter(q => shpHoldKey(q.sku) === shpHoldKey(sku));
const shdDmy = iso => /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? String(iso).split('-').reverse().join('-') : '';

/** What the screen says about one SKU's open demands and the pieces the store holds. dems: its open demands; stock: pieces in the store.
 *  pcs: all demanded; make: pieces still to make (never below 0); state: '' with no demand, 'make' with nothing in store, 'part', 'ready'. */
function shdFields(dems, stock) {
  const pcs = (dems || []).reduce((n, q) => n + (Number(q.pcs) || 0), 0), held = Math.max(0, Number(stock) || 0);
  const make = Math.max(0, pcs - held);
  const state = !pcs ? '' : (held <= 0 ? 'make' : (make > 0 ? 'part' : 'ready'));
  const needBy = (dems || []).map(q => String(q.needBy || '')).filter(Boolean).sort()[0] || '';
  return { dem: pcs, make, state, needBy, demands: dems || [] };
}
const shdStateText = f => ({ make: `Needs making · ${nf(f.make)} pcs`, part: `${nf(f.dem - f.make)} in store · make ${nf(f.make)} more`, ready: 'In store · ready' }[f.state] || '');

/** The scope choice on screen; a screen without the box (the old page) lists every SKU on the list, as before. */
const shdScope = () => { const el = $('shdScope'); return el && el.value ? el.value : 'all'; };
/** The rows the scope choice leaves in: SKUs with demand (the default), those that need making, or every SKU on the list. */
function shdScoped(rows, scope) {
  if (scope === 'all') return rows;
  if (scope === 'make') return rows.filter(r => r.make > 0);
  return rows.filter(r => r.dem > 0);
}

/* ---- adding ---- */
function shdOpenAdd() {
  if (!shdCanAdd()) return shrSay(SHD_NO_ADD, true);
  ptOpenDialog({
    title: 'Photoshoot demand',
    note: 'Which SKU do you need a product for, for a photoshoot? The photo team and the store see it. If the store has none, it goes to production as a need to make.',
    fields: [{ key: 'sku', label: 'SKU', list: [...mdbIndex().values()].map(m => m.sku), span: true },
      { key: 'pcs', label: 'Pieces needed', type: 'number', min: 1, step: 1, value: '1' },
      { key: 'needBy', label: 'Needed by (optional)', type: 'date' },
      { key: 'why', label: 'Why / which shoot (optional)', span: true }],
    saveLabel: 'Add demand',
    onSave: v => shdAddSave(v.sku, v.pcs, v.needBy, v.why),
  });
}
async function shdAddSave(skuIn, pcsIn, needBy, why) {
  if (!shdCanAdd()) return SHD_NO_ADD;
  const sku = obUC(skuIn), pcs = Math.floor(Number(pcsIn));
  if (!sku) return 'Say which SKU you need.';
  if (!fgiMaster(sku).sku) return `${sku} is not in the Master Database.`;
  if (!(pcs >= 1)) return `${sku}: pieces must be a whole number, 1 or more.`;
  const by = /^\d{4}-\d{2}-\d{2}$/.test(String(needBy || '')) ? String(needBy) : '';
  const rec = { id: fgiNewId('SHD'), sku, pcs, needBy: by, why: String(why || '').trim(), by: ME.email, at: new Date().toISOString(), status: 'open' };
  try { await ptPatch({ [SHD_PATH + '/' + rec.id]: rec }, { timeoutMs: SHD_SAVE_MS }); }
  catch (e) { console.warn('Photoshoot demand: save failed for ' + sku + ' —', e); return 'The demand could not be saved. Nothing was added. Try again.'; }
  shdKeep(rec);
  renderFgi();
  shrSay(`Demand added: ${nf(pcs)} × ${sku}${fgiOf(sku).current > 0 ? '' : ' — none in store, so production sees it as a need to make'}.`);
  return '';
}
/** Keep a saved demand on screen without reading the settings again. */
function shdKeep(rec) {
  const next = Object.assign({}, (FGI.set || {})._shootDemand); next[rec.id] = rec;
  FGI.set = Object.assign({}, FGI.set, { _shootDemand: next });
}

/* ---- closing ---- */
const shdMayClose = q => !!(q && (ME.admin || shrCanDecide() || (q.by && q.by === ME.email)));
/** Shot = the demand is met; Cancel = not needed any more. '' when done. */
async function shdClose(id, status) {
  const q = shdById(id);
  if (!q) return shrSay('That demand is not on the list any more. Refresh the screen.', true);
  if (q.status !== 'open') return shrSay('That demand was already closed. Refresh the screen to see it.', true);
  if (!shdMayClose(q)) return shrSay('Only the person who added it, the store team or an admin can close a demand.', true);
  const next = Object.assign({}, q, { status, closedBy: ME.email, closedAt: new Date().toISOString() });
  try { await ptPatch({ [SHD_PATH + '/' + id]: next }, { timeoutMs: SHD_SAVE_MS }); }
  catch (e) { console.warn('Photoshoot demand: close failed for ' + q.sku + ' —', e); return shrSay('The demand could not be closed. Nothing changed. Try again.', true); }
  shdKeep(next);
  renderFgi();
  shrSay(`${q.sku}: demand of ${nf(q.pcs)} ${status === 'done' ? 'marked as shot' : 'cancelled'}.`);
}

/** The Demand cell of a SKU's row: each open demand with who, by when, why, and its close buttons. */
function shdCellHtml(f) {
  if (!f.demands.length) return '<span class="muted">—</span>';
  return f.demands.map(q => `<div style="white-space:normal;margin:0 0 3px"><b>${nf(q.pcs)}</b> <span class="muted" style="font-size:11.5px">${esc(shrWho(q.by))}`
    + `${q.needBy ? ' · by ' + esc(shdDmy(q.needBy)) : ''}${q.why ? ' · ' + esc(q.why) : ''}</span>`
    + (shdMayClose(q) ? ` <button type="button" class="ghost" data-shdclose="${esc(q.id)}" data-shdhow="done" title="The photoshoot is done — close this demand" style="padding:0 6px;font-size:11px">Shot</button>`
      + `<button type="button" class="ghost" data-shdclose="${esc(q.id)}" data-shdhow="cancelled" title="Not needed any more" style="padding:0 6px;font-size:11px">✕</button>` : '') + '</div>').join('');
}
