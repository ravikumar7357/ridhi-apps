/* ================= PRINTER'S NEW PAGE · WORDS AND SHARED PARTS =================
 * Figures, dates, tags and pictures as the design writes them, and the parts more than one tab draws: the Filters card, the date
 * box, the search card and the Notifications menu. Everything typed or read is put on the page as text (esc), never as markup.
 * Which notifications this PC has read is kept here (localStorage); a browser that blocks it shows them unread again. */
const vpgNum = n => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** '2026-12-26' as 26/12/26, any time after it kept; a dash for no date or anything that is not one (dates can be typed). */
function vpgDate(iso) {
  const d = /^\d\d(\d\d)-(\d\d)-(\d\d)( \d\d:\d\d)?$/.exec(iso || '');
  return d ? `${d[3]}/${d[2]}/${d[1]}${d[4] || ''}` : '—';
}
const vpgPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const vpgFabricOf = p => [p.fabric, p.way, p.size].filter(Boolean).join(', ');
const vpgTag = (tone, text) => `<span class="tag t-${tone}">${esc(text)}</span>`;
const vpgSelect = (key, label, list, on, cls = '') => `<select class="inp ${cls}" data-vpgset="${esc(key)}" data-vpgf="${esc(key)}" aria-label="${esc(label)}">`
  + list.map(([v, t]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(t)}</option>`).join('') + '</select>';
/* A computer shows the first text, a phone the shorter second one. */
const vpgBoth = (wide, phone) => `<span class="wide-only">${wide}</span><span class="phone-only">${phone}</span>`;
const vpgEmpty = text => `<div class="empty">${esc(text)}</div>`;
function vpgPic(p, cls = '') {
  const url = p.img || (p.picSku && ptImgOf(p.picSku));
  return url ? `<img class="pic ${cls}" src="${esc(ptImgSrc(url, 58))}" alt="" loading="lazy">` : `<span class="pic ${cls}"></span>`;
}

/** Metres and pieces are never added together. */
function vpgQtyText(lines, pick) {
  const parts = ['m', 'pcs'].map(u => [vpgSum(lines.filter(l => vpgUnit(l) === u), pick), u]).filter(([q]) => q > 0);
  return parts.length ? parts.map(([q, u]) => `${vpgNum(q)} ${u}`).join(' and ') : `0 ${lines[0] ? vpgUnit(lines[0]) : 'm'}`;
}
/** The total of challan or delivery rows ({ id, q }). */
const vpgRowsQty = rows => vpgQtyText(rows.map(x => Object.assign({}, vpgLine(x.id), { q: x.q })), x => x.q);

/* What a delivery is called: older ones, sent before this page, carry no challan number. */
const vpgSentName = entry => (entry.older ? `Older delivery ${vpgDate(entry.at)}` : entry.no);
const VPG_SENT_MARK = { way: ['amber', 'On the way'], got: ['green', 'Received'], rej: ['red', 'Rejected'], ask: ['blue', 'Extra, waiting for approval'], no: ['red', 'Extra not approved'] };
const VPG_CLOSE = '<button class="btn push noprint" data-vpg="close">Close</button>';

/* ---- the sort and show-only card ---- */
function vpgFilterCard() {
  const lines = VPG.tab === 'send' ? vpgLinesToSend() : vpgOpenLines(VPG.tab === 'shop' ? 'shop' : 'bulk');
  const choices = k => [['', VPG_FILTERS[k].all], ...[...new Set([...lines.map(VPG_FILTERS[k].of), VPG.filters[k]].filter(Boolean))].sort().map(v => [v, v])];
  return `<div class="menu wide"><h3>Sort by</h3><div class="two">${Object.entries(VPG_SORTS).map(([k, s]) => `<button class="btn ${VPG.sort === k ? 'sel' : ''}" data-vpg="sort" data-v="${k}" aria-pressed="${VPG.sort === k}">${s.name}</button>`).join('')}</div>
    <h3>Show only</h3><div class="two">${Object.keys(VPG_FILTERS).map(k => vpgSelect(`filter:${k}`, VPG_FILTERS[k].all, choices(k), VPG.filters[k] || '', 'full')).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-vpg="clearFilters">Clear filters</button><button class="btn go" data-vpg="showOrders">Show orders</button></div></div>`;
}

/* ---- the date box. Order dates look back, due dates look ahead. ---- */
const vpgMonthStart = () => `${vpgToday().slice(0, 8)}01`;
const vpgMonthEnd = () => new Date(Date.UTC(Number(vpgToday().slice(0, 4)), Number(vpgToday().slice(5, 7)), 0)).toISOString().slice(0, 10);
const VPG_DATE_QUICK = {
  ordered: [['Any date', () => ['', '']], ['Today', () => [vpgToday(), vpgToday()]], ['Yesterday', () => [vpgDayFromToday(-1), vpgDayFromToday(-1)]], ['Last 7 days', () => [vpgDayFromToday(-7), vpgToday()]], ['Last 30 days', () => [vpgDayFromToday(-30), vpgToday()]], ['This month', () => [vpgMonthStart(), vpgToday()]]],
  due: [['Any date', () => ['', '']], ['Past due', () => ['', vpgDayFromToday(-1)]], ['Today', () => [vpgToday(), vpgToday()]], ['Tomorrow', () => [vpgDayFromToday(1), vpgDayFromToday(1)]], ['Next 7 days', () => [vpgToday(), vpgDayFromToday(7)]], ['This month', () => [vpgMonthStart(), vpgMonthEnd()]]],
};
const vpgIsRange = ([from, to]) => VPG.from === from && VPG.to === to;
function vpgRangeName() {
  const quick = VPG_DATE_QUICK[VPG.dateOn].find(([, range]) => vpgIsRange(range()));
  if (quick) return quick[0];
  if (!VPG.to) return `From ${vpgDate(VPG.from)}`;
  if (!VPG.from) return `Up to ${vpgDate(VPG.to)}`;
  return VPG.from === VPG.to ? vpgDate(VPG.from) : `${vpgDate(VPG.from)} to ${vpgDate(VPG.to)}`;
}
const vpgDateLabel = () => (VPG.dateOn === 'due' && (VPG.from || VPG.to) ? `Due date: ${vpgRangeName()}` : vpgRangeName());
/* names says what the date means on this page. The orders pages offer two dates, the challan lists one. */
const VPG_ORDER_DATES = { ordered: 'Order date', due: 'Due date' };
function vpgDateBox(names) {
  const open = VPG.pop === 'dates', draft = VPG.dateDraft || { on: VPG.dateOn, from: VPG.from, to: VPG.to }, kinds = Object.entries(names);
  const field = (id, label, v) => `<label>${label}<input class="inp" type="date" id="${id}" value="${esc(v)}"></label>`;
  const heading = kinds.length === 1 ? `<h3>${kinds[0][1]}</h3>` : `<div class="switch dkind">${kinds.map(([k, name]) => `<button class="${draft.on === k ? 'on' : ''}" data-vpg="dateKind" data-v="${k}" aria-pressed="${draft.on === k}">${name}</button>`).join('')}</div>`;
  const quick = VPG_DATE_QUICK[draft.on].map(([name, range], n) => `<button class="btn ${draft.on === VPG.dateOn && vpgIsRange(range()) ? 'sel' : ''}" data-vpg="quickDate" data-v="${n}">${name}</button>`).join('');
  return `<div class="pop"><button class="btn ${VPG.from || VPG.to ? 'sel' : ''}" data-vpg="pop" data-v="dates" aria-expanded="${open}" aria-label="Date filter: ${vpgDateLabel()}"><span class="cut">${vpgDateLabel()}</span> ▾</button>${open ? `<div class="menu right dates">${heading}<div class="two">${quick}</div>
    <h3 style="margin-top:16px">Choose your own dates</h3><div class="two">${field('vpgDateFrom', 'From', draft.from)}${field('vpgDateTo', 'To', draft.to)}</div>${draft.error ? `<div class="red" role="alert">${draft.error}</div>` : ''}<button class="btn go full" style="margin-top:12px" data-vpg="showDates">Show these dates</button></div>` : ''}</div>`;
}
const vpgDateKind = () => (VPG.dateDraft && VPG.dateDraft.on) || VPG.dateOn;
/* Leave one side empty for "from this day on" or "up to this day". */
function vpgShowDates() {
  const from = $('vpgDateFrom').value, to = $('vpgDateTo').value;
  if (from && to && from > to) { VPG.dateDraft = { on: vpgDateKind(), from, to, error: 'Please choose a From date on or before the To date' }; return; }
  Object.assign(VPG, { dateOn: vpgDateKind(), from, to, dateDraft: null, pop: '' });
}
Object.assign(VPG_ACTIONS, {
  dateKind: on => { VPG.dateDraft = { on, from: $('vpgDateFrom').value, to: $('vpgDateTo').value }; },
  quickDate: n => { const on = vpgDateKind(), [from, to] = VPG_DATE_QUICK[on][n][1](); Object.assign(VPG, { dateOn: on, from, to, dateDraft: null, pop: '' }); },
  showDates: vpgShowDates,
});

/* ---- search: a card under the box says which tabs have it (Ravi, 28 Dec); the page behind stays ---- */
const vpgSearchBox = hint => `<input class="inp grow" type="search" data-vpgset="search" data-vpgf="search" placeholder="${hint}" aria-label="${hint}" value="${esc(VPG.search)}">`;
const vpgSearching = () => !!VPG.search.trim() && ['cloth', 'bulk', 'shop'].includes(VPG.tab);
const vpgSearchCardBox = () => `<div class="sbox grow">${vpgSearchBox('Search challan no, order no, SKU, fabric')}${vpgSearching() ? `<div class="scard">${vpgSearchCard()}</div>` : ''}</div>`;
const vpgOnlyNote = () => (VPG.only ? `<span class="tag t-blue">Showing only “${esc(VPG.only)}”</span><button class="link" data-vpg="clearFilters">Show everything</button>` : '');
const vpgFoundChallans = () => VPG.data.challans.filter(c => vpgMatches(vpgChallanText(c))).sort((a, b) => !!a.got - !!b.got);
/* Finished lines are found too, so the printer can see how an old order ended; open lines come first. */
const vpgFoundLines = tab => VPG.data.lines.filter(l => l.tab === tab && vpgMatches(vpgLineText(l))).sort((a, b) => !vpgPending(a) - !vpgPending(b) || VPG_SORTS[VPG.sort].by(a, b));
function vpgStageOf(l) {
  if (!vpgPending(l)) return 'completed';
  if (vpgSentByVendor(l) > vpgReceived(l)) return 'sent, on the way to Ridhi';
  if (vpgNeedsCloth(l)) return vpgChallansOf(l).some(c => !c.got) ? 'cloth on the way to you' : 'waiting for cloth';
  return vpgReceived(l) ? 'partly received by Ridhi' : 'with you, to send';
}
const vpgChallanSays = c => `${c.no}, ${c.got ? `received ${vpgDate(c.got)}` : `sent ${vpgDate(c.date)}, not yet received`}`;
const vpgLineSays = l => `${l.order}, ${vpgPending(l) ? `${vpgNum(vpgPending(l))} ${vpgUnit(l)} pending, ` : ''}${vpgStageOf(l)}`;
function vpgCardRow({ tab, title, rows, count, says, canOpen }) {
  const more = rows.length > 1 ? `, and ${rows.length - 1} more` : '';
  return `<div class="srow"><div><b>${title}${rows.length ? ` · ${count}` : ''}</b><span class="mu">${rows.length ? esc(says(rows[0])) + more : 'Nothing found'}</span></div>
    ${canOpen ? `<button class="link" data-vpg="openFound" data-v="${tab}" aria-label="Open ${title}">Open →</button>` : ''}</div>`;
}
function vpgSearchCard() {
  const challans = vpgFoundChallans();
  const orders = (tab, title) => { const rows = vpgFoundLines(tab); return vpgCardRow({ tab, title, rows, count: vpgPlural(rows.length, 'order line'), says: vpgLineSays, canOpen: rows.some(l => vpgPending(l) > 0) }); };
  return vpgCardRow({ tab: 'cloth', title: 'Receive cloth', rows: challans, count: vpgPlural(challans.length, 'challan'), says: vpgChallanSays, canOpen: challans.length > 0 }) + orders('bulk', 'Bulk orders') + orders('shop', 'Custom orders');
}
Object.assign(VPG_ACTIONS, {
  openFound: tab => {
    const only = VPG.search.trim(), received = tab === 'cloth' && vpgFoundChallans().every(c => c.got);
    vpgGoTo(tab);
    Object.assign(VPG, { only, filters: {}, clothTab: received ? 'got' : 'due' });
    vpgGroupLines(vpgShownLines(), VPG.by).forEach(g => VPG.opened.add(g.name));
  },
});

/* ---- notifications, worked out from the orders each time ---- */
const vpgNote = (title, text, when, go) => ({ title, text, when, go, key: `${title}|${text}` });
function vpgDueNotes() {
  return [['bulk', 'Bulk orders'], ['shop', 'Custom orders']].flatMap(([tab, title]) => {
    const lines = vpgOpenLines(tab), late = lines.filter(vpgIsLate).length, soon = lines.filter(vpgIsSoon).length;
    return [late && vpgNote(title, `${late} late, please send first`, 'By due date', `${tab}:late`), soon && vpgNote(title, `${soon} due in the next ${VPG_SOON_DAYS} days`, 'By due date', `${tab}:soon`)].filter(Boolean);
  });
}
const VPG_NOTE_DAYS = 14;   // older rejections and replies are history, not news
function vpgNotes() {
  const since = vpgDayFromToday(-VPG_NOTE_DAYS);
  const cloth = vpgDueChallans().map(c => vpgNote('Cloth sent to you', `${c.no}, ${vpgRowsQty(c.lines)}. Please confirm when it reaches you.`, vpgDate(c.date), 'cloth'));
  const rejected = VPG.data.sent.flatMap(s => s.lines.filter(x => x.is === 'rej' && x.on >= since)
    .map(x => vpgNote('Goods rejected', `${vpgProduct(vpgLine(x.id)).name}, ${vpgNum(x.q)} ${vpgUnit(vpgLine(x.id))}${x.why ? ', ' + x.why : ''}. Please send again.`, vpgDate(x.on), 'sent')));
  const replies = vpgIssues().filter(i => i.reply && String(i.replyAt || '').slice(0, 10) >= since)
    .map(i => vpgNote('Reply to your cloth issue', String(i.reply), vpgDate(vlnIndiaStamp(i.replyAt).slice(0, 10)), 'issues'));
  return [...vpgDueNotes(), ...cloth, ...rejected, ...replies];
}
const vpgSeenName = () => 'vpgSeen_' + VP.code;
function vpgSeen() {
  try { return new Set(JSON.parse(localStorage.getItem(vpgSeenName()) || '[]')); }
  catch (e) { console.warn('Notifications read on this PC could not be read:', e); return new Set(); }
}
function vpgMarkSeen(keys) {
  try { localStorage.setItem(vpgSeenName(), JSON.stringify([...new Set([...vpgSeen(), ...keys])].slice(-200))); }
  catch (e) { console.warn('Notifications read could not be kept on this PC:', e); }
}
function vpgNotesMenu(notes) {
  const seen = vpgSeen();
  return `<div class="menu right">${notes.map((x, i) => `<button class="opt ${seen.has(x.key) ? '' : 'unread'}" data-vpg="note" data-v="${i}"><b>${esc(x.title)}</b><span>${esc(x.text)}</span><span class="mu">${esc(x.when)}</span></button>`).join('') || vpgEmpty('Nothing new')}<button class="opt link" data-vpg="readAll">Mark all as read</button></div>`;
}
Object.assign(VPG_ACTIONS, {
  note: i => {
    const note = vpgNotes()[i]; if (!note) return;
    vpgMarkSeen([note.key]);
    const [where, box] = note.go.split(':');
    vpgGoTo(where === 'sent' ? 'send' : where === 'issues' ? 'cloth' : where);
    if (where === 'sent') VPG.sendTab = 'sent';
    if (where === 'cloth') VPG.clothTab = 'due';
    if (where === 'issues') VPG.clothTab = 'issues';
    if (box) Object.assign(VPG, { box, filters: {} });
  },
  readAll: () => vpgMarkSeen(vpgNotes().map(x => x.key)),
});
