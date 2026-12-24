/* ================= MASTER DATABASE PAGE: ONE TOOLBAR, FILTERS IN WORDS, 50 SKUs A PAGE =================
 * Ravi, 23 Dec 2026: the page tried out on the safe local copy, put on the dev branch. It is a new face on the Master database
 * table (masters/master-database.js): the views along the top, one toolbar, the filters in use as chips, and a table whose
 * headings, picture, SKU and Edit stay in view. A blank cell means the SKU has none of it (no zip, no filler).
 * The old controls stay in the page, out of sight, and still hold the filters and do the work: New SKU, Edit, Import, Change SKU,
 * ASIN and Export are the same as before, with the same checks and the same rights. The other views (fabric, cloth per piece,
 * recipes, SKU codes) keep their own toolbar and table. Bulk edit is masters/master-page-bulk.js,
 * the SKU form masters/master-page-form.js and the Presence figures masters/master-page-presence.js.
 * SWITCH, the first that answers wins:
 *   1 this PC       localStorage masterPage = '1' on, '0' off.
 *   2 everybody     config/flags.masterPage: true on, false off; read once at sign-in (core/auth.js), used from the NEXT page load.
 *   Neither: on for the test website, off on live. Off means the old screen, exactly as it was.
 * WHEN SOMETHING GOES WRONG: this file only shows. A failed read is said in the table. The switch and the hidden columns fall back
 * quietly (to the old screen, to the usual columns) with a console line. */
const MDP_PAGE_SIZE = 50;
const MDP_PICTURE_PX = 44;
const MDP_TYPING_MS = 220;
const MDP_FLAG_KEY = 'masterPageLast', MDP_HIDDEN_KEY = 'mdpHidden';
const MDP_VIEW_NAMES = { master: 'All SKUs', custom: 'Custom SKUs', fabric: 'Fabric for printing', cons: 'Cloth per piece', recipe: 'Recipes', skucode: 'SKU codes' };
const MDP_NO_BUCKET = 'No bucket';                 // the filter's word for a SKU in none of them
const MDP_LIST_VIEWS = ['master', 'custom'];
/* The old drop-down that holds each filter, its key in pmdbFilters(), and its name on this page. */
const MDP_DROPS = [['ptmBrand', 'brand', 'Brand'], ['ptmArt', 'art', 'Category'], ['ptmSub', 'sub', 'Sub category'], ['ptmCol', 'col', 'Colour'],
  ['ptmSz', 'sz', 'Size'], ['ptmCut', 'cut', 'Cutting'], ['ptmMaker', 'maker', 'Made by'], ['ptmBucket', 'bucket', 'Bucket']];
const MDP_TICKS = [
  { id: 'zip', label: 'With zip', has: r => !!r.isZip },
  { id: 'ruffle', label: 'With ruffle', has: r => !!r.isRuffle },
  { id: 'ruffleGap', label: 'Ruffle metres missing', has: r => !!r.isRuffle && !ptRuffleOf(r) },
  { id: 'piping', label: 'With piping', has: r => !!r.isPiping },
  { id: 'filler', label: 'With filler', has: r => !!r.fillerFabricRequired },
  { id: 'noAsin', label: 'No ASIN', has: r => mdpText(r.asin) === '' },
  { id: 'bucketReview', label: 'Bucket review due', has: r => mdbBucketReviewDue(r, dToday()) },
];
/* Each line of a menu presses the old button of that id, and is offered only when that button is. */
const MDP_MENUS = {
  Import: [['ptmTemplate', 'Template'], ['ptmTplShort', 'Short template'], ['ptmImport', 'Import from Excel'], ['bulk', 'Bulk edit'], ['ptmRename', 'Change SKU'],
    ['ptmCustFix', 'Custom-order SKUs'], ['ptmLookalike', 'Fill from look-alikes']],
  Amazon: [['ptmAsin', 'ASIN from Amazon'], ['ptmImgs', 'Refresh pictures']],
};
const MDP_PRINT_WORDS = { running: 'Running', cutpiece: 'Cut Piece' };
const MDP_COLUMNS = [
  { key: 'articleType', label: 'Category', text: r => mdpText(r.articleType) },
  { key: 'subtype', label: 'Sub category', text: r => mdpText(r.subtype) },
  { key: 'color', label: 'Colour / Design name', text: r => mdpText(r.color) },
  { key: 'size', label: 'Size', text: r => mdpText(r.size) },
  { key: 'fabric', label: 'Fabric', text: r => mdpText(r.fabric) },
  { key: 'consumption', label: 'Consumption', text: r => { const metres = mdbM2Txt(r.consumption); return metres && metres + ' m'; } },
  { key: 'salesBucket', label: 'Bucket', text: r => mdpText(r.salesBucket), html: r => esc(mdpText(r.salesBucket)) + (mdbBucketReviewDue(r, dToday()) ? ' <span class="mdpw-mark mdpw-warn">Review due</span>' : '') },
  { key: 'accessories', label: 'Accessories', text: r => mdpAccessories(r).map(a => a.name + ' ' + a.detail).join(', '), html: r => mdpAccessories(r).map(a => `<div${a.isWrong ? ' class="mdp-short"' : ''}><b>${esc(a.name)}</b> ${esc(a.detail)}</div>`).join('') },
  { key: 'packing', label: 'Packing', text: r => [r.packType, r.packMaterial].map(mdpText).filter(Boolean).join(' · ') },
  { key: 'presence', label: 'Presence', isUnsorted: true, text: () => '', html: r => mdpwCellHtml(r) },
  { key: 'brand', label: 'Brand', text: r => mdpText(r.brand) },
  { key: 'asin', label: 'ASIN', text: r => mdpText(r.asin) },
  { key: 'salesBucketSince', label: 'Bucket since', text: r => mdpText(r.salesBucketSince), isExtra: true },
  { key: 'packOf', label: 'Pack of', text: r => mdpText(r.packOf), isExtra: true },
  { key: 'cutting', label: 'Cutting required', text: r => (r.cuttingRequired ? 'Yes' : ''), isExtra: true },
  { key: 'manufacturer', label: 'Made by', text: r => mdpText(r.manufacturer) || 'Ridhi', isExtra: true },
  { key: 'parentAsin', label: 'Parent ASIN', text: r => mdpText(r.parentAsin), isExtra: true },
  { key: 'listingStatus', label: 'Listing status', text: r => mdpText(r.listingStatus), isExtra: true },
  { key: 'printMode', label: 'Printing', text: r => MDP_PRINT_WORDS[r.printMode] || '', isExtra: true },
  { key: 'embThreadNo', label: 'Embroidery thread no.', text: r => mdpText(r.embThreadNo), isExtra: true },
];
const MDP_USUALLY_HIDDEN = MDP_COLUMNS.filter(c => c.isExtra).map(c => c.key);
const MDP = { page: 1, sort: { key: 'sku', isDown: false }, ticks: [], hidden: null, shown: [], isWired: false, typing: 0 };

/* ---- the switch ---- */
function mdpOn() {
  try {
    const own = localStorage.getItem('masterPage'), flag = localStorage.getItem(MDP_FLAG_KEY);
    if (own === '1' || own === '0') return own === '1';
    if (flag === '1' || flag === '0') return flag === '1';
    return typeof window !== 'undefined' && !!window.__TEST_ERP && window.__TEST_ERP.mode !== 'live';
  } catch (e) { console.warn('Master Database page: this browser blocks saved settings, so the old screen stays.', e); return false; }
}
/** Keep config/flags.masterPage for the next page load: '1' on, '0' off, '' not set (the default then decides). */
function mdpSaveFlag(state) {
  try { if (state) localStorage.setItem(MDP_FLAG_KEY, state); else localStorage.removeItem(MDP_FLAG_KEY); }
  catch (e) { console.warn('Master Database page: the switch could not be kept for the next page load.', e); }
}

/* ---- what a row says ---- */
function mdpText(value) { return String(value == null ? '' : value).trim(); }
/** The zip, ruffle, piping and filler of a SKU as { name, detail, isWrong }; none of them means an empty list. */
function mdpAccessories(r) {
  const list = [];
  if (r.isZip) list.push({ name: 'Zip', detail: mdbZipQty(r) + ' × ' + (mdpText(r.chainLength) || '?') + '"' });
  if (r.isRuffle) list.push(mdpRuffle(r));
  if (r.isPiping) list.push({ name: 'Piping', detail: [(mdbM2Txt(r.pipingMeters) || '?') + ' m dori', mdpText(r.pipingFabric)].filter(Boolean).join(' · ') });
  else if (mdpText(r.pipingFabric)) list.push({ name: 'Piping fabric', detail: mdpText(r.pipingFabric) });
  if (r.fillerFabricRequired) list.push({ name: 'Filler', detail: mdpText(r.standardFillingQty) || '?' });
  return list;
}
/** The metres the cutting issue will use: the SKU's own, else its recipe's, and it says when it is the recipe's. */
function mdpRuffle(r) {
  const use = ptRuffleOf(r);
  if (!use) return { name: 'Ruffle', detail: 'no metres on the SKU or its recipe', isWrong: true };
  return { name: 'Ruffle', detail: mdbM2Txt(use.meters) + ' m · ' + use.fabric + (use.from === 'sku' ? '' : ' (' + use.from + ')') };
}

/* ---- which rows, in what order, on what page ---- */
const mdpTicked = (rows, ticks) => rows.filter(r => MDP_TICKS.every(t => !ticks.includes(t.id) || t.has(r)));
/** Blank cells go last whichever way it is sorted; size 9 comes before size 10. */
function mdpSorted(rows, { key, isDown }) {
  const text = key === 'sku' ? r => mdpText(r.sku) : MDP_COLUMNS.find(c => c.key === key).text;
  return rows.map(row => ({ row, text: text(row) })).sort((a, b) => {
    if (!a.text || !b.text) return (a.text ? 0 : 1) - (b.text ? 0 : 1);
    return a.text.localeCompare(b.text, 'en', { numeric: true, sensitivity: 'base' }) * (isDown ? -1 : 1);
  }).map(x => x.row);
}
function mdpPageOf(rows, wanted) {
  const pages = Math.max(1, Math.ceil(rows.length / MDP_PAGE_SIZE)), page = Math.min(Math.max(1, wanted), pages);
  return { page, pages, rows: rows.slice((page - 1) * MDP_PAGE_SIZE, page * MDP_PAGE_SIZE) };
}
/** The filters in use, in words: { id, label }. id is the old control to empty, or the tick to take off. */
function mdpChipsOf(filters, ticks, wordsOf) {
  const search = filters.q ? [{ id: 'ptmQ', label: 'Search: ' + filters.q }] : [];
  const drops = MDP_DROPS.filter(([, key]) => filters[key]).map(([id, , name]) => ({ id, label: name + ': ' + wordsOf(id) }));
  return search.concat(drops, MDP_TICKS.filter(t => ticks.includes(t.id)).map(t => ({ id: t.id, label: t.label })));
}

/* ---- drawing ---- */
const mdpView = () => ($('ptmView') || {}).value || 'master';
/** Draws this page and answers true when the old table is not wanted: the SKU views, with the switch on. */
function mdpRender() {
  if (!mdpOn()) return false;
  mdpWireOnce();
  const view = mdpView(), isList = MDP_LIST_VIEWS.includes(view);
  $('panePmdb').classList.add('mdp-on');
  $('panePmdb').classList.toggle('mdp-list', isList);
  $('mdpTop').classList.remove('hide');
  $('mdpBar').classList.toggle('hide', !isList);
  $('mdpList').classList.toggle('hide', !isList);
  $('mdpViews').innerHTML = Object.entries(MDP_VIEW_NAMES).map(([id, name]) => `<button type="button" data-mdpview="${id}" aria-current="${id === view ? 'page' : 'false'}">${esc(name)}</button>`).join('');
  if (!isList) return false;
  pmdbTools(view);
  const { rows, wait, error } = mdpRowsOf(view);
  if (wait || error) mdpDrawEmpty(wait || error, !!error); else mdpDrawRows(rows);
  return true;
}
/** The rows of a view, or why there are none yet. */
function mdpRowsOf(view) {
  const isCustom = view === 'custom', isBusy = isCustom ? MDBX.busy : PT.busy.mdb, error = isCustom ? MDBX.err : PT.err.mdb;
  if (isBusy) return { wait: isCustom ? 'Reading the custom SKUs…' : 'Reading the master database…' };
  if (error) return { error: 'Could not read it: ' + error + ' Press Refresh to try again.' };
  return { rows: (isCustom ? MDBX.custom : PT.mdb) || [] };
}
function mdpDrawEmpty(text, isError) {
  PT._pmdbRows = []; MDP.shown = [];
  $('ptmMsg').textContent = '';
  $('mdpCount').textContent = '';
  $('mdpChips').innerHTML = '';
  $('mdpPager').innerHTML = '';
  $('mdpTable').innerHTML = `<tbody><tr><td class="mdp-none${isError ? ' err' : ''}">${esc(text)}</td></tr></tbody>`;
}
function mdpDrawRows(all) {
  const filters = pmdbFilters();
  mdpFillDrops(all, filters);
  const rows = mdpSorted(mdpTicked(pmdbApply(all, filters), MDP.ticks), MDP.sort), paged = mdpPageOf(rows, MDP.page);
  PT._pmdbRows = rows;                      // Export takes every row that passes the filters, not just this page
  MDP.page = paged.page; MDP.shown = paged.rows;
  mdpDrawBar(filters, rows.length, all.length);
  $('mdpTable').innerHTML = mdpHeadHtml() + '<tbody>' + (paged.rows.map(mdpRowHtml).join('') || mdpNoneHtml(all.length)) + '</tbody>';
  $('mdpPager').innerHTML = mdpPagerHtml(paged, rows.length);
  $('ptmMsg').className = 'muted';
  $('ptmMsg').textContent = MDBIMG.msg || '';
  if (!mdpHidden().includes('presence')) mdpwAsk();
}
function mdpFillDrops(all, filters) {
  [['ptmBrand', 'brand', 'All brands', 'brand'], ['ptmArt', 'art', 'All articles', 'articleType'], ['ptmSub', 'sub', 'All subtypes', 'subtype'], ['ptmCol', 'col', 'All colors', 'color'],
    ['ptmSz', 'sz', 'All sizes', 'size']].forEach(([id, skip, allLabel, field]) => ptFill(id, pmdbApply(all, filters, skip).map(r => r[field]), allLabel));
}
const mdpWordsOf = id => { const el = $(id), picked = el.options && el.options[el.selectedIndex]; return picked ? picked.textContent : el.value; };
function mdpDrawBar(filters, shown, total) {
  const chips = mdpChipsOf(filters, MDP.ticks, mdpWordsOf), filterCount = chips.filter(c => c.id !== 'ptmQ').length, hiddenCount = mdpHidden().length;
  $('mdpFiltersBtn').textContent = 'Filters' + (filterCount ? ` (${filterCount})` : '');
  $('mdpColumnsBtn').textContent = 'Columns' + (hiddenCount ? ` (${hiddenCount} hidden)` : '');
  if (document.activeElement !== $('mdpQ')) $('mdpQ').value = $('ptmQ').value;
  $('mdpNew').classList.toggle('hide', !mdbCanEdit());
  $('mdpCount').textContent = `${nf(shown)} of ${nf(total)} SKUs`;
  $('mdpChips').innerHTML = chips.map(c => `<button type="button" class="mdp-chip" data-mdpoff="${esc(c.id)}" aria-label="Remove filter ${esc(c.label)}">${esc(c.label)} <span aria-hidden="true">×</span></button>`).join('')
    + (chips.length > 1 ? '<button type="button" class="ghost mdp-small" data-mdpclear>Clear all</button>' : '');
}
const mdpShownColumns = () => MDP_COLUMNS.filter(c => !mdpHidden().includes(c.key));
function mdpHeadHtml() {
  const order = key => (MDP.sort.key !== key ? 'none' : MDP.sort.isDown ? 'descending' : 'ascending');
  const arrow = key => ({ none: '', ascending: ' ↑', descending: ' ↓' }[order(key)]);
  const head = (key, label, cls) => `<th class="${cls}" aria-sort="${order(key)}"><button type="button" class="mdp-sort" data-mdpsort="${key}">${esc(label)}${arrow(key)}</button></th>`;
  return '<thead><tr><th class="mdp-pin1">Picture</th>' + head('sku', 'SKU', 'mdp-pin2') + mdpShownColumns().map(c => (c.isUnsorted ? `<th>${esc(c.label)}</th>` : head(c.key, c.label, ''))).join('') + '<th class="mdp-pinE"><span class="mdp-unseen">Edit</span></th></tr></thead>';
}
function mdpRowHtml(r) {
  const cells = mdpShownColumns().map(c => `<td>${c.html ? c.html(r) : esc(c.text(r))}</td>`).join('');
  return `<tr><td class="mdp-pin1">${ptImgSpan(r.sku, MDP_PICTURE_PX)}</td><td class="mdp-pin2"><button type="button" class="mdp-open" data-mdpedit="${esc(r.sku)}">${esc(r.sku)}</button></td>${cells}`
    + `<td class="mdp-pinE"><button type="button" class="ghost mdp-small" data-mdpedit="${esc(r.sku)}" aria-label="Edit ${esc(r.sku)}">Edit</button></td></tr>`;
}
function mdpNoneHtml(total) {
  const say = total ? 'No SKU matches. <button type="button" class="ghost mdp-small" data-mdpclear>Clear search and filters</button>' : 'There are no SKUs here yet.';
  return `<tr><td colspan="${mdpShownColumns().length + 3}" class="mdp-none">${say}</td></tr>`;
}
function mdpPagerHtml({ page, pages, rows }, total) {
  const button = (to, label, name) => `<button type="button" class="ghost mdp-small" data-mdppage="${to}" aria-label="${name}"${to < 1 || to > pages || to === page ? ' disabled' : ''}>${label}</button>`;
  const first = (page - 1) * MDP_PAGE_SIZE + 1, range = total ? `${nf(first)}–${nf(first + rows.length - 1)} of ${nf(total)}` : '';
  return `<span class="muted">${range}</span><span class="mdp-gap"></span>` + button(1, '« First', 'First page') + button(page - 1, '‹ Previous', 'Previous page')
    + `<span class="muted">Page ${nf(page)} of ${nf(pages)}</span>` + button(page + 1, 'Next ›', 'Next page') + button(pages, 'Last »', 'Last page');
}
/** The SKUs whose pictures are wanted: this page's, or nothing when the old table is the one on show. */
const mdpPictureRows = () => (mdpOn() && MDP_LIST_VIEWS.includes(mdpView()) ? MDP.shown : null);

/* ---- the columns kept hidden on this PC ---- */
function mdpHidden() {
  if (!MDP.hidden) MDP.hidden = mdpReadHidden();
  return MDP.hidden;
}
function mdpReadHidden() {
  try {
    const kept = JSON.parse(localStorage.getItem(MDP_HIDDEN_KEY) || 'null');
    return Array.isArray(kept) ? kept.filter(key => MDP_COLUMNS.some(c => c.key === key)) : MDP_USUALLY_HIDDEN;
  } catch (e) { console.warn('Master Database page: the kept columns could not be read, so the usual ones show.', e); return MDP_USUALLY_HIDDEN; }
}
function mdpHideColumns(keys) {
  MDP.hidden = keys;
  try { localStorage.setItem(MDP_HIDDEN_KEY, JSON.stringify(keys)); }
  catch (e) { console.warn('Master Database page: the columns could not be kept for next time.', e); }
}

/* ---- the frame, drawn once, so the search box is never taken away while somebody types ---- */
const mdpMenuHtml = (id, label) => `<span class="mdp-menu"><button type="button" class="ghost" id="${id}" data-mdpmenu="${label}" aria-expanded="false">${label}</button></span>`;
function mdpWireOnce() {
  if (MDP.isWired) return;
  MDP.isWired = true;
  $('mdpTop').innerHTML = `<select id="ptmBucket" class="hide" aria-hidden="true">${['', ...MDB_BUCKETS, MDP_NO_BUCKET].map(b => `<option value="${esc(b)}">${esc(b || 'All buckets')}</option>`).join('')}</select><nav id="mdpViews" class="fm-nav" aria-label="Master database views"></nav>
    <div id="mdpBar" class="card mdp-bar"><div class="toolbar">
      <input id="mdpQ" type="search" placeholder="Search SKU, colour, fabric, ASIN, platform SKU…" aria-label="Search the master database">
      ${mdpMenuHtml('mdpFiltersBtn', 'Filters')}${mdpMenuHtml('mdpColumnsBtn', 'Columns')}${mdpMenuHtml('mdpImportBtn', 'Import')}${mdpMenuHtml('mdpAmazonBtn', 'Amazon')}
      <button type="button" class="ghost" data-mdpdo="ptmExport">Download for Excel</button><button type="button" class="ghost" data-mdpdo="ptmGo">Refresh</button>
      <button type="button" id="mdpNew" data-mdpdo="ptmNew">+ New SKU</button></div>
      <div class="mdp-line"><span id="mdpCount" class="muted" role="status"></span><span id="mdpChips" class="mdp-chips"></span></div></div>`;
  $('mdpList').innerHTML = '<div class="mdp-scroll"><table id="mdpTable" class="mdp-table"></table></div><div id="mdpPager" class="mdp-pager"></div>';
  $('mdpQ').addEventListener('input', mdpSearchSoon);
  for (const id of ['mdpTop', 'mdpList']) $(id).addEventListener('click', mdpClick);
  $('mdpTop').addEventListener('change', mdpPicked);
  document.addEventListener('click', e => { if (!e.target.closest('.mdp-menu')) mdpCloseMenus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') mdpCloseMenus(); });
}
function mdpSearchSoon() {
  clearTimeout(MDP.typing);
  MDP.typing = setTimeout(() => { $('ptmQ').value = $('mdpQ').value; mdpShowFirstPage(); }, MDP_TYPING_MS);
}
const mdpShowFirstPage = () => mdpShowPage(1);
function mdpShowPage(page) {
  MDP.page = page;
  renderPmdb();
  $('mdpTable').parentElement.scrollTop = 0;
  mdbImgFill(false);
}
/* What each marked button does, by the mark it carries. */
const MDP_CLICKS = {
  mdpview: mdpSwitchView,
  mdpmenu: (name, button) => mdpToggleMenu(name, button),
  mdpdo: id => { mdpCloseMenus(); if (id === 'ptmGo') mdpwForget(); if (id === 'bulk') mdpOpenBulk(); else $(id).click(); },
  mdpoff: id => { mdpFilterOff(id); mdpShowFirstPage(); },
  mdpclear: mdpClearFilters,
  mdpusual: () => { mdpHideColumns(MDP_USUALLY_HIDDEN); renderPmdb(); mdpDrawMenu('Columns'); },
  mdpsort: key => { MDP.sort = { key, isDown: MDP.sort.key === key && !MDP.sort.isDown }; mdpShowFirstPage(); },
  mdppage: page => mdpShowPage(Number(page)),
  mdpedit: sku => (mdpView() === 'custom' ? mdbEditCustom(sku) : mdbEdit(sku)),
};
function mdpClick(e) {
  const mark = Object.keys(MDP_CLICKS).find(name => e.target.closest(`[data-${name}]`));
  if (!mark) return;
  const button = e.target.closest(`[data-${mark}]`);
  MDP_CLICKS[mark](button.dataset[mark], button);
}
function mdpSwitchView(view) {
  if (view === mdpView()) return;
  MDP.page = 1; MDP.ticks = [];
  $('ptmBucket').value = '';              // the other views have no bucket box to take it off with
  mdpCloseMenus();
  $('ptmView').value = view;
  $('ptmView').dispatchEvent(new Event('change'));      // the old drop-down's own handler reads the custom SKUs when they are first asked for
}
function mdpFilterOff(id) {
  if (MDP_TICKS.some(t => t.id === id)) MDP.ticks = MDP.ticks.filter(t => t !== id);
  else $(id).value = '';
  if (id === 'ptmQ') $('mdpQ').value = '';
}
function mdpClearFilters() {
  MDP_DROPS.map(([id]) => id).concat('ptmQ', MDP.ticks).forEach(mdpFilterOff);
  mdpShowFirstPage();
  mdpCloseMenus();
}

/* ---- the drop-down panels ---- */
function mdpCloseMenus() {
  document.querySelectorAll('.mdp-pop').forEach(pop => pop.remove());
  document.querySelectorAll('[data-mdpmenu]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function mdpToggleMenu(name, button) {
  const isOpen = button.getAttribute('aria-expanded') === 'true';
  mdpCloseMenus();
  if (isOpen) return;
  button.setAttribute('aria-expanded', 'true');
  button.insertAdjacentHTML('afterend', `<div class="mdp-pop" data-mdppop="${name}" role="group" aria-label="${name}"></div>`);
  mdpDrawMenu(name);
}
function mdpDrawMenu(name) {
  const pop = document.querySelector(`[data-mdppop="${name}"]`);
  if (pop) pop.innerHTML = name === 'Filters' ? mdpFiltersHtml() : name === 'Columns' ? mdpColumnsHtml() : mdpActionsHtml(name);
}
function mdpFiltersHtml() {
  const drops = MDP_DROPS.map(([id, , name]) => `<label class="mdp-field">${esc(name)}<select data-mdpdrop="${id}">${$(id).innerHTML}</select></label>`).join('');
  const rows = mdpRowsOf(mdpView()).rows || [];
  const ticks = MDP_TICKS.map(t => `<label class="mdp-tick"><input type="checkbox" data-mdptick="${t.id}"${MDP.ticks.includes(t.id) ? ' checked' : ''}> ${esc(t.label)} <span class="muted">${nf(rows.filter(t.has).length)}</span></label>`).join('');
  setTimeout(mdpShowPicks);                 // the copied lists do not carry what is picked, so it is set once they are drawn
  return drops + ticks + '<button type="button" class="ghost mdp-small" data-mdpclear>Clear all</button>';
}
const mdpShowPicks = () => document.querySelectorAll('[data-mdpdrop]').forEach(el => { el.value = $(el.dataset.mdpdrop).value; });
function mdpColumnsHtml() {
  return MDP_COLUMNS.map(c => `<label class="mdp-tick"><input type="checkbox" data-mdpcolumn="${c.key}"${mdpHidden().includes(c.key) ? '' : ' checked'}> ${esc(c.label)}</label>`).join('')
    + '<button type="button" class="ghost mdp-small" data-mdpusual>Usual columns</button>';
}
const mdpIsOffered = id => (id === 'bulk' ? mdpView() === 'master' && mdbCanEdit() : !!$(id) && !$(id).classList.contains('hide'));
const mdpActionsHtml = name => MDP_MENUS[name].filter(([id]) => mdpIsOffered(id)).map(([id, label]) => `<button type="button" class="ghost" data-mdpdo="${id}">${esc(label)}</button>`).join('');

function mdpPicked(e) {
  const { mdpdrop, mdptick, mdpcolumn } = e.target.dataset;
  if (mdpdrop) $(mdpdrop).value = e.target.value;
  if (mdptick) MDP.ticks = e.target.checked ? MDP.ticks.concat(mdptick) : MDP.ticks.filter(t => t !== mdptick);
  if (mdpcolumn) { mdpHideColumns(e.target.checked ? mdpHidden().filter(k => k !== mdpcolumn) : mdpHidden().concat(mdpcolumn)); return renderPmdb(); }
  mdpShowFirstPage();
  mdpDrawMenu('Filters');
  const same = document.querySelector(mdpdrop ? `[data-mdpdrop="${mdpdrop}"]` : `[data-mdptick="${mdptick}"]`);
  if (same) same.focus();                   // the panel was drawn again: the keyboard stays where it was
}
