/* ================= FBA LISTS: LINK A LIST TO AN AMAZON ORDER =================
 * Business rule (17 Dec, Umesh): "in Send to FBA we make a list with SKUs — how do I connect it to the Amazon order?" A list made on
 * Finished Goods has no order; a list made from Amazon orders to send carries one (list.orderNo) and its shipment is booked to that
 * order first (fblShipRows). This file lets a list made by SKU carry an order too, in two places:
 *   1. the Make FBA list box on Finished Goods: an "Amazon order" pick — none (the list is as it always was), one order, or
 *      "Split by order" (each SKU goes to the orders that need it, the oldest "Deliver by" first);
 *   2. "Link to Amazon order" in the ⋯ menu of a list on FBA lists waiting: set, change or take off the order of a list already made.
 * Nothing about stock changes: the same pieces stay kept for the list. Only list.orderNo (and who/when) is written.
 *
 * THE RULES (all refused in words, nothing saved):
 *   - an order takes at most what it still needs: pending minus what its other open lists already hold, per SKU. What it cannot take
 *     goes on a second list with no order (a list being linked is split the same way, only while nothing is packed on it);
 *   - a SKU the order does not have, or a lane that does not match (AIR order ↔ Air list, SEA order ↔ Sea list) is refused;
 *   - the order is looked at again at the moment of saving: one that is complete or gone meanwhile is refused;
 *   - a list that is shipping or finished keeps its order; two people changing a list at once: the second is told to refresh (CAS);
 *   - taking the order off a list whose boxes are saved on the order is refused (the boxes live on the list made for the order).
 *
 * WHEN SOMETHING GOES WRONG: loud, to the user — orders or lists that cannot be read, a refused save and a half-saved split all say
 * what happened and what to do; nothing is retried quietly. A split that saved its first list and not its second says so and can
 * be pressed again: the first is found by its id and not made twice. */
const FLL_AUTO = '__auto__';
const FLL_NONE = 'No Amazon order (Auto)';
const FLL_NO_ORDERS = 'The Amazon sales orders could not be read just now, so no order can be linked — make the list with no order, or press Refresh on Amazon orders to send and try again.';
const FLL_LATE = 'This FBA list is already being shipped or is finished — its Amazon order can no longer be changed.';
const FLL_FORMS = {};   // per Make-FBA-list form: the ids its lists were made with, so a second press makes nothing twice
const fllLaneOf = o => FBAO_LANE[o.mode] || '';
const fllLaneOk = (o, lane) => !fllLaneOf(o) || fllLaneOf(o) === lane;
const fllLinesOf = list => Object.values((list && list.lines) || {}).map(l => ({ sku: l.sku, qty: l.qty }));
const fllToLines = by => Object.keys(by).map(sku => ({ sku, qty: by[sku] }));
const fllPcs = lines => lines.reduce((n, l) => n + (Number(l.qty) || 0), 0);

/** The Amazon orders as read now, or null when they are not (or could not be) read. */
function fllOrdersNow() {
  if (typeof fbaoOrders !== 'function' || typeof SOX === 'undefined' || !SOX.rows || !FGI.rows) return null;
  if (typeof FBAO !== 'undefined' && FBAO.err) return null;
  try { return fbaoOrders(); } catch (e) { console.error('FBA list link: the orders could not be worked out', e); return null; }
}
/** Read the orders again, now (the order may have been completed since the screen was drawn). The orders, or null. */
async function fllOrdersFresh() {
  try { if (typeof fbaoLoad === 'function') await fbaoLoad(true); } catch (e) { console.error('FBA list link: the orders were not read', e); return null; }
  return fllOrdersNow();
}

/** Pieces per SKU on the open lists made for this order: { SKU: pieces }. `ignore`: list ids that are not counted. */
function fllOnLists(lists, no, ignore) {
  const on = {};
  Object.entries(lists || {}).forEach(([id, l]) => {
    if (!l || (ignore && ignore.has(id)) || obUC(l.orderNo) !== no || !FBL_ALLOTTING.includes(l.status)) return;
    Object.values(l.lines || {}).forEach(x => { const s = obUC(x && x.sku); on[s] = (on[s] || 0) + (Number(x && x.qty) || 0); });
  });
  return on;
}
/** What the order can still take on a new list, per SKU: pending minus what its other lists hold. */
function fllRoom(order, lists, ignore) {
  const on = fllOnLists(lists, order.no, ignore), room = {};
  order.skus.forEach(s => { room[s.sku] = Math.max(0, s.pending - (on[s.sku] || 0)); });
  return room;
}
const fllByDue = (a, b) => (a.byIso ? 0 : 1) - (b.byIso ? 0 : 1) || String(a.byIso).localeCompare(String(b.byIso))
  || String(a.date).localeCompare(String(b.date)) || a.no.localeCompare(b.no);

/** WHERE EACH PIECE GOES. lines: [{ sku, qty }]; pick: '' (no order), an order number, or FLL_AUTO.
 *  { groups: [{ orderNo, lines }], notes } — one group per list to make (the last may have orderNo '': what no order could take) —
 *  or { err }. Nothing is read or written here. */
function fllPlan(lines, lane, pick, orders, lists, ignore) {
  const want = {};
  (lines || []).forEach(l => { const s = obUC(l.sku), q = Number(l.qty) || 0; if (s && q > 0) want[s] = (want[s] || 0) + q; });
  const skus = Object.keys(want);
  if (!skus.length) return { err: 'Put in the pieces for at least one SKU.' };
  if (!pick) return { groups: [{ orderNo: '', lines: fllToLines(want) }], notes: [] };
  if (!Array.isArray(orders)) return { err: FLL_NO_ORDERS };
  let cands;
  if (pick === FLL_AUTO) cands = orders.filter(o => fllLaneOk(o, lane)).sort(fllByDue);
  else {
    const o = orders.find(x => x.no === obUC(pick));
    if (!o) return { err: `${obUC(pick)} has nothing left to send (it is complete, or it is not an approved Amazon order) — pick another order, or none.` };
    if (!fllLaneOk(o, lane)) return { err: `${o.no} is a ${o.mode} order — a ${FBLV_LANE_NAMES[lane] || lane} list cannot be linked to it.` };
    cands = [o];
  }
  const left = Object.assign({}, want), groups = [], notes = [];
  cands.forEach(o => {
    const room = fllRoom(o, lists, ignore), take = {};
    skus.forEach(s => { const n = Math.min(left[s] || 0, room[s] || 0); if (n > 0) { take[s] = n; left[s] -= n; } });
    if (Object.keys(take).length) groups.push({ orderNo: o.no, lines: fllToLines(take) });
  });
  const rest = {};
  skus.forEach(s => { if (left[s] > 0) rest[s] = left[s]; });
  if (pick !== FLL_AUTO) {
    const o = cands[0], onOrder = new Set(o.skus.map(s => s.sku));
    Object.keys(rest).forEach(s => {
      const took = want[s] - rest[s];
      notes.push(!onOrder.has(s) ? `${s} is not on ${o.no}.` : took > 0 ? `${o.no} can take only ${nf(took)} of the ${nf(want[s])} ${s}.` : `${o.no} needs no more ${s}.`);
    });
    if (!groups.length) return { err: `None of these pieces can go on ${o.no}: ` + notes.join(' ') + ' Pick another order, or none.' };
  } else if (Object.keys(rest).length) notes.push('Pieces no order needs go on a list with no order.');
  if (Object.keys(rest).length) groups.push({ orderNo: '', lines: fllToLines(rest) });
  return { groups, notes };
}
/** The plan in words, for the line under the pick. */
function fllPlanText(plan) {
  if (plan.err) return plan.err;
  const parts = plan.groups.map(g => `${nf(fllPcs(g.lines))} pcs → ${g.orderNo ? g.orderNo : 'a list with no order'}`);
  return (plan.groups.length > 1 ? `${plan.groups.length} lists will be made: ` : '') + parts.join(' · ') + (plan.notes.length ? ' · ' + plan.notes.join(' ') : '');
}
/** The orders this list of these SKUs could go to, best match first: [{ order, matched }]. */
function fllCandidates(skus, lane, orders, lists, ignore) {
  const have = new Set(skus.map(obUC));
  return (orders || []).filter(o => fllLaneOk(o, lane)).map(o => {
    const room = fllRoom(o, lists, ignore);
    return { order: o, matched: o.skus.filter(s => have.has(s.sku) && room[s.sku] > 0).length };
  }).filter(c => c.matched > 0).sort((a, b) => b.matched - a.matched || fllByDue(a.order, b.order));
}
function fllOptionsHtml(skus, lane, orders, lists, ignore, keep, withAuto) {
  const opt = (v, t) => `<option value="${esc(v)}"${v === keep ? ' selected' : ''}>${esc(t)}</option>`;
  return opt('', FLL_NONE) + (withAuto ? opt(FLL_AUTO, 'Split by order (oldest Deliver by first)') : '')
    + fllCandidates(skus, lane, orders, lists, ignore).map(c => opt(c.order.no, `${c.order.no} · ${c.order.mode || '—'} · ${c.matched} of ${skus.length} SKU(s)`
      + (c.order.by ? ' · by ' + c.order.by : ''))).join('');
}

/* ---- 1. the Make FBA list box ---- */
/** Put the "Amazon order" pick into the box (called by fblvMakeOpen when the list is made from ticked SKUs). */
function fllWire(skus) {
  const sel = $('fblvOrder'), note = $('fllNote'); if (!sel) return;
  const chain = (id, ev) => { const el = $(id); if (!el) return; const was = el[ev]; el[ev] = e => { if (typeof was === 'function') was(e); draw(); }; };
  const lines = () => skus.map((sku, i) => ({ sku, qty: $('fblvQty' + i) ? $('fblvQty' + i).value : 0 }));
  function draw() {
    const orders = fllOrdersNow(), lane = $('fblvLane').value, keep = sel.value;
    if (!orders) { sel.innerHTML = `<option value="">${esc(FLL_NONE)}</option>`; if (note) note.textContent = FLL_NO_ORDERS; return; }
    sel.innerHTML = fllOptionsHtml(skus, lane, orders, fblLists(), null, keep, true);
    if (note) { note.className = 'muted'; note.textContent = sel.value ? fllPlanText(fllPlan(lines(), lane, sel.value, orders, fblLists(), null)) : ''; }
  }
  sel.onchange = draw;
  ['fblvAccount', 'fblvLane'].forEach(id => chain(id, 'onchange'));
  skus.forEach((s, i) => chain('fblvQty' + i, 'oninput'));
  draw();
}
/** MAKE THE LIST(S) with the pick. '' when saved, else the sentence to show. One list per group of the plan; a second press after a
 *  half-saved split finds the first list by its id and makes only the rest. */
async function fllMake(id, account, lane, lines, pick) {
  const blocked = fblBlocked(); if (blocked) return blocked;
  const orders = await fllOrdersFresh();
  if (!orders) return FLL_NO_ORDERS;
  const unread = await fblvReread(); if (unread) return unread;
  const form = FLL_FORMS[id] = FLL_FORMS[id] || { ids: [], said: '' };
  const plan = fllPlan(lines, lane, pick, orders, fblLists(), new Set(form.ids.filter(Boolean)));
  if (plan.err) return plan.err;
  const done = [];
  for (let i = 0; i < plan.groups.length; i++) {
    const g = plan.groups[i];
    form.ids[i] = form.ids[i] || fgiNewId('FBL');
    const refused = await fblMake({ id: form.ids[i], account, lane, lines: g.lines, orderNo: g.orderNo });
    if (refused) return done.length ? `Saved: ${done.join(' · ')}. Not saved: ${refused} Press "Make the list" again to make the rest.` : refused;
    done.push(`${nf(fllPcs(g.lines))} pcs ${g.orderNo ? 'for ' + g.orderNo : 'with no order'}`);
  }
  form.said = `FBA list${done.length > 1 ? 's' : ''} made: ${done.join(' · ')}.`;
  return '';
}
const fllSaid = id => (FLL_FORMS[id] || {}).said || '';

/* ---- 2. a list already made ---- */
/** Why a list with this record cannot be split in two, or ''. */
function fllSplitWhy(open) {
  if (open.status !== 'open' || Object.values(open.lines || {}).some(l => fgiNum(l.packed) > 0) || (open.box && (open.box.boxes || []).length) || open.packId)
    return 'It already has scans or boxes, so its pieces cannot be divided between two lists — take the extra pieces out of the boxes first, or link an order that needs all of them.';
  if (Object.keys(open.released || {}).length) return 'It uses pieces an admin released, so it cannot be divided between two lists.';
  return '';
}
/** SET, CHANGE OR TAKE OFF A LIST'S AMAZON ORDER. pick: an order number, or '' for none. '' when saved, else the sentence to show. */
async function fllLink(id, pick) {
  const blocked = fblBlocked(); if (blocked) return blocked;
  try {
    const orders = pick ? await fllOrdersFresh() : [];
    if (pick && !orders) return FLL_NO_ORDERS;
    const seen = await ptGetFresh(FBL_PATH), open = (seen || {})[id];
    if (!open) return 'That FBA list is gone — press Refresh.';
    if (!['open', 'packed'].includes(open.status)) return FLL_LATE;
    if (obUC(open.orderNo) === obUC(pick)) return '';
    const stamp = { linkedBy: ME.email, linkedAt: new Date().toISOString(), linkedFrom: open.orderNo || '' };
    const next = Object.assign({}, seen);
    if (!pick) {
      if (open.box && (open.box.boxes || []).length) return 'This list\'s boxes are saved on its Amazon order, so the order cannot be taken off yet — empty the boxes in Fill boxes first, or use Cancel list.';
      const rec = Object.assign({}, open, stamp); delete rec.orderNo;
      next[id] = rec;
    } else {
      const plan = fllPlan(fllLinesOf(open), open.lane, obUC(pick), orders, seen, new Set([id]));
      if (plan.err) return plan.err;
      const [mine, rest] = plan.groups;
      if (rest) { const why = fllSplitWhy(open); if (why) return `${plan.notes.join(' ')} ${why}`.trim(); }
      const lines = {};
      mine.lines.forEach(l => { const key = shpHoldKey(l.sku), was = open.lines[key]; lines[key] = Object.assign({}, was, { qty: l.qty, packed: Math.min(fgiNum(was.packed), l.qty) }); });
      next[id] = Object.assign({}, open, stamp, { orderNo: obUC(pick), lines });
      if (rest) {
        const restLines = {};
        rest.lines.forEach(l => { const key = shpHoldKey(l.sku); restLines[key] = Object.assign({}, open.lines[key], { qty: l.qty, packed: 0 }); });
        const more = Object.assign({}, open, { lines: restLines, status: 'open', at: new Date().toISOString(), splitFrom: id });
        ['orderNo', 'packId', 'box', 'claimBy', 'claimAt', 'linkedBy', 'linkedAt', 'linkedFrom'].forEach(k => { delete more[k]; });
        next[fgiNewId('FBL')] = more;
      }
    }
    if (await ptCas(FBL_PATH, seen, next)) return FBL_MOVED;
    fblKeepAll(next);
  } catch (e) { return `The order was not linked: ${e.message || e} — press Save again.`; }
  return '';
}
const fllSay = (t, bad) => { if (typeof pkMsg === 'function') pkMsg(t, bad); else if (typeof fblvSay === 'function' && $('fbaMsg')) fblvSay('fbaMsg', t, bad); };
const fllMayLink = l => !!l && typeof fblvMayList === 'function' && fblvMayList() && ['open', 'packed'].includes(l.status);

/** The "Link to Amazon order" box for a list on FBA lists waiting. */
async function fllLinkOpen(id) {
  const blocked = fblBlocked(); if (blocked) return fllSay(blocked, true);
  const orders = await fllOrdersFresh();
  const unread = await fblvReread(); if (unread) return fllSay(unread, true);
  const l = fblLists()[id];
  if (!l) return fllSay('That FBA list is gone — press Refresh.', true);
  if (!fllMayLink(l)) return fllSay(FLL_LATE, true);
  if (!orders) return fllSay(FLL_NO_ORDERS, true);
  const skus = fllLinesOf(l).map(x => obUC(x.sku)), ignore = new Set([id]), keep = obUC(l.orderNo);
  const draw = () => {
    const pick = $('fllPick').value, n = $('fllNote');
    n.className = 'muted';
    n.textContent = pick ? fllPlanText(fllPlan(fllLinesOf(l), l.lane, pick, orders, fblLists(), ignore)) : (keep ? 'The list keeps its pieces but no longer counts for an order.' : '');
  };
  ptOpenDialog({
    title: 'Link to Amazon order', subtitle: fblvTitle(l) + (keep ? ` · now ${keep}` : ' · no order yet'),
    note: 'Shipping this list then counts against the order first. Nothing moves in the store.',
    html: `<label>Amazon order<select id="fllPick">${fllOptionsHtml(skus, l.lane, orders, fblLists(), ignore, keep, false)}</select></label><div id="fllNote" class="muted" style="margin-top:8px"></div>`,
    saveLabel: 'Save',
    onSave: async () => {
      const why = await fllLink(id, $('fllPick').value);
      if (why) return why;
      if (typeof renderPack === 'function') renderPack();
      if (typeof fbaoRender === 'function') fbaoRender();
      fllSay($('fllPick').value ? `The FBA list is now linked to ${$('fllPick').value}.` : 'The order was taken off the FBA list.');
      return '';
    },
  });
  $('fllPick').onchange = draw;
  draw();
}
