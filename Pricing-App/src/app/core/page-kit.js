/* ================= CORE · THE PAGE KIT (3 Dec 2026) =================
 * Screens: none of its own. Every Advertising and Reimbursement page shows these the same way:
 *   pkProduct  one product: picture, title, then "ASIN B0… (copy) · SKU … (copy)", the ASIN opening amazon.com/dp/ in a new tab.
 *   pkDrawer   the details panel on the right: keyboard, Esc, focus kept inside, the Close button with no tooltip over it.
 *              Sections always in this order: What Sellora recommends and why → Act → Where it runs → Numbers → Product → History.
 *   pkWhere    "Where it runs": one row per campaign × ad group, from the entities and ad-group caches (never guessed), with
 *              the window AND the last 7 days, and the right action for each state (pkRightAction), pre-filled and editable.
 *   pkActions  one action bar: Apply to Amazon (Search Term Analysis's path: adsPost {ads:'apply', dryRun, calls}, a dry run
 *              first, a confirm listing every change; locked → the missing steps shown, never hidden) · Send to review ·
 *              Add to bulk file — each saying what it will do ("Pause 2 ads, enable 1 campaign").
 *   pkExport   the ONE Excel download: a Summary sheet, then the rows as filtered and sorted, numbers as numbers, dates as
 *              dates, no data left empty (never 0), header frozen with a filter. The writer is the bulk file's (moved here).
 *   Formats, colours (loss red · watch amber · good green · info blue · no data grey hatched, never 0), the "coming" state
 *   (greyed, "soon", a tooltip naming what it waits for, never hidden, never clickable), empty / loading / error states.
 * Built from what was there: Search Term Analysis's review list and Apply path, Inventory Guard's drawer and per-item buttons,
 * the bulk file's .xlsx writer (Listing Content's zip). Every page keeps its own model; the kit only draws and acts.
 * Main names: pkProduct, pkDrawerOpen, pkWhereRows, pkWhereHtml, pkRightAction, pkActions, pkApplyItems, pkExport, pkXlsxBook. */

/* ---------- formats: "—" for no data, never 0 ---------- */
const PK_NA = '—';
const pkEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A figure that exists: a finite number (or a numeric string). null, '', undefined, NaN → no data.
const pkHas = v => (typeof v === 'number' ? isFinite(v) : v != null && v !== '' && typeof v !== 'boolean' && isFinite(Number(v)));
const PK_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Money: no decimals from $1,000, two below. Negative with a real minus.
function pkMoney(v, sym) {
  if (!pkHas(v)) return PK_NA;
  const n = Number(v), a = Math.abs(n), s = n < 0 ? '−' : '', c = sym == null ? '$' : sym;
  return s + c + (Math.round(a * 100) / 100 >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2));
}
// A percentage given in points (23.4 → "23.4%"). Infinity (spend, no sales) → "no sales".
const pkPct = (v, d) => (v === Infinity ? 'no sales' : pkHas(v) ? Number(v).toFixed(d == null ? 1 : d) + '%' : PK_NA);
const pkInt = v => (pkHas(v) ? Math.round(Number(v)).toLocaleString('en-US') : PK_NA);
const pkUnits = v => (pkHas(v) ? pkInt(v) + ' unit' + (Math.round(Number(v)) === 1 ? '' : 's') : PK_NA);
// Days of cover: Infinity is "no sales in the window", not a huge number.
function pkDays(v) {
  if (v === Infinity) return 'no sales';
  if (!pkHas(v)) return PK_NA;
  const n = Number(v), t = n < 10 && n % 1 ? n.toFixed(1) : String(Math.round(n));
  return t + (t === '1' ? ' day' : ' days');
}
// 'YYYY-MM-DD' (or a time in ms) → "5 Dec", with the year when it is not this year (or asked for).
function pkDay(iso, year) {
  const s = typeof iso === 'number' ? new Date(iso).toISOString().slice(0, 10) : String(iso || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return PK_NA;
  const y = Number(m[1]), show = year || y !== new Date().getUTCFullYear();
  return `${Number(m[3])} ${PK_MON[Number(m[2]) - 1]}${show ? ' ' + y : ''}`;
}
// "25 Oct–23 Nov" (one year) or "25 Dec 2025–3 Jan 2026".
function pkRange(from, to) {
  if (!from && !to) return PK_NA;
  if (!from || !to) return pkDay(from || to);
  const one = String(from).slice(0, 4) === String(to).slice(0, 4);
  return `${one ? pkDay(from, false).replace(/ \d{4}$/, '') : pkDay(from, true)}–${pkDay(to, !one || String(to).slice(0, 4) !== String(new Date().getUTCFullYear()))}`;
}
// One figure by type, for a cell.
function pkFmt(t, v) {
  if (t === 'money') return pkMoney(v);
  if (t === 'pct') return pkPct(v);
  if (t === 'int') return pkInt(v);
  if (t === 'days') return pkDays(v);
  if (t === 'date') return pkDay(v);
  if (t === 'num') return pkHas(v) ? Number(v).toFixed(2) : PK_NA;
  return v == null || v === '' ? PK_NA : pkEsc(v);
}

/* ---------- colours: one meaning each ---------- */
// loss (red) · watch (amber) · good (green) · info (blue, also overstock) · na (grey hatched: no data, never 0)
const PK_TONES = ['loss', 'watch', 'good', 'info', 'na'];
const pkTone = (t, html, tip) => `<span class="pk-t pk-${PK_TONES.includes(t) ? t : 'na'}"${tip ? ` title="${pkEsc(tip)}"` : ''}>${html}</span>`;
const pkNa = why => `<span class="pk-t pk-na" title="${pkEsc(why || 'No data')}">${PK_NA}</span>`;
// A figure in a cell: "—" (hatched) when it does not exist, else formatted.
const pkCell = (t, v, why) => (pkHas(v) || v === Infinity || (t === 'date' && v) ? pkFmt(t, v) : pkNa(why));

/* ---------- "coming": greyed, "soon", says what it waits for; never hidden, never clickable ---------- */
const pkComing = (label, waits, cls) => `<button type="button" class="pk-coming${cls ? ' ' + cls : ''}" aria-disabled="true" data-pkcoming="1" title="${pkEsc('Coming: waits for ' + waits)}">${pkEsc(label)} <span class="pk-soon">soon</span></button>`;

/* ---------- a money figure's window and scope, said on its tile ---------- */
/* WINDOW AND SCOPE ON EVERY MONEY TILE (Stage 4: Search Term Analysis showed two "Money at stake" on one screen, the data
 * line's settled 30 days for both brands and the strip's 7-day chip for one brand, read as one figure). The label says which
 * days and which brands: "Money at stake · settled 25 Oct–23 Nov · both brands". settled: days whose sales are final (the
 * last one 8+ days back); calendar: the days as they are (the last ones' sales may still come in); today: as of today. */
// The window's words: ('settled', '2026-10-25', '2026-11-23') → "settled 25 Oct–23 Nov"; ('today') → "today".
function pkWinTxt(kind, from, to) {
  if (kind === 'today') return 'today';
  return [kind || '', from || to ? (from === to ? pkDay(from) : pkRange(from, to)) : ''].filter(Boolean).join(' ');   // one day: "29 Nov"
}
// settled or calendar, from a window's last day: settled when it is 8 or more days before today (every sale in).
function pkWinKind(to, today) {
  const t = String(today || (typeof sdToday === 'function' ? sdToday() : new Date().toISOString())).slice(0, 10);
  const z = String(to || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(z) || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return 'calendar';
  return (Date.parse(t + 'T00:00:00Z') - Date.parse(z + 'T00:00:00Z')) / 864e5 >= 8 ? 'settled' : 'calendar';
}
// The brands a figure covers: "both brands", or the one brand's name. b: 'ALL' (or none) | 'SP' | ['SP', 'CPC'].
function pkBrandsTxt(b) {
  const l = b == null || b === '' || b === 'ALL' ? ['SP', 'CPC'] : Array.isArray(b) ? b : [b];
  if (!l.length) return '';
  return l.length > 1 ? 'both brands' : typeof staBrandName === 'function' ? staBrandName(l[0]) : String(l[0]);
}
// The tag after a tile's label: " · settled 25 Oct–23 Nov · both brands" (a part not known is left out).
function pkScope(...parts) {
  const t = parts.filter(Boolean).join(' · ');
  return t ? `<span class="pk-scope"> · ${pkEsc(t)}</span>` : '';
}
// A window chip's own days under its name: "30 days" over "calendar 4 Nov–3 Dec" (every window chip says its real days and
// whether they are settled or calendar days). The seg holding such chips takes the class pk-dchips (two lines a chip).
const pkChipDates = (kind, from, to) => `<small class="pk-chipd">${pkEsc(pkWinTxt(kind, from, to))}</small>`;

/* ---------- "Why these differ": an i on a tile, the answer on click ---------- */
/* WHY THESE DIFFER (Stage 4): figures of the same kind on two or three pages that never match (Burning money and N-Gram's
 * Waste; the Overview's out-of-stock spend and Inventory Guard's spend at risk; the three claimable figures). An "i" on each
 * tile opens one short answer naming every figure, its page and what it counts. The answer is worked out when the i is opened
 * (fn: a function → HTML, so the figures are the ones on screen then). Inside a tile that is itself a button, the click and
 * Enter stop at the i; Esc, the × or a click elsewhere closes it, focus back on the i. */
const PK_WHY = {};
function pkWhyI(id, fn, label) {
  PK_WHY[id] = fn;
  const l = label || 'Why these differ';
  return `<span class="pk-why" role="button" tabindex="0" data-pkwhy="${pkEsc(id)}" aria-haspopup="dialog" aria-label="${pkEsc(l)}" title="${pkEsc(l)}">i</span>`;
}
// The answer as a list: rows [[where (page · tile), its figure (HTML or ''), what it counts (HTML)]], then a closing line.
function pkWhyHtml(rows, foot) {
  return `<ul class="pk-whyl">${rows.map(([w, v, t]) => `<li><b>${pkEsc(w)}</b>${v ? ` <span class="pk-whyv">${v}</span>` : ''} — ${t}</li>`).join('')}</ul>`
    + (foot ? `<p class="pk-whyf">${foot}</p>` : '');
}
function pkWhyOpen(id, at) {
  const f = PK_WHY[id], el = $('pkWhyPop');
  if (!f || !el) return false;
  let body = '';
  try { body = typeof f === 'function' ? f() : String(f); } catch (e) { body = 'Could not be worked out: ' + pkEsc((e && e.message) || e); }
  el.innerHTML = `<div class="pk-whyhd"><b id="pkWhyT">Why these differ</b><button type="button" class="pk-whyx" data-pkwhyx="1" aria-label="Close">×</button></div><div class="pk-whyb">${body}</div>`;
  el.classList.remove('hide');
  PK_WHY_AT.el = at || null;
  if (at && at.getBoundingClientRect && typeof window !== 'undefined' && window.innerWidth) {
    const r = at.getBoundingClientRect(), w = Math.min(420, window.innerWidth - 24);
    el.style.width = w + 'px';
    el.style.left = Math.max(12, Math.min(r.left - 24, window.innerWidth - w - 12)) + 'px';
    const h = el.offsetHeight || 0, below = r.bottom + 8;
    el.style.top = (below + h > window.innerHeight - 8 && r.top - 8 - h > 8 ? r.top - 8 - h : below) + 'px';
  }
  const x = el.querySelector && el.querySelector('[data-pkwhyx]');
  if (x && x.focus) x.focus();
  return true;
}
const PK_WHY_AT = { el: null };
function pkWhyClose() {
  const el = $('pkWhyPop');
  if (!el || el.classList.contains('hide')) return false;
  el.classList.add('hide');
  el.innerHTML = '';
  const at = PK_WHY_AT.el;
  PK_WHY_AT.el = null;
  if (at && at.focus) at.focus();
  return true;
}
// Capture phase, before any page's own click: an i opens its answer (the tile under it does nothing); a click outside closes.
function pkWhyGuard(e) {
  const t = e.target && e.target.closest ? e.target : null;
  if (!t) return;
  const i = t.closest('[data-pkwhy]');
  if (i) { e.preventDefault(); e.stopPropagation(); pkWhyOpen(i.dataset.pkwhy, i); return; }
  if (t.closest('[data-pkwhyx]')) { e.preventDefault(); e.stopPropagation(); pkWhyClose(); return; }
  if (!t.closest('#pkWhyPop')) pkWhyClose();
}
// Enter or Space on an i opens it; Esc closes the answer first (before a drawer under it).
function pkWhyKeys(e) {
  const t = e.target && e.target.closest ? e.target.closest('[data-pkwhy]') : null;
  if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); pkWhyOpen(t.dataset.pkwhy, t); return; }
  if (e.key === 'Escape' && pkWhyClose()) { e.preventDefault(); e.stopPropagation(); }
}

/* ---------- Stage 5: one date range across the Ads pages, filters in the address, saved views ----------
 * THE SHARED RANGE: the window the person last picked on an Ads page — Yesterday · 7 · 14 · 30 · 60 days · Last full week ·
 * 13 weeks — kept for this visit (sessionStorage), so the next Ads page opens on it when it has those days. Every page shows
 * the same seven chips with its own real days (pkRangeChips); one it cannot show is there, disabled, saying why. A chip
 * keeps the page's own attribute, so the page's click handler is the one that switches; the kit only records the pick. */
const PK_RANGES = [['y', 'Yesterday'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days'], ['60', '60 days'], ['lw', 'Last full week'], ['13w', '13 weeks']];
const PK_RANGE_KEY = 'sellora.adsRange';
const pkRangeOk = k => PK_RANGES.some(r => r[0] === k);
function pkRangeGet() { try { const v = sessionStorage.getItem(PK_RANGE_KEY); return pkRangeOk(v) ? v : ''; } catch (e) { return ''; } }
function pkRangeSet(k) { try { if (pkRangeOk(k)) sessionStorage.setItem(PK_RANGE_KEY, k); } catch (e) { /* private mode: this page only */ } }
const pkRangeName = k => (PK_RANGES.find(r => r[0] === k) || [k, k])[1];
/* A key's calendar days, to yesterday (today is still coming in): Yesterday; the last 7…60 days; the last full Sunday–Saturday
 * week; the 13 full weeks before this one. today: YYYY-MM-DD (US Pacific, sdToday) — the browser's date when there is none. */
function pkRangeDays(k, today) {
  const t = String(today || (typeof sdToday === 'function' ? sdToday() : new Date().toISOString().slice(0, 10))).slice(0, 10);
  const add = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const sun = add(t, -new Date(Date.parse(t + 'T00:00:00Z')).getUTCDay());
  if (k === 'y') return { from: add(t, -1), to: add(t, -1) };
  if (k === 'lw') return { from: add(sun, -7), to: add(sun, -1) };
  if (k === '13w') return { from: add(sun, -91), to: add(sun, -1) };
  const n = Number(k);
  return n > 0 ? { from: add(t, -n), to: add(t, -1) } : null;
}
/* A chip the page cannot show: disabled, its days under it (or soon: "coming soon"), and why in its tip. */
function pkRangeOff(k, why, soon) {
  const t = pkRangeName(k), D = pkRangeDays(k), dt = D ? pkWinTxt('calendar', D.from, D.to).replace(/^calendar /, '') : '';
  return `<button type="button" class="segbtn pk-roff" disabled aria-disabled="true" title="${pkEsc(`${t}${dt ? ' (' + dt + ')' : ''}: ${why || 'not on this page'}`)}">${pkEsc(t)}<small>${pkEsc(soon || dt || 'not on this page')}</small></button>`;
}
/* o = { cur: the key on, of: k => { attr: 'data-win="30"', from, to, kind, title } | { off: 'why', soon } }. A chip is
 * drawn for every key: on the page (its attribute, its days), coming (soon: its small text), or not on this page. */
function pkRangeChips(o) {
  return PK_RANGES.map(([k, t]) => {
    const d = o.of(k) || { off: 'not on this page' };
    if (d.off) return pkRangeOff(k, d.off, d.soon);
    const on = o.cur === k;
    return `<button type="button" class="segbtn${on ? ' on' : ''}${d.cls ? ' ' + d.cls : ''}" ${d.attr} data-pkr="${k}" aria-pressed="${on}"${d.title ? ` title="${pkEsc(d.title)}"` : ''}>${pkEsc(t)}`
      + `${d.from || d.to ? pkChipDates(d.kind || 'calendar', d.from, d.to) : d.small ? `<small>${pkEsc(d.small)}</small>` : ''}</button>`;
  }).join('');
}
/* A page opening: the shared key, when it differs from the page's own and the page has it (has(k)), is applied (set(k)).
 * Returns whether it switched. */
function pkRangeAdopt(cur, has, set) {
  const k = pkRangeGet();
  if (!k || k === cur || !has(k)) return false;
  set(k);
  return true;
}

/* FILTERS IN THE ADDRESS: "#st?brand=SP&win=7&q=runner" — the screen is the part before "?" (core/nav.js reads only that),
 * the page's filters after it, so a link opens the same view. Written with replaceState (no Back step per keystroke), only
 * while that screen is open; read once when the screen opens. */
function pkHashGet(tab) {
  try {
    const h = String(location.hash || '').slice(1), i = h.indexOf('?');
    if (i < 0 || decodeURIComponent(h.slice(0, i)) !== tab) return {};
    return Object.fromEntries(new URLSearchParams(h.slice(i + 1)));
  } catch (e) { return {}; }
}
function pkHashSet(tab, o) {
  try {
    if (typeof TAB_NOW !== 'undefined' && TAB_NOW && TAB_NOW !== tab) return;
    const q = new URLSearchParams(Object.entries(o || {}).filter(([, v]) => v != null && v !== '' && v !== false).map(([k, v]) => [k, String(v)])).toString();
    const want = '#' + tab + (q ? '?' + q : '');
    if (location.hash !== want) history.replaceState(history.state, '', location.pathname + location.search + want);
  } catch (e) { /* no address to write */ }
}

/* A page's filters held in its own inputs and lists, map = { key: element id }: read as { key: value }, and set back — only
 * the keys given (an address link), or every key with a blank for the missing ones (reset: a saved view). A list's value
 * that is not one of its choices is left alone. */
function pkFormGet(map) {
  const o = {};
  Object.entries(map).forEach(([k, id]) => { const el = $(id); if (el) o[k] = String(el.value == null ? '' : el.value); });
  return o;
}
function pkFormSet(map, o, reset) {
  Object.entries(map).forEach(([k, id]) => {
    const el = $(id);
    if (!el || !(k in (o || {}) || reset)) return;
    const v = String((o || {})[k] == null ? '' : o[k]);
    if (String(el.tagName || '').toUpperCase() === 'SELECT' && el.options && ![...el.options].some(x => x.value === v)) return;
    el.value = v;
  });
}
// The keys whose value is not the page's default (the address keeps only those).
const pkNotDef = (o, def) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== '' && v != null && v !== (def || {})[k]));

/* One page's filters, wired once: o = { form: { key: element id }, get: () → its other keys (state not in an input), set: (o,
 * reset) → applies those, def: the defaults (left out of the address), views: the id the Views control is drawn in, redraw }.
 * Returns { get, set, read: the address as the page opens (true when it held filters), write: the address and the Views
 * control, after each draw }. The page registers as a saved-views page too. */
function pkFilters(page, o) {
  const F = {
    get: () => Object.assign(pkFormGet(o.form || {}), o.get ? o.get() : {}),
    set: (s, reset) => { s = s || {}; pkFormSet(o.form || {}, s, reset); if (o.set) o.set(s, !!reset); },
    read: () => { const h = pkHashGet(page); if (!Object.keys(h).length) return false; F.set(h, false); return true; },
    write: () => {
      pkHashSet(page, pkNotDef(F.get(), o.def));
      const el = o.views ? $(o.views) : null;
      if (el) el.innerHTML = pkViewsHtml(page);
    },
  };
  pkViewPage(page, { get: F.get, set: s => { F.set(s, true); if (o.redraw) o.redraw(); } });
  return F;
}

/* Both brands' Download Excel files as one (Stage 5): the sheets of the same name put together, a Brand column first (unless
 * the sheet has one); counts and money in the totals added up, any other figure kept only when both brands agree; each
 * brand's sources and notes. */
function pkSpecMerge(specs) {
  specs = (specs || []).filter(Boolean);
  if (specs.length < 2) return specs[0] || null;
  const S0 = specs[0], names = [...new Set(specs.flatMap(s => (s.sheets || []).map(sh => sh.name)))];
  const sheets = names.map(n => {
    const parts = specs.map(s => [s, (s.sheets || []).find(sh => sh.name === n)]).filter(x => x[1]), first = parts[0][1];
    if (!first.cols) return Object.assign({}, first, { rows: parts.flatMap(([, sh]) => sh.rows || []) });
    const has = first.cols.some(c => c.h === 'Brand');
    return Object.assign({}, first, { cols: has ? first.cols : [{ h: 'Brand', t: 'text' }].concat(first.cols),
      rows: parts.flatMap(([s, sh]) => (has ? sh.rows : sh.rows.map(r => [s.brand].concat(r)))) });
  });
  const totals = (S0.totals || []).map(([l, v, t]) => {
    const all = specs.map(s => ((s.totals || []).find(x => x[0] === l) || [])[1]);
    return [l, t === 'int' || t === 'money' ? all.reduce((a, x) => a + (Number(x) || 0), 0) : all.every(x => x === v) ? v : null, t];
  });
  return Object.assign({}, S0, { brand: specs.map(s => s.brand).join(' + '), sheets, totals,
    sources: specs.flatMap(s => (s.sources || []).map(([k, v]) => [`${s.brand} · ${k}`, v])), note: specs.map(s => s.note).filter(Boolean).join(' · ') });
}

/* SAVED VIEWS: up to 10 per page in this browser (localStorage), each a name and the page's filters (the same object as the
 * address). A page registers pkViewPage(page, { get, set }): get() → its filters, set(o) → applies them and redraws. */
const PK_VIEWS_MAX = 10;
const PK_VIEW_PAGES = {};
const pkViewPage = (page, fns) => { PK_VIEW_PAGES[page] = fns; };
function pkViewsOf(page) {
  try { const v = JSON.parse(localStorage.getItem('sellora.views.' + page) || '[]'); return Array.isArray(v) ? v.filter(x => x && x.name && x.s && typeof x.s === 'object') : []; } catch (e) { return []; }
}
function pkViewsPut(page, list) { try { localStorage.setItem('sellora.views.' + page, JSON.stringify(list.slice(0, PK_VIEWS_MAX))); return true; } catch (e) { return false; } }
// Save the page's filters now under a name (the same name replaces); 'full' when ten are saved already.
function pkViewSave(page, name) {
  const P = PK_VIEW_PAGES[page];
  name = String(name || '').trim().slice(0, 40);
  if (!P || !name) return false;
  const list = pkViewsOf(page).filter(v => v.name !== name);
  if (list.length >= PK_VIEWS_MAX) return 'full';
  list.unshift({ name, s: P.get() });
  return pkViewsPut(page, list);
}
function pkViewApply(page, name) {
  const P = PK_VIEW_PAGES[page], v = pkViewsOf(page).find(x => x.name === name);
  if (!P || !v) return false;
  P.set(v.s);
  return true;
}
const pkViewDel = (page, name) => pkViewsPut(page, pkViewsOf(page).filter(v => v.name !== name));
// The control: a "Saved views" menu (apply one, or delete one) and "Save view".
function pkViewsHtml(page) {
  const list = pkViewsOf(page);
  return `<span class="pk-views"><select class="pk-viewsel" data-pkview="${pkEsc(page)}" aria-label="Saved views"><option value="">Saved views${list.length ? ` (${list.length})` : ''}</option>`
    + list.map(v => `<option value="v:${pkEsc(v.name)}">${pkEsc(v.name)}</option>`).join('')
    + (list.length ? `<optgroup label="Delete">${list.map(v => `<option value="d:${pkEsc(v.name)}">Delete “${pkEsc(v.name)}”</option>`).join('')}</optgroup>` : '')
    + `</select><button type="button" class="ghost pk-viewsave" data-pkviewsave="${pkEsc(page)}"${list.length >= PK_VIEWS_MAX ? ' disabled title="Ten views saved: delete one first"' : ' title="Keep these filters under a name, in this browser"'}>Save view</button></span>`;
}
// The control drawn again in place (after a save or a delete).
function pkViewsRedraw(page) {
  try {
    document.querySelectorAll('.pk-views').forEach(el => { const s = el.querySelector('[data-pkview]'); if (s && s.dataset.pkview === page) el.outerHTML = pkViewsHtml(page); });
  } catch (e) { /* no page to draw on */ }
}
// "Save view": a name (asked; "View 3" when nothing is typed), then the filters on screen kept under it.
function pkViewSaveAsk(page) {
  let name = `View ${pkViewsOf(page).length + 1}`;
  try { const v = window.prompt('Name this view. It keeps the filters on screen, in this browser.', name); if (v === null) return false; name = String(v).trim() || name; } catch (e) { /* no prompt: the default name */ }
  const r = pkViewSave(page, name);
  pkMsg(r === 'full' ? 'Ten views are saved on this page: delete one first.' : r ? `Saved the view “${name}”.` : 'Could not save: this browser keeps nothing here.', r !== true);
  pkViewsRedraw(page);
  return r;
}
// The menu: "v:<name>" applies a view, "d:<name>" deletes it.
function pkViewPick(page, v) {
  if (!v) return false;
  if (v.startsWith('d:')) { pkViewDel(page, v.slice(2)); pkViewsRedraw(page); pkMsg(`Deleted the view “${v.slice(2)}”.`); return true; }
  return v.startsWith('v:') ? pkViewApply(page, v.slice(2)) : false;
}
/* ---------- empty · loading · error ---------- */
const pkEmpty =(text, fix) => `<div class="pk-state pk-empty" role="status"><b>${pkEsc(text || 'Nothing here.')}</b>${fix ? `<div class="pk-fix">${fix}</div>` : ''}</div>`;
const pkLoading = text => `<div class="pk-state pk-loading" role="status" aria-busy="true"><span class="pk-spin" aria-hidden="true"></span>${pkEsc(text || 'Loading…')}</div>`;
const pkError = (text, retry) => `<div class="pk-state pk-error" role="alert"><b>Could not load.</b> ${pkEsc(text || '')}${retry ? ` <button type="button" class="sta-linkbtn" ${retry}>Try again</button>` : ''}</div>`;

/* ---------- the product ---------- */
// The picture: the one given, else Image Manager's snapshot (Product Performance loads it), else a lettered tile.
function pkImg(asin) {
  try {
    const x = typeof PX_IMG !== 'undefined' && PX_IMG ? PX_IMG[asin] : null;
    if (x && x.u) return typeof imThumb === 'function' ? imThumb(x.u) : x.u;
  } catch (e) { /* no pictures: the tile */ }
  return '';
}
const pkAsinLink = a => `<a class="pk-asin" href="https://www.amazon.com/dp/${encodeURIComponent(a)}" target="_blank" rel="noopener" title="Open on Amazon (new tab)">${pkEsc(a)}</a>`;
const pkCopy = (v, what) => `<button type="button" class="pk-copy" data-pkcopy="${pkEsc(v)}" aria-label="Copy ${pkEsc(what)} ${pkEsc(v)}" title="Copy ${pkEsc(what)}">⧉</button>`;
/**
 * The ONE way a product is shown. asin: one ASIN; sku: a SKU or a list (the first shown, "+N" after); title; img: a picture URL
 * (optional). o: { parent, small, noPic }. Missing ASIN or SKU → "—", never left out.
 */
function pkProduct(asin, sku, title, img, o) {
  o = o || {};
  const a = String(asin || '').trim().toUpperCase();
  const skus = (Array.isArray(sku) ? sku : [sku]).map(s => String(s == null ? '' : s).trim()).filter(Boolean);
  const name = String(title || '').trim() || a || skus[0] || PK_NA;
  const src = img || (a ? pkImg(a) : '');
  const pic = o.noPic ? '' : src ? `<span class="pk-pic"><img src="${pkEsc(src)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="pk-pic pk-nopic" aria-hidden="true">${pkEsc(name.charAt(0).toUpperCase())}</span>`;
  const ids = [a ? `ASIN ${pkAsinLink(a)}${pkCopy(a, 'ASIN')}` : `ASIN ${PK_NA}`,
    skus.length ? `SKU <span class="pk-sku">${pkEsc(skus[0])}</span>${pkCopy(skus[0], 'SKU')}${skus.length > 1 ? ` <small title="${pkEsc(skus.join(', '))}">+${skus.length - 1}</small>` : ''}` : `SKU ${PK_NA}`];
  if (o.parent && String(o.parent).toUpperCase() !== a) ids.push(`parent ${pkEsc(String(o.parent).toUpperCase())}`);
  return `<div class="pk-prod${o.small ? ' pk-sm' : ''}">${pic}<div class="pk-pmid"><div class="pk-ptitle" title="${pkEsc(name)}">${pkEsc(name)}</div><div class="pk-pids">${ids.join(' · ')}</div></div></div>`;
}
// A product line for text (exports, confirm lists): "B0… · SKU".
const pkProdText = (asin, sku) => [String(asin || '').toUpperCase() || PK_NA, (Array.isArray(sku) ? sku[0] : sku) || PK_NA].join(' · ');

/* ---------- the details drawer ---------- */
const PK_SECTIONS = [['why', 'What Sellora recommends and why'], ['act', 'Act'], ['where', 'Where it runs'], ['numbers', 'Numbers'], ['product', 'Product'], ['history', 'History']];
const PK = { dr: null, acts: {}, where: {}, xl: {}, conf: null, toastT: 0 };
const PK_FOCUS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
// The sections present, in the fixed order (a page leaves out what does not apply, e.g. Product on a campaign).
function pkDrawerBody(o) {
  return (o.head ? `<div class="pk-dr-lead">${o.head}</div>` : '')
    + PK_SECTIONS.filter(([k]) => o[k]).map(([k, t]) => `<section class="pk-sec pk-sec-${k}" data-pksec="${k}"><h4>${pkEsc((o.titles && o.titles[k]) || t)}</h4><div class="pk-secb" id="pkSec-${k}">${o[k]}</div></section>`).join('');
}
/**
 * Open the drawer. o: { key, title, sub (html), head (html, e.g. pkProduct), why, act, where, numbers, product, history,
 * titles: { section: own heading }, onClose }. Focus goes to Close; Esc closes; Tab stays inside; focus returns after.
 */
function pkDrawerOpen(o) {
  const was = PK.dr;
  // another recommendation in its place: the one before lets go of its bar and rows
  if (was && was.key !== (o.key || '') && was.o && typeof was.o.onClose === 'function') was.o.onClose();
  PK.dr = { o, key: o.key || '', opener: was ? was.opener : (typeof document !== 'undefined' ? document.activeElement : null) };
  $('pkDrTitle').textContent = o.title || 'Details';
  $('pkDrSub').innerHTML = o.sub || '';
  $('pkDrBody').innerHTML = pkDrawerBody(o);
  $('pkDrawer').classList.remove('hide');
  setTimeout(() => { try { $('pkDrClose').focus(); } catch (e) { /* no focus in a test */ } }, 0);
}
// Redraw one section (after a tick or a choice), keeping the rest.
function pkDrawerSet(k, html) {
  if (!PK.dr) return;
  PK.dr.o[k] = html;
  const el = $('pkSec-' + k);
  if (el) el.innerHTML = html;
}
const pkDrawerIsOpen = key => !!PK.dr && !$('pkDrawer').classList.contains('hide') && (key == null || PK.dr.key === key);
function pkDrawerClose() {
  if (!PK.dr) return;
  const d = PK.dr;
  PK.dr = null;
  $('pkDrawer').classList.add('hide');
  if (d.o && typeof d.o.onClose === 'function') d.o.onClose();
  try { if (d.opener && d.opener.focus) d.opener.focus(); } catch (e) { /* the opener was redrawn */ }
}
// Keyboard: Esc closes (the confirm first when it is open), Tab and Shift+Tab stay inside the open panel.
function pkKeys(e) {
  const conf = $('pkConf'), dr = $('pkDrawer');
  const open = conf && !conf.classList.contains('hide') ? conf : dr && !dr.classList.contains('hide') ? dr : null;
  if (!open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (open === conf) pkConfClose(); else pkDrawerClose();
    return;
  }
  if (e.key !== 'Tab') return;
  const f = [...open.querySelectorAll(PK_FOCUS)].filter(x => !x.closest || !x.closest('.hide'));
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1], at = document.activeElement;
  if (e.shiftKey && (at === first || !open.contains(at))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (at === last || !open.contains(at))) { e.preventDefault(); first.focus(); }
}

/* ---------- where it runs: one row per campaign × ad group, from the caches ---------- */
// The ten figures, each for the window and the last 7 days. Derived ones only from figures that exist.
const PK_FIGS = [['i', 'Impr.', 'int'], ['c', 'Clicks', 'int'], ['ctr', 'CTR', 'pct'], ['sp', 'Spend', 'money'], ['s', 'Ad sales', 'money'],
  ['o', 'Orders', 'int'], ['u', 'Units', 'int'], ['acos', 'ACoS', 'pct'], ['cpc', 'CPC', 'money'], ['cvr', 'CVR', 'pct']];
function pkFigs(m) {
  if (!m) return null;
  const n = k => (pkHas(m[k]) ? Number(m[k]) : null);
  const i = n('i'), c = n('c'), sp = n('sp'), s = n('s'), o = n('o'), u = n('u');
  return { i, c, sp, s, o, u, ctr: i > 0 && c != null ? c / i * 100 : null, acos: s > 0 && sp != null ? sp / s * 100 : s === 0 && sp > 0 ? Infinity : null,
    cpc: c > 0 && sp != null ? sp / c : null, cvr: c > 0 && o != null ? o / c * 100 : null };
}
// Sum figures (null stays null only when every part is null).
function pkSumFigs(list) {
  const out = {};
  ['i', 'c', 'sp', 's', 'o', 'u'].forEach(k => {
    const have = list.filter(m => m && pkHas(m[k]));
    out[k] = have.length ? have.reduce((t, m) => t + Number(m[k]), 0) : null;
  });
  return out;
}
// Amazon's states, said one way: enabled / paused / archived, '' when not read.
function pkState(v) {
  const s = String(v == null ? '' : v).toUpperCase();
  return s === 'E' || s === 'ENABLED' ? 'enabled' : s === 'P' || s === 'PAUSED' ? 'paused' : s === 'A' || s === 'ARCHIVED' ? 'archived' : '';
}
// The adGroup cache's letter for a product ad (backend adStateLetter_: A archived somewhere, c campaign paused, g ad group
// paused, a ad paused, E all enabled) → the product ad's OWN state where it can be told: under a paused campaign or ad
// group Amazon's letter does not say whether the ad itself is paused ('').
const pkAdOwn = l => (l === 'E' ? 'enabled' : l === 'a' ? 'paused' : '');
// The entities record of one brand (Search Term Analysis's cache), or null.
function pkEnt(b) {
  try { return (typeof ST !== 'undefined' && ST.ent && ST.ent.d && ST.ent.d[b]) || null; } catch (e) { return null; }
}
// The advertised-product report (adGroup cache) of one brand: Search Term Analysis's, else the Ad Console's own copy of it.
function pkAgPack(b) {
  try { if (typeof ST !== 'undefined' && ST.ag && ST.ag[b]) return ST.ag[b]; } catch (e) { /* not loaded */ }
  try { const a = typeof ADSX !== 'undefined' && ADSX.state ? ADSX.state().ag : null; return (a && a[b]) || null; } catch (e) { return null; }
}
// Last 7 days per ad group (Search Term Analysis's stRecent, summed by ad group) → Map ag → figures. Empty when not read.
function pkRecentByAg(b) {
  const m = new Map();
  try {
    const rows = (typeof ST !== 'undefined' && ST.rec && ST.rec.d && ST.rec.d[b] && ST.rec.d[b].rows) || [];
    rows.forEach(x => { const t = m.get(x.ag) || m.set(x.ag, { i: null, c: 0, sp: 0, s: 0, o: 0 }).get(x.ag); t.c += Number(x.c) || 0; t.sp += Number(x.sp) || 0; t.s += Number(x.s) || 0; t.o += Number(x.o) || 0; if (pkHas(x.i)) t.i = (t.i || 0) + Number(x.i); });
  } catch (e) { /* no 7 days */ }
  return m;
}
// The 7-day dates of stRecent (for the label), or ''.
function pkRecentSpan(b) {
  try { const p = ST.rec && ST.rec.d && ST.rec.d[b]; return p && (p.from || ST.rec.from) ? pkRange(p.from || ST.rec.from, p.to || ST.rec.to) : ''; } catch (e) { return ''; }
}
/**
 * The rows of "Where it runs". spec: { brand, asins: [...] } for a product, or { brand, cids: [...] } for campaigns, plus
 * optional stock: 'out' | 'back' | '' and paused: Set of 'ag|sku' Sellora paused for stock, and a page's own stores in place of
 * the caches (pack: its advertised-product rows, ent: its campaign / ad group record — a demo's). Each row: { cid, cn, cpSt, ag, agn,
 * agSt, sku, asin, own: { label, st }, bid, budget, w (window figures), d7 (7-day figures or null), d7Why, act (pkRightAction) }.
 * Product rows read the advertised-product report (adGroup cache, its own window); the last 7 days exist per ad group only
 * (search terms), so a product's 7 days are shown where its ad group advertises nothing else — else "—", and why.
 */
function pkWhereRows(spec) {
  const b = spec.brand, E = spec.ent || pkEnt(b), cp = (E && E.cp) || {}, agE = (E && E.ag) || {};
  const pack = spec.pack || pkAgPack(b);
  const rows = (pack && pack.rows) || [], rec = pkRecentByAg(b);
  const agAsins = new Map();
  rows.forEach(r => { const s = agAsins.get(r.ag) || agAsins.set(r.ag, new Set()).get(r.ag); s.add(String(r.a || '').toUpperCase()); });
  const base = (cid, ag) => {
    const c = cp[cid], g = agE[ag];
    return { cid, ag, cn: c ? c[0] : (pack && pack.names && pack.names[cid]) || cid, agn: g ? g[1] : (pack && pack.names && pack.names[ag]) || ag,
      cpSt: c ? pkState(c[1]) : '', agSt: g ? pkState(g[3]) : '', budget: c && pkHas(c[2]) ? Number(c[2]) : null, bid: g && pkHas(g[2]) ? { label: 'Default bid', v: Number(g[2]), t: 'money' } : null };
  };
  if (spec.asins) {
    const want = new Set(spec.asins.map(a => String(a).toUpperCase()));
    return rows.filter(r => want.has(String(r.a || '').toUpperCase())).map(r => {
      const x = base(r.cid, r.ag), solo = (agAsins.get(r.ag) || new Set()).size === 1;
      // the ad group's states from the letter when the entities record does not hold them
      if (!x.cpSt) x.cpSt = r.st === 'c' ? 'paused' : ['E', 'a', 'g'].includes(r.st) ? 'enabled' : '';
      if (!x.agSt) x.agSt = r.st === 'g' ? 'paused' : ['E', 'a'].includes(r.st) ? 'enabled' : '';
      const own = r.st === 'A' ? (x.cpSt === 'archived' || x.agSt === 'archived' ? '' : 'archived') : pkAdOwn(r.st);
      const d7 = solo ? rec.get(r.ag) || null : null;
      const row = Object.assign(x, { sku: r.sku || '', asin: String(r.a || '').toUpperCase(), letter: r.st || '', own: { label: 'Product ad', st: own },
        w: pkFigs(r), d7: pkFigs(d7), d7Why: d7 ? '' : solo ? 'No search terms in the last 7 days read for this ad group' : `The ad group advertises ${(agAsins.get(r.ag) || new Set()).size} products: the last 7 days are per ad group only` });
      row.act = pkRightAction({ cp: row.cpSt, ag: row.agSt, ad: own, letter: r.st, stock: spec.stock || '', byStock: !!(spec.paused && spec.paused.has(r.ag + '|' + r.sku)) });
      return row;
    });
  }
  // Campaigns: one row per ad group the entities record (or the ad-group cache) knows in each.
  const out = [];
  (spec.cids || []).forEach(cid => {
    const ags = new Set(Object.keys(agE).filter(g => String(agE[g][0]) === String(cid)));
    rows.filter(r => String(r.cid) === String(cid)).forEach(r => ags.add(r.ag));
    if (!ags.size) ags.add('');
    ags.forEach(ag => {
      const x = base(cid, ag), mine = rows.filter(r => r.ag === ag && String(r.cid) === String(cid));
      const w = mine.length ? pkSumFigs(mine) : null, d7 = rec.get(ag) || null;
      out.push(Object.assign(x, { sku: '', asin: '', own: { label: 'Ad group', st: x.agSt }, asins: [...new Set(mine.map(r => String(r.a || '').toUpperCase()))],
        w: pkFigs(w), d7: pkFigs(d7), d7Why: d7 ? '' : 'No search terms in the last 7 days read for this ad group',
        act: pkRightAction({ cp: x.cpSt, ag: x.agSt, ad: x.agSt, inCampaign: true }) }));
    });
  });
  return out;
}
/**
 * THE RIGHT ACTION FROM THE STATE (one row): { act, label, now, after, review, note, opts }. x: { cp, ag, ad (enabled /
 * paused / archived / ''), letter (the adGroup cache's), stock: 'out' | 'back' | '', byStock (Sellora paused it for stock),
 * inCampaign: false for a product in no campaign }. Amazon cannot enable an archived campaign: a new one is offered instead
 * (review first). opts: the actions this row may be changed to (the choice stays the person's).
 */
const PK_ACT = { none: 'No change', 'pause-ad': 'Pause product ad', 'enable-ad': 'Enable product ad', 'enable-cp': 'Enable campaign', 'pause-cp': 'Pause campaign',
  'enable-ag': 'Enable ad group', create: 'Create auto campaign' };
function pkRightAction(x) {
  const cp = x.cp || '', ag = x.ag || '', ad = x.ad || '', out = (act, now, after, o) => Object.assign({ act, label: PK_ACT[act], now, after, review: act === 'create', note: '' }, o || {});
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : 'not read');
  const nowTxt = `Campaign ${cp || 'not read'} · ad ${ad || (cp === 'paused' ? 'not read (campaign paused)' : ag === 'paused' ? 'not read (ad group paused)' : 'not read')}`;
  let r;
  if (x.inCampaign === false) r = out('create', 'In no campaign', 'In a new auto campaign (review first)');
  else if (cp === 'archived' || ag === 'archived' || ad === 'archived') r = out('create', `${cap(cp === 'archived' ? 'campaign' : ag === 'archived' ? 'ad group' : 'product ad')} archived`, 'In a new auto campaign (review first)', { note: 'Amazon cannot enable what is archived' });
  else if ((x.stock === 'out' || x.stock === 'low') && ad !== 'paused' && (cp === 'enabled' || (cp === 'paused' && ad === 'enabled'))) r = out('pause-ad', nowTxt + (x.stock === 'low' ? ' · low cover' : ' · out of stock'), 'Product ad paused');
  else if (x.stock === 'out' || x.stock === 'low') r = out('none', nowTxt + (x.stock === 'low' ? ' · low cover' : ' · out of stock'), 'Stays as it is', { note: x.stock === 'low' ? 'Low cover: nothing to enable' : 'Out of stock: nothing to enable' });
  else if (ad === 'paused' && cp === 'enabled' && ag !== 'paused') r = out('enable-ad', nowTxt, 'Product ad enabled', x.stock === 'back' && x.byStock ? { note: 'Back in stock: Sellora paused it for stock' } : {});
  else if (cp === 'paused' && ad !== 'paused') r = out('enable-cp', nowTxt, 'Campaign enabled', ad ? {} : { note: 'The ad\'s own state is not read while its campaign is paused' });
  else if (ag === 'paused' && cp === 'enabled') r = out('enable-ag', nowTxt + ' · ad group paused', 'Ad group enabled', { review: true, note: 'Review first: Apply has no ad-group call yet' });
  else r = out('none', cp === 'enabled' && ad === 'enabled' ? 'Running' : nowTxt, 'No change', { note: cp && ad ? '' : 'A state is not read: nothing changed from a guess' });
  // what this row may be switched to (never enabling what is archived, never pausing what is paused)
  const opts = ['none'];
  if (cp !== 'archived' && ag !== 'archived' && ad !== 'archived') {
    if (ad !== 'paused' && x.inCampaign !== false) opts.push('pause-ad');
    if (ad === 'paused') opts.push('enable-ad');
    if (cp === 'paused') opts.push('enable-cp');
    if (cp === 'enabled') opts.push('pause-cp');
  }
  opts.push('create');
  if (!opts.includes(r.act)) opts.push(r.act);
  r.opts = opts;
  return r;
}
/**
 * The "Where it runs" table: two lines per row (the window, then the last 7 days), the ten figures each, the states, bid,
 * budget, and — with o.id — a tick and the right action (a select, pre-filled) per row. o: { id, win: 'label', d7: 'label',
 * own: 'Product ad' | 'Keyword' | 'Target' | 'Ad group', act: false to leave the action column out }.
 */
function pkWhereHtml(rows, o) {
  o = o || {};
  if (!rows.length) return pkEmpty(o.empty || 'In no campaign that Sellora has read.', o.emptyFix || '');
  if (o.id) PK.where[o.id] = rows;
  const st = s => (s ? pkTone(s === 'enabled' ? 'good' : s === 'paused' ? 'watch' : 'loss', pkEsc(s.charAt(0).toUpperCase() + s.slice(1))) : pkNa('Not read'));
  const acts = o.id && o.act !== false;
  const figs = (m, why) => PK_FIGS.map(([k, , t]) => `<td class="num">${m ? pkCell(t, m[k], 'Not in this report') : pkNa(why)}</td>`).join('');
  const head = `<thead><tr>${acts ? '<th class="pk-ck"><span class="sr-only">Tick</span></th>' : ''}<th>Campaign · ad group</th><th>States</th><th>${pkEsc(o.bidH || 'Bid')}</th><th class="num">Budget</th><th>Period</th>`
    + PK_FIGS.map(([, h]) => `<th class="num">${h}</th>`).join('') + (acts ? '<th>Right action <small>(state now → after)</small></th>' : '') + '</tr></thead>';
  const own = (PK_REC[o.id] || {}).own || [];
  const body = rows.map((r, i) => {
    // a row the page proposes its own change for (a negative, a bid, a placement, an hour): that change, ticked with it
    if (r.fixed != null && own[r.fixed]) {
      const c = own[r.fixed];
      r.act = { act: c.act, now: c.now, after: c.after, note: c.note || '' };
      r.tick = `<input type="checkbox" data-pkown="${r.fixed}" data-pkid="${pkEsc(o.id)}"${c.on ? ' checked' : ''} aria-label="Tick ${pkEsc(c.what || '')}">`;
    }
    const a = r.act || {}, on = r.on != null ? r.on : a.act && a.act !== 'none';
    const pick = r.pick || a.act;
    // r.covered: a row one change of the page covers with the others (Dayparting's rule for every campaign ticked)
    const sel = !acts ? '' : r.fixed != null ? `<b class="pk-fixed">${pkEsc((own[r.fixed] || {}).what || '')}</b>` : r.covered ? `<b class="pk-fixed">${pkEsc(r.covered)}</b>`
      : `<select class="pk-wact" data-pkwact="${i}" data-pkid="${pkEsc(o.id)}" aria-label="Action for ${pkEsc(r.cn)}">${(a.opts || ['none']).map(k => `<option value="${k}"${k === pick ? ' selected' : ''}>${pkEsc(PK_ACT[k] || k)}</option>`).join('')}</select>`;
    if (acts && r.fixed == null && !r.covered) r.bulkNote = ['pause-ad', 'enable-ad', 'enable-ag'].includes(pick) ? 'Not in the bulk file: Amazon asks for the Ad ID, which Sellora does not hold — Apply, or review' : '';
    const lead = `${acts ? `<td class="pk-ck" rowspan="2">${r.covered ? '' : r.tick || `<input type="checkbox" data-pkwtick="${i}" data-pkid="${pkEsc(o.id)}"${on ? ' checked' : ''}${a.act === 'none' && !r.pick ? ' disabled' : ''} aria-label="Tick ${pkEsc(r.cn)}">`}</td>` : ''}`
      + `<td rowspan="2"><div class="pk-cn" title="${pkEsc(r.cn)}">${pkEsc(r.cn)}</div><small class="pk-sub">${pkEsc(r.agn || '—')}${r.sku ? ' · ' + pkEsc(r.sku) : ''}</small></td>`
      + `<td rowspan="2" class="pk-states"><small>Campaign</small> ${st(r.cpSt)}${r.level === 'cp' ? '' : `<br><small>Ad group</small> ${st(r.agSt)}`}${r.own && r.own.label !== 'Ad group' && !(r.level === 'cp' && !r.own.st) ? `<br><small>${pkEsc(r.own.label)}</small> ${st(r.own.st)}` : ''}</td>`
      + `<td rowspan="2">${r.bid ? `<small>${pkEsc(r.bid.label)}</small> ${pkFmt(r.bid.t || 'money', r.bid.v)}` : pkNa('No bid on record')}</td>`
      + `<td rowspan="2" class="num">${pkCell('money', r.budget, 'No budget on record')}${pkHas(r.used) ? `<br><small>${pkMoney(r.used)} used</small>` : ''}</td>`;
    const actCell = acts ? `<td rowspan="2" class="pk-ract">${sel}<small class="pk-nowafter">${pkEsc(a.now || '')} → <b>${pkEsc(r.pick && r.pick !== a.act ? PK_ACT[r.pick] : a.after || '')}</b></small>${a.note ? `<small class="pk-rnote">${pkEsc(a.note)}</small>` : ''}${r.bulkNote ? `<small class="pk-rnote pk-bulknote">${pkEsc(r.bulkNote)}</small>` : ''}</td>` : '';
    return `<tr class="pk-wr">${lead}<td><small>${pkEsc(o.win || 'Window')}</small></td>${figs(r.w, 'Not in the report')}${actCell}</tr>`
      + `<tr class="pk-wr7"><td><small>${pkEsc(o.d7 || 'Last 7 days')}</small></td>${figs(r.d7, r.d7Why || 'No 7-day figures')}</tr>`;
  }).join('');
  return `<div class="pk-wwrap"><table class="xl pk-where">${head}<tbody>${body}</tbody></table></div>`;
}
// The rows of a where-table that are ticked, with their chosen action (rows carrying the page's own change are counted there).
function pkWhereTicked(id) {
  return (PK.where[id] || []).map((r, i) => Object.assign({}, r, { i, pick: r.pick || (r.act && r.act.act) })).filter(r => r.fixed == null && !r.covered && (r.on != null ? r.on : r.act && r.act.act !== 'none') && r.pick && r.pick !== 'none');
}

/* ---------- one recommendation in the drawer: why, Act, Where it runs, Numbers, Product, History ---------- */
// Figure tiles: [[label, html]].
const pkFigTiles = list => `<div class="pk-figrow">${list.map(([l, v]) => `<div><small>${pkEsc(l)}</small><b>${v}</b></div>`).join('')}</div>`;
// The Numbers section: the window (one block, or a list of them: one per source when their dates differ) and the last 7 days,
// the ten figures each; a note under the window's blocks (html, e.g. that two sources cover different days); extra tiles after
// (totals, TACoS…). A block: { label (its source and dates), m (pkFigs), why (m null), na: { figure: why it is missing } }.
function pkNumbersHtml(win, d7, extra, note) {
  const block = (x, why) => `<h5 class="pk-h5">${pkEsc(x.label)}</h5>${pkFigTiles(PK_FIGS.map(([k, l, t]) => [l, x.m ? pkCell(t, x.m[k], (x.na && x.na[k]) || 'Not in this report') : pkNa(x.why || why)]))}`;
  return (Array.isArray(win) ? win : [win]).map(w => block(w, 'Not read')).join('') + (note ? `<p class="pk-nnote" role="note">${note}</p>` : '')
    + (d7 ? block(d7, d7.why || 'No 7-day figures read') : '') + (extra && extra.length ? `<h5 class="pk-h5">${pkEsc(extra.label || 'For the window')}</h5>${pkFigTiles(extra)}` : '');
}
/* ---------- a product's window from two stores, never one figure from two windows (3 Dec 2026) ----------
 * Where it runs reads Amazon's advertised-product report (impressions, clicks, spend, ad sales, orders: no units); a page's
 * daily store (PPC & Organic's) holds clicks, spend, ad sales, orders and ad units by day. The Numbers of a product say both,
 * each with its source and dates; on the same dates they are one block (the report's figures, a figure it lacks from the
 * daily store), so Numbers = Where it runs' rows added up. */
// The advertised-product report's dates (the adGroup cache): its own when it carries them, else the search-term report's read
// with it — the nightly job makes the search-term, targeting, advertised-product and placement reports over the same 30 days
// (Search Term Analysis's Campaign × Product reads them so too). A page's own pack (a demo's): only its own dates. null: unknown.
function pkAgSpan(b, pack) {
  const ok = x => (x && x.from && x.to ? { from: String(x.from).slice(0, 10), to: String(x.to).slice(0, 10) } : null);
  if (pack) return ok(pack);
  try {
    const own = pkAgPack(b);
    if (own && typeof ST !== 'undefined' && ST.ag && ST.ag[b] === own) return ok(own) || ok(ST.terms && ST.terms[b]) || ok(ST.tgts && ST.tgts[b]);
    return ok(own);
  } catch (e) { return null; }
}
const pkSameSpan = (a, z) => !!(a && z && a.from && a.to && a.from === z.from && a.to === z.to);
const pkSpanTxt = s => (s && s.from && s.to ? (s.from === s.to ? pkDay(s.from) : pkRange(s.from, s.to)) : 'its dates are not stored');
const PK_FIG_KEYS = ['i', 'c', 'sp', 's', 'o', 'u'];
// Where it runs' rows added up (the advertised-product report for what the drawer shows), or null when there is no row. A figure
// some row lacks stays "—" in the total (a CTR of every row's clicks over some rows' impressions would be wrong).
function pkWhereSum(rows) {
  if (!rows || !rows.length) return null;
  const s = pkSumFigs(rows.map(r => r.w));
  PK_FIG_KEYS.forEach(k => { if (rows.some(r => !r.w || !pkHas(r.w[k]))) s[k] = null; });
  return pkFigs(s);
}
const pkFigName = k => ((PK_FIGS.find(f => f[0] === k) || [k, k])[1]).replace(/\.$/, 'essions').toLowerCase();
/**
 * A product's window for pkNumbersHtml. rows: its Where it runs rows; span: their report's dates (pkAgSpan); day: the page's
 * daily figures { m (pkFigs, null: not read), from, to, src, what (its name on the page, e.g. "30 d"), why, na } or null. → { win: [blocks], note: html }.
 */
function pkWinBlocks(rows, span, day) {
  const rep = pkWhereSum(rows), dm = day ? day.m : null;
  const dSpan = day && day.from && day.to ? { from: String(day.from).slice(0, 10), to: String(day.to).slice(0, 10) } : null, what = day && day.what ? day.what + ' · ' : '';
  const REP = 'Amazon\'s advertised-product report (Where it runs, added up)';
  if (rep && dm && pkSameSpan(span, dSpan)) {
    const took = PK_FIG_KEYS.filter(k => !pkHas(rep[k]) && pkHas(dm[k])), m = {};
    PK_FIG_KEYS.forEach(k => { m[k] = pkHas(rep[k]) ? rep[k] : dm[k]; });
    return { win: [{ label: `Ads · ${what}${pkSpanTxt(span)} · ${REP}${took.length ? ` · ${took.map(pkFigName).join(', ')} from ${day.src} (the same days)` : ''}`, m: pkFigs(m), na: { u: 'Neither store holds ad units for these days' } }], note: '' };
  }
  const win = [];
  if (rep) win.push({ label: `Ads · ${pkSpanTxt(span)} · ${REP}`, m: rep, na: { u: 'The advertised-product report holds no units' } });
  if (day) win.push({ label: `Ads · ${what}${pkSpanTxt(dSpan)} · ${day.src}`, m: dm, why: day.why || 'Not read', na: day.na });
  if (!win.length) win.push({ label: 'Ads · the window', m: null, why: 'Not read' });
  const note = rep && dm ? (span && dSpan ? `<b>Different dates:</b> the report covers ${pkEsc(pkSpanTxt(span))}, ${pkEsc(day.src)} ${pkEsc(pkSpanTxt(dSpan))}`
    : `<b>Dates not matched:</b> ${span ? `the report covers ${pkEsc(pkSpanTxt(span))}` : 'the report\'s dates are not stored with it'}, ${pkEsc(day.src)} ${dSpan ? 'cover ' + pkEsc(pkSpanTxt(dSpan)) : 'have no dates'}`)
    + ' — each block keeps its own days; no figure adds the two.'
    : !rep ? `No row of Amazon's advertised-product report for it (Where it runs) — impressions come only from that report${rows ? '' : ', which is not loaded on this screen (Search Term Analysis loads it)'}.` : '';
  return { win, note };
}
// History: the review list's changes that match f (PPC History reads the same list), newest first.
function pkHistoryHtml(f, emptyText) {
  let items = [];
  try { items = (typeof ST_RL !== 'undefined' && ST_RL.items ? ST_RL.items : []).filter(f).sort((a, z) => (z.at || 0) - (a.at || 0)); } catch (e) { items = []; }
  const when = t => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  return (items.length ? `<ul class="pk-hist">${items.slice(0, 12).map(x => `<li><b>${pkEsc(x.what || x.kind)}</b> · ${pkEsc(x.status || '')}<small>${pkEsc(x.by || '')} · ${when(x.at)}${x.appliedAt ? ' · applied ' + when(x.appliedAt) : ''}</small></li>`).join('')}</ul>${items.length > 12 ? `<p class="pk-dim">${items.length - 12} more in PPC History.</p>` : ''}`
    : `<p class="pk-dim">${pkEsc(emptyText || 'No change by Sellora yet.')}</p>`) + '<p><button type="button" class="sta-linkbtn" data-pkgo="ppch">Open PPC History →</button></p>';
}
// The ASINs some campaigns advertise (the adGroup cache), each with its spend and ad sales there in the window and, from
// PPC & Organic's daily figures when they are loaded, the product's last 7 days (all its campaigns).
function pkAdvertised(b, cids, pack) {
  const rows = ((pack || pkAgPack(b) || {}).rows || []).filter(r => cids.includes(String(r.cid)));
  const by = new Map();
  rows.forEach(r => { const a = String(r.a || '').toUpperCase(); const x = by.get(a) || by.set(a, { asin: a, skus: new Set(), sp: 0, s: 0 }).get(a); if (r.sku) x.skus.add(r.sku); x.sp += Number(r.sp) || 0; x.s += Number(r.s) || 0; });
  return [...by.values()].map(x => Object.assign(x, { skus: [...x.skus], d7: pkProduct7(x.asin) })).sort((p, q) => q.sp - p.sp);
}
// A product's last 7 complete days from PPC & Organic's daily store (WDAY): { sp, s, u, rev } or null when not loaded.
function pkProduct7(a) {
  try {
    const r = typeof WDAY !== 'undefined' && WDAY && WDAY.rows ? WDAY.rows[a] : null;
    if (!r || !r.days) return null;
    const today = typeof sdToday === 'function' ? sdToday() : new Date().toISOString().slice(0, 10);
    const out = { sp: 0, s: 0, u: 0, rev: 0, n: 0 };
    for (let k = 1; k <= 7; k++) { const d = new Date(Date.parse(today + 'T00:00:00Z') - k * 864e5).toISOString().slice(0, 10), x = r.days[d]; if (x) { out.n++; out.sp += Number(x.spend) || 0; out.s += Number(x.adSales) || 0; out.u += Number(x.u) || 0; out.rev += Number(x.rev) || 0; } }
    return out.n ? out : null;
  } catch (e) { return null; }
}
function pkAdvertisedHtml(b, cids, winLabel, pack) {
  const list = pkAdvertised(b, cids, pack);
  if (!list.length) return pkEmpty('No advertised product read for this campaign.', 'The products come from the advertised-product report (Search Term Analysis loads it).');
  return `<table class="xl pk-adv"><thead><tr><th>Advertised ASIN</th><th class="num">Spend <small>${pkEsc(winLabel || 'window')}</small></th><th class="num">Ad sales <small>${pkEsc(winLabel || 'window')}</small></th><th class="num">Spend <small>7 d, all its campaigns</small></th><th class="num">Ad sales <small>7 d</small></th></tr></thead><tbody>`
    + list.map(x => `<tr><td>${pkProduct(x.asin, x.skus, typeof staTitle === 'function' ? staTitle(x.asin) : '', '', { small: true })}</td><td class="num">${pkMoney(x.sp)}</td><td class="num">${pkMoney(x.s)}</td>`
      + `<td class="num">${x.d7 ? pkMoney(x.d7.sp) : pkNa('PPC & Organic\'s daily figures are not loaded on this screen')}</td><td class="num">${x.d7 ? pkMoney(x.d7.s) : pkNa('PPC & Organic\'s daily figures are not loaded on this screen')}</td></tr>`).join('') + '</tbody></table>';
}
/**
 * Open one recommendation in the drawer, with its own action bar. o: { key, brand, title, sub, head, why (html), reason (the
 * page, for the review items), own: [changes the page proposes, each { act, what, where, now, after, item, on, bulkSkip,
 * noCall }], where: { asins | cids, stock, paused } or rows: [where-rows, a row's fixed: index of its own change], win, d7,
 * advertised: [cids] (campaign pages), numbers, product, history, demo: () => bool, apply / review / bulk (own handlers,
 * else the shared ones on each change's item), done (redraw the page) }.
 */
const PK_REC = {};
function pkRecOpen(o) {
  const id = 'dr:' + o.key;
  PK_REC[id] = { o, own: (o.own || []).map(c => Object.assign({}, c, { on: c.on !== false })) };
  const rows = o.rows || (o.where ? pkWhereRows(Object.assign({ brand: o.brand }, o.where)) : []);
  const list = () => PK_REC[id].own.filter(c => c.on).concat(pkWhereChanges(id, o.brand, { reason: o.reason || 'details', why: o.whyText || '', stock: o.itemStock }));
  // after a button: the page redraws, and the drawer opens again on what is now true (a change sent is not offered twice)
  const done = o.done || o.reopen ? w => { if (o.done) o.done(w); try { if (o.reopen && pkDrawerIsOpen(o.key)) o.reopen(); } catch (e) { /* the page redraws it */ } } : null;
  pkActions({ id, list, demo: o.demo, done, warn: o.warn,
    apply: o.apply || ((l, dry) => pkApplyItems(l.map(c => c.item).filter(Boolean), dry)),
    review: o.review || (l => pkReviewItems(l.map(c => c.item).filter(Boolean))),
    bulk: o.bulk || (l => pkBulkItems(l.map(c => c.item).filter(Boolean), o.reason)),
    changed: () => pkDrawerSet('act', pkRecActHtml(id)) });
  // rows read from the advertised-product report: its window's dates on each row's first line
  const win = o.where && o.win && !o.winDated ? `${o.win} · ${pkSpanTxt(pkAgSpan(o.brand, o.where.pack))}` : o.win;
  const where = pkWhereHtml(rows, { id, win, d7: o.d7, bidH: o.bidH, empty: o.whereEmpty }) + (o.advertised ? `<h5 class="pk-h5">Advertised ASINs</h5>${pkAdvertisedHtml(o.brand, o.advertised, o.winShort, o.where && o.where.pack)}` : '');
  pkDrawerOpen({ key: o.key, title: o.title, sub: o.sub, head: o.head, why: o.why, act: pkRecActHtml(id), where, numbers: o.numbers, product: o.product, history: o.history,
    titles: o.titles, onClose: () => { delete PK_REC[id]; delete PK.acts[id]; delete PK.where[id]; } });
  return id;
}
// The Act section: the page's own proposals (ticks), then the action bar over them and the ticked rows below.
function pkRecActHtml(id) {
  const R = PK_REC[id];
  if (!R) return '';
  const own = R.own.map((c, i) => `<li><label><input type="checkbox" data-pkown="${i}" data-pkid="${pkEsc(id)}"${c.on ? ' checked' : ''}> <b>${pkEsc(c.what || PK_ACT[c.act] || c.act)}</b></label>`
    + `${c.where ? ` <small class="pk-dim">${pkEsc(c.where)}</small>` : ''}<small class="pk-nowafter">${pkEsc(c.now || '')}${c.now || c.after ? ' → ' : ''}<b>${pkEsc(c.after || '')}</b></small>`
    + `${c.note ? `<small class="pk-rnote">${pkEsc(c.note)}</small>` : ''}${c.bulkSkip ? `<small class="pk-rnote">Not in the bulk file: ${pkEsc(c.bulkSkip)}</small>` : ''}</li>`).join('');
  const rows = (PK.where[id] || []).filter(r => r.fixed == null && !r.covered && r.act && (r.act.opts || []).length > 1);
  return (own ? `<ul class="pk-own">${own}</ul>` : '') + (rows.length ? `<p class="pk-dim pk-rowsnote">${own ? 'Also: ' : ''}tick rows in Where it runs below to change their state there.</p>` : '') + pkActionsHtml(id);
}

/* ---------- the action bar: Apply to Amazon · Send to review · Add to bulk file ---------- */
// What a list of changes will do: "Pause 2 ads, enable 1 campaign". Each change has act (or kind).
const PK_VERB = { 'pause-ad': ['pause', 'ad'], 'enable-ad': ['enable', 'ad'], 'pause-cp': ['pause', 'campaign'], 'enable-cp': ['enable', 'campaign'],
  'enable-ag': ['enable', 'ad group'], create: ['create', 'campaign'], 'bid-up': ['raise', 'bid'], 'bid-down': ['lower', 'bid'], bid: ['change', 'bid'],
  neg: ['add', 'negative'], word: ['add', 'negative phrase'], pause: ['pause', 'keyword or target'], exact: ['add', 'exact keyword'], asinT: ['target', 'ASIN'],
  iso: ['split', 'search term'], plc: ['change', 'placement modifier'], dp: ['set', 'hour schedule'] };
function pkVerb(list) {
  const n = new Map();
  (list || []).forEach(x => { const k = x.act || x.kind; n.set(k, (n.get(k) || 0) + 1); });
  const parts = [...n].map(([k, c]) => {
    const v = PK_VERB[k];
    if (!v) return `${c} change${c === 1 ? '' : 's'}`;
    const noun = c === 1 ? v[1] : v[1] === 'keyword or target' ? 'keywords or targets' : v[1].replace(/(y)$/, 'ie') + 's';
    return `${v[0]} ${c} ${noun}`;
  });
  const t = parts.join(', ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Nothing ticked';
}
// What Apply still waits for (Search Term Analysis's steps), or [] when Apply is open.
function pkLocked() {
  try { return typeof staApplySteps === 'function' ? staApplySteps().filter(s => !s.ok) : [{ s: 'the Apply path', t: 'The Apply path', who: 'Sellora' }]; } catch (e) { return [{ s: 'the Apply path', t: 'The Apply path', who: 'Sellora' }]; }
}
/**
 * One action bar. spec: { id, list: () => changes (each { act, what, where, now, after, bulkSkip? }), apply(list, dry) →
 * { msg, results: [{ ok, what, would, error }] }, review(list) → msg, bulk(list) → msg, demo: () => bool, size: 'sm' }.
 * Registered by id; the buttons are wired once, here. Locked Apply stays on screen with what it waits for.
 */
function pkActions(spec) {
  PK.acts[spec.id] = spec;
  return pkActionsHtml(spec.id);
}
function pkActionsHtml(id) {
  const s = PK.acts[id];
  if (!s) return '';
  const list = s.list() || [], locked = pkLocked(), n = list.length, dis = n ? '' : ' disabled', sm = s.size === 'sm' ? ' sm' : '';
  const noBulk = list.filter(x => x.bulkSkip).length;
  return `<div class="pk-acts${sm ? ' pk-acts-sm' : ''}" data-pkacts="${pkEsc(id)}" role="group" aria-label="Actions">`
    + `<span class="pk-btns">${locked.length
      ? `<button type="button" class="pk-apply${sm}" data-pkact="apply" data-pkid="${pkEsc(id)}" disabled>🔒 Apply to Amazon</button>`
      : `<button type="button" class="pk-apply${sm}" data-pkact="apply" data-pkid="${pkEsc(id)}"${dis}>Apply to Amazon</button>`}`
    + `<button type="button" class="ghost${sm}" data-pkact="review" data-pkid="${pkEsc(id)}"${dis}>Send to review</button>`
    + `<button type="button" class="ghost${sm}" data-pkact="bulk" data-pkid="${pkEsc(id)}"${n && noBulk < n ? '' : ' disabled'}${noBulk ? ` title="${pkEsc(noBulk + ' of these cannot go in the bulk file: ' + (list.find(x => x.bulkSkip) || {}).bulkSkip)}"` : ''}>Add to bulk file</button></span>`
    + `<small class="pk-what">${n ? pkEsc(pkVerb(list)) : 'Nothing ticked'}${noBulk && noBulk < n ? ` · ${noBulk} not in the bulk file` : ''}</small>`
    + (!locked.length ? '' : s.compact ? `<small class="pk-locked" title="${pkEsc('Waiting for: ' + locked.map(x => x.t + ' — ' + x.who).join('; '))}">🔒 Apply locked: waiting for ${pkEsc(locked[0].s)}${locked.length > 1 ? ` and ${locked.length - 1} more step${locked.length > 2 ? 's' : ''}` : ''}</small>`
      : `<small class="pk-locked">Apply is locked — waiting for: ${locked.map(x => `${pkEsc(x.s)} (${pkEsc(x.who)})`).join(', ')}</small>`)
    + '</div>';
}
// Redraw every bar of one id on screen (after a tick).
function pkActionsRefresh(id) {
  try { document.querySelectorAll(`[data-pkacts="${id}"]`).forEach(el => { el.outerHTML = pkActionsHtml(id); }); } catch (e) { /* tests */ }
}
// A message for the person: in the drawer when it is open, and in the line at the bottom of the screen.
function pkMsg(text, bad) {
  const t = $('pkToast');
  t.innerHTML = `<span>${pkEsc(text)}</span><button type="button" class="sta-linkbtn" data-pktoastx="1">OK</button>`;
  t.classList.toggle('pk-bad', !!bad);
  t.classList.remove('hide');
  clearTimeout(PK.toastT);
  PK.toastT = setTimeout(() => t.classList.add('hide'), 12000);
  if (PK.dr) { const el = $('pkDrMsg'); if (el) el.textContent = text; }
  return text;
}
// Run one button of a bar.
async function pkRun(id, what) {
  const s = PK.acts[id];
  if (!s) return '';
  if (s.demo && s.demo()) return pkMsg(`${what === 'apply' ? 'Apply to Amazon' : what === 'review' ? 'Send to review' : 'The bulk file'} is off while the demo is on.`, true);
  const list = s.list() || [];
  if (!list.length) return pkMsg('Nothing ticked.', true);
  if (what === 'apply') return pkConfOpen(id, list);
  try {
    const msg = what === 'review' ? await s.review(list) : await s.bulk(list.filter(x => !x.bulkSkip));
    if (s.done) s.done(what);
    return pkMsg(msg || 'Done.', /could not|fail|not /i.test(msg || ''));
  } catch (e) { return pkMsg('Could not ' + (what === 'review' ? 'send to review' : 'write the bulk file') + ': ' + (e.message || e), true); }
}
// The confirm: every change listed (product or campaign, now → after), a dry run first, then Apply for real.
function pkConfOpen(id, list) {
  const locked = pkLocked();
  if (locked.length) return pkMsg('Apply is locked — waiting for: ' + locked.map(x => x.s).join(', '), true);
  PK.conf = { id, list, dry: null, busy: false };
  $('pkConfTitle').textContent = `Apply to Amazon — ${pkVerb(list)}`;
  const warn = PK.acts[id] && PK.acts[id].warn ? PK.acts[id].warn(list) : '';
  $('pkConfBody').innerHTML = (warn ? `<div class="sta-tgtwarn pk-warn">${warn}</div>` : '') + `<table class="xl pk-conflist"><thead><tr><th>Change</th><th>Where</th><th>Now → after</th><th>Dry run</th></tr></thead><tbody>${list.map((x, i) =>
    `<tr><td>${pkEsc(x.what || PK_ACT[x.act] || x.act)}</td><td>${pkEsc(x.where || '')}</td><td><small>${pkEsc(x.now || '')} → <b>${pkEsc(x.after || '')}</b></small></td><td id="pkConfR${i}" class="pk-dim">not run</td></tr>`).join('')}</tbody></table>`;
  $('pkConfNote').textContent = 'Dry run first: Amazon is asked, nothing changes. Then Apply for real — each change keeps an undo in the review list.';
  $('pkConfReal').disabled = true;
  $('pkConfDry').disabled = false;
  $('pkConf').classList.remove('hide');
  setTimeout(() => { try { $('pkConfDry').focus(); } catch (e) { /* tests */ } }, 0);
  return '';
}
function pkConfClose() {
  PK.conf = null;
  $('pkConf').classList.add('hide');
}
async function pkConfGo(dry) {
  const C = PK.conf;
  if (!C || C.busy) return null;
  const s = PK.acts[C.id];
  C.busy = true;
  $('pkConfDry').disabled = $('pkConfReal').disabled = true;
  $('pkConfNote').textContent = dry ? 'Asking Amazon (dry run)…' : 'Applying at Amazon…';
  let res;
  try { res = await s.apply(C.list, dry); } catch (e) { res = { msg: 'Could not apply: ' + (e.message || e), results: [] }; }
  C.busy = false;
  // each answer on its own change (a change whose ids are not on record has no call, and says so)
  const seen = new Set();
  (res.results || []).forEach((r, k) => {
    const i = r.it ? C.list.findIndex(ch => ch.item && ch.item.id === r.it.id) : k;
    if (i < 0) return;
    seen.add(i);
    const el = $('pkConfR' + i);
    if (el) el.innerHTML = r.ok ? pkTone('good', pkEsc(dry ? 'would apply' : 'applied')) : pkTone('loss', pkEsc(r.error || 'failed'));
  });
  C.list.forEach((ch, i) => { const el = $('pkConfR' + i); if (!seen.has(i) && el) el.innerHTML = pkTone('na', 'no call: ' + pkEsc(ch.noCall || 'its ids are not on record')); });
  if (dry) {
    C.dry = res;
    const okN = (res.results || []).filter(r => r.ok).length;
    $('pkConfNote').textContent = res.msg || '';
    $('pkConfReal').disabled = !okN;
    $('pkConfDry').disabled = false;
  } else {
    pkConfClose();
    if (s.done) s.done('apply');
    pkMsg(res.msg || 'Done.', !(res.results || []).some(r => r.ok));
  }
  return res;
}
/**
 * Apply review items at Amazon — the path every page shares (moved from Inventory Guard, which took it from Search Term
 * Analysis): locked → nothing sent, the missing steps said; else each item is saved approved by this person, then
 * applying → applied (or approved after a dry run, or failed with Amazon's answer), every move a trail step and an undo kept.
 * items: review items (kinds staApiCall knows; 'plc' folded per campaign). dry: ask Amazon only.
 */
async function pkApplyItems(items, dry) {
  await staApplyCfg();
  if (!staApplyOn()) return { msg: 'Apply is not switched on yet — ' + staApplyWhy(), results: [] };
  const me = String(ME.email || ''), ready = [], calls = [];
  for (const it of items) {
    const call = it.kind === 'plc' ? true : staApiCall(it);
    if (!call) continue;
    Object.assign(it, { status: 'approved', approvedBy: me, approvedAt: Date.now() });
    it.trail = (it.trail || []).concat([ppchEvent('approved')]);
    await staRlSave(it);
    ready.push(it);
    if (call !== true) calls.push({ ids: [it.id], brand: it.brand, call });
  }
  staApiPlcFold(ready).forEach(p => calls.push(p));
  if (!calls.length) return { msg: 'Nothing to apply: the ids these changes need are not in Amazon\'s record yet.', results: [] };
  const real = !dry && !ADS_CFG.dryRun;
  for (const it of ready) await staRlMove(it, ['approved'], { status: 'applying', applyBy: me, applyAt: Date.now() });
  let ans;
  try { ans = await adsPost({ ads: 'apply', dryRun: !real, calls: calls.map(c => ({ ids: c.ids, brand: c.brand, call: c.call })) }); } catch (e) { ans = { ok: false, error: e.message || String(e) }; }
  const got = (ans && ans.results) || [], results = [];
  for (const c of calls) {
    const r = got.find(y => y.ids && y.ids[0] === c.ids[0]) || { ok: false, error: (ans && ans.error) || 'no answer for it' };
    for (const id of c.ids) {
      const it = ready.find(y => y.id === id);
      if (!it) continue;
      if (r.ok && real) await staRlMove(it, ['applying'], { status: 'applied', appliedAt: Date.now(), amz: r.amz || null, undoCall: c.call.undo || null });
      else if (r.ok) await staRlMove(it, ['applying'], { status: 'approved', dryRunAt: Date.now(), dryRun: r.would || 'ok' });
      else await staRlMove(it, ['applying'], { status: 'failed', err: String(r.error || 'failed').slice(0, 300) });
      results.push({ it, ok: !!r.ok, would: r.would || '', error: r.ok ? '' : String(r.error || 'failed') });
    }
  }
  const ok = results.filter(x => x.ok).length;
  return { real, results, msg: `${real ? '' : 'Dry run: '}${ok} of ${results.length} ${real ? 'applied at Amazon' : 'would apply'}.` };
}
/**
 * A state change as a review item — Inventory Guard's shape (kind 'stock': its Amazon call and bulk row), for any page: r is a
 * where-row { cid, ag, cn, agn, sku, asin }, act one of pause-ad · enable-ad · pause-cp · enable-cp · enable-ag · create.
 * o: { reason (the page), why, budget, bid, card }. enable-ag has no Amazon call yet: it goes to review.
 */
function pkStateItem(b, r, act, o) {
  o = o || {};
  const sk = Object.assign({ act, card: o.card || o.reason || '', asin: r.asin || '', sku: r.sku || '', resume: '' }, o.stock || {});
  const cn = act === 'create' ? `Sellora auto · ${typeof staBrandName === 'function' ? staBrandName(b) : b} · ${r.sku || r.asin}` : r.cn || '';
  if (act === 'create') sk.create = { name: cn, budget: o.budget || 10, bid: o.bid || 0.5, sku: r.sku || '' };
  return { id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), v: 2, brand: b, kind: 'stock', reason: o.reason || 'stock',
    key: `stk:${act}:${act === 'create' ? b + ':' + (r.sku || r.asin) : act.endsWith('-cp') ? r.cid : r.ag + ':' + (r.sku || '')}`,
    term: r.sku || r.asin || cn, target: cn, cid: act === 'create' ? '' : r.cid || '', ag: act === 'create' ? '' : r.ag || '', cn, agn: r.agn || '', stock: sk,
    what: `${PK_ACT[act] || act}${r.sku ? ' · ' + r.sku : ''}`, why: o.why || '',
    status: 'review', by: typeof staWho === 'function' ? staWho(ME.email) : String(ME.email || ''), byEmail: ME.email || '', at: Date.now(),
    trail: [typeof ppchEvent === 'function' ? ppchEvent('added', { reason: o.reason || 'stock' }) : { t: Date.now(), act: 'added' }] };
}
// The changes of a where-table, for an action bar: one per ticked row, with its review item and "now → after".
function pkWhereChanges(id, b, o) {
  return pkWhereTicked(id).map(r => {
    const item = pkStateItem(b, r, r.pick, o);
    const noCall = r.pick === 'enable-ag' ? 'no ad-group call yet: send it to review' : '';
    const bulkSkip = r.pick === 'pause-ad' || r.pick === 'enable-ad' || r.pick === 'enable-ag' ? 'a product ad (or ad group) needs Amazon\'s Ad ID in the bulk sheet, which Sellora does not hold yet' : '';
    return { act: r.pick, item, what: item.what, where: `${r.cn}${r.agn ? ' · ' + r.agn : ''}`, now: r.act ? r.act.now : '', after: r.pick === (r.act && r.act.act) ? r.act.after : PK_ACT[r.pick], noCall, bulkSkip };
  });
}
// Send review items to the review list (each saved as Search Term Analysis saves its own).
async function pkReviewItems(items) {
  for (const it of items) await staRlSave(it);
  return `${items.length} change${items.length === 1 ? '' : 's'} sent to the review list.`;
}
// The bulk file for review items: staBulkRow per item (kinds it does not know say why), one file per brand.
async function pkBulkItems(items, tag) {
  const pairs = [], skips = [];
  items.forEach(x => {
    const b = staBulkRow(x);
    if (!b || b.skip) skips.push(`${x.what || x.term || x.cn}: ${(b && b.skip) || 'not in the bulk file'}`);
    else (b.rows || [b.row]).forEach(row => pairs.push({ x, row }));
  });
  if (pairs.length) await staBulkFiles(pairs, tag || 'changes');
  return `${pairs.length} row${pairs.length === 1 ? '' : 's'} in the bulk file${skips.length ? ` · ${skips.length} left out (${skips.slice(0, 2).join('; ')}${skips.length > 2 ? '…' : ''})` : ''}.`;
}

/* ---------- the Excel writer (the bulk file's, moved here from Search Term Analysis) ---------- */
// An .xlsx of several sheets, on Listing Content's zip and XML helpers. Two kinds of sheet:
//  · the bulk file's: { name, rows, fmt, total } — written byte for byte as before (fmt per column: 'money' 2 decimals,
//    'pct' one decimal, ''; total: the last row bold; a cell may be { v, f });
//  · typed (the page kit's): { name, cols: [{ h, t }], rows } — t: money (#,##0.00) · pct (points in, shown as %) · int ·
//    num · date ('YYYY-MM-DD' or ms → an Excel date) · text; a cell may be { v, t }. Empty / null / NaN / Infinity → no cell.
//    The heading bold and frozen, a filter on it, widths from the text.
const PK_XL_EPOCH = Date.UTC(1899, 11, 30);
function pkXlDate(v) {
  const s = typeof v === 'number' ? new Date(v).toISOString().slice(0, 10) : String(v || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - PK_XL_EPOCH) / 864e5 : null;
}
const pkSheetName = (s, used) => {
  let n = String(s || 'Sheet').replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet';
  let k = 2;
  while (used.has(n.toLowerCase())) n = n.slice(0, 28) + ' ' + k++;
  used.add(n.toLowerCase());
  return n;
};
function pkXlsxBook(sheets) {
  const typed = sheets.some(sh => sh.cols);
  const fancy = !typed && sheets.some(sh => sh.fmt);
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  // --- the bulk file's sheets (unchanged) ---
  const styleOf = (sh, v, i, own) => {
    const bold = i === 0 || (sh.total && i === sh.rows.length - 1);
    const f = sh.fmt && i > 0 && typeof v === 'number' ? own || sh.fmt[sh._j] : '';
    return f === 'money' ? (bold ? 3 : 2) : f === 'pct' ? (bold ? 5 : 4) : bold ? 1 : 0;
  };
  const cell = (sh, v0, ref, i) => {
    const own = v0 && typeof v0 === 'object' ? v0.f : '', v = v0 && typeof v0 === 'object' ? v0.v : v0;
    const s0 = styleOf(sh, v, i, own), st = s0 ? ` s="${s0}"` : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
    const s = String(v == null ? '' : v);
    if (s === '') return '';
    return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${lcXml(s)}</t></is></c>`;
  };
  // --- typed sheets: styles 0 plain, 1 bold heading, 2 money, 3 percent, 4 whole number, 5 two decimals, 6 date ---
  const TS = { money: 2, pct: 3, int: 4, num: 5, date: 6 };
  const tcell = (v0, t0, ref) => {
    const t = v0 && typeof v0 === 'object' && !Array.isArray(v0) ? v0.t || t0 : t0, v = v0 && typeof v0 === 'object' && !Array.isArray(v0) ? v0.v : v0;
    if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return '';
    if (t === 'date') { const d = pkXlDate(v); return d == null ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${lcXml(v)}</t></is></c>` : `<c r="${ref}" s="6"><v>${d}</v></c>`; }
    // money is stored to the cent (as shown), a % as Excel's fraction, a count or a number as it is
    if (TS[t] && pkHas(v)) return `<c r="${ref}" s="${TS[t]}"><v>${t === 'pct' ? parseFloat((Number(v) / 100).toPrecision(12)) : t === 'money' ? Math.round(Number(v) * 100 + (Number(v) < 0 ? -1e-7 : 1e-7)) / 100 : Number(v)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${lcXml(String(v))}</t></is></c>`;
  };
  const widths = sh => sh.cols.map((c, j) => {
    const len = Math.max(String(c.h).length * 1.1, ...sh.rows.slice(0, 500).map(r => { const v = r[j] && typeof r[j] === 'object' ? r[j].v : r[j]; return v == null ? 0 : c.t === 'date' ? 11 : typeof v === 'number' ? String(Math.round(v)).length + 4 : String(v).length; }));
    return Math.min(60, Math.max(8, Math.ceil(len + 2)));
  });
  const sheetXml = sh => {
    if (sh.cols) {
      const n = sh.rows.length + 1, last = lcColName(Math.max(0, sh.cols.length - 1));
      return x + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + `<dimension ref="A1:${last}${n}"/>`
        + (sh.freeze === false ? '' : '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>')
        + '<cols>' + widths(sh).map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>'
        + `<row r="1">${sh.cols.map((c, j) => `<c r="${lcColName(j)}1" t="inlineStr" s="1"><is><t xml:space="preserve">${lcXml(c.h)}</t></is></c>`).join('')}</row>`
        + sh.rows.map((r, i) => `<row r="${i + 2}">${sh.cols.map((c, j) => tcell(r[j], c.t, lcColName(j) + (i + 2))).join('')}</row>`).join('')
        + '</sheetData>' + (sh.filter === false ? '' : `<autoFilter ref="A1:${last}${n}"/>`) + '</worksheet>';
    }
    let head = '';
    if (sh.fmt) {
      // Widths from the longest text in each column (money and decimals as shown), between 8 and 60 characters.
      const n = Math.max(...sh.rows.map(r => r.length));
      const w = [];
      for (let j = 0; j < n; j++) {
        const len = Math.max(...sh.rows.map((r, i) => {
          const v = r[j] && typeof r[j] === 'object' ? r[j].v : r[j];
          if (typeof v === 'number') return (sh.fmt[j] === 'money' ? v.toFixed(2) : sh.fmt[j] === 'pct' ? v.toFixed(1) : String(v)).length + 2;
          return String(v == null ? '' : v).length * (i === 0 ? 1.1 : 1);
        }));
        w.push(Math.min(60, Math.max(8, Math.ceil(len + 2))));
      }
      head = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        + '<cols>' + w.map((v, j) => `<col min="${j + 1}" max="${j + 1}" width="${v}" customWidth="1"/>`).join('') + '</cols>';
    }
    return x + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + head + '<sheetData>'
      + sh.rows.map((cells, i) => `<row r="${i + 1}">${cells.map((v, j) => { sh._j = j; return cell(sh, v, lcColName(j) + (i + 1), i); }).join('')}</row>`).join('')
      + '</sheetData></worksheet>';
  };
  const fonts = '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>';
  const xf = (fmt, font) => `<xf numFmtId="${fmt}" fontId="${font}" fillId="0" borderId="0" xfId="0"${font ? ' applyFont="1"' : ''}${fmt ? ' applyNumberFormat="1"' : ''}/>`;
  const styles = x + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + (typed ? '<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="d mmm yyyy"/></numFmts>' + fonts
      + '<cellXfs count="7">' + xf(0, 0) + xf(0, 1) + xf(4, 0) + xf(164, 0) + xf(3, 0) + xf(2, 0) + xf(165, 0) + '</cellXfs></styleSheet>'
      : fancy ? '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts>' + fonts
        + '<cellXfs count="6">' + xf(0, 0) + xf(0, 1) + xf(4, 0) + xf(4, 1) + xf(164, 0) + xf(164, 1) + '</cellXfs></styleSheet>'
        : fonts + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>');
  const ids = sheets.map((sh, i) => i + 1);
  // A filter on a typed sheet is named for Excel (_xlnm._FilterDatabase), so it opens with the filter buttons on.
  const names = typed ? sheets.map((sh, i) => (sh.cols && sh.filter !== false ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${lcXml(sh.name).replace(/'/g, "''")}'!$A$1:$${lcColName(Math.max(0, sh.cols.length - 1))}$${sh.rows.length + 1}</definedName>` : '')).join('') : '';
  return lcZip([
    ['[Content_Types].xml', x + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + ids.map(n => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', x + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', x + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + `<sheets>${sheets.map((sh, i) => `<sheet name="${lcXml(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', x + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + ids.map(n => `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
  ].concat(sheets.map((sh, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sh)]), [
    ['xl/styles.xml', styles],
  ]));
}
// Download an .xlsx made by pkXlsxBook; the link's URL is let go after 2 s.
function pkXlsxSave(name, sheets) {
  const blob = new Blob([pkXlsxBook(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return blob;
}

/* ---------- the Excel download of a page ---------- */
const pkFilePart = s => String(s || '').replace(/[^A-Za-z0-9-]+/g, '') || 'All';
/**
 * The workbook of a page, as the screen shows it. spec: { page, brand, from, to, demo, sources: [[name, at]], filters:
 * [[label, value]], totals: [[label, value, type]], sheets: [{ name, cols: [{ h, t }], rows }], note } → { name, sheets }.
 * Sheet 1 "Summary": page, brand, window with dates, data as of per source, filters applied, rows per sheet, totals; then the
 * page's sheets (rows exactly as filtered and sorted, every column). Demo data: DEMO in the file name and the Summary.
 */
function pkExportBook(spec) {
  const today = typeof sdToday === 'function' ? sdToday() : new Date().toISOString().slice(0, 10);
  const used = new Set(['summary']);
  const sheets = (spec.sheets || []).map(sh => Object.assign({}, sh, { name: pkSheetName(sh.name, used) }));
  const S = [['Page', spec.page], ['Brand', spec.brand || 'All'],
    ['Window', spec.from || spec.to ? `${pkRange(spec.from, spec.to)}${spec.winNote ? ' · ' + spec.winNote : ''}` : (spec.winNote || 'No date window: as of today')]];
  if (spec.from) S.push(['From', { v: spec.from, t: 'date' }]);
  if (spec.to) S.push(['To', { v: spec.to, t: 'date' }]);
  (spec.sources || []).forEach(([n, at]) => S.push([`Data as of · ${n}`, at ? String(at) : 'not read']));
  const f = (spec.filters || []).filter(x => x[1] != null && x[1] !== '');
  S.push(['Filters applied', f.length ? f.map(([l, v]) => `${l}: ${v}`).join(' · ') : 'none']);
  sheets.forEach(sh => S.push([`Rows · ${sh.name}`, { v: sh.rows.length, t: 'int' }]));
  (spec.totals || []).forEach(([l, v, t]) => S.push([l, { v, t: t || 'num' }]));
  if (spec.note) S.push(['Note', spec.note]);
  S.push(['Downloaded', `${today} by ${(typeof ME !== 'undefined' && ME && ME.email) || 'Sellora'}`]);
  if (spec.demo) S.unshift(['DEMO', 'Demo data: made up to show the page, not your account']);
  const name = ['Sellora', pkFilePart(spec.page), spec.demo ? 'DEMO' : '', pkFilePart(spec.brand || 'All'), spec.from || '', spec.to || (spec.from ? '' : today)].filter(Boolean).join('_') + '.xlsx';
  return { name, sheets: [{ name: 'Summary', cols: [{ h: 'What', t: 'text' }, { h: 'Value', t: 'text' }], rows: S, filter: false }].concat(sheets) };
}
/* ---------- a page's rows as a typed sheet (stage 3): product columns first, numbers as numbers ---------- */
// cols: [[heading, type, get(x, i)]] — type money · pct (points, 12.5 = 12.5%) · int · num · date ('YYYY-MM-DD' or ms) ·
// text. A value that does not exist is null (an empty cell), never 0.
function pkSheet(name, cols, list) {
  return { name, cols: cols.map(c => ({ h: c[0], t: c[1] || 'text' })),
    rows: (list || []).map((x, i) => cols.map(c => { const v = c[2](x, i); return v === undefined || v === '' ? null : v; })) };
}
// A product's parent ASIN from whichever cache knows it (Search Term Analysis's adGroup cache, PPC & Organic's weekly rows);
// '' for a stand-alone listing or when none knows it.
function pkParent(asin, b) {
  const a = String(asin || '').toUpperCase();
  if (!a) return '';
  try {
    const packs = typeof ST !== 'undefined' && ST.ag ? (b ? [ST.ag[b]] : Object.values(ST.ag)) : [];
    for (const p of packs) { const v = p && p.parent && p.parent[a]; if (v) return String(v).toUpperCase(); }
  } catch (e) { /* not loaded */ }
  try { const w = typeof WEEKLY !== 'undefined' && WEEKLY.rows && WEEKLY.rows[a]; if (w && w.parent && w.parent !== a) return String(w.parent).toUpperCase(); } catch (e) { /* not loaded */ }
  try { const v = typeof wParentOf === 'function' ? wParentOf(a) : ''; if (v && String(v).toUpperCase() !== a) return String(v).toUpperCase(); } catch (e) { /* not loaded */ }
  return '';
}
// A product's SKUs from the adGroup cache (its product ads); [] when none is known (another seller's ASIN, or not loaded).
function pkSkusOf(asin, b) {
  const a = String(asin || '').toUpperCase(), out = new Set();
  if (!a) return [];
  try {
    const packs = typeof ST !== 'undefined' && ST.ag ? (b ? [ST.ag[b]] : Object.values(ST.ag)) : [];
    packs.forEach(p => ((p && p.rows) || []).forEach(r => { if (r.sku && String(r.a || '').toUpperCase() === a) out.add(r.sku); }));
  } catch (e) { /* not loaded */ }
  return [...out];
}
// The four columns a product row starts with: ASIN, parent ASIN, SKU, title. get(x) → { asin, parent?, sku (or [skus]), title?, brand? }.
function pkProdCols(get) {
  const g = x => get(x) || {};
  return [['ASIN', 'text', x => String(g(x).asin || '').toUpperCase() || null],
    ['Parent ASIN', 'text', x => { const p = g(x); return String(p.parent || pkParent(p.asin, p.brand) || '').toUpperCase() || null; }],
    ['SKU', 'text', x => { const s = g(x).sku; return (Array.isArray(s) ? s.filter(Boolean).join(', ') : s) || null; }],
    ['Title', 'text', x => { const p = g(x); return p.title || (typeof staTitle === 'function' && p.asin ? staTitle(String(p.asin).toLowerCase()) || staTitle(p.asin) : '') || null; }]];
}
function pkExport(spec) {
  const book = pkExportBook(spec);
  pkXlsxSave(book.name, book.sheets);
  return book;
}
// A page's "Download Excel" button and its spec (made when clicked, from what is on screen then).
function pkExportBtn(page, specFn, id) {
  PK.xl[page] = specFn;
  return `<button type="button" class="ghost pk-xl"${id ? ` id="${pkEsc(id)}"` : ''} data-pkxl="${pkEsc(page)}">Download Excel</button>`;
}
const pkExportReg = (page, specFn) => { PK.xl[page] = specFn; };
function pkExportRun(page) {
  const fn = PK.xl[page];
  if (!fn) return null;
  try {
    const spec = fn();
    if (!spec) return pkMsg('Nothing to download yet: the page has not loaded its data.', true);
    const book = pkExport(spec);
    pkMsg(`Downloaded ${book.name}.`);
    return book;
  } catch (e) { return pkMsg('Could not write the Excel file: ' + (e.message || e), true); }
}

/* ONE PAGE LAYOUT (Stage 6): the Ads and Reimbursement pages in one order — Header · Data line · Controls · Tiles · Do this
 * first · Analysis · Table · Footer — drawn from these parts:
 *   pkHeader(page)      the title, the question the page answers, How Sellora decides (the page's own explainer, or the
 *                       kit's text for the pages that have none)
 *   pkDataLine(srcs)    one line of sources, each with its time and a dot (red: over 24 h old), the rest under Details
 *   pkControls          the page's own bar, made sticky (class pk-controls): brand, date range, filters and search on the
 *                       left; Download Excel, the bulk file and page actions, Demo data on the right
 *   pkTiles(list)       4–6 tiles; a click filters (each tile's own data attribute, so the page's handler does it)
 *   pkCards(list)       cards: a head, a body, actions
 *   pkTable…            the table's frame: sticky header, sticky first and action columns (pkTableKit), the column picker
 *                       (the action column is never offered), empty values last whichever way it sorts (pkSortCmp),
 *                       "Showing 50 of 2,414" (pkShowing) and pages of 500 rows past 500 (pkPager)
 *   pkFooter(page)      what is coming to the page, and How Sellora decides again
 * The header and footer go where index.html puts <div data-pkhead="page"> and <div data-pkfoot="page"> (pkLayoutPaint, once
 * at load); Product Performance, drawn whole by its own code, puts them in itself. */
const PK_PAGES = {
  trends: { t: 'Overview', q: 'Where is ad money being lost this week?',
    how: 'The Overview adds up the nightly ad reports and the orders for both brands, day by day, into the period picked (Day, Week, Month or Quarter). Money at stake is Search Term Analysis\'s figure for the same settled days (search terms that spent with no sale or above break-even), so the two pages always agree; the suggestions below it each name the page that acts on them.',
    soon: [] },
  ppcn: { t: 'Product Performance', q: 'Which products are weak or growing?',
    how: 'Every product\'s sales, ad spend and ad sales over the dates picked, from the nightly per-day store (45 days) and the weekly store before it. A product is weak when its sales fell 30% or more against the period before, growing when they rose; "Why did it move?" splits the change into price, sessions, conversion, ads, stock and deals.',
    soon: [] },
  yoy: { t: 'Live vs Last Year', q: 'Are we ahead of last year today?',
    how: 'Today\'s orders by the hour, against the same weekday last year (or the same date) and the same day last week. The pace projects the day from the share of last year\'s day that was sold by this hour. Ad spend and ad sales are the Ads console\'s for today, so they trail by up to three hours.',
    soon: [] },
  weekly: { t: 'PPC & Organic (old view)', q: 'How do ads and organic split by product?',
    how: 'One row per product, one column per Sunday week: total sales, ad sales and ad spend from the weekly store, sessions from the traffic report. Organic sales = total sales − ad sales; TACoS = ad spend ÷ total sales. Product Performance is the newer view of the same store.',
    soon: [] },
  st: { t: 'Search Term Analysis', q: 'Which search terms to negate, lower, pause, add or raise?', how: 'stLegendBtn',
    soon: ['14 and 60 days: switch on by themselves once the Ads backend writes those reports'] },
  ngram: { t: 'N-Gram Analysis', q: 'Which words waste or win money?', how: 'ngLegendBtn',
    soon: ['14 and 60 days: switch on by themselves once the Ads backend writes those reports', '"Changed in the last 14 days": a pattern has no keyword or target of its own to look up'] },
  plc: { t: 'Placement', q: 'Where should placement modifiers go up or down?', how: 'plxLegendBtn',
    soon: ['14 and 60 days: switch on by themselves once the Ads backend writes the placement reports'] },
  daypart: { t: 'Dayparting', q: 'Which hours deserve more or less?', how: 'dpLegendBtn',
    soon: ['Auto: Sellora\'s hourly job on the new server applies the schedule by itself (Demo data shows a preview)'] },
  invguard: { t: 'Inventory Guard', q: 'Which ads run on products that can\'t ship, or should run more?', how: 'igLegendBtn',
    soon: ['In FC transfer: needs the backend to store FC transfer with the stock (stock/{brand}.rsv); Demo data shows it'] },
  deals: { t: 'Deal Calendar', q: 'What promotions are planned?',
    how: 'The plan is what you type: one cell per parent and Monday-to-Sunday week (PED, coupon, deal, best deal, lightning deal or price discount, the discount and who owns it). Amazon\'s Deal Recommendations, imported from their CSV, are kept apart and never drawn as a running deal. Completed lists the deals whose last day has passed, with the sales of their days.',
    soon: [] },
  ppch: { t: 'PPC History', q: 'What did we change, and what happened?',
    how: 'Every change made from Sellora\'s ads screens is one item of the review list, with a step for each move (added, downloaded, applied, undone) — who, from which device, and when. Changes made in the Amazon Ads console itself are not in this record.',
    soon: [] },
  reimb: { t: 'Reimbursement · Overview', q: 'What have we recovered, and what is owed now?', how: 'rbLegendBtn', soon: [] },
  rbclaim: { t: 'Reimbursement · To Claim', q: 'What can be claimed today, and what expires soon?', how: 'rbqLegendBtn',
    soon: ['Removals, Disposals and Returns: need Amazon\'s removal order, disposal and customer returns reports (Demo data shows a preview)'] },
  reimbShip: { t: 'Reimbursement · Shipments', q: 'Which shipments arrived short?', how: 'rbshLegendBtn', soon: [] },
};
// The header: the page's name, its question, How Sellora decides (data-pkhow: the kit opens the page's own explainer).
function pkHeader(page) {
  const P = PK_PAGES[page];
  if (!P) return '';
  return `<div class="pk-hdr"><div class="pk-hdr-t"><h2 class="pk-title">${pkEsc(P.t)}</h2><p class="pk-q">${pkEsc(P.q)}</p></div>`
    + `<button type="button" class="ghost pk-how" data-pkhow="${pkEsc(page)}" aria-haspopup="dialog">How Sellora decides</button></div>`;
}
// The footer: what is coming (each with what it waits for), and How Sellora decides again.
function pkFooter(page) {
  const P = PK_PAGES[page];
  if (!P) return '';
  const soon = (P.soon || []).map(s => `<li>${pkEsc(s)}</li>`).join('');
  return `<div class="pk-foot-in">${soon ? `<div class="pk-foot-soon"><b>Coming</b><ul>${soon}</ul></div>` : '<div class="pk-foot-soon"><b>Coming</b> <span>nothing on the way for this page</span></div>'}`
    + `<button type="button" class="ghost pk-how" data-pkhow="${pkEsc(page)}" aria-haspopup="dialog">How Sellora decides</button></div>`;
}
// How Sellora decides: the page's own explainer (its button, clicked), else the kit's text in the "why" pop-over.
function pkHowOpen(page, at) {
  const P = PK_PAGES[page];
  if (!P) return false;
  if (P.how && !/\s/.test(P.how)) {
    const b = typeof $ === 'function' ? $(P.how) : null;
    if (b && typeof b.click === 'function') { b.click(); return true; }
    return false;
  }
  PK_WHY['pk-how-' + page] = () => `<p>${pkEsc(P.how)}</p>`;
  pkWhyOpen('pk-how-' + page, at || null);
  const t = typeof $ === 'function' ? $('pkWhyT') : null;
  if (t) t.textContent = 'How Sellora decides · ' + P.t;
  return true;
}
// Fill every header and footer place on the page (index.html: data-pkhead / data-pkfoot), once at load.
function pkLayoutPaint(root) {
  const R = root || (typeof document !== 'undefined' ? document : null);
  if (!R || !R.querySelectorAll) return 0;
  let n = 0;
  R.querySelectorAll('[data-pkhead]').forEach(el => { el.innerHTML = pkHeader(el.dataset.pkhead); n++; });
  R.querySelectorAll('[data-pkfoot]').forEach(el => { el.innerHTML = pkFooter(el.dataset.pkfoot); n++; });
  return n;
}

/* The data line: srcs = [{ name, at (ms, ISO or ''), txt (the time as the page words it; else the kit's), note, bad, oldH (its
 * own age limit in hours: a report uploaded weekly; else 24), none (not connected: grey) }]. One line: each source, its time
 * and a dot — green, red when over its age limit (or bad: could not be read), grey when not read or not connected — and
 * Details with every note. o: { label ('Data'), now (ms), more (HTML: the page's longer lines, under Details) }. */
const PK_OLD_H = 24;
function pkAgeH(at, now) {
  const t = typeof at === 'number' ? at : Date.parse(at || '');
  return isFinite(t) ? ((now == null ? Date.now() : now) - t) / 3600000 : null;
}
function pkWhen(at) {
  const t = typeof at === 'number' ? at : Date.parse(at || '');
  if (!isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getDate()} ${PK_MON[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function pkDataLine(srcs, o) {
  o = o || {};
  const ageTxt = n => (n >= 48 && n % 24 === 0 ? `${n / 24} days` : `${n} h`);
  const list = (srcs || []).filter(Boolean).map(s => {
    const lim = s.oldH > 0 ? s.oldH : PK_OLD_H;
    const h = pkAgeH(s.at, o.now), old = !!s.bad || (!s.none && h != null && h > lim), none = !s.bad && (!!s.none || (h == null && !s.txt));
    const st = s.bad ? 'could not be read' : old ? `over ${ageTxt(lim)} old` : none ? (s.txt || 'not read yet') : 'up to date';
    return { s, old, none, st, when: s.txt || pkWhen(s.at) || (s.bad ? 'could not be read' : 'not read yet') };
  });
  const one = list.map(x => `<span class="pk-dsrc${x.old ? ' is-old' : x.none ? ' is-none' : ''}" title="${pkEsc(x.s.name + ': ' + x.st)}">`
    + `<i class="pk-dot" aria-hidden="true"></i>${pkEsc(x.s.name)} <b>${pkEsc(x.when)}</b></span>`).join('<span class="pk-dsep" aria-hidden="true">·</span>');
  const notes = list.filter(x => x.s.note || x.old).map(x => `<li><b>${pkEsc(x.s.name)}</b> ${pkEsc(x.when)} — ${pkEsc(x.s.note || x.st)}</li>`).join('');
  const more = (notes ? `<ul>${notes}</ul>` : '') + (o.more || '');
  const nOld = list.filter(x => x.old).length;
  return `<div class="pk-dline${nOld ? ' has-old' : ''}" role="status"><span class="pk-dl-h">${pkEsc(o.label || 'Data')}</span>${one || '<span class="pk-dsrc is-none">nothing read yet</span>'}`
    + (nOld ? `<span class="pk-dl-old">${list.some(x => x.old && x.s.oldH > 0 && x.s.oldH !== PK_OLD_H) ? `${nOld} out of date` : `${nOld} over ${PK_OLD_H} h old`}</span>` : '')
    + (more ? `<details class="pk-dl-more"><summary>Details</summary><div class="pk-dl-body">${more}</div></details>` : '') + '</div>';
}

/* Tiles: 4–6 of them, list = [{ k, label, value, sub, tone ('loss' | 'watch' | 'good' | 'info' | 'na'), on, attr, tip }].
 * A tile is a button carrying attr (the page's own filter attribute, e.g. data-box="burn"), so the page's handler filters;
 * more than six: the first six. */
const PK_TILES_MAX = 6;
function pkTiles(list, o) {
  o = o || {};
  const tiles = (list || []).filter(Boolean).slice(0, PK_TILES_MAX);
  return `<div class="pk-tiles pk-tiles-${tiles.length}" role="group" aria-label="${pkEsc(o.label || 'Tiles')}">` + tiles.map(t =>
    `<button type="button" class="pk-tile pk-${PK_TONES.includes(t.tone) ? t.tone : 'na'}${t.on ? ' on' : ''}" ${t.attr || ''} aria-pressed="${!!t.on}"${t.tip ? ` title="${pkEsc(t.tip)}"` : ''}>`
    + `<span class="pk-tile-l">${pkEsc(t.label)}</span><b class="pk-tile-v">${t.value == null ? PK_NA : t.value}</b>${t.sub ? `<small class="pk-tile-s">${t.sub}</small>` : ''}</button>`).join('') + '</div>';
}
// Cards: [{ title, sub, body (HTML), acts (HTML), tone, attr }].
function pkCards(list, o) {
  o = o || {};
  const cards = (list || []).filter(Boolean);
  if (!cards.length) return pkEmpty(o.empty || 'Nothing here.');
  return '<div class="pk-cards">' + cards.map(c => `<article class="pk-card${c.tone ? ' pk-' + c.tone : ''}"${c.attr ? ' ' + c.attr : ''}>`
    + `<header class="pk-card-h"><b>${pkEsc(c.title)}</b>${c.sub ? `<small>${pkEsc(c.sub)}</small>` : ''}</header>`
    + (c.body ? `<div class="pk-card-b">${c.body}</div>` : '') + (c.acts ? `<footer class="pk-card-a">${c.acts}</footer>` : '') + '</article>').join('') + '</div>';
}

/* THE TABLE'S FRAME.
 * pkSortCmp(a, b, dir): a comparison with empty values (null, '', NaN, '—') last whichever way it sorts. */
const pkBlank = v => v == null || v === '' || v === PK_NA || (typeof v === 'number' && isNaN(v));
function pkSortCmp(a, b, dir) {
  const ea = pkBlank(a), eb = pkBlank(b);
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  const d = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
  return (dir < 0 ? -d : d) || 0;
}
// "Showing 50 of 2,414" (all of them: "Showing all 38").
const pkShowing = (shown, total, what) => (shown >= total ? `Showing all ${pkInt(total)}${what ? ' ' + what : ''}` : `Showing ${pkInt(shown)} of ${pkInt(total)}${what ? ' ' + what : ''}`);
/* Past 500 rows a table is paged, 500 to a page (the page's own "Show more" until then). pkPage(total, page) → { on, page,
 * pages, from, to } (rows from–to, 0-based, end excluded); pkPager → its bar (data-pkpg="n" on each button; the page's handler
 * moves). */
const PK_PAGE_ROWS = 500;
function pkPage(total, page) {
  if (!(total > PK_PAGE_ROWS)) return { on: false, page: 0, pages: 1, from: 0, to: total };
  const pages = Math.ceil(total / PK_PAGE_ROWS), p = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  return { on: true, page: p, pages, from: p * PK_PAGE_ROWS, to: Math.min(total, (p + 1) * PK_PAGE_ROWS) };
}
function pkPager(total, page, what) {
  const P = pkPage(total, page);
  if (!P.on) return '';
  const b = (n, t, dis, cur) => `<button type="button" class="ghost pk-pgb${cur ? ' on' : ''}" data-pkpg="${n}"${dis ? ' disabled' : ''}${cur ? ' aria-current="page"' : ''}>${t}</button>`;
  const nums = [...Array(P.pages).keys()].filter(i => i === 0 || i === P.pages - 1 || Math.abs(i - P.page) <= 1);
  let last = -1;
  const mid = nums.map(i => { const gap = i - last > 1 ? '<span class="pk-pgdots">…</span>' : ''; last = i; return gap + b(i, String(i + 1), false, i === P.page); }).join('');
  return `<nav class="pk-pager" aria-label="Pages"><span class="pk-pgtxt">Rows ${pkInt(P.from + 1)}–${pkInt(P.to)} of ${pkInt(total)}${what ? ' ' + pkEsc(what) : ''} · ${pkInt(PK_PAGE_ROWS)} a page</span>`
    + b(P.page - 1, '‹ Previous', P.page === 0) + mid + b(P.page + 1, 'Next ›', P.page >= P.pages - 1) + '</nav>';
}
/* pkTableKit(id, o): the table drawn by the page (element id) gets its frame — sticky header, first column and the action
 * column(s): o.act true = the last column; o.act ['Next step', …] = the columns of those names, wherever they are (the last one
 * sticks on the right; one in the middle sticks on the left, just after the first column, once it is scrolled to). And the
 * column picker in o.picker (an element id): every column but the first and the action columns can be hidden, kept per page in
 * this browser (localStorage sellora.cols.<page>), by header name. Each cell is marked by the columns it really covers (a
 * cell spanning several columns, a heading over two rows), so a row with a wide cell hides and pins the right ones. Called
 * again after each redraw of the table. */
const PK_COLS = {}, PK_TBL = {};
function pkColsOf(page) {
  if (PK_COLS[page]) return PK_COLS[page];
  let v = [];
  try { v = JSON.parse(localStorage.getItem('sellora.cols.' + page) || '[]'); } catch (e) { v = []; }
  PK_COLS[page] = Array.isArray(v) ? v.map(String) : [];
  return PK_COLS[page];
}
function pkColsSet(page, list) {
  PK_COLS[page] = list.slice();
  try { localStorage.setItem('sellora.cols.' + page, JSON.stringify(PK_COLS[page])); } catch (e) { /* kept for this visit */ }
}
// The heading cell over each column: walking the head's rows by the columns each cell covers (a cell spanning columns, a
// heading taking two rows); the lowest one-column cell names its column.
function pkHeadCols(table) {
  const head = table && table.querySelector ? table.querySelector('thead') : null;
  const rows = head ? (head.rows ? [...head.rows] : head.children ? [...head.children] : []) : [];
  const cells = [];
  let carry = [];
  rows.forEach(tr => {
    const next = carry.map(n => Math.max(0, n - 1));
    let col = 0;
    [...(tr.children || [])].forEach(c => {
      while (carry[col] > 0) col++;
      const span = Number((c.dataset || {}).pkspan) || c.colSpan || 1, rs = c.rowSpan || 1;
      for (let i = col; i < col + span; i++) { if (span === 1 || !cells[i]) cells[i] = c; if (rs > 1) next[i] = rs - 1; }
      col += span;
    });
    carry = next;
  });
  return cells;
}
// The columns' names, in order (a cell's data-pkcol, else its text without the sort arrow).
function pkHeads(table) {
  return pkHeadCols(table).map(c => String(c && (c.getAttribute && c.getAttribute('data-pkcol') || c.textContent) || '').replace(/\s+/g, ' ').replace(/\s*[▲▼↑↓]\s*$/, '').trim());
}
// The places of the action columns (never the first).
function pkActIx(heads, act) {
  if (!act || heads.length < 2) return [];
  if (act === true) return [heads.length - 1];
  const names = [].concat(act);
  return heads.map((h, i) => (i > 0 && names.includes(h) ? i : -1)).filter(i => i >= 0);
}
// Every cell of every row, marked by the columns it covers: pk-colx (all of them hidden: not shown), a narrower span (some
// hidden), pk-pin (an action column in the middle: sticky at the first column's width, w). The heading row's columns are the
// table's; a cell taking rows below it (rowspan) is counted in them.
function pkColsMark(t, hide, pin, w) {
  const rows = t.rows ? [...t.rows] : t.querySelectorAll ? [...t.querySelectorAll('tr')] : [];
  let carry = [];
  rows.forEach(tr => {
    const next = carry.map(n => Math.max(0, n - 1));
    let col = 0;
    [...(tr.children || [])].forEach(td => {
      while (carry[col] > 0) col++;
      const ds = td.dataset || {};
      const span = Number(ds.pkspan) || td.colSpan || 1, rs = td.rowSpan || 1;
      if (span > 1 && !ds.pkspan) ds.pkspan = String(span);
      let nh = 0;
      for (let i = col; i < col + span; i++) { if (hide.includes(i)) nh++; if (rs > 1) next[i] = rs - 1; }
      if (td.classList) td.classList.toggle('pk-colx', nh === span);
      if (span > 1 && nh < span) td.colSpan = span - nh;
      const on = span === 1 && w > 0 && pin.includes(col);
      if (td.classList) td.classList.toggle('pk-pin', on);
      if (td.style) td.style.left = on ? w + 'px' : '';
      col += span;
    });
    carry = next;
  });
}
function pkTableKit(id, o) {
  o = o || {};
  const t = typeof $ === 'function' ? $(id) : null;
  if (!t || !t.classList) return null;
  PK_TBL[id] = o;
  t.classList.add('pk-tbl');
  const page = o.page || id, heads = pkHeads(t), last = heads.length - 1, ax = pkActIx(heads, o.act);
  t.classList.toggle('pk-tbl-act', ax.includes(last));
  // only what can be hidden: never the first column, never an action column
  const hidden = pkColsOf(page).filter(h => heads.includes(h) && heads.indexOf(h) > 0 && !ax.includes(heads.indexOf(h)));
  const hide = heads.map((h, i) => (i > 0 && !ax.includes(i) && hidden.includes(h) ? i : -1)).filter(i => i >= 0);
  const pin = ax.filter(i => i < last);
  const c0 = pkHeadCols(t)[0];
  const w = pin.length && c0 && c0.getBoundingClientRect ? Math.round(c0.getBoundingClientRect().width) : 0;
  if (heads.length) pkColsMark(t, hide, pin, w);
  const host = o.picker && typeof $ === 'function' ? $(o.picker) : null;
  if (host && heads.length > 2) host.innerHTML = pkColsPicker(page, id, heads, hidden, ax);
  return { heads, hidden, hide, pin, w };
}
// The picker: a "Columns" menu with a tick per column; the first and the action columns are not in it.
function pkColsPicker(page, id, heads, hidden, ax) {
  const can = heads.map((h, i) => [h, i]).filter(([h, i]) => h && i > 0 && !ax.includes(i));
  return `<details class="pk-colpick"><summary class="ghost" title="Show or hide columns (kept in this browser)">Columns${hidden.length ? ` <span class="sta-n">${hidden.length} hidden</span>` : ''}</summary>`
    + `<div class="pk-colmenu" role="group" aria-label="Columns">${can.map(([h]) => `<label><input type="checkbox" data-pkcol="${pkEsc(page)}" data-pkcoltbl="${pkEsc(id)}" data-pkcolh="${pkEsc(h)}"${hidden.includes(h) ? '' : ' checked'}> ${pkEsc(h)}</label>`).join('')}`
    + `<button type="button" class="sta-linkbtn" data-pkcolall="${pkEsc(page)}" data-pkcoltbl="${pkEsc(id)}">Show every column</button></div></details>`;
}
// A tick in the picker: the column shown or hidden, at once, and remembered; the table keeps the options it was framed with.
function pkColPick(el) {
  const page = el.dataset.pkcol || el.dataset.pkcolall, id = el.dataset.pkcoltbl;
  let list = pkColsOf(page).slice();
  if (el.dataset.pkcolall) list = [];
  else { const h = el.dataset.pkcolh; list = el.checked ? list.filter(x => x !== h) : list.concat(h); }
  pkColsSet(page, [...new Set(list)]);
  const host = el.closest ? el.closest('.pk-colpick') : null, wasOpen = !!(host && host.open);
  const r = pkTableKit(id, Object.assign({}, PK_TBL[id] || {}, { page }));
  if (wasOpen && host && host.parentElement) { const d = host.parentElement.querySelector('.pk-colpick'); if (d) d.open = true; }
  return r;
}
// The controls stick under Sellora's menu bar: its height, measured (it wraps on narrow screens; on a phone it is a drawer,
// not sticky, so 0). --pk-top on the page root; at load, on resize and when a page opens.
function pkStickTop() {
  if (typeof document === 'undefined' || !document.querySelector || !document.documentElement || typeof getComputedStyle !== 'function') return 0;
  const side = document.querySelector('.side');
  const top = side && getComputedStyle(side).position === 'sticky' ? Math.round(side.getBoundingClientRect().height) : 0;
  document.documentElement.style.setProperty('--pk-top', top + 'px');
  return top;
}

/* ---------- wiring: once, for every page ---------- */
function pkClick(e) {
  const t = e.target && e.target.closest ? e.target : null;
  if (!t) return;
  const rg = t.closest('[data-pkr]');
  if (rg && !rg.disabled) pkRangeSet(rg.dataset.pkr);   // the page's own handler switches; the kit keeps the pick for the next page
  const vs = t.closest('[data-pkviewsave]');
  if (vs) { pkViewSaveAsk(vs.dataset.pkviewsave); return; }
  const hw = t.closest('[data-pkhow]');
  if (hw) { pkHowOpen(hw.dataset.pkhow, hw); return; }
  const ca = t.closest('[data-pkcolall]');
  if (ca) { pkColPick(ca); return; }
  const cp = t.closest('[data-pkcopy]');
  if (cp) {
    e.preventDefault();
    const v = cp.dataset.pkcopy;
    try { navigator.clipboard.writeText(v); } catch (x) { /* no clipboard: nothing copied */ }
    cp.classList.add('pk-copied');
    setTimeout(() => cp.classList.remove('pk-copied'), 900);
    return;
  }
  if (t.closest('[data-pkclose]') || t.closest('#pkDrClose')) { pkDrawerClose(); return; }
  if (t.closest('[data-pktoastx]')) { $('pkToast').classList.add('hide'); return; }
  const go = t.closest('[data-pkgo]');
  if (go) { pkDrawerClose(); if (typeof showTab === 'function') showTab(go.dataset.pkgo); return; }
  const cf = t.closest('[data-pkconf]');
  if (cf) { const k = cf.dataset.pkconf; if (k === 'cancel') pkConfClose(); else pkConfGo(k === 'dry'); return; }
  const a = t.closest('[data-pkact]');
  if (a && !a.disabled) { pkRun(a.dataset.pkid, a.dataset.pkact); return; }
  const xl = t.closest('[data-pkxl]');
  if (xl) pkExportRun(xl.dataset.pkxl);
}
// A tick or a changed action in a where-table: the row and the bars of that id follow.
function pkChange(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.pkview) { pkViewPick(t.dataset.pkview, t.value); t.value = ''; return; }
  if (t.closest && t.closest('[data-pkcol]') && t.dataset.pkcolh != null) { pkColPick(t); return; }
  const id = t.dataset.pkid, rows = id ? PK.where[id] || [] : null;
  if (!id) return;
  if (t.dataset.pkown != null) { const R = PK_REC[id], c = R && R.own[Number(t.dataset.pkown)]; if (c) c.on = !!t.checked; document.querySelectorAll(`[data-pkown="${t.dataset.pkown}"][data-pkid="${id}"]`).forEach(x => { x.checked = !!t.checked; }); }
  else if (t.dataset.pkwtick != null) { const r = rows[Number(t.dataset.pkwtick)]; if (r) r.on = !!t.checked; }
  else if (t.dataset.pkwact != null) {
    const r = rows[Number(t.dataset.pkwact)];
    if (r) { r.pick = t.value; r.on = t.value !== 'none'; const ck = document.querySelector(`[data-pkwtick="${t.dataset.pkwact}"][data-pkid="${id}"]`); if (ck) { ck.disabled = t.value === 'none'; ck.checked = r.on; } }
  } else return;
  const s = PK.acts[id];
  if (s && s.changed) s.changed();
  pkActionsRefresh(id);
}
// "Coming" controls swallow the click before anything else sees it; then the "Why these differ" i (pkWhyGuard), in the same
// capture listener.
function pkComingGuard(e) {
  const c = e.target && e.target.closest ? e.target.closest('[data-pkcoming]') : null;
  if (c) { e.preventDefault(); e.stopPropagation(); return; }
  pkWhyGuard(e);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', pkComingGuard, true);
  document.addEventListener('keydown', pkWhyKeys, true);
  document.addEventListener('click', pkClick);
  document.addEventListener('change', pkChange);
  document.addEventListener('keydown', pkKeys);
  // Stage 6: every page's header and footer, and the controls' sticky offset.
  pkLayoutPaint();
  pkStickTop();
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', pkStickTop);
}
