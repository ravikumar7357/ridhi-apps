/* ================= RECEIVER'S PAGE · WHAT IS PENDING, LATE AND ON THE WAY =================
 * The approved design's business rules on the real orders (vendor-lines.js). It only works figures out; nothing is saved here. */
const RCV_SOON_DAYS = 3;
let RCVD = { vo: null, ch: null, cloth: null, data: null };

/** The page's figures, worked out once per read of the orders, the challans and the printers' copies. */
function rcvD() {
  if (RCVD.vo !== VO.rows || RCVD.ch !== FLOW.ch || RCVD.cloth !== FLOW.cloth) RCVD = { vo: VO.rows, ch: FLOW.ch, cloth: FLOW.cloth, data: rcvBuild(VO.rows) };
  return RCVD.data;
}
function rcvBuild(orders) {
  const data = vlnForOffice(orders);
  data.vendors.sort((a, b) => a.name.localeCompare(b.name));
  data.byId = new Map(data.lines.map(l => [l.id, l]));
  data.totals = new Map();
  data.sent.forEach(s => s.lines.forEach(x => {
    const t = data.totals.get(x.id) || {};
    t[x.is] = flowR2((t[x.is] || 0) + x.q);
    data.totals.set(x.id, t);
  }));
  data.byFlowKey = rcvFlowKeys(data.lines);
  data.pending = new Map((vprPendingAll() || []).map(p => [p.id, p]));
  return data;
}
/** "<printer>|<flow key>" → the portal line it stands for, so a receipt on a challan can say which product it was. */
function rcvFlowKeys(lines) {
  const keys = new Map();
  lines.forEach(line => vprKeys(rcvRaw(line.id).l).forEach(k => { if (!keys.has(line.vendor + '|' + k)) keys.set(line.vendor + '|' + k, line.id); }));
  return keys;
}
/** The stored order and line behind a line id "<order id>|<line number>". */
function rcvRaw(id) {
  const [oid, i] = String(id).split('|'), o = (VO.rows || []).find(r => r && r.id === oid);
  return { o: o || null, l: (o && voLines(o)[+i]) || null };
}

/* ---- one line ---- */
const rcvLine = id => rcvD().byId.get(id);
const rcvProduct = l => rcvD().products[l.product];
const rcvUnit = l => rcvProduct(l).unit || 'm';
const rcvPrinterName = code => (rcvD().vendors.find(v => v.code === code) || {}).name || code;
const rcvSentQty = (l, ...states) => { const t = rcvD().totals.get(l.id) || {}; return flowR2(states.reduce((a, s) => a + (t[s] || 0), 0)); };
const rcvReceived = l => rcvSentQty(l, 'got');
/** Goods stay pending with the printer until Ridhi receives them; a closed line waits for nothing. */
const rcvPending = l => (l.done ? 0 : flowR2(Math.max(0, l.qty - rcvReceived(l))));
const rcvLeftToSend = l => (l.done ? 0 : flowR2(Math.max(0, l.qty - rcvSentQty(l, 'way', 'got'))));
const rcvClothLeft = l => flowR2(Math.max(0, l.cloth - rcvSentQty(l, 'way', 'got', 'ask')));
/* One meaning of "late" (Ravi, 28 Dec): past the due date, not yet sent, and the printer has cloth for it. Without cloth the
 * delay is ours, so it is counted apart. */
const rcvNeedsCloth = l => rcvLeftToSend(l) > 0 && !rcvClothLeft(l);
const rcvPastDue = l => !!l.due && l.due < dToday();
const rcvIsLate = l => rcvPastDue(l) && rcvLeftToSend(l) > 0 && rcvClothLeft(l) > 0;
const rcvIsPastWaiting = l => rcvPastDue(l) && rcvNeedsCloth(l);
const rcvIsSoon = l => !!l.due && l.due >= dToday() && l.due <= rcvDayFromToday(RCV_SOON_DAYS) && rcvLeftToSend(l) > 0;
const rcvWaitsForCloth = l => l.cloth === 0 && rcvPending(l) > 0;
const rcvStatus = l => (rcvWaitsForCloth(l) ? 'Waiting for cloth' : rcvReceived(l) > 0 ? 'Partly received' : rcvSentQty(l, 'way') > 0 ? 'On the way' : 'Not sent');
const rcvTypeOf = l => (rcvUnit(l) === 'pcs' ? 'Cutting' : 'Running');
const rcvChallansOf = l => rcvD().challans.filter(c => c.lines.some(x => x.id === l.id));
/** The first day the printer had cloth for this line; '' until then. */
const rcvClothGotOn = l => rcvChallansOf(l).map(c => c.got).filter(Boolean).sort()[0] || '';

/* ---- words and figures ---- */
const rcvNum = n => (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** 'YYYY-MM-DD[ HH:MM]' as DD/MM/YY; a dash for anything else. Printers write some of these dates, so only digits come out. */
function rcvDate(iso) {
  const m = /^\d{2}(\d{2})-(\d{2})-(\d{2})( \d{2}:\d{2})?/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] || ''}` : '—';
}
const rcvPlural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;
const rcvSum = (rows, pick) => flowR2(rows.reduce((t, r) => t + pick(r), 0));
/** Metres and pieces are never added together. lines carry a product. */
function rcvQtyText(lines, pick) {
  const parts = ['m', 'pcs'].map(u => [rcvSum(lines.filter(l => rcvUnit(l) === u), pick), u]).filter(([q]) => q > 0);
  return parts.length ? parts.map(([q, u]) => `${rcvNum(q)} ${u}`).join(' and ') : `0 ${lines[0] ? rcvUnit(lines[0]) : 'm'}`;
}
/** The same, for rows that are { id of a line, q }. */
const rcvRowsQty = rows => rcvQtyText(rows.map(x => Object.assign({}, rcvLine(x.id), { q: x.q })), x => x.q);
const rcvDayFromToday = n => { const d = new Date(dToday() + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const rcvDaysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const rcvInDates = iso => { const day = String(iso || '').slice(0, 10); return (!RCV.from || day >= RCV.from) && (!RCV.to || (!!day && day <= RCV.to)); };
/** A typed quantity: '' means nothing typed; pieces must be whole. { q } or { error }. */
function rcvReadQty(text, unit) {
  if (String(text).trim() === '') return { q: 0 };
  const q = Number(text);
  if (!Number.isFinite(q) || q < 0) return { error: 'Please enter a number' };
  if (unit === 'pcs' && !Number.isInteger(q)) return { error: 'Please enter whole pieces' };
  return { q: flowR2(q) };
}

/* ---- finding and sorting ---- */
const rcvFabricOf = p => [p.fabric, p.way, p.size].filter(Boolean).join(', ');
const rcvSizeOf = l => rcvFabricOf(rcvProduct(l));
/** A line is found by its product, its orders and any challan it travelled on, cloth coming or goods going. */
function rcvLineText(l) {
  if (!l) return '';
  const p = rcvProduct(l), sent = rcvD().sent.filter(s => s.lines.some(x => x.id === l.id)).map(s => s.no);
  return [p.name, p.sku, rcvFabricOf(p), l.order, rcvD().orderIds[l.order], ...rcvChallansOf(l).map(c => c.no), ...sent, rcvPrinterName(l.vendor)].join(' ');
}
const rcvByText = pick => (a, b) => pick(a).localeCompare(pick(b));
const RCV_SORTS = {
  late: { name: 'Late first', by: (a, b) => rcvIsLate(b) - rcvIsLate(a) || a.due.localeCompare(b.due) },
  latest: { name: 'Latest first', by: (a, b) => b.ordered.localeCompare(a.ordered) },
  oldest: { name: 'Oldest first', by: rcvByText(l => l.ordered) },
  due: { name: 'Due date, nearest first', by: rcvByText(l => l.due || '9999') },
  most: { name: 'Most left to send', by: (a, b) => rcvLeftToSend(b) - rcvLeftToSend(a) },
  least: { name: 'Least left to send', by: (a, b) => rcvLeftToSend(a) - rcvLeftToSend(b) },
  pri: { name: 'Priority, P1 first', by: rcvByText(l => rcvProduct(l).pri || 'P9') },
  az: { name: 'Colour, A to Z', by: rcvByText(l => rcvProduct(l).name) },
};
const RCV_FILTERS = {
  status: { all: 'All statuses', of: rcvStatus },
  type: { all: 'Cutting and running', of: rcvTypeOf },
  fabric: { all: 'All article types', of: l => rcvProduct(l).fabric },
  way: { all: 'All subtypes', of: l => rcvProduct(l).way || 'None' },
  colour: { all: 'All colours', of: l => rcvProduct(l).name },
  size: { all: 'All sizes', of: l => rcvProduct(l).size || 'Running metres' },
  pri: { all: 'All priorities', of: l => rcvProduct(l).pri },
};
const RCV_GROUPS = {
  printer: { name: 'Printer', hint: 'All orders of one printer together', of: l => rcvPrinterName(l.vendor) },
  colour: { name: 'Colour', hint: 'All products of one colour together', of: l => rcvProduct(l).name },
  order: { name: 'Production order', hint: 'All products of one order together', of: l => l.order },
  fabric: { name: 'Fabric', hint: 'Sheeting 112, Cambric, Canvas', of: l => rcvProduct(l).fabric },
  product: { name: 'Product', hint: 'One group per SKU', of: l => rcvProduct(l).sku || `No SKU, ${rcvProduct(l).name}, ${rcvProduct(l).fabric}` },
  due: { name: 'Due date', hint: `Late, next ${RCV_SOON_DAYS} days, later`, of: l => (rcvIsLate(l) ? 'Late' : rcvIsSoon(l) ? `Due in the next ${RCV_SOON_DAYS} days` : 'Later') },
  size: { name: 'Size', hint: 'Same size together', of: l => rcvProduct(l).size || 'Running metres' },
  status: { name: 'Status', hint: 'Not sent, on the way, waiting for cloth', of: rcvStatus },
  none: { name: 'No grouping', hint: 'One plain list', of: () => 'All products' },
};
/** Groups keep the order of the sorted lines, except Due date, which always runs late to later. */
function rcvGroupLines(lines, by) {
  const groups = new Map();
  lines.forEach(l => { const k = RCV_GROUPS[by].of(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });
  const list = [...groups].map(([name, rows]) => ({ name, rows }));
  const rank = g => (rcvIsLate(g.rows[0]) ? 0 : rcvIsSoon(g.rows[0]) ? 1 : 2);
  return by === 'due' ? list.sort((a, b) => rank(a) - rank(b)) : list;
}
const rcvPassesFilters = l => Object.entries(RCV.filters).every(([k, v]) => !v || RCV_FILTERS[k].of(l) === v);
const rcvFilterCount = () => Object.values(RCV.filters).filter(Boolean).length;
const rcvWasSearched = text => !RCV.only || text.toLowerCase().includes(RCV.only.toLowerCase());
const rcvMatches = text => text.toLowerCase().includes(RCV.search.trim().toLowerCase());
const rcvFromPrinter = code => !RCV.printer || code === RCV.printer;

/* ---- late and due-soon notices: worked out from the dates each time, never stored ---- */
function rcvDueNotices() {
  return rcvD().vendors.flatMap(v => {
    const lines = rcvD().lines.filter(l => l.vendor === v.code && rcvPending(l) > 0);
    const late = lines.filter(rcvIsLate).length, ours = lines.filter(rcvIsPastWaiting).length, soon = lines.filter(rcvIsSoon).length;
    const past = [late && `${late} late`, ours && `${ours} past due, waiting for our cloth`].filter(Boolean).join(', ');
    return [past && { title: v.name, text: past, go: `${v.code}:${late ? 'late' : 'cloth'}` },
      soon && { title: v.name, text: `${soon} due in the next ${RCV_SOON_DAYS} days`, go: `${v.code}:soon` }].filter(Boolean);
  });
}
function rcvOpenDue(go) {
  const [printer, box] = go.split(':');
  rcvGoTo('orders');
  Object.assign(RCV, { printer, box, kind: '', filters: {} });
}
