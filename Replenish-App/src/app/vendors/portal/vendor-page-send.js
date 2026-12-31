/* ================= PRINTER'S NEW PAGE · SEND =================
 * A delivery is built line by line: one colour, its sizes, its orders; a ticked order is simply one with a quantity typed.
 * The second half, Sent, lists what went before, with its challan. The saving is in vendor-page-save.js. */
const VPG_QUICK = {
  all: { name: 'All orders', short: 'All', keep: () => true },
  late: { name: 'Late', short: 'Late', keep: vpgIsLate },
  soon: { name: `Due in ${VPG_SOON_DAYS} days`, short: 'Due soon', keep: vpgIsSoon },
  p1: { name: 'Priority P1', short: 'P1', keep: l => vpgProduct(l).pri === 'P1' },
};
const vpgDesign = l => vpgProduct(l).name;
const vpgIsTicked = l => vpgTyped().some(d => d.l.id === l.id);
const vpgSearchedToSend = () => vpgLinesToSend().filter(l => vpgPassesFilters(l) && vpgMatches(vpgLineText(l))).sort(VPG_SORTS[VPG.sort].by);
const vpgColourLines = () => vpgSearchedToSend().filter(l => vpgDesign(l) === VPG.design);
/* No size chosen means every size of the colour. A choice that is no longer in the list is ignored. */
function vpgSizedLines() {
  const lines = vpgColourLines(), chosen = lines.filter(l => VPG.sizes.has(vpgSizeName(l)));
  return chosen.length ? chosen : lines;
}
const vpgOrdersToTick = () => vpgSizedLines().filter(VPG_QUICK[VPG.quick].keep);
/* Coming back with orders already typed opens the first of their colours. */
const vpgOpenTypedDesigns = () => { if (!VPG.design) VPG.design = vpgTyped().length ? vpgDesign(vpgTyped()[0].l) : ''; };
/* The colours already in this delivery, in the order they were added, then the one being chosen now. */
function vpgDeliveryColours() {
  const added = [...new Set(vpgTyped().map(d => vpgDesign(d.l)))];
  return added.includes(VPG.design) ? added : [...added, VPG.design];
}
const vpgTypedQty = rows => vpgQtyText(rows.filter(d => !d.error).map(d => Object.assign({}, d.l, { q: d.q })), x => x.q);

function vpgAddedLine(name, no) {
  const rows = vpgTyped().filter(d => vpgDesign(d.l) === name);
  return `<section class="group"><div class="ch">${vpgPic(vpgProduct(rows[0].l), 'mid')}<b>Line ${no}: ${esc(name)}</b><span class="mu">${vpgPlural(rows.length, 'order')}</span><b class="push">${vpgTypedQty(rows)}</b><button class="btn" data-vpg="design" data-v="${esc(name)}">Change</button><button class="btn" data-vpg="dropLine" data-v="${esc(name)}">Remove</button></div></section>`;
}
/* A drop-down that stays open while several choices are ticked. */
function vpgPicker({ key, label, all, chosen, menu }) {
  const open = VPG.pop === key, text = !chosen.length ? all : chosen.length === 1 ? chosen[0] : `${chosen.length} chosen`;
  return `<div class="pop pick1"><span class="plabel">${label}</span><button class="btn pbtn ${chosen.length ? 'sel' : ''}" data-vpg="pop" data-v="${key}" data-vpgf="pop:${key}" aria-expanded="${open}" aria-label="${label}: ${esc(text)}"><span>${esc(text)}</span>▾</button>${open ? `<div class="menu pmenu">${menu}<div class="pfoot"><button class="btn go full" data-vpg="pop" data-v="${key}">Done</button></div></div>` : ''}</div>`;
}
const vpgPickRow = (act, v, on, inside) => `<button class="opt prow" role="checkbox" aria-checked="${on}" data-vpg="${act}" data-v="${esc(v)}" data-vpgf="${act}:${esc(v)}"><span class="pbox">${on ? '✓' : ''}</span>${inside}</button>`;
const vpgPickText = (name, rows) => `<span class="grow0"><b>${esc(name)}</b><span class="mu">${vpgPlural(rows.length, 'order')}, ${vpgQtyText(rows, vpgLeftToSend)}</span></span>`;
function vpgColourPicker() {
  /* A colour already in another line is not offered again (Ravi, 30 Dec). */
  const added = new Set(vpgTyped().map(d => vpgDesign(d.l))), lines = vpgSearchedToSend().filter(l => vpgDesign(l) === VPG.design || !added.has(vpgDesign(l)));
  const names = [...new Set(lines.map(vpgDesign))];
  const found = names.filter(n => n.toLowerCase().includes(VPG.designSearch.trim().toLowerCase()));
  const row = name => {
    const rows = lines.filter(l => vpgDesign(l) === name), late = rows.filter(vpgIsLate).length;
    return vpgPickRow('design', name, VPG.design === name, vpgPic(vpgProduct(rows[0]), 'mid') + vpgPickText(name, rows) + (late ? vpgTag('red', `${late} late`) : ''));
  };
  const menu = `<input class="inp" type="search" data-vpgset="designSearch" data-vpgf="designSearch" placeholder="Find a colour" aria-label="Find a colour" value="${esc(VPG.designSearch)}"><div class="plist">${found.map(row).join('') || vpgEmpty('No colour with this name')}</div>`;
  return vpgPicker({ key: 'design', label: '1. Colour', all: `Choose a colour (${names.length})`, chosen: names.includes(VPG.design) ? [VPG.design] : [], menu });
}
function vpgSizePicker() {
  const lines = vpgColourLines(), sizes = [...new Set(lines.map(vpgSizeName))].sort(), chosen = sizes.filter(z => VPG.sizes.has(z));
  const row = z => vpgPickRow('size', z, VPG.sizes.has(z), vpgPickText(z, lines.filter(l => vpgSizeName(l) === z)));
  return vpgPicker({ key: 'size', label: '2. Size', all: `All sizes (${sizes.length})`, chosen, menu: `<div class="plist">${vpgPickRow('allSizes', '', !chosen.length, '<span class="grow0"><b>All sizes</b></span>')}${sizes.map(row).join('')}</div>` });
}
function vpgQtyNote(l, read, extra) {
  if (read.error) return `<div class="note red">${esc(read.error)}</div>`;
  if (extra) return `<div class="note">${vpgNum(extra)} ${vpgUnit(l)} extra, needs approval</div>`;
  return l.isCapped && vpgClothLeft(l) < vpgLeftToSend(l) ? `<div class="note">Cloth for ${vpgNum(vpgClothLeft(l))} ${vpgUnit(l)}</div>` : '';
}
function vpgQtyCell(l) {
  const text = VPG.draft[l.id] || '';
  if (!vpgHasCloth(l) && !text) return `<span class="blue">${vpgLeftToSend(l) ? 'Waiting for cloth' : 'All sent'}</span>`;
  const read = vpgReadSend(l, text), extra = read.q > vpgRoom(l) ? vpVsRound(read.q - vpgRoom(l)) : 0;
  return `<div class="qty"><input class="inp ${read.error ? 'err' : ''}" inputmode="decimal" placeholder="0" data-vpgset="draft:${esc(l.id)}" data-vpgf="draft:${esc(l.id)}" aria-label="Send now, ${esc(vpgDesign(l))}, ${esc(l.order)}" value="${esc(text)}"><span>${vpgUnit(l)}</span></div>${vpgQtyNote(l, read, extra)}`;
}
function vpgOrderRow(l) {
  const p = vpgProduct(l), on = vpgIsTicked(l);
  return `<tr class="${on ? 'has' : ''}"><td><input type="checkbox" class="tick" data-vpg="tick" data-v="${esc(l.id)}" data-vpgf="tick:${esc(l.id)}" aria-label="Send ${esc(p.name)}, ${esc(vpgFabricOf(p))}, ${esc(l.order)}"${on ? ' checked' : ''}></td><td><div class="item">${vpgPic(p)}<span><b>${esc(p.name)}</b><span class="mu">${esc([p.fabric, p.way].filter(Boolean).join(', '))}<span class="psub">, ${esc(p.size)}</span></span></span></div></td><td class="nw"><b>${esc(p.size)}</b></td><td><b class="ono">${esc(l.order)}</b></td><td>${p.pri ? vpgTag(p.pri === 'P1' ? 'red' : 'blue', p.pri) : ''}</td><td class="nw ${vpgIsLate(l) ? 'red' : 'mu'}">${vpgDate(l.due)}${vpgIsLate(l) ? '<br> Late' : ''}</td><td class="r nw"><b>${vpgNum(vpgLeftToSend(l))}</b> ${vpgUnit(l)}<span class="phone-only"> left</span></td><td>${vpgQtyCell(l)}</td></tr>`;
}
const vpgQuickChip = ([k, x], lines) => {
  const count = lines.filter(x.keep).length, on = VPG.quick === k;
  return `<button class="chip ${on ? 'on' : ''}" data-vpg="quick" data-v="${k}" data-vpgf="quick:${k}" aria-pressed="${on}"${count || on ? '' : ' disabled'}>${vpgBoth(x.name, x.short)} <span>${count}</span></button>`;
};
function vpgOrderStep() {
  const lines = vpgSizedLines(), rows = vpgOrdersToTick(), ticked = rows.filter(vpgIsTicked).length;
  const table = rows.length ? `<label class="pickall"><input type="checkbox" class="tick" data-vpg="tickAll" data-vpgf="tickAll"${ticked === rows.length ? ' checked' : ''}${ticked && ticked < rows.length ? ' data-some' : ''}> <b>Select all ${vpgPlural(rows.length, 'order')}</b> <span class="mu">${vpgQtyText(rows, vpgSendable)} can be sent now</span></label>
    <table class="goods"><thead><tr><th><span class="sr">Tick</span></th><th>Product</th><th>Size</th><th>Order</th><th>Priority</th><th>Due date</th><th class="r">Left to send</th><th>Sending now</th></tr></thead><tbody>${rows.map(vpgOrderRow).join('')}</tbody></table>` : vpgEmpty('No orders here. Press All orders.');
  return `<section class="step"><h3>3. Orders, please tick what you are sending</h3><div class="row">${Object.entries(VPG_QUICK).map(e => vpgQuickChip(e, lines)).join('')}</div>${table}</section>`;
}
function vpgAddLineButton() {
  const ticked = vpgTyped().some(d => vpgDesign(d.l) === VPG.design), more = vpgSearchedToSend().some(l => !vpgTyped().some(d => vpgDesign(d.l) === vpgDesign(l)));
  return more ? `<button class="btn full" data-vpg="addLine"${ticked ? '' : ' disabled'}>+ Add line</button>` : '';
}
function vpgOpenLine(no) {
  const chosen = vpgColourLines().length > 0;
  return `<h3>Line ${no}</h3><div class="picks">${vpgColourPicker()}${chosen ? vpgSizePicker() : ''}</div>${chosen ? vpgOrderStep() + vpgAddLineButton() : ''}`;
}
function vpgGoodsSteps() {
  const waiting = VPG.data.lines.filter(vpgNeedsCloth).length;
  const note = vpgClothNotRead() || (waiting ? `<div class="info">${vpgPlural(waiting, 'order')} cannot be sent yet. Please receive the cloth first. <button class="link" data-vpg="toCloth">Go to Receive cloth</button></div>` : '');
  if (!vpgSearchedToSend().length && !vpgTyped().length) return note + vpgEmpty('Nothing to send matches. Press Show everything or clear the search.');
  return note + vpgDeliveryColours().map((name, i) => (name === VPG.design ? vpgOpenLine(i + 1) : vpgAddedLine(name, i + 1))).join('');
}
/* On a phone the delivery is below a long list, so this bar at the bottom of the screen takes him straight to it. */
function vpgSendBar() {
  const rows = vpgTyped();
  return rows.length ? `<div class="sendbar"><span><b>${vpgPlural(rows.length, 'order')}</b><span class="mu">${vpgTypedQty(rows)}</span></span><button class="btn go" data-vpg="review">Review and send</button></div>` : '';
}
const vpgDeliveryLine = d => `<div class="dl"><span><b>${esc(vpgDesign(d.l))}</b><span class="mu">${esc(vpgFabricOf(vpgProduct(d.l)))}, ${esc(d.l.order)}</span></span><span class="r"><b>${vpgNum(d.q)} ${vpgUnit(d.l)}</b><button class="link" data-vpg="drop" data-v="${esc(d.l.id)}" aria-label="Remove ${esc(vpgDesign(d.l))}, ${esc(d.l.order)}">Remove</button></span></div>`;
function vpgDeliveryPanel() {
  const rows = vpgTyped(), good = rows.filter(d => !d.error), bad = rows.length - good.length;
  if (!rows.length) return '<aside class="panel del" id="vpgDelivery"><h2>This delivery</h2><p class="mu">Please tick the orders you are sending. They will be listed here.</p></aside>';
  const extra = good.map(d => Object.assign({}, d.l, { extra: vpVsSplit(d.q, vpgRoom(d.l)).extra })), hasExtra = extra.some(x => x.extra > 0);
  return `<aside class="panel del" id="vpgDelivery"><h2>This delivery</h2><p class="mu">${vpgDate(vpgToday())}, ${vpgPlural(good.length, 'order line')}</p>${good.map(vpgDeliveryLine).join('')}
    <div class="dl tot"><b>Total</b><b>${vpgTypedQty(rows)}</b></div>${hasExtra ? `<div class="info">${vpgQtyText(extra, x => x.extra)} is more than the order. It counts after Ridhi approves it.</div>` : ''}${bad ? `<div class="info">Please correct ${vpgPlural(bad, 'figure')} marked in red.</div>` : ''}
    <button class="btn go full" data-vpg="send"${bad || VPG.busy ? ' disabled' : ''}>${VPG.busy ? 'Saving…' : 'Send and make challan'}</button><button class="btn full" style="margin-top:8px" data-vpg="clearDraft">Clear all</button></aside>`;
}

/* ---- what was sent before ---- */
/** Rejected goods of this delivery the line still owes. */
const vpgToSendAgain = entry => entry.lines.filter(x => x.is === 'rej' && vpgRoom(vpgLine(x.id)) > 0);
const vpgSentLine = x => {
  const l = vpgLine(x.id), p = vpgProduct(l), [tone, words] = VPG_SENT_MARK[x.is];
  return `<div class="cl">${vpgPic(p)}<b>${esc(p.name)}</b><span>${esc(vpgFabricOf(p))}</span><span class="mu">${esc(l.order)}</span><b>${vpgNum(x.q)} ${vpgUnit(l)}</b>${vpgTag(tone, words + (x.why ? `, ${x.why}` : ''))}</div>`;
};
function vpgSentDelivery(s) {
  const again = vpgToSendAgain(s);
  const buttons = (vpgMayCancel(s) ? `<button class="btn" data-vpg="askCancel" data-v="${esc(s.no)}">${vpgBoth('Cancel delivery', 'Cancel')}</button>` : '')
    + (again.length ? `<button class="btn" data-vpg="again" data-v="${esc(s.no)}">Send ${vpgRowsQty(again)} again</button>` : '')
    + `<button class="btn" data-vpg="slip" data-v="${esc(s.no)}">${vpgBoth('Open challan', 'Challan')}</button>`;
  return `<section class="group"><div class="ch"><b>${esc(vpgSentName(s))}</b><span class="mu">Sent ${vpgDate(s.at)}</span><b class="push">${vpgRowsQty(s.lines)}</b>${buttons}</div>${s.lines.map(vpgSentLine).join('')}</section>`;
}
function vpgSentList() {
  const text = s => [vpgSentName(s), ...s.lines.map(x => vpgLineWords(vpgLine(x.id)))].join(' ');
  const rows = VPG.data.sent.filter(s => vpgInDates(s.at) && vpgMatches(text(s)) && (!VPG.sentStatus || s.lines.some(x => x.is === VPG.sentStatus)));
  return rows.map(vpgSentDelivery).join('') || vpgEmpty('No delivery matches');
}
VPG_PAGES.send = () => {
  const goods = VPG.sendTab === 'goods', tab = (k, t) => `<button class="btn ${VPG.sendTab === k ? 'sel' : ''}" data-vpg="sendTab" data-v="${k}">${t}</button>`;
  const tools = goods ? '' : vpgSelect('sentStatus', 'Status', [['', 'All statuses'], ...Object.entries(VPG_SENT_MARK).map(([k, m]) => [k, m[1]])], VPG.sentStatus) + vpgDateBox({ ordered: 'Date you sent the goods' });
  const head = `<div class="row head seg">${tab('goods', 'Send goods')}${tab('sent', 'Sent')}${goods && vpgFilterCount() ? '<button class="link" data-vpg="clearFilters">Show everything</button>' : ''}</div>`;
  const top = `<div class="panel">${vpgTopBar()}<div class="row tools">${vpgSearchBox(goods ? 'Search colour, fabric, order no' : 'Search challan no, colour, order no')}${tools}</div></div>`;
  return top + (goods ? `<div class="send"><main class="panel list">${head}${vpgGoodsSteps()}</main>${vpgDeliveryPanel()}</div>${vpgSendBar()}` : `<main class="panel list">${head}${vpgSentList()}</main>`);
};

Object.assign(VPG_ACTIONS, {
  sendTab: v => { VPG.sendTab = v; VPG.search = ''; },
  toCloth: () => { vpgGoTo('cloth'); VPG.clothTab = 'due'; },
  review: () => { if ($('vpgDelivery')) $('vpgDelivery').scrollIntoView({ block: 'start' }); },
  drop: id => { delete VPG.draft[id]; },
  tick: id => { const l = vpgLine(id); if (vpgIsTicked(l)) delete VPG.draft[id]; else VPG.draft[id] = String(vpgSendable(l)); },
  tickAll: () => { const rows = vpgOrdersToTick(), all = rows.every(vpgIsTicked); rows.forEach(l => { if (all) delete VPG.draft[l.id]; else if (!vpgIsTicked(l)) VPG.draft[l.id] = String(vpgSendable(l)); }); },
  clearDraft: () => { VPG.draft = {}; },
  /* Sizes belong to a colour, so another colour starts from all its sizes. */
  design: v => { Object.assign(VPG, { design: v, pop: '', designSearch: '', quick: 'all' }); VPG.sizes.clear(); },
  size: v => vpgFlip(VPG.sizes, v),
  allSizes: () => VPG.sizes.clear(),
  quick: v => { VPG.quick = v; },
  addLine: () => { Object.assign(VPG, { design: '', pop: 'design', quick: 'all' }); VPG.sizes.clear(); },
  dropLine: name => { vpgTyped().filter(d => vpgDesign(d.l) === name).forEach(d => { delete VPG.draft[d.l.id]; }); },
  again: no => {
    vpgToSendAgain(VPG.data.sent.find(s => s.no === no)).forEach(x => { VPG.draft[x.id] = String(Math.min(x.q, vpgRoom(vpgLine(x.id)))); });
    vpgOpenTypedDesigns(); Object.assign(VPG, { sendTab: 'goods', search: '', quick: 'all' });
  },
});
