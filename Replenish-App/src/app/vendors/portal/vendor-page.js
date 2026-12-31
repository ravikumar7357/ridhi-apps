/* ================= THE PRINTER'S NEW PAGE =================
 * Ravi, 31 Dec 2026: replaces the Vendor Portal for a printer's own sign-in (switch vendorPageNew, vendors/portal/page-switches.js).
 * Draws inside #vpgPane on the Vendor tab; renderVp calls vpgRender on every load and live update. The design it copies is the
 * approved local copy (vendor page: Receive cloth, Bulk orders, Custom orders, Send). Data: vlnMine() (vendor-lines.js).
 * This file holds the page's state, its frame and its buttons; the tabs are in the vendor-page-*.js files beside it.
 * WHEN SOMETHING GOES WRONG: a save (cloth received, send, cancel, issue, dates) says so on screen and keeps what was typed; a
 * read says so where its figures would be; while the cloth challans are not read nothing can be sent. */
const VPG = {
  data: null,   // the printer's orders in the design's shape, built on every load and save (vpgSetData)
  tab: 'cloth', only: '', clothTab: 'due', sendTab: 'goods', by: 'colour', sort: 'late', box: '', search: '',
  dateOn: 'ordered', from: '', to: '', dateDraft: null, sentStatus: '', filters: {}, opened: new Set(), openCards: new Set(),
  draft: {}, pop: '', updated: '', card: null, chosen: new Set(), design: '', sizes: new Set(), quick: 'all', designSearch: '',
  busy: false, pending: null,   // busy: a save is on its way; pending: the delivery being sent, kept so a retry saves it once
  actAs: '',                    // UAT only: the printer an admin is acting as (vendor-page-uat.js)
};
const VPG_ACTIONS = {};   // what each button does, by its data-vpg name; each vendor-page file adds its own
const VPG_PAGES = {};     // what each tab draws
const VPG_CARDS = {};     // what each pop-up card draws, by VPG.card.kind
const VPG_ANY_DATE = { dateOn: 'ordered', from: '', to: '', dateDraft: null };

function vpgOn() { return pswOn('vendorPageNew'); }

/** Called by the portal on every load and live update: work the figures out again, then draw. */
function vpgRender() {
  if (!vpgShell()) return;
  const waiting = VP.busy ? 'Reading your orders…' : VP.err ? 'Could not read your orders: ' + VP.err : !VP.code ? 'This sign-in is not linked to a printer yet. Ask Ridhi Home & Living to link it.' : '';
  if (waiting) { $('vpgApp').innerHTML = `<div class="panel empty">${esc(waiting)}</div>`; return; }
  if (PCL.code !== VP.code) { pclLoad(VP.code); return; }   // the portal is drawn again when the copies arrive
  vpgIssuesEnsure();
  vpgSetData(vlnMine());
  VPG.updated = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  vpgDraw();
  ptImgFill(Object.values(VPG.data.products).map(p => p.picSku).filter(Boolean), false, vpgDrawIfShown);
}
const vpgShown = () => !!$('vpgPane') && !$('vpgPane').classList.contains('hide');
const vpgDrawIfShown = () => { if (vpgShown() && VPG.data) vpgDraw(); };

/** The frame the page is drawn into, made once. False where there is no page to draw on. */
function vpgShell() {
  const pane = $('vpgPane');
  if (!pane) return false;
  if ($('vpgApp')) return true;
  pane.innerHTML = '<div id="vpgApp"></div><dialog id="vpgDlg" aria-labelledby="vpgDlgTitle"></dialog><div id="vpgToast" role="status" aria-live="polite"></div>';
  $('vpgDlg').addEventListener('cancel', e => { e.preventDefault(); vpgCloseCard(); vpgDraw(); });
  return true;
}

/* The page is drawn again after each change, so the box being typed in gets its cursor back. */
function vpgDraw() {
  const old = document.activeElement, key = old && old.dataset ? old.dataset.vpgf : '', at = old && old.type !== 'date' ? old.selectionStart : null;
  const down = vpgFind('.plist') ? vpgFind('.plist').scrollTop : 0;
  $('vpgApp').innerHTML = VPG_PAGES[VPG.tab]();
  vpgDrawCard();
  document.querySelectorAll('#vpgPane [data-some]').forEach(e => { e.indeterminate = true; });
  if (vpgFind('.plist')) vpgFind('.plist').scrollTop = down;
  const again = key && [...document.querySelectorAll('#vpgPane [data-vpgf]')].find(e => e.dataset.vpgf === key);
  if (again) { again.focus({ preventScroll: true }); if (at != null && again.setSelectionRange) again.setSelectionRange(at, at); }
}
const vpgFind = selector => document.querySelector('#vpgPane ' + selector);
function vpgDrawCard() {
  const dlg = $('vpgDlg'), draw = VPG.card && VPG_CARDS[VPG.card.kind];
  if (!draw) { if (dlg.open) dlg.close(); return; }
  const y = dlg.scrollTop;
  dlg.innerHTML = draw();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = y;
}
const vpgCloseCard = () => { VPG.card = null; };

/* ---- top of the page ---- */
function vpgTopBar() {
  const orders = tab => new Set(vpgOpenLines(tab).map(l => l.order)).size;
  const tabs = [['cloth', 'Receive cloth', 'Receive', vpgDueChallans().length], ['bulk', 'Bulk orders', 'Bulk', orders('bulk')], ['shop', 'Custom orders', 'Custom', orders('shop')], ['send', 'Send', 'Send', vpgTyped().length]];
  const n = vpgFilterCount(), notes = vpgNotes(), unread = notes.filter(x => !vpgSeen().has(x.key)).length;
  return `<div class="row top"><div class="pop"><button class="tab ${VPG.pop === 'filter' || n ? 'sel' : ''}" data-vpg="pop" data-v="filter" aria-expanded="${VPG.pop === 'filter'}">Filters${n ? ` (${n})` : ''}</button>${VPG.pop === 'filter' ? vpgFilterCard() : ''}</div>
    <nav class="tabs">${tabs.map(([k, name, short, count]) => `<button class="tab ${VPG.tab === k ? 'on' : ''}" data-vpg="tab" data-v="${k}"${VPG.tab === k ? ' aria-current="page"' : ''}>${vpgBoth(name + (count ? ` (${count})` : ''), `${short}${count ? ` <b>${count}</b>` : ''}`)}</button>`).join('')}</nav>
    <div class="who push"><b>${esc(VP.name)}</b> <span>${esc(VP.code)}</span></div>
    <div class="pop"><button class="btn" data-vpg="pop" data-v="notes" aria-expanded="${VPG.pop === 'notes'}">${vpgBoth('Notifications', 'Alerts')}${unread ? ` <span class="count">${unread}</span>` : ''}</button>${VPG.pop === 'notes' ? vpgNotesMenu(notes) : ''}</div></div>${vpgLinks()}`;
}

/** Open one tab, clean: no search, box or dates left over from the last one. */
function vpgGoTo(tab) {
  Object.assign(VPG, { tab, pop: '', search: '', only: '', box: '' }, VPG_ANY_DATE);
  if (tab === 'send') vpgOpenTypedDesigns();
  if (tab === 'cloth' && VPG.clothTab === 'issues') vpgIssuesRead();
  window.scrollTo(0, 0);
}

/* ---- what every tab's buttons do ---- */
Object.assign(VPG_ACTIONS, {
  tab: vpgGoTo,
  pop: v => { VPG.pop = VPG.pop === v ? '' : v; VPG.designSearch = ''; VPG.dateDraft = null; if (VPG.pop === 'notes') vpgIssuesRead(); },
  close: vpgCloseCard,
  sort: v => { VPG.sort = v; },
  box: v => { VPG.box = VPG.box === v ? '' : v; },
  fold: v => vpgFlip(VPG.opened, v),
  card: v => vpgFlip(VPG.openCards, v),
  choose: k => vpgFlip(VPG.chosen, k),
  clearFilters: () => { Object.assign(VPG, { filters: {}, box: '', only: '' }, VPG_ANY_DATE); },
  showOrders: () => { VPG.pop = ''; if (VPG.tab === 'cloth') vpgGoTo('bulk'); if (VPG.tab === 'send') VPG.sendTab = 'goods'; },
});
const vpgFlip = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); };

/** A typed or picked value: data-vpgset="name" or "name:id". */
function vpgSetValue(key, value) {
  const at = key.indexOf(':'), name = at < 0 ? key : key.slice(0, at), id = at < 0 ? '' : key.slice(at + 1);
  if (name === 'filter') VPG.filters[id] = value;
  else if (name === 'draft') { if (value.trim()) VPG.draft[id] = value; else delete VPG.draft[id]; }
  else if (name === 'card') { VPG.card[id] = value; if (id === 'day' || id === 'order') VPG.card.pick = ''; }
  else VPG[name] = value;
}

function vpgOnClick(e) {
  const button = e.target.closest('[data-vpg]');
  if (!button || button.disabled || !VPG_ACTIONS[button.dataset.vpg]) return;
  VPG_ACTIONS[button.dataset.vpg](button.dataset.v);
  vpgDraw();
}
/* A press outside an open menu or search card closes it. */
function vpgOnOutside(e) {
  if (!vpgShown() || !VPG.data) return;
  const pop = VPG.pop && !e.target.closest('.menu,[data-vpg]'), search = vpgSearching() && !e.target.closest('.sbox,[data-vpg]');
  if (pop) VPG.pop = '';
  if (search) VPG.search = '';
  if (pop || search) vpgDraw();
}
function vpgOnKey(e) {
  if (e.key !== 'Escape' || !vpgShown() || !(VPG.pop || vpgSearching())) return;
  if (vpgSearching()) VPG.search = '';
  VPG.pop = '';
  vpgDraw();
}
if (typeof document !== 'undefined' && $('vpgPane') && $('vpgPane').addEventListener) {
  $('vpgPane').addEventListener('click', vpgOnClick);
  $('vpgPane').addEventListener('input', e => {
    const key = e.target.dataset.vpgset;
    if (key && e.target.type !== 'date' && e.target.type !== 'file') { vpgSetValue(key, e.target.value); vpgDraw(); }
  });
  $('vpgPane').addEventListener('change', e => {
    if (e.target.matches('[data-vpgphotos]')) vpgAddPhotos([...e.target.files]);
    if (e.target.dataset.vpgdate && VPG.card) VPG.card.dates[e.target.dataset.vpgdate] = e.target.value;
  });
  document.addEventListener('click', vpgOnOutside);
  document.addEventListener('keydown', vpgOnKey);
}

let vpgToastTimer = 0;
function vpgToast(text) {
  if (!$('vpgToast')) return;
  clearTimeout(vpgToastTimer);
  $('vpgToast').innerHTML = `<div>${esc(text)}</div>`;
  vpgToastTimer = setTimeout(() => { if ($('vpgToast')) $('vpgToast').innerHTML = ''; }, 8000);
}
