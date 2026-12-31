/* ================= THE GATE PAGE =================
 * Ravi, 31 Dec 2026: the guard's gate entry, for admins and whoever has "Printed fabric in" (flchl). No new right.
 * Switch gatePage (vendors/portal/page-switches.js). Draws inside #paneGate: the list of entries and the saved screen here, the
 * form in gate-page-form.js, what is asked and saved in gate-page-entry.js. No prices are shown.
 * Typed words and names from the database reach the page as text only (gatEl), never as HTML.
 * WHEN SOMETHING GOES WRONG: a list that cannot be read says so on the screen, with a Try again button. */
function gatOn() { return pswOn('gatePage'); }
/** Is the Gate page offered to this account? */
function gatMay() { return gatOn() && (!!ME.admin || ME.tabs.includes('flchl')); }

const GAT_TIME_ZONE = 'Asia/Kolkata';   // business dates are India time
const GAT_PAGE_ROWS = 50;
/* turn: moves on every change of screen, so a slow read never draws over the screen the guard has moved to. */
const GAT = { screen: 'home', turn: 0, shown: GAT_PAGE_ROWS };

/* A form half filled in stays as it is when the guard comes back to the tab. */
function gatRender() {
  if (GAT.screen !== 'form') gatShowHome();
}

/* ---- screen helpers ---- */
function gatEl(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (v === false || v == null) return;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  });
  kids.flat().forEach(kid => node.append(typeof kid === 'object' ? kid : document.createTextNode(String(kid))));
  return node;
}
/* Fixed drawings, never built from typed text. */
const GAT_ICONS = {
  fabric: '<circle cx="8" cy="12" r="5"/><circle cx="8" cy="12" r="1.5"/><path d="M8 7h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8"/>',
  printer: '<path d="M7 9V3h10v6"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
function gatIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'gat-ic');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = GAT_ICONS[name];
  return svg;
}
/** Draws one screen of the pane. wide: the list; else the phone-sized column of the form. */
function gatShow(wide, ...parts) {
  $('paneGate').classList.toggle('gat-wide', wide);
  $('paneGate').replaceChildren(...parts);
}
/** Moves to a screen and answers whether the guard is still on it later. */
function gatGo(screen) {
  GAT.screen = screen;
  const turn = ++GAT.turn;
  return () => GAT.turn === turn;
}
function gatBar(title, subtitle) {
  return gatEl('header', { class: 'gat-bar' },
    gatEl('button', { type: 'button', class: 'gat-back', 'aria-label': 'Back', onclick: gatShowHome }, gatIcon('back')),
    gatEl('div', {}, gatEl('h2', {}, title), gatEl('small', {}, subtitle)));
}
const gatNote = text => gatEl('div', { class: 'gat-none' }, text);
function gatFailed(what, error, again) {
  console.warn('[gate] ' + what, error);
  return gatEl('div', { class: 'gat-panel', role: 'alert' }, gatEl('p', { class: 'gat-msg' }, `${what} (${error.message || error})`),
    gatEl('button', { type: 'button', class: 'gat-textlink', onclick: again }, 'Try again'));
}
const gatWhen = iso => new Date(iso).toLocaleString('en-IN', { timeZone: GAT_TIME_ZONE, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const gatToday = () => new Date().toLocaleDateString('en-IN', { timeZone: GAT_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' });

/* ---- home: the three tiles and the list of entries ---- */
async function gatShowHome() {
  const isHere = gatGo('home');
  GAT.shown = GAT_PAGE_ROWS;
  const list = gatEl('div', {}, gatNote('Reading the gate list…')), waiting = gatEl('span', {});
  gatShow(true, gatNewPanel(), gatEl('section', { class: 'gat-panel' }, gatEl('div', { class: 'gat-phead' }, gatEl('h2', {}, 'Entries at the gate'), waiting), list));
  try {
    const entries = gatEntryList(await ptGet(GAT_NODE)).sort((a, b) => b.no - a.no);
    if (!isHere()) return;
    waiting.textContent = `${entries.filter(e => e.status === GAT_STATUS_OPEN).length} waiting for the store`;
    gatDrawList(list, entries);
  } catch (e) {
    if (isHere()) list.replaceChildren(gatFailed('The gate list could not be read.', e, gatShowHome));
  }
}
function gatNewPanel() {
  const tiles = Object.entries(GAT_KINDS).map(([key, kind]) => gatEl('button', { type: 'button', class: 'gat-kind', onclick: () => gatShowForm(key) },
    gatEl('span', { class: 'gat-badge ' + kind.tint }, gatIcon(kind.icon)), gatEl('b', {}, kind.title)));
  return gatEl('section', { class: 'gat-panel' }, gatEl('div', { class: 'gat-phead' }, gatEl('h2', {}, 'Goods at the gate'), gatEl('span', {}, gatToday())),
    gatEl('p', { class: 'gat-note' }, 'New entry, what has arrived?'), gatEl('div', { class: 'gat-kinds' }, tiles));
}
/* A phone shows each cell under its heading (data-h). */
function gatDrawList(box, entries) {
  if (!entries.length) return box.replaceChildren(gatNote('No entry yet'));
  const heads = ['GIE number', 'From', 'Challan', 'Gate wrote', 'Received', 'Status'];
  const rows = entries.slice(0, GAT.shown).map(e => gatEl('div', { class: 'gat-tr' }, gatEntryCells(e).map((cell, i) => gatEl('span', { 'data-h': heads[i] }, cell))));
  const more = () => { GAT.shown += GAT_PAGE_ROWS; gatDrawList(box, entries); };
  box.replaceChildren(gatEl('div', { class: 'gat-table' }, gatEl('div', { class: 'gat-tr gat-th' }, heads.map(h => gatEl('span', {}, h))), rows),
    entries.length > GAT.shown ? gatEl('button', { type: 'button', class: 'gat-textlink', onclick: more }, 'Show more') : '');
}
/* The store's count is not kept on the entry; no flag on a finished entry means it matched what the gate wrote. */
function gatReceivedText(entry) {
  if (entry.kind !== 'printer' || entry.status === GAT_STATUS_OPEN) return '–';
  return entry.flag ? 'See the flag' : gatCountText(entry.values);
}
function gatEntryCells(entry) {
  const kind = GAT_KINDS[entry.kind], values = entry.values || {}, open = entry.status === GAT_STATUS_OPEN;
  const chip = gatEl('span', { class: 'gat-chip ' + (open ? 'gat-open' : entry.flag ? 'gat-bad' : 'gat-grn') }, open ? 'Waiting' : entry.flag ? 'GIE flag' : 'Received');
  return [gatEl('b', {}, gatLabel(entry.no)), entry.kind === 'printer' ? values.printer : kind.title, values.invoice || '–',
    kind.summary(values), gatReceivedText(entry), gatEl('span', { class: 'gat-status' }, chip, entry.flag ? gatEl('small', {}, entry.flag) : '')];
}

/* ---- the saved screen ---- */
function gatShowDone(entry) {
  gatGo('done');
  const kind = GAT_KINDS[entry.kind];
  const row = (label, value) => gatEl('div', { class: 'gat-row' }, gatEl('span', {}, label), gatEl('b', {}, value));
  const typedLater = entry.kind === 'printer' ? ' The store types it on the Receiver’s page when the goods are received.' : '';
  gatShow(false,
    gatBar('GIE', 'Entry saved'),
    gatEl('div', { class: 'gat-done' },
      gatEl('div', { class: 'gat-tick' }, gatIcon('check')),
      gatEl('div', { class: 'gat-cap' }, 'Gate entry number'),
      gatEl('div', { class: 'gat-big' }, gatLabel(entry.no)),
      gatEl('p', {}, 'Write this number on the challan.' + typedLater)),
    gatEl('div', { class: 'gat-card' }, row('Goods', kind.title),
      Object.entries(entry.values).filter(([, v]) => v).map(([k, v]) => row(GAT_FIELD_LABELS[k] || k, v)),
      row('Written at', gatWhen(entry.at))),
    gatEl('div', { class: 'gat-actions' },
      gatEl('button', { type: 'button', class: 'gat-btn', onclick: () => gatShowForm(entry.kind) }, 'Add another – ' + kind.title),
      gatEl('button', { type: 'button', class: 'gat-btn gat-ghost', onclick: gatShowHome }, 'Back to home')));
}
