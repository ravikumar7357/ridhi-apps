/* ================= RECEIVER'S PAGE · HISTORY AND THE DELIVERY CHALLAN =================
 * Every receipt on our challans and every reject, on the day it happened, with the printer's delivery challan where the receipt
 * carries it (those made on this page do; older ones show as older). It only reads. */
const RCV_RESULTS = { got: ['t-green', 'Received'], rej: ['t-red', 'Rejected'] };

/** One receipt or reject as a row. design: the colour name, for counting designs against the gate. A row of a known line shows
 * that line's order number, received and rejected alike (a receipt on a challan names the order it was made for). */
function rcvHistoryRow(r) {
  const line = r.lineId ? rcvLine(r.lineId) : null;
  return Object.assign({ line, design: line ? rcvProduct(line).name : r.sku }, r, line ? { orderNo: line.order } : {});
}
function rcvReceiptRows() {
  return flowRecvRows('', false).map(r => rcvHistoryRow({ result: 'got', day: r.day, code: r.printerCode, printer: r.printer, orderNo: r.orderNo, sku: r.sku,
    qty: r.qty, unit: r.unit, challan: r.challan, gie: r.gie, why: '', lineId: rcvD().byFlowKey.get(r.printerCode + '|' + r.l.key) || '' }));
}
function rcvRejectRows() {
  return (VO.rows || []).filter(o => o && o.vendorCode).flatMap(o => voLines(o).flatMap((l, i) => vpRejOf(o, l).map(r => rcvHistoryRow({ result: 'rej',
    day: vlnIndiaStamp(r.at).slice(0, 10), code: o.vendorCode, printer: o.vendorName || voName(o.vendorCode), orderNo: o.orderNo || o.id, sku: obUC(l.sku),
    qty: +r.qty || 0, unit: r.unit || voUnit(o), challan: r.challan || '', gie: r.gie, why: r.reason || '', lineId: rcvLine(o.id + '|' + i) ? o.id + '|' + i : '' }))));
}
let RCV_HIST = { data: null, rows: [] };
/** Every receipt and reject, newest first; worked out once per read. */
function rcvHistoryRows() {
  if (RCV_HIST.data !== rcvD()) RCV_HIST = { data: rcvD(), rows: rcvReceiptRows().concat(rcvRejectRows()).sort((a, b) => b.day.localeCompare(a.day)) };
  return RCV_HIST.rows;
}
const rcvReceiptText = r => [r.challan, r.orderNo, r.sku, r.printer, r.line ? rcvLineText(r.line) : ''].join(' ');
const rcvHistoryShown = () => rcvHistoryRows().filter(r => rcvFromPrinter(r.code) && (!RCV.result || r.result === RCV.result) && rcvInDates(r.day) && rcvWasSearched(rcvReceiptText(r)));
const rcvHistoryTotals = rows => Object.entries(RCV_RESULTS).map(([key, r]) => [r[1], rows.filter(x => x.result === key)]).filter(([, list]) => list.length)
  .map(([name, list]) => `${name} ${['m', 'pcs'].map(u => [rcvSum(list.filter(x => x.unit === u), x => x.qty), u]).filter(([q]) => q > 0).map(([q, u]) => `${rcvNum(q)} ${u}`).join(' and ')}`).join(', ');

/* ---- the screen ---- */
function rcvHistoryPage() {
  const rows = rcvHistoryShown(), days = [...new Set(rows.map(r => r.day))];
  const heads = ['Item', 'Printer', 'Challan', 'Order', 'Quantity', 'Result'];
  const day = d => {
    const list = rows.filter(r => r.day === d);
    return `<tbody><tr><td class="gcell" colspan="6"><div class="gh"><b>${d === dToday() ? 'Today' : rcvDate(d)}</b><i></i><span>${rcvHistoryTotals(list)}</span></div></td></tr>${list.map(rcvHistoryLine).join('')}</tbody>`;
  };
  const table = `<div class="scroll"><table class="engraved team hist"><thead><tr>${heads.map(h => `<th class="${h === 'Quantity' ? 'r' : ''}">${h}</th>`).join('')}</tr></thead>${days.map(day).join('')}</table></div>`;
  const result = rcvSelect('result', 'Result', [['', 'Received and rejected'], ...Object.entries(RCV_RESULTS).map(([k, r]) => [k, r[1]])], RCV.result);
  return rcvPage(rcvPrinterPick() + result + rcvSearchBox() + rcvDateBox({ ordered: 'Date received or rejected' }) + rcvBtn('historyExcel', 'Excel'),
    `<div class="row head"><h2>History</h2><span class="mu">${rcvHistoryTotals(rows)}</span>${rcvOnlyNote()}${rcvUpdatedAt()}</div>${rows.length ? table : rcvEmpty('Nothing received in these dates')}`);
}
function rcvHistoryLine(r) {
  const item = r.line ? rcvProductLine(r.line) : `<div class="item"><span class="pic"></span><span><b>${esc(r.sku)}</b></span></div>`;
  const slip = r.challan && rcvD().sent.some(s => s.no === r.challan);
  return `<tr><td class="c-item">${item}</td><td class="c-printer">${esc(r.printer)}</td><td class="c-challan">${slip ? rcvBtn('slip', esc(r.challan), 'link', r.challan) : esc(r.challan || 'older')}</td><td class="c-order">${esc(r.orderNo)}</td><td class="r c-come"><b>${rcvNum(r.qty)} ${esc(r.unit)}</b></td><td class="c-result"><span class="tag ${RCV_RESULTS[r.result][0]}">${esc(RCV_RESULTS[r.result][1] + (r.why ? `, ${r.why}` : ''))}</span></td></tr>`;
}
const RCV_HISTORY_COLUMNS = [
  ['Date', r => r.day], ['Printer', r => r.printer], ['Challan no', r => r.challan || 'older'], ['Order no', r => r.orderNo], ['SKU', r => r.sku],
  ['Colour', r => (r.line ? rcvProduct(r.line).name : '')], ['Fabric', r => (r.line ? rcvSizeOf(r.line) : '')], ['Received qty', r => (r.result === 'got' ? r.qty : 0)],
  ['Rejected qty', r => (r.result === 'rej' ? r.qty : 0)], ['Unit', r => r.unit], ['Reason for rejection', r => r.why],
];
function rcvHistoryExcel() {
  const rows = rcvHistoryShown();
  if (!rows.length) { rcvSay('No lines here to put in Excel', true); return; }
  rcvSaveExcel(`received-history-${dToday()}`, rcvSheetRows(RCV_HISTORY_COLUMNS, rows));
}

/* ---- the delivery challan ---- */
const RCV_SENT_MARK = { way: 'On the way', got: 'Received', rej: 'Rejected', ask: 'Extra, waiting for approval', no: 'Extra not approved' };
function rcvSlipCard() {
  const s = rcvD().sent.find(x => x.no === RCV.slip);
  if (!s) return `<div class="row"><h2>Challan</h2>${rcvBtn('close', 'Close', 'btn push')}</div>`;
  const row = x => { const l = rcvLine(x.id); return `<tr><td>${esc(rcvProduct(l).name)}</td><td>${esc(rcvSizeOf(l))}</td><td>${esc(l.order)}</td><td class="r">${rcvNum(x.q)} ${rcvUnit(l)}</td><td>${RCV_SENT_MARK[x.is]}</td></tr>`; };
  return `<div class="row"><h2>${esc(s.older ? 'Older delivery' : 'Challan ' + s.no)}</h2>${rcvBtn('close', 'Close', 'btn push noprint')}</div><p>${esc(rcvPrinterName(s.vendor))} (${esc(s.vendor)}) to Ridhi Home &amp; Living<br><span class="mu">Sent ${rcvDate(s.at)}</span></p>
    <table><thead><tr><th>Product</th><th>Fabric</th><th>Order</th><th class="r">Quantity</th><th>Status</th></tr></thead><tbody>${s.lines.map(row).join('')}</tbody></table><div class="dl tot"><b>Total</b><b>${rcvRowsQty(s.lines)}</b></div>
    <div class="row noprint">${rcvBtn('slipExcel', 'Download Excel', 'btn go', s.no)}${rcvBtn('print', 'Print or save as PDF')}</div>`;
}
function rcvSlipExcel(no) {
  const s = rcvD().sent.find(x => x.no === no);
  if (!s) return;
  const columns = [['Challan no', () => s.no], ['Sent', () => s.at], ['Order no', x => rcvLine(x.id).order], ['SKU', x => rcvProduct(rcvLine(x.id)).sku],
    ['Colour', x => rcvProduct(rcvLine(x.id)).name], ['Fabric', x => rcvSizeOf(rcvLine(x.id))], ['Sent qty', x => x.q], ['Unit', x => rcvUnit(rcvLine(x.id))], ['Status', x => RCV_SENT_MARK[x.is]]];
  rcvSaveExcel(`challan-${no.replace(/[^A-Za-z0-9_-]+/g, '-')}`, rcvSheetRows(columns, s.lines));
}
/** Print the challan card alone. */
function rcvPrintSlip() {
  document.body.classList.add('rcv-printing');
  window.addEventListener('afterprint', () => document.body.classList.remove('rcv-printing'), { once: true });
  window.print();
}
