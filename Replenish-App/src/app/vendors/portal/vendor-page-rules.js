/* ================= PRINTER'S NEW PAGE · THE BUSINESS RULES =================
 * What is pending, late and still to send, and how much may be typed: the approved design's rules on the real figures
 * (vendor-lines.js). No screen code and no saving here.
 * Ravi, 28 and 31 Dec 2026: late = past the due date, not yet sent, and the printer has cloth for it (without cloth the delay is
 * ours). A printer may not send more than the cloth they confirmed, where the challan has a printer copy (isCapped); older
 * orders keep the old limit. A finished line is never pending. A line with no due date is never late. */
const VPG_SOON_DAYS = 3;

const vpgToday = () => dTodayIndia();
const vpgDayFromToday = n => new Date(Date.parse(vpgToday()) + n * 86400000).toISOString().slice(0, 10);
const vpgDaysBetween = (from, to) => (from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) : '');
const vpgSum = (rows, pick) => vpVsRound(rows.reduce((total, row) => total + pick(row), 0));

/** Keep the data with each line's goods and challans looked up once. */
function vpgSetData(data) {
  const pieces = new Map(), challans = new Map();
  const add = (map, id, value) => { if (!map.has(id)) map.set(id, []); map.get(id).push(value); };
  data.sent.forEach(entry => entry.lines.forEach(piece => add(pieces, piece.id, Object.assign({ entry }, piece))));
  data.challans.forEach(c => c.lines.forEach(x => add(challans, x.id, c)));
  VPG.data = Object.assign({}, data, { pieces, challansByLine: challans, lineById: new Map(data.lines.map(l => [l.id, l])) });
}
const vpgLine = id => VPG.data.lineById.get(id);
const vpgProduct = l => VPG.data.products[l.product];
const vpgUnit = l => vpgProduct(l).unit || 'm';
const vpgOrderIds = l => VPG.data.orderIds[l.order] || '';
/* Cutting is sold by the piece, Running by the metre. */
const vpgType = l => (vpgUnit(l) === 'pcs' ? 'Cutting' : 'Running');
const vpgChallansOf = l => VPG.data.challansByLine.get(l.id) || [];
/** The first day the printer had cloth for this line; '' until then. */
const vpgClothGotOn = l => vpgChallansOf(l).map(c => c.got).filter(Boolean).sort()[0] || '';

const vpgSentQty = (l, ...states) => vpgSum((VPG.data.pieces.get(l.id) || []).filter(x => states.includes(x.is)), x => x.q);
const vpgReceived = l => vpgSentQty(l, 'got');
const vpgSentByVendor = l => vpgSentQty(l, 'way', 'got');
const vpgPending = l => (l.done ? 0 : vpVsRound(Math.max(0, l.qty - vpgReceived(l))));
/** What is still to send: goods already on the way are not offered twice. */
const vpgLeftToSend = l => (l.done ? 0 : vpVsRound(Math.max(0, l.qty - vpgSentByVendor(l))));
/** How much more counts against the order: extra already waiting for approval has taken up the rest. */
const vpgRoom = l => vpVsRound(Math.max(0, vpgLeftToSend(l) - vpgSentQty(l, 'ask')));
/** Cloth confirmed and not yet used by goods sent (extra waiting for approval used cloth too; rejected goods free it). */
const vpgClothLeft = l => vpVsRound(Math.max(0, l.cloth - vpgSentQty(l, 'way', 'got', 'ask')));
const vpgHasCloth = l => (l.isCapped ? vpgClothLeft(l) > 0 : l.cloth > 0);
const vpgCanSend = l => vpgHasCloth(l) && vpgLeftToSend(l) > 0;
const vpgNeedsCloth = l => vpgLeftToSend(l) > 0 && !vpgHasCloth(l);
/** What a tick fills in. */
const vpgSendable = l => (l.isCapped ? Math.min(vpgRoom(l), vpgClothLeft(l)) : vpgRoom(l));

const vpgPastDue = l => !!l.due && l.due < vpgToday();
const vpgIsLate = l => vpgPastDue(l) && vpgCanSend(l);
const vpgIsPastWaiting = l => vpgPastDue(l) && vpgNeedsCloth(l);
const vpgIsSoon = l => !!l.due && l.due >= vpgToday() && l.due <= vpgDayFromToday(VPG_SOON_DAYS) && vpgLeftToSend(l) > 0;
const vpgWaitsForCloth = l => l.cloth === 0 && vpgPending(l) > 0;
const vpgStatus = l => (vpgWaitsForCloth(l) ? 'Waiting for cloth' : vpgReceived(l) > 0 ? 'Partly received' : vpgSentByVendor(l) > 0 ? 'On the way' : 'Not sent');

/** A typed quantity: '' means nothing typed; pieces must be whole. { q } or { error }. */
function vpgReadQty(text, unit) {
  if (String(text).trim() === '') return { q: 0 };
  const q = Number(text);
  if (!Number.isFinite(q) || q < 0) return { error: 'Please enter a number' };
  if (unit === 'pcs' && !Number.isInteger(q)) return { error: 'Please enter whole pieces' };
  return { q: vpVsRound(q) };
}
/** What a printer typed against one line, refused where the confirmed cloth does not cover it. */
function vpgReadSend(l, text) {
  const read = vpgReadQty(text, vpgUnit(l));
  if (read.q > 0 && !vpgHasCloth(l)) return { error: 'Waiting for cloth' };
  if (l.isCapped && read.q > vpgClothLeft(l)) return { error: `You have cloth for only ${vpgNum(vpgClothLeft(l))} ${vpgUnit(l)}` };
  return read;
}

/* ---- sorting, grouping and filtering ---- */
const vpgByText = pick => (a, b) => pick(a).localeCompare(pick(b));
const vpgDueKey = l => l.due || '9999';
const VPG_SORTS = {
  latest: { name: 'Latest first', by: (a, b) => b.ordered.localeCompare(a.ordered) },
  oldest: { name: 'Oldest first', by: vpgByText(l => l.ordered) },
  due: { name: 'Due date, nearest first', by: vpgByText(vpgDueKey) },
  late: { name: 'Late first', by: (a, b) => vpgIsLate(b) - vpgIsLate(a) || vpgDueKey(a).localeCompare(vpgDueKey(b)) },
  most: { name: 'Most left to send', by: (a, b) => vpgLeftToSend(b) - vpgLeftToSend(a) },
  least: { name: 'Least left to send', by: (a, b) => vpgLeftToSend(a) - vpgLeftToSend(b) },
  pri: { name: 'Priority, P1 first', by: vpgByText(l => vpgProduct(l).pri || '~') },
  az: { name: 'Colour, A to Z', by: vpgByText(l => vpgProduct(l).name) },
};
const vpgSizeName = l => vpgProduct(l).size || 'Running metres';
const VPG_GROUPS = {
  colour: { name: 'Colour', hint: 'All products of one colour together', of: l => vpgProduct(l).name },
  order: { name: 'Production order', hint: 'All products of one order together', of: l => l.order },
  fabric: { name: 'Fabric', hint: 'Sheeting 112, Cambric, Canvas', of: l => vpgProduct(l).fabric },
  product: { name: 'Product', hint: 'One group per SKU', of: l => vpgProduct(l).sku || `No SKU, ${vpgProduct(l).name}, ${vpgProduct(l).fabric}` },
  due: { name: 'Due date', hint: `Late, next ${VPG_SOON_DAYS} days, later`, of: l => (vpgIsLate(l) ? 'Late' : vpgIsSoon(l) ? `Due in the next ${VPG_SOON_DAYS} days` : 'Later') },
  size: { name: 'Size', hint: 'Same size together', of: vpgSizeName },
  status: { name: 'Status', hint: 'Not sent, on the way, waiting for cloth', of: vpgStatus },
  none: { name: 'No grouping', hint: 'One plain list', of: () => 'All products' },
};
/** Groups keep the order of the sorted lines, except Due date, which always runs late to later. */
function vpgGroupLines(lines, by) {
  const groups = new Map();
  lines.forEach(l => { const k = VPG_GROUPS[by].of(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });
  const list = [...groups].map(([name, rows]) => ({ name, rows }));
  const rank = g => (vpgIsLate(g.rows[0]) ? 0 : vpgIsSoon(g.rows[0]) ? 1 : 2);
  return by === 'due' ? list.sort((a, b) => rank(a) - rank(b)) : list;
}
const VPG_FILTERS = {
  status: { all: 'All statuses', of: vpgStatus },
  type: { all: 'Cutting and running', of: vpgType },
  fabric: { all: 'All article types', of: l => vpgProduct(l).fabric },
  way: { all: 'All subtypes', of: l => vpgProduct(l).way || 'None' },
  colour: { all: 'All colours', of: l => vpgProduct(l).name },
  size: { all: 'All sizes', of: vpgSizeName },
  pri: { all: 'All priorities', of: l => vpgProduct(l).pri },
};
const VPG_BOXES = {
  open: { label: 'orders open', short: 'orders open', tone: '', keep: () => true },
  left: { label: 'left for you to send', short: 'left to send', tone: 'red', keep: l => vpgLeftToSend(l) > 0 },
  late: { label: 'late, please send first', short: 'late', tone: 'red', keep: vpgIsLate },
  soon: { label: `due in the next ${VPG_SOON_DAYS} days`, short: `due in ${VPG_SOON_DAYS} days`, tone: 'amber', keep: vpgIsSoon },
  cloth: { label: 'waiting for cloth from Ridhi', short: 'need cloth', tone: 'blue', keep: vpgNeedsCloth },
};

/* ---- which rows show ---- */
const vpgOpenLines = tab => VPG.data.lines.filter(l => l.tab === tab && vpgPending(l) > 0);
const vpgLinesToSend = () => VPG.data.lines.filter(vpgCanSend);
const vpgDueChallans = () => VPG.data.challans.filter(c => !c.got);
/** A date range leaves out what has no date at all. */
function vpgInDates(iso) {
  const day = String(iso || '').slice(0, 10);
  if (!VPG.from && !VPG.to) return true;
  return !!day && (!VPG.from || day >= VPG.from) && (!VPG.to || day <= VPG.to);
}
const vpgPassesFilters = l => Object.entries(VPG.filters).every(([k, v]) => !v || VPG_FILTERS[k].of(l) === v);
const vpgFilterCount = () => Object.values(VPG.filters).filter(Boolean).length;
const vpgMatches = text => text.toLowerCase().includes(VPG.search.trim().toLowerCase());
/* After Open in the search card, a tab shows only what was searched for. */
const vpgWasSearched = text => !VPG.only || text.toLowerCase().includes(VPG.only.toLowerCase());
const vpgLineWords = l => { const p = vpgProduct(l); return [p.name, p.sku, vpgFabricOf(p), l.order, vpgOrderIds(l)].join(' '); };
/** A line is also found by any challan it travelled on, cloth coming or goods going. */
const vpgLineText = l => [vpgLineWords(l), ...vpgChallansOf(l).map(c => c.no), ...(VPG.data.pieces.get(l.id) || []).map(x => vpgSentName(x.entry))].join(' ');
const vpgChallanText = c => [c.no, ...c.lines.map(x => vpgLineWords(vpgLine(x.id)))].join(' ');
const vpgChallanShown = c => vpgInDates(c.date || c.at) && vpgWasSearched(vpgChallanText(c));
const vpgShownBeforeBox = () => vpgOpenLines(VPG.tab).filter(l => vpgPassesFilters(l) && vpgInDates(l[VPG.dateOn]) && vpgWasSearched(vpgLineText(l)));
const vpgShownLines = () => vpgShownBeforeBox().filter(VPG.box ? VPG_BOXES[VPG.box].keep : () => true).sort(VPG_SORTS[VPG.sort].by);

/** What is typed and ready to go, with the reason when a figure cannot be used. A line that has gone is left out. */
const vpgTyped = () => Object.entries(VPG.draft).filter(([id]) => vpgLine(id))
  .map(([id, text]) => Object.assign({ l: vpgLine(id) }, vpgReadSend(vpgLine(id), text))).filter(d => d.error || d.q > 0);
