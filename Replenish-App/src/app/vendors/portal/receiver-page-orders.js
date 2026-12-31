/* ================= RECEIVER'S PAGE · ORDERS WITH PRINTERS =================
 * Every printer's open lines, with the boxes, filters, grouping, dates, search card, Excel and the WhatsApp reminder of the
 * approved design. It only reads. */
/* The boxes are our side of the work: what is still to come, and what we owe the printers. */
const RCV_BOXES = {
  come: { label: 'still to come from printers', short: 'still to come', tone: 'red', keep: () => true, file: 'still-to-come' },
  late: { label: 'late', short: 'late', tone: 'red', keep: rcvIsLate, file: 'late' },
  soon: { label: `due in the next ${RCV_SOON_DAYS} days`, short: `due in ${RCV_SOON_DAYS} days`, tone: 'amber', keep: rcvIsSoon, file: 'due-soon' },
  way: { label: 'on the way to us', short: 'on the way', tone: '', keep: l => rcvSentQty(l, 'way') > 0, file: 'on-the-way' },
  cloth: { label: 'waiting for our cloth', short: 'need our cloth', tone: 'blue', keep: rcvNeedsCloth, file: 'waiting-for-our-cloth' },
};
const rcvOpenOrders = () => rcvD().lines.filter(l => rcvFromPrinter(l.vendor) && rcvPending(l) > 0);
const rcvOrdersBeforeBox = () => rcvOpenOrders().filter(l => (!RCV.kind || l.tab === RCV.kind) && rcvPassesFilters(l) && rcvInDates(l[RCV.dateOn]) && rcvWasSearched(rcvLineText(l)));
const rcvOrdersShown = () => rcvOrdersBeforeBox().filter(RCV.box ? RCV_BOXES[RCV.box].keep : () => true).sort(RCV_SORTS[RCV.sort].by);

/* ---- the filter card ---- */
function rcvFilterCard(lines) {
  const choices = k => [['', RCV_FILTERS[k].all], ...[...new Set([...lines.map(RCV_FILTERS[k].of), RCV.filters[k]].filter(Boolean))].sort().map(v => [v, v])];
  const pick = k => `<select class="inp full" data-rcv-set="filter" data-k="${k}" data-f="filter${k}" aria-label="${RCV_FILTERS[k].all}">${rcvOptions(choices(k), RCV.filters[k] || '')}</select>`;
  return `<div class="menu wide"><h3>Sort by</h3><div class="two">${Object.entries(RCV_SORTS).map(([k, s]) => rcvBtn('sort', s.name, `btn ${RCV.sort === k ? 'sel' : ''}`, k)).join('')}</div>
    <h3>Show only</h3><div class="two">${Object.keys(RCV_FILTERS).map(pick).join('')}</div>
    <div class="row end">${rcvBtn('clearFilters', 'Clear filters')}${rcvBtn('showOrders', 'Show orders', 'btn go')}</div></div>`;
}

/* ---- dates ---- */
const rcvMonthEnd = () => { const d = new Date(+dToday().slice(0, 4), +dToday().slice(5, 7), 0); return d.toLocaleDateString('en-CA'); };
const rcvMonthStart = () => dToday().slice(0, 8) + '01';
/* Order dates look back, due dates look ahead. */
const RCV_QUICK = {
  ordered: [['Any date', () => ['', '']], ['Today', () => [dToday(), dToday()]], ['Yesterday', () => [rcvDayFromToday(-1), rcvDayFromToday(-1)]], ['Last 7 days', () => [rcvDayFromToday(-7), dToday()]], ['Last 30 days', () => [rcvDayFromToday(-30), dToday()]], ['This month', () => [rcvMonthStart(), dToday()]]],
  due: [['Any date', () => ['', '']], ['Past due', () => ['', rcvDayFromToday(-1)]], ['Today', () => [dToday(), dToday()]], ['Tomorrow', () => [rcvDayFromToday(1), rcvDayFromToday(1)]], ['Next 7 days', () => [dToday(), rcvDayFromToday(7)]], ['This month', () => [rcvMonthStart(), rcvMonthEnd()]]],
};
const rcvIsRange = ([from, to]) => RCV.from === from && RCV.to === to;
function rcvRangeName() {
  const quick = RCV_QUICK[RCV.dateOn].find(([, range]) => rcvIsRange(range()));
  if (quick) return quick[0];
  if (!RCV.to) return `From ${rcvDate(RCV.from)}`;
  if (!RCV.from) return `Up to ${rcvDate(RCV.to)}`;
  return RCV.from === RCV.to ? rcvDate(RCV.from) : `${rcvDate(RCV.from)} to ${rcvDate(RCV.to)}`;
}
function rcvQuickDate(n) {
  const [from, to] = RCV_QUICK[RCV.dateOn][n][1]();
  Object.assign(RCV, { from, to, pop: '' });
}
/** Leave one side empty for "from this day on" or "up to this day". */
function rcvShowDates() {
  const pane = $('rcvPane'), from = pane.querySelector('#rcvFrom').value, to = pane.querySelector('#rcvTo').value;
  if (from && to && from > to) { rcvSay('Please choose a From date on or before the To date', true); return; }
  Object.assign(RCV, { from, to, pop: '' });
}
/** kinds: which dates this list can be filtered by, as { key: name }. */
function rcvDateBox(kinds) {
  const open = RCV.pop === 'dates', label = (RCV.dateOn === 'due' && (RCV.from || RCV.to) ? 'Due date: ' : '') + rcvRangeName(), list = Object.entries(kinds);
  const heading = list.length === 1 ? `<h3>${list[0][1]}</h3>` : `<div class="switch dkind">${list.map(([k, name]) => rcvBtn('dateKind', name, RCV.dateOn === k ? 'on' : '', k)).join('')}</div>`;
  const quick = RCV_QUICK[RCV.dateOn].map(([name, range], n) => rcvBtn('quickDate', name, `btn ${rcvIsRange(range()) ? 'sel' : ''}`, n)).join('');
  const field = (id, text, v) => `<label>${text}<input class="inp" type="date" id="${id}" data-f="${id}" value="${v}"></label>`;
  return `<div class="pop">${rcvBtn('pop', `<span class="cut">${label}</span> ▾`, `btn ${RCV.from || RCV.to ? 'sel' : ''}`, 'dates')}${open ? `<div class="menu right dates">${heading}<div class="two">${quick}</div>
    <h3>Choose your own dates</h3><div class="two">${field('rcvFrom', 'From', RCV.from)}${field('rcvTo', 'To', RCV.to)}</div>${rcvBtn('showDates', 'Show these dates', 'btn go full')}</div>` : ''}</div>`;
}
function rcvDateKind(kind) { Object.assign(RCV, { dateOn: kind, from: '', to: '' }); }

/* ---- the search card: which tabs have it, under the box ---- */
const rcvOnlyNote = () => (RCV.only ? `<span class="tag t-blue">Showing only “${esc(RCV.only)}”</span>${rcvBtn('clearFilters', 'Show everything', 'link')}` : '');
const rcvSearchBox = () => `<div class="sbox grow"><input class="inp grow" type="search" data-rcv-set="search" data-f="search" placeholder="Search challan no, order no, SKU, fabric" aria-label="Search challan no, order no, SKU, fabric" value="${esc(RCV.search)}">${RCV.search.trim() ? `<div class="scard">${rcvSearchCard()}</div>` : ''}</div>`;
/** Every printer and every date is searched, whatever is chosen on the page. */
function rcvFound() {
  const data = rcvD(), deliveries = keep => data.sent.filter(s => keep(s) && rcvMatches(rcvDeliveryText(s)));
  return {
    receive: deliveries(rcvOnTheWay),
    orders: data.lines.filter(l => rcvPending(l) > 0 && rcvMatches(rcvLineText(l))).sort(RCV_SORTS[RCV.sort].by),
    extra: deliveries(s => s.lines.some(x => x.is === 'ask')),
    issues: RCV.issues.filter(i => rcvMatches(rcvIssueText(i))),
    history: rcvHistoryRows().filter(r => rcvMatches(rcvReceiptText(r))),
  };
}
function rcvSearchCard() {
  const f = rcvFound(), asks = [...f.extra, ...f.issues];
  const delivery = s => `${rcvDeliveryName(s)}, ${rcvPrinterName(s.vendor)}, sent ${rcvDate(s.at)}`;
  const row = (tab, title, rows, count, says) => `<div class="srow"><div><b>${title}${rows.length ? ` · ${count}` : ''}</b><span class="mu">${rows.length ? esc(says(rows[0])) + (rows.length > 1 ? `, and ${rows.length - 1} more` : '') : 'Nothing found'}</span></div>
    ${rows.length ? rcvBtn('openFound', 'Open →', 'link', tab) : ''}</div>`;
  return row('receive', 'Receive goods', f.receive, rcvPlural(f.receive.length, 'delivery', 'deliveries'), delivery)
    + row('orders', 'Orders with printers', f.orders, rcvPlural(f.orders.length, 'order line'), l => `${l.order}, ${rcvPrinterName(l.vendor)}, ${rcvNum(rcvPending(l))} ${rcvUnit(l)} still to come`)
    + row('requests', 'Requests', asks, rcvPlural(asks.length, 'request'), r => (r.vendor ? delivery(r) : `${rcvPrinterName(r.code)}, cloth issue`))
    + row('history', 'History', f.history, rcvPlural(f.history.length, 'line'), r => `${r.orderNo}, ${RCV_RESULTS[r.result][1].toLowerCase()} ${rcvDate(r.day)}`);
}
/** After Open the tab shows only what was searched for, until Show everything or another tab (Ravi, 28 Dec). */
function rcvOpenFound(tab) {
  const wanted = RCV.search.trim(), extra = rcvFound().extra.length > 0;
  rcvGoTo(tab);
  Object.assign(RCV, { only: wanted, printer: '', kind: '', result: '', filters: {}, reqTab: extra ? 'extra' : 'issues' });
  RCV.shut.clear();
}

/* ---- the screen ---- */
function rcvOrdersPage() {
  const lines = rcvOrdersShown(), base = rcvOrdersBeforeBox(), kinds = [['', 'All'], ['bulk', 'Bulk'], ['shop', 'Custom']];
  const figure = { come: rows => rcvQtyText(rows, rcvPending), way: rows => rcvQtyText(rows, l => rcvSentQty(l, 'way')) };
  const box = ([k, b]) => { const rows = base.filter(b.keep); return `<div class="box ${RCV.box === k ? 'on' : ''}">${rcvBtn('box', `<b class="${b.tone}">${(figure[k] || (r => r.length))(rows)}</b><span class="mu">${rcvBoth(b.label, b.short)}</span>`, '', k)}${rcvBtn('excel', 'Excel', 'xl', k)}</div>`; };
  const groups = ['printer', ...Object.keys(RCV_GROUPS).filter(k => k !== 'printer')];
  const groupMenu = () => `<div class="menu">${groups.map(k => rcvBtn('by', `<b>${RCV_GROUPS[k].name}</b><span class="mu">${RCV_GROUPS[k].hint}</span>`, `opt ${RCV.by === k ? 'on' : ''}`, k)).join('')}</div>`;
  const tools = `${rcvPrinterPick()}<div class="pop">${rcvBtn('pop', `${rcvBoth(`<span class="mu">Group by</span> ${RCV_GROUPS[RCV.by].name}`, 'Group')} ▾`, 'btn sel', 'group')}${RCV.pop === 'group' ? groupMenu() : ''}</div>
    <div class="switch">${kinds.map(([k, t]) => rcvBtn('kind', t, RCV.kind === k ? 'on' : '', k)).join('')}</div>${rcvSearchBox()}${rcvDateBox({ ordered: 'Order date', due: 'Due date' })}${rcvBtn('excel', 'Excel')}${rcvBtn('remind', rcvBoth('WhatsApp reminder', 'WhatsApp'))}`;
  const narrowed = RCV.box || rcvFilterCount() || RCV.from || RCV.to || RCV.kind;
  const head = `<div class="row head"><h2>${RCV.by === 'none' ? 'All products' : `By ${RCV_GROUPS[RCV.by].name.toLowerCase()}`}</h2><span class="mu">${rcvPlural(lines.length, 'line')} across ${rcvPlural(new Set(lines.map(l => l.order)).size, 'order')}</span>${RCV.only ? rcvOnlyNote() : narrowed ? rcvBtn('clearFilters', 'Show everything', 'link') : ''}${rcvUpdatedAt()}</div>`;
  return rcvPage(tools, head + (lines.length ? rcvOrdersSheet(rcvGroupLines(lines, RCV.by)) : rcvEmpty('No orders match. Press Show everything.')),
    `<div class="boxes teamboxes">${Object.entries(RCV_BOXES).map(box).join('')}</div>`);
}
function rcvOrdersSheet(groups) {
  const byPrinter = RCV.by === 'printer';
  const heads = [['Item'], ...(byPrinter ? [] : [['Printer']]), ['Order'], ['Due date'], ['Ordered', 'r'], ['Cloth given', 'r'], ['On the way', 'r'], ['Received', 'r'], ['Still to come', 'r']];
  const head = g => rcvBtn('fold', `<span>${RCV.shut.has(g.name) ? '▸' : '▾'}</span><b>${esc(g.name)}</b><span class="mu">${rcvPlural(g.rows.length, 'line')}</span><i></i><span><b>${rcvQtyText(g.rows, rcvPending)}</b> to come</span>`, 'gh', g.name);
  return `<div class="scroll"><table class="engraved team"><thead><tr>${heads.map(([h, c]) => `<th class="${c || ''}">${h}</th>`).join('')}</tr></thead>${groups.map(g => `<tbody><tr><td class="gcell" colspan="${heads.length}">${head(g)}</td></tr>${RCV.shut.has(g.name) ? '' : g.rows.map(l => rcvOrderRow(l, byPrinter)).join('')}</tbody>`).join('')}</table></div>`;
}
function rcvOrderRow(l, byPrinter) {
  const late = rcvIsLate(l);
  const qty = (cls, label, q, tone = '') => `<td class="r ${cls}"><span class="phone-only mu">${label} </span><b class="${tone}">${rcvNum(q)} ${rcvUnit(l)}</b></td>`;
  const cloth = rcvWaitsForCloth(l) ? '<td class="r c-cloth"><span class="blue">Not given</span></td>' : qty('c-cloth', 'Cloth', l.cloth);
  return `<tr><td class="c-item">${rcvProductLine(l)}</td>${byPrinter ? '' : `<td class="c-printer">${esc(rcvPrinterName(l.vendor))}</td>`}<td class="c-order"><b>${esc(l.order)}</b><div class="mu wide-only">Ordered on ${rcvDate(l.ordered)}</div></td><td class="c-due ${late ? 'red' : 'mu'}">${rcvDate(l.due)}${late ? `, ${rcvPlural(rcvDaysBetween(l.due, dToday()), 'day')} late` : ''}${l.promised ? `<div class="mu">Printer says ${rcvDate(l.promised)}</div>` : ''}</td>
    ${qty('c-ordered', 'Ordered', l.qty)}${cloth}${qty('c-way', 'On the way', rcvSentQty(l, 'way'))}${qty('c-got', 'Received', rcvReceived(l))}${qty('c-come', '', rcvPending(l), 'red')}</tr>`;
}

/* ---- Excel ---- */
/** A sheet of the design's columns, through the Excel writer the app already has (recipeXlsx). rows[0] is the headings. */
function rcvSaveExcel(name, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([recipeXlsx(rows, { name: 'List', freeze: 1, cols: {} })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = name + '.xlsx';
  a.click();
  URL.revokeObjectURL(a.href);
  rcvSay(`Excel file made, ${rcvPlural(rows.length - 1, 'line')}`);
}
const RCV_ORDER_COLUMNS = [
  ['Printer', l => rcvPrinterName(l.vendor)], ['Order no', l => l.order], ['Order id', l => rcvD().orderIds[l.order] || ''], ['Order date', l => l.ordered],
  ['Sent to printer', l => l.given], ['Cloth received', rcvClothGotOn], ['SKU', l => rcvProduct(l).sku], ['Colour', l => rcvProduct(l).name], ['Fabric', rcvSizeOf],
  ['Type', rcvTypeOf], ['Unit', rcvUnit], ['Ordered qty', l => l.qty], ['Cloth given', l => l.cloth], ['On the way', l => rcvSentQty(l, 'way')], ['Received qty', rcvReceived],
  ['Still to come', rcvPending], ['Due date', l => l.due], ['Ageing (days)', l => (l.ordered ? rcvDaysBetween(l.ordered, dToday()) : '')],
  ['Days late', l => (rcvIsLate(l) ? rcvDaysBetween(l.due, dToday()) : '')], ['Days with cloth', l => (rcvClothGotOn(l) ? rcvDaysBetween(rcvClothGotOn(l), dToday()) : '')], ['Printer date', l => l.promised],
];
const rcvSheetRows = (columns, lines) => [columns.map(c => c[0]), ...lines.map(l => columns.map(c => c[1](l)))];
function rcvOrdersExcel(box) {
  const lines = (box ? rcvOrdersBeforeBox().filter(RCV_BOXES[box].keep) : rcvOrdersShown()).sort(RCV_SORTS[RCV.sort].by);
  if (!lines.length) { rcvSay('No lines here to put in Excel', true); return; }
  rcvSaveExcel(`${box ? RCV_BOXES[box].file : 'orders-with-printers'}-${dToday()}`, rcvSheetRows(RCV_ORDER_COLUMNS, lines));
}

/* ---- WhatsApp reminder ---- */
/* A printer is reminded only of their own delay: past due lines waiting for our cloth are left out. */
const rcvToRemind = code => rcvD().lines.filter(l => l.vendor === code && rcvPending(l) > 0 && rcvIsLate(l)).sort(RCV_SORTS.due.by);
function rcvReminderText(code) {
  const lines = rcvToRemind(code).map((l, i) => `${i + 1}. ${rcvProduct(l).name}, ${rcvSizeOf(l)}, ${l.order}: ${rcvNum(rcvLeftToSend(l))} ${rcvUnit(l)}, due ${rcvDate(l.due)}`);
  return `Dear ${rcvPrinterName(code)},\n\nThese orders are past the due date:\n${lines.join('\n')}\n\nPlease let us know when you will send them. Thank you.\nRidhi Home & Living`;
}
function rcvOpenReminder() {
  const codes = rcvD().vendors.map(v => v.code).filter(c => rcvToRemind(c).length), code = RCV.printer || codes[0];
  if (!code || !codes.includes(code)) { rcvSay('No late orders to remind about'); return; }
  RCV.reminder = { code, text: rcvReminderText(code) };
}
function rcvReminderCard() {
  const { code, text } = RCV.reminder, left = rcvD().lines.filter(l => l.vendor === code && rcvPending(l) > 0 && rcvIsPastWaiting(l)).length;
  const printers = rcvD().vendors.filter(v => rcvToRemind(v.code).length).map(v => [v.code, `${v.name} (${rcvToRemind(v.code).length} late)`]);
  return `<div class="row"><div><h2>WhatsApp reminder</h2><span class="mu">For orders past the due date that the printer has not sent</span></div>${rcvBtn('close', 'Close', 'btn push')}</div>
    <h3>Printer</h3><select class="inp full" data-rcv-set="reminderCode" data-f="reminderCode" aria-label="Printer">${rcvOptions(printers, code)}</select>
    <h3>Message</h3><textarea class="inp tall" data-rcv-set="reminderText" data-f="reminderText" aria-label="Message">${esc(text)}</textarea>${left ? `<div class="info">${rcvPlural(left, 'late line')} left out, because our cloth has not been given yet.</div>` : ''}
    <div class="row end">${rcvBtn('copyReminder', 'Copy message')}<a class="btn go" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Open WhatsApp</a></div>`;
}
function rcvCopyReminder() {
  navigator.clipboard.writeText(RCV.reminder.text).then(() => { rcvSay('Message copied'); rcvDraw(); },
    e => { console.warn('[receiver\'s page] copy refused:', e); rcvSay('Could not copy. Please select the message and copy it.', true); rcvDraw(); });
}
