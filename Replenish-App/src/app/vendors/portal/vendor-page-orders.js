/* ================= PRINTER'S NEW PAGE · BULK AND CUSTOM ORDERS =================
 * The open lines as cards, grouped (colour first), with the five figure boxes on top and Excel of any of them. Looking only. */
const vpgGroupMenu = () => `<div class="menu">${Object.entries(VPG_GROUPS).map(([k, g]) => `<button class="opt ${VPG.by === k ? 'on' : ''}" data-vpg="by" data-v="${k}"><b>${g.name}</b><span class="mu">${g.hint}</span></button>`).join('')}</div>`;
function vpgFigureBoxes() {
  const lines = vpgShownBeforeBox();
  const figure = { open: rows => new Set(rows.map(l => l.order)).size, left: rows => vpgQtyText(rows, vpgLeftToSend) };
  const box = ([k, b]) => `<div class="box ${VPG.box === k ? 'on' : ''}"><button data-vpg="box" data-v="${k}" aria-pressed="${VPG.box === k}"><b class="${b.tone}">${(figure[k] || (r => r.length))(lines.filter(b.keep))}</b><span class="mu">${vpgBoth(b.label, b.short)}</span></button><button class="xl" data-vpg="excel" data-v="${k}" aria-label="Excel, ${b.label}">Excel</button></div>`;
  return `<div class="boxes">${Object.entries(VPG_BOXES).map(box).join('')}</div>`;
}
/* Groups start closed so the printer sees one line per colour first (Ravi, 30 Dec). */
const vpgIsShut = g => !VPG.opened.has(g.name);
function vpgGroupHead(g) {
  const shut = vpgIsShut(g);
  return `<button class="gh" data-vpg="fold" data-v="${esc(g.name)}" aria-expanded="${!shut}"><span>${shut ? '▸' : '▾'}</span><b>${esc(g.name)}</b><span class="mu">${vpgPlural(new Set(g.rows.map(l => l.product)).size, 'product')}</span><i></i><span><b>${vpgQtyText(g.rows, vpgPending)}</b> pending</span></button>`;
}
function vpgCardTag(rows) {
  if (rows.some(vpgIsLate)) return vpgTag('red', 'Late');
  if (rows.some(vpgIsPastWaiting)) return vpgTag('blue', 'Past due, waiting for cloth');
  if (rows.every(vpgWaitsForCloth)) return vpgTag('blue', 'Waiting for cloth');
  return rows.some(vpgIsSoon) ? vpgTag('amber', 'Due soon') : '';
}
const VPG_FOUR = [['Ordered', l => l.qty], ['Cloth given', l => l.cloth], ['Sent by you', vpgSentByVendor], ['Received', vpgReceived]];
function vpgProductCard(g, key) {
  const rows = g.rows.filter(l => l.product === key), p = VPG.data.products[key], id = `${g.name}|${key}`, open = VPG.openCards.has(id);
  const due = rows.map(l => l.due).filter(Boolean).sort()[0] || '';
  const part = Math.min(100, vpgSum(rows, vpgReceived) / vpgSum(rows, l => l.qty) * 100) || 0;
  const orderRow = l => `<div class="ol"><b>${esc(l.order)}</b><span class="${vpgIsLate(l) ? 'red' : 'mu'}">Due ${vpgDate(l.due)}</span><b class="red">${vpgNum(vpgPending(l))} ${vpgUnit(l)} pending</b></div>`;
  return `<article class="card ${open ? 'open' : ''}"><div class="top2">${vpgPic(p, 'big')}<div><h3>${esc(p.name)}</h3><div class="mu"><span class="sku">${esc(p.sku || 'No SKU')}<br></span>${esc([vpgFabricOf(p), p.pri].filter(Boolean).join(', '))}</div></div>${vpgCardTag(rows)}</div>
    <div class="pend"><span><b>${vpgQtyText(rows, vpgPending)}</b> <span class="mu">${vpgBoth('pending with you', 'pending')}</span></span><span class="${rows.some(vpgIsLate) ? 'red' : 'mu'}">Due ${vpgDate(due)}</span></div>
    <div class="bar"><i style="width:${part}%"></i></div><dl class="four">${VPG_FOUR.map(([t, pick]) => `<div><dt>${t}</dt><dd>${vpgQtyText(rows, pick)}</dd></div>`).join('')}</dl>
    ${open ? rows.map(orderRow).join('') : ''}
    <div class="foot"><button class="link" data-vpg="card" data-v="${esc(id)}" aria-expanded="${open}">${open ? '▴ Close' : `▾ ${vpgBoth(`See ${vpgPlural(rows.length, 'order')}`, 'Details')}`}</button></div></article>`;
}
function vpgCardGroup(g) {
  const products = [...new Set(g.rows.map(l => l.product))];
  return `<section class="group">${vpgGroupHead(g)}${vpgIsShut(g) ? '' : `<div class="cards">${products.map(k => vpgProductCard(g, k)).join('')}</div>`}</section>`;
}
function vpgOrdersPage() {
  const lines = vpgShownLines(), groups = vpgGroupLines(lines, VPG.by), products = new Set(lines.map(l => l.product)).size, orders = new Set(lines.map(l => l.order)).size;
  const clear = VPG.only ? vpgOnlyNote() : VPG.box || vpgFilterCount() || VPG.from || VPG.to ? '<button class="link" data-vpg="clearFilters">Show everything</button>' : '';
  return `<div class="panel">${vpgTopBar()}<div class="row tools"><div class="pop"><button class="btn sel" data-vpg="pop" data-v="group" aria-expanded="${VPG.pop === 'group'}">${vpgBoth(`<span class="mu">Group by</span> ${VPG_GROUPS[VPG.by].name}`, 'Group')} ▾</button>${VPG.pop === 'group' ? vpgGroupMenu() : ''}</div>
      ${vpgSearchCardBox()}${vpgDateBox(VPG_ORDER_DATES)}<button class="btn" data-vpg="excel" data-v="">Excel</button></div>${vpgFigureBoxes()}</div>
    <main class="panel list">${vpgClothNotRead()}<div class="row head"><h2>${VPG.by === 'none' ? 'All products' : `By ${VPG_GROUPS[VPG.by].name.toLowerCase()}`}</h2><span class="mu">${vpgPlural(products, 'product')} across ${vpgPlural(orders, 'order')}</span>${clear}
      <span class="mu push">Updated ${VPG.updated}</span></div>
      ${lines.length ? groups.map(vpgCardGroup).join('') : vpgEmpty('No orders match. Press Show everything.')}</main>`;
}
VPG_PAGES.bulk = vpgOrdersPage;
VPG_PAGES.shop = vpgOrdersPage;

/* ---- Excel, in the column order Ravi gave on 28 Dec. Dispatched is what the printer sent; Balance is what is left to send. ---- */
const vpgColumn = (group, head, kind, of) => ({ group, head, kind, of });
const vpgOrderColumns = () => [vpgColumn('Order', 'Order no', 'strong', l => l.order), vpgColumn('Order', 'Order id', 'text', vpgOrderIds), vpgColumn('Order', 'Order date', 'date', l => l.ordered)];
const vpgItemColumns = () => [vpgColumn('Item', 'SKU', 'text', l => vpgProduct(l).sku), vpgColumn('Item', 'Colour', 'text', l => vpgProduct(l).name),
  vpgColumn('Item', 'Fabric', 'text', l => vpgFabricOf(vpgProduct(l))), vpgColumn('Item', 'Type', 'centre', vpgType)];
function vpgLineColumns() {
  const dates = [vpgColumn('Dates', 'Sent to printer', 'date', l => l.given), vpgColumn('Dates', 'Cloth received', 'date', vpgClothGotOn)];
  const quantities = [vpgColumn('Quantity', 'Ordered qty', 'qty', l => l.qty), vpgColumn('Quantity', 'Dispatched qty', 'qty', vpgSentByVendor), vpgColumn('Quantity', 'Balance qty', 'qty', vpgLeftToSend)];
  const due = [vpgColumn('Due', 'Due date', 'due', l => l.due), vpgColumn('Due', 'Ageing (days)', 'days', l => vpgDaysBetween(l.ordered, vpgToday())),
    vpgColumn('Due', 'Days late', 'late', l => (vpgIsLate(l) ? vpgDaysBetween(l.due, vpgToday()) : '')),
    vpgColumn('Due', 'Days with cloth', 'days', l => (vpgClothGotOn(l) ? vpgDaysBetween(vpgClothGotOn(l), vpgToday()) : '')), vpgColumn('Due', 'Printer date', 'date', l => l.promised)];
  return [...vpgOrderColumns(), ...dates, ...vpgItemColumns(), vpgColumn('Quantity', 'Unit', 'centre', vpgUnit), ...quantities, ...due];
}
/* What each Excel button is for: the file name, and the title written on top of the sheet. */
const VPG_EXCEL_FILE = {
  '': ['orders', 'Orders shown on the page'], open: ['orders-open', 'All open orders'], left: ['left-to-send', 'Orders left to send'], late: ['past-due', 'Late orders, please send first'],
  soon: ['due-soon', `Orders due in the next ${VPG_SOON_DAYS} days`], cloth: ['waiting-for-cloth', 'Orders waiting for cloth from Ridhi'],
};
const vpgMadeAt = () => `${vpgDate(vpgToday())} ${new Date().toTimeString().slice(0, 5)}`;
function vpgOrdersSheet(box, lines) {
  const range = VPG.from || VPG.to ? `, ${VPG_ORDER_DATES[VPG.dateOn].toLowerCase()}: ${vpgRangeName()}` : '';
  return { title: VPG_EXCEL_FILE[box][1], columns: vpgLineColumns(), lines, unitOf: vpgUnit, flag: vpgIsLate, summary: { head: 'Colour', of: l => vpgProduct(l).name },
    note: `${VPG.tab === 'shop' ? 'Custom orders' : 'Bulk orders'} for ${VP.name} (${VP.code}), made ${vpgMadeAt()}, ${vpgPlural(lines.length, 'line')}${range}` };
}
function vpgDownloadExcel(box) {
  const lines = (box ? vpgShownBeforeBox().filter(VPG_BOXES[box].keep) : vpgShownLines()).sort(VPG_SORTS[VPG.sort].by);
  if (!lines.length) return vpgToast('No lines here to put in Excel');
  vpgSaveExcel(`${VPG_EXCEL_FILE[box][0]}-${VP.code}-${vpgToday()}`, vpgOrdersSheet(box, lines));
  vpgToast(`Excel file made, ${vpgPlural(lines.length, 'line')}`);
}
Object.assign(VPG_ACTIONS, {
  by: v => { VPG.by = v; VPG.pop = ''; VPG.opened.clear(); },
  excel: vpgDownloadExcel,
});
