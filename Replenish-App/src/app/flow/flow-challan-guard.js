/* ================= CLOTH GOES ONLY WHERE AN ORDER SAYS WHAT TO PRINT ================= *
 *
 * Ravi, 18 Dec: "the printer order and challan only should be made of the orders that are in the sales order, it's wrong how
 * can it be sent". Cloth had reached printers with nothing on their list to print it for: on 1 Dec RFD-202612-001 went to
 * RBP-Bagru and that evening a clean-up deleted 13 of its lines' orders; on 12 Dec four Choudhary orders were deleted after
 * their cloth had gone.
 *
 * Before any RFD challan is saved (flowChallanWrite: the Demand window, the Send to printer card and Cut to size all come
 * there), every line must
 *   1. be on its sales order: the same order number and SKU (case, spaces and dashes ignored, so RTC-165 = RTC165), the order
 *      not cancelled;
 *   2. have an open line on a vendor order at that same printer: the printer's own list says what to print on that cloth.
 * An order placed by hand on the Vendor Portal (the Vendor orders chip of Send to printers, lines marked vo) has no sales order
 * by its nature: its lines are checked only against the printer's list — the order is that printer's, not cancelled, and the
 * line not cancelled (Ravi, 18 Dec: "allow them, check only the printer's list").
 *
 * Errors: this fails loudly. One line that does not pass stops the whole challan, and the words name the order, the SKU and
 * who puts it right. If the sales orders or the printer's orders cannot be read, nothing is sent: cloth is stock, so the
 * check never guesses. A test order's challan is not checked (its orders are made up).
 * Switch chGuard: on for everybody (flowSwitchOn, flow-challan.js); switched off, challans are made exactly as before.
 */
const flowChGuardOn = () => flowSwitchOn('chGuard');
const FLOW_CH_GUARD_SHOWN = 6;   // lines named in the refusal; the rest are counted

/** '' when every line of the challan may go to printer `code`, else the refusal in words. Reads each sales order once and the
 *  printer's orders fresh, so an order deleted a minute ago is not trusted. */
async function flowChGuard(ch, code, how) {
  if (!flowChGuardOn() || (how && how.isTest)) return '';
  const lines = (ch.lines || []).filter(Boolean), who = (ch.vendor && ch.vendor.name) || code;
  let sales, orders;
  try { [sales, orders] = await Promise.all([flowChSalesOf(lines), ptGetFresh('pt_vendorOrders/' + code)]); }
  catch (e) { return `Could not check the sales orders and ${who}'s orders (${(e && e.message) || e}) — nothing was sent. Try again.`; }
  return flowChGuardWords(flowChGuardMisses(lines, sales, ptList(orders || {})), who);
}

/** The lines that may not go: [{ orderNo, sku, why: 'sales' | 'sku' | 'printer' }]. Plain: the records are handed in. */
function flowChGuardMisses(lines, salesByOrder, printerOrders) {
  const open = flowChOpenKeys(printerOrders);
  return lines.map(l => {
    const orderNo = flowChOrderOf(l), sku = String(l.sku || '');
    if (l.vo) return flowChOnPrinterOrder(l, printerOrders) ? null : { orderNo, sku, why: 'vendor' };
    const so = salesByOrder[orderNo];
    if (!so || /cancel/i.test(String(so.status || ''))) return { orderNo, sku, why: 'sales' };
    if (!flowChOnSalesOrder(so, sku)) return { orderNo, sku, why: 'sku' };
    if (!open.has(l.ruffleOnly ? l.key + FLOW_RUF : l.key)) return { orderNo, sku, why: 'printer' };
    return null;
  }).filter(Boolean);
}

/** One read per sales order on the challan: { orderNo: sales order or null }. */
async function flowChSalesOf(lines) {
  const nos = [...new Set(lines.filter(l => !l.vo).map(flowChOrderOf).filter(Boolean))];
  const got = await Promise.all(nos.map(no => ptGet('pt_salesOrders/' + no)));
  return Object.fromEntries(nos.map((no, i) => [no, got[i] || null]));
}

/** The order a challan line is for: its own, else the order part of its key ("<order>__<sku>"). */
const flowChOrderOf = l => String(l.orderNo || String(l.key || '').split('__')[0] || '').trim();

/** The same SKU, the way people write it: case, spaces and dashes do not count. */
const flowChSameSku = s => String(s || '').toUpperCase().replace(/[\s-]/g, '');
const flowChOnSalesOrder = (so, sku) => ptList(so.lines || []).some(x => x && flowChSameSku(x.sku) === flowChSameSku(sku));

/** Every order line a printer still has open (order and line not cancelled), as flow keys — a ruffle part as <key>~ruffle. */
function flowChOpenKeys(printerOrders) {
  const keys = new Set();
  (printerOrders || []).forEach(o => {
    if (!o || o.status === 'Cancelled') return;
    ptList(o.lines || []).forEach(l => { if (l && !l.cancelled) flowVoLineKeys(l).forEach(k => keys.add(k)); });
  });
  return keys;
}

/** A hand-placed vendor order's line (key "vo|<order id>|<line id or SKU>") is open on this printer's list: the order is
 *  his and not cancelled, and the line is there and not cancelled. */
function flowChOnPrinterOrder(l, printerOrders) {
  const [, orderId, lineRef] = String(l.key || '').split('|');
  const o = (printerOrders || []).find(x => x && (x.id === orderId || x._key === orderId));
  if (!o || o.status === 'Cancelled') return false;
  return ptList(o.lines || []).some(x => x && !x.cancelled && (x.lineId === lineRef || (!x.lineId && obUC(x.sku) === obUC(lineRef))));
}

/** The flow keys one vendor order line stands for: each part of its flowPart ("<key>|<what>+…"), and its flowKey. */
function flowVoLineKeys(l) {
  const parts = String((l && l.flowPart) || '').split('+').filter(Boolean).map(flowVoPartKey);
  return l && l.flowKey ? parts.concat([l.flowKey]) : parts;
}

/** The refusal: each line that cannot go and who puts it right; '' when none. */
function flowChGuardWords(misses, who) {
  if (!misses.length) return '';
  const say = m => `${m.orderNo} ${m.sku}: ${m.why === 'sales' ? 'no sales order — raise it first'
    : m.why === 'sku' ? 'this SKU is not on its sales order — put the right SKU on the sales order or the Order Book first'
      : m.why === 'vendor' ? `this order is not open on ${who}'s list (cancelled, or another printer's) — check the order on the Vendor Portal`
        : `${who} has no open order for it — PPC makes the print order first`}`;
  const more = misses.length - FLOW_CH_GUARD_SHOWN;
  return `Not sent — cloth goes only for orders on a sales order and on ${who}'s list. `
    + misses.slice(0, FLOW_CH_GUARD_SHOWN).map(say).join(' · ') + (more > 0 ? ` · and ${nf(more)} more line(s)` : '');
}
