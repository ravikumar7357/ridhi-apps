/* ================= PRINTER'S NEW PAGE · SEND AND CANCEL (the saves) =================
 * "Send and make challan" writes the printer's challan (pt_vendorChallans/<code>/<DC-…>, the Daily challan's shape) and its sent
 * batches on the orders (pt_vendorOrders/<code>/<id>/vSent) in ONE update, so there is never one without the other. What is over
 * the order is a batch of its own waiting for approval (vpVsSplit), as on the Vendor Portal. "Cancel delivery" strikes the
 * batches off, never deletes them, and only while nothing of the delivery is received or approved.
 * MONEY AND STOCK: both read the orders and our cloth challans again just before writing, so a screen that is behind can never
 * send past the cloth or cancel what has arrived. A retry or double press saves once: the delivery keeps its number and batch ids,
 * and a number already on the orders counts as saved. WHEN IT FAILS: said on screen with the printer's code; what was typed stays. */

/** A printer's own sign-in, or in UAT an admin acting as the printer (vendor-page-uat.js). */
const vpgMaySave = () => vpVsCan() || vpgActing();

/** The printer's orders and challans as the database holds them now. */
async function vpgReadFresh() {
  const [branch, challans] = await Promise.all([ptGet('pt_vendorOrders/' + VP.code), ptGet('pt_vendorChallans/' + VP.code)]);
  const orders = flowVpHoldApply(vpPortalRows(ptList(branch || {})));
  return { orders, challans: challans || {}, data: vlnForPrinter({ code: VP.code, name: VP.name, orders, copies: pclCopies(challans) }) };
}

/* ---- send ---- */
const vpgBatchKey = () => 'vs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
/** The order and line behind a screen line "<order id>|<line number>". */
function vpgOrderLine(orders, id) {
  const [orderId, index] = id.split('|'), o = orders.find(x => x.id === orderId);
  return { o, l: o && voLines(o)[+index] };
}
/* The same lines and quantities, in whatever order they were typed. */
const vpgSignature = wanted => JSON.stringify(wanted.map(d => [d.l.id, d.q]).sort());
/** The delivery being sent: the same number and ids for as long as the same figures are being sent. */
function vpgPendingFor(wanted, challans) {
  const signature = vpgSignature(wanted);
  const p = VPG.pending;
  if (p && p.signature === signature && !challans[p.no]) return p;
  DCH.saved = ptList(challans).filter(c => !c.kind);   // the daily challan's numbering, over the printer's own challans
  return (VPG.pending = { signature, no: dchNextNo(), at: new Date().toISOString(), keys: {} });
}
/** Did the delivery being retried reach the database after all? One cancelled since does not count. */
function vpgAlreadySaved(fresh) {
  const p = VPG.pending;
  return !!p && fresh.orders.some(o => vpVsAll(o).some(b => !b.removed && b.challan === p.no && Object.values(p.keys).includes(b.key)));
}
/** One typed line's batches: what fits the order, then what is over it and waits for approval. */
function vpgBatches(d, l, pending) {
  const base = { lineId: l.lineId || '', sku: l.sku || '', color: l.color || '', fabricType: l.fabricType || '', printDirection: l.printDirection || '',
    unit: vpgUnit(d.l), at: pending.at, by: ME.email || '', challan: pending.no };
  const split = vpVsSplit(d.q, vpgRoom(d.l));
  return [split.counts > 0 && ['within', Object.assign({ qty: split.counts }, base)], split.extra > 0 && ['extra', Object.assign({ qty: split.extra, ask: true }, base)]]
    .filter(Boolean).map(([part, batch]) => {
      const name = d.l.id + ':' + part;
      pending.keys[name] = pending.keys[name] || vpgBatchKey();
      return { key: pending.keys[name], batch };
    });
}
const vpgChallanLine = (d, o, l) => ({ orderNo: o.orderNo || o.id, nio: false, voId: o.id, voNo: o.orderNo || o.id, lineId: l.lineId || '',
  sku: obUC(l.sku), article: dchArticle(o, l), color: String(l.color || '').trim(), size: voRunning(o) ? '' : String(l.size || '').trim(), qty: d.q, unit: vpgUnit(d.l) });
/** The one update that saves a delivery, and the orders as they stand after it. */
function vpgDeliveryPlan(fresh, wanted) {
  const pending = vpgPendingFor(wanted, fresh.challans), patch = {}, added = new Map(), lines = [];
  wanted.forEach(d => {
    const { o, l } = vpgOrderLine(fresh.orders, d.l.id);
    vpgBatches(d, l, pending).forEach(({ key, batch }) => {
      patch[`pt_vendorOrders/${VP.code}/${o.id}/vSent/${key}`] = batch;
      added.set(o.id, Object.assign({}, added.get(o.id), { [key]: batch }));
    });
    lines.push(vpgChallanLine(d, o, l));
  });
  patch[`pt_vendorChallans/${VP.code}/${pending.no}`] = { no: pending.no, date: dchToday(), code: VP.code, name: VP.name || '', lines, at: pending.at, by: ME.email || '' };
  const orders = fresh.orders.map(o => (added.has(o.id) ? Object.assign({}, o, { vSent: Object.assign({}, o.vSent, added.get(o.id)) }) : o));
  return { no: pending.no, patch, orders };
}
/** Why the typed figures can no longer go, judged on what was just read; '' when they can. */
function vpgWhyNotSend(wanted, now) {
  const gone = wanted.filter(d => !now.some(x => x.l.id === d.l.id));
  const bad = [...now.filter(d => d.error).map(d => `${d.l.order} ${vpgDesign(d.l)}: ${d.error}`), ...gone.map(d => `${d.l.order}: this line has changed`),
    ...now.filter(d => !d.error && !vpgCanSend(d.l)).map(d => `${d.l.order} ${vpgDesign(d.l)}: nothing more can be sent`)];
  return bad.length ? `Nothing was sent. ${bad.join('; ')}.` : '';
}
/** What is typed beyond what that delivery already holds, as a new draft. */
function vpgNotYetSaved(wanted, saved) {
  const done = new Map(saved);
  return Object.fromEntries(wanted.map(d => [d.l.id, vpVsRound(d.q - (done.get(d.l.id) || 0))]).filter(([, q]) => q > 0).map(([id, q]) => [id, String(q)]));
}
/** A first try that did arrive: done if the figures are unchanged, else the rest stays typed to be asked again. */
function vpgEarlierSave(wanted, orders) {
  const { no, signature } = VPG.pending;
  if (signature === vpgSignature(wanted)) return { no, orders };
  return { no, orders, rest: vpgNotYetSaved(wanted, JSON.parse(signature)) };
}
/** Read, check, write once. Returns { no, orders }, with `rest` when only an earlier try is saved, or { refused }. */
async function vpgSaveDelivery(wanted) {
  const fresh = await vpgReadFresh();
  if (vpgAlreadySaved(fresh)) return vpgEarlierSave(wanted, fresh.orders);
  vpgSetData(fresh.data);
  const now = vpgTyped(), refused = vpgWhyNotSend(wanted, now);
  if (refused) return { refused };
  const plan = vpgDeliveryPlan(fresh, now);
  await ptPatch(plan.patch);
  return plan;
}
async function vpgSendNow() {
  const wanted = vpgTyped();
  if (VPG.busy || !wanted.length || wanted.some(d => d.error)) return;
  if (!vpgMaySave()) return vpgToast('Only the printer sends goods.');
  VPG.busy = true; vpgDraw();
  let saved;
  try { saved = await vpgSaveDelivery(wanted); }
  catch (e) { saved = { refused: `The delivery of ${VP.code} was not saved: ${e.message || e}. Press Send and make challan to try again.` }; }
  VPG.busy = false;
  if (saved.refused) { vpgDrawIfShown(); return vpgToast(saved.refused); }
  if (saved.rest) vpgShowEarlier(saved);
  else vpgDelivered(saved);
}
/** Nothing new was written: show the challan that had arrived, keep the rest typed. */
function vpgShowEarlier({ no, orders, rest }) {
  VP.rows = orders;
  VPG.pending = null; VPG.design = ''; VPG.sizes.clear();
  Object.assign(VPG, { draft: rest, quick: 'all', sendTab: 'goods', search: '', card: { kind: 'slip', no } });
  vpgRender();
  vpgOpenTypedDesigns();
  vpgDrawIfShown();
  const next = Object.keys(rest).length ? 'What is new is still typed and NOT sent. Please check it and press Send and make challan again.' : 'Nothing else was sent. Please check the challan.';
  vpgToast(`Challan ${no} had already been saved with your first figures. ${next}`);
}
function vpgDelivered(saved) {
  VP.rows = saved.orders;
  VPG.pending = null; VPG.design = ''; VPG.sizes.clear();
  Object.assign(VPG, { draft: {}, quick: 'all', sendTab: 'sent', search: '', sentStatus: '', card: { kind: 'slip', no: saved.no } }, VPG_ANY_DATE);
  vpgRender();
  window.scrollTo(0, 0);
  vpgToast(`Thank you. Challan ${saved.no} is ready.`);
}

/* ---- cancel a delivery ---- */
/** The batches that make up one delivery of the list. */
function vpgBatchesOf(orders, entry) {
  const of = b => (entry.older ? !b.challan && vlnIndiaStamp(b.at) === entry.at : b.challan === entry.no);
  return orders.flatMap(o => vpVsAll(o).filter(b => !b.removed && of(b)).map(b => ({ o, b })));
}
/** Nothing received, rejected or approved, and entered by this sign-in. */
function vpgMayCancel(entry, orders = VP.rows || []) {
  if (!vpgMaySave() || !entry.lines.every(x => x.is === 'way' || x.is === 'ask')) return false;
  const me = String(ME.email || '').toLowerCase(), batches = vpgBatchesOf(orders, entry);
  return batches.length > 0 && batches.every(({ b }) => !b.approved && (vpgActing() || String(b.by || '').toLowerCase() === me));
}
function vpgCancelPatch(fresh, entry) {
  const stamp = { at: new Date().toISOString(), by: ME.email || '' }, patch = {};
  vpgBatchesOf(fresh.orders, entry).forEach(({ o, b }) => { patch[`pt_vendorOrders/${VP.code}/${o.id}/vSent/${b.key}/removed`] = stamp; });
  if (!entry.older && fresh.challans[entry.no]) patch[`pt_vendorChallans/${VP.code}/${entry.no}/cancelled`] = stamp;
  return patch;
}
const vpgStruckOff = (orders, patch) => orders.map(o => {
  const keys = Object.keys(o.vSent || {}).filter(k => patch[`pt_vendorOrders/${VP.code}/${o.id}/vSent/${k}/removed`]);
  return keys.length ? Object.assign({}, o, { vSent: Object.assign({}, o.vSent, ...keys.map(k => ({ [k]: Object.assign({}, o.vSent[k], { removed: patch[`pt_vendorOrders/${VP.code}/${o.id}/vSent/${k}/removed`] }) }))) }) : o;
});
/** Read, check, strike off. Returns { orders }, or { refused }. A delivery already gone counts as cancelled. */
async function vpgSaveCancel(no) {
  const fresh = await vpgReadFresh();
  const entry = fresh.data.sent.find(s => s.no === no);
  if (!entry) return { orders: fresh.orders };
  if (!vpgMayCancel(entry, fresh.orders)) return { refused: `${vpgSentName(entry)} was not cancelled: Ridhi has already received, rejected or approved part of it.` };
  const patch = vpgCancelPatch(fresh, entry);
  await ptPatch(patch);
  return { orders: vpgStruckOff(fresh.orders, patch) };
}
async function vpgCancelNow(no) {
  if (VPG.busy) return;
  if (!vpgMaySave()) return vpgToast('Only the printer cancels a delivery.');
  VPG.busy = true; vpgDraw();
  let done;
  try { done = await vpgSaveCancel(no); }
  catch (e) { done = { refused: `${no} was not cancelled: ${e.message || e}. Try again.` }; }
  VPG.busy = false; VPG.card = null;
  if (done.orders) VP.rows = done.orders;
  vpgRender();
  vpgToast(done.refused || `${no} cancelled`);
}
VPG_CARDS.cancel = () => `<h2 id="vpgDlgTitle">Cancel ${esc(VPG.card.no)}?</h2><p>These goods will return to your Send list.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-vpg="close">Keep delivery</button><button class="btn warn" data-vpg="cancelNow"${VPG.busy ? ' disabled' : ''}>${VPG.busy ? 'Saving…' : 'Cancel delivery'}</button></div>`;
Object.assign(VPG_ACTIONS, {
  send: () => { vpgSendNow(); },
  askCancel: no => { VPG.card = { kind: 'cancel', no }; },
  cancelNow: () => { vpgCancelNow(VPG.card.no); },
});
