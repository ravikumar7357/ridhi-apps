/* ================= ADS · PLACEMENT DECISIONS (18 Nov 2026) =================
 * Screen: the top half of Placement (tab 'plc', pane panePlc; ensurePlc in ads/placement.js loads, then calls renderPlx).
 * For every campaign × placement (Top of Search, Rest of Search, Product Page; Off Amazon has no adjustment) it says
 * Raise / Lower / Keep / Not enough data, with the adjustment now and the one proposed, and the evidence; the change goes
 * to the shared review list (Search Term Analysis's: Firestore adsActions) and leaves as an Amazon bulk file row
 * (Entity "Bidding Adjustment"). "Apply now" is drawn but off until Sellora has Amazon edit permission (ADS_APPLY in
 * search-terms.js); each review item already carries the full call that route will make (api).
 *
 * READS (all loaded by staLoad, Search Term Analysis's loader):
 *   ST.plc / ST.plcr  the Ads backend's 7-day campaign × placement reports (AdsDecide.gs: plcSettled = days 8–37,
 *                     plcRecent = last 7 days). Decisions are judged on settled days only; the last 7 show under the spend.
 *   ST.ent            Amazon's record (AdsEntities.gs): per campaign [name, state, budget, strategy, Top %, Rest %, Product %,
 *                     targeting type, start]. Without it the direction is shown, not the new percentage.
 *   staModel('ALL')   each ad group's target and break-even ACoS (Profit & Margin costs), age, launch name, FBA cover —
 *                     weighted per campaign by its keywords' and targets' spend + sales.
 *   ST_RL             open placement items (In review) and recent ones (cooldown).
 *
 * THE RULES (PLX; 19 Nov audit):
 *   0 orders → Lower only when that is unlikely to be chance at the campaign's (or brand's) order rate (the same test as
 *     Search Term Analysis, under STA.CHANCE) AND it spent STA.NOSALE_MIN_SP or more; otherwise Not enough data.
 *   1 to MIN_ORDERS−1 orders → Lower only when even 2 more orders at its average order value would leave ACoS above
 *     break-even; otherwise Not enough data ("4 of 10 orders"). Raise always needs MIN_ORDERS.
 *   ACoS ≤ RAISE_SHARE × target → Raise +STEP points (cap MAX_PCT); not when FBA cover < STA.RAISE_COVER days, and not
 *     when the campaign already spends BUDGET_USE of its daily budget (a raise there only moves money between placements).
 *   ACoS > break-even → Lower −STEP points (floor 0); already at 0% → "lower the keyword bids instead" (Search Term Analysis).
 *   Otherwise Keep. New campaigns (under STA.AGE_DAYS days), launch campaigns, paused campaigns, an open review item, a
 *   downloaded change not yet seen at Amazon, or a change in the last COOLDOWN days → no decision (each its own chip).
 *
 * 24 Nov 2026 — THE SAME BAR AS SEARCH TERM ANALYSIS AND N-GRAM (their code, search-terms.js, reused — not copied):
 *   brand, date window, filters, then the actions; search and the placement on a second row; each active filter a removable
 *   chip with "Showing X of Y campaigns" (staFChips). The no-target warning at the top (staTgtWarn), its "Set a target ACoS"
 *   on that brand's target field. Hover help on every box and column (staHeadTips, STA_TH_TIPS). Empty values sort last.
 *   FILTERS (STA_F: parent, child SKU / ASIN, campaign, out of stock / under 15 days), through each campaign's ad groups →
 *   products (the map Search Term Analysis uses: staModel's agInfo; plxProducts): a campaign matches a product filter when any
 *   of its ad groups advertises that product. Placement figures are per campaign, so they cover every product in it. Filters
 *   only narrow what is shown — decisions are judged on the whole campaign first — on both halves: the decisions, and the
 *   table of spend with no orders below (the chart and the totals table are not split by campaign: they say so).
 *   DATE WINDOW (STA_WIN, shared and remembered): 30 days = plcSettled (the default; decisions). 7 days = plcRecent: "sales
 *   still coming in", no Raise / Lower from it (Watch, with the reason). 14 and 60 = plcD14 / plcD60, greyed "coming soon"
 *   until those caches exist (rows in plcSettled's shape), then on by themselves. The data line names the days.
 *   UNITS: "campaigns" and "campaign × placement rows"; the cards, the chips and the table count the same set.
 * Main functions: plxModel, plxDecide, renderPlx, plxKpis, plxDataLine, plxTable, plxItem, plxSend, plxCsvLines, plxWin,
 * plxProducts, plxCampPass. */

const PLX = {
  MIN_ORDERS: 10,      // settled 7-day orders a placement needs before it is judged
  RAISE_SHARE: 0.75,   // raise when ACoS is at or below this share of the target
  STEP: 10,            // points per change, either way
  MAX_PCT: 200,        // Sellora never proposes more than this (Amazon allows 900)
  COOLDOWN: 14,        // days after a change (seen at Amazon) before the next decision: the settled window is days 8–37
  MORE_ORDERS: 2,      // 1–9 orders: lower only if ACoS stays above break-even even with this many more orders
  BUDGET_USE: 0.9,     // spends this share of its daily budget or more → no raise
  PAGE: 25,            // campaigns per page
};
// Amazon's placement names (report) → ours; then each one's API name, bulk-file name and its slot in adEntities' cp row.
const PLX_PK = { 'Top of Search on-Amazon': 'tos', 'Other on-Amazon': 'ros', 'Detail Page on-Amazon': 'pp', 'Off Amazon': 'off' };
const PLX_META = {
  tos: { name: 'Top of Search', amz: 'PLACEMENT_TOP', bulk: 'Placement Top', ix: 4 },
  ros: { name: 'Rest of Search', amz: 'PLACEMENT_REST_OF_SEARCH', bulk: 'Placement Rest Of Search', ix: 5 },
  pp: { name: 'Product Page', amz: 'PLACEMENT_PRODUCT_PAGE', bulk: 'Placement Product Page', ix: 6 },
  off: { name: 'Off Amazon', amz: '', bulk: '', ix: -1 },
};
const PLX_ORDER = ['tos', 'ros', 'pp', 'off'];
const PLX_STRAT = { LEGACY_FOR_SALES: 'Dynamic bids · down only', AUTO_FOR_SALES: 'Dynamic bids · up and down', MANUAL: 'Fixed bids' };
// The decision chips, in order: key, label.
const PLX_CHIPS = [['raise', 'Raise'], ['lower', 'Lower'], ['keep', 'Keep'], ['thin', 'Not enough data'], ['review', 'In review'],
  ['watch', 'Watch · sales still coming in'], ['cool', 'Recently changed'], ['budget', 'Out of budget'], ['launch', 'Launch / new'], ['notgt', STA_NOTGT], ['hold', 'Hold'],
  ['paused', 'Paused'], ['off', 'Off Amazon']];
let PLX_ACT = '', PLX_PG = 0, PLX_SORT = { k: 'sp', d: -1 }, PLX_LAST = null;
// Stage 5: a row's state — Off Amazon (no adjustment there), a paused campaign's, or enabled — and the State filter (one place:
// "paused" and "off" are states, not decisions). Enabled is the default; the cards and totals still count every row.
const plxStateOf = r => (r.pk === 'off' ? 'off' : r.camp && r.camp.state && !/enabled/i.test(r.camp.state) ? 'paused' : 'enabled');
const PLX_STATES = { enabled: 'Enabled · on Amazon', paused: 'Paused campaigns', off: 'Off Amazon', '': 'Every state' };
const plxStateNow = () => { const v = ($('plxState') || {}).value; return v == null ? 'enabled' : v in PLX_STATES ? v : 'enabled'; };
const plxStateOk = (r, st) => !st || plxStateOf(r) === st;
const PLX_SEL = new Map();

const plxPct = v => v == null ? '—' : (v > 0 ? '+' : '') + Math.round(v) + '%';
// The top half's window, in its cards, heading and column tips: "Settled 14 Oct – 12 Nov · 7-day sales" (22 Nov review: the
// two halves read different reports; each says which).
const plxRange = P => (P.from ? staShortDay(P.from) + ' – ' + staShortDay(P.to) : 'days');
const plxWinTxt = P => (!(P && P.settled) ? 'Last 30 days · 30-day sales'
  : P.win === '7' ? `Last 7 days ${plxRange(P)} · sales still coming in`
    : P.win && P.win !== '30' ? `${P.win} days ${plxRange(P)} · 7-day sales` : `Settled ${plxRange(P)} · 7-day sales`);

/* ---------- the date window (shared with Search Term Analysis and N-Gram: STA_WIN) ---------- */
// A window's placement report: 30 days plcSettled (ST.plc), 7 days plcRecent (ST.plcr), 14 / 60 plcD14 / plcD60 (ST.wx).
function plxWinPack(k) { return k === '30' ? ST.plc : k === '7' ? ST.plcr : (ST.wx || {})['plcD' + k] || null; }
// A window's days in Placement's own report: { from, to, settled } of the first brand holding it, or null (the chip keeps its
// second line).
function plxWinDays(k) {
  const W = plxWinPack(k), x = W && W.d ? ['SP', 'CPC'].map(b => W.d[b]).find(y => y && (y.from || W.from)) : null;
  return x ? { from: x.from || W.from, to: x.to || W.to, settled: k === '30' ? true : undefined } : null;
}
// Can Placement show this window? 30 days always; the others once their report is there.
const plxWinOn = k => k === '30' || !!(plxWinPack(k) || {}).d;
// The window in use: the one picked on any of the three pages, or 30 days while Placement has no report for it.
const plxWin = () => (plxWinOn(STA_WIN) ? STA_WIN : '30');

/* ---------- the filters: each campaign's products, through its ad groups ---------- */
// brand|campaign → { asins, parents } of every ad group in it (staModel's agInfo: the map Search Term Analysis's filters use).
let PLX_PROD = null;
function plxProducts(M) {
  if (PLX_PROD && PLX_PROD.M === M) return PLX_PROD.map;
  const map = new Map();
  ((M && M.brands) || []).forEach(b => {
    const info = (M.agInfo || {})[b];
    if (!info || typeof info.forEach !== 'function') return;
    info.forEach(ai => {
      if (!ai || !ai.cid) return;
      const k = b + '|' + ai.cid;
      const x = map.get(k) || map.set(k, { asins: new Set(), parents: new Set() }).get(k);
      (ai.asins || []).forEach(a => x.asins.add(a));
      (ai.parents || []).forEach(p => x.parents.add(p));
    });
  });
  PLX_PROD = { M, map };
  return map;
}
// A campaign's id from its name (the nightly placement report names campaigns only).
function plxCidOf(b, cn) {
  const E = ST.ent && ST.ent.d && ST.ent.d[b];
  const hit = E && E.cp && Object.keys(E.cp).find(id => (E.cp[id] || [])[0] === cn);
  if (hit) return hit;
  const r = ((ST.plc && ST.plc.d && ST.plc.d[b] && ST.plc.d[b].rows) || []).find(x => x.cn === cn);
  return r ? r.cid : '';
}
// Does a campaign pass the product, campaign and stock filters? Any of its ad groups advertising the product is enough.
function plxCampPass(b, cid, M) {
  if (!staFOn()) return true;
  if (!M) { try { M = staModel('ALL'); } catch (e) { return true; } }
  const f = staFTest(M);
  if (!f) return true;
  const p = plxProducts(M).get(b + '|' + cid) || { asins: new Set(), parents: new Set() };
  return f({ brand: b, cid, asins: [...p.asins], parents: [...p.parents] });
}
// A campaign's products, upper case: { asins, parents } — its ad groups' (staModel's agInfo) and the adGroup cache's.
function plxAsinsOf(b, cid, M) {
  const p = (M ? plxProducts(M).get(b + '|' + cid) : null) || { asins: new Set(), parents: new Set() };
  const A = new Set([...p.asins].map(a => String(a || '').toUpperCase()));
  if (typeof staCpAsins === 'function') staCpAsins(b, cid).forEach(a => A.add(a));
  const pm = ((ST.ag || {})[b] || {}).parent || {};
  const P = new Set([...p.parents].map(a => String(a || '').toUpperCase()));
  A.forEach(a => { if (pm[a]) P.add(String(pm[a]).toUpperCase()); });
  return { asins: [...A].filter(Boolean), parents: [...P].filter(Boolean) };
}
// Does a campaign advertise this ASIN (a: the search box's, any case), or have it as a parent?
function plxAsinHit(c, a, M) {
  const p = plxAsinsOf(c.brand, c.cid, M), A = String(a || '').toUpperCase();
  return !!A && (p.asins.includes(A) || p.parents.includes(A));
}
// The small line under a spend: what the last 7 days (not counted) added. Cents under $1, so a few clicks never read "+$0";
// shown on every row whose last 7 days had clicks or spend, on none otherwise.
const plxRecLine = (sp, c) => (sp > 0 || c > 0 ? `<small class="sta-s">+${sp < 1 ? staMoney(sp) : staMoney0(sp)} last 7 days</small>` : '');
const plxColor = pk => plcColor((PLX_META[pk] || {}).name || pk);

/* ---------- the model ---------- */
function plxModel() {
  const pick = $('plcBrand').value;
  const brands = pick === 'ALL' ? ['SP', 'CPC'] : [pick];
  const q = ($('plxFilter').value || '').trim().toLowerCase();
  const qa = typeof staIsAsin === 'function' && staIsAsin(q) ? q : '';   // an ASIN typed: the campaigns advertising it too
  const only = $('plxPlace').value;
  const now = Date.now(), DAY = 86400000;
  let M = null;
  try { M = staModel('ALL'); } catch (e) { M = null; }
  // Open placement items (In review) and the last change per placement (cooldown).
  const open = new Map(), last = new Map();
  ST_RL.items.forEach(x => {
    if (x.kind !== 'plc') return;
    if (x.status === 'review' || x.status === 'approved' || x.status === 'applying' || x.status === 'failed') open.set(x.key, x);
    else if (x.status === 'exported' || x.status === 'done' || x.status === 'applied' || x.status === 'undone') {
      const t = x.status === 'undone' ? x.undoneAt || x.at : x.status === 'applied' ? x.appliedAt || x.at : x.status === 'done' ? x.doneAt || x.exportedAt || x.at : x.exportedAt || x.at;
      const was = last.get(x.key);
      if (!was || t > was.t) last.set(x.key, { t, st: x.status });
    }
  });
  // Per campaign: target and break-even weighted by its targets' spend + sales; youngest age; lowest FBA cover.
  const info = new Map();
  if (M) {
    const seen = new Set();
    (M.tgAll || []).forEach(g => {
      const ai = g.ai;
      if (!ai) return;
      const k = g.brand + '|' + (g.cid || ai.cid);
      const x = info.get(k) || info.set(k, { w: 0, tw: 0, bw: 0, w0: 0, tw0: 0, bw0: 0, known: false, fallback: false, isNew: false, launch: false, newFrom: 0, cover: null }).get(k);
      const ln = ai.ln || {};
      const w = (g.sp || 0) + (g.s || 0);
      if (ln.tgt != null) {
        x.tw += ln.tgt * w; x.bw += ln.be * w; x.w += w;
        x.tw0 += ln.tgt; x.bw0 += ln.be; x.w0 += 1;
        if (ln.known) x.known = true;
        if (ln.fallback) x.fallback = true;
      }
      if (!seen.has(g.brand + '|' + ai.ag)) {
        seen.add(g.brand + '|' + ai.ag);
        if (ai.launch) { x.launch = true; x.launchTo = Math.max(x.launchTo || 0, ai.launchTo || 0); }
        if (ai.isNew) { x.isNew = true; x.newFrom = Math.max(x.newFrom, ai.newFrom || 0); }
        if (ln.cover != null) x.cover = x.cover == null ? ln.cover : Math.min(x.cover, ln.cover);
      }
    });
  }
  // The window (shared with the other two pages): its report, and whether its sales are still coming in (7 days).
  const win = plxWin(), W = plxWinPack(win);
  const out = { brands, camps: [], rows: [], from: '', to: '', settled: !!W, win, recent: win === '7', ent: !!ST.ent, costs: ST.costs, rlOpen: open };
  brands.forEach(b => {
    const pack = W && W.d && W.d[b];
    if (!pack) return;
    if (!out.from && (pack.from || W.from)) { out.from = pack.from || W.from; out.to = pack.to || W.to; }
    // The last 7 days shown under the spend (not counted): not with the 7-day window itself.
    const rec = win === '7' ? [] : (ST.plcr && ST.plcr.d && ST.plcr.d[b] && ST.plcr.d[b].rows) || [];
    const recOf = new Map(rec.map(x => [x.cid + '|' + x.p, x]));
    const E = ST.ent && ST.ent.d && ST.ent.d[b];
    const cpRec = (E && E.cp) || {};
    const byC = new Map();
    const f0 = Date.parse(pack.from || W.from || ''), t0 = Date.parse(pack.to || W.to || '');
    const winDays = f0 && t0 && t0 >= f0 ? Math.round((t0 - f0) / 86400000) + 1 : 30;
    let bc = 0, bo = 0;
    (pack.rows || []).forEach(x => { if (PLX_PK[x.p] !== 'off') { bc += x.c || 0; bo += x.o || 0; } });
    const bRate = bo > 0 && bc > 0 ? { p: bo / bc, w: 'the brand\'s placements' } : null;
    (pack.rows || []).forEach(x => {
      const c = byC.get(x.cid) || byC.set(x.cid, { key: b + '|' + x.cid, brand: b, cid: x.cid, cn: x.cn || (cpRec[x.cid] || [])[0] || 'Campaign ' + x.cid,
        i: 0, c: 0, sp: 0, o: 0, s: 0, rows: [] }).get(x.cid);
      const pk = PLX_PK[x.p] || 'x:' + x.p;
      const r = { key: 'plc|' + b + '|' + x.cid + '|' + pk, type: 'plc', brand: b, cid: x.cid, pk, name: (PLX_META[pk] || {}).name || x.p,
        i: x.i || 0, c: x.c || 0, sp: x.sp || 0, o: x.o || 0, s: x.s || 0, rec: recOf.get(x.cid + '|' + x.p) || null };
      c.rows.push(r);
      c.i += r.i; c.c += r.c; c.sp += r.sp; c.o += r.o; c.s += r.s;
    });
    byC.forEach(c => {
      const ent = cpRec[c.cid] || null;
      c.ent = ent;
      c.state = ent ? ent[1] : '';
      c.budget = ent ? Number(ent[2]) || 0 : 0;
      c.strategy = ent ? ent[3] : '';
      c.started = ent ? Number(ent[8]) || 0 : 0;
      const ci = info.get(b + '|' + c.cid) || {};
      c.tgt = ci.w > 0 ? ci.tw / ci.w : ci.w0 > 0 ? ci.tw0 / ci.w0 : null;
      c.be = ci.w > 0 ? ci.bw / ci.w : ci.w0 > 0 ? ci.bw0 / ci.w0 : null;
      c.fallback = !!ci.fallback && !ci.known;
      // Launch / ranking campaigns (by name) are left alone for STA.LAUNCH_DAYS from their start, as in Search Term Analysis
      // (18 Nov audit: the name alone used to exempt them for good). The name test here only covers a campaign whose ad
      // groups Search Term Analysis has not seen.
      c.launch = !!ci.launch || (!info.has(b + '|' + c.cid) && STA_LAUNCH.test(c.cn) && (!c.started || !staStarted(c.started, STA.LAUNCH_DAYS)));
      c.launchTo = ci.launchTo || (c.started ? staAddDays(c.started, STA.LAUNCH_DAYS) : 0);
      c.cover = ci.cover != null ? ci.cover : null;
      c.isNew = !!ci.isNew || (!!c.started && !staStarted(c.started, STA.AGE_DAYS));
      c.newFrom = Math.max(ci.newFrom || 0, c.started ? staAddDays(c.started, STA.AGE_DAYS) : 0);
      c.acos = c.s > 0 ? c.sp / c.s * 100 : null;
      // Spend per day: the last 7 days when reported (closest to today's budget), else the settled window.
      const rec7 = c.rows.reduce((a, r) => a + (r.rec ? r.rec.sp || 0 : 0), 0);
      c.daySp = rec7 > 0 ? rec7 / 7 : c.sp / winDays;
      c.rate = c.o >= STA.RATE_ORDERS && c.c > 0 ? { p: c.o / c.c, w: 'this campaign' } : bRate;
      c.settledTo = t0 || 0;
      c.rows.sort((x, y) => (PLX_ORDER.indexOf(x.pk) + 1 || 9) - (PLX_ORDER.indexOf(y.pk) + 1 || 9));
      c.rows.forEach(r => {
        r.camp = c;
        r.cn = c.cn;
        r.share = c.c > 0 ? r.c / c.c : null;
        r.acos = r.s > 0 ? r.sp / r.s * 100 : null;
        r.cpc = r.c > 0 ? r.sp / r.c : null;
        r.cvr = r.c > 0 ? r.o / r.c * 100 : null;
        const m = PLX_META[r.pk];
        r.cur = m && m.ix >= 0 && ent ? Number(ent[m.ix]) || 0 : null;
        plxDecide(r, c, open, last, now);
        // 7 days: sales are still coming in — no Raise or Lower from it, Watch with the reason (24 Nov).
        if (win === '7' && (r.dec === 'raise' || r.dec === 'lower')) {
          r.why = `Would ${r.dec}: ${r.why} — Watch: the last 7 days' sales are still coming in, so no Raise or Lower from them (switch to 30 days to act)`;
          r.dec = 'watch'; r.chip = 'watch'; r.to = null; r.can = false;
        }
      });
      c.win = win;
      c.hay = (c.cn + ' ' + c.cid).toLowerCase();
      out.camps.push(c);
    });
  });
  // Filters: text, placement, and the product, campaign and stock filters (each campaign's ad groups → products: any one
  // matching is enough); the chip filters rows (campaigns with none left drop out). Decisions are made above, on the whole
  // campaign, before any filter.
  const fOn = staFOn();
  out.camps.forEach(c => { c.fpass = !fOn || plxCampPass(c.brand, c.cid, M); });
  out.total = out.camps.length;
  let camps = out.camps.filter(c => (!q || c.hay.includes(q) || (qa && plxAsinHit(c, qa, M))) && c.fpass);
  out.all = camps;
  out.rowsAll = camps.flatMap(c => c.rows.filter(r => !only || r.pk === only));
  const st = plxStateNow();
  out.shown = camps.map(c => Object.assign(Object.create(c), {
    rowsShown: c.rows.filter(r => (!only || r.pk === only) && plxStateOk(r, st) && (!PLX_ACT || r.chip === PLX_ACT)) })).filter(c => c.rowsShown.length);
  return out;
}

// One campaign × placement's decision: r.dec (raise / lower / keep / keep0 / cap / thin / review / cool / new / hold / na),
// r.chip (the chip it counts under), r.to (the proposed %), r.why (one line), r.can (can go to the review list).
function plxDecide(r, c, open, last, now) {
  const set = (dec, why, to, chip) => {
    r.dec = dec;
    r.why = why + (post && (dec === 'raise' || dec === 'lower' || dec === 'keep') ? post : '');
    r.to = to == null ? null : to;
    r.chip = chip || (dec === 'raise' || dec === 'lower' || dec === 'thin' || dec === 'review' ? dec : dec === 'keep' || dec === 'keep0' || dec === 'cap' ? 'keep' : 'hold');
    r.can = (dec === 'raise' || dec === 'lower') && r.cur != null && r.to != null && r.to !== r.cur;
    return r;
  };
  let post = '';
  const m = PLX_META[r.pk];
  if (!m || m.ix < 0) return set('na', r.pk === 'off' ? 'Amazon has no bid adjustment for off-Amazon placements: its search terms and bids are the lever' : 'A placement Amazon has no adjustment for', null, 'off');
  if (c.state && !/enabled/i.test(c.state)) return set('na', 'Campaign ' + String(c.state).toLowerCase(), null, 'paused');
  if (c.launch) return set('hold', `Launch campaign (by its name): not judged on ACoS${c.launchTo ? ' until ' + staDay(c.launchTo) : ''}`, null, 'launch');
  if (c.isNew && c.newFrom > now) return set('new', `New campaign: judged from ${staDay(c.newFrom)}`, null, 'launch');
  const op = open.get(r.key);
  if (op) return set('review', `${staKindName(op)} ${plxPct(op.plc.from)} → ${plxPct(op.plc.to)} is ${op.status === 'failed' ? 'in the review list (apply failed)' : 'in the review list'}`);
  const L = last.get(r.key), DAY = 86400000;
  if (L && L.st === 'exported') return set('hold', `A change downloaded ${staDay(L.t)} is not seen at Amazon yet: decided again once it is${now - L.t > 3 * DAY ? ' (if it was never uploaded, cancel it in the review list)' : ''}`, null, 'cool');
  if (L && now - L.t < PLX.COOLDOWN * DAY) {
    const d = Math.floor((now - L.t) / DAY);
    return set('hold', `${L.st === 'undone' ? 'Undone' : 'Changed'} ${d ? d + ' day' + (d === 1 ? '' : 's') + ' ago' : 'today'}: waiting for data since the change — next decision from ${staDay(L.t + PLX.COOLDOWN * DAY)}`, null, 'cool');
  }
  // After the cooldown the settled window (days 8–37) still holds days from before the change: say how many are after it.
  if (L && c.settledTo && c.settledTo > L.t) {
    const n = Math.floor((c.settledTo - L.t) / DAY) + 1;
    if (n < 30) post = ` · ${n} of the 30 settled days are after the last change`;
  } else if (L) post = ' · the settled days are all from before the last change';
  const tgt = c.tgt, be = c.be, step = PLX.STEP;
  const down = r.cur == null ? null : Math.max(0, r.cur - step);
  // No orders: the same test as Search Term Analysis — how likely is 0 in this many clicks at the usual order rate?
  if (!(r.o > 0)) {
    const p = c.rate && c.rate.p;
    if (!p) return set('thin', `0 orders in ${staInt(r.c)} clicks, and nothing in this brand's placements sold to compare with`);
    const ch = Math.pow(1 - p, r.c);
    if (ch >= STA.CHANCE) return set('thin', `0 orders in ${staInt(r.c)} clicks could be chance at ${(p * 100).toFixed(1)}% (${c.rate.w}): about ${staInt(staNeed(p, r.c))} more clicks to tell`);
    if (r.sp < STA.NOSALE_MIN_SP) return set('thin', `0 orders on ${staMoney(r.sp)}: judged from ${staMoney(STA.NOSALE_MIN_SP)} of spend`);
    if (r.cur === 0) return set('keep0', `0 orders in ${staInt(r.c)} clicks (${staMoney(r.sp)}), and already at 0%: lower the keyword bids instead`);
    return set('lower', `0 orders in ${staInt(r.c)} clicks (${staMoney(r.sp)}): at ${(p * 100).toFixed(1)}% (${c.rate.w}) that is unlikely to be chance`, down);
  }
  if (r.o < PLX.MIN_ORDERS) {
    // A few orders: lower only when even MORE_ORDERS more at its average order value would leave it above break-even.
    if (be != null && r.s > 0) {
      const with2 = r.sp / (r.s + PLX.MORE_ORDERS * r.s / r.o) * 100;
      if (with2 > be) {
        if (r.cur === 0) return set('keep0', `ACoS ${staPct(r.acos)} on ${staInt(r.o)} orders, and already at 0%: lower the keyword bids instead`);
        return set('lower', `ACoS ${staPct(r.acos)} on ${staInt(r.o)} order${r.o === 1 ? '' : 's'}: even ${PLX.MORE_ORDERS} more would leave it at ${staPct(with2)}, above break-even ${staPct(be)}`, down);
      }
    }
    return set('thin', `${staInt(r.o)} of ${PLX.MIN_ORDERS} orders needed before it is judged`);
  }
  if (tgt == null) return set('hold', `${STA_NOTGT}: no unit cost for its products — set a break-even ACoS in Search Term Analysis → Lists & settings`, null, 'notgt');
  const src = c.fallback ? ' (your setting)' : '';
  if (r.acos <= PLX.RAISE_SHARE * tgt) {
    if (c.cover != null && c.cover < STA.RAISE_COVER) return set('hold', `Sells well, but only ${Math.round(c.cover)} days of FBA stock: no raise`);
    if (r.cur != null && r.cur >= PLX.MAX_PCT) return set('cap', `ACoS ${staPct(r.acos)} is well under target, but it is at Sellora's ${PLX.MAX_PCT}% cap`);
    if (c.budget > 0 && c.daySp >= PLX.BUDGET_USE * c.budget)
      return set('hold', `Sells well, but it already spends about ${staMoney0(c.daySp)} of its $${staInt(c.budget)}/day budget: raise the budget first — a higher adjustment would only move money between placements`, null, 'budget');
    const dyn = c.strategy === 'AUTO_FOR_SALES' && r.pk === 'tos' ? ' · with "up and down" bids Amazon may add up to 100% more on Top of Search' : '';
    return set('raise', `ACoS ${staPct(r.acos)} is at or below 75% of the ${staPct(tgt)} target${src}, with ${staInt(r.o)} orders${dyn}`,
      r.cur == null ? null : Math.min(PLX.MAX_PCT, r.cur + step));
  }
  if (be != null && r.acos > be) {
    if (r.cur === 0) return set('keep0', `ACoS ${staPct(r.acos)} is above break-even ${staPct(be)}, and already at 0%: lower the keyword bids instead`);
    return set('lower', `ACoS ${staPct(r.acos)} is above break-even ${staPct(be)}${src}, with ${staInt(r.o)} orders`, down);
  }
  return set('keep', `ACoS ${staPct(r.acos)} is between 75% of target (${staPct(PLX.RAISE_SHARE * tgt)}) and break-even (${staPct(be)})`);
}

/* ---------- drawing ---------- */
function renderPlx() {
  if ($('panePlc').classList.contains('hide')) return;
  if (PLX_F) PLX_F.write();
  const P = plxModel();
  PLX_LAST = P;
  plxBar(P);
  plxDataLine(P);
  plxKpis(P);
  plxTable(P);
  plxActBar(P);
  plxSelBar();
  plxRlBadge();
}
// After a change in the review list (made from either page): redraw Placement if it is on screen.
function plxAfterChange() {
  if (!$('panePlc').classList.contains('hide')) renderPlx();
}
// Placement's own count: its open items (search-terms.js staRlBadge counts every page's).
function plxRlBadge() {
  staRlBadge();
}

// The bar (Search Term Analysis's and N-Gram's pieces, reused): the window switch, the filter lists, the chips with "Showing
// X of Y campaigns", the 7-day note and the no-target warning at the top.
function plxBar(P) {
  let M = null;
  try { M = staModel('ALL'); } catch (e) { M = null; }
  staTgtWarn('plcTgtWarn', P.brands, 'placements get no Raise or Lower beyond "no orders", and campaigns with enough orders show "' + STA_NOTGT + '"');
  adsAsOfPaint('plcAsOf', P.brands, P.brands.length > 1 ? 'ALL' : P.brands[0]);   // the "Data as of" bar (ads/ads-numbers.js)
  // days: each chip's own days, from Placement's report for that window (the first brand holding it).
  staWinBar('plcWinSeg', { on: plxWinOn, cur: P.win || '30', need: k => 'plcD' + k, days: plxWinDays,
    seven: 'The last 7 days. Sales are still coming in, so no placement is raised or lowered from it: Watch only.' });
  if (M) staPfBar('plcPf', 'plc', M, P.brands);
  const ex = [];
  if ($('plxFilter').value.trim()) ex.push({ k: 'q', t: 'Search', v: $('plxFilter').value.trim() });
  if ($('plxPlace').value) ex.push({ k: 'place', t: 'Placement', v: (PLX_META[$('plxPlace').value] || {}).name || $('plxPlace').value });
  staFChips('plcChips', (P.all || []).length, P.total || 0, ex, 'campaigns');
  const n = $('plcWinNote');
  if (n) {
    n.classList.toggle('hide', !P.recent);
    n.innerHTML = !P.recent ? '' : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
      + `<div><b>Last 7 days${P.from ? ', ' + staEsc(plxRange(P)) : ''}: sales still coming in.</b> A click from the last few days can still turn into an order, so no placement is raised or lowered from this window — Watch, with the reason. `
      + '<button type="button" class="sta-linkbtn" data-win="30">Switch to 30 days</button> to act on them.</div>';
  }
}
// The message line: the window and what it is judged on, then what is missing and why it matters.
/* PLACEMENT'S AD SPEND AGAINST SEARCH TERM ANALYSIS'S (Stage 4: the cards here and the "Data as of" bar showed two ad spends for
 * the same brands, nothing saying why). Here: Amazon's placement report, every campaign of the brands in view (before the
 * filters). There: its keyword-and-target report (adsBrandTotals: the bar's figure), over the same window picked. When they
 * differ by $1 or more, one line names both, the gap, the days and why; '' when they agree or a side is not read. */
function plxSpendDiff(P) {
  if (!P.settled || !(P.camps || []).length) return '';
  let T = null, W = null;
  try {
    const keep = typeof STM !== 'undefined' ? STM : null;
    const M = staModel(P.brands.length > 1 ? 'ALL' : P.brands[0], P.win || '30');
    if (keep && keep !== M) STM = keep;
    T = adsBrandTotals(M);
    W = adsWinOf(M);
  } catch (e) { return ''; }
  const per = P.brands.map(b => ({ b, plc: P.camps.filter(c => c.brand === b).reduce((t, c) => t + (c.sp || 0), 0), st: (T[b] || {}).sp || 0 }));
  const a = per.reduce((t, x) => t + x.plc, 0), z = per.reduce((t, x) => t + x.st, 0), gap = Math.abs(a - z);
  if (!(z > 0) || gap < 1) return '';
  const same = !!W.from && W.from === P.from && W.to === P.to;
  const days = same ? `over the same days (${staEsc(plxRange(P))})` : `over different days: placements ${staEsc(plxRange(P))}, keywords and targets ${W.from ? staEsc(staShortDay(W.from) + ' – ' + staShortDay(W.to)) : 'not dated'}`;
  const each = per.length > 1 ? ' (' + per.map(x => `${staEsc(staBrandName(x.b))} ${staMoney0(x.plc)} vs ${staMoney0(x.st)}`).join(' · ') + ')' : '';
  return `<span class="plx-spdiff"><b>Ad spend differs from Search Term Analysis's by ${staMoney0(gap)}</b> (${staPct(gap / z * 100)}): ${staMoney0(a)} here, Amazon's placement report for every campaign, against ${staMoney0(z)} there, its keyword-and-target report (the figure in the "Data as of" bar)${each}, ${days}. `
    + (same ? 'Why: two separate Amazon reports, one by campaign placement and one by keyword and target, each totalled by Amazon on its own, so they rarely match to the cent. Sellora shows each as Amazon sent it and moves nothing from one to the other.'
      : 'Why: different days give different totals; each page judges on its own report.') + '</span>';
}
function plxDataLine(P) {
  const parts = [];
  if (P.settled) parts.push(P.win === '7'
    ? `Decisions over <b>the last 7 days, ${staEsc(plxRange(P))}</b>: sales still coming in — Watch only, no Raise or Lower.`
    : P.win && P.win !== '30' ? `Decisions over <b>${staEsc(P.win)} days, ${staEsc(plxRange(P))}</b>, with 7-day sales.`
      : `Decisions judged on <b>settled days, ${staEsc(plxRange(P))}</b>, with 7-day sales as in the Ads console. The last 7 days show under the spend and are not counted.`);
  if (staFOn()) parts.push('Filters narrow what is shown only: every decision is judged on the whole campaign. Placement figures are per campaign, so they cover every product in it.');
  const dif = plxSpendDiff(P);
  if (dif) parts.push(dif);
  const src = ST.src || {};
  const one = (name, label) => {
    const x = src[name];
    if (!x) return '';
    if (x.ok) return `<span class="sta-ok">✓ ${label} ${staEsc(x.at || '')}</span>`;
    if (x.off) return `<span class="sta-dash">${label}: not switched on yet</span>`;
    return `<span class="sta-bad" title="${staEsc(x.err || '')}">✗ ${label}: could not be read</span>`;
  };
  parts.push('Amazon data: ' + [one('plcSettled', '7-day placement reports'), one('adEntities', 'current adjustments'),
    PLC.at ? `<span class="sta-ok">✓ nightly placements ${staEsc(PLC.at)}</span>` : ''].filter(Boolean).join(' · '));
  const warn = [];
  if (!P.settled) warn.push('<b>No decisions yet:</b> they need the Ads backend\'s 7-day placement reports (AdsDecide.gs → plcSettled), which Ravi switches on. The chart and tables below are from the nightly run.');
  if (P.settled && !P.ent) warn.push('Amazon\'s current adjustments are not read yet (AdsEntities.gs): decisions show the direction, and cannot go into a bulk file until they are.');
  // No unit costs and no target: the warning at the top of the page says so (staTgtWarn); a brand with its own target is judged on it.
  if (P.settled && !ST.costs && staNoTgtBrands(P.brands).length) warn.push('No unit costs and no target ACoS for ' + staNoTgtBrands(P.brands).map(staBrandName).join(' and ') + ': see the warning at the top.');
  // Per brand: how many campaigns have no target, or a target from the setting rather than unit costs.
  if (P.settled && ST.costs) P.brands.forEach(b => {
    const cs = P.camps.filter(c => c.brand === b && c.sp > 0);
    if (!cs.length) return;
    const none = cs.filter(c => c.tgt == null).length, fb = cs.filter(c => c.tgt != null && c.fallback).length;
    if (none) warn.push(`<b>${staEsc(staBrandName(b))}:</b> ${staInt(none)} of ${staInt(cs.length)} campaigns have no unit cost, so no target — set a break-even ACoS for ${staEsc(staBrandName(b))} in Search Term Analysis → Lists & settings.`);
    else if (fb) warn.push(`<b>${staEsc(staBrandName(b))}:</b> ${staInt(fb)} of ${staInt(cs.length)} campaigns use the break-even you set, not unit costs.`);
  });
  if (!ST_RL.where) warn.push('The review list has not loaded yet: "In review" and "Recently changed" are not known, so decisions may repeat one already waiting.');
  plcMsg(parts.join('<br>') + (warn.length ? '<div class="sta-warnline">' + warn.join('<br>') + '</div>' : ''));
}

// Five cards: Top of Search's share of spend, ACoS per placement, the proposals.
function plxKpis(P) {
  const tot = { tos: [0, 0, 0], ros: [0, 0, 0], pp: [0, 0, 0], off: [0, 0, 0] };   // spend, sales, orders
  let all = 0, src = '';
  if (P.settled && P.all.length) {
    src = plxWinTxt(P);
    P.all.forEach(c => c.rows.forEach(r => {
      all += r.sp;
      const t = tot[r.pk];
      if (t) { t[0] += r.sp; t[1] += r.s; t[2] += r.o; }
    }));
  } else if (Object.keys(PLC.d).length) {
    src = PLC_WIN;
    const A = plcAgg();
    const back = { 'Top of Search': 'tos', 'Rest of Search': 'ros', 'Product Page': 'pp', 'Off Amazon': 'off' };
    A.names.forEach(n => {
      const v = A.place[n];
      all += v[2];
      const t = tot[back[n]];
      if (t) { t[0] += v[2]; t[1] += v[4]; t[2] += v[3]; }
    });
  }
  const acos = t => t[1] > 0 ? t[0] / t[1] * 100 : null;
  const rows = P.rowsAll || [];
  const nR = rows.filter(r => r.dec === 'raise').length, nL = rows.filter(r => r.dec === 'lower').length;
  // The brand-level target, weighted like the campaigns, to colour the ACoS cards.
  let tw = 0, w = 0;
  P.all.forEach(c => { if (c.tgt != null && c.sp > 0) { tw += c.tgt * c.sp; w += c.sp; } });
  const tgt = w > 0 ? tw / w : null;
  const IC = {
    share: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6 6"/>',
    pct: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    go: '<path d="M12 5v14"/><path d="M5 12l7-7 7 7"/>',
  };
  // Hover help on every box (24 Nov): what it counts, over which window and set.
  const TIP = { 'Top of Search share': 'Top of Search\'s share of the ad spend of the campaigns shown, ' + (src || 'this window') + '.',
    'Placement proposals': 'Campaign × placement rows with a Raise or Lower proposed, over the campaigns shown (the chips count the same rows). Judged on the whole campaign.' };
  // Window and scope after a money card's label (Stage 4): its days, settled or calendar, and the brand(s); "filtered" when
  // the filters leave campaigns out.
  const wk = !P.settled || !P.all.length ? 'last 30 days'
    : adsKit(() => pkWinTxt(P.win === '7' ? 'calendar' : P.win && P.win !== '30' ? (staWinFinal(P.to) ? 'settled' : 'calendar') : 'settled', P.from, P.to));
  const sc = adsKit(() => pkScope(wk, pkBrandsTxt(P.brands), P.total > P.all.length ? 'filtered' : ''));
  const card = (ic, c, label, big, sub, tag, chip, head) => `
    <div class="adx-box plx-kpi${chip ? ' plx-click' : ''}" style="--c:${c};--adx-glow:.10" title="${staEsc(TIP[label] || `${label.replace(/ ACoS$/, '')}: ad spend ÷ ad sales of that placement over the campaigns shown, ${src || 'this window'}.`)}"${chip ? ` data-chip="${chip}" role="button" tabindex="0"` : ''}>
      <div class="adx-l"><span class="adx-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[ic]}</svg></span><span>${label}${head || ''}</span></div>
      <div class="plx-big">${big}</div>
      <div class="plx-sub">${sub}</div>
      ${tag ? `<div class="plx-tags">${tag.split(' · ').map(x => `<span>${staEsc(x)}</span>`).join('')}</div>` : ''}
    </div>`;
  const tone = v => v == null || tgt == null ? '' : v <= PLX.RAISE_SHARE * tgt ? ' plx-good' : v > tgt * 1.4 ? ' plx-bad' : '';
  const acosCard = (k, c) => {
    const v = acos(tot[k]);
    return card('pct', c, PLX_META[k].name + ' ACoS', `<b class="${tone(v)}">${v == null ? '—' : staPct(v)}</b>`,
      `${staMoney0(tot[k][0])} ad spend · ${staInt(Math.round(tot[k][2]))} orders`, src, '', sc);
  };
  $('plxKpis').innerHTML = !all ? '' :
    card('share', 'var(--accent)', 'Top of Search share', `<b>${staPct(tot.tos[0] / all * 100)}</b>`, `${staMoney0(tot.tos[0])} of ${staMoney0(all)} ad spend`, src, '', sc)
    + acosCard('tos', 'var(--accent)') + acosCard('ros', 'var(--act)') + acosCard('pp', 'var(--muted)')
    + card('go', 'var(--brand)', 'Placement proposals', `<b>${P.settled ? staInt(nR + nL) : '—'}</b>`,
      P.settled ? `${staInt(nR)} raise · ${staInt(nL)} lower${tgt != null ? ` · target ${staPct(tgt)}` : ''}` : 'Waiting for the 7-day placement reports', P.settled ? 'Derived' : '', P.settled && nR + nL ? (nR >= nL ? 'raise' : 'lower') : '');
  $('plxSub').textContent = P.settled
    ? `${staInt(P.all.length)} campaign${P.all.length === 1 ? '' : 's'}${P.total > P.all.length ? ` of ${staInt(P.total)}` : ''} · ${staInt(rows.length)} campaign × placement row${rows.length === 1 ? '' : 's'} · ${staInt(nR)} to raise, ${staInt(nL)} to lower. Each row is one campaign's placement; the adjustment applies to every bid in that campaign.`
    : 'Switches on with the Ads backend\'s 7-day placement reports.';
}

// The decision chips over the table.
function plxActBar(P) {
  const st = plxStateNow(), every = P.rowsAll || [], rows = every.filter(r => plxStateOk(r, st));
  // The State list says how many rows each state holds.
  const sel = $('plxState'), cnt = { '': every.length, enabled: 0, paused: 0, off: 0 };
  every.forEach(r => { cnt[plxStateOf(r)]++; });
  if (sel && sel.options) [...sel.options].forEach(o => { if (o.value in PLX_STATES) o.textContent = `${PLX_STATES[o.value]} (${staInt(cnt[o.value])})`; });
  const n = {};
  rows.forEach(r => { n[r.chip] = (n[r.chip] || 0) + 1; });
  if (PLX_ACT && !n[PLX_ACT]) PLX_ACT = '';
  const chip = (k, t, c) => `<button type="button" class="sta-chip${PLX_ACT === k ? ' on' : ''} a-${k ? 'p' + k : ''}" data-a="${k}" aria-pressed="${PLX_ACT === k}">${t}<span>${staInt(c)}</span></button>`;
  const tick = (P.page || []).flatMap(c => c.rowsShown).filter(r => r.can);
  const allOn = tick.length && tick.every(r => PLX_SEL.has(r.key));
  $('plxActBar').classList.toggle('hide', !rows.length);
  $('plxActBar').innerHTML = '<span class="sta-actl" title="Campaign × placement rows by decision, over the campaigns shown: the same rows as the Placement proposals card">Decision · campaign × placement rows</span>' + chip('', 'All', rows.length)
    + PLX_CHIPS.filter(([k]) => n[k] && k !== 'paused' && k !== 'off').map(([k, t]) => chip(k, t, n[k])).join('')
    + (tick.length ? `<button type="button" class="sta-btn dim sm sta-actall" data-tickall="1">${allOn ? 'Untick' : 'Tick'} ${staInt(tick.length)} on this page</button>` : '');
}

// Each decision's words and tone (its badge; Download Excel's Decision column).
const PLX_DEC = {
  raise: ['Raise', 'ok'], lower: ['Lower', 'bad'], keep: ['Keep', ''], keep0: ['Keep at 0%', 'warn'], cap: ['Keep · at the cap', ''],
  thin: ['Not enough data', ''], review: ['In review', 'info'], new: ['New', 'info'], hold: ['Hold', 'warn'], na: ['Can\'t adjust', ''], watch: ['Watch', 'warn'],
};
// The decision's badge and the line under it.
function plxDecCell(r) {
  const B = PLX_DEC[r.dec] || ['—', ''];
  const move = r.dec === 'raise' || r.dec === 'lower'
    ? `<span class="plx-move">${r.cur == null ? (r.dec === 'raise' ? '+' : '−') + PLX.STEP + ' points' : `${plxPct(r.cur)} → <b>${plxPct(r.to)}</b>`}</span>` : '';
  const link = r.dec === 'keep0' ? `<button type="button" class="sta-btn dim sm" data-gost="${staEsc(r.key)}">Lower keyword bids →</button>`
    : r.pk === 'off' && r.sp > 0 ? `<button type="button" class="sta-btn dim sm" data-gost="${staEsc(r.key)}" data-view="all">Its search terms →</button>` : '';
  return `<td class="sta-ev plx-dec">${staBadge(B[0], B[1])}${move}<div class="sta-why">${staEsc(r.why || '')}</div>${link}<button type="button" class="sta-linkbtn pk-dlink" data-plxdr="${staEsc(r.key)}">Details</button></td>`;
}
// The action cell: Apply now (off until Sellora may change Amazon), Send to review.
function plxActCell(r) {
  if (r.dec === 'review') return '<td class="plx-actc"><span class="sta-dash">In the review list</span></td>';
  if (!(r.dec === 'raise' || r.dec === 'lower')) return '<td class="plx-actc"><span class="sta-dash">No change proposed</span></td>';
  if (!r.can) return `<td class="plx-actc"><span class="sta-dash" title="Amazon's current adjustment is needed for the bulk file">Needs Amazon's current %</span></td>`;
  return `<td class="plx-actc"><div class="plx-acts">
      <button type="button" class="sta-btn plx-apply" data-apply="${staEsc(r.key)}"${ADS_APPLY.on ? '' : ' disabled'} title="${staEsc(ADS_APPLY.on ? 'Change it at Amazon now' : ADS_APPLY.why)}">${ADS_APPLY.on ? '' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'}Apply now</button>
      <button type="button" class="sta-btn dim" data-send="${staEsc(r.key)}">Send to review</button></div></td>`;
}

function plxTable(P) {
  const S = PLX_SORT;
  // An empty value (no sales → no ACoS) sorts last in both directions (staCmpBlank).
  const val = c => S.k === 'acos' ? c.acos : c[S.k] || 0;
  const camps = P.shown.slice().sort((a, b) => staCmpBlank(val(a), val(b), S.d) || b.sp - a.sp);
  P.sorted = camps;   // every page, in the table's order (Download Excel)
  const pages = Math.max(1, Math.ceil(camps.length / PLX.PAGE));
  if (PLX_PG >= pages) PLX_PG = pages - 1;
  const page = camps.slice(PLX_PG * PLX.PAGE, (PLX_PG + 1) * PLX.PAGE);
  P.page = page;
  const win = plxWinTxt(P);
  $('plxWin').textContent = P.settled ? win : '';
  const th = (t, k, tip) => `<th class="num plx-sort${S.k === k ? ' on' : ''}" data-sort="${k}"${tip ? ` title="${staEsc(tip)}"` : ''}>${t}${S.k === k ? (S.d < 0 ? ' ↓' : ' ↑') : ''}</th>`;
  // Decision and Action right after the campaign · placement column (22 Nov review: at 1366–1500 px they sat off screen to
  // the right); impressions moved into the Clicks tip.
  const tipOf = t => staEsc(STA_TH_TIPS[t] || '');
  const head = `<thead><tr><th class="sta-stick" title="${tipOf('Campaign · placement')}">Campaign · placement</th><th class="plx-dech" title="${tipOf('Decision')}">Decision</th><th class="plx-acth" title="${tipOf('Action')}">Action</th>
    <th class="num" title="The bid adjustment set at Amazon now">Now</th><th class="num" title="This placement's clicks ÷ the campaign's clicks · ${staEsc(win)}">Click<br>share</th>
    ${th('Clicks', 'c', win + ' · impressions on hover')}${th('Spend', 'sp', win + '; the small line is the last 7 days, not counted')}
    ${th('Sales', 's', win)}${th('Orders', 'o', win)}${th('ACoS', 'acos', win)}<th class="num" title="${staEsc(win)}">CPC</th><th class="num" title="${staEsc(win)}">CVR</th></tr></thead>`;
  const num = (v, f) => v == null ? staDash : f(v);
  const recLine = r => (r.rec ? plxRecLine(r.rec.sp || 0, r.rec.c || 0) : '');
  const clicks = x => `<td class="num" title="${staEsc(staInt(x.i) + ' impressions')}">${staInt(x.c)}</td>`;
  const body = page.map(c => {
    const rec = c.rows.reduce((a, r) => (r.rec ? [a[0] + (r.rec.sp || 0), a[1] + (r.rec.c || 0)] : a), [0, 0]);
    const strat = PLX_STRAT[c.strategy] || '';
    const tgtTxt = c.tgt != null ? `target ${staPct(c.tgt)} · break-even ${staPct(c.be)}${c.fallback ? ' (fallback)' : ''}` : 'no unit cost: no target';
    const nAct = c.rows.filter(r => r.dec === 'raise' || r.dec === 'lower').length;
    const head = `<tr class="sta-grprow plx-camp">
      <td class="sta-stick"><div class="sta-pl"><b>${staEsc(c.cn)}</b>${staCopy(c.cn, 'campaign')}</div>
        <div class="sta-under">${staBadge(staBrandName(c.brand), 'brand-' + c.brand)}${strat ? staBadge(strat, c.strategy === 'AUTO_FOR_SALES' ? 'warn' : '', c.strategy === 'AUTO_FOR_SALES' ? 'Amazon may raise bids up to 100% on Top of Search, on top of the adjustment' : '') : ''}${c.budget ? `<span class="sta-dash${c.daySp >= PLX.BUDGET_USE * c.budget ? ' sta-bad' : ''}" title="About ${staEsc(staMoney0(c.daySp))} a day spent">$${staInt(c.budget)}/day${c.daySp >= PLX.BUDGET_USE * c.budget ? ' · used up' : ''}</span>` : ''}${c.state && !/enabled/i.test(c.state) ? staBadge(String(c.state).toLowerCase(), 'warn') : ''}</div></td>
      <td colspan="2" class="plx-ctgt"><span class="sta-dash">${staEsc(tgtTxt)}</span>${nAct ? ` · <b>${nAct} change${nAct === 1 ? '' : 's'}</b>` : ''} <button type="button" class="sta-linkbtn pk-dlink" data-plxdr="cp:${staEsc(c.key)}">Details</button></td>
      <td class="num"></td><td class="num"></td>
      ${clicks(c)}<td class="num"><b>${staMoney(c.sp)}</b>${plxRecLine(rec[0], rec[1])}</td><td class="num">${staMoney(c.s)}</td><td class="num">${staInt(c.o)}</td>
      <td class="num"><b>${num(c.acos, staPct)}</b></td><td class="num">${c.c > 0 ? staMoney(c.sp / c.c) : staDash}</td><td class="num">${c.c > 0 ? staPct(c.o / c.c * 100) : staDash}</td></tr>`;
    return head + c.rowsShown.map(r => `<tr class="sta-subrow${PLX_SEL.has(r.key) ? ' sel' : ''}">
      <td class="sta-stick">${r.can ? `<input type="checkbox" class="sta-cb" data-tick="${staEsc(r.key)}"${PLX_SEL.has(r.key) ? ' checked' : ''} aria-label="Select ${staEsc(c.cn + ' · ' + r.name)}">` : '<span class="sta-cbgap"></span>'}
        <span class="plx-dot" style="background:${plxColor(r.pk)}"></span>${staEsc(r.name)}</td>
      ${plxDecCell(r)}${plxActCell(r)}
      <td class="num"><b>${r.pk === 'off' ? staDash : r.cur == null ? '<span class="sta-dash" title="Not read from Amazon yet">?</span>' : plxPct(r.cur)}</b></td>
      <td class="num">${r.share == null ? staDash : staPct(r.share * 100)}</td>
      ${clicks(r)}<td class="num">${staMoney(r.sp)}${recLine(r)}</td>
      <td class="num">${staMoney(r.s)}</td><td class="num">${staInt(r.o)}</td><td class="num">${num(r.acos, staPct)}</td>
      <td class="num">${num(r.cpc, staMoney)}</td><td class="num">${num(r.cvr, staPct)}</td></tr>`).join('');
  }).join('');
  const empty = !P.settled
    ? 'Placement decisions appear here once the Ads backend sends its 7-day placement reports. Until then, the chart and the two tables below show the nightly 30-day figures.'
    : PLX_ACT || $('plxFilter').value || $('plxPlace').value || staFOn() ? 'Nothing matches these filters.' : 'No Sponsored Products placements in this window.';
  $('plxTable').innerHTML = head + '<tbody>' + (body || `<tr><td colspan="12" class="muted" style="padding:16px 22px">${empty}</td></tr>`) + '</tbody>';
  $('plxFoot').innerHTML = camps.length > PLX.PAGE
    ? `<span>${PLX_PG * PLX.PAGE + 1}–${Math.min(camps.length, (PLX_PG + 1) * PLX.PAGE)} of ${staInt(camps.length)} campaigns</span>
       <span class="sta-pages"><button type="button" class="ghost" data-pg="-1"${PLX_PG ? '' : ' disabled'}>← Previous</button><button type="button" class="ghost" data-pg="1"${PLX_PG < pages - 1 ? '' : ' disabled'}>Next →</button></span>`
    : camps.length ? `<span>${staInt(camps.length)} campaign${camps.length === 1 ? '' : 's'}${PLX_ACT ? ' with a matching placement' : ''}</span>` : '';
  staHeadTips('plxTable');
  if (typeof pkTableKit === 'function') pkTableKit('plxTable', { page: 'plc', act: ['Action'], picker: 'plxCols' });   // Stage 6: the table's frame
}

/* ---------- actions ---------- */
// The review item for one placement change, in the shape the later apply route reads: the bulk-file fields (plc) and the
// Ads API call itself (api: PUT /sp/campaigns with every placement, so the other two are not reset).
function plxItem(r) {
  const c = r.camp, m = PLX_META[r.pk];
  const pb = ['tos', 'ros', 'pp'].map(k => ({ placement: PLX_META[k].amz, percentage: k === r.pk ? r.to : Number((c.ent || [])[PLX_META[k].ix]) || 0 }));
  return {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), v: 2, brand: r.brand, kind: 'plc', key: r.key, pathKey: '',
    term: '', target: m.name, kw: '', mt: '', kid: '', cid: r.cid, ag: '', cn: c.cn, agn: '',
    ev: { c: r.c, sp: staR2(r.sp), o: r.o, s: staR2(r.s), win: !c.win || c.win === '30' ? 'settled' : c.win + 'd' },
    plc: { pk: r.pk, name: m.name, amz: m.amz, bulk: m.bulk, ix: m.ix, from: r.cur, to: r.to, strategy: c.strategy || '' },
    api: { call: 'PUT /sp/campaigns', body: { campaigns: [{ campaignId: r.cid, dynamicBidding: Object.assign(c.strategy ? { strategy: c.strategy } : {}, { placementBidding: pb }) }] } },
    what: `${m.name} ${plxPct(r.cur)} → ${plxPct(r.to)}`, why: r.why,
    status: 'review', by: staWho(ME.email), byEmail: ME.email || '', at: Date.now(),
    trail: [ppchEvent('added')],   // who, which device, when: one step per move from here on (ads/ppc-history.js)
  };
}
/* DETAILS (3 Dec 2026, the page kit): a placement row, or a campaign's row, opens the details drawer — why, the change (the
   placement's new adjustment; a campaign: every one proposed) with Apply / review / bulk file, the campaign's placements
   with its state, budget, the adjustment now and the figures for the window and the last 7 days, the advertised ASINs and
   the history. */
function plxDrOpen(key) {
  const P = PLX_LAST;
  if (!P) return null;
  const camp = key.startsWith('cp:') ? (P.camps || P.shown || []).concat(P.shown || []).find(c => c.key === key.slice(3)) : null;
  const r0 = camp ? null : plxRowOf(key), c = camp || (r0 && r0.camp);
  if (!c) return null;
  const b = c.brand, E = pkEnt(b) || {}, x = (E.cp || {})[c.cid];
  const own = [];
  c.rows.forEach(r => {
    if (!((r.dec === 'raise' || r.dec === 'lower') && r.can)) return;
    const it = plxItem(r);
    let bk = null;
    try { bk = staBulkRow(it); } catch (e) { bk = { skip: 'not read' }; }
    own.push({ act: 'plc', key: r.key, what: it.what, where: `${c.cn} · ${r.name}`, now: `${r.name} ${plxPct(r.cur)}`, after: `${r.name} ${plxPct(r.to)}`, item: it,
      on: camp ? true : r.key === key, note: r.why || '', bulkSkip: bk && bk.skip ? bk.skip : '' });
  });
  const span = (() => { const p = ST.plcr && ST.plcr.d && ST.plcr.d[b]; return p && (p.from || ST.plcr.from) ? pkRange(p.from || ST.plcr.from, p.to || ST.plcr.to) : ''; })();
  const W = { win: plxWinTxt(P), d7: `Last 7 days${span ? ', ' + span : ''}` };
  const sorted = c.rows.slice().sort((p, q) => (q.key === key) - (p.key === key));
  const rows = sorted.map(r => {
    const i = own.findIndex(ch => ch.key === r.key);
    return { cid: c.cid, ag: '', cn: c.cn, agn: r.name, level: 'cp', sku: '', asin: '', cpSt: x ? pkState(x[1]) : '', agSt: '', budget: x && pkHas(x[2]) ? Number(x[2]) : pkHas(c.budget) ? Number(c.budget) : null,
      own: { label: 'Placement', st: '' }, bid: r.pk === 'off' || r.cur == null ? null : { label: 'Adjustment', v: r.cur, t: 'pct' },
      w: pkFigs(r), d7: P.win === '7' ? null : pkFigs(r.rec), d7Why: P.win === '7' ? 'The window is the last 7 days' : 'No 7-day placement report read for it',
      fixed: i >= 0 ? i : null,
      act: { act: 'none', opts: ['none'], now: r.pk === 'off' ? 'No adjustment here' : `${r.name} ${r.cur == null ? 'not read from Amazon' : plxPct(r.cur)}`, after: 'No change', note: r.why || '' } };
  });
  const recs = c.rows.map(r => r.rec).filter(Boolean);
  const one = camp ? null : r0;
  const numbers = pkNumbersHtml({ label: `${W.win}${one ? ' · ' + one.name : ' · the campaign'}`, m: pkFigs(one || c) },
    P.win === '7' ? null : { label: W.d7 + (one ? ' · ' + one.name : ' · the campaign'), m: one ? pkFigs(one.rec) : recs.length ? pkFigs(pkSumFigs(recs)) : null, why: 'No 7-day placement report read' },
    Object.assign([['Target ACoS', pkHas(c.tgt) ? pkPct(c.tgt) : pkNa('No unit cost: no target')], ['Break-even ACoS', pkHas(c.be) ? pkPct(c.be) : pkNa('No unit cost')], ['Strategy', pkEsc(PLX_STRAT[c.strategy] || c.strategy || '—')]], { label: 'The campaign' }));
  const clean = h => h.replace(/^<td[^>]*>|<\/td>$/g, '').replace(/<button[\s\S]*?<\/button>/g, '');
  const n = own.length;
  const why = one ? clean(plxDecCell(one)) : `<p>${n ? `<b>${n} placement change${n === 1 ? '' : 's'}</b> proposed in this campaign.` : 'No placement change proposed in this campaign.'}</p>`;
  const history = pkHistoryHtml(h => h.brand === b && h.kind === 'plc' && String(h.cid) === String(c.cid), 'No placement change by Sellora in this campaign yet.');
  return pkRecOpen({ key: 'plx:' + key, brand: b, reason: 'placement', title: one ? `${c.cn} · ${one.name}` : c.cn, sub: `${staBrandName(b)} · ${staInt(c.rows.length)} placements`,
    why, own, rows, win: W.win, d7: W.d7, bidH: 'Adjustment', numbers, history, advertised: [String(c.cid)], winShort: P.win === '7' ? '7 d' : (P.win || '30') + ' d',
    done: () => renderPlx(), reopen: () => plxDrOpen(key), whereEmpty: 'No placement read for this campaign.' });
}
// Send rows to the review list. Two changes to the same placement never both wait.
async function plxSend(rows) {
  const open = new Set(ST_RL.items.filter(x => x.kind === 'plc' && STA_OPEN_ST.includes(x.status)).map(x => x.key));
  let n = 0, skip = 0;
  const errs = [];
  for (const r of rows) {
    if (!r.can || open.has(r.key)) { skip++; continue; }
    try { await staRlSave(plxItem(r)); n++; open.add(r.key); } catch (e) { skip++; errs.push(String((e && (e.code || e.message)) || e)); }
    PLX_SEL.delete(r.key);
  }
  staRlBadge();
  renderPlx();
  $('plxFoot').insertAdjacentHTML('afterbegin', `<span class="plx-note">${n ? `${n} change${n === 1 ? '' : 's'} added to the review list` : 'Nothing added'}${skip - errs.length ? ` · ${skip - errs.length} skipped (already waiting, or no current % from Amazon)` : ''}${errs.length ? ` · ${errs.length} could not be saved: ${staEsc(errs[0])}` : ''}${ST_RL.where === 'local' ? ' · kept in this browser until the shared list is switched on' : ''}.</span>`);
}
const plxRowOf = key => (PLX_LAST ? PLX_LAST.rowsAll : []).find(r => r.key === key);

function plxSelBar() {
  const sel = [...PLX_SEL.keys()].map(plxRowOf).filter(r => r && r.can);
  $('plxSelBar').classList.toggle('hide', !sel.length);
  if (!sel.length) return;
  const up = sel.filter(r => r.dec === 'raise').length;
  $('plxSelTxt').innerHTML = `<b>${sel.length} selected</b> · ${up} raise, ${sel.length - up} lower`;
  $('plxSelAdd').textContent = `Send ${sel.length} to review`;
}

// "Lower keyword bids": Search Term Analysis → Burning money → By target, filtered to this campaign.
function plxGoSt(r, view) {
  ST_VIEW = view || 'burn';
  ST_SUB = view ? 'term' : 'target';
  ST_PG = 0;
  ST_ACT = '';
  $('stBrand').value = r.brand;
  $('stFilter').value = r.cn;
  STM = null;
  showTab('st');
}

/* ---------- the legend ---------- */
function plxLegend() {
  const L = (t, items) => `<section><h4>${t}</h4><ul>${items.map(x => `<li>${x}</li>`).join('')}</ul></section>`;
  $('plxLegendBody').innerHTML = L('What it is judged on', [
    'Each campaign × placement over the <b>settled days</b> (8–37 days ago), with <b>7-day sales</b> as in the Ads console. The last 7 days show under the spend and are not counted.',
    'The <b>date window</b> is the one picked on Search Term Analysis and N-Gram too (remembered on this device). 30 days is the default. 7 days: sales still coming in — no Raise or Lower from it, Watch with the reason. 14 and 60 days switch on by themselves once the backend writes those reports (plcD14 / plcD60).',
    '<b>Filters</b> (parent product, child SKU / ASIN, campaign, out of stock / under 15 days) pick campaigns through their ad groups: a campaign matches when any of its ad groups advertises the product. Placement figures are per campaign, so they cover every product in it. Filters only narrow what is shown: every decision is judged on the whole campaign.',
    'The <b>target ACoS</b> is the one every page reads: unit costs, else the brand\'s target in Lists & settings. With neither, the warning at the top says so — never a hidden default.',
    'The chart and the two tables under the decisions come from a different report — the nightly one, the <b>last 30 days with 30-day sales</b> — so their totals differ slightly from the cards and decisions. Each part says its window.',
    'The target and break-even ACoS of the campaign\'s products, from Profit & Margin costs, weighted by what each of its keywords and targets spent and sold — the same numbers as Search Term Analysis.',
    'The adjustment set now, from Amazon\'s record of the campaign (read twice a day).'])
    + L('The decision', [
      `<b>0 orders</b>: Lower only when that is unlikely to be chance at the campaign's order rate (the brand's when the campaign has under ${STA.RATE_ORDERS} orders) and it spent ${staMoney(STA.NOSALE_MIN_SP)} or more — the same test as Search Term Analysis.`,
      `<b>1–${PLX.MIN_ORDERS - 1} orders</b>: Not enough data, unless even ${PLX.MORE_ORDERS} more orders would leave ACoS above break-even — then Lower. Raise needs ${PLX.MIN_ORDERS} orders.`,
      `<b>Raise +${PLX.STEP} points</b> when ACoS is at or below ${Math.round(PLX.RAISE_SHARE * 100)}% of the target; never over ${PLX.MAX_PCT}%, not with under ${STA.RAISE_COVER} days of FBA stock, and not when the campaign already spends ${Math.round(PLX.BUDGET_USE * 100)}% of its daily budget (raise the budget first).`,
      `<b>Lower −${PLX.STEP} points</b> when ACoS is above break-even (never below 0%). Already at 0%: the bids themselves are the lever — "Lower keyword bids" opens Search Term Analysis on that campaign.`,
      '<b>Keep</b> in between.',
      `<b>The luck cut-off</b>: a placement is lowered for 0 orders when that would happen by bad luck under ${Math.round(STA.CHANCE * 100)}% of the time. A negative (N-Gram Analysis, Search Term Analysis) needs under ${Math.round(STA.NEG_CHANCE * 100)}%. On purpose: a lower adjustment is easy to take back, a negative is harder to undo, so it needs more proof.`,
      `<b>${staEsc(STA_NOTGT)}</b>: ${PLX.MIN_ORDERS}+ orders, but no unit cost for its products, so no target to judge them against — the same words as N-Gram Analysis. Set a break-even ACoS in Search Term Analysis → Lists & settings.`,
      `Off Amazon has no adjustment at Amazon. Paused campaigns, campaigns in their first ${STA.AGE_DAYS} days and launch campaigns (by name) in their first ${STA.LAUNCH_DAYS} are not judged.`,
      `After a change is seen at Amazon, ${PLX.COOLDOWN} days before the next one ("Recently changed"); a downloaded change not seen at Amazon yet holds it too. After that the reason says how many of the 30 settled days are after the change.`])
    + L('What happens to a change', [
      '<b>Send to review</b> puts it in the shared review list (the same one as Search Term Analysis). Approved changes download as an Amazon bulk file (Entity "Bidding Adjustment", the new % as a whole number) to upload in the Ads console.',
      `<b>Apply now</b> is off: ${staEsc(ADS_APPLY.why)} Each change already carries the exact call Sellora will make then (the campaign's three placements, so the other two are not reset).`,
      'Bidding strategy matters: with "Dynamic bids · up and down", Amazon may raise a Top of Search bid by up to 100% on top of the adjustment.']);
}

/* ---------- export ---------- */
// The decisions table as CSV lines (heading first); [] when there is nothing. Used by Placement's Export.
function plxCsvLines() {
  const P = PLX_LAST || (ST.loaded ? plxModel() : null);
  if (!P || !P.rowsAll || !P.rowsAll.length) return [];
  const cell = v => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [['Brand', 'Campaign', 'Campaign ID', 'Placement', 'Adjustment now %', 'Decision', 'Proposed %', 'Why', 'Impressions', 'Clicks',
    'Click share %', 'Spend', 'Sales', 'Orders', 'ACoS %', 'CPC', 'CVR %', 'Target ACoS %', 'Break-even ACoS %', 'Spend last 7 days'].map(cell).join(',')];
  P.rowsAll.forEach(r => lines.push([staBrandName(r.brand), r.cn, r.cid, r.name, r.cur == null ? '' : r.cur, r.dec, r.to == null ? '' : r.to, r.why,
    r.i, r.c, r.share == null ? '' : (r.share * 100).toFixed(1), staR2(r.sp), staR2(r.s), r.o, r.acos == null ? '' : r.acos.toFixed(1),
    r.cpc == null ? '' : r.cpc.toFixed(2), r.cvr == null ? '' : r.cvr.toFixed(1), r.camp.tgt == null ? '' : r.camp.tgt.toFixed(1),
    r.camp.be == null ? '' : r.camp.be.toFixed(1), r.rec ? staR2(r.rec.sp) : ''].map(cell).join(',')));
  return lines;
}

/* ---------- Download Excel (the page kit, stage 3, 3 Dec 2026) ----------
 * "Download Excel" in the bar (index.html data-pkxl="plc"; core/page-kit.js runs plxXlSpec through pkExportReg): a Summary
 * (brand, the decisions' window and its dates, each source's time, every filter on, the cards' figures and the nightly
 * totals) and four sheets — Decisions (every campaign × placement row under the filters and the chip, in the table's order,
 * every page), Campaigns (the campaigns shown), Placement totals and Spend with no orders (the lower half: the nightly report,
 * its own 30-day window). A row starts with its campaign and its state at Amazon; "Advertised ASINs" are the products its ad
 * groups advertise. Numbers are numbers; none is an empty cell, never 0. Export (the CSV) is unchanged. */
function plxXlSpec() {
  const P = PLX_LAST;
  const nightly = typeof PLC !== 'undefined' && PLC && Object.keys(PLC.d || {}).length > 0;
  if (!P || (!P.settled && !nightly)) return null;
  let M = null;
  try { M = staModel('ALL'); } catch (e) { M = null; }
  const pm = new Map(), prod = (b, cid) => { const k = b + '|' + cid; return pm.get(k) || pm.set(k, plxAsinsOf(b, cid, M)).get(k); };
  const cpState = (b, cid, st) => { const e = ((pkEnt(b) || {}).cp || {})[cid]; return pkState(e ? e[1] : st) || null; };
  const tgtFrom = c => (c.tgt == null ? null : c.fallback ? 'your setting' : 'unit costs');
  const camps = P.sorted || [], rows = camps.flatMap(c => c.rowsShown || []);
  const rec = (x, k) => (x.rec ? x.rec[k] || 0 : null);
  const decCols = [['Campaign', 'text', r => r.cn], ['Campaign state', 'text', r => cpState(r.brand, r.cid, r.camp.state)], ['Placement', 'text', r => r.name],
    ['Brand', 'text', r => staBrandName(r.brand)], ['Decision', 'text', r => (PLX_DEC[r.dec] || ['—'])[0]], ['Adjustment now', 'pct', r => (r.pk === 'off' ? null : r.cur)],
    ['Proposed adjustment', 'pct', r => r.to], ['Why', 'text', r => r.why], ['Advertised ASINs', 'text', r => prod(r.brand, r.cid).asins.join(', ')],
    ['Parent ASINs', 'text', r => prod(r.brand, r.cid).parents.join(', ')], ['Impressions', 'int', r => r.i], ['Clicks', 'int', r => r.c],
    ['Click share', 'pct', r => (r.share == null ? null : r.share * 100)], ['Spend', 'money', r => r.sp], ['Ad sales', 'money', r => r.s], ['Orders', 'int', r => r.o],
    ['ACoS', 'pct', r => r.acos], ['CPC', 'money', r => r.cpc], ['CVR', 'pct', r => r.cvr], ['Spend · last 7 days', 'money', r => rec(r, 'sp')],
    ['Ad sales · last 7 days', 'money', r => rec(r, 's')], ['Orders · last 7 days', 'int', r => rec(r, 'o')], ['Clicks · last 7 days', 'int', r => rec(r, 'c')],
    ['Target ACoS', 'pct', r => r.camp.tgt], ['Break-even ACoS', 'pct', r => r.camp.be], ['Target from', 'text', r => tgtFrom(r.camp)],
    ['Bidding strategy', 'text', r => PLX_STRAT[r.camp.strategy] || r.camp.strategy || null], ['Daily budget', 'money', r => r.camp.budget || null],
    ['Spend a day', 'money', r => r.camp.daySp], ['FBA cover (days)', 'num', r => r.camp.cover], ['Campaign ID', 'text', r => (r.cid ? String(r.cid) : null)]];
  const cRec = (c, k) => (c.rows.some(r => r.rec) ? c.rows.reduce((t, r) => t + (r.rec ? r.rec[k] || 0 : 0), 0) : null);
  const cpCols = [['Campaign', 'text', c => c.cn], ['Campaign state', 'text', c => cpState(c.brand, c.cid, c.state)], ['Brand', 'text', c => staBrandName(c.brand)],
    ['Advertised ASINs', 'text', c => prod(c.brand, c.cid).asins.join(', ')], ['Parent ASINs', 'text', c => prod(c.brand, c.cid).parents.join(', ')],
    ['Placements shown', 'int', c => (c.rowsShown || []).length], ['Changes proposed', 'int', c => c.rows.filter(r => r.dec === 'raise' || r.dec === 'lower').length],
    ['Impressions', 'int', c => c.i], ['Clicks', 'int', c => c.c], ['Spend', 'money', c => c.sp], ['Ad sales', 'money', c => c.s], ['Orders', 'int', c => c.o],
    ['ACoS', 'pct', c => c.acos], ['CPC', 'money', c => (c.c > 0 ? c.sp / c.c : null)], ['CVR', 'pct', c => (c.c > 0 ? c.o / c.c * 100 : null)],
    ['Spend · last 7 days', 'money', c => cRec(c, 'sp')], ['Target ACoS', 'pct', c => c.tgt], ['Break-even ACoS', 'pct', c => c.be], ['Target from', 'text', tgtFrom],
    ['Bidding strategy', 'text', c => PLX_STRAT[c.strategy] || c.strategy || null], ['Daily budget', 'money', c => c.budget || null], ['Spend a day', 'money', c => c.daySp],
    ['FBA cover (days)', 'num', c => c.cover], ['Launch / new', 'text', c => (c.launch ? 'Launch' : c.isNew ? 'New' : null)], ['Campaign ID', 'text', c => (c.cid ? String(c.cid) : null)]];
  // The lower half: the nightly report (its own window), as plcAgg sums it for the brands picked.
  const A = nightly && typeof plcAgg === 'function' ? plcAgg() : null;
  const T = A ? A.names.reduce((t, n) => t.map((v, i) => v + (A.place[n][i] || 0)), [0, 0, 0, 0, 0]) : null;
  const totMis = A ? Object.values(A.mis).reduce((t, v) => t + (v || 0), 0) : 0;
  const sheets = [pkSheet('Decisions', decCols, rows), pkSheet('Campaigns', cpCols, camps)];
  if (A) {
    sheets.push(pkSheet('Placement totals', [['Placement', 'text', n => n], [typeof PLC_NOORD === 'string' ? PLC_NOORD : 'Spend with no orders', 'money', n => A.mis[n] || 0],
      ['Ad spend', 'money', n => A.place[n][2]], ['Share of spend', 'pct', n => (T[2] > 0 ? A.place[n][2] / T[2] * 100 : null)], ['Ad sales', 'money', n => A.place[n][4]],
      ['ACoS', 'pct', n => (A.place[n][4] > 0 ? A.place[n][2] / A.place[n][4] * 100 : null)], ['Impressions', 'int', n => A.place[n][0]], ['Clicks', 'int', n => A.place[n][1]],
      ['Orders', 'int', n => A.place[n][3]], ['CPC', 'money', n => (A.place[n][1] > 0 ? A.place[n][2] / A.place[n][1] : null)],
      ['CVR', 'pct', n => (A.place[n][1] > 0 ? A.place[n][3] / A.place[n][1] * 100 : null)]], A.names));
    const wCid = w => w.cid || plxCidOf(w.brand, w.cn) || '';
    sheets.push(pkSheet('Spend with no orders', [['Campaign', 'text', w => w.cn], ['Campaign state', 'text', w => cpState(w.brand, wCid(w), '')], ['Placement', 'text', w => w.p],
      ['Brand', 'text', w => staBrandName(w.brand)], ['Advertised ASINs', 'text', w => (wCid(w) ? prod(w.brand, wCid(w)).asins.join(', ') : null)],
      ['Parent ASINs', 'text', w => (wCid(w) ? prod(w.brand, wCid(w)).parents.join(', ') : null)], ['Clicks', 'int', w => w.c],
      ['Spend with no orders', 'money', w => w.sp], ['Campaign ID', 'text', w => (wCid(w) ? String(wCid(w)) : null)]], A.worst || []));
  }
  // The cards, worked out as plxKpis works them out (the decisions' window; the nightly report while it has none).
  const tot = { tos: [0, 0, 0], ros: [0, 0, 0], pp: [0, 0, 0], off: [0, 0, 0] };
  let all = 0;
  if (P.settled && (P.all || []).length) P.all.forEach(c => c.rows.forEach(r => { all += r.sp; const t = tot[r.pk]; if (t) { t[0] += r.sp; t[1] += r.s; t[2] += r.o; } }));
  else if (A) {
    const back = { 'Top of Search': 'tos', 'Rest of Search': 'ros', 'Product Page': 'pp', 'Off Amazon': 'off' };
    A.names.forEach(n => { const v = A.place[n], t = tot[back[n]]; all += v[2]; if (t) { t[0] += v[2]; t[1] += v[4]; t[2] += v[3]; } });
  }
  const acos = t => (t[1] > 0 ? t[0] / t[1] * 100 : null);
  const rowsAll = P.rowsAll || [], nR = rowsAll.filter(r => r.dec === 'raise').length, nL = rowsAll.filter(r => r.dec === 'lower').length;
  const totals = [['Campaigns shown', (P.all || []).length, 'int'], ['Campaigns in the window', P.total || 0, 'int'], ['Campaign × placement rows', rowsAll.length, 'int'],
    ['Top of Search share (card)', all > 0 ? tot.tos[0] / all * 100 : null, 'pct'], ['Ad spend (cards)', all, 'money'],
    ['Top of Search ACoS (card)', acos(tot.tos), 'pct'], ['Rest of Search ACoS (card)', acos(tot.ros), 'pct'], ['Product Page ACoS (card)', acos(tot.pp), 'pct'],
    ['Placement proposals (card)', P.settled ? nR + nL : null, 'int'], ['To raise', P.settled ? nR : null, 'int'], ['To lower', P.settled ? nL : null, 'int']];
  if (rows.length) {
    const s = k => rows.reduce((t, r) => t + (r[k] || 0), 0);
    totals.push(['Decisions sheet: spend', s('sp'), 'money'], ['Decisions sheet: ad sales', s('s'), 'money'], ['Decisions sheet: orders', s('o'), 'int'], ['Decisions sheet: clicks', s('c'), 'int']);
  }
  if (A) totals.push(['Nightly: ad spend', T[2], 'money'], ['Nightly: ad sales', T[4], 'money'], ['Nightly: ACoS', T[4] > 0 ? T[2] / T[4] * 100 : null, 'pct'],
    ['Nightly: clicks', T[1], 'int'], ['Nightly: orders', T[3], 'int'], ['Nightly: ' + (typeof PLC_NOORD === 'string' ? PLC_NOORD.toLowerCase() : 'spend with no orders'), totMis, 'money']);
  const pick = $('plcBrand').value || 'ALL', win = plxWin();
  const filters = [['Brand', pick === 'ALL' ? 'Both brands' : staBrandName(pick)]];
  if (win !== '30') filters.push(['Window', staWinDef(win).t]);
  if (($('plxFilter').value || '').trim()) filters.push(['Search', $('plxFilter').value.trim()]);
  if ($('plxPlace').value) filters.push(['Placement', (PLX_META[$('plxPlace').value] || {}).name || $('plxPlace').value]);
  filters.push(['State', PLX_STATES[plxStateNow()]]);
  if (PLX_ACT) filters.push(['Decision', (PLX_CHIPS.find(x => x[0] === PLX_ACT) || [PLX_ACT, PLX_ACT])[1]]);
  filters.push(...staXlPf());
  const lowWin = typeof PLC_WIN === 'string' ? PLC_WIN : 'Last 30 days · 30-day sales';
  const sortK = { c: 'Clicks', sp: 'Spend', s: 'Sales', o: 'Orders', acos: 'ACoS' };
  const sources = staXlSrc([['7-day placement reports (plcSettled)', ['plcSettled'], ST.plc && ST.plc.at], ['Last 7 days (plcRecent)', ['plcRecent'], ST.plcr && ST.plcr.at],
    ['Current adjustments, budgets and states (adEntities)', ['adEntities'], ST.ent && ST.ent.at], ['Advertised products (adGroup)', ['adGroup'], ST.at]]
    .concat(win === '14' || win === '60' ? [[`${win}-day placement report`, ['plcD' + win], '']] : [])).concat([['Nightly placements', nightly ? PLC.at || '' : '']]);
  return { page: 'Placement', brand: pick === 'ALL' ? 'All' : staBrandName(pick),
    from: String((P.settled ? P.from : A && A.first) || '').slice(0, 10), to: String((P.settled ? P.to : A && A.last) || '').slice(0, 10),
    winNote: P.settled ? plxWinTxt(P) : lowWin, sources, filters, totals,
    note: `Decisions and Campaigns: sorted as on screen (${sortK[PLX_SORT.k] || PLX_SORT.k}, ${PLX_SORT.d < 0 ? 'highest' : 'lowest'} first), every page; judged on the whole campaign before any filter. `
      + `Placement totals and Spend with no orders: the nightly report, ${lowWin} — a different report from the decisions, so totals differ slightly; not split by campaign, so the filters narrow only Spend with no orders.`,
    sheets };
}

/* ---------- events ---------- */
$('plcBrand').addEventListener('change', () => { PLX_PG = 0; PLX_SEL.clear(); renderPlx(); });
// The bar shared with Search Term Analysis and N-Gram: the window (Placement's own reports), the filters and their chips.
// (Guarded: tests load this file beside an older search-terms.js that has no shared bar yet.)
if (typeof staBarWire === 'function') staBarWire({ pg: 'plc', win: 'plcWinSeg', pf: 'plcPf', chips: 'plcChips', note: 'plcWinNote', winOn: plxWinOn,
  redraw: () => { PLX_PG = 0; PLX_SEL.clear(); renderPlc(); renderPlx(); },
  fx: k => {
    if (k === 'all') { $('plxFilter').value = ''; $('plxPlace').value = ''; return true; }
    if (k === 'q') { $('plxFilter').value = ''; return true; }
    if (k === 'place') { $('plxPlace').value = ''; return true; }
    return false;
  } });
if (typeof pkExportReg === 'function') pkExportReg('plc', plxXlSpec);   // Download Excel (the decisions and the nightly tables)
let PLX_T = 0;
$('plxFilter').addEventListener('input', () => { clearTimeout(PLX_T); PLX_T = setTimeout(() => { PLX_PG = 0; PLX_SEL.clear(); renderPlx(); }, 200); });
$('plxPlace').addEventListener('change', () => { PLX_PG = 0; PLX_SEL.clear(); renderPlx(); });
$('plxState').addEventListener('change', () => { PLX_PG = 0; PLX_SEL.clear(); renderPlx(); });
// Stage 5: the filters in the address ("#plc?state=paused") and the saved views.
const PLX_F = (typeof pkFilters === 'function') ? pkFilters('plc', {
  form: { brand: 'plcBrand', q: 'plxFilter', place: 'plxPlace', state: 'plxState' },
  get: () => ({ win: STA_WIN, act: PLX_ACT }),
  set: (o, reset) => {
    if (STA_WINS.some(w => w.k === o.win)) { STA_WIN = o.win; try { localStorage.setItem(STA_WIN_KEY, o.win); } catch (e) { /* this visit */ } adsKit(() => pkRangeSet(o.win)); } else if (reset) STA_WIN = '30';
    if (PLX_CHIPS.some(c => c[0] === o.act)) PLX_ACT = o.act; else if (reset) PLX_ACT = '';
    PLX_PG = 0;
    PLX_SEL.clear();
  },
  def: { brand: 'ALL', win: '30', state: 'enabled' },
  views: 'plcViews', redraw: () => { if (typeof renderPlc === 'function') renderPlc(); renderPlx(); },
}) : null;
$('plxRlBtn').onclick = () => staRlOpen('plc');   // on Placement's view; reads the list first when needed
$('plxLegendBtn').onclick = () => { plxLegend(); $('plxLegend').classList.remove('hide'); };
$('plxLegendX').onclick = () => $('plxLegend').classList.add('hide');
$('plxLegend').addEventListener('click', e => { if (e.target === $('plxLegend')) $('plxLegend').classList.add('hide'); });
$('plxActBar').addEventListener('click', e => {
  if (e.target.closest('[data-tickall]')) {
    const tick = (PLX_LAST ? PLX_LAST.page || [] : []).flatMap(c => c.rowsShown).filter(r => r.can);
    const on = tick.length && tick.every(r => PLX_SEL.has(r.key));
    tick.forEach(r => { if (on) PLX_SEL.delete(r.key); else PLX_SEL.set(r.key, r); });
    renderPlx();
    return;
  }
  const c = e.target.closest('[data-a]');
  if (!c) return;
  PLX_ACT = PLX_ACT === c.dataset.a ? '' : c.dataset.a;
  PLX_PG = 0;
  PLX_SEL.clear();
  renderPlx();
});
$('plxKpis').addEventListener('click', e => {
  const c = e.target.closest('[data-chip]');
  if (!c) return;
  PLX_ACT = c.dataset.chip;
  PLX_PG = 0;
  PLX_SEL.clear();
  renderPlx();
  $('plxTable').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('plxTable').addEventListener('click', async e => {
  const cp = e.target.closest('button[data-copy]');
  if (cp) { staCopyText(cp.dataset.copy, cp); return; }
  const dr = e.target.closest('[data-plxdr]');
  if (dr) { plxDrOpen(dr.dataset.plxdr); return; }
  const s = e.target.closest('[data-sort]');
  if (s) {
    const k = s.dataset.sort;
    PLX_SORT = PLX_SORT.k === k ? { k, d: -PLX_SORT.d } : { k, d: k === 'acos' ? 1 : -1 };
    renderPlx();
    return;
  }
  const t = e.target.closest('input[data-tick]');
  if (t) {
    const r = plxRowOf(t.dataset.tick);
    if (r) { if (t.checked) PLX_SEL.set(r.key, r); else PLX_SEL.delete(r.key); }
    t.closest('tr').classList.toggle('sel', t.checked);
    plxSelBar();
    plxActBar(PLX_LAST);
    return;
  }
  const send = e.target.closest('[data-send]');
  if (send) {
    const r = plxRowOf(send.dataset.send);
    if (r) { send.disabled = true; await plxSend([r]); }
    return;
  }
  const go = e.target.closest('[data-gost]');
  if (go) {
    const r = plxRowOf(go.dataset.gost);
    if (r) plxGoSt(r, go.dataset.view || '');
    return;
  }
  // Apply now (only when the switch is on): the change goes to the review list as approved, then to Amazon.
  const ap = e.target.closest('[data-apply]');
  if (ap && !ap.disabled) {
    const r = plxRowOf(ap.dataset.apply);
    if (!r || !r.can) return;
    ap.disabled = true;
    const it = Object.assign(plxItem(r), { status: 'approved', approvedBy: String(ME.email || ''), approvedAt: Date.now(), note: 'Apply now from Placement' });
    it.trail.push(ppchEvent('approved'));
    let msg;
    try { await staRlSave(it); msg = await staApply([it]); } catch (x) { msg = 'Could not save it: ' + (x.message || x); }
    renderPlx();
    $('plxFoot').insertAdjacentHTML('afterbegin', `<span class="plx-note">${staEsc(msg)}</span>`);
    return;
  }
  // a click on the row itself (not on a control): its details
  const tr = !e.target.closest('a,button,input,select,label,summary,th') && e.target.closest('tbody tr');
  const d = tr && tr.querySelector('[data-plxdr]');
  if (d) plxDrOpen(d.dataset.plxdr);
});
$('plxFoot').addEventListener('click', e => {
  const b = e.target.closest('[data-pg]');
  if (!b) return;
  PLX_PG = Math.max(0, PLX_PG + Number(b.dataset.pg));
  renderPlx();
  $('plxTable').scrollIntoView({ block: 'start' });
});
$('plxSelAdd').onclick = async () => {
  $('plxSelAdd').disabled = true;
  try { await plxSend([...PLX_SEL.keys()].map(plxRowOf).filter(Boolean)); } finally { $('plxSelAdd').disabled = false; }
};
$('plxSelClear').onclick = () => { PLX_SEL.clear(); renderPlx(); };
$('plcWorst').addEventListener('click', e => {
  const cp = e.target.closest('button[data-copy]');
  if (cp) staCopyText(cp.dataset.copy, cp);
});
