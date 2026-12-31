/* ================= PRINTER ORDERS IN THE NEW PAGES' SHAPE (read only) =================
 * Ravi, 31 Dec 2026: the printer's and receiver's new pages copy the approved designs, on real data. This file turns the real vendor
 * orders, our RFD challan copies, what each printer says it sent and what we received into the shape those designs use:
 *   { vendors, products, lines, orderIds, challans, sent, clothRead }
 * The figures are the portal's own (vpOrdOf, vpRecvOf, vpSentKept), so the pages can never disagree with today's screens.
 * It only reads; nothing is saved here.
 * WHEN SOMETHING IS MISSING: while the printer's challan copies are not read, clothRead is false and every line shows no cloth, so
 * nothing can be sent past what was confirmed.
 *
 * A LINE: id "<order id>|<line number>" (what vprReceive takes), vendor (code), tab 'bulk' | 'shop', product (a key of products),
 * order (our order no.), salesOrders, ordered, given, due, promised (dates '' when none), qty (with approved extra), ofTotal,
 * cloth, isCapped (may not send more than cloth), done (closed or complete: never pending).
 * A SENT ENTRY: { no, vendor, at, older, lines: [{ id, q, is: 'got'|'way'|'rej'|'ask'|'no', why, on }] }. */

/** A moment as the India date and time, 'YYYY-MM-DD HH:MM'; '' when there is none. */
function vlnIndiaStamp(iso) {
  const ms = Date.parse(iso || '');
  return isFinite(ms) ? new Date(ms + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ') : '';
}

/* ---- which orders ---- */
/** What a printer is shown: cancelled, held back, unapproved and doubled orders are out. */
const vlnPrinterOrders = orders => flowVpHoldApply(vpVisible(vpPortalRows(orders)));
/** What the office is shown, the same orders vprPendingAll counts; one still waiting for approval only if goods were sent on it. */
const vlnOfficeOrders = orders => (orders || []).filter(o => o && o.vendorCode && o.status !== 'Cancelled' && !/^TEST/i.test(String(o.orderNo || ''))
  && (o.status !== 'Pending Approval' || vpVsAll(o).length > 0));

/* ---- the two pages' data ---- */
/** One printer's page. copies: its challan copies (printer-cloth.js), null while not read. */
function vlnForPrinter({ code, name, orders, copies }) {
  return vlnBuild([{ code, name, orders: vlnPrinterOrders(orders), copies }]);
}
/** The signed-in printer's own page, from what the portal has read. */
function vlnMine() {
  return vlnForPrinter({ code: VP.code, name: VP.name, orders: VP.rows, copies: PCL.read === VP.code ? PCL.rows : null });
}
/** Every printer, for the receiver's page. orders: VO.rows; the challan copies are FLOW.cloth (flowClothLoad). */
function vlnForOffice(orders) {
  const byCode = new Map();
  vlnOfficeOrders(orders).forEach(o => {
    if (!byCode.has(o.vendorCode)) byCode.set(o.vendorCode, { code: o.vendorCode, name: o.vendorName || voName(o.vendorCode), orders: [], copies: vlnOfficeCopies(o.vendorCode) });
    byCode.get(o.vendorCode).orders.push(o);
  });
  return vlnBuild([...byCode.values()]);
}
const vlnOfficeCopies = code => (FLOW.cloth ? pclCopies(FLOW.cloth[code]) : null);

function vlnBuild(printers) {
  const data = { vendors: [], products: {}, lines: [], orderIds: {}, challans: [], sent: [], clothRead: printers.every(p => !!p.copies) };
  const receipts = vlnReceipts(), sentByNo = new Map();
  printers.forEach(printer => {
    data.vendors.push({ code: printer.code, name: printer.name });
    const rows = vlnRows(printer);
    rows.forEach(row => {
      data.lines.push(vlnLine(data, row, printer));
      vlnSentPieces(row, receipts, printer.code).forEach(piece => vlnAddPiece(sentByNo, printer.code, row, piece));
    });
    data.challans.push(...vlnChallans(printer, rows));
  });
  data.sent = [...sentByNo.values()].sort((a, b) => b.at.localeCompare(a.at));
  return data;
}

/** The live lines of one printer's orders, each with its own id. */
function vlnRows(printer) {
  return (printer.orders || []).flatMap(o => {
    const sharing = vlnSharing(o);
    return voLines(o).map((l, i) => ({ o, l, id: o.id + '|' + i, sharing })).filter(row => !row.l.cancelled);
  });
}
/** How many lines of an order stand for each "<order>__<sku>" a challan copy names (a front and back print share one). */
function vlnSharing(o) {
  const count = {};
  voLines(o).forEach(l => new Set(pclLineKeys(l)).forEach(k => { count[k] = (count[k] || 0) + 1; }));
  return count;
}

/* ---- one line ---- */
function vlnLine(data, { o, l, id, sharing }, printer) {
  const product = vlnProduct(o, l), key = [product.sku, product.name, product.fabric, product.way, product.size, product.pri, product.unit || 'm'].join('|');
  data.products[key] = product;
  const order = o.orderNo || o.id, salesOrders = vlnSalesOrders(o, l), ordered = vpOrderIso(o), qty = vpOrdOf(o, l);
  if (salesOrders.length) data.orderIds[order] = [...new Set([...(data.orderIds[order] || '').split(', ').filter(Boolean), ...salesOrders])].join(', ');
  return Object.assign({ id, vendor: printer.code, tab: vpIsCustom(o) ? 'shop' : 'bulk', product: key, order, salesOrders, ordered, given: ordered,
    due: voWant(l), promised: voProm(l), qty, ofTotal: Math.max(qty, +l.orderedTotal || 0), done: vpLineIsDone(o, l) },
    vlnCloth({ o, l, sharing }, printer.copies, qty));
}
function vlnProduct(o, l) {
  const run = voRunning(o);
  const fabric = String((run ? l.fabricType : (l.articleSubtype || l.articleType)) || '');
  const product = { name: vpColour(l) || fabric || String(l.sku || ''), sku: String(l.sku || ''), fabric, way: run ? String(l.printDirection || '') : '',
    size: run ? '' : String(l.size || ''), pri: String(l.priority || ''), img: l.img || '', picSku: run ? vpPicSku(l) : String(l.sku || '') };
  return run ? product : Object.assign(product, { unit: 'pcs' });
}
/** The sales orders a line was placed for; a Shopify line keeps its own reference. */
function vlnSalesOrders(o, l) {
  if (vpIsShop(o)) return [l.shopRef || l.shopOrderNo].filter(Boolean).map(String);
  return [...new Set(vpForOrders(l).map(String))];
}

/* ---- the cloth: our challans' copies ---- */
/** What one copy carries for one line: how much (this line's share), in which unit, and whether it has reached the printer.
 * null when the copy has nothing for the line. */
function vlnCopyFor(c, { o, l, sharing }) {
  if (!c || c.cancelled) return null;
  const keys = new Set(pclLineKeys(l)), matched = (c.lines || []).filter(x => x && keys.has(flowKey(x.orderNo, x.sku)));
  if (!matched.length) return null;
  const lineUnit = voUnit(o), held = pclIsHeld(c), unitOf = x => (held ? lineUnit : x.unit || 'm');
  const unit = matched.some(x => unitOf(x) === lineUnit) ? lineUnit : unitOf(matched[0]);
  const q = matched.filter(x => unitOf(x) === unit).reduce((sum, x) => sum + (+(unit === 'pcs' ? x.pcs : x.metres) || 0) / (sharing[flowKey(x.orderNo, x.sku)] || 1), 0);
  const matchedKeys = [...new Set(matched.map(x => flowKey(x.orderNo, x.sku)))];
  return { q: vpVsRound(q), unit, keys: matchedKeys, arrived: vlnArrived(c, matchedKeys, o) };
}
/* HAS THIS CHALLAN REACHED THE PRINTER? Only by its own marks: "Received" on it or on the order's line, or its own goods back.
 * What the printer has sent on the line does not count (31 Dec): it came of an earlier challan, and counting it put cloth still
 * in transit inside the limit and took its "Received" button away. */
function vlnArrived(c, keys, o) {
  if (c.received) return true;
  if (!pclIsHeld(c) && !flowClothLinesOn()) return false;
  return keys.every(k => !!(c.receivedLines || {})[k] || (!pclIsHeld(c) && vlnCameBack(c, k, o)));
}
/** Office: the challan's own receipts cover it. Printer: the order's progress lists this challan and all given on the line is back. */
function vlnCameBack(c, key, o) {
  return flowClothPrintedBack(c.no, key) || (ptList(o.flowProg && o.flowProg.challans).some(x => x.no === c.no) && flowProgBack(o, key));
}
/* THE CAP (Ravi, 31 Dec): a printer may not send more than the cloth they confirmed, for challans with a printer copy. An older
 * order, or cloth counted in another unit than the line, keeps today's rule: the whole order, unless we still owe the cloth. */
function vlnCloth(row, copies, qty) {
  if (!copies) return { cloth: 0, isCapped: true };
  const found = copies.map(c => vlnCopyFor(c, row)).filter(Boolean), lineUnit = voUnit(row.o);
  if (found.length && found.every(f => f.unit === lineUnit)) return { cloth: vpVsRound(found.filter(f => f.arrived).reduce((sum, f) => sum + f.q, 0)), isCapped: true };
  const waiting = found.length ? !found.some(f => f.arrived) : !!row.l.awaitRfd || (voDueOf(row.o, row.l) || {}).st === 'wait';
  return { cloth: waiting ? 0 : qty, isCapped: false };
}
/** Our challans to one printer that carry cloth for its lines, newest first. got: the day it all reached them, '' until then. */
function vlnChallans(printer, rows) {
  return (printer.copies || []).map(c => {
    const lines = rows.map(row => { const f = vlnCopyFor(c, row); return f && Object.assign({ id: row.id }, f); }).filter(Boolean);
    const got = lines.every(x => x.arrived) ? vlnGotDay(c) : '';
    return { no: c.no, vendor: printer.code, date: String(c.date || '').slice(0, 10), got, held: pclIsHeld(c), lines };
  }).filter(c => c.lines.length);
}
/** The day the printer pressed received; goods that came back without a press count from the challan's own day. */
function vlnGotDay(c) {
  const presses = [c.received, ...Object.values(c.receivedLines || {})].map(x => vlnIndiaStamp(x && x.at).slice(0, 10)).filter(Boolean).sort();
  return presses.pop() || String(c.date || '').slice(0, 10);
}

/* ---- what was sent, received and rejected ---- */
/** Every receipt on our challans; null on a printer's sign-in, which cannot read them. delivery: the printer's delivery it names. */
function vlnReceipts() {
  if (typeof FLOW === 'undefined' || !FLOW.ch) return null;
  return flowRecvRows('', false).map(r => ({ key: r.l.ruffleOnly ? r.l.key + FLOW_RUF : r.l.key, unit: r.unit, qty: r.qty, day: r.day, delivery: r.challan || r.olderKey }));
}
/** A printer's sign-in: the receipts that name a delivery, as the office wrote them onto the order (flowVoProgOf). */
function vlnSummaryReceipts(o) {
  const p = o.flowProg || {};
  return ptList(p.receipts).filter(r => r.delivery).flatMap(r => Object.entries(r.lines || {})
    .map(([key, qty]) => ({ key, unit: p.unit, qty: +qty, day: String(r.date || '').slice(0, 10), delivery: r.delivery })));
}
const vlnParts = l => (voParts(l).length ? voParts(l) : (l.flowKey ? [l.flowKey] : []));
/** One line's share of the receipts, halved where two lines stand for one flow line, as vpRecvOf counts them. */
function vlnLineReceipts({ o, l }, receipts) {
  const keys = new Set(vlnParts(l).map(vpRecvKey)), count = vpRecvCnt(o, l);
  return (receipts || vlnSummaryReceipts(o)).filter(r => keys.has(r.key) && r.unit === voUnit(o)).map(r => Object.assign({}, r, { qty: r.qty / (count[r.key] || 1) }));
}
/** What was taken in from each delivery, with the last day it was. */
function vlnByDelivery(receipts) {
  const byNo = new Map();
  receipts.filter(r => r.delivery).forEach(r => {
    const sum = byNo.get(r.delivery) || { delivery: r.delivery, qty: 0, day: '' };
    byNo.set(r.delivery, { delivery: r.delivery, qty: sum.qty + r.qty, day: r.day > sum.day ? r.day : sum.day });
  });
  return [...byNo.values()];
}
const vlnReceivedOn = (l, receipts) => [...receipts.map(r => r.day), ...voDels(l).map(d => vprIsoOfDmy(voDayOf(d.date)))].filter(Boolean).sort().pop() || '';
const vlnRejects = (o, l) => vpRejOf(o, l).map(r => ({ q: +r.qty, delivery: r.challan || r.olderKey || '', facts: { is: 'rej', why: r.reason || '', on: vlnIndiaStamp(r.at).slice(0, 10) } }));

/* One line's goods, split over its batches. A receipt or reject that names its delivery comes off that delivery; only the rest is
 * shared oldest first, rejects before receipts. What is left is on the way. So the pieces marked 'got' add up to vpRecvOf, and
 * those marked 'way' to what vprPendingAll still waits for. */
function vlnSentPieces(row, receipts, code) {
  const { o, l } = row, all = vpVsOf(o, l).filter(b => !b.removed);
  const open = all.filter(vpVsCounts).map(batch => ({ batch, left: +batch.qty, no: vlnBatchNo(code, batch) }));
  const pieces = all.filter(b => !vpVsCounts(b)).map(b => ({ batch: b, q: +b.qty, is: b.rejected ? 'no' : 'ask' }));
  const take = (q, facts, from) => vlnTake({ open, pieces }, q, facts, from);
  const addRest = (q, facts) => { if (q > 0) pieces.push(Object.assign({ batch: null, q }, facts)); };
  const mine = vlnLineReceipts(row, receipts), rejects = vlnRejects(o, l);
  let toReceive = vpRecvOf(l, o).qty;
  rejects.filter(r => r.delivery).forEach(r => { r.q = take(r.q, r.facts, r.delivery); });
  vlnByDelivery(mine).forEach(d => {
    const q = vpVsRound(Math.min(d.qty, toReceive));
    toReceive = vpVsRound(toReceive - q + take(q, { is: 'got', on: d.day }, d.delivery));
  });
  rejects.forEach(r => addRest(take(r.q, r.facts), r.facts));
  const facts = { is: 'got', on: vlnReceivedOn(l, mine) };
  addRest(take(toReceive, facts), facts);
  open.filter(b => b.left > 0).forEach(b => pieces.push({ batch: b.batch, q: b.left, is: 'way' }));
  return pieces;
}
/** Take q off the open batches, oldest first (from: only that delivery's). Adds the pieces; returns what found no batch. */
function vlnTake({ open, pieces }, q, facts, from) {
  let rest = q;
  open.filter(b => !from || b.no === from).forEach(b => {
    const part = vpVsRound(Math.min(b.left, rest)); if (!(part > 0)) return;
    b.left = vpVsRound(b.left - part); rest = vpVsRound(rest - part);
    pieces.push(Object.assign({ batch: b.batch, q: part }, facts));
  });
  return rest;
}

/* A delivery is the batches saved on one challan; older ones, with no challan, are the printer's batches of one minute. */
const vlnOlderNo = (code, at) => `Older ${code} ${at}`;
const vlnBatchNo = (code, batch) => batch.challan || vlnOlderNo(code, vlnIndiaStamp(batch.at));
function vlnAddPiece(sentByNo, code, { o, id }, { batch, q, is, why, on }) {
  const at = batch ? vlnIndiaStamp(batch.at) : (on || vpOrderIso(o)) + ' 00:00';
  const no = batch ? vlnBatchNo(code, batch) : vlnOlderNo(code, at);
  if (!sentByNo.has(no)) sentByNo.set(no, { no, vendor: code, at, older: !(batch && batch.challan), lines: [] });
  sentByNo.get(no).lines.push({ id, q, is, why: why || '', on: on || '' });
}
