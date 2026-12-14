/* ================= ADS · ONE SET OF NUMBERS: the figures every Ads page shares, each with ONE definition =================
 * Before every Ads page in src/app/ORDER. It draws nothing on its own and keeps no store of its own: each figure below is
 * worked out here, once, from the stores the pages already load, and every page that shows it reads it from here — the pages
 * keep their own tables. (30 Nov 2026, Ads audit, Batch D: the same idea told two stories on two pages — Money at stake
 * $24,883 on the Overview and $1,712 on Search Term Analysis, 30 Oct – 28 Nov there and 23 Oct – 21 Nov here, Discontinued
 * 6 and 2. The logic below was MOVED here from ads/search-terms.js and ads/account-trends.js, not written twice; every figure
 * each page showed from the same sample caches was recorded before the move and is the same after it.)
 *
 * THE FIGURES, ONE DEFINITION EACH:
 *   Burning money (staBurnSum)   the money burned by the term rows of the window and filters in view (r.burned: spend with no
 *                                sale, or spend above what break-even — or the target, or the 100% loss line, or the brand-term
 *                                limit — allows), with its count of term rows and its split by next step. Search Term Analysis's
 *                                box, its chips and Plan my moves' first line read it; a plan move is worth its share of it.
 *   Money at stake (staStake)    what Burning money and Competing paths would save, each search term counted once (the larger
 *                                of its burned money and its overlap cost); overlap against a PROVISIONAL lead apart (prov).
 *   Small-term spend (staSmall)  the search terms under 3 clicks with no order, which the backend keeps only as a total per
 *                                brand: their spend and count, never judged (no clicks per campaign), never in Burning money.
 *   The window and its dates     staWindowTxt (its words) and adsWinOf (its days): the search-term window in use — 30 days =
 *                                the settled report, days 8–37 ago with every sale in; 7 / 14 / 60 days their own reports.
 *                                Shared figures for OTHER pages (staNumbers) are always the 30-day settled window.
 *   Target / break-even (staFb,  per brand: the products' unit costs (Overview's lines), else the brand's own target or
 *     staTgtOf, staNoTgtBrands)  break-even in Lists & settings, else none — no default, never the 100% loss line.
 *   Brand totals (adsBrandTotals) per brand, over the window: the Sponsored Products ad spend, ad sales, orders and clicks of
 *                                every keyword and target (the keyword-and-target report, small terms included).
 *   Unit labels (ADS_UNITS)      what each count counts: "search terms", "term rows", "patterns", "campaigns", …
 *   Where the data ends          tSalesEnd (the Overview's store: the last day with sales for every brand in view, which
 *     (tSalesEnd, ADS_ASOF)      decides when a period is complete) and the "Data as of" bar (ADS_ASOF): per brand, the last day
 *                                of sales and of ad figures in last night's run, red when either is more than 2 days old.
 *
 * Main functions: staBurnSum, staStake, staSmall, staNumbers, staWindowTxt, adsWinOf, staFb, staTgtOf, staNoTgtBrands,
 * staNoTgtCount, adsBrandTotals, tSalesEnd, tSalesBehind, adsAsOfPaint, adsAsOfTake, adsAsOfHtml. */

/* ---------- unit labels: what each count counts ---------- */
const ADS_UNITS = {
  terms: 'search terms',            // one search term per brand
  rows: 'term rows',                // a search term in one ad group
  tgts: 'keywords and targets',     // a keyword or product target (its bid)
  words: 'words',                   // By word: a word to negate across campaigns
  patterns: 'patterns',             // N-Gram: a one-, two- or three-word sequence
  campaigns: 'campaigns',
};

/* ---------- Burning money ---------- */
// Burning money's one sum, by next step: the box, its chips and Plan my moves' first line all read it, over the same rows
// (the term rows of the window and filters on screen). { n, sp, by: { neg | reduce | pause | hold | review …: { n, sp } } }.
function staBurnSum(rows) {
  const by = {};
  let sp = 0;
  (rows || []).forEach(r => {
    const a = staActOf(r), x = by[a] || (by[a] = { n: 0, sp: 0 });
    x.n++; x.sp += r.burned || 0; sp += r.burned || 0;
  });
  return { n: (rows || []).length, sp, by };
}

/* ---------- Money at stake ---------- */
// Money at stake: what Burning money and Competing paths would save, each term counted once (the larger of the two).
// Overlap cost of a PROVISIONAL lead (no unit cost to prove it profitable) is kept apart (18 Nov audit: it was 94% of the
// figure, shown as if final): firm is what is sure; prov the provisional part, shown under it. burn: Burning money's term
// rows; groups: [{ prov (the lead is provisional), rows (its paths) }]. { firm, prov }.
function staStake(burn, groups) {
  const firm = new Map(), prov = new Map();
  (burn || []).forEach(r => firm.set(r.key, Math.max(firm.get(r.key) || 0, r.burned || 0)));
  (groups || []).forEach(g => (g.rows || []).forEach(r => {
    if (r.role !== 'other') return;
    const m = g.prov ? prov : firm;
    m.set(r.key, Math.max(m.get(r.key) || 0, r.excess || 0));
  }));
  let p = 0;
  prov.forEach((v, k) => { p += Math.max(0, v - (firm.get(k) || 0)); });
  return { firm: [...firm.values()].reduce((t, v) => t + v, 0), prov: p };
}

/* ---------- brand totals ---------- */
// Per brand over the model's window: the Sponsored Products ad spend, ad sales, orders and clicks of every keyword and target
// (the keyword-and-target report — the small terms are in it), and all the brands added up. { SP: { sp, s, o, c }, …, all }.
function adsBrandTotals(M) {
  const out = { all: { sp: 0, s: 0, o: 0, c: 0 } };
  M.brands.forEach(b => {
    const t = out[b] = { sp: 0, s: 0, o: 0, c: 0 };
    (staTgtsOf(b, M.win).rows || []).forEach(x => { t.sp += x.sp || 0; t.s += x.s || 0; t.o += x.o || 0; t.c += x.c || 0; });
    ['sp', 's', 'o', 'c'].forEach(k => { out.all[k] += t[k]; });
  });
  return out;
}

/* ---------- the small terms ---------- */
/* THE SMALL TERMS (30 Nov audit: $107K, 47% of ad spend, sat in "Not listed" while Burning money's alarm read as the whole
 * waste): search terms under 3 clicks with no order, which the backend keeps only as a total per brand — their clicks are not
 * split by campaign, so no verdict can be drawn for them yet. { sp, n, ad (the ad spend of the brands in view), on (a product,
 * campaign or stock filter is on: they cannot be split by it, so they are left out) }. */
function staSmall(L) {
  const M = L.M, V = L.V || staView(M);
  let sp = 0, n = 0;
  M.brands.forEach(b => {
    sp += (M.have[b] || {}).dropSpend || 0;
    n += (M.have[b] || {}).dropped || 0;
  });
  return { sp, n, ad: adsBrandTotals(M).all.sp, on: !!V.on };
}

/* ---------- the window and its dates ---------- */
// The data window as one short phrase for the status line: "settled 14 Oct – 12 Nov · last 7 days 13 – 19 Nov", or the
// 30-day fallback. M: a model (its brands and what each one has).
// Another window: "last 7 days 16 – 22 Nov · sales still coming in", "14 days 2 – 15 Nov".
function staWindowTxt(M) {
  const x = M.brands.map(b => M.have[b]).find(y => y && y.from) || {};
  if (M.win && M.win !== '30') {
    const noNeg = M.brands.some(b => (M.info[b] || {}).noNeg);
    return (M.win === '7' ? 'last 7 days' : staWinDef(M.win).t) + (x.from ? ' ' + staRange(x.from, x.to) : '')
      + (M.win === '7' ? ' · sales still coming in' : noNeg ? ' · last days still coming in' : '');
  }
  if (!M.settled) return 'last 30 days';
  const rw = ST.rec ? M.brands.map(b => ST.rec.d && ST.rec.d[b]).find(y => y && y.from) || ST.rec : null;
  return 'settled' + (x.from ? ' ' + staRange(x.from, x.to) : '') + ' (30 days)' + (rw && rw.from ? ' · last 7 days ' + staRange(rw.from, rw.to) : '');
}
/* ---------- a money tile's window and scope, and why two figures differ (Stage 4) ---------- */
// The page kit's pieces (core/page-kit.js, first on the page): f() drawn with them, or '' where the kit is not loaded (a bare
// test sandbox). Any other error still surfaces.
function adsKit(f) {
  try { return f(); } catch (e) { if (e && e.name === 'ReferenceError' && /^pk\w+ is not defined/.test(e.message)) return ''; throw e; }
}
// A model's window in a tile's words: "settled 14 Oct–12 Nov" (30 days, days 8–37), "calendar 23–29 Nov" (7 days, sales still
// coming in), "settled 2–15 Nov" (14 or 60 days whose last day is 8+ days back), "last 30 days" (no dates known).
function adsWinWords(M) {
  const W = adsWinOf(M), k = M.win || '30';
  if (!W.from) return k === '30' ? (M.settled ? 'settled' : 'last 30 days') : staWinDef(k).t;
  return pkWinTxt(k === '30' ? (M.settled ? 'settled' : 'calendar') : pkWinKind(W.to), W.from, W.to);
}
// The tag after a money tile's label: " · settled 14 Oct–12 Nov · both brands" (more: a last part, e.g. "filtered").
const adsScope = (M, more) => adsKit(() => pkScope(adsWinWords(M), pkBrandsTxt(M.brands), more));
// The small terms' spend of a model's brands (fewer than 3 clicks and no order: kept as a total per brand, not judged yet).
const adsSmallSp = M => M.brands.reduce((t, b) => t + ((M.have[b] || {}).dropSpend || 0), 0);
/* WHY BURNING MONEY AND N-GRAM'S WASTE DIFFER: one answer for the i on both boxes, worked out when it is opened, over the
 * window picked (shared by the two pages) and the brand of the page asking, before either page's other filters. */
function adsBurnWhyHtml(pick) {
  pick = pick || 'ALL';
  const keep = typeof STM !== 'undefined' ? STM : null;
  const M = staModel(pick, staWin());
  if (keep && keep !== M) STM = keep;
  const B = staBurnSum(M.rows.filter(r => r.cat === 'burn'));
  const G = typeof ngWasteFig === 'function' ? ngWasteFig(pick) : null;
  const dim = t => ` <span class="pk-dim">(${t})</span>`;
  const rows = [['Search Term Analysis · Burning money', staMoney0(B.sp) + dim(`${staInt(B.n)} term row${B.n === 1 ? '' : 's'}`),
    'only the part of a term row\'s spend that bought nothing: all of it where there was no sale, else what sits above break-even, the target ACoS or the brand limit. Judged term by term, in each ad group.']];
  if (G) rows.push(['N-Gram · Waste patterns', staMoney0(G.sp) + dim(`${staInt(G.n)} search term${G.n === 1 ? '' : 's'}, ${staInt(G.pats)} pattern${G.pats === 1 ? '' : 's'}`),
    'the WHOLE spend of every listed search term holding a word or phrase classed Waste (no sale on it across many terms, or over break-even), its sales included, each term counted once.']);
  return pkWhyHtml(rows, `${staEsc(adsWinWords(M))} · ${staEsc(pkBrandsTxt(M.brands))}, before each page's own filters. The same search-term report and window: N-Gram's is larger because it counts a term's whole spend and judges words across terms, not the part beyond break-even of each term. `
    + `Neither counts the small terms (${staMoney0(adsSmallSp(M))}, not judged yet).`);
}

/* WHY THE OVERVIEW'S OUT-OF-STOCK SPEND AND INVENTORY GUARD'S SPEND AT RISK DIFFER: one answer for the i on both, worked out
 * when it is opened, from each page's last figure (a page not opened yet this visit says so). ADS_OOS_FIG: the Overview's
 * "Out of stock, still spending" as its check last worked it out ({ v, n (SKUs), brands }); Inventory Guard's is its model
 * (IG_M: boxes.risk, boxes.riskN, b). */
let ADS_OOS_FIG = null;
function adsOosWhyHtml() {
  const O = ADS_OOS_FIG, G = typeof IG_M !== 'undefined' && IG_M && IG_M.boxes ? IG_M : null;
  const dim = t => ` <span class="pk-dim">(${t})</span>`;
  return pkWhyHtml([
    ['Overview · Out of stock, still spending', O ? staMoney0(O.v) + dim(`${staInt(O.n)} SKU${O.n === 1 ? '' : 's'}, ${staEsc(pkBrandsTxt(O.brands))}`) : '<span class="pk-dim">not worked out yet: open the Overview</span>',
      'money <b>already spent</b>: the last 30 days\' ad spend (the nightly ad-group figures) of running ads on SKUs whose FBA stock is 0 now and which still spent in the last full week. Per SKU, the whole 30 days, whatever day the stock ran out.'],
    ['Inventory Guard · Spend at risk, 7 days', G ? staMoney0(G.boxes.risk) + dim(`${staInt(G.boxes.riskN)} product${G.boxes.riskN === 1 ? '' : 's'}, ${staEsc(staBrandName(G.b))}`) : '<span class="pk-dim">not worked out yet: open Inventory Guard</span>',
      'money <b>about to be spent</b>: each product\'s ad spend of the last 7 days ÷ 7 × the days it will be out of stock in the next 7 (all 7 when it is out now, fewer when its cover runs out during the week). Per product (ASIN), at the stock read last.'],
  ], 'One looks back 30 days, the other 7 days ahead; one counts the SKUs out now, the other also the products running out this week, and Inventory Guard shows one brand at a time. Pausing the ads of the products out of stock lowers both.');
}

// The window's days, the same ones staWindowTxt names: { from, to, settled, win (its words for other pages) }.
function adsWinOf(M) {
  const x = M.brands.map(b => M.have[b]).find(y => y && y.from) || {};
  return { from: x.from || '', to: x.to || '', settled: !!M.settled,
    win: M.win && M.win !== '30' ? staWinDef(M.win).t : M.settled ? 'settled, days 8–37' : 'last 30 days (the settled report is missing)' };
}

/* ---------- Search Term Analysis's figures for the other pages ---------- */
/* SEARCH TERM ANALYSIS'S FIGURES FOR OTHER PAGES (30 Nov audit: the Overview's Money at stake read $24,883 over 30 Oct – 28
 * Nov, this page $1,712 over 23 Oct – 21 Nov). The Overview shows THIS page's figures, worked out exactly as the strip and the
 * boxes here work them out, over the 30-day window (settled: days 8–37, every sale in) and the brand(s) given — never this
 * page's own filters. Needs the data staLoad reads. { stake, prov, burn, burnN, from, to, settled, win (its words), tot
 * (adsBrandTotals) }. Kept per brand pick until a store it reads changes; the page's own model (STM) is left as it was, so a
 * page on another window is not made to build its model again. */
let ADS_FIG = { key: '', v: null };
function staNumbers(pick) {
  pick = pick || 'ALL';
  const key = [pick, ST.at, ST.set && ST.set.at, ST_RL.stamp, STS.stamp || 0, typeof COST_AT !== 'undefined' ? COST_AT : '', Object.keys((typeof COST !== 'undefined' && COST) || {}).length].join('|');
  if (ADS_FIG.key === key && ADS_FIG.v) return ADS_FIG.v;
  const keep = STM;
  const M = staModel(pick, '30');
  if (keep && keep !== M) STM = keep;
  const burn = M.rows.filter(r => r.cat === 'burn');
  const S = staStake(burn, M.groups.map(g => ({ prov: g.provisional, rows: g.paths })));
  const B = staBurnSum(burn);
  const W = adsWinOf(M);
  // small: the small terms' spend (not judged yet), said beside Money at stake (Stage 4).
  ADS_FIG = { key, v: { stake: S.firm, prov: S.prov, burn: B.sp, burnN: B.n, from: W.from, to: W.to, settled: W.settled, small: adsSmallSp(M),
    win: M.settled ? 'settled, days 8–37' : 'last 30 days (the settled report is missing)', tot: adsBrandTotals(M), brands: M.brands.slice() } };
  return ADS_FIG.v;
}

/* ---------- target and break-even, per brand ---------- */
// The brands of a list with neither unit costs nor a target ACoS in Lists & settings: judged against no target.
const staNoTgtBrands = brands => (ST.costs ? [] : (brands || []).filter(b => !staFb(b)));
// The target and break-even of one product, from the one place every view reads (staModel per ad group does the same):
// its unit cost (Overview's lines: ADSX.lines), else the brand's own in Lists & settings (staFb), else none.
// { tgt, be, src: 'cost' | 'list' } or null.
function staTgtOf(b, asin) {
  let ln = null;
  try { ln = asin && typeof ADSX !== 'undefined' && ADSX.lines ? ADSX.lines(asin) : null; } catch (e) { ln = null; }
  if (ln && ln.tgt != null) return { tgt: ln.tgt, be: ln.be != null ? ln.be : null, src: 'cost' };
  const f = staFb(b);
  return f ? { tgt: f.tgt, be: f.be, src: 'list' } : null;
}
// A brand's own target and break-even for products without a unit cost (Lists & settings), or null. Either one is enough:
// target only → break-even = target + overhead + salary; break-even only → target = break-even − those (at least 1%).
function staFb(b) {
  const S = staSet(b), ohSal = (PF_MODEL.oh || 0) + (PF_MODEL.sal || 0);
  const t = Number(S.fallbackTgt) > 0 ? Number(S.fallbackTgt) : null, e = Number(S.fallbackBe) > 0 ? Number(S.fallbackBe) : null;
  if (!t && !e) return null;
  const tgt = t || Math.max(1, e - ohSal), be = Math.max(e || t + ohSal, tgt);
  return { tgt, be, setBe: !!e };
}
const staFbTxt = b => { const f = staFb(b); return f ? `${Math.round(f.tgt)}% target · ${Math.round(f.be)}% break-even` : 'no target'; };
// Per brand: the term rows of the window with orders that are not judged for want of a target (r.noTgt). { brand: n }.
function staNoTgtCount(M) {
  const n = {};
  M.brands.forEach(b => { n[b] = 0; });
  M.rows.forEach(r => { if (r.noTgt) n[r.brand] = (n[r.brand] || 0) + 1; });
  return n;
}

/* ---------- where the data ends ---------- */
/* WHERE THE SALES FIGURES END (30 Nov audit: "Last complete week" with sales only to 23 Nov read ▼63%). A period is complete
 * only when every one of its days has sales figures — not merely when its last day is past: a nightly run that is stuck leaves
 * the newest days empty, and a week holding one day of sales is not a week. tSalesEnd: the last day with sales for EVERY brand
 * in view (the earliest of their last days); '' when none has any. tSalesBehind: that day, when it is before yesterday (the
 * pages say "sales data ends 23 Nov"); '' when the figures are up to date. */
function tSalesEnd(brands) {
  let end = '';
  (brands || tBrands()).forEach(b => {
    let last = '';
    Object.entries((TREND.d || {})[b] || {}).forEach(([day, v]) => {
      if (v && ((v[T_I.sales] || 0) > 0 || (v[T_I.units] || 0) > 0) && day > last) last = day;
    });
    if (last && (!end || last < end)) end = last;     // a brand with no sales at all says nothing about where they end
  });
  return end;
}
function tSalesBehind(brands) {
  const end = tSalesEnd(brands);
  return end && end < sdShift(sdToday(), -1) ? end : '';
}
// "23 Nov" for a yyyy-mm-dd day (its own month names: the bar is drawn on pages that load no other Ads file first).
const ADS_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const tDayTxt = d => (d ? `${Number(d.slice(8, 10))} ${ADS_MON[Number(d.slice(5, 7)) - 1]}` : '');

/* THE "DATA AS OF" BAR (30 Nov 2026), one look on every Ads page — Overview, Product Performance, Search Term Analysis, N-Gram,
 * Placement, PPC History — in place of each page's own. Per brand: the last day of SALES figures and of AD figures in last night's
 * run (the backend's 'daily' and 'ads' caches: the run every page's figures come from), red when either is more than
 * ADS_ASOF_OLD days old ("Sales data ends 23 Nov — the nightly job may be stuck"). Under it, where Search Term Analysis's data
 * is loaded, the shared figures — the window, Money at stake, Burning money and each brand's ad spend — read from staNumbers,
 * so every page shows the same ones. The two caches are read once per session (every ten minutes at most), or handed over by
 * the Overview's nightly merge (adsAsOfTake), and every bar on screen is drawn again when they land. */
const ADS_ASOF_OLD = 2;
// st: idle / loading / ready / failed; d: brand → { sales, ads } (the last day each holds); bars: element id → { brands, pick }.
const ADS_ASOF = { st: 'idle', d: {}, at: 0, err: '', p: null, bars: new Map() };
// Last night's two caches, as baCall answers them (either may be null): the last day with figures per brand.
function adsAsOfTake(daily, ads) {
  const d = {};
  const last = (src, b, has) => Object.entries(((src && src.data && src.data.d) || {})[b] || {}).reduce((m, [day, v]) => (v && has(v) && day > m ? day : m), '');
  ['SP', 'CPC'].forEach(b => {
    d[b] = { sales: last(daily, b, v => (v[0] || 0) > 0 || (v[1] || 0) > 0), ads: last(ads, b, v => (v[0] || 0) > 0 || (v[1] || 0) > 0 || (v[2] || 0) > 0) };
  });
  Object.assign(ADS_ASOF, { st: 'ready', d, at: Date.now(), err: '' });
  adsAsOfRepaint();
}
function adsAsOfLoad() {
  if (ADS_ASOF.st === 'loading' || (ADS_ASOF.st === 'ready' && Date.now() - ADS_ASOF.at < 600000)) return ADS_ASOF.p || Promise.resolve();
  ADS_ASOF.st = 'loading';
  const get = name => baCall({ cache: name }).then(r => ({ r }), e => ({ e: String((e && e.message) || e) }));
  ADS_ASOF.p = Promise.all([get('daily'), get('ads')]).then(([a, b]) => {
    if (a.e && b.e) {
      Object.assign(ADS_ASOF, { st: 'failed', err: a.e, at: Date.now() });
      adsAsOfRepaint();
    } else adsAsOfTake(a.r || null, b.r || null);
  });
  return ADS_ASOF.p;
}
// Days from a yyyy-mm-dd day to today in Pacific time (Amazon's day); null when there is no day.
const adsAge = d => (d ? Math.round((Date.parse(sdToday() + 'T00:00:00Z') - Date.parse(d + 'T00:00:00Z')) / 864e5) : null);
const adsLate = d => !d || adsAge(d) > ADS_ASOF_OLD;
const adsEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const adsMoney = v => '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
const adsBrandName = b => (b === 'SP' ? 'Ridhi' : b === 'CPC' ? 'Cotton Print Club' : b);
// May this account see Search Term Analysis's figures (the right that page needs)?
const adsCanSt = () => typeof ME !== 'undefined' && !!ME && (ME.admin || (ME.tabs || []).includes('st'));
// The shared figures' line, when Search Term Analysis's data is in (staNumbers); a button to read it where it is not.
function adsFigLine(pick) {
  if (!adsCanSt() || typeof staNumbers !== 'function') return '';
  if (!(ST.loaded && ST.extra)) {
    return `<span class="ads-asof-f">Search-term figures: <button type="button" class="ads-asof-load" data-adsfig="1"${typeof STA_LOADING !== 'undefined' && STA_LOADING ? ' disabled' : ''}>`
      + `${typeof STA_LOADING !== 'undefined' && STA_LOADING ? 'reading…' : 'show them'}</button></span>`;
  }
  let N;
  try { N = staNumbers(pick); } catch (e) { return ''; }
  const days = N.from ? `${tDayTxt(N.from)} – ${tDayTxt(N.to)}` : '';
  const spend = N.brands.map(b => `${adsEsc(adsBrandName(b))} ${adsMoney((N.tot[b] || {}).sp)}`).join(' · ');
  return `<span class="ads-asof-f" title="Search Term Analysis's figures, the same on every Ads page: its 30-day window (settled: days 8 to 37 ago, every sale in), Money at stake and Burning money as that page counts them, and each brand's Sponsored Products ad spend over those days.">`
    + `<em>Search terms</em> ${adsEsc(N.win)} · <b class="ads-asof-days">${adsEsc(days)}</b>`
    + ` · Money at stake <b class="ads-asof-stake">${adsMoney(N.stake)}</b>`
    + (N.small >= 1 ? ` <span class="ads-asof-small" title="Search terms with fewer than 3 clicks and no order: the backend keeps them only as a total per brand, so no verdict can be drawn for them yet.">+ ${adsMoney(N.small)} in small terms not judged yet</span>` : '')
    + ` · Burning money <b class="ads-asof-burn">${adsMoney(N.burn)}</b> on ${N.burnN.toLocaleString('en-US')} ${N.burnN === 1 ? 'term row' : ADS_UNITS.rows}`
    + ` · ad spend <b class="ads-asof-tot">${spend}</b></span>`;
}
// The bar for some brands ('SP' / 'CPC'), and the brand pick its shared figures are for ('ALL', 'SP', 'CPC').
function adsAsOfHtml(brands, pick) {
  const A = ADS_ASOF;
  const fig = adsFigLine(pick || (brands.length > 1 ? 'ALL' : brands[0]));
  if (A.st !== 'ready') {
    const bad = A.st === 'failed';
    return `<div class="ads-asof${bad ? ' is-late' : ''}" role="status"><span class="ads-asof-h">Data as of</span>`
      + `<span class="ads-asof-i">${bad ? 'last night\'s run could not be read: ' + adsEsc(A.err) : 'reading last night\'s run…'}</span>${fig}</div>`;
  }
  const late = [];
  const items = brands.map(b => {
    const x = A.d[b] || {}, sl = adsLate(x.sales), al = adsLate(x.ads);
    if (sl) late.push({ b, k: 'Sales', d: x.sales });
    if (al) late.push({ b, k: 'Ad', d: x.ads });
    const day = (d, l) => `<em${l ? ' class="ads-asof-old"' : ''}>${d ? adsEsc(tDayTxt(d)) : 'none'}</em>`;
    // Stage 6: a dot per source, red when its data is late (core/page-kit.js's data line look).
    return `<span class="ads-asof-i${sl || al ? ' is-late' : ''}"><i class="pk-dot" aria-hidden="true"></i><b>${adsEsc(adsBrandName(b))}</b> sales to ${day(x.sales, sl)} · ads to ${day(x.ads, al)}</span>`;
  }).join('');
  // "Sales data ends 23 Nov — the nightly job may be stuck": one line, the brand named only when the brands differ.
  const say = k => {
    const xs = late.filter(x => x.k === k);
    if (!xs.length) return '';
    const same = xs.every(x => x.d === xs[0].d) && xs.length === brands.length;
    const one = x => (x.d ? `${k.toLowerCase()} data ends ${tDayTxt(x.d)}` : `no ${k.toLowerCase()} data`);
    return same ? one(xs[0]) : xs.map(x => `${adsBrandName(x.b)}: ${one(x)}`).join(', ');
  };
  const warn = [say('Sales'), say('Ad')].filter(Boolean).join('; ');
  return `<div class="ads-asof${late.length ? ' is-late' : ''}" role="status"><span class="ads-asof-h">Data as of</span>${items}`
    + (warn ? `<span class="ads-asof-w">${adsEsc(warn.charAt(0).toUpperCase() + warn.slice(1))} — the nightly job may be stuck</span>` : '')
    + fig + '</div>';
}
// Draw the bar into element id, and again whenever the data lands (the page calls it each time it draws).
function adsAsOfPaint(id, brands, pick) {
  const el = typeof $ === 'function' ? $(id) : null;
  if (!el) return;
  ADS_ASOF.bars.set(id, { brands: (brands && brands.length ? brands : ['SP', 'CPC']).slice(), pick });
  el.innerHTML = adsAsOfHtml(ADS_ASOF.bars.get(id).brands, pick);
  el.classList.remove('hide');
  if (ADS_ASOF.st === 'idle' || (ADS_ASOF.st !== 'loading' && Date.now() - ADS_ASOF.at > 600000)) adsAsOfLoad();
}
function adsAsOfRepaint() {
  ADS_ASOF.bars.forEach((x, id) => {
    const el = $(id);
    if (el) el.innerHTML = adsAsOfHtml(x.brands, x.pick);
  });
}
// "Show them": read Search Term Analysis's data (staLoad, the one load that page, N-Gram and Placement share), then redraw.
if (typeof document !== 'undefined' && document && document.addEventListener) {
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest ? e.target.closest('[data-adsfig]') : null;
    if (!b || typeof staLoad !== 'function') return;
    b.disabled = true;
    b.textContent = 'reading…';
    staLoad().then(adsAsOfRepaint, adsAsOfRepaint);
  });
}
