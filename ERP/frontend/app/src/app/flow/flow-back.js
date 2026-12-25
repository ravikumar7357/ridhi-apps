/* ================= BACK TO THE SALES TEAM =================
 * Ravi, 15 Oct: "back to sale team function bhi add karo yadi order me koi problem h to". PPC finds a line it cannot plan —
 * the SKU is wrong, the master has no fabric / consumption / colour, the quantity or the details are wrong — and sends it
 * back with a reason. The line leaves PPC and waits in "Back to sales team" (a bucket of this screen) and on top of Sales
 * Orders, where the sales team puts the order or the master right and sends it to PPC again. The Order Console says so on
 * the line too.
 *
 * Nothing is deleted. It is written on the line's order-book rows, the way a close is (orders/close-lines.js):
 *   ppcBack = { at, by, why, note, doneAt?, doneBy?, doneNote?, log: [{ act: 'back' | 'again', why?, note, at, by }] }
 * A line is with the sales team while ppcBack.at is set and ppcBack.doneAt is not. Only a line PPC has not planned can go
 * back: a planned one has its plan undone in PPC completed first. */
const FLOW_BACK_WHY = [
  ['sku', 'SKU wrong, or not in the master'],
  ['master', 'Master incomplete — fabric, consumption, colour or size missing'],
  ['qty', 'Quantity wrong'],
  ['detail', 'Order details missing or unclear'],
  ['customer', 'Check with the customer — change or cancel'],
  ['other', 'Other — write why'],
  ['cancelled', 'Cancelled by PPC'],   // only from the lot history's Cancel order (flowCancelOpen), never in the Back to sales list
];
const FLOW_CANCEL_WHY = 'cancelled';
const flowBackTxt = w => (FLOW_BACK_WHY.find(x => x[0] === w) || [, w || 'Other'])[1];
/** Is the line with the sales team now? */
const flowIsBack = r => !!(r && r.ppcBack && r.ppcBack.at && !r.ppcBack.doneAt);
/** PPC sends back; the sales team (Sales Orders, Order Console, Shopify Orders) sends again — and PPC may take it back itself. */
const flowCanBack = () => !!(ME.admin || (ME.tabs || []).some(t => t === 'flppc' || t === 'flppcback'));
const flowCanAgain = () => !!(ME.admin || ['flppc', 'so', 'ord', 'shop'].some(t => (ME.tabs || []).includes(t)));
/** Who has it, in a few words, for a pill or a cell. */
const flowBackSays = b => flowBackTxt(b.why) + (b.note ? ' — ' + b.note : '');

/* CANCEL AN ORDER FROM PPC (Ravi, 10 Dec: a button on the lot history so an order that is still To plan goes back to where it came
 * from, flagged cancelled, and whoever made the order is told). It is Back to sales with the reason "cancelled": the line leaves
 * PPC, shows in the Sent back card on Sales Orders and as the pill in the Order Console; nothing is deleted, and the sales team can
 * still put it right and send it again, or Delete it. Who made the order is the line's addedBy; the bell tells that person
 * (flowCancelNotices) until they press Seen. A line already planned is not cancelled here: its plan is undone first.
 * Errors: the write is a save, so a failure is shown in the box and nothing changes (flowBackWrite). */
const flowCanCancel = () => !!(ME.admin || (ME.tabs || []).includes('flppccancel'));
const flowMakerOf = r => String((r && r.addedBy) || '').trim().toLowerCase();
const flowIsCancelled = r => flowIsBack(r) && r.ppcBack.why === FLOW_CANCEL_WHY;

/** What is seen of a row's ppcBack, in short: any act on it moves one of its times (backSeen in R-one's flow-send-back.ts). */
const flowBackSeen = b => (b ? [b.at, b.doneAt, b.seenAt].map(v => String(v || '').trim()).join('|') : '');
/** The R-one server's own save tried beside this one (core/erp-server.js), and why nothing is saved if a row moved while it was asked. */
async function flowBackAsk(ask, patch) {
  const list = () => (PTG.ob || []).filter(r => r && patch['pt_orderBook/' + (r.id || r._key) + '/ppcBack'] !== undefined)
    .map(r => ({ row: r.id || r._key, orderNo: obUC(r.orderNo), sku: obUC(r.sku), seen: flowBackSeen(r.ppcBack) }));
  const now = () => JSON.stringify(list().map(r => [r, (ask.op === 'back' || ask.op === 'cancel') && !!((typeof FLOW !== 'undefined' && FLOW.ppc) || {})[flowKey(r.orderNo, r.sku)]]));
  const was = now(), rows = list(), gone = ask.op === 'seen' ? () => '' : flowSrvWindow();   // Seen is pressed in the bell: no window
  if (rows.length > 40) srvNote('flow-send-back', 'none', rows.length + ' order-book rows at once: too many to try, the server was not asked');
  else await srvTry('flow-send-back', () => Object.assign({ rows }, ask), () => patch, { ignore: ['doneAt', 'doneBy', 'seenAt', 'seenBy'] });
  return gone() || (now() === was ? '' : 'These lines changed while this was being saved, so nothing was saved. Look at the list and do it once more if it is still needed.');
}
/** Write the new ppcBack on every order-book row of each line. items: [{orderNo, sku}]; mk(old) → the new ppcBack.
 *  ask = the same act in words ({ op, why, note }), for the R-one server beside it; without it nothing is asked. */
async function flowBackWrite(items, mk, ask) {
  if (ask && !ask.asked && typeof srvOn === 'function' && srvOn('flow-send-back')) return flowSrvOnce('flow-send-back', () => flowBackWrite(items, mk, { asked: ask }));
  const patch = {}, touched = new Map();
  items.forEach(({ orderNo, sku }) => {
    (PTG.ob || []).filter(r => r && obUC(r.orderNo) === obUC(orderNo) && obUC(r.sku) === obUC(sku)).forEach(r => {
      const key = r.id || r._key; if (!key) return;
      const nb = mk(r.ppcBack || null);
      patch['pt_orderBook/' + key + '/ppcBack'] = nb; touched.set(key, nb);
    });
  });
  if (!touched.size) return 'Its order-book row is gone — press Refresh.';
  if (ask && ask.asked) { const er = await flowBackAsk(ask.asked, patch); if (er) return er; }
  try { await ptPatch(patch); } catch (e) { return 'Could not save: ' + (e.message || e); }
  PTG.ob = (PTG.ob || []).map(r => { const k = r && (r.id || r._key); return k && touched.has(k) ? Object.assign({}, r, { ppcBack: touched.get(k) }) : r; });
  return '';
}

/** "Back to sales" — the lines picked (ticked in the dialog), one reason and a note for them all. */
function flowBackOpen(keys) {
  if (!flowCanBack()) return;
  const rows = flowRows().filter(x => keys.includes(x.s.key) && x.s.bucket === 'ppc' && !x.r.__t);
  if (!rows.length) return;
  ptOpenDialog({
    title: rows.length > 1 ? `Back to the sales team — ${nf(rows.length)} lines` : `Back to the sales team — ${rows[0].r.orderNo} · ${rows[0].r.sku}`,
    subtitle: 'The line leaves PPC and waits with the sales team (Sales Orders) until they put it right and send it again.',
    html: (rows.length > 1 ? `<div style="max-height:220px;overflow:auto;margin-bottom:10px">${rows.map(x =>
        `<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" data-flbk="${esc(x.s.key)}" checked style="width:auto"> ${esc(x.r.orderNo)} · <b>${esc(x.r.sku)}</b> · ${nf(x.r.qty)}</label>`).join('')}</div>` : '')
      + `<label>What is wrong<select id="flbkWhy">${FLOW_BACK_WHY.filter(([k]) => k !== FLOW_CANCEL_WHY).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select></label>`
      + '<label>Note for the sales team<textarea id="flbkNote" rows="3" placeholder="What needs fixing — e.g. no consumption on the master for 5x4.5x5"></textarea></label>',
    saveLabel: 'Send back',
    onSave: async () => {
      const why = $('flbkWhy').value, note = $('flbkNote').value.trim();
      if (why === 'other' && !note) return 'Write why it goes back.';
      const picked = rows.length > 1 ? rows.filter(x => { const b = document.querySelector(`[data-flbk="${x.s.key}"]`); return !b || b.checked; }) : rows;
      if (!picked.length) return 'Tick at least one line.';
      const at = new Date().toISOString(), by = ME.email || '';
      const err = await flowBackWrite(picked.map(x => x.r), old => ({ at, by, why, note,
        log: (old && Array.isArray(old.log) ? old.log.slice(-19) : []).concat([{ act: 'back', why, note, at, by }]) }), { op: 'back', why, note });
      if (err) return err;
      renderFlow();
      return '';
    },
  });
}

/** "Cancel order" — the lines of ONE order that are still To plan; a reason is required. `after` redraws the screen that asked. */
function flowCancelOpen(orderNo, keys, after) {
  if (!flowCanCancel()) return;
  const rows = flowRows().filter(x => keys.includes(x.s.key) && x.s.bucket === 'ppc' && !x.r.__t && obUC(x.r.orderNo) === obUC(orderNo));
  if (!rows.length) return;
  const maker = flowMakerOf(rows[0].r);
  ptOpenDialog({
    title: `Cancel order ${obUC(orderNo)}`,
    subtitle: rows.map(x => `${obUC(x.r.sku)} · ${nf(x.r.qty)} pcs`).join(' · '),
    note: 'The order goes back to where it came from, marked cancelled. Nothing is deleted: the sales team can still put it right and send it again, or delete it. '
      + (maker ? `${maker} made this order and is told in their bell.` : 'No one is on record as having made this order, so nobody will be told — tell them yourself.'),
    html: '<label>Why is it cancelled?<textarea id="flcxNote" rows="3" placeholder="e.g. customer cancelled; duplicate of SHP-1234"></textarea></label>',
    saveLabel: 'Cancel the order',
    onSave: async () => {
      const note = $('flcxNote').value.trim(); if (!note) return 'Write why the order is cancelled.';
      const at = new Date().toISOString(), by = ME.email || '';
      const err = await flowBackWrite(rows.map(x => x.r), old => ({ at, by, why: FLOW_CANCEL_WHY, note,
        log: (old && Array.isArray(old.log) ? old.log.slice(-19) : []).concat([{ act: 'back', why: FLOW_CANCEL_WHY, note, at, by }]) }), { op: 'cancel', note });
      if (err) return err;
      if (after) after();
      return '';
    },
  });
}

/** Orders PPC cancelled that this person made and has not pressed Seen on: one per order line, newest first. */
function flowCancelNotices(email) {
  const me = String(email || '').trim().toLowerCase(), seen = new Set(), out = [];
  if (!me) return out;
  (PTG.ob || []).forEach(r => {
    if (!r || !flowIsCancelled(r) || r.ppcBack.seenAt || flowMakerOf(r) !== me || String(r.ppcBack.by || '').toLowerCase() === me) return;
    const k = obUC(r.orderNo) + '|' + obUC(r.sku); if (seen.has(k)) return; seen.add(k);
    out.push({ orderNo: obUC(r.orderNo), sku: obUC(r.sku), qty: r.qty, note: r.ppcBack.note, by: r.ppcBack.by, at: r.ppcBack.at });
  });
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
/** The bell's Seen: the notice stops showing for the maker; the line stays in Sent back until the sales team deals with it. */
const flowCancelSeen = items => flowBackWrite(items, old => Object.assign({}, old || {}, { seenAt: new Date().toISOString(), seenBy: ME.email || '' }), { op: 'seen' });

/** "Send to PPC again" — the sales team has put it right (or PPC takes it back). A note says what was done. */
function flowAgainOpen(items) {
  if (!flowCanAgain() || !items.length) return;
  const one = items[0];
  ptOpenDialog({
    title: items.length > 1 ? `Send ${nf(items.length)} lines to PPC again` : `Send to PPC again — ${one.orderNo} · ${one.sku}`,
    subtitle: 'The line goes back into PPC, to be planned. What PPC said stays in its history.',
    html: '<label>What was done<textarea id="flagNote" rows="3" placeholder="e.g. consumption added on the master; quantity corrected on the sales order"></textarea></label>',
    saveLabel: 'Send to PPC',
    onSave: async () => {
      const note = $('flagNote').value.trim(); if (!note) return 'Say what was put right.';
      const at = new Date().toISOString(), by = ME.email || '';
      const err = await flowBackWrite(items, old => Object.assign({}, old || {}, { doneAt: at, doneBy: by, doneNote: note,
        log: (old && Array.isArray(old.log) ? old.log.slice(-19) : []).concat([{ act: 'again', note, at, by }]) }), { op: 'again', note });
      if (err) return err;
      try { if (typeof renderFlow === 'function' && $('flTable')) renderFlow(); } catch (e) { /* the flow is not open */ }
      try { if (typeof renderSox === 'function' && SOX.rows) renderSox(); } catch (e) { /* the sales orders are not open */ }
      try { if (typeof renderOrd === 'function') renderOrd(); } catch (e) { /* the console is not open */ }
      return '';
    },
  });
}

/** Every line with the sales team now, newest first — for Sales Orders. */
function flowBackLines() {
  return (typeof ordLines === 'function' ? ordLines() : []).filter(l => l.open !== false && flowIsBack(l))
    .sort((a, b) => String(b.ppcBack.at).localeCompare(String(a.ppcBack.at)));
}

/** The card on top of Sales Orders: what PPC sent back, and the button that sends it again. Empty when nothing is back. */
function flowBackCard() {
  const rows = flowBackLines();
  if (!rows.length) return '';
  const can = flowCanAgain(), canDel = typeof odrCanAnswer === 'function' && odrCanAnswer();
  return `<div class="card" style="border-left:4px solid #b91c1c;margin-top:10px;padding:10px 14px">
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="color:#b91c1c">Sent back by PPC · ${nf(rows.length)}</b>
      <span class="muted" style="font-size:12.5px">PPC cannot plan these. Put the order or the master right, then send the line to PPC again.</span></div>
    ${(can || canDel) ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px"><label style="display:flex;gap:6px;align-items:center;margin:0;font-size:12.5px;cursor:pointer"><input type="checkbox" id="flbAll" style="width:auto"> Select all ${nf(rows.length)}</label>
      <span id="flbBar" style="display:none;gap:8px;align-items:center"><b id="flbCnt" style="font-size:12.5px"></b>${canDel ? ' <button class="ghost" data-flbdelsel="1" style="padding:3px 10px;font-size:12px;color:var(--bad,#b91c1c);border-color:var(--bad,#b91c1c)">Delete selected</button>' : ''}${can ? ' <button data-flbagainsel="1" style="padding:3px 10px;font-size:12px">Send selected to PPC</button>' : ''}</span></div>` : ''}
    <div class="xlwrap" style="margin-top:8px"><table class="xl xl-dense"><thead><tr>${(can || canDel) ? '<th style="width:26px"></th>' : ''}<th class="frz">Order</th><th>SKU</th><th class="num">Qty</th><th>What is wrong</th><th>Sent back</th><th></th></tr></thead><tbody>
    ${rows.map(l => { const b = l.ppcBack, so = (SOX.rows || []).some(o => o && obUC(o._id) === obUC(l.orderNo));
      return `<tr>${(can || canDel) ? `<td><input type="checkbox" data-flbsel="${esc(l.orderNo + '|' + l.sku)}" style="width:auto"></td>` : ''}<td class="frz" style="text-align:left;font-weight:600">${esc(l.orderNo)}</td>
        <td style="text-align:left"><b style="font-family:ui-monospace,monospace">${esc(l.sku)}</b><div class="muted" style="font-size:11.5px">${esc([l.articleSubtype || l.articleType, l.color, l.size].filter(Boolean).join(' · '))}</div></td>
        <td class="num">${nf(l.qty)}</td>
        <td style="text-align:left;white-space:normal;max-width:360px"><b>${esc(flowBackTxt(b.why))}</b>${b.note ? `<div style="font-size:12.5px">${esc(b.note)}</div>` : ''}</td>
        <td class="muted" style="font-size:12px;white-space:nowrap">${esc(String(b.at).slice(0, 10))}<br>${esc(String(b.by || '').split('@')[0])}</td>
        <td style="white-space:nowrap">${so ? `<button class="ghost" data-so-open="${esc(l.orderNo)}" style="padding:3px 9px;font-size:12px">Open order</button> ` : ''}${can
          ? `<button data-flagain="${esc(l.orderNo + '|' + l.sku)}" style="padding:3px 9px;font-size:12px">Fixed — send to PPC</button>` : ''}${canDel
          ? ` <button class="ghost" data-flbdel="${esc(l.orderNo + '|' + l.sku)}" style="padding:3px 9px;font-size:12px;color:var(--bad,#b91c1c);border-color:var(--bad,#b91c1c)">Delete</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}

/** The pill the Order Console puts in front of a line that is with the sales team. */
const flowBackPill = r => flowIsBack(r) ? `<span class="pill pill-out" title="${esc('Sent back by ' + String(r.ppcBack.by || '').split('@')[0] + ' on ' + String(r.ppcBack.at).slice(0, 10) + ': ' + flowBackSays(r.ppcBack))}">Back with sales · ${esc(flowBackTxt(r.ppcBack.why))}</span> ` : '';

/* DELETE IT FROM HERE (Ravi, 22 Oct: "need delete option here" — lines PPC sent back that are not to be made at all: already
 * fulfilled by MCF, a duplicate, "delete this"). The sales team's own delete (orders/delete-requests.js): the line comes off the
 * order book and off its sales order, so approving the order again cannot bring it back; work booked against it stays. It is
 * filed as an answered deletion request, so Deletion requests keeps the record of who deleted it and why. */
function flowBackDelOpen(orderNo, sku) {
  if (typeof odrCanAnswer !== 'function' || !odrCanAnswer()) return;
  const l = flowBackLines().find(x => x.orderNo === obUC(orderNo) && x.sku === obUC(sku)); if (!l) return;
  const w = odrWork(l), b = l.ppcBack || {};
  ptOpenDialog({
    title: `Delete ${l.orderNo} · ${l.sku}`,
    subtitle: `${nf(l.qty)} pcs · ${[l.articleSubtype || l.articleType, l.color, l.size].filter(Boolean).join(' · ')}`,
    note: 'The line comes off the order book and off its sales order, so approving the order again will not bring it back. Work already booked against it stays where it is.',
    html: `<div style="font-size:12.5px">PPC sent it back: <b>${esc(flowBackSays(b))}</b></div>`
      + (w.any ? `<div class="err" style="margin-top:6px">Work is booked against it: ${esc(w.text)} — that work stays, it just stops counting against an order.</div>` : '')
      + `<label style="display:block;margin-top:8px">Why delete it?<input id="flbdWhy" type="text" value="${esc(b.note || flowBackTxt(b.why))}"></label>`,
    saveLabel: 'Delete the line',
    onSave: async () => {
      const why = String(($('flbdWhy') || {}).value || '').trim(); if (!why) return 'Say why it goes.';
      return flowBackDeleteNow([l], why);
    },
  });
}
/** Deletes the lines now. Each goes to the delete as a request and is never saved as "pending" first: that save was refused for a line
 * that had been deleted once before (21 Dec, SHP-RBP11404). The delete files each as a deleted request, so Deletion requests keeps who and why. */
async function flowBackDeleteNow(lines, why) {
  const now = new Date().toISOString();
  const reqs = lines.map(l => ({ id: odrId(l.orderNo, l.sku), status: 'pending', orderNo: l.orderNo, sku: l.sku, qty: l.qty, orderDate: l.orderDate || '',
    articleType: l.articleType || '', articleSubtype: l.articleSubtype || '', color: l.color || '', size: l.size || '', src: l.src || '',
    work: { cut: l.cut || 0, issued: l.issued || 0, received: l.received || 0, pressed: l.pressed || 0 },
    why: 'Sent back by PPC (' + flowBackSays(l.ppcBack || {}) + ') — ' + why, by: ME.email, at: now, from: 'ppcBack' }));
  try { return await odrDeleteReqs(reqs); } catch (e) { return 'Could not save: ' + (e.message || e); }
}
/* BULK (Ravi, 18 Dec: "ye sari delete request bulk me show hona chahiye jisase one time me delete kar saku"): tick the lines — or Select all —
 * and delete them in one go with one reason, or send the fixed ones to PPC together. The delete is exactly the single one above, run for every
 * ticked line: off the order book and the sales order, each filed as an answered deletion request. */
const flowBackTicked = () => Array.prototype.slice.call(document.querySelectorAll('[data-flbsel]:checked')).map(x => { const [orderNo, sku] = String(x.dataset.flbsel).split('|'); return { orderNo: obUC(orderNo), sku: obUC(sku) }; });
function flowBackBar() {
  const all = document.querySelectorAll('[data-flbsel]'), on = flowBackTicked().length, bar = document.getElementById('flbBar'), a = document.getElementById('flbAll');
  if (bar) { bar.style.display = on ? 'flex' : 'none'; const c = document.getElementById('flbCnt'); if (c) c.textContent = nf(on) + ' selected'; }
  if (a) { a.checked = !!on && on === all.length; a.indeterminate = on > 0 && on < all.length; }
}
function flowBackDelSelOpen() {
  if (typeof odrCanAnswer !== 'function' || !odrCanAnswer()) return;
  const lines = flowBackTicked().map(t => flowBackLines().find(x => x.orderNo === t.orderNo && x.sku === t.sku)).filter(Boolean);
  if (!lines.length) return;
  const worked = lines.filter(l => odrWork(l).any);
  ptOpenDialog({
    title: `Delete ${nf(lines.length)} line${lines.length > 1 ? 's' : ''}`,
    subtitle: `${nf(lines.reduce((t, l) => t + (+l.qty || 0), 0))} pcs in all`,
    note: 'Every ticked line comes off the order book and off its sales order, so approving the order again will not bring it back. Work already booked against a line stays where it is. This cannot be undone.',
    html: (worked.length ? `<div class="err" style="margin-bottom:8px">Work is booked against ${nf(worked.length)} of them — that work stays, it just stops counting against an order:<br>${worked.slice(0, 12).map(l => esc(l.orderNo + ' · ' + l.sku + ' (' + odrWork(l).text + ')')).join('<br>')}${worked.length > 12 ? '<br>…' : ''}</div>` : '')
      + '<label style="display:block">Why delete them?<input id="flbdWhyAll" type="text" placeholder="e.g. already fulfilled by MCF / wrong SKU, not to be made"></label>',
    saveLabel: `Delete ${nf(lines.length)} line${lines.length > 1 ? 's' : ''}`,
    onSave: async () => {
      const why = String(($('flbdWhyAll') || {}).value || '').trim(); if (!why) return 'Say why they go.';
      return flowBackDeleteNow(lines, why);
    },
  });
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('change', e => {
    const t = e.target; if (!t || !t.matches) return;
    if (t.matches('#flbAll')) { document.querySelectorAll('[data-flbsel]').forEach(x => { x.checked = t.checked; }); flowBackBar(); }
    else if (t.matches('[data-flbsel]')) flowBackBar();
  });
  document.addEventListener('click', e => {
    const d = e.target.closest && e.target.closest('[data-flbdelsel]'); if (d) { e.preventDefault(); flowBackDelSelOpen(); return; }
    const a = e.target.closest && e.target.closest('[data-flbagainsel]'); if (a) { e.preventDefault(); flowAgainOpen(flowBackTicked()); }
  });
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', e => {
  const d = e.target.closest && e.target.closest('[data-flbdel]'); if (!d) return;
  e.preventDefault(); const [orderNo, sku] = String(d.dataset.flbdel).split('|'); flowBackDelOpen(orderNo, sku);
});
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-flagain]'); if (!a) return;
  e.preventDefault();
  const [orderNo, sku] = String(a.dataset.flagain).split('|');
  flowAgainOpen([{ orderNo, sku }]);
});
