/* ================= ADVERTISING · DAYPARTING · DEMO DATA (1 Dec 2026) =================
 * "Demo data" in the Dayparting bar shows the whole page — the hourly heatmap, the schedule, the proposal, the Sales calendar —
 * on made-up figures, for a look without an upload. "Back to real data" puts the real ones back exactly as they were.
 * SAFE BY CONSTRUCTION, while it is on (DPX.demo):
 *   - the demo hours and schedules live in this page's memory only: dpSaveHourly / dpSaveSched write neither Firestore nor this
 *     browser (daypart.js checks DPX.demo), and the real ones are kept aside untouched (DPX.realData) and put back on leaving;
 *   - uploading, Apply to Amazon, Send to review (the shared review list), Undo: refused, saying so — nothing reaches Amazon,
 *     PPC History or anybody else;
 *   - the Sales calendar reads its own made-up days (DSC.demoT, DSC.demoEv): the real TREND — which the Overview saves back to
 *     Firestore — and the Deal Calendar's stores are never written to.
 * Never remembered: a reload, or leaving the page, starts on real data. The figures are seeded, so they are the same each time,
 * and every campaign is named "Demo · …" with an id starting DEMO-.
 * Main functions: dpDemoSet, dpDemoHourly, dpDemoTrend. */

// A small seeded random (the same figures every time).
const dpDemoRnd = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// 30 days of hours ending the day before `today` (Amazon's day), two campaigns per brand: nights weak, weekend evenings strong.
function dpDemoHourly(today) {
  const out = {};
  [['SP', 7, [['Demo · Tablecloths · Broad', 'DEMO-SP-1'], ['Demo · Napkins · Auto', 'DEMO-SP-2']]],
    ['CPC', 19, [['Demo · Block Print Runners · Exact', 'DEMO-CPC-1'], ['Demo · Pillow Covers · Auto', 'DEMO-CPC-2']]]].forEach(([b, seed, camps]) => {
    const rnd = dpDemoRnd(seed), rows = [];
    for (let i = 30; i >= 1; i--) {
      const d = sdShift(today, -i), w = dpWeekday(d);
      for (let h = 0; h < 24; h++) {
        camps.forEach(([cn, cid], k) => {
          const base = h < 6 ? 0.4 : h < 17 ? 1 : 1.5;
          const c = Math.round((6 + rnd() * 8) * base * (k ? 0.6 : 1) * (b === 'CPC' ? 0.7 : 1));
          const sp = Math.round(c * (0.55 + rnd() * 0.2) * 100) / 100;
          const conv = h >= 1 && h <= 4 ? 0.01 : (w >= 5 && h >= 18 && h <= 21) ? 0.2 : 0.09;
          const o = Math.round(c * conv + (rnd() < 0.3 && h > 6 ? 1 : 0));
          rows.push({ d, h, cid, cn, i: c * 35, c, sp, s: Math.round(o * (28 + rnd() * 6) * 100) / 100, o, u: o });
        });
      }
    }
    out[b] = { key: b, brand: b, uploadedAt: Date.now(), of: 1, trail: [], meta: { file: 'demo data', demo: true }, rows };
  });
  return out;
}
// A year of Amazon days per brand (TREND's shape), ending the day before `today`: a weekday rhythm, a six-day gap of no data,
// Black Friday / Cyber Monday high, one spike; ad figures for the last 95 days.
function dpDemoTrend(today) {
  const d = { SP: {}, CPC: {} }, rnd = dpDemoRnd(11), end = sdShift(today, -1), from = sdShift(end, -364), adFrom = sdShift(end, -94);
  const gapA = sdShift(end, -48), gapZ = sdShift(end, -43), spike = sdShift(end, -27);
  for (let day = from; day <= end; day = sdShift(day, 1)) {
    if (day >= gapA && day <= gapZ) continue;
    const w = new Date(day + 'T00:00:00Z').getUTCDay(), base = [1.35, 1.05, 1, 1, 0.62, 0.95, 1.2][w];
    const md = day.slice(5), bf = md >= '11-27' && md <= '11-30' ? 2.6 : 1;
    const s = Math.round(9000 * base * bf * (day === spike ? 2.8 : 1) * (0.85 + rnd() * 0.3)), u = Math.round(s / 31);
    const c = Math.round(3200 * base * bf * (0.85 + rnd() * 0.3)), cu = Math.round(c / 28);
    const ad = day >= adFrom;
    d.SP[day] = [s, u, Math.round(u * 0.92), ad ? 50000 : 0, ad ? 900 : 0, ad ? Math.round(s * 0.11) : 0, ad ? Math.round(u * 0.3) : 0, ad ? Math.round(s * 0.34) : 0];
    d.CPC[day] = [c, cu, Math.round(cu * 0.95), ad ? 14000 : 0, ad ? 300 : 0, ad ? Math.round(c * 0.13) : 0, ad ? 8 : 0, ad ? Math.round(c * 0.3) : 0];
  }
  return { d, at: end + ' 06:00', adAt: '', adFrom, adTo: end, pending: [], adDone: {} };
}
// The demo's events: Black Friday and Cyber Monday of the year on show, and a made-up mid-sale two months back.
function dpDemoEvents(today) {
  const y = +today.slice(0, 4), bf = `${today.slice(5) >= '11-27' ? y : y - 1}`;
  return { [`Black Friday and Cyber Monday (demo)`]: { start: `${bf}-11-27`, end: `${bf}-11-30` }, 'Demo mid-season sale': { start: sdShift(today, -63), end: sdShift(today, -62) } };
}
// Demo on: the real hours and schedules set aside (loaded first, so nothing lands on top of the demo later), the made-up ones
// in; off: the real ones back, the demo forgotten.
async function dpDemoSet(on) {
  if (!!DPX.demo === !!on) return;
  DPX.autoPrev = false;
  if (on) {
    if (!DPX.loaded) { try { await dpLoad(); } catch (e) { /* the demo needs none of it */ } }
    const today = sdToday();
    DPX.realData = { hourly: DPX.hourly, sched: DPX.sched, brand: DPX.brand };
    DPX.hourly = dpDemoHourly(today);
    DPX.sched = {};
    DPX.demo = true;
    DSC.demoT = dpDemoTrend(today);
    DSC.demoEv = dpDemoEvents(today);
  } else {
    const R = DPX.realData || { hourly: {}, sched: {}, brand: DPX.brand };
    DPX.hourly = R.hourly;
    DPX.sched = R.sched;
    DPX.brand = R.brand;
    DPX.realData = null;
    DPX.demo = false;
    DSC.demoT = null;
    DSC.demoEv = null;
  }
  DPX.draft = null;
  DPX.sel = null;
  DPX.prop = null;
  DPX.msg = '';
  DPX.demoMsg = '';
  DSC.sel = '';
  renderDaypart();
}
// Refused while the demo is on: the words the page shows (and returns, for the callers that print it).
function dpDemoRefuse(what) {
  DPX.demoMsg = `${what} is off while the demo is on.`;
  return DPX.demoMsg;
}
