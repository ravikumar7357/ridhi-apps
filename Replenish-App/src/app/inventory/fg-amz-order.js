/* ================= FINISHED GOODS, SEND TO FBA: THE "AMZ ORDER" CARD =================
 * Business rule (17 Dec, Ravi): "add AMZ order: the list of all the Amazon sales orders that are running, and beside each a pill
 * that tells whether the SKUs are there or not; if all the SKUs are there, make the packing list." One pop-up card from the AMZ order button
 * on the Send to FBA toolbar, holding the list itself and nothing else: one row per running order, the pill beside it, and Make packing list
 * on the row (only when the pill is green). No dropdown.
 * A SKU is "there" when the store can give every piece the order still needs of it; the packing list is an FBA list made for that order
 * with the order's full remaining need, and Scan to pack opens on it.
 *
 * Nothing new is counted here. The orders and what each still needs come from fba-amazon-orders.js and fba-list-link.js (an order's
 * room = pending minus what its other open lists already hold); what the store can give is the limit Make FBA list itself refuses above
 * (fblvCap); the list is made by fblMake, once per order per card, so a second press saves nothing twice.
 *
 * WHEN SOMETHING GOES WRONG:
 *   loud, to the user — orders or lists that cannot be read, an order that is gone or short by the time of the press, a refused save: each
 *     says what happened and what to do; nothing is retried quietly and no list is made with fewer pieces than the order needs.
 *   quiet, with a console line — none. */
const AMO_SHOWN = 12;   // short SKUs named in the pill's tooltip; the pill still counts them all

/** One order against the store. cap(sku, account, lane): the most pieces a new list may take of the SKU now; accountOf(sku): its FBA
 *  account, '' when not known. Nothing is read or written here.
 *  { no, lines: [{ sku, qty }], short: [{ sku, need, can }], account, lane, why } — why: the sentence for when no list can be made, else ''. */
function amoCheck(order, lists, cap, accountOf) {
  const room = fllRoom(order, lists);
  const lines = order.skus.filter(s => room[s.sku] > 0).map(s => ({ sku: s.sku, qty: room[s.sku] }));
  const accounts = [...new Set(lines.map(l => accountOf(l.sku)).filter(Boolean))];
  const account = accounts[0] || '', lane = FBAO_LANE[order.mode] || '';
  const short = lines.map(l => ({ sku: l.sku, need: l.qty, can: cap(l.sku, account, lane) })).filter(x => x.can < x.need);
  return { no: order.no, lines, short, account, lane, why: amoWhy(order, lines, accounts) };
}
function amoWhy(order, lines, accounts) {
  if (!lines.length) return `${order.no} is already fully on FBA lists — open them under FBA lists waiting.`;
  if (accounts.length > 1) return `${order.no} has SKUs of both Ridhi FBA and CPC FBA — one list is for one account, so make its lists from the ticked SKUs, one brand at a time.`;
  if (!FBAO_LANE[order.mode]) return `${order.no} has no AIR or SEA mode, so the list's lane is not known — set the mode on the sales order first.`;
  return '';
}
const amoPieces = c => c.lines.reduce((n, l) => n + l.qty, 0);
const amoLabel = o => `${o.no} · ${o.mode || 'no mode'} · ${nf(o.skus.length)} SKU(s) · ${nf(o.pending)} pcs to send`;

/** The pill and the sentence under the dropdown. tone: pill class. */
function amoSummary(c) {
  const n = c.short.length;
  if (n) return { tone: 'pill-out', pill: `${nf(n)} SKU${n === 1 ? '' : 's'} not in store`,
    say: `${nf(n)} of the ${nf(c.lines.length)} SKU(s) this order still needs cannot be given from the store in full. Make the packing list once the pill turns green.` };
  if (c.why) return { tone: 'muted', pill: c.lines.length ? 'No list to make' : 'Already on an FBA list', say: c.why };
  return { tone: 'pill-ok', pill: `All ${nf(c.lines.length)} SKU${c.lines.length === 1 ? '' : 's'} in store`,
    say: `Make packing list puts ${nf(amoPieces(c))} pcs on one ${FBLV_LANE_NAMES[c.lane] || c.lane} FBA list for ${c.no}, then opens Scan to pack on it.` };
}
/* ---- the card ---- */
const amoAccountOf = sku => (typeof fgiFbaAcctFor === 'function' ? fgiFbaAcctFor(obUC(sku)) : '');
/** The check of one order on the figures as they are now. */
function amoCheckNow(order, book) {
  const cap = (sku, account, lane) => (account && lane ? fblvCap(sku, account, lane, book) : Math.max(0, fgiOf(sku).current));
  return amoCheck(order, fblLists(), cap, amoAccountOf);
}
/** The words in a pill's tooltip: what the pill means and which SKUs are short. */
const amoTip = (s, c) => s.say + c.short.slice(0, AMO_SHOWN).map(x => `\n${x.sku}: order needs ${nf(x.need)}, store can give ${nf(x.can)}`).join('')
  + (c.short.length > AMO_SHOWN ? `\nand ${nf(c.short.length - AMO_SHOWN)} more` : '');
/** One order's row: the order, the pill beside it, and Make packing list when every SKU is there. */
function amoRowHtml(o, book) {
  const c = amoCheckNow(o, book), s = amoSummary(c), ok = !c.why && !c.short.length;
  return '<div class="amo-row" style="display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line,#e5e7eb)">'
    + `<div style="flex:1;min-width:0"><b>${esc(o.no)}</b> <span class="muted">${esc(amoLabel(o).slice(o.no.length + 3))}</span></div>`
    + `<span class="pill ${s.tone}" style="white-space:nowrap" title="${esc(amoTip(s, c))}">${esc(s.pill)}</span>`
    + (ok ? `<button type="button" data-amo-make="${esc(o.no)}">Make packing list</button>` : '') + '</div>';
}
/** THE CARD. The running orders are read when the card opens (once; Refresh on FBA Dispatch reads them again). */
async function amoOpen() {
  if (!fblvMayList()) return;
  const unread = await fblvReread();
  if (unread) return fblvSay('fgMsg', unread, true);
  if (typeof SOX !== 'undefined' && !SOX.rows) { try { await fbaoLoad(false); } catch (e) { console.error('AMZ order: the Amazon orders were not read', e); } }
  const orders = fllOrdersNow();
  if (!orders) return fblvSay('fgMsg', FLL_NO_ORDERS, true);
  if (!orders.length) return fblvSay('fgMsg', 'No Amazon order is running — none has pieces still to send.', true);
  const book = fgaBook(), ids = {};   // one list id per order per card, so a second press makes nothing twice
  ptOpenDialog({ title: 'AMZ order', wide: true, html: orders.map(o => amoRowHtml(o, book)).join('') });
  $('ptDlgBody').onclick = e => {
    const b = e.target.closest && e.target.closest('[data-amo-make]');
    if (b) amoPress(b, ids);
  };
}
/** Make packing list on a row: the button is off while it works; a refusal is said on the card, which stays open. */
async function amoPress(button, ids) {
  button.disabled = true;
  try {
    const why = await amoMake(button.getAttribute('data-amo-make'), ids);
    if (why) { ptDlgMsg(why, true); button.disabled = false; return; }
    ptDlgClose();
  } catch (e) { ptDlgMsg('The packing list was not made: ' + (e.message || e), true); button.disabled = false; }
}
/** MAKE THE ORDER'S LIST, then open Scan to pack on it. '' when made, else the sentence to show. Everything is looked at again at the
 *  moment of the press: the order may have been completed, or its stock taken, since the card opened. */
async function amoMake(no, ids) {
  const orders = await fllOrdersFresh();
  if (!orders) return FLL_NO_ORDERS;
  const unread = await fblvReread();
  if (unread) return unread;
  if (ids[no] && fblLists()[ids[no]]) return amoOpenScan(ids[no]);   // a repeat press after the list was saved: open it, make nothing twice
  const order = orders.find(o => o.no === no);
  if (!order) return `${no} has nothing left to send (it is complete, or no longer an approved Amazon order) — close this and open AMZ order again.`;
  const c = amoCheckNow(order, fgaBook());
  if (c.why) return c.why;
  if (c.short.length) return `${nf(c.short.length)} SKU(s) of ${no} are not in the store in full now (${c.short.slice(0, 3).map(x => x.sku).join(', ')}${c.short.length > 3 ? '…' : ''}) — nothing was made.`;
  const id = ids[no] = ids[no] || fgiNewId('FBL');
  const refused = await fblMake({ id, account: c.account, lane: c.lane, lines: c.lines.map(l => ({ sku: l.sku, qty: String(l.qty) })), orderNo: no });
  if (refused) return refused;
  renderFgi();
  fblvSay('fgMsg', `FBA list made for ${no}: ${nf(c.lines.length)} SKU(s), ${nf(amoPieces(c))} pcs.`);
  return amoOpenScan(id);
}
/** Scan to pack on the list, after the card has closed. A list that is made but cannot open is said, not lost. */
function amoOpenScan(id) {
  if (typeof pkvOpenFbaList !== 'function') return '';
  setTimeout(() => pkvOpenFbaList(id).catch(e => fblvSay('fgMsg', 'The list is made, but Scan to pack did not open: ' + (e.message || e), true)), 0);
  return '';
}
if ($('fgAmzOrder')) $('fgAmzOrder').onclick = () => amoOpen().catch(e => fblvSay('fgMsg', 'AMZ order could not open: ' + (e.message || e), true));
