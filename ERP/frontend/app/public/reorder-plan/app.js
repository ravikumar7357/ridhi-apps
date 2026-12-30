/* REORDER PLAN (live page, framed by the ERP: src/app/replenishment/reorder-plan.js). Made from the preview page by
 * mk-live.js on 26 Dec 2026; from here on THIS folder is the source. The ERP page hands the rows over (boot.js). */
const LS = window.RLS;
const $ = id => document.getElementById(id);
const D = k => RD[k].split('|');
const colors = D('colors'), subs = D('subs'), parents = D('parents'), sizes = D('sizes');
const ST = {L:'Listed', N:'Need Listing', M:'Use In Mix', E:'Etsy', P:'Need Picture'};
const ALL = [];
for (const b of ['SP','CPC']) for (const s of RD[b].split(';')) {
  const p = s.split('^'), n = i => +p[i] || 0;
  ALL.push({brand:b === 'SP' ? 'Ridhi' : 'CPC', sku:p[0], asin:p[1], parent:parents[+p[2]] || '', color:colors[+p[3]] || '', size:sizes[+p[4]] || '',
    sub:subs[+p[5]] || '', status:ST[p[6]] || '', cls:p[7] || 'C', erp:n(8), hist:p[9] === '1', l14:n(10), l30:n(11), l90:n(12),
    stock:n(13), wh:n(14), ful:n(15), msl:p[16] === '' ? null : n(16), aug:n(17), oct:n(18), nov:n(19), dec:n(20), jan:n(21), mar:n(22),
    inb:n(23), awdA:n(24), awdT:n(25), price:n(12) ? n(26) / n(12) : 0, ly:Array.from({length:12}, (_, i) => +((p[27] || '').split(',')[i]) || 0), awdDay:p[28] ? +p[28] : null, od:n(29), have:Math.max(0, n(13) - n(29))});   // have = Total Stock without shipments stuck past their date
}
const pic = sku => { const u = RD.IMGU && RD.IMGU[sku]; return u ? '<img class="th" loading="lazy" decoding="async" alt="" src="' + esc(u) + '">' : '<span class="th no"></span>'; };
/* The brand totals the target is shared by: worked out from the rows in hand (the preview carried them as fixed numbers). */
{ const T = RD.T, bk = {CPC:'CPC', Ridhi:'SP'}; T.l90 = {CPC:0, SP:0}; T.lyTot = {CPC:Array(12).fill(0), SP:Array(12).fill(0)}; T.noLy = {CPC:Array(12).fill(0), SP:Array(12).fill(0)};
  for (const r of ALL) { const b = bk[r.brand]; T.l90[b] += r.l90; for (let i = 0; i < 12; i++) { T.lyTot[b][i] += r.ly[i]; if (!r.ly[i]) T.noLy[b][i] += r.l90; } } }
const V17 = {}; Object.defineProperty(V17, 'late', {value:{}});
for (const s of RD.V.split(';')) { const p = s.split('^'); if (p[13]) V17.late[p[0]] = 1; V17[p[0]] = Array.from({length:12}, (_, i) => +p[i + 1] || 0); }
for (const r of ALL) { r.v17 = V17[r.sku] || null; r.vApr = !!r.v17 && !V17.late[r.sku]; r.india = r.prodPcs = r.inprod = 0; r.pack = 1; }
/* The v17 file gives the projected qty and nothing else (Ravi, 27 Dec). India stock and what is being made are the ERP's of
   now: SKU^India units^pieces in production^pieces per unit. The order book counts pieces and Amazon sells packs, so pieces are turned into
   units before they are taken off the requirement. Not read = no shortage is shown at all: with zeros it would ask for goods already there. */
const SUP = RD.sup != null;
if (SUP) { const L = {}; for (const s of RD.sup.split(';')) { const p = s.split('^'); L[p[0]] = p; }
  for (const r of ALL) { const p = L[r.sku] || []; r.india = +p[1] || 0; r.prodPcs = +p[2] || 0; r.pack = +p[3] || 1; r.inprod = Math.floor(r.prodPcs / r.pack); } }
const V_FIRST = 2026 * 12 + 11;                              // Dec '26, the first month of the v17 plan
/* "Projection from": mix = v17 till Apr '27, then LY x target x trend (the method of now) · v17 = v17 for every month · target · flat */
const isV = (r, m) => { const v = $('proj').value; return v === 'v17' || (v === 'mix' && r.vApr && m.key >= V_FIRST && m.key < V_FIRST + 5); };
/** v17's projection of one month. Its own SKU number; a month past Nov '27 = the same
 *  calendar month again. A SKU that is not in v17 gets v17's own rule for those: the last-90-day rate, less returns. Typed trends count from May. */
function v17of(r, m) {
  const k = m.key - V_FIRST, i = (k % 12 + 12) % 12, ty = k > 4 ? r.multM * r.mmM[m.ci] : 1, x = n => n.toFixed(2), own = ty !== 1 ? ' × your trend ' + x(ty) : '';
  if (r.v17) { const q = r.v17[i], dec = i === 0;                                                   // v17 Dec = 16 days (16-31 Dec)
    return {q:q * m.days / (dec ? 16 : m.full) * ty, t:'v17 plan ' + fmt(q) + (dec ? ' × ' + m.days + '/16 days' : m.days < m.full ? ' × ' + m.days + '/' + m.full + ' days' : '') + own}; }
  return {q:r.l90 / 90 * .9333 * m.days * ty, t:'not in v17: L90 ' + fmt(r.l90) + ' ÷ 90 × ' + m.days + ' days, less returns 6.7%' + own};
}
$('asof').textContent = RD.asOf;

const START = RD.today ? new Date(RD.today[0], RD.today[1], RD.today[2]) : new Date(2026, 11, 26), MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let MONTHS = [], sortK = 'req', sortDir = -1, shown = 100, PAR = false; const OPENP = new Set();
const num = id => Math.max(0, +$(id).value || 0);
const fmt = n => Math.round(n).toLocaleString('en-IN');
const z = n => n ? fmt(n) : '';

/* Month target qty of a brand. CPC = the file's figure. Ridhi = its own last-year sale of that month x the same growth the file gives CPC. */
function tgt(bk, m) { const T = RD.T, t = T.tg[m.key]; return !t ? 0 : bk === 'CPC' ? t[0] : T.lyTot.SP[m.ci] * t[0] / T.lyTot.CPC[m.ci]; }
const XD = {}; for (const s of (RD.X || '').split(';')) { const p = s.split('^'); XD[p[0]] = p; }
/** A SKU that was only being launched in the same 90 days last year (nearly all of that sale fell in the last 30 of them) and now sells 3 times as much or more:
 *  a launch is not a growth, so it says nothing about the trend (Ravi, 28 Dec: RTBXRU-327, 19 units then, got trend 2.03 on last-year months it was already selling in). */
const isLaunch = (w90, w30, l90) => w90 > 0 && w30 >= .9 * w90 && l90 >= 3 * w90;
for (const r of ALL) { const x = XD[r.sku] || []; r.td = +x[1] || 0; r.yd = +x[2] || 0; r.w90 = isLaunch(+x[3] || 0, +x[4] || 0, r.l90) ? 0 : +x[3] || 0; }
/* Trend multipliers: how a group's last 90 days compare with the same 90 days last year, against its brand's own growth.
   Worked out one after another (article, then colour on what article left, then size) so one SKU's growth is not counted three times. */
let NORM = {};
let MULT = {a:{}, c:{}, s:{}};
try { const m = JSON.parse(LS.getItem('reorder.mult')); if (m && m.a && m.c && m.s) MULT = m; } catch (e) {}
MULT.m = MULT.m || {a:{}, c:{}, s:{}};
const MS = {a:{}, c:{}, s:{}}, MN12 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MG = {a:{}, c:{}, s:{}}, MK = {a:r => r.sub, c:r => r.color, s:r => r.size};
function trend() {
  const R = {}; for (const r of ALL) if (r.w90 > 0) { const b = R[r.brand] = R[r.brand] || {o:0, w:0}; b.o += r.l90; b.w += r.w90; }
  for (const r of ALL) r.e = r.w90 > 0 ? r.w90 * R[r.brand].o / R[r.brand].w : 0;
  for (const d of ['a', 'c', 's']) { const g = MG[d] = {};
    for (const r of ALL) { const k = MK[d](r); if (!k) continue; const G = g[k] = g[k] || {n:0, l:0, o:0, e:0, w:0}; G.n++; G.l += r.l90; if (r.w90 > 0) { G.o += r.l90; G.e += r.e; G.w += r.w90; } }
    for (const k in g) { const G = g[k], raw = G.e > 0 ? G.o / G.e : 1; G.auto = Math.min(2, Math.max(.5, 1 + G.w / (G.w + 300) * (raw - 1))); }
    for (const r of ALL) if (r.e) r.e *= (g[MK[d](r)] || {auto:1}).auto; }
  const useA = !$('useM') || $('useM').checked;
  const NS = {}; NORM = {};
  for (const r of ALL) { let all = 1, man = 1, au = 1;
    for (const d of ['a', 'c', 's']) { const k = MK[d](r), mv = MULT[d][k]; if (mv != null) { all *= mv; man *= mv; } else if (useA && MG[d][k]) all *= MG[d][k].auto; if (useA && MG[d][k]) au *= MG[d][k].auto; }
    au = Math.min(2.5, Math.max(.4, au)); const s = NS[r.brand] = NS[r.brand] || {a:Array(12).fill(0), b:Array(12).fill(0)}; for (let i = 0; i < 12; i++) { s.a[i] += r.ly[i]; s.b[i] += r.ly[i] * au; }
    r.mult = Math.min(2.5, Math.max(.4, all)); r.multM = man; }
  /* Month-wise (season) index of a group: its share of last year's sale in each calendar month against the whole catalogue's share. 1.00 = like everything else, 1.30 = this group sells 30% better than usual in that month. */
  const all = Array(12).fill(0); for (const r of ALL) for (let i = 0; i < 12; i++) all[i] += r.ly[i];
  const allYr = all.reduce((x, y) => x + y, 0) || 1;
  for (const d of ['a', 'c', 's']) { const g = MS[d] = {};
    for (const r of ALL) { const k = MK[d](r); if (!k) continue; const G = g[k] = g[k] || {n:0, yr:0, m:Array(12).fill(0)}; G.n++; for (let i = 0; i < 12; i++) { G.m[i] += r.ly[i]; G.yr += r.ly[i]; } }
    for (const k in g) { const G = g[k], w = G.yr / (G.yr + 600); G.idx = G.m.map((x, i) => G.yr > 0 && all[i] > 0 ? Math.min(2, Math.max(.5, 1 + w * ((x / G.yr) / (all[i] / allYr) - 1))) : 1); } }
  for (const r of ALL) { r.mmM = Array(12).fill(1); r.mmA = Array(12).fill(1);
    for (const d of ['a', 'c', 's']) { const k = MK[d](r), mv = MULT.m[d][k], G = MS[d][k];
      for (let i = 0; i < 12; i++) { if (mv && mv[i] != null) r.mmM[i] *= mv[i]; else if (useA && G) r.mmA[i] *= G.idx[i]; } }
    for (let i = 0; i < 12; i++) r.mmA[i] = Math.min(2, Math.max(.5, r.mmA[i])); }
  { const s = {};      // keep the brand's month total: auto month index only moves sale between the new SKUs
    for (const r of ALL) { const b = s[r.brand] = s[r.brand] || {a:Array(12).fill(0), b:Array(12).fill(0)}; for (let i = 0; i < 12; i++) if (!r.ly[i]) { b.a[i] += r.l90; b.b[i] += r.l90 * r.mmA[i]; } }
    for (const r of ALL) { const b = s[r.brand]; for (let i = 0; i < 12; i++) if (b.b[i] > 0) r.mmA[i] *= b.a[i] / b.b[i]; } }
  for (const b in NS) NORM[b] = NS[b].a.map((x, i) => NS[b].b[i] > 0 ? x / NS[b].b[i] : 1);     // auto trend moves share between SKUs; the brand's month total stays the same
}
let HAND = {};
try { HAND = JSON.parse(LS.getItem('reorder.hand')) || {}; } catch (e) {}
const CAN = () => $('acc').value === 'edit';
/* LOCKED MONTHS (Ravi, 27 Dec): { month key: { q: { SKU: units for the full month }, at } }. A locked month keeps the projection each SKU had when
   it was locked: a new sale, trend, target, setting or typed number does not move it until it is unlocked. Same for everyone (saved in the ERP).
   A SKU that came later has no locked number, so it is calculated. */
const LOCK = RD.locks || {};
const lockQ = (r, m) => { const L = LOCK[m.key]; return L && !offM(r.sku, m.ci + 1) && L.q[r.sku] != null ? L.q[r.sku] * m.days / m.full : null; };
/* Hidden SKUs, same as the ERP's Replenishment: the ERP's own hidden list (RD.H) + what is hidden / unhidden here (kept in this browser). */
const HS_BASE = new Set((RD.H || '').split('|').filter(Boolean)); let HS_LOC = {}, SHOWH = false;
try { HS_LOC = JSON.parse(LS.getItem('reorder.hide')) || {}; } catch (e) {}
const skuKey = v => String(v == null ? '' : v).trim().toUpperCase();
/* HIDDEN FOR PART OF THE YEAR (Ravi, 28 Dec: Christmas SKUs). { SKU: 101206 } = sells Oct to Dec, back in this plan from Jun; the same every year. Outside
   "in plan from .. sells to" the SKU is hidden here; its projection is 0 in every month it does not sell, so the order is for the season only.
   Only this screen reads it, and it goes before the hidden list. */
let SCH = {}; try { SCH = JSON.parse(LS.getItem('reorder.hs')) || {}; } catch (e) {}
const schOf = s => { const v = SCH[skuKey(s)]; return v ? {f:Math.floor(v / 10000), t:Math.floor(v / 100) % 100, s:v % 100} : null; };
const inYear = (m, a, b) => a <= b ? m >= a && m <= b : m >= a || m <= b;       // months 1..12, Nov..Feb goes round the year
const offM = (s, mo) => { const c = schOf(s); return !!c && !inYear(mo, c.f, c.t); };
const isHid = s => { const k = skuKey(s), c = schOf(k); if (c) return !inYear(START.getMonth() + 1, c.s, c.t); return HS_LOC[k] != null ? !!HS_LOC[k] : HS_BASE.has(k); };
/** AWD as in the Replenishment tab: AWD Available counts from now (it is in the US already), AWD Transit from the month it lands
 *  (awdDay = days until then; not known = next month). -1 = lands after the plan, not counted. */
function awdIdx(r) {
  if (!(r.awdT > 0)) return -1;
  if (r.awdDay == null) return Math.min(1, MONTHS.length - 1);
  const a = new Date(START.getFullYear(), START.getMonth(), START.getDate() + r.awdDay), k = a.getFullYear() * 12 + a.getMonth();
  return k <= MONTHS[0].key ? 0 : MONTHS.findIndex(m => m.key === k);
}
/** What lands later, per month: the AWD transit, and each "Rec" of a coming month (they are inside Total Stock). As in the Replenishment tab.
 *  A Rec of a month after the plan is not counted. rec = [{i: month index, q: units}] of this SKU. */
const REC_K = ['aug', 'oct', 'nov', 'dec', 'jan', 'mar'];
function recOf(r) {
  return (RD.recL || []).slice(0, 6).map((l, j) => { const x = /^([A-Za-z]{3})[a-z]*\s*'?(\d{2})/.exec(l), mi = x ? MN.findIndex(n => n.toLowerCase() === x[1].toLowerCase()) : -1;
    return {i:mi < 0 ? 0 : MONTHS.findIndex(m => m.key === (2000 + +x[2]) * 12 + mi), q:r[REC_K[j]] || 0, l}; }).filter(o => o.q > 0 && o.i !== 0);
}
/** Month by month: what is there at the start and what has to be ordered. A shortage before something lands stays a need of that month (the later
 *  stock cannot serve it). SAFETY STOCK IS NOT IN IT (Ravi, 28 Dec: "safety stock just backup ke liye h, actual shortage par impact nahi"). */
function flow(p, stock, land) {
  const m = [], av = []; let cum = 0, prev = 0, have = stock, left = stock;
  p.forEach((q, i) => {
    have += land[i] || 0; left += land[i] || 0;
    av.push(Math.max(0, Math.round(left))); left = Math.max(0, left - q); cum += q;
    const need = Math.max(prev, Math.ceil(cum - have - 1e-9)); m.push(need - prev); prev = need;
  });
  return {m, av, req:prev};
}
/** Stock still there after `days` days of projected sale: what lands inside those days is in, what is sold cannot go below zero. */
function leftAfter(p, months, now, land, days) {
  let left = now, from = 0;
  months.forEach((m, i) => { if (from >= days) return; const part = Math.min(1, (days - from) / m.days); left = Math.max(0, left + (land[i] || 0) - p[i] * part); from += m.days; });
  return Math.max(0, Math.round(left));
}
/** Who covers each month's shortage: India stock first, then what is in production, the earliest month first. sm = nobody, still to produce. */
function useOf(m, india, prod) {
  const ui = [], up = [], sm = [];
  for (const q of m) { const a = Math.min(india, q), b = Math.min(prod, q - a); india -= a; prod -= b; ui.push(a); up.push(b); sm.push(q - a - b); }
  return {ui, up, sm};
}
/** Units short that no sea shipment can bring in time. In a month that ends before `sea` days nothing can land; up to the lead time only goods already
 *  in India can (they need the sea days alone); after that new production can, so nothing is counted. */
function seaLate(m, months, india, sea) {
  let ind = india; return months.reduce((t, x, i) => { if (!x.late) return t; const u = x.end <= sea ? 0 : Math.min(ind, m[i]); ind -= u; return t + m[i] - u; }, 0);
}
/** Projection against last year, over the months that had a sale last year (at most 12): [projected, last year]. */
function vsLy(p, months, ly) {
  let a = 0, b = 0; months.slice(0, 12).forEach((m, i) => { const q = ly[m.ci]; if (q > 0) { a += p[i]; b += q * m.days / m.full; } }); return [a, b];
}
const X2 = 1.8, X2MIN = 30;       // "double or nearly double"; below 30 projected units a ratio says nothing
function calc() {
  trend();
  const lt = num('prod') + num('sea'), plan = Math.min(24, Math.max(1, Math.round(num('plan')) || 10)), basis = $('basis').value, useT = $('proj').value !== 'flat';
  const safe = {A:num('sa'), B:num('sb'), C:num('sc')}, T = RD.T;
  $('lt').textContent = lt;
  MONTHS = [];                                   // the rest of this month, then `plan` full months
  for (let d = 1; d <= 900; d++) {
    const dt = new Date(START.getFullYear(), START.getMonth(), START.getDate() + d), key = dt.getFullYear() * 12 + dt.getMonth();
    let m = MONTHS[MONTHS.length - 1];
    if (!m || m.key !== key) {
      if (MONTHS.length === plan + 1) break;
      MONTHS.push(m = {key, ci:dt.getMonth(), label:MN[dt.getMonth()] + " '" + String(dt.getFullYear()).slice(2), end:0, days:0, full:new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate(), late:false});
    }
    m.end = d; m.days++; m.late = d <= lt;
  }
  const H = MONTHS[MONTHS.length - 1].end;
  $('till').textContent = MONTHS[MONTHS.length - 1].label + ' · ' + H + ' days';
  for (const r of ALL) {
    const a = r.l30 / 30, b = r.l90 / 90;
    r.day = basis === 'erp' || (basis === 'max' && r.hist) ? r.erp : basis === 'l30' ? a : basis === 'l90' ? b : Math.max(a, b);
    const hv = HAND[r.sku]; r.hand = !!hv;
    r.auto = MONTHS.map(m => {
      if (offM(r.sku, m.ci + 1)) return 0;                      // hidden for part of the year: no sale outside its season
      if (isV(r, m)) return v17of(r, m).q;
      const bk = r.brand === 'CPC' ? 'CPC' : 'SP', tq = useT ? tgt(bk, m) : 0;
      if (!tq) return r.day * m.days * r.multM * r.mmM[m.ci];
      const ly = r.ly[m.ci], w = ly > 0 ? ly / T.lyTot[bk][m.ci] : r.l90 / T.l90[bk];
      return tq * w / (1 + T.noLy[bk][m.ci] / T.l90[bk]) * m.days / m.full * (ly > 0 ? r.mult * NORM[r.brand][m.ci] : r.multM * r.mmA[m.ci]) * r.mmM[m.ci];
    });
    r.p = hv ? r.auto.map((q, i) => hv[MONTHS[i].key] != null ? hv[MONTHS[i].key] : q) : r.auto;
    if (MONTHS.some(m => LOCK[m.key])) r.p = r.p.map((q, i) => { const l = lockQ(r, MONTHS[i]); return l == null ? q : l; });
    const safety = r.p.reduce((x, y) => x + y, 0) / H * (safe[r.cls] || 0); r.safety = Math.round(safety);
    r.cover = r.have <= 0 ? 0 : r.day > 0 ? r.have / r.day : 9999;
    r.isNew = [11,0,1,2,3,4].every(i => !r.ly[i]);            // no sale Dec '25 .. May '26 = launched in the last 6 months
    r.fNoq = r.p.reduce((x, y) => x + y, 0) < 1; if (!r.price) r.price = r.brand === 'CPC' ? 42.9 : 36.05; r.fSlow = r.isNew && r.have >= 50 && r.cover > 180; r.fUp = r.l90 > 0 && r.l30 / 30 >= 1.3 * r.l90 / 90; r.fOos = r.ful <= 0 && (r.l90 > 0 || r.ly.some(Boolean));
    let c = 0; r.at = awdIdx(r); r.rec = recOf(r); r.now = Math.max(0, r.have - r.rec.reduce((t, o) => t + o.q, 0)) + r.awdA; r.land = MONTHS.map((m, i) => (i === r.at ? r.awdT : 0) + r.rec.reduce((t, o) => t + (o.i === i ? o.q : 0), 0));
    { const f = flow(r.p, r.now, r.land); r.m = f.m; r.av = f.av; r.req = f.req; }
    r.short = Math.max(0, r.req - r.india - r.inprod); Object.assign(r, useOf(r.m, r.india, r.inprod)); r.pcs = Math.round(r.short * r.pack);
    for (let i = 0; i < MONTHS.length; i++) { const m = MONTHS[i]; if (lt >= m.end) c += r.p[i]; else { c += r.p[i] * Math.max(0, lt - (m.end - m.days)) / m.days; break; } }
    r.risk = c > r.now + r.rec.reduce((t, o) => t + (o.i > 0 && MONTHS[o.i].end - MONTHS[o.i].days < lt ? o.q : 0), 0) + (r.at >= 0 && (r.awdDay == null || r.awdDay <= lt) ? r.awdT : 0);
    r.noSea = seaLate(r.m, MONTHS, r.india, num('sea'));
    r.excess = leftAfter(r.p, MONTHS, r.now, r.land, 180);
    { const [a, b] = vsLy(r.p, MONTHS, r.ly); r.x2p = a; r.x2l = b; r.xly = b > 0 ? a / b : 0; r.fX2 = r.xly >= X2 && a >= X2MIN; }
    r.gap = r.msl === null ? null : r.ful - r.msl;
  }
}
/* How one month's projected sale was made, in words, for the card shown over Total Required Qty. The same branches as calc();
   q = the result of the numbers named in the text (tests compare it with calc()'s own r.auto). */
function why(r, i) {
  const m = MONTHS[i], T = RD.T, useT = $('proj').value !== 'flat', part = m.days < m.full ? ' × ' + m.days + '/' + m.full + ' days' : '', x = n => n.toFixed(2);
  const mm = r.mmM[m.ci], own = mm !== 1 ? ' × your ' + MN[m.ci] + ' trend ' + x(mm) : '';
  if (isV(r, m)) return v17of(r, m);
  const bk = r.brand === 'CPC' ? 'CPC' : 'SP', tq = useT ? tgt(bk, m) : 0;
  if (!tq) return {q:r.day * m.days * r.multM * mm, t:'Sale Ave. ' + x(r.day) + ' × ' + m.days + ' days' + (r.multM !== 1 ? ' × your trend ' + x(r.multM) : '') + own};
  const left = 1 / (1 + T.noLy[bk][m.ci] / T.l90[bk]), ly = r.ly[m.ci];
  if (ly > 0) { const g = tq / T.lyTot[bk][m.ci] * left * NORM[r.brand][m.ci];
    return {q:ly * g * r.mult * mm * m.days / m.full, t:'LY ' + fmt(ly) + ' × growth ' + x(g) + ' × trend ' + x(r.mult) + own + part}; }
  const s = r.l90 / T.l90[bk] * left, tr = r.multM * r.mmA[m.ci];
  return {q:tq * s * tr * mm * m.days / m.full, t:'no LY sale: target ' + fmt(tq) + ' × L90 share ' + (s * 100).toFixed(2) + '%' + (Math.abs(tr - 1) > .005 ? ' × trend ' + x(tr) : '') + own + part};
}
function whyCard(r) {
  const tot = r.p.reduce((a, b) => a + b, 0), days = MONTHS[MONTHS.length - 1].end, sd = {A:num('sa'), B:num('sb'), C:num('sc')}[r.cls] || 0, hv = HAND[r.sku] || {};
  const inT = r.at >= 0 ? r.awdT : 0, inR = r.rec.reduce((t, o) => t + (o.i > 0 ? o.q : 0), 0), offR = r.rec.filter(o => o.i < 0), all = r.now + inR + inT,
    gap = Math.max(0, r.req - Math.max(0, Math.ceil(tot - all - 1e-9)));
  return '<h4>' + esc(r.sku) + ' · how ' + fmt(r.req) + ' was worked out</h4>' +
    '<p class="fx">' + fmt(tot) + ' <small>projected sale</small> − ' + fmt(all) + ' <small>stock' + (r.awdA + inT ? ' with AWD' : '') + '</small>' + (gap ? ' + ' + fmt(gap) + ' <small>short before the stock on the way lands</small>' : '') + ' = <b>' + fmt(r.req) + '</b>' + (r.req ? '' : ' <small>(stock covers it all)</small>') + '</p>' +
    '<table><thead><tr><th>Month</th><th>Projected sale</th><th class="h">How it was projected</th><th>Stock at start</th><th>To order</th></tr></thead><tbody>' +
    MONTHS.map((m, i) => '<tr><td>' + m.label + '</td><td><b>' + fmt(r.p[i]) + '</b></td><td class="h">' + (offM(r.sku, m.ci + 1) && hv[m.key] == null ? 'not sold in this month (hidden for part of the year)' : lockQ(r, m) != null ? '🔒 locked on ' + esc(LOCK[m.key].at || '') + ' (would be ' + fmt(hv[m.key] != null ? hv[m.key] : r.auto[i]) + ' now)' : hv[m.key] != null ? 'typed by hand (calculated ' + fmt(r.auto[i]) + ')' : why(r, i).t) + '</td><td>' + fmt(r.av[i]) + '</td><td>' + (r.m[i] ? fmt(r.m[i]) : '–') + '</td></tr>').join('') + '</tbody></table>' +
    '<dl><dt>Projected sale till ' + MONTHS[MONTHS.length - 1].label + '</dt><dd>' + fmt(tot) + '</dd>' +
    '<dt>− Total Stock <small>FBA + inbound</small></dt><dd>' + fmt(r.stock) + '</dd>' +
    (r.od ? '<dt>+ Overdue shipments <small>in Total Stock, but past their date and not received: not counted</small></dt><dd>' + fmt(r.stock - r.have) + '</dd>' : '') +
    r.rec.map(o => '<dt class="sb">' + (o.i > 0 ? 'of it ' + esc(o.l) + ' <small>counts from ' + MONTHS[o.i].label + '</small>' : '+ ' + esc(o.l) + ' <small>lands after the plan, not counted</small>') + '</dt><dd>' + fmt(o.q) + '</dd>').join('') +
    (r.awdA ? '<dt>− AWD Available <small>in the US now</small></dt><dd>' + fmt(r.awdA) + '</dd>' : '') +
    (r.awdT ? '<dt>− AWD Transit <small>' + (inT ? 'counts from ' + MONTHS[r.at].label + (r.awdDay == null ? ' (no arrival date)' : '') : 'lands after the plan, not counted') + '</small></dt><dd>' + fmt(inT) + '</dd>' : '') +
    (gap ? '<dt>+ Short before the stock on the way lands</dt><dd>' + fmt(gap) + '</dd>' : '') +
    '<dt class="r">= Total Required Qty' + (r.req ? '' : ' <small>stock covers it all</small>') + '</dt><dd class="r">' + fmt(r.req) + '</dd><dt>Safety stock <small>backup only, not added above · ' + (tot / days).toFixed(2) + ' a day × ' + sd + ' days (class ' + esc(r.cls) + ')</small></dt><dd>' + fmt(r.safety) + '</dd></dl><small>' + ($('proj').value === 'v17' ? 'v17 plan = the SKU’s own monthly level × its season × growth, less returns (worked out on 16 Dec)' : 'LY = sold in the same month last year · growth = the month target against last year · trend = article × colour × size') + ' · the last figure is rounded up</small>';
}
/* What the calculation really uses: v17 takes no auto trend, only one typed by hand */
const trd = r => $('proj').value === 'v17' ? r.multM : r.mult;
function cols() {
  const c = [
    {k:'sku', l:'SKU', t:1, g:'Product', x:r => r.sku, f:r => (HID.has('pic') ? '' : pic(r.sku)) + '<button type="button" class="cps" data-cps="' + esc(r.sku) + '" title="Click to copy">' + esc(r.sku) + '</button>' + (r.hand ? ' <span class="hd" title="Projection typed by hand">✎ hand</span>' : '') + (CAN() ? ' <button class="pen" data-sku="' + esc(r.sku) + '" title="Type projection">✎</button>' : '')}, {k:'brand', l:'Brand', t:1, f:r => '<span class="dot ' + r.brand + '"></span>' + r.brand}, {k:'asin', l:'ASIN', t:1}, {k:'parent', l:'Parent ASIN', t:1},
    {k:'color', l:'Color', t:1}, {k:'size', l:'Size', t:1}, {k:'sub', l:'Sub-Category', t:1}, {k:'status', l:'Status', t:1, f:r => r.status ? '<span class="chip s' + r.status[0] + '">' + r.status + '</span>' : ''},
  ];
  { const s = $('show').value, x = {nosea:{l:'Sea too late', n:'units · air only', v:r => r.noSea}, excess:{l:'Excess stock', n:'left after 6 months', v:r => r.excess},
      x2:{l:'× last year', n:'projection ÷ LY', ns:1, v:r => r.xly, x:r => r.xly ? Math.round(r.xly * 100) / 100 : '', f:r => r.xly ? r.xly.toFixed(1) + '×<span class="ly">' + fmt(r.x2p) + ' vs ' + fmt(r.x2l) + '</span>' : ''}}[s];
    if (x) c.splice(1, 0, {k:'cx', c:'cx', ...x}); }                    // the figure of the card that is on, beside the SKU
  /* Stock first, in the Replenishment tab's own order */
  c.push({k:'stock', g:'Stock', l:'Total Stock'}, {k:'wh', l:'Warehouse'}, {k:'ful', l:'Fulfillable'},
    {k:'msl', l:'MSL', v:r => r.msl === null ? -1 : r.msl, f:r => r.msl === null ? '' : fmt(r.msl), x:r => r.msl === null ? '' : r.msl},
    {k:'gap', l:'Fulfillable vs MSL', v:r => r.gap === null ? 1e9 : r.gap, f:r => r.gap === null ? '' : (r.gap > 0 ? '+' : '') + fmt(r.gap), x:r => r.gap === null ? '' : r.gap, cc:r => r.gap !== null && r.gap < 0 ? 'neg' : ''},
    ...(RD.recL || []).slice(0, 6).map((l, i) => ({k:REC_K[i], l:l, g:i ? undefined : 'Receipts'})),
    ...(ALL.some(r => r.od) ? [{k:'od', l:'Overdue', n:'past date · not counted', g:(RD.recL || []).length ? undefined : 'Receipts', cc:r => r.od ? 'neg' : ''}] : []),
    {k:'inb', l:'Inb-Recv', g:(RD.recL || []).length || ALL.some(r => r.od) ? undefined : 'Receipts'}, {k:'awdA', l:'AWD Available'}, {k:'awdT', l:'AWD Transit', f:r => r.awdT ? fmt(r.awdT) + (r.at >= 0 ? '<span class="ly">' + MONTHS[r.at].label + '</span>' : '') : '', x:r => r.awdT || ''});
  c.push(
    {k:'day', g:'Sales', l:'Sale Ave.', n:'higher of L30, L90 per day', f:r => r.day.toFixed(2) + (r.hist && $('basis').value !== 'l30' && $('basis').value !== 'l90' ? ' H' : ''), x:r => r.day.toFixed(2)},
    ...(RD.daily ? [{k:'td', l:'Today', n:RD.daily.t}, {k:'yd', l:'Yesterday', n:RD.daily.y}] : []), {k:'l14', l:'L14'}, {k:'l30', l:'L30'}, {k:'l90', l:'L90'}, {k:'mult', l:'Trend ×', n:$('proj').value === 'v17' ? 'typed only' : 'article × colour × size', v:trd, f:r => trd(r) === 1 ? '' : trd(r).toFixed(2), x:r => Math.round(trd(r) * 100) / 100, cc:r => trd(r) > 1.005 ? 'up' : trd(r) < .995 ? 'neg' : ''},
    {k:'req', g:'Required', l:'Total Required Qty', h:'Total Required', n:'month wise →', c:'grp qty', f:r => { const p = r.p.reduce((a, q) => a + q, 0); return fmt(r.req) + (p > 0 ? '<span class="ly pj">Proj ' + fmt(p) + '</span>' : '') + (r.req ? '' : '<span class="ly">' + (p > 0 ? 'stock is enough' : 'no projection') + '</span>'); }},
    {k:'safety', l:'Safety stock', n:'backup · not in required'},
  );
  MONTHS.forEach((m, i) => c.push({k:'m' + i, mon:1, l:m.label, n:[m.days < m.full ? m.days + ' days only' : '', m.late ? 'before sea arrival' : ''].filter(Boolean).join(' · '), c:'mon' + (i % 2 ? ' alt' : '') + (m.late ? ' late' : ''), v:r => r.m[i], x:r => r.m[i],
    f:r => monCell(r, m, i)}));
  if (SUP) {
  c.push({k:'india', l:'India Stock', n:'units · ERP, now'}, {k:'prodPcs', l:'In Production', h:'In Production pcs', n:'pcs · Amazon orders', f:r => r.prodPcs ? fmt(r.prodPcs) + (r.pack > 1 ? '<span class="ly">= ' + fmt(r.inprod) + ' units</span>' : '') : ''}, {k:'short', l:'Shortage Qty', n:'to produce · units', c:'shortc'}, {k:'pcs', l:'Produce pcs', n:'shortage × pack', c:'shortc'});
  MONTHS.forEach((m, i) => c.push({k:'x' + i, smon:1, l:m.label, n:i ? '' : 'shortage · month wise', c:'smon' + (i % 2 ? ' alt' : ''), v:r => r.sm[i], x:r => r.sm[i], f:r => r.sm[i] ? '<b>' + fmt(r.sm[i]) + '</b>' : ''}));
  }
  for (const x of c) { x.v = x.v || (r => r[x.k]); x.f = x.f || (x.t ? r => esc(r[x.k]) : r => z(x.v(r))); x.x = x.x || x.v; }
  let g = ''; for (const x of c) { g = x.g || g; x.g = g; }
  return c;
}
const HID = new Set();
try { (JSON.parse(LS.getItem('reorder.hid')) || []).forEach(k => HID.add(k)); } catch (e) {}
const HIDR = new Set();
try { (JSON.parse(LS.getItem('reorder.hidr')) || []).forEach(k => HIDR.add(k)); } catch (e) {}
let MORE = false; try { MORE = LS.getItem('reorder.more') === '1'; } catch (e) {}      // the rows under the total: closed until "More totals" is pressed
function setMore(on) { MORE = on; try { LS.setItem('reorder.more', on ? '1' : '0'); } catch (e) {} }
/* A month column is remembered by its month (h24324 = Jan '27), so the choice still fits when the first month moves on. */
const hkey = c => c.mon || c.smon ? (c.mon ? 'h' : 'x') + MONTHS[+c.k.slice(1)].key : c.k, hgrp = c => c.mon ? 'months' : c.smon ? 'smonths' : '';
const vis = () => cols().filter(c => !HID.has(hkey(c)) && !HID.has(hgrp(c)));
function markTop() { for (const b of ['Ridhi', 'CPC']) { const rs = ALL.filter(r => r.brand === b && !isHid(r.sku)).sort((x, y) => y.price * y.l90 - x.price * x.l90); const tot = rs.reduce((s, r) => s + r.price * r.l90, 0); let c = 0; for (const r of rs) { r.top = tot > 0 && c < tot * .6 && r.price * r.l90 > 0; c += r.price * r.l90; } } for (const r of ALL) if (isHid(r.sku)) r.top = false; }
/* Sub-categories: any number can be ticked (none ticked = all). The list offers only what the table holds now, under the other filters. */
const SUBS = new Set();
function showOk(r) {
  const s = $('show').value;
  return s === 'all' || (s === 'order' ? r.req > 0 : s === 'short' ? r.short > 0 : s === 'noreq' ? r.req === 0 : s === 'noq' ? r.fNoq : s === 'nosea' ? r.noSea > 0 : s === 'excess' ? r.excess > 0 : s === 'x2' ? r.fX2 : s === 'hand' ? r.hand : s === 'slow' ? r.fSlow : s === 'up' ? r.fUp : s === 'oos' ? r.fOos : r.gap !== null && r.gap < 0);
}
/** The rows under brand, hidden list and (unless noQ) the search box, before the sub-category and Show filters. */
function pool(noQ) {
  const b = $('brand').value, q = noQ ? '' : $('q').value.trim().toUpperCase();
  return ALL.filter(r => isHid(r.sku) === SHOWH && (b === 'all' || r.brand === (b === 'SP' ? 'Ridhi' : 'CPC')) && (!q || r.sku.toUpperCase().includes(q) || r.asin.includes(q)));
}
function subCount(noQ) { const n = {}; for (const r of pool(noQ)) if (r.sub && showOk(r)) n[r.sub] = (n[r.sub] || 0) + 1; return n; }
/** Brand, Show or the hidden list changed: a ticked sub-category with no SKU there is unticked, so the table never goes empty without a reason. */
function subPrune() { if (!SUBS.size) return; const n = subCount(true); for (const s of [...SUBS]) if (!n[s]) SUBS.delete(s); }
function subLabel() { $('subBtn').textContent = (SUBS.size === 0 ? 'All sub-categories' : SUBS.size === 1 ? [...SUBS][0] : SUBS.size + ' sub-categories') + ' ▾'; $('subBtn').title = [...SUBS].join(', '); }
function view() {
  markTop();
  subLabel();
  let rows = pool().filter(r => !SUBS.size || SUBS.has(r.sub));
  { const mk = n => n >= 10000 ? '$' + fmt(Math.round(n / 1000)) + 'k' : n >= 1000 ? '$' + (n / 1000).toFixed(1) + 'k' : '$' + fmt(Math.round(n));
    const line = (name, rs, cl) => { let air = 0, sea = 0, req = 0, ord = 0, risk = 0, msl = 0, tr = 0, tn = 0, to = 0, rev = 0; const cat = {A:[0,0], B:[0,0], C:[0,0], D:[0,0]};
      for (const r of rs) { req += r.req; ord += r.short; if (r.risk) risk++; if (r.gap !== null && r.gap < 0) msl++; MONTHS.forEach((m, i) => { if (m.late) air += r.m[i]; else sea += r.m[i]; });
        const c = cat[r.cls]; if (c) { c[1]++; if (!(r.ful > 0)) c[0]++; } const a = r.price * r.l90 / 3; rev += a; if (r.top) { tn++; tr += a; if (!(r.ful > 0)) to++; } }
      return '<tr class="' + (cl || '') + '"><td class="bn">' + name + '</td><td class="md">' + fmt(air) + '</td><td class="md">' + fmt(sea) + '</td><td class="md">' + fmt(req) + '</td><td class="md">' + (SUP ? fmt(ord) : '–') + '</td>' +
        ['A','B','C','D'].map(k => '<td class="ct">' + (cat[k][1] ? fmt(cat[k][0]) + '/' + fmt(cat[k][1]) : '–') + '</td>').join('') + '<td class="tp">' + (tn ? fmt(to) + '/' + fmt(tn) + '<small>' + mk(tr) + ' of ' + mk(rev) + '</small>' : '–') + '</td><td class="al">' + fmt(risk) + '</td><td class="al">' + fmt(msl) + '</td></tr>'; };
    const bs = ['Ridhi', 'CPC'].filter(x => rows.some(r => r.brand === x));
    $('kpiB').innerHTML = bs.map(x => line(x, rows.filter(r => r.brand === x))).join('') + line(bs.length > 1 ? 'Both' : 'Total', rows, 'all');
    $('kpiW').textContent = 'ERP data of ' + RD.asOf + ' · ' + fmt(rows.length) + ' SKUs' + (SHOWH ? ' (hidden list)' : '') + ' · lead time ' + $('lt').textContent + ' days · ' + $('proj').selectedOptions[0].text; }
  cards(rows);
  rows = rows.filter(showOk);
  const c = cols().find(x => x.k === sortK) || cols().find(x => x.k === 'req');
  rows.sort((x, y) => { const a = c.v(x), d = c.v(y); return (typeof a === 'string' ? a.localeCompare(d) : a - d) * sortDir || y.req - x.req; });
  return rows;
}
/** The four small buttons over the summary table: each counts the SKUs under the brand, search and sub-category filters. A click lists only those SKUs (it is the Show list set for you). */
function cards(rows) {
  const on = $('show').value, sm = (l, f) => l.reduce((t, r) => t + f(r), 0), has = f => rows.filter(f);
  const a = has(r => r.noSea > 0), b = has(r => r.fNoq), c = has(r => r.excess > 0), d = has(r => r.fX2), bs = b.filter(r => r.have + r.awdA > 0);
  const card = (k, cl, name, l, big, sub, tip) => '<button type="button" class="kc ' + cl + (on === k ? ' on' : '') + '" data-card="' + k + '" aria-pressed="' + (on === k) + '" title="' + esc(tip + '. ' + fmt(l.length) + ' SKUs, ' + big + ', ' + sub + (on === k ? '. Click again for all SKUs' : '. Click to list only these')) + '"><span>' + name + '</span><b>' + fmt(l.length) + '</b><i>' + big + '</i>' + (on === k ? '<span aria-hidden="true">✕</span>' : '') + '</button>';
  $('cards').innerHTML = card('nosea', 'k1', 'Short, sea too late', a, fmt(sm(a, r => r.noSea)) + ' units', 'only air can cover these',
      'Units short in the months a sea shipment cannot reach: nothing lands before ' + $('sea').value + ' days, India stock can after that, new production only after ' + $('lt').textContent + ' days')
    + card('noq', 'k2', 'No projection', b, bs.length ? fmt(bs.length) + ' have stock' : 'none has stock', fmt(sm(bs, r => r.have + r.awdA)) + ' units lying there', 'SKUs with no projected sale in any month of the plan')
    + card('excess', 'k3', 'Excess after 6 months', c, fmt(sm(c, r => r.excess)) + ' units', '$' + fmt(sm(c, r => r.excess * r.price)) + ' at sale price', 'Amazon stock (FBA, inbound, AWD) still unsold after the projected sale of the next 180 days. India stock is not in it')
    + card('x2', 'k4', 'Projection about 2× last year', d, fmt(sm(d, r => r.x2p)) + ' units', 'last year ' + fmt(sm(d, r => r.x2l)), 'Projected sale is ' + X2 + ' times last year or more, over the months that had a sale last year. SKUs under ' + X2MIN + ' projected units, or with no sale last year, are not counted');
}
function sums(rows) {
  const S = {req:0, m:MONTHS.map(() => 0), pq:MONTHS.map(() => 0), pa:MONTHS.map(() => 0), ly:MONTHS.map(() => 0), tg:MONTHS.map(m => ($('brand').value !== 'SP' ? tgt('CPC', m) : 0) + ($('brand').value !== 'CPC' ? tgt('SP', m) : 0))};
  for (const r of rows) { S.req += r.req; MONTHS.forEach((m, i) => { const q = r.p[i]; S.ly[i] += r.ly[m.ci]; S.m[i] += r.m[i]; S.pq[i] += q; S.pa[i] += q * r.price; }); }
  return S;
}
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
/** A month of one SKU in two lines: what covers the shortage | Short, then the stock | last year's sale and the projected one. The split is on hover. */
function monCell(r, m, i) {
  const s = r.m[i], cv = SUP && s ? [r.ui[i] ? 'India ' + fmt(r.ui[i]) : '', r.up[i] ? 'Prod ' + fmt(r.up[i]) : ''].filter(Boolean).join(' + ') : '';
  const tip = m.label + ' · last year ' + (r.ly[m.ci] ? fmt(r.ly[m.ci]) : 'no sale') + (s ? ' · short ' + fmt(s) + (SUP ? ': India stock ' + fmt(r.ui[i]) + ', In Production ' + fmt(r.up[i]) + ' (of ' + fmt(r.inprod) + ' units in all, earliest month first), still to be produced ' + fmt(r.sm[i]) : '') : '');
  return '<div class="g2" title="' + esc(tip) + '"><span class="cv">' + cv + '</span><span class="sh">' + (s ? 'Short <b>' + fmt(s) + '</b>' : '') + '</span><span class="sk ' + (r.av[i] <= 0 ? 'out' : r.av[i] < r.p[i] ? 'part' : 'ok') + '">Stk ' + fmt(r.av[i]) + '</span><span class="pr">' + lyOf(r.ly[m.ci]) + 'Proj ' + fmt(r.p[i]) + '</span></div>';
}
/** Last year's sale of the month, beside its projection. */
function lyOf(q) { return '<i>LY ' + (q ? fmt(q) : '–') + '</i>'; }
/** The same cell for a total: Short, last year and Proj. */
const monTot = (s, p, ly) => '<div class="g2 one"><span class="sh">' + (s ? 'Short <b>' + fmt(s) + '</b>' : '') + '</span><span class="pr">' + lyOf(ly) + 'Proj ' + fmt(p) + '</span></div>';
function lockBtn(m) {
  const L = LOCK[m.key]; if (!L && !CAN()) return '';
  const t = L ? 'Projection of ' + m.label + ' is locked' + (L.at ? ' since ' + L.at : '') + (CAN() ? '. Click to unlock' : '') : 'Lock the projection of ' + m.label + ' so that it does not change';
  return ' <button type="button" class="lk' + (L ? ' on' : '') + '" data-lock="' + m.key + '" title="' + esc(t) + '" aria-label="' + esc(t) + '"' + (CAN() ? '' : ' disabled') + '>' + (L ? '🔒' : '🔓') + '</button>';
}
/** Lock or unlock one month for every SKU of both brands, whatever the filters show. Drawn only after the ERP says it is saved. */
function lockMonth(key) {
  const i = MONTHS.findIndex(m => m.key === key), m = MONTHS[i]; if (!m || !CAN()) return;
  const on = !LOCK[key];
  if (!confirm(on ? 'Lock the projection of ' + m.label + ' for all SKUs?\n\n' + $('proj').selectedOptions[0].text + '\n\nThe numbers of now stay fixed for everyone, also when sales, trend, target or settings change. You can unlock it later.'
    : 'Unlock ' + m.label + '?\n\nIts projection will be calculated again from the sales, trend and target of today, so the numbers can change.')) return;
  let q = null;
  if (on) { q = {}; for (const r of ALL) if (!offM(r.sku, m.ci + 1)) q[r.sku] = Math.round(r.p[i] / m.days * m.full * 1000) / 1000; }
  LS.lock(key, q, L => { if (L) LOCK[key] = L; else delete LOCK[key]; draw(); });
}
function draw() {
  calc();
  const C = vis(), rows = view();
  $('head').innerHTML = C.map(c => '<th data-k="' + c.k + '" class="' + (c.t ? 't ' : '') + (c.c || '') + (c.k === sortK ? ' on' : '') + '"' + (c.n ? ' title="' + esc(c.n) + '"' : '') + '>' + esc(c.h || (c.smon ? 'To make ' : '') + c.l) +
    (c.mon ? lockBtn(MONTHS[+c.k.slice(1)]) : '') + '<span class="ar">' + (c.k === sortK ? (sortDir < 0 ? '↓' : '↑') : '⇅') + '</span></th>').join('');
  const S = sums(rows), usd = n => '$' + Math.round(n).toLocaleString('en-US'), tot = a => a.reduce((x, y) => x + y, 0);
  const line = (id, label, total, arr, f) => { $(id).innerHTML = C.map(c => c.k === 'sku' ? '<th class="t">' + label + '</th>' :
    '<th class="' + (c.c || '') + '">' + (c.k === 'req' ? f(total) : c.mon ? (arr[+c.k.slice(1)] ? f(arr[+c.k.slice(1)]) : '') : '') + '</th>').join(''); };
  $('s1').innerHTML = C.map(c => { if (c.k === 'sku') return '<th class="t" title="Sum of every SKU that passes the filters above, for each number column">Total · ' + fmt(rows.length) + ' SKUs <button type="button" class="mt" id="moreT" aria-expanded="' + MORE + '" title="Projected sale, last year sold and target of each month">' + (MORE ? 'Less ▴' : 'More totals ▾') + '</button></th>';
    if (c.mon) { const i = +c.k.slice(1); return '<th class="' + (c.c || '') + '">' + monTot(S.m[i], S.pq[i], S.ly[i]) + '</th>'; } if (c.t || c.ns || c.k === 'mult') return '<th class="' + (c.c || '') + '"></th>';
    let t = 0; for (const r of rows) t += +c.x(r) || 0;
    return '<th class="' + (c.c || '') + '">' + (t ? (c.k === 'day' ? t.toFixed(1) : (t > 0 && c.k === 'gap' ? '+' : '') + fmt(t)) : '') + '</th>'; }).join('');
  line('s2', 'Projected sale · qty', tot(S.pq), S.pq, fmt);
  line('s3', 'Projected sale · $', tot(S.pa), S.pa, usd);
  line('s4', 'Last year sold · qty', tot(S.ly), S.ly, fmt);
  line('s5', 'Target · qty (all SKUs)', tot(S.tg), S.tg, fmt);
  for (const id of ['s2','s3','s4','s5']) $(id).style.display = !MORE || HIDR.has(id) ? 'none' : '';
  const tr = (r, cl) => '<tr' + (cl ? ' class="' + cl + '"' : '') + '>' + C.map(c => '<td' + (c.k === 'req' ? ' data-why="' + esc(r.sku) + '"' : '') + ' class="' + (c.t ? 't ' : 'num ') + (c.c || '') + ' ' + (c.cc ? c.cc(r) : '') + '">' + c.f(r) + '</td>').join('') + '</tr>';
  const none = '<tr><td colspan="' + C.length + '" class="t dim">No SKU matches these filters.</td></tr>';
  let nShow = rows.length, what = ' SKUs';
  if (!PAR) $('rows').innerHTML = rows.slice(0, shown).map(r => tr(r)).join('') || none;
  else {    // parent wise: one row per Amazon parent ASIN = total of its child SKUs; click opens the children
    const G = new Map(); for (const r of rows) { const k = r.parent || ''; let g = G.get(k); if (!g) G.set(k, g = {k, rows:[]}); g.rows.push(r); }
    const sc = C.find(c => c.k === sortK) || cols().find(c => c.k === sortK), num = sc && !sc.t;
    const gs = [...G.values()]; for (const g of gs) { g.s = num ? g.rows.reduce((t, r) => t + (+sc.x(r) || 0), 0) : 0; const n = {}; let top = g.rows[0]; for (const r of g.rows) { n[r.sub] = (n[r.sub] || 0) + 1; if (r.l90 > top.l90) top = r; } g.sub = Object.keys(n).sort((x, y) => n[y] - n[x])[0] || ''; g.top = top; g.br = new Set(g.rows.map(r => r.brand)).size > 1 ? 'Both' : g.rows[0].brand; }
    gs.sort((x, y) => (!x.k) - (!y.k) || (num ? (x.s - y.s) * sortDir : x.k.localeCompare(y.k) * sortDir) || y.rows.length - x.rows.length);
    nShow = gs.length; what = ' parents (' + fmt(rows.length) + ' SKUs)';
    $('rows').innerHTML = gs.slice(0, shown).map(g => { const op = OPENP.has(g.k);
      return '<tr class="par" data-par="' + esc(g.k) + '">' + C.map(c => { if (c.k === 'sku') return '<td class="t"><span class="tw">' + (op ? '▾' : '▸') + '</span>' + (HID.has('pic') ? '' : pic(g.top.sku)) + (g.k ? esc(g.k) : 'No parent') + ' <small>· ' + fmt(g.rows.length) + ' SKU' + (g.rows.length > 1 ? 's' : '') + '</small></td>';
        if (c.k === 'brand') return '<td class="t">' + (g.br === 'Both' ? 'Both' : '<span class="dot ' + g.br + '"></span>' + g.br) + '</td>'; if (c.k === 'sub') return '<td class="t">' + esc(g.sub) + '</td>'; if (c.k === 'parent') return '<td class="t">' + esc(g.k) + '</td>';
        if (c.t || c.ns || c.k === 'mult') return '<td class="t"></td>';
        if (c.mon) { const i = +c.k.slice(1); return '<td class="num ' + (c.c || '') + '">' + monTot(g.rows.reduce((t, r) => t + r.m[i], 0), g.rows.reduce((t, r) => t + r.p[i], 0), g.rows.reduce((t, r) => t + (r.ly[MONTHS[i].ci] || 0), 0)) + '</td>'; }
        let t = 0; for (const r of g.rows) t += +c.x(r) || 0;
        return '<td' + (c.k === 'req' ? ' title="Total of its child SKUs. Click the row to open them, then hover a SKU to see how its qty was worked out"' : '') + ' class="num ' + (c.c || '') + (c.k === 'gap' && t < 0 ? ' neg' : '') + '">' + (t ? (c.k === 'day' ? t.toFixed(2) : (t > 0 && c.k === 'gap' ? '+' : '') + fmt(t)) : '') + '</td>'; }).join('') + '</tr>' + (op ? g.rows.map(r => tr(r, 'kid')).join('') : ''); }).join('') || none; }
  $('xlsx').lastChild.textContent = 'Export Excel · ' + fmt(rows.length);
  $('count').textContent = 'Showing ' + Math.min(shown, nShow) + ' of ' + fmt(nShow) + (SHOWH ? ' hidden' : '') + what + (PAR ? ' · click a parent to see its child SKUs' : '') + (SHOWH ? ' · they stay out of the plan, the tiles and the totals. Press "← All SKUs" to go back' : '');
  $('more').style.display = nShow > shown ? '' : 'none';
}
/* Hover (or tap) a Total Required Qty cell: how that number was worked out. */
/* Hover shows the card while the mouse is on the number. A click keeps it open (✕, Esc or a click elsewhere closes it). */
{ let wT = 0, wC = null, pin = false; const box = $('whyBox');
  const off = () => { clearTimeout(wT); wC = null; pin = false; box.classList.remove('pin'); box.hidden = true; };
  const show = td => { const r = ALL.find(q => q.sku === td.dataset.why); if (!r || !td.isConnected) return;
    box.innerHTML = whyCard(r); box.hidden = false;
    const a = td.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, W = document.documentElement.clientWidth, V = window.innerHeight;
    box.style.left = Math.max(8, a.right + 8 + w <= W ? a.right + 8 : a.left - 8 - w >= 0 ? a.left - 8 - w : W - w - 8) + 'px';
    box.style.top = Math.max(8, Math.min(a.top - 20, V - h - 8)) + 'px'; };
  $('rows').addEventListener('mouseover', e => { if (pin) return; const td = e.target.closest('td[data-why]'); if (td === wC) return; off(); if (td) { wC = td; wT = setTimeout(() => show(td), 150); } });
  $('rows').addEventListener('mouseleave', () => { if (!pin) off(); });
  document.addEventListener('click', e => {
    if (e.target.closest('#whyX')) return off();
    if (e.target.closest('#whyBox')) return;
    const td = e.target.closest('td[data-why]'), again = pin && td === wC;
    off(); if (!td || again) return;
    wC = td; pin = true; box.classList.add('pin'); show(td); box.insertAdjacentHTML('afterbegin', '<button id="whyX" type="button" aria-label="Close">✕</button>'); box.scrollTop = 0; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') off(); });
  window.addEventListener('scroll', () => { if (!pin) off(); }, true); }
$('head').addEventListener('click', e => {
  const lk = e.target.closest('[data-lock]'); if (lk) { lockMonth(+lk.dataset.lock); return; }
  const th = e.target.closest('th'); if (!th) return;
  const k = th.dataset.k, c = cols().find(x => x.k === k);
  if (k === sortK) sortDir = -sortDir; else { sortK = k; sortDir = c && c.t ? 1 : -1; }
  draw();
});
$('s1').addEventListener('click', e => { if (!e.target.closest('#moreT')) return; setMore(!MORE);
  if (MORE && ['s2','s3','s4','s5'].every(k => HIDR.has(k))) { HIDR.clear(); try { LS.setItem('reorder.hidr', '[]'); } catch (x) {} document.querySelectorAll('#rowList input').forEach(x => { x.checked = true; }); }
  draw(); $('moreT').focus(); });
$('cards').addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (!b) return; const k = b.dataset.card, off = $('show').value === k;
  $('show').value = off ? 'all' : k; sortK = off ? 'req' : k === 'noq' ? 'stock' : 'cx'; sortDir = -1; subPrune(); shown = 100; draw(); });
for (const id of ['brand','show']) $(id).addEventListener('input', subPrune);      // before the redraw below
for (const id of ['prod','sea','sa','sb','sc','plan','proj','basis','brand','show','q'])
  for (const ev of ['input','change']) $(id).addEventListener(ev, () => { shown = 100; draw(); });
/* A click on a SKU copies it. */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* refused: the old way */ }
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove(); return ok;
}
$('rows').addEventListener('click', async e => { const b = e.target.closest('.cps'); if (!b) return;
  const ok = await copyText(b.dataset.cps); b.dataset.said = ok ? 'Copied ✓' : 'Not copied'; clearTimeout(b.tm); b.tm = setTimeout(() => delete b.dataset.said, 1200); });
$('more').addEventListener('click', () => { shown += 100; draw(); });
/* Export: a real .xlsx of the SKUs that pass the filters (all of them, not only the 100 on screen), with the columns that are on, in the order shown.
   The file is written by the ERP page around this one (it has the writer the other screens use). */
$('xlsx').addEventListener('click', () => {
  const C = vis(), rows = view(), b = $('brand').value;
  if (!rows.length) return;
  const val = (c, r) => { const v = c.t ? r[c.k] : c.x(r); return c.t || v === '' || v == null ? (v == null ? '' : String(v)) : isFinite(+v) ? +v : String(v); };
  LS.xlsx({name:['reorder-plan', b === 'all' ? '' : b, SHOWH ? 'hidden' : ''].filter(Boolean).join('-').toLowerCase(),
    head:C.map(c => (c.mon ? 'Required ' : c.smon ? 'Shortage ' : '') + c.l), rows:rows.map(r => C.map(c => val(c, r)))});
});
draw();
if (!SUP) { $('supWarn').hidden = false; $('supWarn').textContent = 'India stock and In Production could not be read from the ERP' + (RD.supErr ? ' (' + RD.supErr + ')' : '') + ', so the Shortage and Produce columns are not shown. Total Required Qty is right. Press Reload to try again.'; }
$('dayNote').hidden = !RD.daily; if (RD.daily) $('dayNote').textContent = RD.daily.note;
(function menu() {
  const list = () => { const items = [['pic', 'Picture']], seen = new Set();
  for (const c of cols()) { const g = hgrp(c); if (g && !seen.has(g)) { seen.add(g); items.push([g, c.mon ? 'Required · all months' : 'Shortage · all months']); } items.push([hkey(c), g ? (c.mon ? 'Required ' : 'Shortage ') + c.l : c.l, g]); }
  $('colList').innerHTML = items.map(([k, l, g]) => '<label' + (g ? ' style="padding-left:24px"' : '') + '><input type="checkbox" id="c_' + k + '" data-k="' + k + '"' + (HID.has(k) || (g && HID.has(g)) ? '' : ' checked') + (k === 'sku' || (g && HID.has(g)) ? ' disabled' : '') + '>' + esc(l) + '</label>').join(''); return items; };
  const keep = () => { try { LS.setItem('reorder.hid', JSON.stringify([...HID])); } catch (x) {} list(); draw(); };
  list(); $('colBtn').addEventListener('click', list);
  $('colAll').addEventListener('click', () => { HID.clear(); keep(); });
  $('colNone').addEventListener('click', () => { for (const [k] of list()) if (k !== 'sku' && k !== 'months' && k !== 'smonths') HID.add(k); HID.delete('months'); HID.delete('smonths'); keep(); });
  $('colList').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? HID.delete(k) : HID.add(k);
    if (k === 'months' || k === 'smonths') for (const c of cols()) if (hgrp(c) === k) HID.delete(hkey(c));      // the group box shows or hides all its months
    const at = $('colMenu').scrollTop; keep(); $('colMenu').scrollTop = at; const same = $('c_' + k); if (same) same.focus(); });
  const RL = [['s2','Projected sale · qty'],['s3','Projected sale · $'],['s4','Last year sold · qty'],['s5','Target · qty']];
  $('rowList').innerHTML = RL.map(([k, l]) => '<label><input type="checkbox" id="r_' + k + '" data-k="' + k + '"' + (HIDR.has(k) ? '' : ' checked') + '>' + l + '</label>').join('');
  $('rowList').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; if (e.target.checked) { HIDR.delete(k); setMore(true); } else HIDR.add(k); try { LS.setItem('reorder.hidr', JSON.stringify([...HIDR])); } catch (x) {} draw(); });
  const subs = () => {
    const n = subCount(), f = $('subQ').value.trim().toLowerCase();
    const l = [...new Set([...Object.keys(n), ...SUBS])].filter(s => s.toLowerCase().includes(f)).sort((a, b) => a.localeCompare(b));
    $('subList').innerHTML = l.map(s => '<label><input type="checkbox" data-s="' + esc(s) + '"' + (SUBS.has(s) ? ' checked' : '') + '><span>' + esc(s) + '</span><span style="margin-left:auto">' + fmt(n[s] || 0) + '</span></label>').join('') || '<p>No sub-category here.</p>';
  };
  $('subBtn').addEventListener('click', () => { $('subQ').value = ''; subs(); });
  $('subQ').addEventListener('input', subs);
  $('subClr').addEventListener('click', () => { SUBS.clear(); subs(); shown = 100; draw(); });
  $('subList').addEventListener('change', e => { const s = e.target.dataset.s; if (!s) return; e.target.checked ? SUBS.add(s) : SUBS.delete(s); shown = 100; draw(); });
  const pairs = [['colBtn','colMenu'],['rowBtn','rowMenu'],['subBtn','subMenu']];
  const shut = except => pairs.forEach(([b, m]) => { if (m !== except) { $(m).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
  pairs.forEach(([b, m]) => $(b).addEventListener('click', () => { shut(m); $(m).hidden = !$(m).hidden; $(b).setAttribute('aria-expanded', !$(m).hidden); }));
  document.addEventListener('click', e => { if (!e.target.closest('.colwrap')) shut(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
})();

(function () {
  let cur = null;
  const saveH = () => { try { LS.setItem('reorder.hand', JSON.stringify(HAND)); } catch (e) {} };
  try { const a = LS.getItem('reorder.acc'); if (a) $('acc').value = a; } catch (e) {}
  $('acc').addEventListener('change', () => { try { LS.setItem('reorder.acc', $('acc').value); } catch (e) {} draw(); });
  /* Settings and Export Excel are on the ERP's own line above this page; it says which one was pressed. */
  window.addEventListener('message', e => { if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== 'rplan-do') return;
    const id = {settings:'setBtn', xlsx:'xlsx'}[e.data.what]; if (id) $(id).click(); if (id === 'setBtn') window.scrollTo(0, 0); });
  const sumShow = on => { $('sumBox').hidden = !on; $('sumBtn').setAttribute('aria-expanded', on); $('sumBtn').textContent = 'Brand summary ' + (on ? '▴' : '▾'); };
  try { sumShow(LS.getItem('reorder.sum') === '1'); } catch (e) {}
  $('sumBtn').addEventListener('click', () => { const on = $('sumBox').hidden; sumShow(on); try { LS.setItem('reorder.sum', on ? '1' : '0'); } catch (e) {} });
  $('setBtn').addEventListener('click', () => { const o = $('setBox').hidden; $('setBox').hidden = !o; $('setBtn').setAttribute('aria-expanded', o); });
  $('rows').addEventListener('click', e => { if (e.target.closest('.pen')) return; const p = e.target.closest('tr.par'); if (!p) return; const k = p.dataset.par; if (OPENP.has(k)) OPENP.delete(k); else OPENP.add(k); draw(); });
  $('parBtn').addEventListener('click', () => { PAR = !PAR; $('parBtn').textContent = PAR ? '← SKU wise' : 'Parent wise'; $('parBtn').classList.toggle('on', PAR); shown = 100; draw(); });
  $('rows').addEventListener('click', e => { const b = e.target.closest('.pen'); if (!b || !CAN()) return;
    cur = ALL.find(r => r.sku === b.dataset.sku); if (!cur) return; const hv = HAND[cur.sku] || {};
    $('edT').textContent = cur.sku + ' · projected sale';
    $('edB').innerHTML = MONTHS.map((m, i) => '<tr><td>' + m.label + (m.days < m.full ? ' (' + m.days + ' days)' : '') + '</td><td>' + (cur.ly[m.ci] || '–') + '</td><td>' + Math.round(cur.auto[i]) + '</td><td><input type="number" min="0" data-k="' + m.key + '" value="' + (hv[m.key] != null ? hv[m.key] : '') + '"' + (lockQ(cur, m) != null ? ' disabled title="Unlock the month to change it"> 🔒 ' + fmt(cur.p[i]) : '>') + '</td></tr>').join('');
    $('ed').hidden = false; });
  const close = () => { $('ed').hidden = true; cur = null; };
  $('edX').addEventListener('click', close);
  $('edC').addEventListener('click', () => { if (cur) { { const hv = HAND[cur.sku] || {}, o = {}; for (const m of MONTHS) if (LOCK[m.key] && hv[m.key] != null) o[m.key] = hv[m.key]; if (Object.keys(o).length) HAND[cur.sku] = o; else delete HAND[cur.sku]; } saveH(); } close(); calc(); draw(); });
  $('edS').addEventListener('click', () => { if (!cur) return; const o = {}; let n = 0;
    $('edB').querySelectorAll('input').forEach(x => { if (x.value !== '' && +x.value >= 0) { o[x.dataset.k] = +x.value; n++; } });
    if (n) HAND[cur.sku] = o; else delete HAND[cur.sku]; saveH(); close(); calc(); draw(); });
  let td = 'a';
  const saveM = () => { try { LS.setItem('reorder.mult', JSON.stringify(MULT)); } catch (e) {} };
  try { if (LS.getItem('reorder.useM') === '0') $('useM').checked = false; } catch (e) {}
  let tv = 'o';
  const tmDraw = () => { const q = $('tmQ').value.trim().toLowerCase(), nm = {a:'Article', c:'Colour', s:'Size'}[td], dis = CAN() ? '' : ' disabled';
    if (tv === 'o') { const g = MG[td]; $('tmM').hidden = true;
      $('tmP').textContent = "Auto × = how the group's last 90 days compare with the same 90 days last year, against its brand's own growth (1.00 = same as the brand). Type a Manual × to replace it; blank = auto. A SKU's Trend × = article × colour × size.";
      $('tmHd').innerHTML = '<tr><th>' + nm + '</th><th>SKUs</th><th>Last 90 days</th><th>Same 90 days LY</th><th>Auto ×</th><th>Manual ×</th></tr>';
      $('tmB').innerHTML = Object.keys(g).filter(k => (g[k].l > 0 || g[k].w > 0 || MULT[td][k] != null) && (!q || k.toLowerCase().includes(q))).sort((x, y) => g[y].l - g[x].l).map(k => { const G = g[k];
        return '<tr><td>' + esc(k) + '</td><td>' + G.n + '</td><td>' + fmt(G.l) + '</td><td>' + (G.w ? fmt(G.w) : '–') + '</td><td class="' + (G.auto > 1.005 ? 'up' : G.auto < .995 ? 'neg' : '') + '">' + G.auto.toFixed(2) + '</td><td><input type="number" step="0.05" min="0" data-k="' + esc(k) + '" value="' + (MULT[td][k] != null ? MULT[td][k] : '') + '"' + dis + '></td></tr>'; }).join('');
      return; }
    const g = MS[td], mm = MULT.m[td];
    $('tmM').hidden = tv !== 'p';
    if (tv === 'p') { const ci = +$('tmM').value, mn = MN12[ci];
      $('tmP').textContent = 'Pick the month first, then set the multiplier for that month. Auto × is the recommendation from last year (1.00 = sells like everything else in ' + mn + '; above 1 = a good month for this group). Good months come first (biggest sellers on top), weak months last. Type a Manual × to use your own number for ' + mn + '; empty = auto. The same numbers show in "All months".';
      $('tmHd').innerHTML = '<tr><th>' + nm + '</th><th>Sold in ' + mn + ' last year</th><th>Sold last 12 months</th><th>Auto × for ' + mn + '</th><th>Manual × for ' + mn + '</th></tr>';
      $('tmB').innerHTML = Object.keys(g).filter(k => (g[k].yr >= 100 || mm[k]) && (!q || k.toLowerCase().includes(q))).sort((x, y) => { const c = v => v >= 1.12 ? 0 : v <= .88 ? 2 : 1; return c(g[x].idx[ci]) - c(g[y].idx[ci]) || g[y].m[ci] - g[x].m[ci]; }).map(k => { const G = g[k], v = G.idx[ci], mv = (mm[k] || {})[ci];
        return '<tr><td>' + esc(k) + ' <small>· ' + G.n + ' SKUs</small></td><td>' + fmt(G.m[ci]) + '</td><td>' + fmt(G.yr) + '</td><td class="' + (v >= 1.12 ? 'up' : v <= .88 ? 'neg' : '') + '">' + v.toFixed(2) + (v >= 1.12 ? ' · good month' : v <= .88 ? ' · weak month' : '') + '</td><td class="' + (mv != null ? 'mi set' : '') + '"><input type="number" step="0.05" min="0" data-k="' + esc(k) + '" data-i="' + ci + '" value="' + (mv != null ? mv : '') + '"' + dis + '></td></tr>'; }).join('');
      return; }
    $('tmP').textContent = "Month wise: the grey number in each box is the auto recommendation (1.00 = sells like everything else that month; green = a good month for this group, red = a weak month), taken from last year's month-wise sale. Type your own number in a box to set that month; empty = auto. Auto is used for new SKUs that have no sale of their own in that month last year (older SKUs already carry their own season); a typed number applies to every SKU of the group. Dec to Apr of SKUs in the v17 plan are not changed. With “v17, all months” no auto value is used: only typed numbers count, from May '27.";
    $('tmHd').innerHTML = '<tr><th>' + nm + '</th><th>Sold last 12 months</th><th>Best months (auto)</th>' + MN12.map(x => '<th>' + x + '</th>').join('') + '</tr>';
    $('tmB').innerHTML = Object.keys(g).filter(k => (g[k].yr >= 100 || mm[k]) && (!q || k.toLowerCase().includes(q))).sort((x, y) => g[y].yr - g[x].yr).map(k => { const G = g[k], mv = mm[k] || {};
      const best = G.idx.map((v, i) => [v, i]).filter(x => x[0] >= 1.12).sort((x, y) => y[0] - x[0]).slice(0, 3).sort((x, y) => x[1] - y[1]).map(x => MN12[x[1]]).join(', ');
      return '<tr><td>' + esc(k) + ' <small>· ' + G.n + ' SKUs</small></td><td>' + fmt(G.yr) + '</td><td style="text-align:left">' + (best || '–') + '</td>' + G.idx.map((v, i) => '<td class="mi ' + (mv[i] != null ? 'set' : v >= 1.12 ? 'gd' : v <= .88 ? 'bd' : '') + '"><input type="number" step="0.05" min="0" data-k="' + esc(k) + '" data-i="' + i + '" placeholder="' + v.toFixed(2) + '" value="' + (mv[i] != null ? mv[i] : '') + '"' + dis + '></td>').join('') + '</tr>'; }).join(''); };
  /* ---- hidden SKUs ---- */
  const hsKeys = () => { const s = new Set(HS_BASE); for (const k in HS_LOC) { if (HS_LOC[k]) s.add(k); else s.delete(k); } return [...s].sort(); };
  const hsSave = () => { try { LS.setItem('reorder.hide', JSON.stringify(HS_LOC)); } catch (e) {} };
  /* hidden for part of the year */
  const mSel = (id, v) => { $(id).innerHTML = MN12.map((x, i) => '<option value="' + (i + 1) + '">' + x + '</option>').join(''); $(id).value = v; };
  const back = () => { $('hmV').value = (+$('hmF').value - 1 - Math.ceil((num('prod') + num('sea')) / 30) + 24) % 12 + 1; };      // lead time before the first month of sale
  const schDo = () => { const y = document.querySelector('#hm input[name=hmK]:checked').value === 'y'; $('hmS').hidden = !y; $('hmA').textContent = y ? 'Save schedule' : 'Hide';
    const f = +$('hmF').value, t = +$('hmT').value, v = +$('hmV').value; $('hmSx').textContent = 'In this plan from 1 ' + MN12[v - 1] + ', projected for ' + MN12[f - 1] + (f === t ? '' : ' to ' + MN12[t - 1]) + ' only, hidden again from 1 ' + MN12[t % 12] + '. The same every year.'; };
  mSel('hmF', 10); mSel('hmT', 12); mSel('hmV', 6); back(); schDo();
  $('hmF').addEventListener('change', back); $('hm').addEventListener('change', schDo);
  const schSave = () => { try { LS.setItem('reorder.hs', JSON.stringify(SCH)); } catch (e) {} };
  const hsSet = (k, on) => { if (on) HS_BASE.add(k); else HS_BASE.delete(k); LS.hide(k, on); };
  $('hmR').style.display = 'none';
  const hsList = () => { const q = skuKey($('hmQ').value), can = CAN(), sk = Object.keys(SCH).sort(), keys = hsKeys().filter(k => !SCH[k]), f = keys.filter(k => !q || k.includes(q));
    $('hmN').textContent = '· ' + fmt(keys.length) + ' always' + (sk.length ? ' · ' + fmt(sk.length) + ' for part of the year' : ''); $('hmA').disabled = $('hmR').disabled = $('hmP').disabled = !can;
    $('hmL').innerHTML = sk.filter(k => !q || k.includes(q)).map(k => { const c = schOf(k); return '<div class="hr"><span>' + esc(k) + ' <small>· sells ' + MN12[c.f - 1] + (c.f === c.t ? '' : '–' + MN12[c.t - 1]) + ' · in plan from ' + MN12[c.s - 1] + ' · ' + (isHid(k) ? 'hidden now' : 'in the plan now') + '</small></span><button type="button" data-us="' + esc(k) + '"' + (can ? '' : ' disabled') + '>Remove schedule</button></div>'; }).join('') + f.slice(0, 400).map(k => '<div class="hr"><span>' + esc(k) + (HS_LOC[k] ? ' <small>· added here</small>' : '') + '</span><button type="button" data-u="' + esc(k) + '"' + (can ? '' : ' disabled') + '>Unhide</button></div>').join('') + (f.length > 400 ? '<div class="hr"><small>' + fmt(f.length - 400) + ' more · search to find one</small></div>' : ''); if (!$('hmL').innerHTML) $('hmL').innerHTML = '<div class="hr"><small>Nothing hidden.</small></div>'; };
  $('hsBtn').addEventListener('click', () => { SHOWH = !SHOWH; $('hsBtn').textContent = SHOWH ? '← All SKUs' : 'Hidden SKUs'; $('hsBtn').classList.toggle('on', SHOWH); subPrune(); shown = 100; draw(); });
  $('hsEdit').addEventListener('click', () => { $('hmP').value = ''; $('hmQ').value = ''; $('hmMsg').textContent = CAN() ? '' : 'View only: you can see the list but not change it.'; hsList(); $('hm').hidden = false; });
  $('hmQ').addEventListener('input', hsList);
  $('hmL').addEventListener('click', e => { const s = e.target.dataset.us;
    if (s != null && CAN()) { delete SCH[s]; schSave(); $('hmMsg').textContent = s + ': schedule removed' + (isHid(s) ? '. It is still in the hidden list' : '. It is in the plan all year'); hsList(); return; }
    const k = e.target.dataset.u; if (k == null || !CAN()) return; hsSet(k, false); hsSave(); $('hmMsg').textContent = 'Unhid ' + k; hsList(); });
  $('hmA').addEventListener('click', () => { if (!CAN()) return; const raw = $('hmP').value.split(/[\n,;\t]+/).map(skuKey).filter(Boolean);
    if (!raw.length) { $('hmMsg').textContent = 'Nothing pasted.'; return; }
    if (!$('hmS').hidden) { const u = [...new Set(raw)], c = +$('hmF').value * 10000 + +$('hmT').value * 100 + +$('hmV').value, kn = new Set(ALL.map(r => skuKey(r.sku))), no = u.filter(k => !kn.has(k));
      if (!inYear(+$('hmF').value, +$('hmV').value, +$('hmT').value)) { $('hmMsg').textContent = '“In this plan from” has to come before the first month of sale.'; return; }
      const good = u.filter(k => kn.has(k)); good.forEach(k => { SCH[k] = c; }); if (good.length) schSave(); $('hmP').value = no.join('\n');
      $('hmMsg').textContent = 'Schedule saved for ' + good.length + ' SKUs' + (no.length ? ' · ' + no.length + ' not a SKU of this plan, left in the box' : ''); hsList(); return; }
    { let n = 0; for (const k of raw) if (SCH[k]) { delete SCH[k]; n++; } if (n) schSave(); }        // hidden always takes the place of a schedule
    const uniq = [...new Set(raw)], fresh = uniq.filter(k => !isHid(k)), dupes = raw.length - uniq.length;
    if (!fresh.length) { $('hmMsg').textContent = 'All of those are already hidden.'; return; }
    fresh.forEach(k => hsSet(k, true)); hsSave(); $('hmP').value = '';
    const known = new Set(ALL.map(r => skuKey(r.sku))), unk = fresh.filter(k => !known.has(k)).length;
    $('hmMsg').textContent = 'Hid ' + fresh.length + (dupes ? ' · ' + dupes + ' repeated in the paste' : '') + (uniq.length - fresh.length ? ' · ' + (uniq.length - fresh.length) + ' already hidden' : '') + (unk ? ' · ' + unk + ' not a SKU of this plan' : ''); hsList(); });
  $('hmR').addEventListener('click', () => { if (!CAN()) return; HS_LOC = {}; hsSave(); $('hmMsg').textContent = 'Back to the ERP list.'; hsList(); });
  $('hmX').addEventListener('click', () => { $('hm').hidden = true; draw(); });
  $('tmBtn').addEventListener('click', () => { $('tm').hidden = false; tmDraw(); });
  document.querySelectorAll('#tm .tab').forEach(b => b.addEventListener('click', () => { const v = b.dataset.v; if (v) tv = v; else td = b.dataset.d; document.querySelectorAll('#tm .tab').forEach(x => { if (!!x.dataset.v === !!v) x.classList.toggle('on', x === b); }); tmDraw(); }));
  $('tmQ').addEventListener('input', tmDraw);
  { const now = START.getMonth(), yr = START.getFullYear(); $('tmM').innerHTML = MN12.map((x, i) => { const k = (i + now + 1) % 12; return '<option value="' + k + '">' + MN12[k] + " '" + String(yr + (now + 1 + i > 11 ? 1 : 0)).slice(2) + '</option>'; }).join(''); }
  $('tmM').addEventListener('change', tmDraw);
  $('tmB').addEventListener('change', e => { const k = e.target.dataset.k, i = e.target.dataset.i, ok = e.target.value !== '' && +e.target.value > 0; if (k == null || !CAN()) return;
    if (i == null) { if (ok) MULT[td][k] = +e.target.value; else delete MULT[td][k]; }
    else { const o = MULT.m[td][k] = MULT.m[td][k] || {}; if (ok) o[i] = +e.target.value; else delete o[i]; if (!Object.keys(o).length) delete MULT.m[td][k]; e.target.parentNode.classList.toggle('set', ok); }
    saveM(); });
  $('useM').addEventListener('change', () => { try { LS.setItem('reorder.useM', $('useM').checked ? '1' : '0'); } catch (e) {} });
  $('tmC').addEventListener('click', () => { if (!CAN()) return; MULT = {a:{}, c:{}, s:{}, m:{a:{}, c:{}, s:{}}}; saveM(); tmDraw(); });
  $('tmX').addEventListener('click', () => { $('tm').hidden = true; calc(); draw(); });
  calc(); draw();
})();
