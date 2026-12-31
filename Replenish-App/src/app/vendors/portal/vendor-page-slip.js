/* ================= PRINTER'S NEW PAGE · THE CHALLAN OF A DELIVERY =================
 * The card "Open challan" shows, and its PDF, Excel and Print. Made from the delivery as listed, nothing is saved. */
const vpgSentEntry = no => VPG.data.sent.find(s => s.no === no);
const vpgFileName = entry => `challan-${vpgSentName(entry).replace(/[^\w-]+/g, '-')}`;
/* A design can be listed twice: what fits the order, and what is over it and waits for approval. The second says so. */
const vpgIsExtra = x => x.is === 'ask' || x.is === 'no';
/** The challan's rows: each line's own figure, then its extra. */
function vpgSlipLines(entry) {
  const first = id => entry.lines.findIndex(x => x.id === id);
  return [...entry.lines].sort((a, b) => first(a.id) - first(b.id) || vpgIsExtra(a) - vpgIsExtra(b));
}

VPG_CARDS.slip = () => {
  const s = vpgSentEntry(VPG.card.no);
  if (!s) return `<h2 id="vpgDlgTitle">This delivery is no longer listed</h2>${VPG_CLOSE}`;
  const row = x => { const l = vpgLine(x.id), p = vpgProduct(l); return `<tr><td>${esc(p.name)}${vpgIsExtra(x) ? '<br>' + vpgTag(VPG_SENT_MARK[x.is][0], VPG_SENT_MARK[x.is][1]) : ''}</td><td>${esc(vpgFabricOf(p))}</td><td>${esc(l.order)}</td><td class="r">${vpgNum(x.q)} ${vpgUnit(l)}</td></tr>`; };
  return `<div class="row"><h2 id="vpgDlgTitle">Challan ${esc(vpgSentName(s))}</h2>${VPG_CLOSE}</div><p>${esc(VP.name)} (${esc(VP.code)}) to Ridhi Home &amp; Living<br><span class="mu">Sent ${vpgDate(s.at)}</span></p><table><thead><tr><th>Product</th><th>Fabric</th><th>Order</th><th class="r">Quantity</th></tr></thead><tbody>${vpgSlipLines(s).map(row).join('')}</tbody></table><div class="dl tot"><b>Total</b><b>${vpgRowsQty(s.lines)}</b></div><div class="row noprint"><button class="btn go" data-vpg="challanPdf" data-v="${esc(s.no)}">Download PDF</button><button class="btn" data-vpg="challanExcel" data-v="${esc(s.no)}">Download Excel</button><button class="btn" data-vpg="print">Print</button></div>`;
};

function vpgSaveFile(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const vpgSaveExcel = (name, sheet) => vpgSaveFile(`${name}.xlsx`, vpgXlFile(sheet), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

/** What the PDF prints. */
function vpgChallanPaper(s) {
  const rows = vpgSlipLines(s).map(x => { const l = vpgLine(x.id), p = vpgProduct(l); return { product: p.name, fabric: vpgFabricOf(p), order: vpgIsExtra(x) ? `${l.order} (extra)` : l.order, qty: `${vpgNum(x.q)} ${vpgUnit(l)}` }; });
  return { no: vpgSentName(s), from: `${VP.name} (${VP.code})`, to: 'Ridhi Home & Living', sent: vpgDate(s.at), rows, total: vpgRowsQty(s.lines) };
}
function vpgChallanSheet(s) {
  const lines = s.lines.map(x => Object.assign({}, vpgLine(x.id), { sent: x.q, is: x.is })), [day, time] = s.at.split(' ');
  const columns = [vpgColumn('Challan', 'Challan no', 'strong', () => vpgSentName(s)), vpgColumn('Challan', 'Sent date', 'date', () => day), vpgColumn('Challan', 'Sent time', 'centre', () => time),
    ...vpgOrderColumns().filter(c => c.head !== 'Order date'), ...vpgItemColumns(), vpgColumn('Quantity', 'Sent qty', 'qty', l => l.sent), vpgColumn('Quantity', 'Unit', 'centre', vpgUnit),
    vpgColumn('Status', 'Status', 'alert', l => VPG_SENT_MARK[l.is][1])];
  return { title: `Challan ${vpgSentName(s)}`, columns, lines, unitOf: vpgUnit, flag: l => ['rej', 'no'].includes(l.is), summary: { head: 'Colour', of: l => vpgProduct(l).name },
    note: `Goods sent by ${VP.name} (${VP.code}) to Ridhi Home & Living on ${vpgDate(s.at)}, ${vpgPlural(lines.length, 'line')}` };
}
Object.assign(VPG_ACTIONS, {
  slip: no => { VPG.card = { kind: 'slip', no }; },
  print: () => window.print(),
  challanPdf: no => {
    const s = vpgSentEntry(no), text = vpgChallanPdf(vpgChallanPaper(s));
    vpgSaveFile(`${vpgFileName(s)}.pdf`, Uint8Array.from(text, c => c.charCodeAt(0)), 'application/pdf');
    vpgToast('Challan PDF downloaded');
  },
  challanExcel: no => { const s = vpgSentEntry(no); vpgSaveExcel(vpgFileName(s), vpgChallanSheet(s)); vpgToast('Challan Excel downloaded'); },
});
