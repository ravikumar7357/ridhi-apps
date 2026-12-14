/* ================= ADVERTISING · INVENTORY GUARD: ad actions from stock (2 Dec 2026) =================
 * Screen: Advertising › 3 · Plan › Inventory Guard (tab 'invguard', pane paneInvguard; core/nav.js calls ensureInvGuard). It
 * comes with Search Term Analysis's right (TAB_INHERIT invguard: 'st'). Cards in Search Term Analysis's look, each ending in an
 * action — Apply (through the existing Apply path, only when its switches allow it), Send to review, the bulk file — a product
 * table, a 14-day forecast and a drawer per product.
 *
 * EVERY NUMBER FROM A STORE ANOTHER PAGE ALREADY USES, through that page's own loader (IG_SRC below names each; nothing here
 * calls the backend or parses a cache a second time), so this page never disagrees with them:
 *   stock      VI.data.stock[brand] — viLoad (sales/sales-insight.js), the Forecast's and Sales Alerts' read of Firestore
 *              stock/{brand}: m = fulfillable per SKU, in = inbound [working, shipped, receiving] per SKU (absent = unknown),
 *              at = when it was saved, skuOf = ASIN → SKUs (the Listing Health snapshot: THE JOIN, see igJoin).
 *              FC TRANSFER is NOT in that document: shown "—" and the cards that need it offer no action, until the stock
 *              document carries rsv = { sku: [fcTransfer, fcProcessing] } (viLoad passes it through when it is there).
 *   units      WDAY (filled by PPC & Organic's wNightly from the nightly 'dailyAsin' and 'adsAsinDay' caches), summed with
 *   ad figures Product Performance's own pxPlan + pxSumAsin (ads/ppc-new.js): units, sales, ad spend, ad sales per ASIN, the
 *              same days, the same Pacific day, the same attribution. 45 days are kept: a longer window is cut to them.
 *   product    ST.ag[brand].rows — Search Term Analysis's read of the 'adGroup' cache (staLoad): one row per advertised
 *   ads        SKU in an ad group, its 30-day impressions / clicks / spend / sales (Amazon's advertised-product report) and
 *              its state (E running, a ad paused, g ad group paused, c campaign paused, A archived). NO ad id in it.
 *   campaigns  ST.ent through staEnt(brand) — the 'adEntities' cache: campaign name / state / budget, ad group default bid,
 *              keyword and target bids (the ids every Apply call needs).
 *   brand      TREND (the Advertising Overview's store, loadTrends / tNightly): the brand's 7-day ad spend and ad sales.
 *   age        AGE (Inventory Age's loadAgeCache), when this account may read it: old stock flags an overstock.
 *   deals      the Deal Calendar's D_EVENTS / D_PLAN (loadDeals), dPlanSpan, dBrandOf.
 *   settings   Lists & settings (adsSettings/{brand}, staSet(b).ig, IG_DEF).
 * FRESHNESS: each source's time is in the "data as of" bar; stock older than 24 h, or a source missing, and the cards that need
 * it say so and offer no action. Missing is never zero.
 * NOTHING REACHES AMAZON unless Search Term Analysis's Apply switches allow it (config/adsApply on + the person's adsApply
 * right): the same staApplyCfg / staApplyOn / adsPost, dry run first, every call with expect and undo, every change a review
 * item (kind 'stock', reason 'stock') with its trail in PPC History. Search Term Analysis's own Apply and Download take these
 * items too (staApiCall / staBulkRow hand kind 'stock' to igApiCall / igBulkRow). Demo data like Dayparting's: made-up stores,
 * nothing saved, sent or applied.
 * Main functions: igSources, igModel (pure), igCards, igApiCall, igBulkRow, igApply, igSend, ensureInvGuard, renderInvGuard. */

const IG_NAME = 'Inventory Guard';
// The thresholds' defaults (Lists & settings → Inventory Guard, per brand).
const IG_DEF = { win: 30, low: 5, watch: 10, ready: 20, zeroImp: 7, over: 90, inbound: 7, budget: 10, bid: 0.5 };
const IG_WINS = [7, 14, 30, 60];
const IG_STALE_H = 24;          // stock older than this: no pause offered
const IG_LOWER = 0.3;           // Low cover: bids −30%
const IG_RAISE = 0.15;          // Overstock: bids +15% (never above the target)
const IG_CARDS = [
  ['oos', 'Out of stock, still advertised'], ['fc', 'In FC transfer'], ['low', 'Low cover'], ['back', 'Back in stock'],
  ['ready', 'Ready to advertise'], ['over', 'Overstock'], ['camp', 'Campaign safety'],
];
// The Ads API (v3) paths the actions use. productAds and the create chain are NOT yet allowed by the backend's Apply route.
const IG_CT = { ad: 'application/vnd.spProductAd.v3+json', cp: 'application/vnd.spCampaign.v3+json', ag: 'application/vnd.spAdGroup.v3+json' };
// f: the filter row (IG_F_DEF); shown: recommendations shown per card; open: the change lists opened; touched: the person ticked
// or unticked something (the selection bar shows only then — the default ticks live on each recommendation's own buttons).
const IG = { brand: 'SP', q: '', box: '', sort: { k: 'cover', dir: 1 }, ticks: {}, sel: '', fday: -1, msg: '', demo: false, loaded: false, loading: null, err: '',
  f: { ads: '', cover: '', cmin: '', cmax: '', sell: '', act: true, deal: false, sort: 'out', parent: '' }, shown: {}, open: {}, touched: false };
let IG_M = null;   // the model of the last draw

/* ---------- settings ---------- */
const igSet = b => Object.assign({}, IG_DEF, ((typeof staSet === 'function' ? staSet(b) : null) || {}).ig || {});
// Lists & settings' Inventory Guard fields (search-terms.js staSetDraw draws them, staSetOk reads them back with igSetRead).
function igSetFieldsHtml(S) {
  const s = Object.assign({}, IG_DEF, (S && S.ig) || {});
  const f = (id, label, v, min, max, step, tip) => `<div class="sta-f"><label for="${id}">${label}</label><input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${v}"><small>${tip}</small></div>`;
  return `<h4 class="ig-seth">${IG_NAME}</h4><div class="ig-setgrid">`
    + `<div class="sta-f"><label for="igSetWin">Velocity window (days)</label><select id="igSetWin">${IG_WINS.map(n => `<option value="${n}"${s.win === n ? ' selected' : ''}>${n}</option>`).join('')}</select><small>Units sold ÷ days.</small></div>`
    + f('igSetLow', 'Low-cover days', s.low, 1, 60, 1, 'Below this: pause or lower bids.')
    + f('igSetWatch', 'Watch-cover days', s.watch, 1, 90, 1, 'Below this: on the watch list.')
    + f('igSetReady', 'Ready to advertise (units)', s.ready, 1, 1000, 1, 'Fulfillable at least this with no impressions.')
    + f('igSetZero', 'Zero-impression days', s.zeroImp, 1, 30, 1, 'Wanted window (Amazon\'s report Sellora holds is 30 days).')
    + f('igSetOver', 'Overstock cover (days)', s.over, 10, 720, 1, 'Above this: push.')
    + f('igSetIn', 'Inbound counted within (days)', s.inbound, 1, 60, 1, 'Needs an arrival date.')
    + f('igSetBudget', 'New campaign budget ($/day)', s.budget, 1, 1000, 1, 'Create campaign\'s default.')
    + f('igSetBid', 'New campaign default bid ($)', s.bid, 0.02, 20, 0.01, 'Create campaign\'s default.') + '</div>';
}
function igSetRead(S) {
  const s = Object.assign({}, IG_DEF, (S && S.ig) || {});
  const n = (id, k, min, max) => { const el = typeof $ === 'function' ? $(id) : null; const v = el ? Number(el.value) : NaN; if (v >= min && v <= max) s[k] = v; };
  n('igSetWin', 'win', 7, 60); n('igSetLow', 'low', 1, 60); n('igSetWatch', 'watch', 1, 90); n('igSetReady', 'ready', 1, 1000); n('igSetZero', 'zeroImp', 1, 30);
  n('igSetOver', 'over', 10, 720); n('igSetIn', 'inbound', 1, 60); n('igSetBudget', 'budget', 1, 1000); n('igSetBid', 'bid', 0.02, 20);
  if (!IG_WINS.includes(s.win)) s.win = IG_DEF.win;
  if (s.watch < s.low) s.watch = s.low;
  return s;
}

/* ---------- the sources: the other pages' stores (or the demo's own) ---------- */
// The ages of the stores, as each says it.
const igHours = iso => { const t = Date.parse(iso || ''); return isFinite(t) ? (Date.now() - t) / 3600000 : null; };
// A store's time as the page says it ("2 Dec, 09:14"), '' when unknown.
const igWhen = iso => { const t = Date.parse(iso || ''); return isFinite(t) ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
// S: { today, stock, days(a, lo, hi), day(a, d), wFrom, wAt, ag, ent(b), trend, age, ev, rl, set(b), demo }
function igSources() {
  if (IG.demo && IG.demoS) return IG.demoS;
  const today = sdToday();
  return {
    today, demo: false,
    stock: (typeof VI !== 'undefined' && VI.data && VI.data.stock) || {},
    // Product Performance's own sum for a date range (WDAY via pxPlan / pxSumAsin): { u, rev, spend, adSales, cl, has }.
    days: (a, lo, hi) => { const p = pxPlan(lo, hi); return p.src === 'day' ? pxSumAsin(a, p) : null; },
    day: (a, d) => ((WDAY.rows[a] || {}).days || {})[d] || null,
    wFrom: WDAY.from || '', wAt: WDAY.at || '',
    ag: (typeof ST !== 'undefined' && ST.ag) || {}, entAt: (typeof ST !== 'undefined' && ST.ent && ST.ent.at) || '',
    ent: b => { try { return staEnt(b); } catch (e) { return null; } },
    trend: typeof TREND !== 'undefined' ? TREND : null,
    age: typeof AGE !== 'undefined' ? AGE : {},
    ev: igEventSrc(),
    rl: (typeof ST_RL !== 'undefined' && ST_RL.items) || [],
    set: igSet,
  };
}
function igEventSrc() {
  let bmap = new Map();
  try { bmap = dBrandOf(); } catch (e) { /* Listing Health / BSR not read: brand not known */ }
  return { events: typeof D_EVENTS !== 'undefined' ? D_EVENTS : {}, plan: typeof D_PLAN !== 'undefined' ? D_PLAN : {}, brandOf: p => bmap.get(String(p).toUpperCase()) || '' };
}

/* ---------- the join: SKU ↔ ASIN ↔ brand ---------- */
/* Listing Health's snapshot, as viLoad passes it (stock[b].skuOf: ASIN → SKUs — the mapping the Forecast and Product
 * Performance's pxLookup use). FNSKU: none of Sellora's stores holds it. Rows that do not join are counted and listed:
 * a stock SKU with no ASIN, an advertised SKU with no stock record. */
function igJoin(S, b) {
  const st = S.stock[b] || null, prods = new Map(), skuAsin = new Map(), lost = { stockNoAsin: [], adNoStock: [] };
  if (st) Object.entries(st.skuOf || {}).forEach(([a, skus]) => (skus || []).forEach(s => skuAsin.set(s, a)));
  const prod = a => prods.get(a) || prods.set(a, { brand: b, asin: a, skus: [], ads: [] }).get(a);
  if (st) Object.keys(st.m || {}).forEach(sku => { const a = skuAsin.get(sku); if (a) { const p = prod(a); if (!p.skus.includes(sku)) p.skus.push(sku); } else lost.stockNoAsin.push(sku); });
  (((S.ag || {})[b] || {}).rows || []).forEach(r => {
    const a = String(r.a || '').toUpperCase() || skuAsin.get(r.sku);
    if (!a) return;
    const p = prod(a);
    p.ads.push(r);
    if (st && r.sku && !(r.sku in (st.m || {})) && !lost.adNoStock.includes(r.sku)) lost.adNoStock.push(r.sku);
  });
  return { prods, lost };
}

/* ---------- the model (pure: S in) ---------- */
const IG_STATE = { E: 'Enabled', a: 'Ad paused', g: 'Ad group paused', c: 'Campaign paused', A: 'Archived', '?': 'Unknown' };
const igRunning = r => r.st === 'E';
const igSum = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
// Velocity: units in the window ÷ its days (Sellora keeps no daily stock history, so days at 0 stock cannot be taken out:
// said on the page). The window is cut to the days WDAY holds.
function igVelocity(S, a, win) {
  const hi = sdShift(S.today, -1);
  let lo = sdShift(S.today, -win);
  let cut = false;
  if (S.wFrom && lo < S.wFrom) { lo = S.wFrom; cut = true; }
  const days = Math.round((Date.parse(hi) - Date.parse(lo)) / 864e5) + 1;
  const x = days > 0 ? S.days(a, lo, hi) : null;
  if (!x || !x.has) return { v: null, u: null, days, lo, hi, cut };
  // the ad figures as Product Performance's sum names them (cl, adO, adU; adTo: the last day its ad report covers), else a demo's
  return { v: x.u / days, u: x.u, rev: x.rev, sp: x.spend, as: x.adSales, o: x.adO != null ? x.adO : x.adOrders, c: x.cl != null ? x.cl : x.clicks, au: x.adU != null ? x.adU : null,
    adTo: x.adTo || '', days, lo, hi, cut };
}
/**
 * The page's model for one brand: { products: [...], cards: { key: [rows] }, boxes, forecast, lost, fresh, notes }.
 * A product: { asin, skus, title, ful, fc (null: not stored), inb (shipped + receiving; null: unknown), v, v7, trend, cover,
 * coverIn, outDate, ads: [...], spend7, sales7, acos7, imp30, price, card, why, deal, tgt }.
 */
function igModel(S, b) {
  const set = S.set(b), st = S.stock[b] || null, J = igJoin(S, b), E = S.ent(b);
  const fresh = !!st && st.at && igHours(st.at) != null && igHours(st.at) <= IG_STALE_H;
  const fcKnown = !!(st && st.rsv);
  const adsOk = !!(E && ((S.ag || {})[b] || {}).rows);
  const hi7 = sdShift(S.today, -1), lo7 = sdShift(S.today, -7);
  const T = (typeof staTgtOf === 'function') ? a => { try { return staTgtOf(b, a); } catch (e) { return null; } } : () => null;
  const dealsSoon = igDeals(S, b);
  // Which ASINs each ad group advertises (a bid is lowered only where the product is the only one).
  const agAsins = new Map();
  (((S.ag || {})[b] || {}).rows || []).forEach(r => { const x = agAsins.get(r.ag) || agAsins.set(r.ag, new Set()).get(r.ag); x.add(String(r.a || '').toUpperCase()); });
  const products = [...J.prods.values()].map(p => {
    const m = (st && st.m) || {};
    const known = p.skus.filter(s => s in m);
    const ful = known.length ? igSum(known, s => m[s]) : null;
    const fc = fcKnown ? igSum(p.skus, s => ((st.rsv[s] || [])[0]) || 0) : null;
    const inb = st && st.in ? igSum(p.skus, s => { const v = st.in[s]; return Array.isArray(v) ? (v[1] || 0) + (v[2] || 0) : 0; }) : null;
    const V = igVelocity(S, p.asin, set.win), V7 = igVelocity(S, p.asin, 7);
    const v = V.v, onHand = ful == null ? null : ful + (fc || 0);
    const cover = onHand == null || v == null ? null : v > 0 ? onHand / v : Infinity;
    const coverIn = cover == null || inb == null ? null : v > 0 ? (onHand + inb) / v : Infinity;
    const x7 = S.days(p.asin, lo7, hi7) || {};
    const spend7 = x7.spend == null ? null : x7.spend, sales7 = x7.adSales == null ? null : x7.adSales;
    const imp30 = p.ads.length ? igSum(p.ads, r => r.i) : 0;
    const price = V.u > 0 && V.rev > 0 ? V.rev / V.u : null;
    const daysOut7 = cover == null || !isFinite(cover) ? 0 : Math.max(0, Math.min(7, 7 - Math.floor(cover)));
    return Object.assign(p, { ful, fc, inb, v, v7: V7.v, trend: v > 0 && V7.v != null ? (V7.v - v) / v : null, win: V, cover, coverIn,
      outDate: ful !== 0 && cover != null && isFinite(cover) ? sdShift(S.today, Math.floor(cover)) : '', outNow: ful === 0,
      org: V.rev != null && V.as != null ? Math.max(0, V.rev - V.as) : null, spend7, sales7, acos7: sales7 > 0 && spend7 != null ? spend7 / sales7 * 100 : null,
      imp30, price, risk7: spend7 == null ? null : spend7 / 7 * daysOut7, daysOut7, deal: dealsSoon.get(p.asin) || dealsSoon.get(igParent(p.asin)) || '', tgt: T(p.asin),
      card: '', why: '', title: igTitle(p.asin), age: igAge(S, b, p),
      cpn: p.ads.map(r => (E && E.cp && E.cp[r.cid] ? E.cp[r.cid][0] : '')).join(' ') });   // its campaigns' names (the search finds them)
  });
  // --- the cards: one product in ONE card (this order); campaign safety is per campaign ---
  const cards = Object.fromEntries(IG_CARDS.map(([k]) => [k, []]));
  const openKeys = new Set(S.rl.filter(x => ['review', 'approved', 'exported', 'applying'].includes(x.status)).map(x => x.key));
  const paused = igStockPauses(S, b);
  const L = set.low, W = set.watch;
  const coverOf = (n, p) => (p.v > 0 ? n / p.v : n > 0 ? Infinity : 0);
  products.forEach(p => {
    const why = (k, t) => { p.card = k; p.why = t; };
    const run = p.ads.filter(igRunning), stopped = p.ads.filter(r => r.st === 'a');
    if (p.ful == null) return;
    if (p.ful === 0 && p.fc === 0 && run.length) why('oos', 'No fulfillable units and none in FC transfer, but its product ads still run.');
    else if (p.ful === 0 && p.fc == null && run.length) why('oos', 'No fulfillable units, its product ads still run. FC transfer is not stored in Sellora: check Seller Central before pausing.');
    else if (p.fc > 0 && coverOf(p.ful, p) < L && coverOf(p.ful + p.fc, p) >= L) why('fc', `Few or no fulfillable units, but ${staInt(p.fc)} in FC transfer coming back within days (covering ${igDays(p.cover)}): keep it advertised.`);
    else if (paused.has(p.asin) && p.cover != null && p.cover >= L) why('back', `Sellora paused it for stock; it now covers ${igDays(p.cover)}.`);
    else if (p.cover != null && p.cover > 0 && p.cover < L && run.length) why('low', `Covers ${igDays(p.cover)} at ${igVel(p.v)} a day: under ${L} days.`);
    else if (p.ful >= set.ready && p.imp30 === 0) why('ready', igReadyWhy(p, E));
    else if (p.cover != null && p.cover > set.over && p.v > 0) why('over', `Covers ${igDays(p.cover)}: over ${set.over} days.${p.age && p.age.old ? ` ${staInt(p.age.old)} units are 181+ days old.` : ''}`);
    else if (p.cover != null && p.cover >= L && p.cover < W) { p.card = 'watch'; p.why = `Covers ${igDays(p.cover)}: watch (under ${W} days).`; }
  });
  // --- each card's rows (with what is ticked, and why not) ---
  const need = { stock: !!st, fresh, fc: fcKnown, ads: adsOk };
  const block = (k, p) => {
    if (!need.stock) return 'No stock data readable (Forecast / Listing Health rights)';
    if (!need.ads) return 'Ads entities or product ads not read';
    if (['oos', 'low', 'camp'].includes(k) && !need.fresh) {
      return igHours(st.at) == null ? 'The stock\'s time is unknown: no pause until it is known' : `Stock data is ${Math.round(igHours(st.at))} h old (read ${igWhen(st.at)}; a pause needs it under ${IG_STALE_H} h): no pause from stale stock`;
    }
    if (['oos', 'fc', 'camp'].includes(k) && !need.fc) return 'FC transfer is not stored in Sellora\'s stock data: cannot tell out of stock from in transfer';
    return '';
  };
  const rowsOf = (p, list, act) => list.map(r => {
    const cp = E && E.cp ? E.cp[r.cid] : null, ag = E && E.ag ? E.ag[r.ag] : null;
    const key = `stk:${act}:${r.ag}:${r.sku}`;
    const protect = cp && STA_LAUNCH.test(cp[0] || '') ? 'Launch / ranking campaign: left alone (Search Term Analysis\'s rule)' : '';
    const inRev = openKeys.has(key) ? 'Already in the review list' : '';
    const deal = act.startsWith('pause') && p.deal ? `Deal starts ${staShortDay(p.deal.split('|')[0])}: check stock before pausing` : '';
    return { act, asin: p.asin, sku: r.sku, cid: r.cid, ag: r.ag, cn: cp ? cp[0] : r.cid, cpSt: cp ? cp[1] : '', agn: ag ? ag[1] : r.ag, st: r.st, i: r.i, c: r.c, sp: r.sp, s: r.s,
      key, note: protect || inRev || deal, tick: !protect && !inRev && !deal };
  });
  products.forEach(p => {
    const k = p.card;
    if (!k || k === 'watch') return;
    const B = block(k, p);
    let rows = [];
    if (k === 'oos' || k === 'low') rows = rowsOf(p, p.ads.filter(igRunning), 'pause-ad');
    if (k === 'fc' || k === 'back') rows = rowsOf(p, p.ads.filter(r => r.st === 'a'), 'enable-ad');
    if (k === 'ready') rows = p.ads.length ? rowsOf(p, p.ads.filter(r => r.st === 'a'), 'enable-ad').concat(rowsOf(p, p.ads.filter(r => r.st === 'c'), 'enable-cp'))
      : [{ act: 'create', asin: p.asin, sku: p.skus[0] || '', key: `stk:create:${b}:${p.skus[0] || p.asin}`, cn: `Sellora auto · ${staBrandName(b)} · ${p.skus[0] || p.asin}`, agn: 'one ad group', tick: true, note: '' }];
    if (k === 'over') rows = rowsOf(p, p.ads.filter(r => r.st === 'a'), 'enable-ad').concat(igBidRows(p, E, +IG_RAISE, null, openKeys));
    if (k === 'low') rows = rows.concat(igBidRows(p, E, -IG_LOWER, agAsins, openKeys));
    rows.forEach(r => { if (B) { r.tick = false; r.note = B; r.blocked = true; } if (r.act === 'create' && openKeys.has(r.key)) { r.tick = false; r.note = 'Already in the review list'; } });
    cards[k].push({ p, rows, block: B });
  });
  // Low cover: pause OR lower bids, the person picks per product (pause ticked by default; bids unticked).
  cards.low.forEach(c => c.rows.forEach(r => { if (r.act === 'bid') r.tick = false; }));
  // Campaign safety: a running campaign whose every product is out of stock (none in transfer) or paused for stock.
  const byCp = new Map();
  products.forEach(p => p.ads.forEach(r => { const l = byCp.get(r.cid) || byCp.set(r.cid, []).get(r.cid); if (!l.includes(p)) l.push(p); }));
  byCp.forEach((ps, cid) => {
    const cp = E && E.cp ? E.cp[cid] : null;
    if (!cp || !/ENABLED/i.test(cp[1] || '')) return;
    // a product Sellora paused counts only while it is still short: once back in stock, card 5 enables it (not a campaign pause)
    if (!ps.every(p => (p.ful === 0 && p.fc === 0) || (paused.has(p.asin) && p.card !== 'back'))) return;
    const B = block('camp');
    const key = `stk:pause-cp:${cid}`;
    const deal = ps.find(p => p.deal);
    const note = B || (openKeys.has(key) ? 'Already in the review list' : STA_LAUNCH.test(cp[0] || '') ? 'Launch / ranking campaign: left alone'
      : deal ? `Deal starts ${staShortDay(deal.deal.split('|')[0])}: check stock before pausing` : '');
    cards.camp.push({ cid, cn: cp[0], ps, block: B, rows: [{ act: 'pause-cp', cid, cn: cp[0], key, tick: !note, note, blocked: !!B }] });
  });
  cards.low.sort((x, y) => (x.p.cover - y.p.cover));
  // --- the boxes: the cards' own rows ---
  const risk = igSum(products, p => p.risk7);
  const boxes = { oos: cards.oos.length, low: cards.low.length, fc: cards.fc.length, ready: cards.ready.length, back: cards.back.length, over: cards.over.length, risk,
    riskN: products.filter(p => p.risk7 > 0).length, watch: products.filter(p => p.card === 'watch').length };
  return { b, set, products, cards, boxes, forecast: igForecast(S, products, 14), lost: J.lost, fresh, fcKnown, adsOk, stockAt: st ? st.at : '', inbKnown: !!(st && st.in), lo7, hi7 };
}
const igDays = c => (c == null ? '—' : !isFinite(c) ? 'no sales in the window' : `${c < 10 ? c.toFixed(1) : Math.round(c)} days`);
const igVel = v => (v == null ? '—' : v < 10 ? v.toFixed(1) : String(Math.round(v)));
const igParent = a => { try { return (WEEKLY.rows[a] && WEEKLY.rows[a].parent) || wParentOf(a) || a; } catch (e) { return a; } };
const igTitle = a => { try { return wTitle(a) || ''; } catch (e) { return ''; } };
// Old stock (Inventory Age): units 181+ days old for the product's SKUs, when the age snapshot is readable.
function igAge(S, b, p) {
  const A = (S.age || {})[b];
  if (!A || !A.rows) return null;
  let old = 0, any = false;
  A.rows.forEach(r => {
    if (!p.skus.includes(r.sku)) return;
    any = true;
    Object.entries(r.age || {}).forEach(([col, u]) => { if (/181|271|365|^(?:[2-9]\d\d)|over/i.test(col)) old += Number(u) || 0; });
  });
  return any ? { old } : null;
}
// Why a product with stock has no impressions.
function igReadyWhy(p, E) {
  const n = staInt(p.ful) + ' units';
  if (!p.ads.length) return `${n} fulfillable, in no campaign.`;
  const st = [...new Set(p.ads.map(r => r.st))];
  if (st.every(s => s === 'a')) return `${n} fulfillable, its product ads are paused.`;
  if (st.every(s => s === 'c')) return `${n} fulfillable, its campaigns are paused.`;
  if (st.includes('E')) return `${n} fulfillable, running but no impression in Amazon's 30-day report (out of budget or not eligible: Sellora does not know which).`;
  return `${n} fulfillable, no impression in Amazon's 30-day report.`;
}
// The bid changes for a product: its keywords and targets, only in campaigns where it is the only product; lower −30%, or
// raise +15% only while the product's ACoS is under its target (never above target / break-even, ads-numbers.js).
function igBidRows(p, E, ch, agAsins, openKeys) {
  if (!E || !E.kw) return [];
  const out = [];
  const agsOnly = new Set(p.ads.filter(r => igRunning(r)).map(r => r.ag));
  if (ch > 0 && !(p.tgt && p.acos7 != null && p.acos7 < p.tgt.tgt)) return [];
  const alone = ag => !agAsins || (agAsins.get(ag) || new Set([p.asin])).size === 1;
  const each = (map, kind) => map.forEach((h, k) => {
    if (!agsOnly.has(h.ag) || !/ENABLED/i.test(h.st || '') || !alone(h.ag)) return;
    const g = E.ag[h.ag], from = h.bid > 0 ? h.bid : g && g[2] > 0 ? g[2] : null;
    if (!(from > 0)) return;
    const to = Math.max(0.02, Math.round(from * (1 + ch) * 100) / 100);
    const [ag, text, mt] = k.split('|');
    out.push({ act: 'bid', asin: p.asin, cid: h.cid, ag: h.ag, cn: (E.cp[h.cid] || [h.cid])[0], agn: g ? g[1] : h.ag, kw: text, mt: kind === 'kw' ? mt : '', bid: { from, to, id: h.id, kind },
      key: `stk:bid:${h.id}`, tick: !(openKeys && openKeys.has(`stk:bid:${h.id}`)), note: openKeys && openKeys.has(`stk:bid:${h.id}`) ? 'Already in the review list' : '' });
  });
  each(E.kw, 'kw');
  each(E.tg, 'tg');
  return out;
}
// Sellora's own stock pauses still standing: the 'stock' items that paused (applied / done / in a file) and no later enable.
function igStockPauses(S, b) {
  const out = new Map();
  S.rl.filter(x => x.kind === 'stock' && x.brand === b && x.stock).sort((x, y) => (x.at || 0) - (y.at || 0)).forEach(x => {
    if (!['applied', 'done', 'exported'].includes(x.status)) return;
    if (/^pause/.test(x.stock.act)) out.set(x.stock.asin, x);
    else if (/^enable/.test(x.stock.act)) out.delete(x.stock.asin);
  });
  return out;
}
// Deals in the next 7 days, per ASIN or parent: 'start|name'.
function igDeals(S, b) {
  const out = new Map(), to = sdShift(S.today, 7);
  Object.entries(S.ev.events || {}).forEach(([name, e]) => { if (e && e.start && e.start >= S.today && e.start <= to) out.set('*', `${e.start}|${name}`); });
  Object.entries(S.ev.plan || {}).forEach(([key, p]) => {
    if (!p || !p.t) return;
    const at = key.lastIndexOf('|');
    if (at < 0) return;
    const parent = key.slice(0, at), span = dPlanSpan(key.slice(at + 1), p), br = S.ev.brandOf(parent);
    if (br && br !== b) return;
    if (span.start >= S.today && span.start <= to) out.set(parent.toUpperCase(), `${span.start}|${p.t}${p.v ? ' ' + p.v + '%' : ''}`);
  });
  const ev = out.get('*') || '';
  out.delete('*');
  return { get: x => out.get(String(x || '').toUpperCase()) || ev };   // a named event (Prime Day…) is every product's
}
// The next n days: per day the products that run out, the spend and sales at risk, what inbound fixes (if it arrives in time).
function igForecast(S, products, n) {
  const days = Array.from({ length: n }, (_, i) => ({ d: sdShift(S.today, i), out: [], spend: 0, sales: 0, fix: 0 }));
  products.forEach(p => {
    if (p.cover == null || !isFinite(p.cover) || !(p.v > 0) || p.cover >= n) return;
    const i = Math.max(0, Math.floor(p.cover));
    days[i].out.push(p.asin);
    const left = n - i;
    days[i].spend += p.spend7 != null ? p.spend7 / 7 * left : 0;
    days[i].sales += p.price != null ? p.v * p.price * left : 0;
    if (p.coverIn != null && p.coverIn >= n) days[i].fix++;
  });
  return days;
}

/* ---------- the actions: review items (kind 'stock'), Apply calls, bulk rows ---------- */
function igItem(b, r, p, card, status) {
  const sk = { act: r.act, card, asin: r.asin, sku: r.sku || '', ful: p ? p.ful : null, fc: p ? p.fc : null, inb: p ? p.inb : null, v: p ? p.v : null,
    cover: p && p.cover != null && isFinite(p.cover) ? Math.round(p.cover * 10) / 10 : null, stockAt: (IG_M && IG_M.stockAt) || '', resume: '' };
  if (r.bid) sk.bid = Object.assign({}, r.bid, { kw: r.kw, mt: r.mt });
  if (r.act === 'create') sk.create = { name: r.cn, budget: IG_M ? IG_M.set.budget : IG_DEF.budget, bid: IG_M ? IG_M.set.bid : IG_DEF.bid, sku: r.sku };
  const words = { 'pause-ad': 'Pause product ad', 'enable-ad': 'Enable product ad', 'pause-cp': 'Pause campaign', 'enable-cp': 'Enable campaign', bid: 'Change bid', create: 'Create auto campaign' };
  return { id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), v: 2, brand: b, kind: 'stock', reason: 'stock', key: r.key,
    term: r.sku || r.asin || r.cn, target: r.cn || '', cid: r.cid || '', ag: r.ag || '', cn: r.cn || '', agn: r.agn || '', stock: sk,
    what: r.act === 'bid' ? `Bid ${staMoney(r.bid.from)} → ${staMoney(r.bid.to)} · ${r.kw}` : `${words[r.act]}${r.sku ? ' · ' + r.sku : ''}`,
    why: `${IG_NAME}: ${(IG_CARDS.find(c => c[0] === card) || [card, card])[1]}${p ? ' — ' + p.why : ''}`,
    status: status || 'review', by: staWho(ME.email), byEmail: ME.email || '', at: Date.now(), trail: [ppchEvent('added', { reason: 'stock' })] };
}
// The call at Amazon for a stock item (Search Term Analysis's staApiCall hands kind 'stock' here): every call carries expect
// (what Sellora saw) and undo. A product ad is found by campaign + ad group + SKU (`find`): the backend must look its id up
// (adEntities holds no product ads yet). Create: one chain — campaign, its ad group, the product ad — ids from Amazon's answers.
function igApiCall(x) {
  const s = x.stock || {};
  const st = on => (on ? 'ENABLED' : 'PAUSED');
  if (s.act === 'pause-ad' || s.act === 'enable-ad') {
    const on = s.act === 'enable-ad', c = { method: 'PUT', path: '/sp/productAds', ct: IG_CT.ad, find: { campaignId: x.cid, adGroupId: x.ag, sku: s.sku } };
    return Object.assign({}, c, { body: { productAds: [{ adId: '', state: st(on) }] }, expect: { kind: 'ad', campaignId: x.cid, adGroupId: x.ag, sku: s.sku, was: { state: st(!on) } },
      undo: Object.assign({}, c, { body: { productAds: [{ adId: '', state: st(!on) }] } }) });
  }
  if (s.act === 'pause-cp' || s.act === 'enable-cp') {
    const on = s.act === 'enable-cp', c = { method: 'PUT', path: '/sp/campaigns', ct: IG_CT.cp };
    return Object.assign({}, c, { body: { campaigns: [{ campaignId: x.cid, state: st(on) }] }, expect: { id: x.cid, kind: 'cp', was: { state: st(!on) } },
      undo: Object.assign({}, c, { body: { campaigns: [{ campaignId: x.cid, state: st(!on) }] } }) });
  }
  if (s.act === 'bid' && s.bid) return staApiCall({ kind: 'bid', brand: x.brand, ag: x.ag, kw: s.bid.kw, mt: s.bid.mt, kid: s.bid.id, bid: { from: s.bid.from, to: s.bid.to } });
  if (s.act === 'create' && s.create) {
    const k = s.create, ref = (i, field) => ({ $from: i, field });
    return { method: 'CHAIN', steps: [
      { method: 'POST', path: '/sp/campaigns', ct: IG_CT.cp, body: { campaigns: [{ name: k.name, targetingType: 'AUTO', state: 'ENABLED', startDate: sdToday(),
        budget: { budgetType: 'DAILY', budget: k.budget }, dynamicBidding: { strategy: 'LEGACY_FOR_SALES' } }] }, idFrom: 'campaigns' },
      { method: 'POST', path: '/sp/adGroups', ct: IG_CT.ag, body: { adGroups: [{ campaignId: ref(0, 'campaignId'), name: 'Sellora auto', defaultBid: k.bid, state: 'ENABLED' }] }, idFrom: 'adGroups' },
      { method: 'POST', path: '/sp/productAds', ct: IG_CT.ad, body: { productAds: [{ campaignId: ref(0, 'campaignId'), adGroupId: ref(1, 'adGroupId'), sku: k.sku, state: 'ENABLED' }] }, idFrom: 'productAds' },
    ], expect: { kind: 'new', name: k.name }, undo: { method: 'PUT', path: '/sp/campaigns', ct: IG_CT.cp, idFrom: 'campaigns', set: { state: 'PAUSED' } } };
  }
  return null;
}
// The bulk file row (Search Term Analysis's staBulkRow hands kind 'stock' here; its staBulkFiles writes them). A product ad
// cannot go in it: Amazon's bulk sheet asks for the Ad ID, which Sellora's record does not hold.
function igBulkRow(x) {
  const s = x.stock || {}, base = { 'Product': 'Sponsored Products', 'Campaign ID': x.cid };
  if (s.act === 'pause-cp' || s.act === 'enable-cp') return x.cid ? { row: Object.assign(base, { 'Entity': 'Campaign', 'Operation': 'Update', 'State': s.act === 'pause-cp' ? 'paused' : 'enabled' }) } : { skip: 'No campaign ID on record.' };
  if (s.act === 'bid' && s.bid) {
    const kw = s.bid.kind === 'kw';
    return { row: Object.assign(base, { 'Entity': kw ? 'Keyword' : 'Product Targeting', 'Operation': 'Update', 'Ad Group ID': x.ag, [kw ? 'Keyword ID' : 'Product Targeting ID']: s.bid.id, 'Bid': s.bid.to }) };
  }
  if (s.act === 'create' && s.create) {
    // Bulk sheets link new rows by a temporary Campaign ID / Ad Group ID of our choosing (the campaign's name): check it
    // against Amazon's bulk template before the first upload.
    const k = s.create, id = k.name, agId = k.name + ' · ad group';
    return { rows: [
      { 'Product': 'Sponsored Products', 'Entity': 'Campaign', 'Operation': 'Create', 'Campaign ID': id, 'Campaign Name': k.name, 'Start Date': sdToday().replace(/-/g, ''), 'Targeting Type': 'Auto', 'State': 'enabled', 'Daily Budget': k.budget, 'Bidding Strategy': 'Dynamic bids - down only' },
      { 'Product': 'Sponsored Products', 'Entity': 'Ad Group', 'Operation': 'Create', 'Campaign ID': id, 'Ad Group ID': agId, 'Ad Group Name': 'Sellora auto', 'State': 'enabled', 'Ad Group Default Bid': k.bid },
      { 'Product': 'Sponsored Products', 'Entity': 'Product Ad', 'Operation': 'Create', 'Campaign ID': id, 'Ad Group ID': agId, 'SKU': k.sku, 'State': 'enabled' }] };
  }
  return { skip: 'A product ad needs its Ad ID in Amazon\'s bulk sheet, which Sellora\'s record does not hold yet: Apply, or pause it in Campaign Manager.' };
}
// The ticked rows, as { card, r, p }: of the recommendations the filters show (k: one card; id: one recommendation of it).
function igTicked(k, id) {
  const out = [];
  if (!IG_M) return out;
  const V = igVisible(IG_M);
  Object.entries(V).forEach(([key, v]) => {
    if (k && key !== k) return;
    // one recommendation: also those folded for no recent spend (their own bar); a card or the page: what is on show
    (id ? v.items.concat(v.nospend || []) : v.items).forEach(c => {
      if (id && (c.p ? c.p.asin : c.cid) !== id) return;
      c.rows.forEach(r => { if (!r.blocked && igOn(r)) out.push({ card: key, r, p: c.p || null }); });
    });
  });
  return out;
}
// Send to review: one item per ticked row (the review list and PPC History take them as every other item).
async function igSend(list) {
  if (IG.demo) return igDemoRefuse('Send to review');
  let n = 0;
  for (const o of list) { await staRlSave(igItem(IG.brand, o.r, o.p, o.card, 'review')); n++; }
  return `${n} change${n === 1 ? '' : 's'} sent to the review list (reason: stock).`;
}
/**
 * Apply the ticked rows at Amazon through the page kit's shared path (core/page-kit.js pkApplyItems, the Search Term Analysis
 * path every page uses): locked → nothing sent, the missing steps said; else each becomes a review item approved by this
 * person, applying → applied / approved after a dry run / failed, every move a trail step. dry: ask Amazon only.
 */
async function igApply(list, dry) {
  if (IG.demo) return { msg: igDemoRefuse('Apply to Amazon'), results: [] };
  return pkApplyItems(list.map(o => igItem(IG.brand, o.r, o.p, o.card, 'approved')), dry);
}
// The bulk file for the ticked rows — works today, with no switch (one file per brand, Search Term Analysis's writer).
async function igBulk(list) {
  if (IG.demo) return igDemoRefuse('The bulk file');
  const pairs = [], skips = [];
  list.forEach(o => {
    const x = igItem(IG.brand, o.r, o.p, o.card, 'review'), b = igBulkRow(x);
    if (b.skip) skips.push(`${o.r.sku || o.r.cn}: ${b.skip}`);
    else (b.rows || [b.row]).forEach(row => pairs.push({ x, row }));
  });
  if (pairs.length) await staBulkFiles(pairs, 'stock');
  return `${pairs.length} row${pairs.length === 1 ? '' : 's'} in the bulk file${skips.length ? ` · ${skips.length} left out (${skips.slice(0, 2).join('; ')}${skips.length > 2 ? '…' : ''})` : ''}.`;
}

/* ---------- loading: each store through its own page's loader ---------- */
function ensureInvGuard() {
  igWire();
  if (IG_F) IG_F.read();
  // A test link: ?demo=1 opens the page on its demo data (once; "Back to real data" leaves it). Nothing is saved or sent in it.
  if (!IG.demoAsked) {
    IG.demoAsked = true;
    let ask = false;
    try { ask = /[?&]demo=1(&|$)/.test(location.search || ''); } catch (e) { ask = false; }
    if (ask && !IG.demo) igDemoSet(true);
  }
  if (!IG.loading && !IG.loaded) {
    IG.loading = (async () => {
      renderInvGuard();
      const step = async (f, what) => { try { await f(); } catch (e) { IG.err = (IG.err ? IG.err + '; ' : '') + what + ': ' + ((e && e.message) || e); } };
      await step(async () => { if (!H_LOADED) await loadHealthCache(); }, 'Listing Health');
      await step(() => viLoad(), 'stock');
      await step(async () => { if (!WEEKLY.weeks.length && !Object.keys(WEEKLY.rows).length) await loadWeekly(); }, 'PPC & Organic');
      await step(async () => { if (!W_BUSY && Date.now() - W_NIGHT_RUN > 600000) await wNightly(); }, 'daily units');
      await step(() => staLoad(), 'Search Term Analysis');
      await step(() => staRlLoad(), 'the review list');
      await step(() => staSetLoad(), 'Lists & settings');
      await step(async () => { if (!TREND.at && !Object.keys(TREND.d.SP || {}).length) await loadTrends(); }, 'the Overview');
      await step(async () => { if (!Object.keys(D_PLAN || {}).length && !Object.keys(D_EVENTS || {}).length) await loadDeals(); }, 'the Deal Calendar');
      await step(async () => { if ((ME.admin || (ME.tabs || []).includes('age')) && !(AGE.SP && AGE.SP.rows)) await loadAgeCache(); }, 'Inventory Age');
      IG.loaded = true;
    })().finally(() => { IG.loading = null; renderInvGuard(); });
  }
  renderInvGuard();
}

/* ---------- drawing ---------- */
function renderInvGuard() {
  if (!$('paneInvguard') || $('paneInvguard').classList.contains('hide')) return;
  const S = igSources(), b = IG.brand;
  PX_MEMO = new Map();   // Product Performance's sums are read fresh (its own pxRender does the same)
  PX_ADEND = null;
  $('igBrand').value = b;
  if (IG_F) IG_F.write();
  if (typeof staRlBadge === 'function') staRlBadge();   // "Review list (N)": this page's open items
  $('igDemoBtn').textContent = IG.demo ? 'Back to real data' : 'Demo data';
  $('igDemoBtn').setAttribute('aria-pressed', String(IG.demo));
  $('igDemoNote').classList.toggle('hide', !IG.demo);
  $('igDemoNote').innerHTML = IG.demo ? `<b>Demo data</b> — made-up stock, sales and ads, to see the page. Nothing is saved, sent to the review list, put in a file or applied.${IG.demoMsg ? ` <span class="sta-bad">${staEsc(IG.demoMsg)}</span>` : ''} <button type="button" class="sta-linkbtn" data-igdemo="0">Back to real data</button>` : '';
  if (IG.loading && !IG.demo) { $('igMain').innerHTML = '<div class="sta-msg">Reading stock, sales and ads from the pages that hold them…</div>'; return; }
  if (b === 'ALL') { igRenderBoth(S); return; }
  const M = IG_M = igModel(S, b);
  $('igAsOf').innerHTML = igAsOfHtml(S, M);
  if (!S.stock[b]) { $('igFilters').innerHTML = ''; $('igMain').innerHTML = igEmptyHtml(S); igActBar(); return; }
  $('igFilters').innerHTML = igFiltersHtml(M);
  $('igMain').innerHTML = igBoxesHtml(M) + igLostHtml(M) + igCardsHtml(M) + igForecastHtml(M) + igTableHtml(M, S);
  if (typeof pkTableKit === 'function') pkTableKit('igTable', { page: 'invguard', act: true, picker: 'igCols' });   // Stage 6: the table's frame
  igActBar();
}
/* ---------- Both brands (Stage 5) ----------
 * Each brand's part one after the other — its boxes, cards, next 14 days and table, judged on its own settings — under one
 * filter row. Each brand's ads change in its own account, so a button, a tick or a product's details inside a brand's part
 * open that brand first ("Showing Ridhi to act on it"); the boxes, the sort, the forecast days and "Show more" work across
 * both. Download Excel holds both brands' rows (a Brand column on every product); the CSV too. */
const IG_BRANDS = ['SP', 'CPC'];
function igRenderBoth(S) {
  const Ms = [], parts = [], asof = [];
  IG_BRANDS.forEach(x => {
    IG.brand = x;
    const head = `<h3 class="ig-bh">${staEsc(staBrandName(x))}</h3>`;
    if (!S.stock[x]) { asof.push(igAsOfHtml(S, null)); parts.push(`<section class="ig-bsec" data-igb="${x}">${head}${igEmptyHtml(S)}</section>`); return; }
    const M = IG_M = igModel(S, x);
    Ms.push(M);
    asof.push(igAsOfHtml(S, M));
    parts.push(`<section class="ig-bsec" data-igb="${x}">${head}` + igBoxesHtml(M) + igLostHtml(M) + igCardsHtml(M) + igForecastHtml(M) + igTableHtml(M, S, 'igTable' + x) + '</section>');
  });
  IG.brand = 'ALL';
  IG_M = igMerge(Ms);
  $('igAsOf').innerHTML = asof.join('');
  $('igFilters').innerHTML = IG_M ? igFiltersHtml(IG_M) : '';
  $('igMain').innerHTML = '<div class="sta-msg ig-both" role="note"><b>Both brands</b>, one after the other, each judged on its own settings. '
    + 'Each brand\'s ads change in its own account: a button, a tick or a product\'s details opens that brand.</div>' + parts.join('');
  if (typeof pkTableKit === 'function') ['SP', 'CPC'].forEach(x => pkTableKit('igTable' + x, { page: 'invguard', act: true, picker: 'igCols' + x }));
  igActBar();
}
// The two brands' models as one, for the filter row's counts, the CSV and Download Excel: products, cards and the next 14 days
// together; the boxes added up. M.models: each brand's own.
function igMerge(Ms) {
  if (!Ms.length) return null;
  const M0 = Ms[0], cards = {}, boxes = {};
  Object.keys(M0.cards).forEach(k => { cards[k] = Ms.flatMap(M => M.cards[k] || []); });
  Object.keys(M0.boxes).forEach(k => { boxes[k] = Ms.reduce((t, M) => t + (M.boxes[k] || 0), 0); });
  const forecast = M0.forecast.map((d, i) => { const ds = Ms.map(M => M.forecast[i] || {}); return Object.assign({}, d, { out: ds.flatMap(x => x.out || []), spend: igSum(ds, x => x.spend || 0), sales: igSum(ds, x => x.sales || 0), fix: igSum(ds, x => x.fix || 0) }); });
  Ms.forEach(M => M.products.forEach(p => { p.brandK = M.b; }));
  return Object.assign({}, M0, { b: 'ALL', products: Ms.flatMap(M => M.products), cards, boxes, forecast, models: Ms,
    lost: { stockNoAsin: Ms.flatMap(M => M.lost.stockNoAsin), adNoStock: Ms.flatMap(M => M.lost.adNoStock) },
    fresh: Ms.every(M => M.fresh), fcKnown: Ms.some(M => M.fcKnown), adsOk: Ms.every(M => M.adsOk), inbKnown: Ms.some(M => M.inbKnown) });
}
// Both brands on screen: a control inside one brand's part opens that brand (true: handled).
function igBothRoute(e) {
  if (IG.brand !== 'ALL' || !e.target || !e.target.closest) return false;
  const sec = e.target.closest('[data-igb]');
  if (!sec || e.target.closest('[data-igbox],[data-igsort],[data-igday],[data-igmore],a.pk-asin,[data-pkcopy],summary,[data-igrs],[data-igfo],.pk-colpick,[data-pkpg]')) return false;
  if (!e.target.closest('button,input,select,[data-igitem],[data-igopen]')) return false;
  IG.brand = sec.dataset.igb;
  IG.ticks = {};
  IG.touched = false;
  IG.msg = `Showing ${staBrandName(IG.brand)} to act on it: each brand's ads change in its own account. Pick "Both brands" to see both again.`;
  renderInvGuard();
  return true;
}
// Download Excel with both brands: each brand's file as the page makes it, the sheets of the same name put together.
function igXlBoth() {
  const M = IG_M;
  if (!M || !M.models) return null;
  const specs = [];
  M.models.forEach(x => { IG.brand = x.b; IG_M = x; const s = igXlSpec(); if (s) specs.push(s); });
  IG.brand = 'ALL';
  IG_M = M;
  if (!specs.length) return null;
  const S0 = specs[0], names = [...new Set(specs.flatMap(s => s.sheets.map(sh => sh.name)))];
  const sheets = names.map(n => { const all = specs.map(s => s.sheets.find(sh => sh.name === n)).filter(Boolean); return Object.assign({}, all[0], { rows: all.flatMap(sh => sh.rows) }); });
  const totals = S0.totals.map(([l, v, t]) => [l, typeof v === 'number' ? specs.reduce((a, s) => a + (Number((s.totals.find(x => x[0] === l) || [])[1]) || 0), 0) : v, t]);
  return Object.assign({}, S0, { brand: specs.map(s => s.brand).join(' + '), sheets, totals,
    sources: specs.flatMap(s => s.sources.map(([k, v]) => [`${s.brand} · ${k}`, v])), note: specs.map(s => s.note).filter(Boolean).join(' · ') });
}
// "Data as of": each store's own time; stock over 24 h red.
function igAsOfHtml(S, M) {
  const st = S.stock[IG.brand];
  const h = st && st.at ? igHours(st.at) : null;
  const item = (lab, val, bad) => `<span class="ads-asof-i${bad ? ' is-late' : ''}"><b>${staEsc(lab)}</b> <em${bad ? ' class="ads-asof-old"' : ''}>${staEsc(val || 'not read')}</em></span>`;
  const when = iso => { const t = Date.parse(iso || ''); return isFinite(t) ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : String(iso || ''); };
  const T = S.trend, b = IG.brand, x7 = igTrend7(T, b, S.today);
  const late = h == null || h > IG_STALE_H;
  return `<div class="ads-asof${late ? ' is-late' : ''}" role="status"><span class="ads-asof-h">Data as of</span>`
    + item('Stock', st && st.at ? `${when(st.at)}${h != null ? ` (${Math.round(h)} h)` : ''}` : st ? 'read · its time unknown' : '', late)
    + item('Units & ad figures', S.wAt ? `${when(S.wAt)} · from ${staShortDay(S.wFrom || S.today)}` : '', !S.wAt)
    + item('Product ads', (S.ag[b] || {}).stAt ? when(S.ag[b].stAt) + ' · 30 days' : '', !(S.ag[b] || {}).rows)
    + item('Campaigns', S.entAt ? when(S.entAt) : '', !S.entAt)
    + (x7 ? `<span class="ads-asof-i"><b>${staEsc(staBrandName(b))} 7 days</b> ad spend <em>${staMoney0(x7.spend)}</em> · ad sales <em>${staMoney0(x7.sales)}</em> (Overview)</span>` : '')
    + (late ? `<span class="ads-asof-w">${!st ? 'No stock data readable' : h == null ? 'The stock\'s time is unknown' : `Stock data is ${Math.round(h)} hours old (read ${staEsc(igWhen(st.at))})`}: no pause is offered until it is under ${IG_STALE_H} h old</span>`
      + `<span class="ads-asof-f ig-rs">${igRsHtml()}</span>` : '') + '</div>';
}
/* ---------- stale stock: the app's own refresh, right here (3 Dec 2026) ----------
 * A pause rests on stock under IG_STALE_H hours old. "Refresh stock now" is the Forecast's Refresh stock (foRsGo): Amazon's FBA
 * stock report, one browser at a time for the whole team, saved to stock/{brand} AND put into the copy this page reads (VI.data),
 * so the time above moves as soon as it is done. "Read saved stock again" reads stock/{brand} afresh (a refresh made in Listing
 * Health, Parent Listing Review or another browser). Live Sellora only for the pull (the test site has no backend calls). */
// { off: why (the tooltip), btn: the button's own words, todo: what to do instead } | { busy, by } | {} (on).
function igRsState() {
  const READ = '"Read saved stock again" picks up a refresh made in Listing Health, Parent Listing Review or the Forecast.';
  if (IG.demo) return { off: 'Off while the demo is on', btn: 'Refresh: off in the demo', todo: 'Turn Demo data off to refresh the real stock.' };
  if (typeof foRsGo !== 'function' || typeof foRsS !== 'function') return { off: 'The Forecast\'s stock refresh is not loaded', btn: 'Refresh not loaded: reload the page', todo: 'Reload the page to load it. ' + READ };
  const F = foRsS();
  if (F.run || F.wait) return { busy: true, by: F.wait && F.lock && F.lock.by ? F.lock.by : '' };
  if (foRsTest()) return { off: 'Test site: stock refreshes on live Sellora', btn: 'Refresh runs on live Sellora only', todo: 'This is the test site (no backend calls): refresh on live Sellora. ' + READ };
  if (!foRsMay()) return { off: 'Needs Listing Health or Inventory Age access (an admin adds it on the Access page)', btn: 'Refresh needs Listing Health access',
    todo: 'Refreshing saves the stock for the whole team, which needs Listing Health or Inventory Age access: ask an admin to add it on the Access page — or ask a colleague who has it to refresh. ' + READ };
  return {};
}
function igRsHtml(inDrawer) {
  const R = igRsState(), go1 = inDrawer ? 'data-pkgo' : 'data-iggo';   // (the drawer sits outside the page: the kit's own links there)
  const pull = `<button type="button" class="sta-btn sm" data-igrs="pull"${R.off || R.busy ? ' disabled' : ''} title="${staEsc(R.off || 'Amazon\'s FBA stock report, the Forecast\'s Refresh stock: 1–3 minutes, one browser at a time for the team')}">`
    + `${R.busy ? `Getting today's stock…${R.by ? ' (started by ' + staEsc(R.by) + ')' : ''}` : staEsc(R.off ? R.btn || 'Refresh stock now' : 'Refresh stock now')}</button>`;
  const again = `<button type="button" class="sta-btn sm dim" data-igrs="read"${IG.demo || R.busy ? ' disabled' : ''} title="Read the saved stock again: picks up a refresh made in Listing Health, Parent Listing Review or another browser">Read saved stock again</button>`;
  const go = `<button type="button" class="sta-linkbtn" ${go1}="fcast">Forecast →</button><button type="button" class="sta-linkbtn" ${go1}="health">Listing Health →</button>`;
  const say = (IG.rsMsg ? `<small class="ig-rsmsg" role="status">${staEsc(IG.rsMsg)}</small>` : '') + (R.off ? `<small class="ig-rsmsg ig-rsoff">${staEsc(R.todo || R.off)}</small>` : '');
  return `<span class="ig-rsrow">${pull}${again}${go}${say}</span>`;
}
// A product's forecast: the Forecast page on this brand, its drawer on the product (as Tasks opens it).
async function igFoOpen(a) {
  if (typeof pkDrawerClose === 'function') pkDrawerClose();
  if (typeof showTab === 'function') showTab('fcast');
  try {
    if (typeof FO === 'undefined' || typeof foFor !== 'function') return;
    FO.brand = IG.brand;
    if (typeof foLoad === 'function') await foLoad();
    if (typeof foRender === 'function') foRender();
    const r = foFor(FO.brand), f = r && r.ok ? r.fams.find(x => x.kids.some(k => k.asin === a)) : null;
    if (f && typeof foDrawerOpen === 'function') foDrawerOpen(`${f.key}#${a}`);
  } catch (e) { /* the Forecast shows the brand; the product is found there */ }
}
async function igRsGo(how) {
  if (IG.demo || IG.rsBusy) return;
  const b = IG.brand, at = () => (((igSources().stock || {})[b]) || {}).at || '', before = at();
  IG.rsMsg = '';
  IG.rsBusy = true;
  try {
    if (how === 'pull') { const p = foRsGo(true); IG_M = null; renderInvGuard(); await p; }
    else if (typeof foRsReadStock === 'function') await foRsReadStock(b);
    const F = typeof foRsS === 'function' ? foRsS() : {}, now = at();
    IG.rsMsg = how === 'pull' && F.err ? `Could not get today's stock: ${F.err}` : now && now !== before ? `Stock now read ${igWhen(now)}.`
      : (how === 'pull' && F.note) || 'The saved stock has not changed since it was read.';
  } catch (e) { IG.rsMsg = `Could not read the stock: ${(e && e.message) || e}`; }
  IG.rsBusy = false;
  IG_M = null;
  renderInvGuard();
  if (IG.sel && typeof pkDrawerIsOpen === 'function' && pkDrawerIsOpen('ig:' + IG.sel)) igDrawerOpen(IG.sel);
}
// The brand's last 7 days of ad spend and ad sales, as the Overview holds them (TREND).
function igTrend7(T, b, today) {
  const d = T && T.d && T.d[b];
  if (!d) return null;
  let spend = 0, sales = 0, n = 0;
  for (let i = 1; i <= 7; i++) { const v = d[sdShift(today, -i)]; if (v) { spend += v[T_I.spend] || 0; sales += v[T_I.adSales] || 0; n++; } }
  return n ? { spend: Math.round(spend * 100) / 100, sales: Math.round(sales * 100) / 100, n } : null;
}
function igEmptyHtml(S) {
  const can = ME.admin || ['health', 'age', 'shop'].some(t => (ME.tabs || []).includes(t));
  return `<div class="card dp-empty"><h3>${IG_NAME} needs the stock data</h3><p>${can ? 'No stock is saved for ' + staEsc(staBrandName(IG.brand)) + ' yet: Listing Health\'s Refresh (or the Forecast\'s) saves Amazon\'s stock per SKU.'
    : 'Your account cannot read the stock data (it needs Listing Health, Inventory Age or Shopify). An admin can add one of them on the Access page.'}</p>`
    + '<p><b>What it unlocks:</b> products out of stock but still advertised, low cover, in FC transfer, ready to advertise, back in stock, overstock, and the 14-day forecast.</p>'
    + '<button type="button" class="ghost" data-igdemo="1">See it with demo data</button></div>';
}
function igBoxesHtml(M) {
  const B = M.boxes;
  // head: after the label (Stage 4) — Spend at risk's window and brand, and its "Why these differ" i (the Overview's out-of-stock spend).
  const box = (k, label, big, q, c, head) => `<button type="button" class="adx-box sta-box ig-box${IG.box === k ? ' on' : ''}" data-igbox="${k}" style="--c:var(${c})" aria-pressed="${IG.box === k}"><div class="adx-l"><span>${staEsc(label)}${head || ''}</span></div><div class="sta-big"><b>${big}</b></div><div class="sta-q">${q}</div></button>`;
  return '<div class="ig-boxes">'
    + box('oos', 'Out of stock & advertised', staInt(B.oos), 'products · pause', '--bad')
    + box('low', `Low cover (< ${M.set.low} days)`, staInt(B.low), `products · ${staInt(B.watch)} on watch`, '--act')
    + box('fc', 'In FC transfer', M.fcKnown ? staInt(B.fc) : '—', M.fcKnown ? 'keep advertised' : 'not stored in Sellora', '--rev')
    + box('ready', `Ready to advertise (≥ ${M.set.ready})`, staInt(B.ready), '0 impressions', '--brand')
    + box('back', 'Back in stock', staInt(B.back), 'paused by Sellora', '--accent')
    + box('over', 'Overstock', staInt(B.over), `cover > ${M.set.over} days`, '--violet-ink')
    + box('risk', 'Spend at risk, 7 days', staMoney0(B.risk), `${staInt(B.riskN)} products running out`, '--bad',
      adsKit(() => pkScope(M.lo7 ? `ahead, at the spend of ${pkRange(M.lo7, M.hi7)}` : 'ahead', staBrandName(M.b)) + pkWhyI('ig-risk', adsOosWhyHtml, 'Why this differs from the Overview\'s out-of-stock spend'))) + '</div>';
}
function igLostHtml(M) {
  const L = M.lost, n = L.stockNoAsin.length + L.adNoStock.length;
  if (!n) return '';
  const list = (t, l) => (l.length ? `<span>${staInt(l.length)} ${t}${l.length ? ` (${staEsc(l.slice(0, 6).join(', '))}${l.length > 6 ? '…' : ''})` : ''}</span>` : '');
  return `<div class="sta-msg ig-lost" role="note"><b>Not joined, never guessed:</b> ${list('stock SKUs with no ASIN in Listing Health', L.stockNoAsin)} ${list('SKUs in ads with no stock record', L.adNoStock)}</div>`;
}
const IG_ACT_TXT = { 'pause-ad': 'Pause product ad', 'enable-ad': 'Enable product ad', 'pause-cp': 'Pause campaign', 'enable-cp': 'Enable campaign', bid: 'Bid', create: 'Create auto campaign' };
const IG_PAGE = 8;   // recommendations shown per card before "Show more"
/* ---------- the filters (the row above the cards; the cards and the table both follow them) ---------- */
const IG_F_DEF = { ads: '', cover: '', cmin: '', cmax: '', sell: '', act: true, deal: false, sort: 'out', parent: '' };
// Stage 5: the filters in the address ("#invguard?brand=CPC&cover=low") and as saved views: brand, search, box and the filter
// row (Actionable only as act=0 when off). A brand or box from a link that is not there falls back to the defaults.
const IG_F = (typeof pkFilters === 'function') ? pkFilters('invguard', {
  get: () => Object.assign({ brand: IG.brand, q: IG.q, box: IG.box }, IG.f, { act: IG.f.act ? '1' : '0', deal: IG.f.deal ? '1' : '' }),
  set: (o, reset) => {
    if ('brand' in o || reset) IG.brand = ['SP', 'CPC', 'ALL'].includes(o.brand) ? o.brand : 'SP';
    if ('q' in o || reset) { IG.q = String(o.q || ''); if ($('igQ')) $('igQ').value = IG.q; }
    if ('box' in o || reset) IG.box = String(o.box || '');
    const f = Object.assign({}, reset ? IG_F_DEF : IG.f);
    ['ads', 'cover', 'cmin', 'cmax', 'sell', 'sort', 'parent'].forEach(k => { if (k in o) f[k] = String(o[k] == null ? '' : o[k]); });
    if ('act' in o) f.act = o.act !== '0';
    if ('deal' in o) f.deal = o.deal === '1';
    if (!f.sort) f.sort = 'out';
    IG.f = f;
    IG.shown = {};
  },
  def: { brand: 'SP', act: '1', sort: 'out' }, views: 'igViews', redraw: () => renderInvGuard(),
}) : null;
// Stage 5: Cover as a number range — more than cmin and under cmax days (either left empty: no bound). The presets (< low,
// < watch, > over days) fill it; typed days replace the preset. { gt, lt } (null: no bound), or null when there is none.
function igCoverRange(F, set) {
  const n = v => (v === '' || v == null || !isFinite(Number(v)) ? null : Number(v));
  if (n(F.cmin) != null || n(F.cmax) != null) return { gt: n(F.cmin), lt: n(F.cmax) };
  return F.cover === 'low' ? { gt: null, lt: set.low } : F.cover === 'watch' ? { gt: null, lt: set.watch } : F.cover === 'over' ? { gt: set.over, lt: null } : null;
}
const igCoverTxt = R => (!R ? '' : R.gt != null && R.lt != null ? `more than ${R.gt} and under ${R.lt} d` : R.gt != null ? `> ${R.gt} d` : `< ${R.lt} d`);
const IG_SORTS = [['out', 'Runs out soonest (out of stock: 7-day spend)'], ['risk', 'Spend at risk'], ['spend', 'Ad spend (30 d)'], ['units', 'Units a day'], ['stock', 'Fulfillable']];
// An ASIN typed in the search (any case) → the ASIN in capitals, else '' (then the search is the plain text search).
const igAsinQ = q => { const t = String(q || '').trim().toUpperCase(); return /^(B0[A-Z0-9]{8}|\d{9}[\dX])$/.test(t) ? t : ''; };
// A product's parent ASIN ('' for a stand-alone listing or when no store knows it): PPC & Organic's, else the page kit's caches.
const igPar = a => { const x = String(igParent(a) || '').toUpperCase(); return x && x !== String(a).toUpperCase() ? x : pkParent(a, IG.brand); };
// Does a product pass the filters (and the search)? Campaign-safety items (no product) pass on their campaign's name — or,
// for an ASIN typed or a parent picked, on the products in it (ps).
function igPass(p, M, cn, ps) {
  const F = IG.f, q = IG.q.trim().toLowerCase(), aq = igAsinQ(q);
  // a campaign (campaign safety): its name for the search; a running campaign only for Ads "Any" / "Running"; never under a
  // product's own filter (cover, selling, deal)
  if (!p) return (!q || String(cn || '').toLowerCase().includes(q) || (!!aq && (ps || []).some(x => x.asin === aq || igPar(x.asin) === aq)))
    && (!F.parent || (ps || []).some(x => igPar(x.asin) === F.parent || x.asin === F.parent)) && (!F.ads || F.ads === 'run') && !igCoverRange(F, M.set) && !F.sell && !F.deal;
  if (q && ![p.asin, p.title, p.cpn || '', ...p.skus].join(' ').toLowerCase().includes(q) && !(aq && igPar(p.asin) === aq)) return false;
  if (F.parent && igPar(p.asin) !== F.parent && p.asin !== F.parent) return false;
  if (F.ads === 'run' && !p.ads.some(igRunning)) return false;
  if (F.ads === 'paused' && !p.ads.some(r => r.st !== 'E')) return false;
  if (F.ads === 'none' && p.ads.length) return false;
  const c = p.cover, CR = igCoverRange(F, M.set);
  if (CR && !(c != null && (CR.gt == null || c > CR.gt) && (CR.lt == null || c < CR.lt))) return false;
  if (F.sell === 'yes' && !(p.v > 0)) return false;
  if (F.sell === 'no' && p.v > 0) return false;
  if (F.deal && !p.deal) return false;
  return true;
}
const igSortVal = {
  out: c => (c.p && c.p.cover != null ? (isFinite(c.p.cover) ? c.p.cover : 1e9) : 1e9), risk: c => -((c.p && c.p.risk7) || 0),
  spend: c => -(c.p ? igSum(c.p.ads, r => r.sp) : igSum(c.rows, r => r.sp)), units: c => -((c.p && c.p.v) || 0), stock: c => -((c.p && c.p.ful) || 0),
};
// The ticked, actionable rows of one card item.
const igOn = r => (IG.ticks[r.key] !== undefined ? IG.ticks[r.key] : r.tick);
const igLive = c => c.rows.filter(r => !r.blocked && igOn(r));
// The cards after the filters: { key: { items (actionable, sorted), idle (nothing to do / blocked), block } }.
function igVisible(M) {
  const out = {};
  IG_CARDS.forEach(([k]) => {
    const all = M.cards[k].filter(c => igPass(c.p, M, c.cn, c.ps));
    const has = c => c.rows.some(r => !r.blocked);
    const sv = igSortVal[IG.f.sort] || igSortVal.out;
    // Out of stock: by 7-day ad spend (the money a pause saves); those with no spend in 7 days fold at the bottom.
    const spent = c => (c.p && c.p.spend7 > 0 ? c.p.spend7 : 0);
    const sort = k === 'oos' && IG.f.sort === 'out' ? (a, z) => spent(z) - spent(a) : (a, z) => sv(a) - sv(z);
    let items = all.filter(c => !IG.f.act || has(c)).sort(sort), nospend = [];
    if (k === 'oos') { nospend = items.filter(c => c.p && !(c.p.spend7 > 0)); items = items.filter(c => !c.p || c.p.spend7 > 0); }
    out[k] = { items, nospend, idle: IG.f.act ? all.filter(c => !has(c)) : [], block: (all.find(c => c.block) || {}).block || '' };
  });
  return out;
}
// The words of what a set of rows does: "Pause 2 ads", "Lower 3 bids", "Create campaign"…
function igVerb(rows) {
  const n = a => rows.filter(r => r.act === a).length, bits = [];
  const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (n('pause-ad')) bits.push('Pause ' + pl(n('pause-ad'), 'ad'));
  if (n('enable-ad')) bits.push('Enable ' + pl(n('enable-ad'), 'ad'));
  if (n('pause-cp')) bits.push('Pause campaign');
  if (n('enable-cp')) bits.push('Enable ' + pl(n('enable-cp'), 'campaign'));
  const bids = rows.filter(r => r.act === 'bid');
  if (bids.length) bits.push(`${bids[0].bid.to > bids[0].bid.from ? 'Raise' : 'Lower'} ${pl(bids.length, 'bid')}`);
  if (n('create')) bits.push('Create campaign');
  return bits.join(' · ') || 'Nothing ticked';
}
function igRowHtml(r) {
  const on = igOn(r);
  const what = r.act === 'bid' ? `${staEsc(r.kw)} <small>${staEsc(r.mt || 'target')}</small> ${staMoney(r.bid.from)} → <b>${staMoney(r.bid.to)}</b>` : IG_ACT_TXT[r.act];
  return `<tr${r.blocked ? ' class="is-off"' : ''}><td class="rbq-ck"><input type="checkbox" class="sta-cb" data-igtick="${staEsc(r.key)}"${on && !r.blocked ? ' checked' : ''}${r.blocked ? ' disabled' : ''} aria-label="${staEsc(IG_ACT_TXT[r.act] + ' ' + (r.cn || ''))}"></td>`
    + `<td>${what}</td><td><div class="sta-term">${staEsc(r.cn || '')}</div><small class="sta-s">${staEsc(r.agn || '')}${r.st ? ' · ' + staEsc(IG_STATE[r.st] || r.st) : ''}</small></td>`
    + `<td class="num">${r.i != null ? staInt(r.i) : '—'}</td><td class="num">${r.sp != null ? staMoney0(r.sp) : '—'}</td><td>${r.note ? `<small class="${r.blocked ? 'sta-bad' : 'sta-dash'}">${staEsc(r.note)}</small>` : ''}</td></tr>`;
}
// A ticked row of a card as a change for the page kit's action bar: what, where, now → after, its review item, and why
// the bulk file cannot carry it (a product ad: no Ad ID).
function igChange(o) {
  const r = o.r, it = igItem(IG.brand, r, o.p, o.card, 'review');
  const now = r.act === 'bid' ? staMoney(r.bid.from) : r.act === 'create' ? 'In no campaign' : r.act === 'pause-cp' ? 'Campaign enabled'
    : r.act === 'enable-cp' ? 'Campaign paused' : r.act === 'pause-ad' ? 'Product ad enabled' : 'Product ad paused';
  const after = r.act === 'bid' ? staMoney(r.bid.to) : r.act === 'create' ? 'A new auto campaign (review first)' : IG_ACT_TXT[r.act].replace(/^(Pause|Enable) (.*)$/, (m, v, w) => w.charAt(0).toUpperCase() + w.slice(1) + (v === 'Pause' ? ' paused' : ' enabled'));
  const b = igBulkRow(it);
  return { act: r.act === 'bid' ? (r.bid.to > r.bid.from ? 'bid-up' : 'bid-down') : r.act, o, item: it, what: it.what, where: `${r.cn || ''}${r.agn ? ' · ' + r.agn : ''}`, now, after,
    bulkSkip: b && b.skip ? 'a product ad needs its Ad ID, which Sellora does not hold yet' : '' };
}
// One action bar of the page kit over some ticked rows (an item, or a whole card): Apply (the kit's confirm and shared
// path), Send to review, Add to bulk file — Demo data refusing all three.
function igBar(id, pick, size) {
  return pkActions({ id, size, compact: true, list: () => pick().map(igChange), demo: () => IG.demo,
    apply: (l, dry) => pkApplyItems(l.map(c => c.item), dry), review: l => igSend(l.map(c => c.o)), bulk: l => igBulk(l.map(c => c.o)),
    warn: l => { const st = igSources().stock[IG.brand] || {}, h = st.at ? Math.round(igHours(st.at)) : null, n = l.filter(c => /^pause/.test(c.act)).length;
      return n ? `<b>Stock data is ${h == null ? 'of unknown age' : h + ' hours old'}.</b> ${n} pause${n === 1 ? '' : 's'} below rest on it.` : ''; },
    done: () => { IG_M = null; renderInvGuard(); } });
}
// One recommendation: the product (picture, title, ASIN and SKU), the figures as chips, the why, its changes folded under a
// summary, and its OWN action bar on the right. A click anywhere on it (not on a control) opens the details.
function igItemHtml(k, c, M, locked) {
  const p = c.p, id = p ? p.asin : c.cid, live = igLive(c);
  const cls = x => (x == null ? '' : !isFinite(x) || x > M.set.over ? 'ig-c-over' : x < M.set.low ? 'ig-c-low' : x < M.set.watch ? 'ig-c-watch' : 'ig-c-ok');
  const chip = (t, v, extra) => `<span class="ig-chip${extra ? ' ' + extra : ''}"><small>${t}</small>${v}</span>`;
  const figs = p ? chip('Fulfillable', p.ful == null ? '—' : staInt(p.ful)) + chip('FC transfer', p.fc == null ? '—' : staInt(p.fc), p.fc == null ? 'is-na' : '')
    + chip('Inbound', p.inb == null ? '?' : staInt(p.inb), p.inb == null ? 'is-na' : '')
    + chip('A day', p.v === 0 ? `<span title="Dead stock: no unit sold in ${M.set.win} days — not a stock-out risk">no sales in ${M.set.win} d</span>` : igVel(p.v))
    + (p.outNow ? chip('Stock', '<b class="ig-c-low">Out now</b>') : chip('Cover', `<b class="${cls(p.cover)}">${igDays(p.cover)}</b>`) + (p.outDate ? chip('Runs out', staShortDay(p.outDate)) : ''))
    + (p.spend7 != null ? chip('Ad spend 7 d', staMoney0(p.spend7)) : '')
    + (k === 'ready' ? chip(`Organic sales ${M.set.win} d`, p.org == null ? '—' : staMoney0(p.org), p.org == null ? 'is-na' : '') : '')
    + (p.deal ? `<span class="ig-chip is-deal" title="${staEsc(p.deal.split('|')[1] || '')}"><small>Deal</small>${staShortDay(p.deal.split('|')[0])}</span>` : '')
    : chip('Products', staInt(c.ps.length)) + chip('Campaign', staEsc(c.cn));
  const rows = c.rows.length ? `<details class="ig-dd"${IG.open && IG.open[k + '|' + id] ? ' open' : ''} data-igdd="${staEsc(k + '|' + id)}"><summary>${staInt(c.rows.length)} change${c.rows.length === 1 ? '' : 's'} · ${staInt(live.length)} ticked <span class="sta-dash">— show</span></summary>`
    + `<table class="xl ig-rows"><thead><tr><th class="rbq-ck"></th><th>Change</th><th>Campaign · ad group</th><th class="num" title="Amazon's advertised-product report, 30 days">Impr. 30 d</th><th class="num">Spend 30 d</th><th></th></tr></thead><tbody>${c.rows.map(igRowHtml).join('')}</tbody></table></details>`
    : `<p class="sta-dash ig-none">${k === 'over' && p && !p.tgt ? 'No target ACoS for it: no bid is raised (set one in Lists & settings).' : k === 'over' ? 'Its ads already run, and its ACoS is not under target: nothing to raise.' : 'No product ad to change here.'}</p>`;
  // Changes there, none ticked (a deal soon, a launch campaign, already in review): the main button opens them to choose.
  const choose = !live.length && c.rows.some(r => !r.blocked);
  const acts = c.block ? '' : choose
    ? `<button type="button" class="ig-do ghost" data-igchoose="${staEsc(k + '|' + id)}" title="${staEsc((c.rows.find(r => r.note) || {}).note || 'Tick the changes to make')}">Choose changes</button><small class="ig-dowhat">${staEsc((c.rows.find(r => r.note) || {}).note || 'none ticked')}</small>`
    : igBar(`ig:${k}|${id}`, () => igTicked(k, id), 'sm');
  const head = p ? pkProduct(p.asin, p.skus, p.title, '', { parent: igParent(p.asin) }) : `<div class="ig-ititle" title="${staEsc(c.cn)}"><b>${staEsc(c.cn)}</b></div><div class="ig-isub">Every product in it is out of stock or paused for stock</div>`;
  return `<div class="ig-item" data-igitem="${staEsc(p ? p.asin : 'cp:' + c.cid)}"><div class="ig-imid">${head}`
    + `<div class="ig-isub"><button type="button" class="sta-linkbtn" data-igopen="${staEsc(p ? p.asin : 'cp:' + c.cid)}">Details</button></div>`
    + `<div class="ig-chips">${figs}</div><p class="ig-why">${staEsc(p ? p.why : 'Pause the campaign; "Back in stock" enables it again.')}</p>${rows}</div>`
    + `<div class="ig-iact">${acts}</div></div>`;
}
// What fixes a card that offers no action.
function igFixHtml(block) {
  if (/old|time unknown|time is unknown/.test(block)) return igRsHtml();
  if (/FC transfer/.test(block)) return '<small>Needs the FC transfer in Sellora\'s stock data (backend: stock/{brand}.rsv).</small>';
  if (/Ads entities/.test(block)) return '<button type="button" class="sta-btn sm" data-iggo="st">Open Search Term Analysis (reads the ads)</button>';
  return '';
}
// The cards the page shows under the Show chip / box picked (the Excel file has one sheet for each of them).
const igCardShown = k => IG.box !== 'watch' && (!IG.box || IG.box === k || (IG.box === 'risk' && ['oos', 'low'].includes(k)));
function igCardsHtml(M) {
  const V = igVisible(M), locked = staApplySteps().filter(s => !s.ok);
  return IG_CARDS.filter(([k]) => igCardShown(k)).map(([k, t]) => {
    const v = V[k], n = IG.shown[k] || IG_PAGE, shown = v.items.slice(0, n);
    const all = v.items.flatMap(c => igLive(c).map(r => ({ card: k, r, p: c.p || null })));
    const head = `<div class="ig-chead"><div class="tt"><b>${staEsc(t)} <span class="rb-count">${staInt(v.items.length + v.nospend.length + v.idle.length)}</span></b><small>${staEsc(IG_CARD_TIP[k])}`
      + `${k === 'over' ? ' <button type="button" class="sta-linkbtn" data-iggo="deals">Plan a deal →</button>' : ''}${k === 'low' && M.boxes.watch ? ` <small class="sta-dash">${staInt(M.boxes.watch)} more on the watch list</small>` : ''}</small></div>`
      // the whole card at once: the kit's bar over every ticked row the filters show in it
      + (all.length ? `<div class="ig-cact"><small>All ${staInt(all.length)} ticked in ${staInt(v.items.length)}:</small>${igBar('igc:' + k, () => igTicked(k), 'sm')}</div>` : '') + '</div>';
    const banner = v.block ? `<div class="ig-banner" role="note"><b>No action offered here now:</b> ${staEsc(v.block)}. ${igFixHtml(v.block)}</div>` : '';
    const body = (!v.items.length && !v.idle.length && !v.nospend.length ? '<p class="sta-dash ig-none">Nothing here with these filters.</p>' : shown.map(c => igItemHtml(k, c, M, locked)).join(''))
      + (v.items.length > shown.length ? `<div class="ig-more"><button type="button" class="ghost sm" data-igmore="${k}">Show ${staInt(Math.min(20, v.items.length - shown.length))} more (${staInt(v.items.length - shown.length)} left)</button></div>` : '')
      + (v.nospend.length ? `<details class="ig-idle ig-nospend"><summary>${staInt(v.nospend.length)} with no ad spend in 7 days <span class="sta-dash">— No recent spend: pausing saves nothing now · show</span></summary>${v.nospend.slice(0, 40).map(c => igItemHtml(k, c, M, locked)).join('')}${v.nospend.length > 40 ? `<p class="sta-dash ig-none">${staInt(v.nospend.length - 40)} more in the table below.</p>` : ''}</details>` : '')
      + (v.idle.length ? `<details class="ig-idle"><summary>${staInt(v.idle.length)} ${v.block ? 'waiting for the fix above' : 'with nothing to change'} <span class="sta-dash">— show</span></summary>${v.idle.slice(0, 40).map(c => igItemHtml(k, c, M, locked)).join('')}${v.idle.length > 40 ? `<p class="sta-dash ig-none">${staInt(v.idle.length - 40)} more in the table below.</p>` : ''}</details>` : '');
    return `<div class="card sta-tcard ig-card ig-k-${k}" data-igcard="${k}">${head}${banner}<div class="ig-body">${body}</div></div>`;
  }).join('');
}
// The filter row: what to show (with counts), ads, cover, selling, actionable only, deal soon, sort.
function igFiltersHtml(M) {
  const F = IG.f, V = igVisible(M);
  const seg = (attr, list, cur) => `<div class="seg" role="group">${list.map(([k, t]) => `<button class="segbtn${cur === k ? ' on' : ''}" type="button" ${attr}="${k}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>`;
  const count = k => (k === 'watch' ? M.boxes.watch : V[k].items.length + V[k].idle.length);
  const chips = [['', 'All']].concat(IG_CARDS.map(([k, t]) => [k, t.replace(', still advertised', '')]), [['watch', 'Watch']]).map(([k, t]) => {
    const on = (IG.box || '') === k;
    return `<button type="button" class="sta-chip${on ? ' on' : ''}" data-igshow="${k}" aria-pressed="${on}">${staEsc(t)}${k ? `<span>${staInt(count(k))}</span>` : ''}</button>`;
  }).join('');
  const CR = igCoverRange(F, M.set), cv = v => (v == null ? '' : staEsc(String(v)));
  const any = F.ads || CR || F.sell || F.deal || !F.act || IG.box || IG.q || F.parent;
  // the parents of the brand's products (with how many), and the one picked even when none of them has it now
  const pars = new Map();
  M.products.forEach(p => { const x = igPar(p.asin); if (x) pars.set(x, (pars.get(x) || 0) + 1); });
  if (F.parent && !pars.has(F.parent)) pars.set(F.parent, 0);
  const parSel = `<label class="sta-fld"><span class="sta-lab">Parent ASIN</span><select data-igfparent="1" aria-label="Show only the products of one parent ASIN"${pars.size ? '' : ' disabled title="No parent ASIN is known for these products (PPC &amp; Organic and Search Term Analysis hold them)"'}>`
    + `<option value="">Any parent</option>${[...pars.entries()].sort((a, z) => (a[0] < z[0] ? -1 : 1)).map(([x, n]) => `<option value="${staEsc(x)}"${F.parent === x ? ' selected' : ''}>${staEsc(x)} (${staInt(n)})</option>`).join('')}</select></label>`;
  return `<div class="ig-frow"><span class="sta-lab">Show</span><div class="sta-chips ig-show">${chips}</div></div>`
    + `<div class="ig-frow"><div class="sta-fld"><span class="sta-lab">Ads</span>${seg('data-igfads', [['', 'Any'], ['run', 'Running'], ['paused', 'Paused'], ['none', 'In no campaign']], F.ads)}</div>`
    + `<div class="sta-fld"><span class="sta-lab" title="Days of stock at the current pace: more than the first number and under the second (either may be empty). The buttons fill them.">Cover, days</span>`
    + `<div class="ig-cover"><span class="ig-crange">more than <input type="number" min="0" step="1" data-igfcmin="1" value="${CR ? cv(CR.gt) : ''}" placeholder="0" aria-label="Cover more than (days)"> under <input type="number" min="0" step="1" data-igfcmax="1" value="${CR ? cv(CR.lt) : ''}" placeholder="any" aria-label="Cover under (days)"></span>`
    + `${seg('data-igfcover', [['', 'Any'], ['low', `< ${M.set.low} d`], ['watch', `< ${M.set.watch} d`], ['over', `> ${M.set.over} d`]], F.cmin !== '' || F.cmax !== '' ? '-' : F.cover)}</div></div>`
    + `<div class="sta-fld"><span class="sta-lab">Selling</span>${seg('data-igfsell', [['', 'Any'], ['yes', 'Selling'], ['no', 'Not selling']], F.sell)}</div>`
    + `<label class="ig-tog"><input type="checkbox" class="sta-cb" data-igfact="1"${F.act ? ' checked' : ''}> <span>Actionable only</span></label>`
    + `<label class="ig-tog"><input type="checkbox" class="sta-cb" data-igfdeal="1"${F.deal ? ' checked' : ''}> <span>Deal in 7 days</span></label>`
    + `<label class="sta-fld"><span class="sta-lab">Sort</span><select data-igfsort="1" aria-label="Sort the recommendations">${IG_SORTS.map(([k, t]) => `<option value="${k}"${F.sort === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`
    + parSel + (any ? '<button type="button" class="sta-linkbtn" data-igfclear="1">Clear filters</button>' : '') + '</div>';
}
const IG_CARD_TIP = {
  oos: 'Amazon stops serving an ad for an item it cannot ship by itself; pausing keeps bids and budget away and shows the team the true state.',
  fc: 'Units moving between Amazon\'s warehouses come back to fulfillable within days: never paused for stock while they cover the low-cover days.',
  low: 'Pause, or lower its bids −30% (only in campaigns where it is the only product), soonest to run out first.',
  back: 'Everything Sellora paused for stock whose cover is back: enable again. This is why Sellora records its stock pauses.',
  ready: 'Stock with no impressions: enable the paused ad or campaign, or create an Auto campaign (always through review).',
  over: 'Push: enable everywhere and raise bids +15% only while its ACoS is under target; consider a deal.',
  camp: 'A running campaign whose every product is out of stock or paused for stock: pause the campaign; card "Back in stock" enables it again.',
};
function igForecastHtml(M) {
  const F = M.forecast, max = Math.max(1, ...F.map(d => d.out.length));
  const sp = igSum(F, d => d.spend), sa = igSum(F, d => d.sales), fix = igSum(F, d => d.fix), n = igSum(F, d => d.out.length);
  return `<div class="card sta-tcard ig-fc"><div class="sta-thead"><div class="tt"><b>Next 14 days</b><small>${staInt(n)} product${n === 1 ? '' : 's'} run out · spend at risk ${staMoney0(sp)} · sales at risk ${staMoney0(sa)} · inbound would fix ${staInt(fix)} if it arrives in time (its date is not stored)</small></div></div>`
    + `<div class="ig-bars" role="group" aria-label="Products running out, day by day">${F.map((d, i) => `<button type="button" class="ig-bar${IG.fday === i ? ' on' : ''}" data-igday="${i}" title="${staEsc(`${staShortDay(d.d)}: ${d.out.length} run out · spend at risk ${staMoney0(d.spend)} · sales at risk ${staMoney0(d.sales)}`)}"><i style="--h:${(d.out.length / max).toFixed(3)}"></i><small>${staShortDay(d.d).replace(/ .*/, '')}</small></button>`).join('')}</div></div>`;
}
// (out of stock now: cover 0 and "runs out" today, so it sorts first, as the cards put it)
const IG_COLS = { title: p => p.title || p.asin, ful: p => p.ful, fc: p => p.fc, inb: p => p.inb, v: p => p.v, cover: p => (p.outNow ? 0 : p.cover == null ? null : isFinite(p.cover) ? p.cover : 1e9),
  out: p => (p.outNow ? '0000-00-00' : p.outDate || null), ads: p => p.ads.length, spend: p => p.spend7, acos: p => p.acos7, card: p => p.card || null };
// The product table's rows as the page shows them: the same filters as the cards (igPass, which also searches campaign names),
// the box / Show chip, a day of the forecast; sorted by the column picked.
function igTableRows(M) {
  const F = IG.fday >= 0 ? new Set(M.forecast[IG.fday].out) : null;
  let rows = M.products.filter(p => igPass(p, M) && (!F || F.has(p.asin)) && (!IG.box || (IG.box === 'risk' ? p.risk7 > 0 : p.card === IG.box)));
  const f = IG_COLS[IG.sort.k] || IG_COLS.cover;
  rows = rows.slice().sort((a, z) => { const x = f(a), y = f(z); if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1; return (x < y ? -1 : x > y ? 1 : 0) * IG.sort.dir; });
  return rows;
}
function igTableHtml(M, S, tid) {
  // Stage 6: the table's id (each brand's own under Both brands); past 500 products, pages of 500 — back to the first when
  // the brand, the search, the box, the filters, the day or the sort change.
  tid = tid || 'igTable';
  const all = igTableRows(M);
  const key = JSON.stringify([IG.brand, IG.q, IG.box, IG.f, IG.sort, IG.fday, all.length]);
  if (!IG.pgs) IG.pgs = {};
  if (!IG.pgs[tid] || IG.pgs[tid].key !== key) IG.pgs[tid] = { key, pg: 0 };
  const PG = typeof pkPage === 'function' ? pkPage(all.length, IG.pgs[tid].pg) : { on: false };
  const rows = PG.on ? all.slice(PG.from, PG.to) : all;
  const th = (k, t, cls) => `<th${cls ? ` class="${cls}"` : ''}><button type="button" class="rbsh-sort${IG.sort.k === k ? ' on' : ''}" data-igsort="${k}">${t}${IG.sort.k === k ? (IG.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  const cls = p => (p.cover == null ? '' : !isFinite(p.cover) || p.cover > M.set.over ? 'ig-c-over' : p.cover < M.set.low ? 'ig-c-low' : p.cover < M.set.watch ? 'ig-c-watch' : 'ig-c-ok');
  // the status: a button that shows its card (the watch list: the table filtered to it)
  const chip = p => {
    const k = p.card || '', t = k ? (IG_CARDS.find(c => c[0] === k) || ['', 'Watch'])[1] : '';
    return k ? `<button type="button" class="rb-st ig-st-${k} ig-stbtn" data-igshow="${k}" title="${staEsc(`Show the “${t}” ${k === 'watch' ? 'list' : 'card'}`)}">${staEsc(t)}</button>` : '<span class="sta-dash">—</span>';
  };
  return `<div class="card sta-tcard"><div class="sta-thead"><div class="tt"><b>Products <span class="rb-count">${staInt(all.length)}</span></b><small>Velocity: units ÷ the window's days (Sellora keeps no daily stock history, so days at 0 stock are not taken out). A row, or its Details, opens the product; its status shows its card.${IG.fday >= 0 ? ` Showing those running out on ${staShortDay(M.forecast[IG.fday].d)}.` : ''}</small></div><span id="${tid.replace('igTable', 'igCols')}" class="pk-colhost"></span></div>`
    + `<div class="sta-wrap"><table id="${tid}" class="xl ig-table"><thead><tr>${th('title', 'Product')}${th('ful', 'Fulfillable', 'num')}${th('fc', 'FC transfer', 'num')}${th('inb', 'Inbound', 'num')}${th('v', `Velocity ${M.set.win} d (7 d)`, 'num')}${th('cover', 'Cover', 'num')}${th('out', 'Runs out')}${th('ads', 'Campaigns', 'num')}${th('spend', 'Ad spend 7 d', 'num')}${th('acos', 'ACoS 7 d', 'num')}${th('card', 'Status')}</tr></thead><tbody>`
    + (rows.map(p => `<tr class="rb-row ig-tr" data-igopen="${staEsc(p.asin)}"><td class="rb-item"><div class="rb-ttl"><b>${staEsc(p.title || p.asin)}</b></div><small class="sta-s">${staEsc(p.skus.join(', '))} · ASIN ${pkAsinLink(p.asin)}${igPar(p.asin) ? ' · parent ' + pkAsinLink(igPar(p.asin)) : ''}</small>`
      + `<button type="button" class="sta-linkbtn ig-tdet" data-igopen="${staEsc(p.asin)}" aria-label="${staEsc('Details of ' + (p.title || p.asin))}">Details</button></td>`
      + `<td class="num">${p.ful == null ? '<span class="sta-dash">—</span>' : staInt(p.ful)}</td><td class="num">${p.fc == null ? '<span class="sta-dash" title="Not stored in Sellora">—</span>' : staInt(p.fc)}</td>`
      + `<td class="num">${p.inb == null ? '<span class="sta-dash" title="Not in the stock data">unknown</span>' : staInt(p.inb)}</td>`
      + `<td class="num">${igVel(p.v)} <small>(${igVel(p.v7)})</small>${p.trend != null && Math.abs(p.trend) >= 0.15 ? ` <span class="${p.trend > 0 ? 'dsc-up' : 'dsc-dn'}">${p.trend > 0 ? '▲' : '▼'}</span>` : ''}</td>`
      // out of stock now: no cover (as the cards), "Out now" in Runs out — since when is not known (no daily stock history is kept)
      + (p.outNow ? '<td class="num ig-nocover" title="No cover: out of stock"></td><td><b class="ig-c-low" title="No fulfillable unit in the stock read. Since when is not known: Sellora keeps no daily stock history.">Out now</b></td>'
        : `<td class="num"><b class="${cls(p)}">${igDays(p.cover)}</b></td><td>${p.outDate ? staShortDay(p.outDate) : '<span class="sta-dash">—</span>'}</td>`)
      + `<td class="num">${staInt(p.ads.filter(igRunning).length)} / ${staInt(p.ads.length)}</td><td class="num">${p.spend7 == null ? '—' : staMoney0(p.spend7)}</td><td class="num">${p.acos7 == null ? '—' : staPct(p.acos7)}</td><td>${chip(p)}</td></tr>`).join('')
      || '<tr><td colspan="11" class="rb-empty">No product with these choices.</td></tr>') + '</tbody></table></div>'
    + (PG.on ? `<div data-igpgt="${tid}">${pkPager(all.length, PG.page, 'products')}</div>` : '') + '</div>';
}
// The selection bar: what is ticked, and Apply / Send to review / Download (Apply locked shows the missing steps).
// Shown only once the person has ticked or unticked something, or after an action said something: each recommendation and
// each card carries its own buttons, so the page's default ticks never make a "820 ticked" bar.
function igActBar() {
  const list = IG.brand === 'ALL' ? [] : igTicked(), el = $('igSel'), left = staApplySteps().filter(s => !s.ok);
  el.classList.toggle('hide', !(IG.touched && list.length) && !IG.msg);
  el.innerHTML = `<span><b>${staInt(list.length)} ticked</b> <small>in what the filters show</small></span>${IG.msg ? `<span class="rbq-why">${staEsc(IG.msg)}</span><button type="button" class="sta-linkbtn" data-igmsgx="1">OK</button>` : ''}`
    + `<button type="button" data-igact="apply"${list.length && !left.length ? '' : ' disabled'} title="${staEsc(left.length ? 'Locked — waiting for: ' + left.map(s => s.t + ' (' + s.who + ')').join('; ') : 'Dry run first, then for real, with an undo')}">Apply…</button>`
    + `<button type="button" class="ghost" data-igact="review"${list.length ? '' : ' disabled'}>Send to review</button><button type="button" class="ghost" data-igact="bulk"${list.length ? '' : ' disabled'}>Download bulk file</button>`
    + (left.length ? `<small class="ig-locked">Apply locked: ${left.map(s => staEsc(s.s)).join(', ')}</small>` : '');
}
// The confirm dialog: every change listed, the stock's age for any pause, the dry run first.
function igConfirmOpen(only) {
  const list = only || igTicked(), st =(igSources().stock[IG.brand] || {}), h = st.at ? Math.round(igHours(st.at)) : null;
  const pauses = list.filter(o => /^pause/.test(o.r.act)).length;
  IG.conf = { list, dry: null, busy: false };
  $('igConfBody').innerHTML = (pauses ? `<div class="sta-tgtwarn"><b>Stock data is ${h} hours old.</b> ${pauses} pause${pauses === 1 ? '' : 's'} below rest on it.</div>` : '')
    + `<table class="xl"><thead><tr><th>Change</th><th>Product</th><th>Campaign · ad group</th><th>Amazon call</th></tr></thead><tbody>${list.map(o => {
      const it = igItem(IG.brand, o.r, o.p, o.card), c = igApiCall(it);
      return `<tr><td>${staEsc(it.what)}</td><td>${staEsc(o.r.sku || '')}${o.r.asin ? `${o.r.sku ? ' · ' : ''}ASIN ${pkAsinLink(o.r.asin)}` : ''}</td><td>${staEsc(o.r.cn || '')}<small class="sta-s">${staEsc(o.r.agn || '')}</small></td><td><small>${c ? staEsc(c.method + ' ' + (c.path || c.steps.map(s => s.path).join(' → '))) : 'no call: ids not on record'}</small></td></tr>`;
    }).join('')}</tbody></table>`;
  $('igConfNote').textContent = 'Dry run first: Amazon is asked, nothing changes. Then Apply for real.';
  $('igConfReal').disabled = true;
  $('igConf').classList.remove('hide');
}
// The details (the page kit's drawer): why, Act (the card's own bid changes + the bar), Where it runs (every campaign × ad group
// the product is in, its states and the right action for its stock, the window and the last 7 days), Numbers, Product
// (stock, velocity, cover, 60 days of units), History. A campaign (campaign safety): its ad groups and the products in it.
function igDrawerOpen(asin) {
  if (!IG_M) return;
  const S = igSources(), b = IG.brand, M = IG_M;
  // Demo data: Where it runs reads the demo's own product ads and campaign record (the caches hold the real account's)
  const src = S.demo ? { pack: (S.ag || {})[b] || null, ent: S.ent(b) } : {};
  if (String(asin).startsWith('cp:')) {
    const cid = asin.slice(3), c = M.cards.camp.find(x => x.cid === cid);
    if (!c) return;
    const r = c.rows[0];
    pkRecOpen({ key: 'ig:' + asin, brand: b, reason: 'stock', title: c.cn, sub: `Campaign · ${staEsc(staBrandName(b))}`, demo: () => IG.demo,
      why: `<p><b>Campaign safety</b> — every product in it is out of stock or paused for stock: ${c.ps.map(p => staEsc(p.skus[0] || p.asin)).join(', ')}.</p>${r.note ? `<p class="pk-rnote">${staEsc(r.note)}</p>` : ''}`,
      own: c.block ? [] : [Object.assign(igChange({ card: 'camp', r, p: null }), { on: !!r.tick && !r.blocked, note: r.note })],
      where: Object.assign({ cids: [cid] }, src), win: 'Window (advertised-product report, 30 d)', d7: 'Last 7 days (search terms)', advertised: [cid], winShort: '30 d',
      history: pkHistoryHtml(x => x.kind === 'stock' && x.cid === cid, 'No stock change by Sellora on this campaign yet.'), done: () => { IG_M = null; renderInvGuard(); } });
    return;
  }
  const p = M.products.find(x => x.asin === asin);
  if (!p) return;
  IG.sel = asin;
  const days = [];
  for (let i = 60; i >= 1; i--) { const d = sdShift(S.today, -i), x = S.day(asin, d); days.push({ d, u: x ? x.u || 0 : null }); }
  const mx = Math.max(1, ...days.map(x => x.u || 0));
  const bars = days.map(x => `<i class="${x.u == null ? 'is-na' : ''}" style="--h:${x.u == null ? 0 : (x.u / mx).toFixed(3)}" title="${staShortDay(x.d)}: ${x.u == null ? 'not held' : staInt(x.u) + ' units'}"></i>`).join('');
  const card = p.card ? (IG_CARDS.find(c => c[0] === p.card) || ['', 'Watch'])[1] : 'No card';
  const c = p.card ? (M.cards[p.card] || []).find(x => x.p === p) : null;
  // the card's own bid changes stay the card's proposals (the where rows carry the state changes)
  const own = c && !c.block ? c.rows.filter(r => r.act === 'bid').map(r => Object.assign(igChange({ card: p.card, r, p }), { on: igOn(r), note: r.note })) : [];
  const stock = p.card === 'oos' || p.card === 'low' ? (p.outNow ? 'out' : 'low') : p.card === 'back' ? 'back' : '';
  const paused = new Set([...igStockPauses(S, b).values()].map(x => `${x.ag}|${x.stock.sku}`));
  const V = p.win || {}, lo7 = sdShift(S.today, -7), hi7 = sdShift(S.today, -1), x7 = S.days(asin, lo7, hi7) || {};
  const win = `${M.set.win} d · ${staShortDay(V.lo)}–${staShortDay(V.hi)}`;
  // Numbers: Amazon's advertised-product report (Where it runs' rows, added up) and PPC & Organic's daily figures, each with its
  // own dates; on the same dates one block (Numbers = Where it runs), else both, said so (pkWinBlocks)
  const wspec = Object.assign({ brand: b, asins: [asin], stock: c && c.block ? '' : stock, paused }, src), wrows = pkWhereRows(wspec);
  const DAY = 'PPC & Organic\'s daily figures', end = (d, hi) => (d && d < hi ? d : hi);
  const fig = x => pkFigs({ c: x.cl != null ? x.cl : x.clicks, sp: x.spend, s: x.adSales, o: x.adO != null ? x.adO : x.adOrders, u: x.adU != null ? x.adU : null });
  const W = pkWinBlocks((src.pack || pkAgPack(b)) ? wrows : null, pkAgSpan(b, src.pack),
    { src: DAY, what: `${M.set.win} d`, from: V.lo, to: end(V.adTo, V.hi), m: V.sp == null && V.c == null && V.as == null ? null : pkFigs({ c: V.c, sp: V.sp, s: V.as, o: V.o, u: V.au }), why: 'PPC & Organic\'s daily figures are not loaded on this screen',
      na: { i: 'The daily figures hold no impressions', u: 'No ad units for these days' } });
  pkRecOpen({ key: 'ig:' + asin, brand: b, reason: 'stock', title: p.title || asin, sub: `${staEsc(staBrandName(b))} · ${staEsc(card)}`, demo: () => IG.demo,
    head: pkProduct(asin, p.skus, p.title, '', { parent: igParent(asin) }),
    why: `<p><b>${staEsc(card)}</b> — ${staEsc(p.why || 'Nothing to do now.')}</p>${c && c.block ? `<p class="pk-rnote">No action offered now: ${staEsc(c.block)}.</p>${/old|time is unknown/.test(c.block) ? `<p class="ig-rs">${igRsHtml(true)}</p>` : ''}` : ''}`,
    own, rows: wrows, where: wspec, win: 'Window (advertised-product report, 30 d)', d7: 'Last 7 days (search terms, its ad group)',
    numbers: pkNumbersHtml(W.win, { label: `Ads · 7 d · ${pkRange(lo7, end(x7.adTo, hi7))} · ${DAY}`, m: x7.has ? fig(x7) : null, na: { i: 'The daily figures hold no impressions', u: 'No ad units for these days' } },
      Object.assign([['Total sales (ads + organic)', pkMoney(V.rev)], ['Units (ads + organic)', pkInt(V.u)], ['Organic sales', pkMoney(p.org)], ['TACoS', V.rev > 0 && V.sp != null ? pkPct(V.sp / V.rev * 100) : pkNa('No sales in the window')]], { label: `All sales · ${win} · ${DAY}` }), W.note),
    product: pkFigTiles([['Fulfillable', p.ful == null ? pkNa() : staInt(p.ful)], ['FC transfer', p.fc == null ? pkNa('Not stored in Sellora') : staInt(p.fc)], ['Inbound', p.inb == null ? pkNa('Not in the stock data') : staInt(p.inb)],
      ['Units a day', p.v === 0 ? `no sales in ${M.set.win} d` : `${igVel(p.v)} · 7 d ${igVel(p.v7)}`], ['Cover · with inbound', p.outNow ? 'Out now' : `${igDays(p.cover)} · ${igDays(p.coverIn)}`], ['Runs out', p.outNow ? 'Out now' : p.outDate ? staShortDay(p.outDate) : '—']])
      + `<h5 class="pk-h5">Units, the last 60 days <small>${S.wFrom ? 'held from ' + staShortDay(S.wFrom) : ''}; daily stock is not stored, so only today's is known</small></h5><div class="ig-spark">${bars}</div>`
      // where to act on the stock itself: its forecast (reorder, lead time) and, overstocked, a deal
      + (IG.demo ? '' : `<p class="ig-dract">${typeof foDrawerOpen === 'function' ? `<button type="button" class="sta-linkbtn" data-igfo="${staEsc(asin)}">Open its forecast (reorder, lead time) →</button>` : ''}${p.card === 'over' ? ' <button type="button" class="sta-linkbtn" data-pkgo="deals">Plan a deal →</button>' : ''}</p>`),
    history: pkHistoryHtml(x => x.kind === 'stock' && x.stock && x.stock.asin === asin, 'No stock change by Sellora for it yet.'),
    done: () => { IG_M = null; renderInvGuard(); } });
}

/* ---------- demo data (Dayparting's pattern: made-up stores, nothing saved, sent or applied) ---------- */
function igDemoRefuse(what) { IG.demoMsg = `${what} is off while the demo is on.`; return IG.demoMsg; }
function igDemoSources(today) {
  const rnd = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(23);
  const P = [['B0DEMO01', 'DEMO-TC-01', 0, 0, 9, 'E'], ['B0DEMO02', 'DEMO-TC-02', 14, 0, 6, 'E'], ['B0DEMO03', 'DEMO-RN-03', 2, 40, 5, 'a'], ['B0DEMO04', 'DEMO-NP-04', 120, 0, 0.4, 'a'],
    ['B0DEMO05', 'DEMO-PC-05', 60, 0, 4, 'E'], ['B0DEMO06', 'DEMO-PC-06', 900, 0, 3, 'E'], ['B0DEMO07', 'DEMO-TC-07', 45, 0, 2, 'none'], ['B0DEMO08', 'DEMO-RN-08', 80, 0, 6, 'a']];
  const m = {}, rsv = {}, inn = {}, skuOf = {}, rows = {}, adRows = [], cp = {}, ag = {}, kw = [];
  P.forEach(([a, sku, ful, fc, v, st], i) => {
    m[sku] = ful; rsv[sku] = [fc, 0]; skuOf[a] = [sku];
    if (i === 1) inn[sku] = [0, 30, 10];
    const days = {};
    for (let k = 45; k >= 1; k--) { const u = Math.max(0, Math.round(v * (0.6 + rnd() * 0.8))); days[sdShift(today, -k)] = { u, rev: u * 29, clicks: u * 3, spend: Math.round(u * 4.2 * 100) / 100, adOrders: Math.round(u / 3), adSales: u * 12 }; }
    rows[a] = { days };
    if (st === 'none') return;
    const cid = 'DEMO-CP-' + (i + 1), agid = 'DEMO-AG-' + (i + 1);
    cp[cid] = [`Demo · ${sku} · Exact`, 'ENABLED', 25, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', Date.now() - 90 * 864e5];
    ag[agid] = [cid, 'Demo ad group', 0.8, 'ENABLED'];
    adRows.push({ ag: agid, cid, a, sku, i: i === 3 ? 0 : 900 + i * 50, c: 30, sp: 60 + i * 5, o: 6, s: 180, st });
    kw.push([`DEMO-KW-${i + 1}`, agid, cid, `demo ${sku.toLowerCase()}`, 'EXACT', 0.9, 'ENABLED', 0]);
  });
  const ent = { kw: new Map(kw.map(k => [k[1] + '|' + k[3] + '|exact', { id: k[0], ag: k[1], cid: k[2], bid: k[5], st: k[6], kind: 'kw' }])), tg: new Map(), cp, ag, at: today + ' 07:00' };
  const at = new Date(Date.now() - 3 * 3600000).toISOString();
  return { today, demo: true, stock: { SP: { m, in: inn, rsv, at, skuOf } },
    days: (a, lo, hi) => { const d = (rows[a] || {}).days || {}; let u = 0, rev = 0, spend = 0, adSales = 0, clicks = 0, adOrders = 0, has = false; Object.entries(d).forEach(([k, x]) => { if (k >= lo && k <= hi) { has = true; u += x.u; rev += x.rev; spend += x.spend; adSales += x.adSales; clicks += x.clicks; adOrders += x.adOrders; } }); return { u, rev, spend, adSales, clicks, adOrders, has }; },
    day: (a, d) => ((rows[a] || {}).days || {})[d] || null, wFrom: sdShift(today, -45), wAt: today + ' 05:12',
    ag: { SP: { rows: adRows, stAt: today + ' 05:00', from: sdShift(today, -30), to: sdShift(today, -1) } }, entAt: ent.at, ent: b => (b === 'SP' ? ent : null), trend: null, age: {},
    // one planned deal (on the low-cover product), so the demo shows a flagged change beside the ticked ones
    ev: { events: {}, plan: { [`B0DEMO02|${sdShift(today, -new Date(today + 'T00:00:00Z').getUTCDay())}`]: { t: 'LD', v: 20, s: sdShift(today, 3), d: 2 } }, brandOf: () => '' },
    rl: [{ id: 'demo-1', kind: 'stock', brand: 'SP', status: 'applied', at: Date.now() - 864e5 * 5, stock: { act: 'pause-ad', asin: 'B0DEMO08' }, what: 'Pause product ad · DEMO-RN-08', by: 'Demo' }],
    set: () => Object.assign({}, IG_DEF) };
}
function igDemoSet(on) {
  IG.demo = !!on;
  IG.demoS = on ? igDemoSources(sdToday()) : null;
  IG.demoMsg = '';
  IG.ticks = {};
  IG.box = '';
  IG.fday = -1;
  if (on) IG.brand = 'SP';
  renderInvGuard();
}

/* ---------- wiring ---------- */
function igWire() {
  if (IG.wired || !$('paneInvguard')) return;
  IG.wired = true;
  const pane = $('paneInvguard');
  $('igBrand').addEventListener('change', e => { IG.brand = e.target.value === 'CPC' ? 'CPC' : e.target.value === 'ALL' ? 'ALL' : 'SP'; IG.ticks = {}; IG.msg = ''; renderInvGuard(); });
  { let t = 0; $('igQ').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { IG.q = $('igQ').value; renderInvGuard(); }, 150); }); }
  $('igDemoBtn').addEventListener('click', () => igDemoSet(!IG.demo));
  $('igLegendBtn').addEventListener('click', () => { $('igLegendBody').innerHTML = igLegendHtml(); $('igLegend').classList.remove('hide'); });
  if ($('igRlBtn')) $('igRlBtn').addEventListener('click', () => staRlOpen('invguard'));   // the review list on Inventory Guard's view
  $('igCsv').addEventListener('click', igCsv);
  $('igBulkBtn').addEventListener('click', async () => { IG.msg = await igBulk(igTicked()); renderInvGuard(); });
  pane.addEventListener('click', async e => {
    if (e.target.closest('a.pk-asin,[data-pkcopy]')) return;   // the ASIN opens Amazon, the copy button copies: no drawer
    if (igBothRoute(e)) return;
    // the product table's pages (Stage 6: past 500 products)
    const pg = e.target.closest('[data-igpgt] [data-pkpg]');
    if (pg) { const tid = pg.closest('[data-igpgt]').dataset.igpgt; if (!pg.disabled && IG.pgs && IG.pgs[tid]) { IG.pgs[tid].pg = +pg.dataset.pkpg; renderInvGuard(); } return; }
    const t = e.target.closest('[data-igbox],[data-igsort],[data-igday],[data-igopen],[data-igdemo],[data-igact],[data-iggo],[data-igdo],[data-igcdo],[data-igmore],[data-igshow],[data-igfads],[data-igfcover],[data-igfsell],[data-igfclear],[data-igmsgx],[data-igchoose]');
    // a click on a recommendation (not on one of its controls) opens its details
    if (!t && !e.target.closest('button,a,input,select,label,summary,textarea')) { const it = e.target.closest('[data-igitem]'); if (it) igDrawerOpen(it.dataset.igitem); return; }
    if (!t || e.target.closest('[data-igtick]')) return;
    const d = t.dataset;
    // a recommendation's own buttons, and a card's "all" buttons: the ticked changes of that recommendation / that card
    if (d.igdo || d.igcdo) {
      const list = d.igdo ? igTicked(d.igk, d.igid) : igTicked(d.igk), what = d.igdo || d.igcdo;
      if (!list.length) return;
      if (what === 'apply') igConfirmOpen(list);
      else { IG.msg = what === 'review' ? await igSend(list) : await igBulk(list); renderInvGuard(); }
      return;
    }
    if (d.igmore) { IG.shown[d.igmore] = (IG.shown[d.igmore] || IG_PAGE) + 20; renderInvGuard(); return; }
    if (d.igchoose) { IG.open[d.igchoose] = true; renderInvGuard(); return; }
    if (d.igshow != null) { IG.box = d.igshow; IG.shown = {}; renderInvGuard(); return; }
    if (d.igfads != null || d.igfcover != null || d.igfsell != null) {
      if (d.igfads != null) IG.f.ads = d.igfads;
      if (d.igfcover != null) { IG.f.cover = d.igfcover; IG.f.cmin = ''; IG.f.cmax = ''; }
      if (d.igfsell != null) IG.f.sell = d.igfsell;
      IG.shown = {};
      renderInvGuard();
      return;
    }
    if (d.igfclear) { IG.f = Object.assign({}, IG_F_DEF); IG.box = ''; IG.q = ''; $('igQ').value = ''; IG.shown = {}; renderInvGuard(); return; }
    if (d.igmsgx) { IG.msg = ''; igActBar(); return; }
    if (d.igbox) { IG.box = IG.box === d.igbox ? '' : d.igbox; IG.shown = {}; renderInvGuard(); }
    else if (d.igsort) { IG.sort = IG.sort.k === d.igsort ? { k: d.igsort, dir: -IG.sort.dir } : { k: d.igsort, dir: 1 }; renderInvGuard(); }
    else if (d.igday != null) { IG.fday = IG.fday === Number(d.igday) ? -1 : Number(d.igday); renderInvGuard(); }
    else if (d.igopen) igDrawerOpen(d.igopen);
    else if (d.igdemo != null) igDemoSet(d.igdemo === '1');
    else if (d.iggo) showTab(d.iggo);
    else if (d.igact === 'apply') igConfirmOpen();
    else if (d.igact === 'review') { IG.msg = await igSend(igTicked()); renderInvGuard(); }
    else if (d.igact === 'bulk') { IG.msg = await igBulk(igTicked()); renderInvGuard(); }
  });
  pane.addEventListener('change', e => {
    if (igBothRoute(e)) return;
    const c = e.target.closest('[data-igtick]');
    if (c) { IG.ticks[c.dataset.igtick] = c.checked; IG.touched = true; renderInvGuard(); return; }
    if (e.target.closest('[data-igfact]')) { IG.f.act = e.target.checked; IG.shown = {}; renderInvGuard(); }
    else if (e.target.closest('[data-igfdeal]')) { IG.f.deal = e.target.checked; IG.shown = {}; renderInvGuard(); }
    else if (e.target.closest('[data-igfsort]')) { IG.f.sort = e.target.value; renderInvGuard(); }
    else if (e.target.closest('[data-igfparent]')) { IG.f.parent = String(e.target.value || '').toUpperCase(); IG.shown = {}; renderInvGuard(); }
    else if (e.target.closest('[data-igfcmin],[data-igfcmax]')) {
      // both boxes as they stand (one may still show a preset's days), typed days replacing the preset
      const row = e.target.closest('.ig-crange') || e.target.parentNode, val = sel => { const el = row && row.querySelector ? row.querySelector(sel) : null; const v = String(el ? el.value : '').trim(); return v !== '' && Number(v) >= 0 ? String(Number(v)) : ''; };
      IG.f.cmin = val('[data-igfcmin]'); IG.f.cmax = val('[data-igfcmax]'); IG.f.cover = '';
      IG.shown = {};
      renderInvGuard();
    }
  });
  // the stock refresh, wherever it is offered (the data line, a card's banner, the details drawer outside the page)
  // (and a product's forecast, from its details)
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', e => {
    const r = e.target && e.target.closest ? e.target.closest('[data-igrs],[data-igfo]') : null;
    if (!r || r.disabled) return;
    if (r.dataset.igrs) igRsGo(r.dataset.igrs); else igFoOpen(r.dataset.igfo);
  });
  // a change list opened stays open when the page draws again
  pane.addEventListener('toggle', e => { const dd = e.target.closest && e.target.closest('[data-igdd]'); if (dd) IG.open[dd.dataset.igdd] = dd.open; }, true);
  $('igConfDry').addEventListener('click', async () => { const r = await igApply(IG.conf.list, true); IG.conf.dry = r; $('igConfNote').textContent = r.msg; $('igConfReal').disabled = !(r.results.length && r.results.every(x => x.ok)) || ADS_CFG.dryRun; });
  $('igConfReal').addEventListener('click', async () => { const r = await igApply(IG.conf.list, false); $('igConfNote').textContent = r.msg; IG.msg = r.msg; IG.ticks = {}; renderInvGuard(); });
  [['igConf', 'igConfX'], ['igLegend', 'igLegendX'], ['igDrawer', 'igDrX']].forEach(([m, x]) => {
    $(x).addEventListener('click', () => $(m).classList.add('hide'));
    $(m).addEventListener('keydown', e => { if (e.key === 'Escape') $(m).classList.add('hide'); });
  });
  $('igConfClose').addEventListener('click', () => $('igConf').classList.add('hide'));
}
function igCsv() {
  if (!IG_M) return;
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Brand', 'ASIN', 'SKUs', 'Title', 'Fulfillable', 'FC transfer', 'Inbound', 'Velocity', 'Velocity 7 d', 'Cover days', 'Runs out', 'Product ads', 'Running', 'Ad spend 7 d', 'Ad sales 7 d', 'Card', 'Why'].join(',')];
  IG_M.products.forEach(p => lines.push([p.brandK || IG.brand, p.asin, p.skus.join(' '), p.title, p.ful, p.fc, p.inb, p.v == null ? '' : p.v.toFixed(2), p.v7 == null ? '' : p.v7.toFixed(2),
    p.cover == null ? '' : isFinite(p.cover) ? p.cover.toFixed(1) : 'no sales', p.outDate, p.ads.length, p.ads.filter(igRunning).length, p.spend7, p.sales7, p.card, p.why].map(cell).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `inventory-guard-${IG.brand}${IG.demo ? '-DEMO' : ''}-${sdToday()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function igLegendHtml() {
  const s = IG_M ? IG_M.set : IG_DEF;
  return [
    ['The data — every number from a store another page uses', 'Stock: the Forecast\'s read of stock/{brand} (viLoad): fulfillable and inbound per SKU, with its time. FC transfer is not stored there: shown "—", and the cards that need it offer no action. Units, sales, ad spend and ad sales per ASIN: Product Performance\'s own sums (pxSumAsin over WDAY, the nightly per-day caches; 45 days kept). Product ads, their state and 30-day impressions: Search Term Analysis\'s ad-group store (Amazon\'s advertised-product report). Campaigns, bids: the ads entities. Brand 7-day totals: the Overview. Old stock: Inventory Age. Deals: the Deal Calendar. The join SKU ↔ ASIN: Listing Health\'s snapshot; rows that do not join are listed, never guessed.'],
    ['The numbers', `Velocity = units in the ${s.win}-day window ÷ its days (Sellora keeps no daily stock history, so days at 0 stock cannot be taken out). Cover = (fulfillable + FC transfer) ÷ velocity; with inbound (shipped + receiving) too. Runs out = today + cover. Spend at risk = the 7-day ad spend ÷ 7 × the days out of stock in the next 7.`],
    ['The cards', `Out of stock & advertised: fulfillable 0, none in FC transfer, a product ad running → pause. In FC transfer: few fulfillable but units in transfer → keep / enable (never paused). Low cover: under ${s.low} days → pause or bids −30% (only where it is the only product); watch under ${s.watch}. Back in stock: Sellora's own stock pauses whose cover is back ≥ ${s.low} days → enable. Ready to advertise: ≥ ${s.ready} fulfillable and 0 impressions in Amazon's 30-day report → enable / create an Auto campaign (review first). Overstock: cover > ${s.over} days → enable, bids +15% only under target. Campaign safety: a running campaign whose every product is out of stock or paused for stock → pause. One product in one card.`],
    ['Never automatic', `Nothing here changes Amazon by itself. Apply works only with Search Term Analysis's switches (config/adsApply and your Apply right), dry run first, each change with an undo; a pause rests on stock no older than ${IG_STALE_H} hours. Launch / ranking campaigns and changes already in the review list are not pre-ticked; a deal in the next 7 days is flagged.`],
    ['Why Sellora remembers stock pauses', 'Every stock change is a review item (kind "stock") in PPC History, so "Back in stock" knows what Sellora paused — and enables only those, never a pause someone made for another reason.'],
  ].map(([t, x]) => `<h4>${t}</h4><p>${staEsc(x)}</p>`).join('');
}

/* ---------- Download Excel (3 Dec 2026, the page kit's pkExport; the button data-pkxl="invguard") ----------
 * Read only, from the model of the last draw (IG_M) and the page's own filters. One sheet per card on show, in the page's
 * order, its recommendations in their order on screen (then the folded ones: no ad spend in 7 days, nothing to change or
 * waiting for a fix — said in "Shown as"), one row per change: its action, ticked or not, "state now → after" (igChange,
 * as the action bar says it); then the next 14 days; then the product table as filtered and sorted (the CSV's columns and
 * more). Product rows start with ASIN, parent ASIN, SKU, title. The Summary: the velocity window and the 7-day dates, the
 * stores' times, the filters, the boxes. */
const IG_XL_SHOWN = { items: 'Recommendation', nospend: 'Folded: no ad spend in 7 days', idle: 'Folded: nothing to change', block: 'Folded: waiting for the fix above' };
function igXlSpec() {
  if (IG.brand === 'ALL') return igXlBoth();
  const M = IG_M, S = igSources(), b = IG.brand, st = S.stock[b];
  if (!M || M.b !== b || !st || (IG.loading && !IG.demo)) return null;
  const V = igVisible(M), set = M.set, E = S.ent(b), yes = v => (v ? 'yes' : 'no');
  const fin = v => (v == null || !isFinite(v) ? null : v);
  const cardName = k => (IG_CARDS.find(c => c[0] === k) || [k, 'Watch'])[1];
  const cpName = cid => (E && E.cp && E.cp[cid] ? E.cp[cid][0] : cid);
  // --- the figures of a product (the cards' chips and the table's columns) ---
  const pFigs = g => [['Why', 'text', x => g(x).why], ['Fulfillable', 'int', x => g(x).ful], ['FC transfer', 'int', x => g(x).fc], ['Inbound (shipped + receiving)', 'int', x => g(x).inb],
    [`Units a day (${set.win} d)`, 'num', x => g(x).v], ['Units a day (7 d)', 'num', x => g(x).v7], ['Cover (days)', 'num', x => fin(g(x).cover)],
    ['Cover note', 'text', x => (g(x).outNow ? 'out now' : g(x).cover === Infinity ? 'no sales in the window' : '')], ['Cover with inbound (days)', 'num', x => fin(g(x).coverIn)],
    ['Runs out', 'date', x => g(x).outDate || null], ['Ad spend 7 d', 'money', x => g(x).spend7], ['Ad sales 7 d', 'money', x => g(x).sales7], ['ACoS 7 d', 'pct', x => g(x).acos7],
    ['Spend at risk 7 d', 'money', x => g(x).risk7], [`Organic sales ${set.win} d`, 'money', x => g(x).org], ['Deal in 7 days', 'text', x => (g(x).deal ? g(x).deal.replace('|', ' · ') : '')]];
  // --- the cards on show: one row per change ---
  const chCols = [['#', 'int', x => x.n], ['Shown as', 'text', x => x.shown],
    ['Proposed action', 'text', x => (!x.r ? '' : x.r.act === 'bid' ? (x.r.bid.to > x.r.bid.from ? 'Raise bid' : 'Lower bid') : IG_ACT_TXT[x.r.act])],
    ['Change', 'text', x => (x.ch ? x.ch.what : x.none)], ['State now', 'text', x => (x.ch ? x.ch.now : '')], ['After', 'text', x => (x.ch ? x.ch.after : '')],
    ['Ticked', 'text', x => (x.r ? yes(!x.r.blocked && igOn(x.r)) : '')], ['Note', 'text', x => (x.r ? x.r.note : '')], ['No action offered because', 'text', x => x.c.block || ''],
    ['Bulk file', 'text', x => (!x.ch ? '' : x.ch.bulkSkip ? 'not in it: ' + x.ch.bulkSkip : 'can go in it')]];
  const adCols = [['Campaign', 'text', x => (x.r ? x.r.cn : '')], ['Campaign ID', 'text', x => (x.r ? x.r.cid : '')], ['Ad group', 'text', x => (x.r ? x.r.agn : '')], ['Ad group ID', 'text', x => (x.r ? x.r.ag : '')],
    ['Campaign state', 'text', x => (x.r && x.r.cpSt ? pkState(x.r.cpSt) || x.r.cpSt : '')], ['Product ad state', 'text', x => (x.r && x.r.st ? IG_STATE[x.r.st] || x.r.st : '')]];
  const rowCols = [['Keyword / target', 'text', x => (x.r ? x.r.kw : '')], ['Match', 'text', x => (x.r ? x.r.mt : '')], ['Bid now', 'money', x => (x.r && x.r.bid ? x.r.bid.from : null)],
    ['Bid after', 'money', x => (x.r && x.r.bid ? x.r.bid.to : null)], ['Impr. 30 d (this ad)', 'int', x => (x.r ? x.r.i : null)], ['Clicks 30 d (this ad)', 'int', x => (x.r ? x.r.c : null)],
    ['Spend 30 d (this ad)', 'money', x => (x.r ? x.r.sp : null)], ['Ad sales 30 d (this ad)', 'money', x => (x.r ? x.r.s : null)]];
  const cardSheets = IG_CARDS.filter(([k]) => igCardShown(k)).map(([k, t]) => {
    const v = V[k], list = [];
    let n = 0;
    const none = p => (k === 'over' && p && !p.tgt ? 'No target ACoS for it: no bid is raised (set one in Lists & settings).' : k === 'over' ? 'Its ads already run, and its ACoS is not under target: nothing to raise.' : 'No product ad to change here.');
    const add = (c, shown) => { n++; (c.rows.length ? c.rows : [null]).forEach(r => list.push({ c, p: c.p || null, r, n, shown, none: r ? '' : none(c.p), ch: r ? igChange({ card: k, r, p: c.p || null }) : null })); };
    v.items.forEach(c => add(c, IG_XL_SHOWN.items));
    v.nospend.forEach(c => add(c, IG_XL_SHOWN.nospend));
    v.idle.forEach(c => add(c, v.block ? IG_XL_SHOWN.block : IG_XL_SHOWN.idle));
    if (k === 'camp') {
      return pkSheet(t, [['Campaign', 'text', x => x.c.cn], ['Campaign ID', 'text', x => x.c.cid], ['Campaign state', 'text', x => (E && E.cp && E.cp[x.c.cid] ? pkState(E.cp[x.c.cid][1]) : '')]]
        .concat(chCols, [['Advertised ASINs', 'text', x => x.c.ps.map(p => p.asin).join(', ')], ['Advertised SKUs', 'text', x => x.c.ps.flatMap(p => p.skus).join(', ')],
          ['Products in it', 'int', x => x.c.ps.length], ['Why', 'text', () => 'Every product in it is out of stock or paused for stock']]), list);
    }
    return pkSheet(t, pkProdCols(x => ({ asin: x.p.asin, parent: igPar(x.p.asin), sku: x.r && x.r.sku ? x.r.sku : x.p.skus, title: x.p.title, brand: b }))
      .concat([chCols[0], chCols[1]], adCols, chCols.slice(2), rowCols, pFigs(x => x.p)), list);
  });
  // --- the next 14 days ---
  const fc = pkSheet('Next 14 days', [['Date', 'date', d => d.d], ['Products running out', 'int', d => d.out.length], ['ASINs', 'text', d => d.out.join(', ')],
    ['Spend at risk', 'money', d => d.spend], ['Sales at risk', 'money', d => d.sales], ['Inbound would fix (if it arrives in time)', 'int', d => d.fix]], M.forecast);
  // --- the product table, as filtered and sorted on screen ---
  const rows = igTableRows(M);
  const prods = pkSheet('Products', pkProdCols(p => ({ asin: p.asin, parent: igPar(p.asin), sku: p.skus, title: p.title, brand: b })).concat(
    [['Status', 'text', p => (p.card ? cardName(p.card) : '')]], pFigs(p => p).slice(0, 1),
    [['Units in the window', 'int', p => (p.win ? p.win.u : null)], ['Sales in the window', 'money', p => (p.win ? p.win.rev : null)], ['Average price', 'money', p => p.price],
      ['Trend, 7 d against the window', 'pct', p => (p.trend == null ? null : p.trend * 100)]], pFigs(p => p).slice(1),
    [['Product ads', 'int', p => p.ads.length], ['Product ads running', 'int', p => p.ads.filter(igRunning).length],
      ['Campaigns', 'text', p => [...new Set(p.ads.map(r => cpName(r.cid)))].join('; ')], ['Impr. 30 d (its ads)', 'int', p => (p.ads.length ? p.imp30 : null)],
      ['Target ACoS', 'pct', p => (p.tgt && pkHas(p.tgt.tgt) ? p.tgt.tgt : null)], ['Break-even ACoS', 'pct', p => (p.tgt && pkHas(p.tgt.be) ? p.tgt.be : null)],
      ['Units 181+ days old', 'int', p => (p.age ? p.age.old : null)]]), rows);
  // --- the Summary ---
  const hi = sdShift(S.today, -1);
  let lo = sdShift(S.today, -set.win), cut = false;
  if (S.wFrom && lo < S.wFrom) { lo = S.wFrom; cut = true; }
  const h = st.at ? igHours(st.at) : null, B = M.boxes, F = IG.f;
  const lab = (list, k) => (list.find(x => x[0] === k) || ['', ''])[1];
  const sum = l => igSum(l, x => x);
  const L = M.lost;
  return {
    page: IG_NAME, brand: staBrandName(b), from: lo, to: hi, demo: !!IG.demo,
    winNote: `velocity: units over the ${set.win}-day window${cut ? ` (cut to the ${Math.round((Date.parse(hi) - Date.parse(lo)) / 864e5) + 1} days held)` : ''} · ad spend and sales: 7 days ${pkRange(sdShift(S.today, -7), hi)} · impressions: Amazon's 30-day advertised-product report · stock as saved`,
    sources: [['Stock (the Forecast\'s store)', st.at ? `${st.at}${h != null ? ` (${Math.round(h)} h old)` : ''}` : 'read · its time unknown'],
      ['Units & ad figures (PPC & Organic\'s daily figures)', S.wAt ? `${S.wAt} · from ${S.wFrom || S.today}` : ''], ['Product ads (adGroup cache)', (S.ag[b] || {}).stAt || ''], ['Campaigns (ads entities)', S.entAt || '']],
    filters: [['Search', IG.q.trim()], ['Show', IG.box === 'watch' ? 'Watch' : IG.box === 'risk' ? 'Spend at risk' : IG.box ? cardName(IG.box) : ''],
      ['Ads', F.ads ? lab([['run', 'Running'], ['paused', 'Paused'], ['none', 'In no campaign']], F.ads) : ''],
      ['Cover', igCoverTxt(igCoverRange(F, set))],
      ['Selling', F.sell ? lab([['yes', 'Selling'], ['no', 'Not selling']], F.sell) : ''], ['Actionable only', F.act ? 'on' : 'off'], ['Deal in 7 days', F.deal ? 'on' : ''],
      ['Parent ASIN', F.parent], ['Sort', lab(IG_SORTS, F.sort)], ['Forecast day', IG.fday >= 0 && M.forecast[IG.fday] ? M.forecast[IG.fday].d : ''],
      ['Products sorted by', `${IG.sort.k} ${IG.sort.dir > 0 ? 'ascending' : 'descending'}`]],
    totals: [['Out of stock & advertised', B.oos, 'int'], [`Low cover (< ${set.low} days)`, B.low, 'int'], ['On the watch list', B.watch, 'int'], ['In FC transfer', M.fcKnown ? B.fc : null, 'int'],
      [`Ready to advertise (≥ ${set.ready})`, B.ready, 'int'], ['Back in stock', B.back, 'int'], ['Overstock', B.over, 'int'], ['Spend at risk, 7 days', B.risk, 'money'],
      ['Products running out (spend at risk)', B.riskN, 'int'], ['Products on the page', M.products.length, 'int'], ['Products in the table', rows.length, 'int'],
      ['Next 14 days: products running out', sum(M.forecast.map(d => d.out.length)), 'int'], ['Next 14 days: spend at risk', sum(M.forecast.map(d => d.spend)), 'money'],
      ['Next 14 days: sales at risk', sum(M.forecast.map(d => d.sales)), 'money']]
      .concat(IG_CARDS.filter(([k]) => igCardShown(k)).map(([k, t]) => [`Card · ${t}`, V[k].items.length + V[k].nospend.length + V[k].idle.length, 'int'])),
    note: L.stockNoAsin.length || L.adNoStock.length ? `Not joined, never guessed: ${L.stockNoAsin.length} stock SKUs with no ASIN in Listing Health${L.stockNoAsin.length ? ` (${L.stockNoAsin.join(', ')})` : ''}; ${L.adNoStock.length} SKUs in ads with no stock record${L.adNoStock.length ? ` (${L.adNoStock.join(', ')})` : ''}.` : '',
    sheets: cardSheets.concat([fc, prods]),
  };
}
pkExportReg('invguard', igXlSpec);
