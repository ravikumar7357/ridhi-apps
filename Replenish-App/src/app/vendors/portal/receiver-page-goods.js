/* ================= RECEIVER'S PAGE · RECEIVE GOODS, AGAINST THE GATE'S NUMBER =================
 * Goods are received only against a GIE number (Ravi, 31 Dec): until one is opened the tab shows the numbers and nothing to
 * receive. With a number open only the deliveries on it can be taken in. Saving is in receiver-page-save.js. */
const RCV_GIE_PARTS = [
  { type: 'Running', unit: 'm', qty: 'meters', designs: 'mDesigns' },
  { type: 'Cutting', unit: 'pcs', qty: 'pieces', designs: 'pDesigns' },
];
const RCV_GIE_SLACK = 0.05;   // metres the gate and the store may differ by before the entry is flagged

/* ---- the gate entries ---- */
const rcvGieLabel = no => `GIE ${String(no).padStart(4, '0')}`;
const rcvGieNumber = typed => +String(typed || '').replace(/\D/g, '') || 0;
const rcvGieOpen = () => RCV.gates.find(e => e.no === RCV.gie && e.status === 'Open');
const rcvGiePrinter = e => (rcvD().vendors.find(v => v.code === e.vendorCode) || {}).name || (e.values || {}).printer || e.vendorCode || '';
/** The challans the guard picked for this entry; any of the printer's when the goods were written by hand. A challan another
 * open entry names, picked or written (gatChallansOf, the gate's own rule), belongs to that one. */
const rcvGieHas = (e, s) => s.vendor === e.vendorCode && (!e.sent || String(e.sent).split(',').includes(s.no)) && !rcvNamedElsewhere(e, s.no);
const rcvNamedElsewhere = (entry, challan) => RCV.gates.some(other => other.no !== entry.no && other.status === 'Open' && other.vendorCode === entry.vendorCode
  && gatChallansOf(other).includes(challan));
/** A count, the gate's or the store's: { meters, mDesigns, pieces, pDesigns }. */
const rcvGieCountText = count => RCV_GIE_PARTS.filter(p => +count[p.qty] > 0)
  .map(p => `${p.type} ${rcvNum(count[p.qty])} ${p.unit}, ${rcvPlural(+count[p.designs] || 0, 'design')}`).join(' · ') || 'nothing';
/** The gate entry behind a typed number, or why it cannot be used: { entry } or { problem }. */
function rcvGieJudge(typed) {
  const no = rcvGieNumber(typed), entry = RCV.gates.find(e => e.no === no);
  if (!no) return { problem: 'Please type the GIE number the guard wrote on the challan.' };
  if (!entry) return { problem: `${rcvGieLabel(no)} is not in the gate register. Please check the number with the guard.` };
  if (entry.kind !== 'printer') return { problem: `${rcvGieLabel(no)} is not for goods from a printer. Please check the number with the guard.` };
  if (entry.status !== 'Open') return { problem: `${rcvGieLabel(no)} is already finished. Goods that came later need their own GIE number.` };
  return { entry };
}
/** Lines taken in, or about to be, as one count. rows: { unit, q, design }. */
function rcvGieTally(rows) {
  return Object.fromEntries(RCV_GIE_PARTS.flatMap(p => {
    const mine = rows.filter(r => r.unit === p.unit);
    return [[p.qty, rcvSum(mine, r => r.q)], [p.designs, new Set(mine.map(r => r.design)).size]];
  }));
}
/** What has been received or rejected against a gate number, from the receipts and rejects that carry it. */
const rcvGieRowsCame = no => rcvHistoryRows().filter(r => r.gie === no).map(r => ({ unit: r.unit, q: r.qty, design: r.design }));
/** Where a count differs from the gate's, in words; '' when they agree. */
function rcvGieDifference(e, came) {
  const gate = e.values || {};
  return RCV_GIE_PARTS.flatMap(p => {
    const wrote = +gate[p.qty] || 0, designs = +gate[p.designs] || 0;
    return [Math.abs(came[p.qty] - wrote) > RCV_GIE_SLACK && `${p.type}: gate wrote ${rcvNum(wrote)} ${p.unit}, received ${rcvNum(came[p.qty])} ${p.unit}`,
      came[p.designs] !== designs && `${p.type}: gate wrote ${rcvPlural(designs, 'design')}, received ${came[p.designs]}`];
  }).filter(Boolean).join('; ');
}

/* ---- the deliveries ---- */
const rcvOnTheWay = s => s.lines.some(x => x.is === 'way');
const rcvDeliveriesToReceive = () => rcvD().sent.filter(s => rcvFromPrinter(s.vendor) && rcvOnTheWay(s));
const rcvDeliveryName = s => (s.older ? 'Older delivery' : s.no);
const rcvDeliveryText = s => [s.no, ...s.lines.map(x => rcvLineText(rcvLine(x.id)))].join(' ');
const rcvDeliveryMatches = s => rcvFromPrinter(s.vendor) && rcvWasSearched(rcvDeliveryText(s));
/** What is still on the way for the open gate number. */
const rcvGieRest = () => { const e = rcvGieOpen(); return e ? rcvDeliveriesToReceive().filter(s => rcvGieHas(e, s)) : []; };
const rcvDeliveriesShown = () => rcvGieRest().filter(s => rcvDeliveryMatches(s) && rcvInDates(s.at));

/* What will be taken in on one sent line: all of it unless the receiver types otherwise. Whatever is neither received nor
 * rejected stays on the way. */
const rcvTakeKey = (no, lineId) => `${no}~${lineId}`;
/** The pieces of one delivery still on the way, one row a line (a line may have travelled in two batches). */
function rcvWayLines(s) {
  const byLine = new Map();
  s.lines.filter(x => x.is === 'way').forEach(x => byLine.set(x.id, flowR2((byLine.get(x.id) || 0) + x.q)));
  return [...byLine].map(([id, q]) => ({ id, q }));
}
function rcvTakeOf(s, { id, q }) {
  const unit = rcvUnit(rcvLine(id)), key = rcvTakeKey(s.no, id), t = RCV.take[key] || {}, rej = rcvReadQty(t.rej || '', unit);
  const gotText = t.got != null ? t.got : String(flowR2(Math.max(0, q - (rej.q || 0)))), got = rcvReadQty(gotText, unit);
  const total = flowR2((got.q || 0) + (rej.q || 0)), note = String(t.note || '').trim();
  const reason = t.why === 'Other' ? note : t.why;
  const error = got.error || rej.error || (total > q ? `The printer sent ${rcvNum(q)} ${unit}` : rej.q > 0 && !reason ? 'Please give the reason for the rejection' : '');
  return { key, id, delivery: s, sent: q, unit, gotText, rejText: t.rej || '', why: t.why || '', note: t.note || '', got: got.q || 0, rej: rej.q || 0, left: flowR2(Math.max(0, q - total)), error };
}
const rcvTakesOf = s => rcvWayLines(s).map(x => rcvTakeOf(s, x));
/** A line the save cannot take in (no right, or nothing owed on it in the flow); '' when it can. */
function rcvBlocked(id) {
  const p = rcvD().pending.get(id);
  return p && p.v.t.length ? '' : 'Nothing is owed on this line in Production flow, so it cannot be received here.';
}
/** "200 m" of the takes that have something in this column. */
const rcvTakenQty = (takes, pick) => rcvRowsQty(takes.filter(t => t[pick] > 0).map(t => ({ id: t.id, q: t[pick] })));
/** "Receive 200 m, reject 15 m" */
function rcvDoesText(takes) {
  const some = pick => takes.some(t => t[pick] > 0);
  return [some('got') && `Receive ${rcvTakenQty(takes, 'got')}`, some('rej') && `${some('got') ? 'reject' : 'Reject'} ${rcvTakenQty(takes, 'rej')}`].filter(Boolean).join(', ');
}
function rcvToggleReject(key) {
  rcvFlip(RCV.rejecting, key);
  if (!RCV.rejecting.has(key) && RCV.take[key]) RCV.take[key] = { got: RCV.take[key].got };
}

/* ---- the screen ---- */
function rcvReceivePage() {
  const e = rcvGieOpen();
  return rcvPage(rcvSearchBox(), `${e ? rcvGieGoods(e) : rcvGieList()}${rcvGieFlags()}`);
}
function rcvGieGoods(e) {
  const rows = rcvDeliveriesShown();
  const none = rcvGieRest().length ? 'No delivery matches what you chose' : 'Everything sent has been received';
  return `${rcvGieSteps(e)}<div class="row head"><h2>Goods from ${esc(rcvGiePrinter(e))}</h2><span class="mu">${rcvPlural(rows.length, 'delivery', 'deliveries')}</span>${rcvOnlyNote()}${rcvUpdatedAt()}</div>
    ${rcvMay() && rows.length > 1 ? rcvReceiveBar(rows) : ''}${rows.map(rcvDelivery).join('') || rcvEmpty(none)}`;
}
const rcvGieFlags = () => RCV.gates.filter(e => e.flag && e.kind === 'printer').map(e => `<div class="rnote red">${rcvGieLabel(e.no)} flag, ${esc(rcvGiePrinter(e))}: ${esc(e.flag)}</div>`).join('');
function rcvGieList() {
  const open = RCV.gates.filter(x => x.kind === 'printer' && x.status === 'Open').sort((a, b) => a.no - b.no);
  const shown = open.filter(x => !RCV.only || rcvDeliveriesToReceive().some(s => rcvGieHas(x, s) && rcvDeliveryMatches(s)));
  const none = rcvDeliveriesToReceive().filter(s => !open.some(e => rcvGieHas(e, s))).length;
  return `<div class="giebar"><label for="rcvGieBox"><b>Receive by GIE number</b></label><span class="giefind"><input id="rcvGieBox" class="inp" inputmode="numeric" maxlength="12" placeholder="GIE number" data-rcv-set="gieText" data-f="gieText" value="${esc(RCV.gieText)}">${rcvBtn('gieFind', 'Find', 'btn go')}</span>
    <span class="${RCV.gieSaid ? 'red' : 'mu'}" role="status">${esc(RCV.gieSaid || 'Goods can be received only after the GIE number is entered.')}</span></div>
    <div class="row head">${rcvOnlyNote()}${rcvUpdatedAt()}</div>
    <div class="gies"><div class="gierow giehead"><span>GIE number</span><span>Printer</span><span>Gate wrote</span><span>Received</span><span>Still to receive</span></div>${shown.map(rcvGieRow).join('') || rcvEmpty('No vehicle is waiting at the gate')}</div>
    ${none ? `<p class="mu">${none === 1 ? '1 delivery is' : `${none} deliveries are`} on the way with no GIE number yet. The guard makes it when the goods reach the gate.</p>` : ''}`;
}
function rcvGieRow(e) {
  const coming = rcvDeliveriesToReceive().filter(s => rcvGieHas(e, s)).flatMap(rcvWayLines).map(x => rcvGieLineRow(x.id, x.q));
  return `<button type="button" class="gierow" data-rcv-act="giePick" data-v="${esc(e.no)}"><b>▸ ${rcvGieLabel(e.no)}</b><span>${esc(rcvGiePrinter(e))}</span><span><i class="phone-only mu">Gate wrote </i>${esc(rcvGieCountText(e.values || {}))}</span><span><i class="phone-only mu">Received </i>${esc(rcvGieCountText(rcvGieTally(rcvGieRowsCame(e.no))))}</span><span><i class="phone-only mu">Still to receive </i><b>${esc(rcvGieCountText(rcvGieTally(coming)))}</b></span></button>`;
}
const rcvGieLineRow = (id, q) => { const l = rcvLine(id); return { unit: rcvUnit(l), q, design: rcvProduct(l).name }; };
/** Receiving all in one tap is offered only when it would agree with the gate. */
function rcvGieSteps(e) {
  const came = rcvGieRowsCame(e.no), takes = rcvGieRest().flatMap(rcvTakesOf), coming = takes.filter(t => t.got + t.rej > 0);
  const agrees = rcvMay() && coming.length > 0 && !takes.some(t => t.error)
    && !rcvGieDifference(e, rcvGieTally([...came, ...coming.map(t => rcvGieLineRow(t.id, flowR2(t.got + t.rej)))]));
  return `<div class="giebar on"><b>${rcvGieLabel(e.no)}</b><span>${esc(rcvGiePrinter(e))}</span><span class="mu">Gate <b>${esc(rcvGieCountText(e.values || {}))}</b></span><span class="mu">Received <b>${esc(rcvGieCountText(rcvGieTally(came)))}</b></span>
    <span class="push giefind">${agrees ? rcvBtn('gieReceiveAll', 'Receive all', 'btn go') : ''}${rcvMay() && came.length ? rcvBtn('gieFinish', 'Finish', `btn ${agrees ? '' : 'go'}`) : ''}${rcvBtn('gieClose', 'Close', 'link')}</span></div>`;
}
function rcvGieFind() {
  const found = rcvGieJudge(RCV.gieText);
  if (found.problem) { RCV.gieSaid = found.problem; return; }
  Object.assign(RCV, { gie: found.entry.no, gieSaid: '', search: '', only: '', printer: '', from: '', to: '' });
  RCV.chosen.clear();
}
function rcvGieClose() { Object.assign(RCV, { gie: 0, gieText: '', gieSaid: '' }); RCV.chosen.clear(); }

/* ---- ticking several ---- */
/** What can be ticked now, so a search never acts on something hidden. */
const rcvTickable = () => (RCV.tab === 'receive' ? rcvDeliveriesShown().map(s => s.no) : rcvAsksShown().map(a => a.key));
const rcvChosenKeys = () => rcvTickable().filter(k => RCV.chosen.has(k));
function rcvChooseAll() {
  const keys = rcvTickable(), all = rcvChosenKeys().length === keys.length;
  keys.forEach(k => { if (all) RCV.chosen.delete(k); else RCV.chosen.add(k); });
}
const rcvTickBox = (key, label) => `<input type="checkbox" class="tick" data-rcv-act="choose" data-v="${esc(key)}" data-f="${esc('choose' + key)}" aria-label="Select ${esc(label)}"${RCV.chosen.has(key) ? ' checked' : ''}>`;
const rcvPicked = key => (RCV.chosen.has(key) ? ' picked' : '');
/** The bar above a list: select all, what is ticked, and the buttons for all of them. all: how many, as "3 requests". */
function rcvChooseBar({ all, hint, said, buttons }) {
  const n = rcvChosenKeys().length, every = n === rcvTickable().length;
  return `<div class="pickall choose"><label><input type="checkbox" class="tick" data-rcv-act="chooseAll" data-f="chooseAll"${every ? ' checked' : ''}${n && !every ? ' data-some' : ''}> <b>Select all ${all}</b></label><span class="mu">${n ? `${n} selected, ${said}` : hint}</span><span class="acts push">${buttons}</span></div>`;
}
/** Every ticked delivery is taken in as typed on its own rows. A wrong figure in one holds all of them back. */
function rcvReceiveBar(rows) {
  const chosen = rows.filter(s => RCV.chosen.has(s.no)), takes = chosen.flatMap(rcvTakesOf), wrong = chosen.find(s => rcvTakesOf(s).some(t => t.error));
  const ready = chosen.length && !wrong && !RCV.saving && takes.some(t => t.got + t.rej > 0);
  return rcvChooseBar({ all: `${rows.length} deliveries`, hint: 'Tick the deliveries that have reached you',
    said: wrong ? `<span class="red">please correct ${esc(rcvDeliveryName(wrong))} first</span>` : esc(rcvDoesText(takes)),
    buttons: rcvBtn('receiveChosen', `Receive selected${chosen.length ? ` (${chosen.length})` : ''}`, 'btn go', '', ready ? '' : ' disabled') });
}

/* ---- one delivery ---- */
function rcvDelivery(s) {
  const takes = rcvTakesOf(s), asks = s.lines.filter(x => x.is === 'ask'), bad = takes.some(t => t.error), does = rcvDoesText(takes);
  const button = rcvMay() ? rcvBtn('receive', esc(does || 'Receive'), 'btn go push', s.no, bad || !does || RCV.saving ? ' disabled' : '') : '';
  return `<section class="group${rcvPicked(s.no)}"><div class="ch dhead">${rcvMay() ? rcvTickBox(s.no, `${rcvDeliveryName(s)} from ${rcvPrinterName(s.vendor)}`) : ''}<b>${esc(rcvPrinterName(s.vendor))}</b><span class="mu">${esc(rcvDeliveryName(s))}, sent ${rcvDate(s.at)}</span>${rcvBtn('slip', 'Challan', 'link', s.no)}${button}</div>
    ${takes.map(rcvTakeRow).join('')}${asks.map(rcvAskRow).join('')}</section>`;
}
const rcvAskRow = x => { const l = rcvLine(x.id); return `<div class="rl ask">${rcvProductLine(l, rcvSizeOf(l))}<span class="mu">Extra ${rcvNum(x.q)} ${rcvUnit(l)}, waiting for approval</span>${rcvBtn('seeExtra', 'See request', 'link')}</div>`; };
function rcvProductLine(l, sub) {
  const p = rcvProduct(l);
  const picture = p.img ? `<img class="pic" src="${esc(ptImgSrc(p.img, 36))}" alt="" loading="lazy">` : `<span class="pic">${p.picSku ? ptImgSpan(p.picSku, 36) : ''}</span>`;
  return `<div class="item">${picture}<span><b>${esc(p.name)}</b><span class="mu">${esc(sub != null ? sub : [p.sku, rcvFabricOf(p)].filter(Boolean).join(' · '))}</span></span></div>`;
}
function rcvTakeRow(t) {
  const l = rcvLine(t.id), rejecting = RCV.rejecting.has(t.key), name = `${rcvProduct(l).name}, ${l.order}`, late = rcvIsLate(l), blocked = rcvBlocked(t.id);
  const note = t.error ? `<div class="rnote red" role="alert">${esc(t.error)}</div>` : blocked ? `<div class="rnote amber">${blocked}</div>`
    : t.left > 0 ? `<div class="rnote amber">${rcvNum(t.left)} ${t.unit} did not come. It stays on the way until it is received.</div>` : '';
  const boxes = rcvMay() ? `<label class="rgot"><span class="mu">Received</span>${rcvQtyBox(t, 'got', t.gotText, `Received, ${name}`)}</label>${rcvBtn('rejecting', rejecting ? 'Do not reject' : 'Reject', `link rejb ${rejecting ? '' : 'red'}`, t.key)}
    ${rejecting ? rcvRejectRow(t, name) : ''}` : '<span></span><span></span>';
  return `<div class="rl">${rcvProductLine(l, rcvSizeOf(l))}<div class="rorder"><b>${esc(l.order)}</b><span class="${late ? 'red' : 'mu'}">Due ${rcvDate(l.due)}${late ? ', late' : ''}</span></div><div class="rsent"><span class="mu">Sent</span> <b>${rcvNum(t.sent)} ${t.unit}</b></div>
    ${boxes}${note}</div>`;
}
const rcvQtyBox = (t, field, text, label) => `<div class="qty"><input class="inp ${t.error && field === 'got' ? 'err' : ''}" inputmode="decimal" placeholder="0" data-rcv-set="take" data-k="${esc(t.key)}" data-field="${field}" data-f="${esc(field + t.key)}" aria-label="${esc(label)}" value="${esc(text)}"><span>${t.unit}</span></div>`;
function rcvRejectRow(t, name) {
  const set = field => `data-rcv-set="take" data-k="${esc(t.key)}" data-field="${field}" data-f="${esc(field + t.key)}"`;
  const reasons = [['', 'Choose the reason'], ...VPR_REJ_REASONS.map(r => [r, r])];
  const other = t.why === 'Other' ? `<label class="grow"><span class="mu">Write the reason</span><input class="inp" maxlength="200" ${set('note')} value="${esc(t.note)}"></label>` : '';
  return `<div class="rejrow"><label><span class="mu">Rejected</span>${rcvQtyBox(t, 'rej', t.rejText, `Rejected, ${name}`)}</label><label><span class="mu">Reason</span><select class="inp" ${set('why')} aria-label="${esc('Reason, ' + name)}">${rcvOptions(reasons, t.why)}</select></label>${other}</div>`;
}
