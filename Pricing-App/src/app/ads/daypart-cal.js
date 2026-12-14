/* ================= ADVERTISING · DAYPARTING · SALES CALENDAR · AMAZON (1 Dec 2026) =================
 * The last section of the Dayparting page (#dpCal in paneDaypart): Amazon's daily sales by weekday, next to the hourly
 * pattern above. It needs no hourly upload. Nothing here changes a bid.
 *
 * THE DATA: TREND (ads/account-trends.js, Firestore audit/trends) — the per-brand Amazon store the Advertising Overview reads:
 *   per brand (SP = Ridhi, CPC), per day [sales, units, orders, impressions, clicks, ad spend, ad orders, ad sales], filled by
 *   tNightly from the backend's nightly caches 'daily' (Amazon orders per brand) and 'ads' — the same two caches the "data as
 *   of" bar reads — the last five days read live, and Amazon's own totals laid over wherever Amazon has published them. NOT the
 *   Sales page's sdDays (that adds Shopify and is the Sales Dashboard's own sum). Loaded as the Overview loads it (loadTrends,
 *   then last night's run at most every ten minutes).
 *   NO DATA is never zero: a brand's day counts only between its first and last day with Amazon sales in TREND and only when
 *   TREND holds that day; ad figures only inside TREND's ad window (adFrom – adTo). "Both" needs both brands' day.
 * REUSED, NOT COPIED: the Sales page's calendar (sales/sales-charts.js): its weeks (sdcCalWeeks: rows of Sun–Sat ending with this
 *   week), its way of saying a day (sdcCalHead "Wed, Sep 30", sdcCalLine "$14,855 · 376 units") and its colour rule (a value's
 *   share of the way from 0 to the most on show, chip → blue — here with the app's own tokens, the Sales page's being scoped to
 *   its pane). Drawn as a table, not ECharts: it carries day numbers, month lines, totals, an average row, hatching and the
 *   keyboard, which the chart cannot.
 * EVENTS: the Deal Calendar's named events (D_EVENTS: Prime Big Deal Days, Black Friday and Cyber Monday… with their dates) and
 *   its planned deals (D_PLAN, per parent, with dPlanSpan; the brand from dBrandOf), read with loadDeals when not loaded yet.
 * Main functions: dscModel (pure), dscPaint, dscEnsure, dscTipText, dscCsv, dscLegendHtml. */

const DSC = { brand: '', metric: 'sales', weeks: 13, sel: '', col: -1, focus: '', loading: null, ready: false, deals: false, err: '', demoT: null, demoEv: null };
const DSC_METRICS = [['sales', 'Sales $'], ['units', 'Units'], ['orders', 'Orders'], ['adSales', 'Ad sales'], ['spend', 'Ad spend'], ['tacos', 'TACoS']];
const DSC_WEEKS = [13, 26, 52];
const DSC_SPIKE = 2;        // a day above this many times its weekday's average is a spike (★)
const DSC_WEAK = 0.7;       // the weakest weekday under this share of the best: say so, with a link to its hours above
const DSC_DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DSC_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dscBrands = b => (b === 'ALL' ? ['SP', 'CPC'] : [b]);
const dscBrandTxt = b => (b === 'ALL' ? 'Ridhi + CPC' : b === 'SP' ? 'Ridhi' : 'CPC');
const dscDow = d => new Date(d + 'T00:00:00Z').getUTCDay();
const dscDate = d => `${DSC_DOW_LONG[dscDow(d)]}, ${+d.slice(8, 10)} ${DSC_MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const dscShort = d => `${+d.slice(8, 10)} ${DSC_MON[+d.slice(5, 7) - 1]}`;

/* ---------- the numbers (pure: TREND-shaped data in, no clock) ---------- */
// A brand's first and last day with Amazon sales (sales, units or orders above zero): outside them nothing is known.
function dscSpan(T, b) {
  let a = '', z = '';
  Object.entries(((T && T.d) || {})[b] || {}).forEach(([d, v]) => {
    if (v && ((v[T_I.sales] || 0) > 0 || (v[T_I.units] || 0) > 0 || (v[T_I.orders] || 0) > 0)) { if (!a || d < a) a = d; if (d > z) z = d; }
  });
  return { a, z };
}
// One brand's day, or null when Sellora does not hold Amazon's sales for it: { sales, units, orders, spend, adSales } (ad
// figures null outside the ad window).
function dscBrandDay(T, b, d, span) {
  const v = (((T && T.d) || {})[b] || {})[d];
  if (!v || !span.a || d < span.a || d > span.z) return null;
  const ad = !!(T.adFrom && T.adTo && d >= T.adFrom && d <= T.adTo);
  return { sales: v[T_I.sales] || 0, units: v[T_I.units] || 0, orders: v[T_I.orders] || 0, spend: ad ? v[T_I.spend] || 0 : null, adSales: ad ? v[T_I.adSales] || 0 : null };
}
// The picked brand(s)' day: the sum, or null when any of them has no data that day (Both is never half a day).
function dscDay(T, brand, d, spans) {
  const per = {};
  let out = { sales: 0, units: 0, orders: 0, spend: 0, adSales: 0 };
  for (const b of dscBrands(brand)) {
    const x = dscBrandDay(T, b, d, spans[b]);
    per[b] = x;
    if (!x) return { x: null, per };
    ['sales', 'units', 'orders'].forEach(k => { out[k] += x[k]; });
    ['spend', 'adSales'].forEach(k => { out[k] = out[k] == null || x[k] == null ? null : out[k] + x[k]; });
  }
  return { x: out, per };
}
// A day's value for the metric (null: not known). TACoS = ad spend ÷ total Amazon sales, in %.
function dscVal(x, m) {
  if (!x) return null;
  if (m === 'tacos') return x.spend == null || !(x.sales > 0) ? null : x.spend / x.sales * 100;
  return x[m] == null ? null : x[m];
}
// A set of days' total for the metric: TACoS from the sums, never an average of percentages.
function dscTotal(xs, m) {
  const k = xs.filter(Boolean);
  if (!k.length) return null;
  if (m === 'tacos') {
    const a = k.filter(x => x.spend != null);
    const s = a.reduce((t, x) => t + x.sales, 0), sp = a.reduce((t, x) => t + x.spend, 0);
    return a.length && s > 0 ? sp / s * 100 : null;
  }
  if (k.some(x => x[m] == null)) { const kk = k.filter(x => x[m] != null); return kk.length ? kk.reduce((t, x) => t + x[m], 0) : null; }
  return k.reduce((t, x) => t + x[m], 0);
}
// The Deal Calendar's events on each day from..to for the brand(s): Map day → [names]. Named events for every brand; planned
// deals only for their own brand (a parent whose brand Sellora cannot tell shows under Both only).
function dscEvents(from, to, brand, src) {
  const m = new Map(), add = (d, t) => { if (d < from || d > to) return; const l = m.get(d) || m.set(d, []).get(d); if (!l.includes(t)) l.push(t); };
  const each = (a, z, t) => { if (!a) return; for (let d = a < from ? from : a; d <= (z || a) && d <= to; d = sdShift(d, 1)) add(d, t); };
  Object.entries(src.events || {}).forEach(([name, e]) => { if (e && e.start) each(e.start, e.end || e.start, name); });
  Object.entries(src.plan || {}).forEach(([key, p]) => {
    if (!p || !p.t) return;
    const at = key.lastIndexOf('|');
    if (at < 0) return;
    const parent = key.slice(0, at), span = dPlanSpan(key.slice(at + 1), p), b = src.brandOf ? src.brandOf(parent) : '';
    if (brand !== 'ALL' && b !== brand) return;
    const type = String(p.t).charAt(0) + String(p.t).slice(1).toLowerCase();
    each(span.start, span.end, `${type}${p.v ? ' ' + p.v + '%' : ''} · ${src.nameOf ? src.nameOf(b, parent) : parent}`);
  });
  return m;
}
/**
 * The calendar: o = { T (TREND), brand ('SP' | 'CPC' | 'ALL'), metric, weeks, today ('YYYY-MM-DD', Amazon's day), events (Map) }.
 * → { rows: [{ start, days: [{ d, dow, future, today, x, per, v, event, spike, vs }], tot, prev, chg }], avg[7], best, weak,
 *     max, steps (5: { t, v }), last (the newest day with data), behind (it ends before yesterday), share (weekend %),
 *     weakLine ({ weak, best, pct } or null — from Sales $ always) }.
 * Weekday averages over the range's known, finished days (not today, never the future); a spike is a day above DSC_SPIKE × its
 * weekday's average. Week totals and their change against the week before (worked out from one more week than is shown).
 */
function dscModel(o) {
  const T = o.T, m = o.metric, today = o.today, spans = { SP: dscSpan(T, 'SP'), CPC: dscSpan(T, 'CPC') };
  const all = sdcCalWeeks(today, o.weeks + 1);
  const ev = o.events || new Map();
  const dayOf = d => {
    const future = d > today, r = future ? { x: null, per: {} } : dscDay(T, o.brand, d, spans);
    return { d, dow: dscDow(d), future, today: d === today, x: r.x, per: r.per, v: future ? null : dscVal(r.x, m), event: ev.get(d) || null };
  };
  const rowsAll = all.map(w => ({ start: w.start, days: w.days.map(dayOf) }));
  rowsAll.forEach(r => { r.tot = dscTotal(r.days.map(x => x.x), m); });
  rowsAll.forEach((r, i) => { r.prev = i ? rowsAll[i - 1].tot : null; r.chg = r.prev > 0 && r.tot != null ? (r.tot - r.prev) / r.prev * 100 : null; });
  const rows = rowsAll.slice(1);
  // Weekday averages: finished days with data only. TACoS from the sums.
  const done = rows.flatMap(r => r.days).filter(x => !x.future && !x.today && x.x);
  const avgOf = (mm, dow) => {
    const xs = done.filter(x => x.dow === dow).map(x => x.x);
    if (!xs.length) return null;
    const t = dscTotal(xs, mm);
    return t == null ? null : mm === 'tacos' ? t : t / xs.filter(x => x[mm] != null).length;
  };
  const avg = [0, 1, 2, 3, 4, 5, 6].map(k => avgOf(m, k));
  const ranked = avg.map((v, k) => [v, k]).filter(([v]) => v != null);
  const hi = m === 'tacos' ? (a, b) => a < b : (a, b) => a > b;   // TACoS: lower is better
  const best = ranked.length ? ranked.reduce((a, b) => (hi(b[0], a[0]) ? b : a))[1] : -1;
  const weak = ranked.length > 1 ? ranked.reduce((a, b) => (hi(a[0], b[0]) ? b : a))[1] : -1;
  rows.forEach(r => r.days.forEach(x => {
    const a = avg[x.dow];
    x.vs = x.v != null && a > 0 ? (x.v - a) / a * 100 : null;
    x.spike = x.v != null && a > 0 && x.v > DSC_SPIKE * a;
  }));
  let max = 0;
  rows.forEach(r => r.days.forEach(x => { if (x.v != null && x.v > max) max = x.v; }));
  const steps = max > 0 ? [0.2, 0.4, 0.6, 0.8, 1].map(t => ({ t, v: max * t })) : [];
  const known = rows.flatMap(r => r.days).filter(x => x.x && !x.future).map(x => x.d);
  const last = known.length ? known[known.length - 1] : '';
  const yday = sdShift(today, -1);
  const behind = !!last && last < yday;
  const wk = done.filter(x => x.dow === 0 || x.dow === 6), sum = l => l.reduce((t, x) => t + (dscVal(x.x, m) || 0), 0);
  const share = m === 'tacos' || !done.length || !(sum(done) > 0) ? null : sum(wk) / sum(done) * 100;
  // The weakest-weekday line, from Sales $ (whatever the metric on show): about selling.
  const sAvg = [0, 1, 2, 3, 4, 5, 6].map(k => avgOf('sales', k)), sr = sAvg.map((v, k) => [v, k]).filter(([v]) => v != null);
  let weakLine = null;
  if (sr.length > 1) {
    const b = sr.reduce((a, c) => (c[0] > a[0] ? c : a)), w = sr.reduce((a, c) => (c[0] < a[0] ? c : a));
    if (b[0] > 0 && w[0] < DSC_WEAK * b[0]) weakLine = { weak: w[1], best: b[1], pct: Math.round((1 - w[0] / b[0]) * 100) };
  }
  return { rows, avg, best, weak, max, steps, last, behind, share, weakLine };
}
// The line under the weekday row: "Thu sells about 40% less than Sun: check Thu's hours in the heatmap above".
const dscWeakText = w => (w ? `${SDC_DOW[w.weak]} sells about ${w.pct}% less than ${SDC_DOW[w.best]}: check ${SDC_DOW[w.weak]}'s hours in the heatmap above` : '');
// A value as the metric says it; short: for the legend and the cells ("$2.1k").
function dscFmt(v, m, short) {
  if (v == null) return '—';
  if (m === 'tacos') return v.toFixed(1) + '%';
  if (m === 'units' || m === 'orders') return SDC_NF.format(Math.round(v));
  return short ? sdcK(v).replace('k', 'K') : sdcMoney(v);
}
const dscPct = p => (p == null ? '' : `${p > 0 ? '+' : p < 0 ? '−' : '±'}${Math.abs(Math.round(p))}%`);
// The tooltip of a day: the full date, the brand(s), every figure there is, against the usual weekday, the spike, the event.
function dscTipText(x, M, brand, m, today) {
  if (x.future) return `${dscDate(x.d)} · not yet`;
  const head = `${dscDate(x.d)} · ${dscBrandTxt(brand)}`;
  if (!x.x) {
    const per = dscBrands(brand).map(b => `${dscBrandTxt(b)}: ${x.per[b] ? sdcMoney(x.per[b].sales) : 'no data'}`).join(' · ');
    return `${head}\nno data — Amazon's sales for this day are not in Sellora (never read as zero)${brand === 'ALL' ? '\n' + per : ''}${x.event ? '\nEvent: ' + x.event.join('; ') : ''}`;
  }
  const s = x.x, L = [head, `${sdcCalHead(x.d)} · ${sdcCalLine(s.sales, s.units, x.d, today)} · ${SDC_NF.format(s.orders)} orders`];
  if (s.units > 0) L.push(`Average price $${(s.sales / s.units).toFixed(2)}`);
  if (s.spend != null) {
    L.push(`Ad spend ${sdcMoney(s.spend)} · ad sales ${sdcMoney(s.adSales)} · ACoS ${s.adSales > 0 ? (s.spend / s.adSales * 100).toFixed(1) + '%' : '—'} · TACoS ${s.sales > 0 ? (s.spend / s.sales * 100).toFixed(1) + '%' : '—'}`);
  } else L.push('Ad figures: not held for this day');
  if (x.vs != null) L.push(`vs usual ${DSC_DOW_LONG[x.dow]}: ${dscPct(x.vs)} (${DSC_METRICS.find(k => k[0] === m)[1]})`);
  if (x.spike) L.push(`★ spike: above ${DSC_SPIKE}× the usual ${DSC_DOW_LONG[x.dow]}`);
  if (x.event) L.push(`Event: ${x.event.join('; ')}`);
  return L.join('\n');
}

/* ---------- loading: TREND as the Overview loads it, and the Deal Calendar ---------- */
function dscEnsure() {
  if (DSC.loading) return DSC.loading;
  DSC.loading = (async () => {
    if (!TREND.at && !Object.keys(TREND.d.SP || {}).length && !Object.keys(TREND.d.CPC || {}).length) { try { await loadTrends(); } catch (e) { /* none stored, or no read */ } }
    DSC.ready = true;
    dscPaint();
    // Last night's run, at most every ten minutes (the Overview's throttle): the newest days and Amazon's own totals.
    if (Date.now() - T_NIGHT_RUN > 600000) { try { await tNightly(); DSC.err = ''; } catch (e) { DSC.err = String((e && e.message) || e); } }
    if (!DSC.deals) {
      try { if (!Object.keys(D_PLAN || {}).length && !Object.keys(D_EVENTS || {}).length) await loadDeals(); } catch (e) { /* no Deal Calendar: no markers */ }
      DSC.deals = true;
    }
    dscPaint();
  })().finally(() => { DSC.loading = null; });
  return DSC.loading;
}
// The events source: the Deal Calendar's stores, a parent's brand and name when Sellora knows them.
function dscEventSrc() {
  if (DSC.demoEv) return { events: DSC.demoEv, plan: {}, brandOf: () => '', nameOf: (b, p) => p };   // demo data (ads/daypart-demo.js)
  let bmap = new Map();
  try { bmap = dBrandOf(); } catch (e) { /* Listing Health / BSR not read: brand not known */ }
  return { events: typeof D_EVENTS !== 'undefined' ? D_EVENTS : {}, plan: typeof D_PLAN !== 'undefined' ? D_PLAN : {},
    brandOf: p => bmap.get(String(p).toUpperCase()) || '', nameOf: (b, p) => { try { return (b && parentName(b, p, '')) || p; } catch (e) { return p; } } };
}

/* ---------- drawing ---------- */
const dscPick = () => DSC.brand || DPX.brand;
// The days on show: the real TREND, or the demo's own made-up days (ads/daypart-demo.js) — TREND is never written here.
const dscData = () => DSC.demoT || TREND;
function dscModelNow() {
  const today = sdToday(), brand = dscPick();
  const from = sdShift(today, -sdcDowOf(today) - 7 * DSC.weeks), to = sdShift(today, 6 - sdcDowOf(today));
  return dscModel({ T: dscData(), brand, metric: DSC.metric, weeks: DSC.weeks, today, events: dscEvents(from, to, brand, dscEventSrc()) });
}
function dscPaint() {
  const el = $('dpCal');
  if (!el || !$('paneDaypart') || $('paneDaypart').classList.contains('hide')) return;
  const brand = dscPick(), m = DSC.metric, today = sdToday();
  const seg = (attr, list, cur) => `<div class="seg" role="group">${list.map(([k, t]) => `<button class="segbtn${String(cur) === String(k) ? ' on' : ''}" type="button" ${attr}="${k}" aria-pressed="${String(cur) === String(k)}">${t}</button>`).join('')}</div>`;
  const head = '<div class="sta-thead"><div class="tt"><b>Sales calendar · Amazon</b><small>Daily Amazon sales by weekday: the day-level pattern next to the hourly one above.</small></div></div>'
    + `<div class="dsc-ctl"><div class="sta-fld"><span class="sta-lab">Brand</span>${seg('data-dscb', [['SP', 'Ridhi'], ['CPC', 'CPC'], ['ALL', 'Both']], brand)}</div>`
    + `<div class="sta-fld"><span class="sta-lab">Metric</span>${seg('data-dscm', DSC_METRICS, m)}</div>`
    + `<div class="sta-fld"><span class="sta-lab">Range</span>${seg('data-dscw', DSC_WEEKS.map(n => [n, n + ' weeks']), DSC.weeks)}</div>`
    + '<button type="button" class="ghost dsc-csv" data-dsccsv="1" title="Every day on show, with each figure, as a CSV">Export</button></div>';
  if (!DSC.ready && !DSC.demoT) { el.innerHTML = `<div class="card sta-tcard dsc-card">${head}<div class="sta-msg">Reading Amazon's daily sales…</div></div>`; return; }
  const M = dscModelNow();
  DSC.model = M;
  if (!M.last) {
    el.innerHTML = `<div class="card sta-tcard dsc-card">${head}<div class="sta-msg">No Amazon sales for ${dscBrandTxt(brand)} in Sellora yet: they come from the backend's nightly run (the Advertising Overview shows the same).${DSC.err ? ' ' + dpEsc(DSC.err) : ''}</div></div>`;
    return;
  }
  const max = M.max, sh = v => (v == null || !(max > 0) ? 0 : Math.max(0, Math.min(1, v / max)));
  if (!DSC.focus || !M.rows.some(r => r.days.some(x => x.d === DSC.focus))) DSC.focus = M.last;
  const th = `<tr><th class="dsc-wk" scope="col">Week of</th>${SDC_DOW.map((t, k) => `<th scope="col"><button type="button" class="dsc-dh${DSC.col === k ? ' on' : ''}" data-dscc="${k}" aria-pressed="${DSC.col === k}" title="Highlight every ${DSC_DOW_LONG[k]}">${t}</button></th>`).join('')}<th class="dsc-tot" scope="col">Week total</th></tr>`;
  const body = M.rows.map(r => `<tr><th scope="row" class="dsc-wk">${dscShort(r.start)}</th>` + r.days.map(x => {
    const first = x.d.slice(8, 10) === '01';
    const cls = ['dsc-c', x.future ? 'is-fut' : !x.x ? 'is-na' : 'is-v', x.x && !x.future && sh(x.v) > 0.55 ? 'is-hi' : '', x.today ? 'is-today' : '', first ? 'is-m1' : '', DSC.col === x.dow ? 'is-col' : '', DSC.sel === x.d ? 'on' : ''].filter(Boolean).join(' ');
    const tip = dscTipText(x, M, brand, m, today);
    return `<td class="${cls}"${x.x && !x.future ? ` style="--h:${sh(x.v).toFixed(3)}"` : ''} role="gridcell" tabindex="${x.d === DSC.focus ? 0 : -1}" data-dscd="${x.d}" aria-selected="${DSC.sel === x.d}" title="${dpEsc(tip)}" aria-label="${dpEsc(tip.split('\n').slice(0, 2).join(', '))}">`
      + `<span class="dsc-n">${+x.d.slice(8, 10)}</span>${first ? `<span class="dsc-mo">${DSC_MON[+x.d.slice(5, 7) - 1]}</span>` : ''}`
      + (x.future ? '' : `<span class="dsc-v">${x.x ? dscFmt(x.v, m, true) : 'no data'}</span>`)
      + (x.spike ? '<span class="dsc-star" aria-hidden="true">★</span>' : '') + (x.event ? '<span class="dsc-ev" aria-hidden="true"></span>' : '') + '</td>';
  }).join('') + `<td class="dsc-tot"><b>${dscFmt(r.tot, m, true)}</b>${r.chg != null ? `<small class="${(m === 'tacos' ? -r.chg : r.chg) >= 0 ? 'dsc-up' : 'dsc-dn'}">${r.chg >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(r.chg))}%</small>` : '<small class="sta-dash">—</small>'}</td></tr>`).join('');
  const avgRow = `<tr class="dsc-avg"><th scope="row" class="dsc-wk">Weekday average</th>${M.avg.map((v, k) => `<td class="${k === M.best ? 'is-best' : k === M.weak ? 'is-weak' : ''}${DSC.col === k ? ' is-col' : ''}">${dscFmt(v, m, true)}</td>`).join('')}<td class="dsc-tot"></td></tr>`;
  const sum = M.best >= 0 ? `Best day: ${SDC_DOW[M.best]} (avg ${dscFmt(M.avg[M.best], m)})${M.weak >= 0 ? ` · Weakest: ${SDC_DOW[M.weak]} (avg ${dscFmt(M.avg[M.weak], m)})` : ''}${M.share != null ? ` · Weekend share ${Math.round(M.share)}%` : ''}` : '';
  const link = M.weakLine ? `<p class="dsc-link"><button type="button" class="sta-linkbtn" data-dscgo="${M.weakLine.weak}">${dpEsc(dscWeakText(M.weakLine))}</button></p>` : '';
  const legend = `<div class="dsc-legend"><span class="dsc-scale">${M.steps.map(s => `<span class="dsc-step"><i style="--h:${s.t}"></i><small>${dscFmt(s.v, m, true)}</small></span>`).join('')}</span>`
    + '<span><i class="dsc-k is-na"></i>no data</span><span><i class="dsc-k is-today"></i>today</span><span><b class="dsc-star">★</b> spike (over 2× the usual weekday)</span><span><i class="dsc-k dsc-evk"></i>Deal Calendar event</span>'
    + '<span class="sta-dash">click a day or use the arrow keys</span></div>';
  const note = M.behind ? `<div class="sta-msg dsc-behind"><span class="sta-bad">Amazon sales end on ${dscShort(M.last)}: the nightly run hasn't brought newer days.</span></div>` : '';
  el.innerHTML = `<div class="card sta-tcard dsc-card">${head}${note}`
    + `<div class="dsc-wrap"><table class="dsc-cal" role="grid" aria-label="Sales calendar, ${dpEsc(DSC_METRICS.find(k => k[0] === m)[1])}, ${dscBrandTxt(brand)}"><thead>${th}</thead><tbody>${body}</tbody><tfoot>${avgRow}</tfoot></table></div>`
    + `<p class="dsc-sum">${dpEsc(sum)}</p>${link}${legend}${dscStripHtml(M, brand)}</div>`;
}
// The strip under the calendar: the day picked, per brand.
function dscStripHtml(M, brand) {
  const x = DSC.sel && M.rows.flatMap(r => r.days).find(y => y.d === DSC.sel);
  if (!x) return '<div class="dp-strip sta-msg dsc-strip">Pick a day to see it per brand.</div>';
  const line = (b, s) => (!s ? `<span><b>${dscBrandTxt(b)}</b> no data</span>`
    : `<span><b>${dscBrandTxt(b)}</b> ${sdcMoney(s.sales)} · ${SDC_NF.format(s.units)} units · ${SDC_NF.format(s.orders)} orders${s.units > 0 ? ` · avg price $${(s.sales / s.units).toFixed(2)}` : ''}`
      + `${s.spend != null ? ` · ad spend ${sdcMoney(s.spend)} · ad sales ${sdcMoney(s.adSales)} · TACoS ${s.sales > 0 ? (s.spend / s.sales * 100).toFixed(1) + '%' : '—'}` : ' · no ad figures'}</span>`);
  const per = ['SP', 'CPC'].map(b => line(b, x.future ? null : dscBrandDay(dscData(), b, x.d, dscSpan(dscData(), b))));
  return `<div class="dp-strip dsc-strip" role="status"><b>${dscDate(x.d)}</b>${per.join('')}${x.event ? `<span>Event: ${dpEsc(x.event.join('; '))}</span>` : ''}</div>`;
}
// Export: the days on show.
function dscCsv() {
  const M = DSC.model;
  if (!M) return;
  const brand = dscPick(), cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Date', 'Weekday', 'Brand', 'Sales $', 'Units', 'Orders', 'Ad spend $', 'Ad sales $', 'TACoS %', DSC_METRICS.find(k => k[0] === DSC.metric)[1], 'vs usual weekday %', 'No data', 'Spike', 'Event'].map(cell).join(',')];
  M.rows.forEach(r => r.days.forEach(x => {
    if (x.future) return;
    const s = x.x || {};
    lines.push([x.d, SDC_DOW[x.dow], dscBrandTxt(brand), x.x ? s.sales.toFixed(2) : '', x.x ? s.units : '', x.x ? s.orders : '', s.spend != null && x.x ? s.spend.toFixed(2) : '',
      s.adSales != null && x.x ? s.adSales.toFixed(2) : '', x.x ? (dscVal(s, 'tacos') == null ? '' : dscVal(s, 'tacos').toFixed(1)) : '', x.v == null ? '' : Math.round(x.v * 100) / 100,
      x.vs == null ? '' : Math.round(x.vs), x.x ? '' : 'no data', x.spike ? 'spike' : '', x.event ? x.event.join('; ') : ''].map(cell).join(','));
  }));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sales-calendar-amazon-${brand}-${DSC.metric}-${DSC.weeks}w-${sdToday()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// "How Sellora decides" for this section.
function dscLegendHtml() {
  return [
    ['Sales calendar · the data', 'Amazon\'s daily sales per brand as the Advertising Overview holds them (Firestore audit/trends): the backend\'s nightly caches of Amazon orders and ad figures per brand — the same the "data as of" bar reads — the last five days read live, and Amazon\'s own totals where Amazon has published them. Not the Sales page\'s figures, which add Shopify. Days are Amazon\'s marketplace day (US Pacific).'],
    ['Sales calendar · brands', 'Ridhi or CPC alone, or Both added together. A day counts for Both only when both brands have it.'],
    ['Sales calendar · "no data"', 'A day Sellora does not hold Amazon\'s sales for — before a brand\'s first or after its last day in the store, or a gap in it — is hatched grey and never read as zero. Ad sales, ad spend and TACoS (ad spend ÷ total Amazon sales) only inside the window the ad figures cover. When the newest days are missing the section says where the sales end.'],
    ['Sales calendar · weekday average and spikes', `Each weekday's average over the finished days with data in the range (today and the future left out; TACoS from the sums). Best weekday in green, weakest in amber; "vs usual Wednesday" is a day against that average. A spike (★) is a day above ${DSC_SPIKE}× its weekday's average. When the weakest weekday's Sales $ is under ${Math.round(DSC_WEAK * 100)}% of the best, a link opens that weekday's hours in the heatmap. Nothing here changes a bid.`],
    ['Sales calendar · events', 'Dots mark the Deal Calendar\'s named events (Prime Big Deal Days, Black Friday and Cyber Monday… with the dates typed there) and its planned deals for the brand (a deal whose parent Sellora cannot place under a brand shows under Both only). The calendar\'s colours: a day\'s share of the way from nothing to the biggest day on show, as on the Sales page.'],
  ];
}
// The weakest weekday's hours: the heatmap above, on that weekday (Mon = 0 there), the same hour as picked, else noon.
function dscGoHours(dow) {
  const d = (Number(dow) + 6) % 7;
  DPX.sel = { d, h: DPX.sel ? DPX.sel.h : 12 };
  renderDaypart();
  const card = document.querySelector('#paneDaypart .dp-heatcard') || $('dpMain');
  try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* */ }
  try { dpFocusSel(); } catch (e) { /* no heatmap without an hourly upload */ }
}

/* ---------- wiring ---------- */
(function dscWire() {
  const el = $('dpCal');
  if (!el || el.dataset.wired) return;
  el.dataset.wired = '1';
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-dscb],[data-dscm],[data-dscw],[data-dscc],[data-dscd],[data-dscgo],[data-dsccsv]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.dscb) DSC.brand = ds.dscb === DPX.brand ? '' : ds.dscb;
    else if (ds.dscm) DSC.metric = ds.dscm;
    else if (ds.dscw) DSC.weeks = Number(ds.dscw) || 13;
    else if (ds.dscc != null) DSC.col = DSC.col === Number(ds.dscc) ? -1 : Number(ds.dscc);
    else if (ds.dscd) { DSC.sel = ds.dscd; DSC.focus = ds.dscd; }
    else if (ds.dscgo != null) { dscGoHours(ds.dscgo); return; }
    else if (ds.dsccsv) { dscCsv(); return; }
    dscPaint();
    if (ds.dscd) { const c = el.querySelector(`[data-dscd="${ds.dscd}"]`); if (c) c.focus(); }
  });
  // Arrow keys move a day (left / right) or a week (up / down); Enter or Space opens the day in the strip.
  el.addEventListener('keydown', e => {
    const c = e.target.closest('[data-dscd]');
    if (!c) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) {
      e.preventDefault();
      const next = el.querySelector(`[data-dscd="${sdShift(c.dataset.dscd, step)}"]`);
      if (next) { c.tabIndex = -1; next.tabIndex = 0; next.focus(); DSC.focus = next.dataset.dscd; }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      DSC.sel = c.dataset.dscd;
      DSC.focus = c.dataset.dscd;
      dscPaint();
      const n = el.querySelector(`[data-dscd="${DSC.sel}"]`);
      if (n) n.focus();
    }
  });
})();
