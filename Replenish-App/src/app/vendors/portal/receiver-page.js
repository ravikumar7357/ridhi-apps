/* ================= THE RECEIVER'S NEW PAGE =================
 * Ravi, 31 Dec 2026: replaces the office's Printer's view (switch receiverPageNew, vendors/portal/page-switches.js), a copy of
 * the approved design. Draws inside #rcvPane on the Vendor tab; renderVp calls rcvRender on every load and live update.
 * Files: receiver-page.js (frame, reading, clicks) · -data.js (business rules) · -goods.js (Receive goods) · -save.js (receive,
 * reject, finish a GIE) · -orders.js · -requests.js · -history.js.
 * ERRORS: anything that saves money or stock fails loudly, in red, and says what was and was not saved. A read that fails is said
 * on the page and nothing can be received until it is read. */
function rcvOn() { return pswOn('receiverPageNew'); }

const RCV_RETRY_MS = 60e3;   // a failed first read is tried again on a later draw, at most once a minute
const RCV = {
  tab: 'receive', reqTab: 'extra', printer: '', kind: '', by: 'printer', sort: 'late', box: '', search: '', only: '', result: '',
  filters: {}, dateOn: 'ordered', from: '', to: '', gie: 0, gieText: '', gieSaid: '', shut: new Set(), chosen: new Set(),
  rejecting: new Set(), take: {}, answers: {}, pop: '', slip: '', reminder: null, said: '', saidBad: false,
  gates: null, issues: null, photos: {}, err: '', reading: false, saving: false, readAt: 0, triedAt: 0, link: null, bound: false,
};

function rcvRender() {
  if (RCV.reading) return;   // the figures are being read again: the last drawing stays up
  rcvFollowLink();
  if (!rcvReady()) rcvFirstRead();
  rcvDraw();
}
/** Everything the page is worked out from has been read, and read whole. */
const rcvReady = () => !!(FLOW.ppc && FLOW.ch && FLOW.cloth && VO.rows && RCV.gates && RCV.issues && !FLOW.err && !VO.err);
/** May take goods in: the "Printed fabric in" right, or an admin. The view-only box only looks. */
const rcvMay = () => !!(FLOW_ON && flowMay('flchl'));

/** The delay mail's link and the reject bell name a printer (flow-vendor.js): open on that printer, once. */
function rcvFollowLink() {
  if (typeof FLOW_VP_AS === 'undefined' || !FLOW_VP_AS || FLOW_VP_AS === RCV.link) return;
  RCV.link = FLOW_VP_AS;
  const late = VP.dueOnly === 'late';
  Object.assign(RCV, { printer: FLOW_VP_AS.code, tab: late ? 'orders' : 'receive', box: late ? 'late' : '', search: '', only: '' });
}

/* ---- reading ---- */
function rcvFirstRead() {
  if (Date.now() - RCV.triedAt < RCV_RETRY_MS) return;
  RCV.triedAt = Date.now();
  rcvRead(rcvReadOnce);
}
async function rcvReadOnce() {
  await flowEnsureData();
  if (FLOW.cloth == null) await flowClothLoad();
  await rcvReadOwn();
}
/** Everything again, from the database: before anything is saved, and on Refresh. '' when read, else what could not be. */
async function rcvReadAgain() {
  await flowLoad(true);
  if (FLOW.err) return 'The challans could not be read: ' + FLOW.err;
  const kept = VO.rows;
  VO.rows = null;
  await ensureVo();
  if (VO.err) { VO.rows = kept || VO.rows; return 'The vendor orders could not be read: ' + VO.err; }
  await flowClothLoad();
  await rcvReadOwn();
  return '';
}
/** The gate register and the printers' cloth issues. */
async function rcvReadOwn() {
  const [gates, issues] = await Promise.all([ptGet('pt_gateEntries'), ptGet('pt_vendorIssues')]);
  RCV.gates = Object.values(gates || {}).filter(Boolean);
  RCV.issues = Object.entries(issues || {}).flatMap(([code, list]) => Object.entries(list || {})
    .filter(([, i]) => i).map(([id, i]) => Object.assign({}, i, { code, id })));
}
/** Run one read and draw what came; a failure is said on the page. Returns what went wrong, '' when nothing. */
async function rcvRead(reader) {
  RCV.reading = true;
  RCV.err = '';
  let problem = '';
  try { problem = (await reader()) || FLOW.err || VO.err || ''; }
  catch (e) { problem = (e && e.message) || String(e); }
  finally { RCV.reading = false; }
  if (problem) console.warn('[receiver\'s page] not read:', problem);
  else { RCV.readAt = Date.now(); RCV.triedAt = 0; }
  RCV.err = problem;
  rcvDraw();
  return problem;
}
const rcvRefresh = () => rcvRead(rcvReadAgain);

/* ---- the frame ---- */
const rcvTabs = () => [['receive', 'Receive goods', 'Receive', rcvDeliveriesToReceive().length],
  ['orders', 'Orders with printers', 'Orders', new Set(rcvOpenOrders().map(l => l.order)).size],
  ['requests', 'Requests', 'Requests', rcvExtraAsks().length + rcvIssuesToAnswer().length], ['history', 'History', 'History', 0]];
const rcvBoth = (wide, phone) => `<span class="wide-only">${wide}</span><span class="phone-only">${phone}</span>`;
const rcvEmpty = text => `<div class="empty">${esc(text)}</div>`;
const rcvBtn = (act, text, cls = 'btn', v = '', more = '') => `<button type="button" class="${cls}" data-rcv-act="${act}" data-v="${esc(v)}"${more}>${text}</button>`;
const rcvOptions = (list, on) => list.map(([v, t]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(t)}</option>`).join('');
const rcvSelect = (name, label, list, on, cls = '') => `<select class="inp ${cls}" data-rcv-set="${name}" data-f="${name}" aria-label="${esc(label)}">${rcvOptions(list, on)}</select>`;
const rcvPrinterPick = () => rcvSelect('printer', 'Printer', [['', 'All printers'], ...rcvD().vendors.map(v => [v.code, v.name])], RCV.printer, 'printer');

function rcvTop() {
  const due = rcvDueNotices(), n = rcvFilterCount();
  const tab = ([k, name, short, count]) => `<button type="button" class="tab ${RCV.tab === k ? 'on' : ''}" data-rcv-act="tab" data-v="${k}">${rcvBoth(name + (count ? ` (${count})` : ''), `${short}${count ? ` <b>${count}</b>` : ''}`)}</button>`;
  return `<div class="row top"><div class="pop">${rcvBtn('pop', `Filters${n ? ` (${n})` : ''}`, `tab ${RCV.pop === 'filter' || n ? 'sel' : ''}`, 'filter')}${RCV.pop === 'filter' ? rcvFilterCard(rcvOpenOrders()) : ''}</div>
    <nav class="tabs">${rcvTabs().map(tab).join('')}</nav>
    <div class="who push"><b>Ridhi Home &amp; Living</b> <span>Receiver</span></div>
    <div class="pop">${rcvBtn('pop', `${rcvBoth('Notifications', 'Alerts')}${due.length ? ` <span class="count">${due.length}</span>` : ''}`, 'btn', 'notes')}${RCV.pop === 'notes' ? rcvNotices(due) : ''}</div></div>`;
}
const rcvNotices = due => `<div class="menu right">${due.map(x => rcvBtn('dueNote', `<b>${esc(x.title)}</b><span>${esc(x.text)}</span><span class="mu">By due date</span>`, 'opt', x.go)).join('') || '<div class="empty">Nothing is late or due soon</div>'}</div>`;
/** One tab: the tools row, any boxes, then the list. */
const rcvPage = (tools, body, boxes = '') => `<div class="panel">${rcvTop()}<div class="row tools">${tools}</div>${boxes}</div><main class="panel list">${body}</main>`;
function rcvUpdatedAt() {
  const at = new Date(RCV.readAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `<span class="mu push">Updated ${at} ${rcvBtn('refresh', 'Refresh', 'link')}</span>`;
}
function rcvWaiting() {
  if (!RCV.err) return `<div class="panel">${rcvEmpty('Reading the printers\' orders…')}</div>`;
  return `<div class="panel">${rcvEmpty('Could not read: ' + RCV.err)}<div class="empty">${rcvBtn('refresh', 'Try again')}</div></div>`;
}
const rcvPageNow = () => ({ receive: rcvReceivePage, orders: rcvOrdersPage, requests: rcvRequestsPage, history: rcvHistoryPage })[RCV.tab]();

/* ---- drawing ---- */
/** The page is drawn again after each change, so the box being typed in gets its cursor back. */
function rcvDraw() {
  const pane = $('rcvPane');
  if (!RCV.bound) rcvBind(pane);
  const old = document.activeElement, key = old && pane.contains(old) ? old.dataset.f : '', at = key ? old.selectionStart : null;
  const sideways = (pane.querySelector('.scroll') || {}).scrollLeft || 0;
  pane.querySelector('.rcv-app').innerHTML = rcvReady() ? rcvPageNow() : rcvWaiting();
  rcvDrawCard(pane.querySelector('.rcv-dlg'));
  rcvDrawSaid(pane.querySelector('.rcv-toast'));
  pane.querySelectorAll('[data-some]').forEach(e => { e.indeterminate = true; });
  const scroll = pane.querySelector('.scroll'); if (scroll) scroll.scrollLeft = sideways;
  const again = key && [...pane.querySelectorAll('[data-f]')].find(e => e.dataset.f === key);
  if (again) { again.focus({ preventScroll: true }); if (at != null && again.setSelectionRange) again.setSelectionRange(at, at); }
  if (rcvReady()) rcvFillPictures();
}
function rcvDrawCard(dlg) {
  const card = RCV.reminder ? rcvReminderCard : RCV.slip ? rcvSlipCard : null;
  if (card && rcvReady()) { dlg.innerHTML = card(); if (!dlg.open) dlg.showModal(); }
  else if (dlg.open) dlg.close();
}
function rcvDrawSaid(el) {
  el.innerHTML = RCV.said ? `<div class="${RCV.saidBad ? 'bad' : ''}"><span>${esc(RCV.said)}</span>${rcvBtn('hush', 'OK', 'link')}</div>` : '';
}
const rcvSay = (text, bad = false) => { RCV.said = text; RCV.saidBad = bad; };
/** Pictures that are not known yet are looked up once and filled into their own boxes (custom-order-skus.js). */
function rcvFillPictures() {
  const skus = Object.values(rcvD().products).filter(p => !p.img && p.picSku).map(p => p.picSku);
  ptImgFill(skus, false, ptImgPatch).catch(e => console.warn('[receiver\'s page] pictures not read:', (e && e.message) || e));
}

/* ---- clicks and typing, all inside #rcvPane ---- */
const RCV_ACT = {
  tab: k => rcvGoTo(k), pop: v => { RCV.pop = RCV.pop === v ? '' : v; }, hush: () => rcvSay(''), refresh: () => rcvRefresh(),
  by: v => { RCV.by = v; RCV.pop = ''; RCV.shut.clear(); }, kind: v => { RCV.kind = v; }, reqTab: v => { RCV.reqTab = v; },
  sort: v => { RCV.sort = v; }, box: v => { RCV.box = RCV.box === v ? '' : v; }, fold: v => rcvFlip(RCV.shut, v),
  clearFilters: () => rcvClearFilters(), showOrders: () => { if (RCV.tab === 'orders') RCV.pop = ''; else rcvGoTo('orders'); },
  dateKind: k => rcvDateKind(k), quickDate: n => rcvQuickDate(+n), showDates: () => rcvShowDates(), dueNote: go => rcvOpenDue(go), openFound: tab => rcvOpenFound(tab),
  choose: k => rcvFlip(RCV.chosen, k), chooseAll: () => rcvChooseAll(), slip: v => { RCV.slip = v; }, close: () => rcvCloseCard(),
  print: () => rcvPrintSlip(), slipExcel: no => rcvSlipExcel(no),
  gieFind: () => rcvGieFind(), giePick: no => { RCV.gieText = String(no); rcvGieFind(); }, gieClose: () => rcvGieClose(), gieFinish: () => rcvAskFinish(),
  gieReceiveAll: () => rcvAskReceive(rcvGieRest().map(s => s.no)), receive: no => rcvAskReceive([no]), receiveChosen: () => rcvAskReceive(rcvChosenKeys()),
  rejecting: k => rcvToggleReject(k), seeExtra: () => rcvGoTo('requests', 'extra'),
  approveExtra: k => rcvAskExtra([k], true), refuseExtra: k => rcvAskExtra([k], false),
  approveChosen: () => rcvAskExtra(rcvChosenKeys(), true), refuseChosen: () => rcvAskExtra(rcvChosenKeys(), false), sendReply: k => rcvSendReply(k),
  excel: box => rcvOrdersExcel(box), historyExcel: () => rcvHistoryExcel(), remind: () => rcvOpenReminder(), copyReminder: () => rcvCopyReminder(),
};
function rcvBind(pane) {
  RCV.bound = true;
  pane.innerHTML = '<div class="rcv-app"></div><dialog class="rcv-dlg"></dialog><div class="rcv-toast" role="status" aria-live="polite"></div>';
  document.addEventListener('click', rcvClicked);
  pane.addEventListener('input', e => rcvTyped(e.target));
  pane.addEventListener('keydown', rcvKey);
  pane.querySelector('.rcv-dlg').addEventListener('cancel', e => { e.preventDefault(); rcvCloseCard(); rcvDraw(); });
}
/** A button of the page does its work; a click anywhere else closes an open menu or the search card. */
function rcvClicked(e) {
  if (RCV.reading) return;   // half-read figures: clicks wait for the read
  const pane = $('rcvPane'), inside = pane.contains(e.target), b = inside && e.target.closest('[data-rcv-act]');
  const outMenu = !!RCV.pop && !e.target.closest('#rcvPane .menu'), outSearch = !!RCV.search && !e.target.closest('#rcvPane .sbox');
  if (b) { if (!b.disabled) { RCV_ACT[b.dataset.rcvAct](b.dataset.v); if (outSearch && b.dataset.rcvAct !== 'openFound') RCV.search = ''; rcvDraw(); } return; }
  if (pane.classList.contains('hide') || !(outMenu || outSearch)) return;
  if (outMenu) RCV.pop = '';
  if (outSearch) RCV.search = '';
  rcvDraw();
}
function rcvKey(e) {
  if (e.key === 'Enter' && e.target.dataset.rcvSet === 'gieText') { rcvGieFind(); rcvDraw(); }
  if (e.key === 'Escape' && (RCV.pop || RCV.search)) { RCV.pop = ''; RCV.search = ''; rcvDraw(); }
}
let RCV_TYPING = null;
const RCV_TYPING_MS = 200;   // the search waits until the typing stops
function rcvTyped(el) {
  const name = el.dataset.rcvSet;
  if (!name || el.type === 'date' || RCV.reading) return;
  rcvSetValue(name, el.dataset, el.value);
  if (name !== 'search') { rcvDraw(); return; }
  clearTimeout(RCV_TYPING);
  RCV_TYPING = setTimeout(rcvDraw, RCV_TYPING_MS);
}
function rcvSetValue(name, { k, field }, value) {
  if (name === 'take') RCV.take[k] = Object.assign({}, RCV.take[k], { [field]: value });
  else if (name === 'answer') RCV.answers[k] = Object.assign({}, RCV.answers[k], { [field]: value });
  else if (name === 'filter') RCV.filters[k] = value;
  else if (name === 'reminderCode') RCV.reminder = { code: value, text: rcvReminderText(value) };
  else if (name === 'reminderText') RCV.reminder = Object.assign({}, RCV.reminder, { text: value });
  else RCV[name] = value;
}
const rcvFlip = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));
const rcvCloseCard = () => { RCV.slip = ''; RCV.reminder = null; };
function rcvGoTo(tab, reqTab) {
  Object.assign(RCV, { tab, pop: '', search: '', only: '', box: '', from: '', to: '', dateOn: 'ordered' });
  if (reqTab) RCV.reqTab = reqTab;
  RCV.chosen.clear();
  window.scrollTo(0, 0);
}
function rcvClearFilters() { Object.assign(RCV, { filters: {}, box: '', kind: '', only: '', from: '', to: '', dateOn: 'ordered' }); }
