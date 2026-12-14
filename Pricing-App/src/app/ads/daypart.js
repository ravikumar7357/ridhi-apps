/* ================= ADS · DAYPARTING: the hour of the week, from the hourly report a person uploads =================
 * Screen: Dayparting (tab 'daypart', pane paneDaypart; core/nav.js calls ensureDaypart). The same right as Search Term
 * Analysis (TAB_INHERIT daypart: 'st'). 1 Dec 2026.
 *
 * Layout, top to bottom (the look of Search Term Analysis / N-Gram):
 *   the "Data as of" bar (ads/ads-numbers.js) and the hourly data's own line (its last day, where it is kept, US Pacific)
 *   the bar          brand, period (7 / 14 / 30 days of the uploaded data), Upload hourly report, How Sellora decides, Export,
 *                    and the mode (Observe · Review · Auto — Auto locked)
 *   four boxes       Ad spend · Ad sales · ACoS (against target / break-even, or "no target") · Proposed hour changes
 *   the heatmap      7 × 24 (Mon–Sun × 00–23, Amazon's marketplace time), a metric picker, the saved schedule in each cell,
 *                    the proposed cells outlined; a click or the arrow keys open the slot's strip
 *   the schedule     chips Normal · Paused · −20% · −10% · +10% · +20%, click or drag; Discard / Save (trail); the campaigns
 *                    it covers (ticks); a preview of what it changes
 *   the proposal     weak hours (−20% / Paused) and strong hours (+10%) from the last 30 days, "Apply to schedule", "Send to review"
 *   Apply to Amazon  increases → Amazon's schedule bid rules through the EXISTING Apply path (adsPost ads:'apply', dry run first);
 *                    decreases and pauses → "Approve for the hourly job" (nothing is sent: Amazon's rules cannot lower a bid);
 *                    "Set it in Amazon": the same rules as Ads-console steps, with Copy — works today, no switch
 *
 * THE DATA is only what a person uploads: Amazon Ads → Reports → Create report → Sponsored Products → Campaign, Time unit
 * HOURLY. No hour column: refused. Hours and dates are the marketplace's (US Pacific), as Amazon writes them. Kept in Firestore
 * adsHourly/{brand}_{n} (chunked like Reimbursement's uploads) and the schedule in adsDaypart/{brand}; until those rules are
 * deployed (firestore.rules), in this browser (IndexedDB), and the page says so. Uploading again replaces the rows it shares
 * (brand + date + hour + campaign), never adds them twice.
 *
 * NOTHING REACHES AMAZON unless Search Term Analysis's Apply switches allow it (config/adsApply on + the person's Apply right:
 * staApplyOn / staApplySteps), and then only the increases, as schedule bid rules, after a dry run. Each rule is a review item
 * (adsActions, kind 'daypart') with the usual trail, so PPC History records it; Undo pauses the rule (staUnapply).
 *
 * Reuses (never copies): ads-numbers.js (staFb, ADS_UNITS, adsAsOfPaint), search-terms.js (ADS_CFG, staApplyCfg, staApplyOn,
 * staApplySteps, adsPost, staRlLoad, staRlSave, staRlMove, staUnapply, staEnt, staStarted, staShortDay and the formatters), ppc-history.js
 * (ppchEvent, ppchNeedPerson), reimb-core.js (rbParseTable, rbParseDate, rbNum, rbHead), listing-content.js (lcReadXlsx).
 * Main functions: dpParse, dpMerge, dpAgg, dpLines, dpPropose, dpRules, dpRuleBody, dpRuleCall, dpElig, dpApply, dpSave,
 * renderDaypart, ensureDaypart. */

/* ---------- the lines every number on the page is drawn with ---------- */
const DP = {
  MIN_SPEND: 1.5,        // $ a slot needs over the 30 days before it is judged at all (editable on the page)
  LIFT: 25,              // % a strong hour's CVR must beat its weekday's (editable, 5–300)
  WEAK_MAX: 4,           // weak hours per weekday at most, highest ACoS first
  STRONG_MAX: 3,         // strong hours per weekday at most, highest CVR first
  WEAK: -20,             // a weak hour's change (Paused when it had no sales)
  STRONG: 10,            // a strong hour's change
  LOSS: 100,             // with no break-even, an ACoS over this still loses money whatever the cost (Search Term Analysis's line)
  PROPOSE_DAYS: 30,      // the proposal always reads the last 30 days of the uploaded data
  PERIODS: [7, 14, 30],
  CHUNK: 2000,           // hourly rows per adsHourly document (well inside Firestore's 1 MB)
  ELIG: { days: 10, budget: 10, orders: 10 },   // Amazon's rule-based bidding conditions (see dpElig)
};
// A slot's schedule: Normal is no entry; the others in the order the chips show them.
const DP_VALS = [['', 'Normal'], ['P', 'Paused'], [-20, '−20%'], [-10, '−10%'], [10, '+10%'], [20, '+20%']];
const DP_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DP_DAYS_API = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
// Stage 5: the page's filters in the address and its saved views (pkFilters, wired in dpWire).
let DP_F = null;
const DP_METRICS = [['sp', 'Spend'], ['s', 'Sales'], ['o', 'Orders'], ['acos', 'ACoS'], ['cvr', 'CVR'], ['c', 'Clicks']];
const DP_IDB = { name: 'selloraDaypart', stores: ['hourly', 'sched'] };
// The page's state. hourly / sched: brand → the upload / the saved schedule; where: 'fs' shared, 'local' this browser, 'mem'
// this visit only. draft: the schedule being edited (cells, cids) until Save or Discard. sel: the slot of the strip.
const DPX = { loaded: false, loading: null, where: '', err: '', hourly: {}, sched: {}, brand: 'SP', period: 30, metric: 'sp',
  sel: null, draft: null, chip: 'P', drag: false, minSpend: DP.MIN_SPEND, lift: DP.LIFT, up: null, ap: null, wired: false, msg: '' };

/* ---------- small helpers ---------- */
const dpDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// Monday 0 … Sunday 6, of a marketplace date (yyyy-mm-dd).
const dpWeekday = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;
const dpHH = h => String(h).padStart(2, '0');
const dpKey = (d, h) => d + '|' + h;
const dpValTxt = v => (DP_VALS.find(x => x[0] === v) || ['', 'Normal'])[1];
const dpPctTxt = v => (v === 'P' ? 'Paused' : (v > 0 ? '+' : '−') + Math.abs(v) + '%');
const dpRound2 = v => Math.round((Number(v) || 0) * 100) / 100;
// A header as compared: lower case, letters and digits only ("7 Day Total Sales ($)" = "7daytotalsales").
const dpHead = h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// The columns Sellora reads, and the header names each may carry (the Ads console's and the Ads API's).
const DP_COLS = {
  date: ['date', 'startdate', 'day', 'reportdate'],
  hour: ['hour', 'hourofday', 'starttime', 'time', 'hours', 'hourstart', 'timeofday'],
  cn: ['campaignname', 'campaign'],
  cid: ['campaignid'],
  i: ['impressions'],
  c: ['clicks'],
  sp: ['spend', 'cost', 'totalcost', 'totalspend'],
  s: ['7daytotalsales', 'sales7d', '7daysales', 'totalsales', 'sales', '7dtotalsales'],
  o: ['7daytotalorders', 'purchases7d', '7dayorders', 'totalorders', 'orders', '7daytotalorders#'],
  u: ['7daytotalunits', 'unitssoldclicks7d', 'units7d', '7dayunits', 'totalunits', 'unitssold', 'units'],
};
// An hour cell → 0–23, or null: "13", "13:00", "1:00 PM", "2026-11-20 13:00:00", "2026-11-20T13:00:00", "13:00 - 14:00".
function dpHourOf(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  if (/^\d{1,2}(\.0+)?$/.test(s)) { const n = Number(s); return n >= 0 && n <= 23 ? n : null; }
  const m = /(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i.exec(s) || /^(\d{1,2})\s*(am|pm)$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const ap = (m[3] || (m.length === 3 ? m[2] : '') || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h >= 0 && h <= 23 ? h : null;
}

/* ---------- 1. reading the upload ---------- */
/**
 * One uploaded hourly report → { ok: true, rows, read, skipped, from, to, campaigns, other } or { ok: false, err }.
 * table: the file's rows (arrays of cells, the header first — or a few title lines before it). brand: 'SP' | 'CPC'.
 * known: campaign id → brand, for the warning when most of the file belongs to the other brand. Pure (the tests read it).
 * A row: { d (marketplace date), h (0–23, marketplace hour), cid, cn, i, c, sp, s, o, u }.
 */
function dpParse(table, brand, known) {
  if (brand !== 'SP' && brand !== 'CPC') return { ok: false, err: 'Pick the brand first.' };
  const rows = (table || []).filter(r => Array.isArray(r) && r.some(c => String(c || '').trim() !== ''));
  // The header: the first of the top lines that names clicks (Report Center can put a title line above it).
  const hi = rows.slice(0, 10).findIndex(r => r.some(c => dpHead(c) === 'clicks'));
  if (hi < 0) return { ok: false, err: 'Not read: no "Clicks" column. This is not a Sponsored Products campaign report.' };
  const head = rows[hi].map(dpHead), col = {};
  Object.keys(DP_COLS).forEach(k => { const i = head.findIndex(h => DP_COLS[k].includes(h)); if (i >= 0) col[k] = i; });
  if (!('hour' in col)) return { ok: false, err: 'This report isn\'t hourly: choose Time unit → Hourly in Report Center.' };
  const missing = [['date', 'Date'], ['c', 'Clicks'], ['sp', 'Spend'], ['s', '7 Day Total Sales'], ['o', '7 Day Total Orders']]
    .filter(([k]) => !(k in col) && !(k === 'date' && 'hour' in col)).map(x => x[1]);
  if (!('cn' in col) && !('cid' in col)) missing.push('Campaign Name');
  if (missing.length) return { ok: false, err: `Not read: this file has no ${missing.map(n => `"${n}"`).join(', ')} column${missing.length === 1 ? '' : 's'}.` };
  const g = (r, k) => (k in col ? String(r[col[k]] == null ? '' : r[col[k]]).trim() : '');
  const out = new Map();
  let skipped = 0, other = 0, mine = 0;
  rows.slice(hi + 1).forEach(r => {
    const hv = g(r, 'hour'), h = dpHourOf(hv);
    const d = rbParseDate(g(r, 'date')) || rbParseDate(hv);
    const cid = g(r, 'cid'), cn = g(r, 'cn');
    if (h == null || !d || (!cid && !cn) || /^total/i.test(cn)) { skipped++; return; }
    const x = { d, h, cid, cn, i: rbNum(g(r, 'i')), c: rbNum(g(r, 'c')), sp: dpRound2(rbNum(g(r, 'sp'))), s: dpRound2(rbNum(g(r, 's'))), o: rbNum(g(r, 'o')), u: 'u' in col ? rbNum(g(r, 'u')) : null };
    const k = dpRowKey(x), was = out.get(k);
    if (was) ['i', 'c', 'sp', 's', 'o', 'u'].forEach(f => { if (x[f] != null) was[f] = dpRound2((was[f] || 0) + x[f]); });   // the same campaign twice in one hour: added
    else out.set(k, x);
    const kb = known && cid ? known.get(cid) : null;
    if (kb) { if (kb === brand) mine++; else other++; }
  });
  const list = [...out.values()];
  if (!list.length) return { ok: false, err: 'No hourly rows could be read from this file.' };
  const days = list.map(x => x.d).sort();
  return { ok: true, rows: list, read: list.length, skipped, from: days[0], to: days[days.length - 1],
    campaigns: new Set(list.map(x => x.cid || x.cn)).size, other: other > mine ? other : 0 };
}
// The key a row is kept under: date + hour + campaign (the id, else the name). The brand is the upload's own.
const dpRowKey = x => x.d + '|' + x.h + '|' + (x.cid || 'n:' + x.cn);
// What is kept + a new upload: a row with the same key is REPLACED, never added twice. { rows, replaced, added }.
function dpMerge(kept, fresh) {
  const m = new Map((kept || []).map(x => [dpRowKey(x), x]));
  let replaced = 0;
  (fresh || []).forEach(x => { if (m.has(dpRowKey(x))) replaced++; m.set(dpRowKey(x), x); });
  const rows = [...m.values()].sort((a, z) => (a.d < z.d ? -1 : a.d > z.d ? 1 : a.h - z.h));
  return { rows, replaced, added: (fresh || []).length - replaced };
}
// The file's rows: a CSV / tab-separated text (rbParseTable), or the first sheet of an .xlsx (lcReadXlsx).
async function dpReadFile(file) {
  if (/\.xlsx$/i.test(file.name)) return lcReadXlsx(new Uint8Array(await file.arrayBuffer()));
  const T = rbParseTable(await file.text());
  return [T.head].concat(T.rows);
}
// Campaign id → brand, from what Sellora already holds (Amazon's campaign record, the other brand's upload).
function dpKnown() {
  const m = new Map();
  ['SP', 'CPC'].forEach(b => {
    try { const E = staEnt(b); if (E && E.cp) Object.keys(E.cp).forEach(id => m.set(String(id), b)); } catch (e) { /* not loaded */ }
    ((DPX.hourly[b] || {}).rows || []).forEach(x => { if (x.cid && !m.has(x.cid)) m.set(x.cid, b); });
  });
  return m;
}

/* ---------- 2. where it is kept ---------- */
// This browser's copy (IndexedDB, the way Reimbursement keeps its uploads): op 'all' → every record of a store, 'put' → one.
function dpIdb(store, op, val) {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(DP_IDB.name, 1);
      rq.onupgradeneeded = () => DP_IDB.stores.forEach(s => rq.result.createObjectStore(s, { keyPath: 'key' }));
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = () => {
        const d = rq.result, tx = d.transaction(store, op === 'all' ? 'readonly' : 'readwrite'), st = tx.objectStore(store);
        const r = op === 'all' ? st.getAll() : st.put(val);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        tx.oncomplete = () => d.close();
      };
    } catch (e) { rej(e); }
  });
}
// Everything the page reads: the uploads and schedules (shared, else this browser), the review list, the lists (targets),
// Amazon's campaign record (budgets, start dates) and the Apply switch. Concurrent callers share one load.
function dpLoad() {
  if (!DPX.loading) DPX.loading = dpLoad_().finally(() => { DPX.loading = null; });
  return DPX.loading;
}
async function dpLoad_() {
  const mem = DPX.where === 'mem' ? { h: DPX.hourly, s: DPX.sched } : null;
  DPX.hourly = {};
  DPX.sched = {};
  try {
    const [h, s] = await Promise.all([getDocs(collection(db, 'adsHourly')), getDocs(collection(db, 'adsDaypart'))]);
    const by = {};
    h.docs.forEach(d => { const v = d.data() || {}; (by[v.brand] = by[v.brand] || []).push(v); });
    Object.keys(by).forEach(b => {
      const head = by[b].find(p => p.n === 0);
      if (!head) return;
      const parts = by[b].filter(p => p.uploadedAt === head.uploadedAt && p.n < head.of).sort((a, z) => a.n - z.n);
      if (parts.length !== head.of) return;   // an upload still being written: the last whole one is read next time
      DPX.hourly[b] = { key: b, brand: b, uploadedAt: head.uploadedAt, of: head.of, trail: head.trail || [], meta: head.meta || {}, rows: parts.flatMap(p => p.rows || []) };
    });
    s.docs.forEach(d => { const v = d.data() || {}; if (v.brand) DPX.sched[v.brand] = Object.assign({ key: v.brand }, v); });
    DPX.where = 'fs';
    DPX.err = '';
  } catch (e) {
    DPX.err = String((e && (e.code || e.message)) || e);
    try {
      (await dpIdb('hourly', 'all') || []).forEach(v => { DPX.hourly[v.key] = v; });
      (await dpIdb('sched', 'all') || []).forEach(v => { DPX.sched[v.key] = v; });
      DPX.where = 'local';
    } catch (x) {
      DPX.where = 'mem';
      if (mem) { DPX.hourly = mem.h; DPX.sched = mem.s; }
    }
  }
  const jobs = [];
  if (!ST_RL.where) jobs.push(staRlLoad().catch(() => { /* the review list says why on its own page */ }));
  if (!STS.where) jobs.push(staSetLoad().catch(() => { /* no target from the lists */ }));
  jobs.push(staApplyCfg().catch(() => { /* Apply stays locked */ }));
  if (!ST.ent) jobs.push(baCall({ cache: 'adEntities' }).then(r => { if (r && r.data && r.data.d && !ST.ent) ST.ent = r.data; }, () => { /* no budgets, no start dates */ }));
  await Promise.all(jobs);
  DPX.loaded = true;
}
// Save one brand's hourly rows (already merged): the chunks, then any chunk left over from a longer upload is removed. One
// trail step per upload (who, which device, when, how many rows).
async function dpSaveHourly(brand, rows, meta) {
  if (!DPX.demo) await ppchNeedPerson();
  const prev = DPX.hourly[brand], at = Date.now();
  const trail = ((prev && prev.trail) || []).concat(ppchEvent('uploaded', { report: 'hourly', rows: rows.length })).slice(-30);
  const of = Math.max(1, Math.ceil(rows.length / DP.CHUNK));
  const clean = JSON.parse(JSON.stringify(rows));
  const rec = { key: brand, brand, uploadedAt: at, of, trail, meta: meta || {}, rows: clean };
  if (DPX.demo) { /* demo data (ads/daypart-demo.js): this page's memory only, never stored */ }
  else if (DPX.where === 'fs') {
    for (let i = 0; i < of; i++) {
      await setDoc(doc(db, 'adsHourly', `${brand}_${i}`), Object.assign({ brand, n: i, of, uploadedAt: at, rows: clean.slice(i * DP.CHUNK, (i + 1) * DP.CHUNK) },
        i === 0 ? { trail, meta: rec.meta } : {}));
    }
    for (let i = of; i < ((prev && prev.of) || 0); i++) { try { await deleteDoc(doc(db, 'adsHourly', `${brand}_${i}`)); } catch (e) { /* chunk 0 says how many */ } }
  } else if (DPX.where === 'local') await dpIdb('hourly', 'put', rec);
  DPX.hourly[brand] = rec;
  return rec;
}
// Save one brand's schedule record (cells, campaigns, mode, status, trail), with one trail step `act`.
async function dpSaveSched(brand, patch, act, extra) {
  if (!DPX.demo) await ppchNeedPerson();
  const cur = DPX.sched[brand] || { key: brand, brand, cells: {}, cids: null, mode: 'review', status: 'saved', trail: [] };
  const next = Object.assign({}, cur, patch, { key: brand, brand, up: Date.now() });
  next.trail = (cur.trail || []).concat(ppchEvent(act, extra)).slice(-60);
  const clean = JSON.parse(JSON.stringify(next));
  if (DPX.demo) { /* demo data: this page's memory only, never stored */ }
  else if (DPX.where === 'fs') { const c = Object.assign({}, clean); delete c.key; await setDoc(doc(db, 'adsDaypart', brand), c); }
  else if (DPX.where === 'local') await dpIdb('sched', 'put', clean);
  DPX.sched[brand] = next;
  return next;
}
// Where the uploads and schedules are kept, for the data line ('' when shared).
function dpWhereNote() {
  if (DPX.where === 'local') return '<span class="sta-bad">Kept in this browser only</span> — the shared copy needs its database rules (Ravi: adsHourly and adsDaypart in firestore.rules). Until then nobody else sees the uploads or the schedule.';
  if (DPX.where === 'mem') return '<span class="sta-bad">Kept for this visit only</span> — this browser refused to store it, and the shared copy needs its database rules.';
  return '';
}

/* ---------- 3. the figures ---------- */
// The uploaded rows of a brand: its last day, and the days of a period ending there.
// (Both brands, Stage 5: the two uploads' rows together — the hourly part only; a schedule is a brand's own.)
const dpRowsOf = b => (b === 'ALL' ? ['SP', 'CPC'].flatMap(x => (DPX.hourly[x] || {}).rows || []) : (DPX.hourly[b] || {}).rows || []);
const dpLast = b => dpRowsOf(b).reduce((m, x) => (x.d > m ? x.d : m), '');
function dpSpan(b, days) {
  const to = dpLast(b);
  return to ? { from: dpDay(to, -(days - 1)), to } : null;
}
// The campaigns of a brand's upload: [{ id (cid, else 'n:' + name), cid, cn, sp, s, o }] over the 30 days, biggest spend first.
function dpCampaigns(b) {
  const sp = dpSpan(b, DP.PROPOSE_DAYS), m = new Map();
  dpRowsOf(b).forEach(x => {
    const id = x.cid || 'n:' + x.cn;
    const c = m.get(id) || m.set(id, { id, cid: x.cid, cn: x.cn, sp: 0, s: 0, o: 0 }).get(id);
    if (x.cn) c.cn = x.cn;
    if (sp && x.d >= sp.from && x.d <= sp.to) { c.sp += x.sp || 0; c.s += x.s || 0; c.o += x.o || 0; }
  });
  return [...m.values()].sort((a, z) => z.sp - a.sp);
}
// The campaigns a schedule covers: its ticks, else every campaign of the upload.
function dpTicked(b, sched) {
  const all = dpCampaigns(b).map(c => c.id);
  const t = sched && Array.isArray(sched.cids) ? sched.cids.filter(id => all.includes(id)) : null;
  return new Set(t && t.length ? t : all);
}
/**
 * Sum the rows of brand b over [from, to] and the campaigns `only` (a Set of ids, or null for all) into the 7 × 24 slots.
 * { slot: [7][24] of { sp, s, o, c, i, u, n }, tot: { sp, s, o, c, i }, wd: [7] weekday totals, nDays: [7] how many of each
 * weekday the span holds }. Every figure on the page — the boxes, the heatmap, the strip, the proposal — is drawn from this.
 */
function dpAgg(rows, from, to, only) {
  const z = () => ({ sp: 0, s: 0, o: 0, c: 0, i: 0, u: 0 });
  const slot = DP_DAYS.map(() => Array.from({ length: 24 }, z)), wd = DP_DAYS.map(z), tot = z(), nDays = [0, 0, 0, 0, 0, 0, 0];
  for (let d = from; d <= to; d = dpDay(d, 1)) nDays[dpWeekday(d)]++;
  (rows || []).forEach(x => {
    if (x.d < from || x.d > to || (only && !only.has(x.cid || 'n:' + x.cn))) return;
    const w = dpWeekday(x.d), c = slot[w][x.h];
    ['sp', 's', 'o', 'c', 'i', 'u'].forEach(k => { const v = Number(x[k]) || 0; c[k] += v; wd[w][k] += v; tot[k] += v; });
  });
  return { slot, wd, tot, nDays, from, to };
}
const dpAcos = x => (x && x.s > 0 ? x.sp / x.s * 100 : null);
const dpCvr = x => (x && x.c > 0 ? x.o / x.c * 100 : null);
/* THE TARGET AND BREAK-EVEN of a brand's campaigns, spend-weighted: each campaign's own (Campaign performance's, from the
 * products' unit costs: ADSX.state rows) where Sellora has one, else the brand's own in Lists & settings (staFb, from
 * ads-numbers.js), weighted by that campaign's spend over the 30 days. { tgt, be, src: 'cost' | 'list' | 'mixed' } or null
 * (no target anywhere: the page says "no target", and no strong hour is proposed). */
function dpLines(b, only) {
  let rows = [];
  try { rows = typeof ADSX !== 'undefined' && ADSX.state ? (ADSX.state().rows || []) : []; } catch (e) { rows = []; }
  const fb = staFb(b);
  let w = 0, tgt = 0, be = 0;
  const srcs = new Set();
  dpCampaigns(b).filter(c => !only || only.has(c.id)).forEach(c => {
    const r = rows.find(x => x.brand === b && String(x.cid) === String(c.cid) && x.be != null && x.tgt != null);
    const L = r ? { tgt: r.tgt, be: r.be, src: 'cost' } : fb ? { tgt: fb.tgt, be: fb.be, src: 'list' } : null;
    if (!L || !(c.sp > 0)) return;
    w += c.sp; tgt += L.tgt * c.sp; be += L.be * c.sp; srcs.add(L.src);
  });
  if (!w) return fb ? { tgt: fb.tgt, be: fb.be, src: 'list' } : null;
  return { tgt: tgt / w, be: be / w, src: srcs.size > 1 ? 'mixed' : [...srcs][0] };
}

/* ---------- 4. the proposal ---------- */
/**
 * The hours worth changing, from the last 30 days of brand b's upload, the campaigns `only`, and the saved schedule `cells`
 * (only slots Normal there are proposed). o: { minSpend, lift, lines (dpLines) }. Returns { list, why } — list of
 * { d, h, ch (-20 | 'P' | 10), kind 'weak' | 'strong', finding, sp, s, o, c, acos, cvr, dCvr }.
 *   WEAK: at least minSpend in the slot, and ACoS above the spend-weighted break-even (with no break-even: over 100%, which
 *     loses money whatever the cost) → −20%; no sales at all → Paused. At most 4 a weekday, highest ACoS first (no sales first).
 *   STRONG: at least minSpend, CVR at least `lift`% above that weekday's CVR, ACoS within the target → +10%. At most 3 a
 *     weekday, highest CVR first. No target → none, and `why` says so.
 */
function dpPropose(b, only, cells, o) {
  o = o || {};
  const span = dpSpan(b, DP.PROPOSE_DAYS);
  if (!span) return { list: [], why: 'No hourly data uploaded for this brand.' };
  const A = dpAgg(dpRowsOf(b), span.from, span.to, only), L = o.lines !== undefined ? o.lines : dpLines(b, only);
  const min = Number(o.minSpend) > 0 ? Number(o.minSpend) : DP.MIN_SPEND, lift = Math.min(300, Math.max(5, Number(o.lift) || DP.LIFT));
  const list = [];
  for (let d = 0; d < 7; d++) {
    const dCvr = dpCvr(A.wd[d]), weak = [], strong = [];
    for (let h = 0; h < 24; h++) {
      const x = A.slot[d][h];
      if ((cells || {})[dpKey(d, h)] != null || !(x.sp >= min)) continue;
      const acos = dpAcos(x), cvr = dpCvr(x);
      const base = { d, h, sp: dpRound2(x.sp), s: dpRound2(x.s), o: x.o, c: x.c, acos, cvr, dCvr };
      if (!(x.s > 0)) weak.push(Object.assign(base, { ch: 'P', kind: 'weak', rank: Infinity, finding: `${staMoney(x.sp)} spent, no sales` }));
      else if (L ? acos > L.be : acos > DP.LOSS) {
        weak.push(Object.assign(base, { ch: DP.WEAK, kind: 'weak', rank: acos,
          finding: `ACoS ${staPct(acos)} over ${L ? 'break-even ' + staPct(L.be) : `${DP.LOSS}% (no break-even: every sale costs more in ads than it brings)`}` }));
      } else if (L && dCvr != null && cvr != null && cvr >= dCvr * (1 + lift / 100) && acos <= L.tgt) {
        strong.push(Object.assign(base, { ch: DP.STRONG, kind: 'strong', rank: cvr,
          finding: `CVR ${staPct(cvr)}, ${Math.round((cvr / dCvr - 1) * 100)}% above ${DP_DAYS[d]}'s ${staPct(dCvr)}, ACoS ${staPct(acos)} within target ${staPct(L.tgt)}` }));
      }
    }
    weak.sort((a, z) => z.rank - a.rank).slice(0, DP.WEAK_MAX).forEach(x => list.push(x));
    strong.sort((a, z) => z.rank - a.rank).slice(0, DP.STRONG_MAX).forEach(x => list.push(x));
  }
  list.sort((a, z) => a.d - z.d || a.h - z.h);
  list.forEach(x => { delete x.rank; });
  return { list, why: L ? '' : `No target ACoS for ${staBrandName(b)} (no unit costs, nothing in Lists & settings): no strong hours are proposed, and weak hours are judged against ${DP.LOSS}% ACoS.`, lines: L, span };
}

/* ---------- 5. the schedule as Amazon rules ---------- */
// Days as a name: consecutive runs "Sat–Sun", the others listed "Mon, Wed".
function dpDaysTxt(days) {
  const s = [...days].sort((a, z) => a - z), out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${DP_DAYS[s[i]]}–${DP_DAYS[s[j]]}` : DP_DAYS[s[i]]);
    i = j;
  }
  return out.join(', ');
}
/**
 * A saved schedule as rules: one rule per run of consecutive hours with the same change on the same days, days with the very
 * same runs merged — for one brand and its ticked campaigns. which: 'up' (+10 / +20: Amazon's schedule bid rules), 'down'
 * (−10 / −20 / Paused: the hourly job), or 'all'. Each: { key, brand, v, days [0–6], start, end (exclusive, 1–24), cids,
 * cnames, name }.
 */
function dpRules(brand, cells, cids, which) {
  const keep = v => (which === 'up' ? v > 0 : which === 'down' ? v === 'P' || v < 0 : v != null);
  const runs = new Map();
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const v = (cells || {})[dpKey(d, h)];
      if (v == null || !keep(v) || (h > 0 && (cells || {})[dpKey(d, h - 1)] === v)) continue;
      let e = h + 1;
      while (e < 24 && (cells || {})[dpKey(d, e)] === v) e++;
      const k = `${v}|${h}|${e}`;
      (runs.get(k) || runs.set(k, { v, start: h, end: e, days: [] }).get(k)).days.push(d);
    }
  }
  const camps = dpCampaigns(brand), ids = [...(cids || [])];
  const cn = ids.map(id => (camps.find(c => c.id === id) || {}).cn || id);
  return [...runs.values()].sort((a, z) => a.days[0] - z.days[0] || a.start - z.start).map(r => Object.assign(r, {
    brand, cids: ids.filter(id => !/^n:/.test(id)), cnames: cn, noId: ids.filter(id => /^n:/.test(id)).length,
    key: `${brand}|${r.days.join('')}|${r.start}|${r.end}|${r.v}`,
    name: `Sellora daypart · ${staBrandName(brand)} · ${dpDaysTxt(r.days)} ${dpHH(r.start)}–${dpHH(r.end)} ${dpPctTxt(r.v)}`,
  }));
}
/* THE RULE BODY — VERIFY AGAINST THE ADS API DOCS BEFORE THE FIRST LIVE RUN. Amazon Ads API, Sponsored Products optimization
 * rules (schedule-based bid rules): POST /sp/rules/optimization, content type application/vnd.spoptimizationrules.v2+json. The
 * field names below follow the request this page was specified with (ruleCategory BID, ruleSubCategory SCHEDULE, a weekly
 * recurrence in the marketplace's time, the bid increase in %, the rule name, the campaigns); the exact shape (where the
 * campaigns go, how an end time of 24:00 is written, the time-zone field) is not confirmed. This is the ONE place it is built. */
function dpRuleBody(rule) {
  const t = h => (h >= 24 ? '23:59' : dpHH(h) + ':00');
  return { optimizationRules: [{
    ruleName: rule.name,
    ruleCategory: 'BID',
    ruleSubCategory: 'SCHEDULE',
    status: 'ENABLED',
    recurrence: { type: 'WEEKLY', daysOfWeek: rule.days.map(d => DP_DAYS_API[d]), intraDaySchedule: [{ startTime: t(rule.start), endTime: t(rule.end) }],
      timeZone: 'America/Los_Angeles' },
    action: { actionType: 'ADOPT', actionDetails: { actionOperator: 'INCREMENT', actionUnit: 'PERCENT', value: Number(rule.v) } },
    campaignIds: rule.cids.slice(),
  }] };
}
// The Apply call for one rule, in the shape Search Term Analysis's calls take ({ method, path, ct, body, undo }). The undo
// pauses the rule by the id Amazon returns (the backend fills it from the answer: idFrom, as for a new keyword).
const DP_RULE_PATH = '/sp/rules/optimization', DP_RULE_CT = 'application/vnd.spoptimizationrules.v2+json';
function dpRuleCall(rule) {
  return { method: 'POST', path: DP_RULE_PATH, ct: DP_RULE_CT, body: dpRuleBody(rule),
    undo: { method: 'PUT', path: DP_RULE_PATH, ct: DP_RULE_CT, idFrom: 'optimizationRules', set: { status: 'PAUSED' } } };
}
// The undo once Amazon has answered with the rule's id: pause that rule.
function dpUndoCall(amz) {
  const id = amz && (amz.ruleId || (amz.optimizationRules && amz.optimizationRules[0] && amz.optimizationRules[0].ruleId) || amz.id);
  return id ? { method: 'PUT', path: DP_RULE_PATH, ct: DP_RULE_CT, body: { optimizationRules: [{ ruleId: String(id), status: 'PAUSED' }] } } : null;
}
/* AMAZON'S RULE-BASED BIDDING CONDITIONS, checked on what Sellora holds: a campaign running 10+ days (Amazon's record: its
 * start date), a daily budget of $10+ (the record), 10+ orders in 30 days (the upload). UNCONFIRMED whether Amazon applies
 * these to SCHEDULE rules (they are documented for performance-based rules); listed as "Amazon may refuse", never blocking.
 * [{ cn, why: [...] }] for the campaigns that may not qualify. */
function dpElig(brand, ids) {
  let E = null;
  try { E = staEnt(brand); } catch (e) { E = null; }
  const camps = dpCampaigns(brand), out = [];
  [...(ids || [])].forEach(id => {
    const c = camps.find(x => x.id === id) || { cn: id, o: 0 };
    const why = [];
    const rec = c.cid && E && E.cp ? E.cp[c.cid] : null;
    if (!rec) why.push('not in Amazon\'s campaign record Sellora holds (start date and budget unknown)');
    else {
      if (!(Number(rec[2]) >= DP.ELIG.budget)) why.push(`daily budget ${rec[2] ? staMoney(Number(rec[2])) : 'unknown'} (under $${DP.ELIG.budget})`);
      if (!rec[8] || !staStarted(Number(rec[8]), DP.ELIG.days)) why.push(`running under ${DP.ELIG.days} days`);
    }
    if (!(c.o >= DP.ELIG.orders)) why.push(`${staInt(c.o)} orders in 30 days (under ${DP.ELIG.orders})`);
    if (why.length) out.push({ cn: c.cn || id, why });
  });
  return out;
}

/* ---------- 6. Apply to Amazon (increases only), through Search Term Analysis's Apply path ---------- */
// A rule as a review item in adsActions (kind 'daypart'), the shape every review item has, so the review list and PPC History
// record it with the same trail.
function dpItem(rule, status, src) {
  return { id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), v: 2, brand: rule.brand, kind: 'daypart',
    key: 'dp:' + rule.key, term: rule.name, target: `${dpDaysTxt(rule.days)} ${dpHH(rule.start)}:00–${dpHH(rule.end)}:00 Pacific`,
    cid: '', ag: '', cn: `${rule.cnames.length} campaign${rule.cnames.length === 1 ? '' : 's'}`, agn: rule.cnames.slice(0, 3).join(' · '),
    dp: { days: rule.days, start: rule.start, end: rule.end, v: rule.v, cids: rule.cids, src: src || 'schedule' },
    what: `${dpPctTxt(rule.v)} bids · ${dpDaysTxt(rule.days)} ${dpHH(rule.start)}–${dpHH(rule.end)} (Pacific)`,
    why: src === 'proposal' ? 'Hourly proposal (uploaded hourly report, last 30 days)' : 'Saved dayparting schedule',
    status: status || 'review', by: staWho(ME.email), byEmail: ME.email || '', at: Date.now(), trail: [ppchEvent('added')] };
}
// The review item for a rule: the open one already on record for the same rule, else a new one.
function dpItemFor(rule) {
  return ST_RL.items.find(x => x.kind === 'daypart' && x.key === 'dp:' + rule.key && ['review', 'approved', 'applying', 'failed'].includes(x.status)) || null;
}
/**
 * Apply the increase rules at Amazon. dry: true asks Amazon only ("would"), as the first step always; false sends them for
 * real — still a dry run when the switch says so (ADS_CFG.dryRun). Locked (staApplyOn false): nothing is sent, and the answer
 * says what is missing. Each rule: approved → applying → applied (with Amazon's id and the undo) / approved again after a dry
 * run / failed with Amazon's answer — every move one step of its trail. Returns { msg, results: [{ rule, ok, would, error }] }.
 */
async function dpApply(rules, dry) {
  if (DPX.demo) return { msg: dpDemoRefuse('Apply to Amazon'), results: [] };
  await staApplyCfg();
  if (!staApplyOn()) return { msg: 'Apply is not switched on yet — ' + staApplyWhy(), results: [] };
  const ups = (rules || []).filter(r => r.v > 0 && r.cids.length);
  if (!ups.length) return { msg: 'Nothing to apply: no increase in the saved schedule for campaigns with an id.', results: [] };
  const me = String(ME.email || '');
  const items = [];
  for (const r of ups) {
    let it = dpItemFor(r);
    if (!it) {
      it = dpItem(r, 'approved');
      Object.assign(it, { approvedBy: me, approvedAt: Date.now() });
      it.trail.push(ppchEvent('approved'));
      await staRlSave(it);
    } else if (it.status !== 'approved') await staRlMove(it, [it.status], { status: 'approved', approvedBy: me, approvedAt: Date.now() });
    items.push(it);
  }
  const real = !dry && !ADS_CFG.dryRun;
  for (const it of items) await staRlMove(it, ['approved'], { status: 'applying', applyBy: me, applyAt: Date.now() });
  const calls = ups.map((r, i) => ({ ids: [items[i].id], brand: r.brand, call: dpRuleCall(r) }));
  let ans;
  try { ans = await adsPost({ ads: 'apply', dryRun: !real, calls }); } catch (e) { ans = { ok: false, error: e.message || String(e) }; }
  const got = (ans && ans.results) || [];
  const results = [];
  for (let i = 0; i < calls.length; i++) {
    const it = items[i], r = got.find(y => y.ids && y.ids[0] === it.id) || { ok: false, error: (ans && ans.error) || 'no answer for it' };
    if (r.ok && real) await staRlMove(it, ['applying'], { status: 'applied', appliedAt: Date.now(), amz: r.amz || null, undoCall: dpUndoCall(r.amz) || calls[i].call.undo });
    else if (r.ok) await staRlMove(it, ['applying'], { status: 'approved', dryRunAt: Date.now(), dryRun: r.would || 'ok' });
    else await staRlMove(it, ['applying'], { status: 'failed', err: String(r.error || 'failed').slice(0, 300) });
    results.push({ rule: ups[i], ok: !!r.ok, would: r.would || '', error: r.ok ? '' : String(r.error || 'failed') });
  }
  const ok = results.filter(x => x.ok).length, bad = results.length - ok;
  return { real, results, msg: `${real ? '' : 'Dry run: '}${ok} rule${ok === 1 ? '' : 's'} ${real ? 'created at Amazon' : 'would be created'}${bad ? `, ${bad} refused (see below)` : ''}.` };
}
// "Undo" on an applied rule: Search Term Analysis's own undo (staUnapply), which sends the rule's pause.
async function dpUndo(id) {
  if (DPX.demo) return dpDemoRefuse('Undo at Amazon');
  const x = ST_RL.items.find(y => y.id === id);
  return x ? staUnapply(x) : 'Not in the review list.';
}

/* ---------- 7. the page ---------- */
const dpEsc = s => staEsc(s);
function dpHas(b) { return dpRowsOf(b).length > 0; }
const dpSched = b => DPX.sched[b] || { cells: {}, cids: null, mode: 'review', status: 'saved', trail: [] };
// The schedule on screen: the draft while one is being edited, else the saved one.
const dpCellsNow = b => (DPX.draft && DPX.draft.brand === b ? DPX.draft.cells : dpSched(b).cells || {});
const dpCidsNow = b => (DPX.draft && DPX.draft.brand === b ? DPX.draft.cids : dpSched(b).cids);
const dpMode = b => dpSched(b).mode || 'review';

async function ensureDaypart() {
  dpWire();
  dscEnsure();   // the Sales calendar · Amazon (ads/daypart-cal.js): its own data, never waits for the hourly upload
  dscPaint();
  if (!DPX.loaded) {
    $('dpMain').innerHTML = '<div class="sta-msg">Loading the hourly data and the schedules…</div>';
    try { await dpLoad(); } catch (e) { DPX.err = String(e.message || e); }
  }
  if (!dpHas(DPX.brand)) { const other = ['SP', 'CPC'].find(dpHas); if (other) DPX.brand = other; }
  if (DP_F) DP_F.read();
  // the date range picked last on an Ads page, when it is one of this page's periods (7 / 14 / 30 days)
  adsKit(() => pkRangeAdopt(String(DPX.period), k => DP.PERIODS.includes(Number(k)), k => { DPX.period = Number(k); }));
  renderDaypart();
}

function renderDaypart() {
  if (!$('paneDaypart') || $('paneDaypart').classList.contains('hide')) return;
  const b = DPX.brand;
  $('dpBrand').value = b;
  if (typeof staRlBadge === 'function') staRlBadge();   // "Review list (N)": this page's open items
  // Each period chip says its own calendar days, ending on the last uploaded day (Stage 4).
  $('dpPeriod').classList.add('pk-dchips');
  // Stage 5: the Ads pages' seven ranges; this page's are the upload's last 7, 14 and 30 days, the others there but off.
  const offWhy = 'not on this page: it reads the last 7, 14 or 30 days of the hourly upload, ending on its last day';
  const off = k => adsKit(() => pkRangeOff(k, offWhy)) || '';
  $('dpPeriod').innerHTML = off('y') + DP.PERIODS.map(n => { const sp = dpSpan(b, n); return `<button class="segbtn${DPX.period === n ? ' on' : ''}" type="button" data-dpp="${n}" data-pkr="${n}" aria-pressed="${DPX.period === n}">${n} days${sp ? adsKit(() => pkChipDates('calendar', sp.from, sp.to)) : ''}</button>`; }).join('')
    + off('60') + off('lw') + off('13w');
  if (DP_F) DP_F.write();
  // Stage 5: with Demo data on (one brand), Auto opens as a preview — what the hourly job will do; nothing runs or is stored.
  const autoPrev = !!(DPX.demo && DPX.autoPrev && b !== 'ALL'), autoTry = !!(DPX.demo && b !== 'ALL');
  const modeNow = autoPrev ? 'auto' : dpMode(b);
  $('dpModeSeg').innerHTML = [['observe', 'Observe'], ['review', 'Review'], ['auto', 'Auto']].map(([k, t]) => `<button class="segbtn${modeNow === k ? ' on' : ''}" type="button" data-dpmode="${k}" aria-pressed="${modeNow === k}"${k === 'auto' ? (autoTry ? ' title="Demo data: see what Auto will do. Needs Sellora\'s hourly job on the new server."' : ' disabled title="Needs Sellora\'s hourly job on the new server."') : b === 'ALL' ? ' disabled title="A schedule is one brand\'s: pick Ridhi or Cotton Print Club"' : ''}>${t}${k === 'auto' ? (autoTry ? ' · preview' : ' 🔒') : ''}</button>`).join('');
  $('dpModeNote').textContent = autoPrev ? 'Auto · demo preview: each hour Sellora\'s job would apply that hour\'s bid change from the schedule below by itself and write it to PPC History. In the demo nothing runs; on real data Auto stays locked.'
    : dpMode(b) === 'observe' ? 'Observe: nothing is changed from here — switch to Review to save, send or apply.' : 'Auto: needs Sellora\'s hourly job on the new server.';
  adsAsOfPaint('dpAsOf', b === 'ALL' ? ['SP', 'CPC'] : [b], b);
  const upTxt = x => { const last = dpLast(x), up = DPX.hourly[x]; return `<span>${staBrandName(x)}: ${last ? `to <b>${staShortDay(last)}</b> · uploaded ${dpEsc(new Date(up.uploadedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}` : 'none uploaded'}</span>`; };
  $('dpDataLine').innerHTML = `<span class="ads-asof-h">Hourly data</span> ${(b === 'ALL' ? ['SP', 'CPC'] : [b]).map(upTxt).join(' · ')}`
    + ' <span>· hours and days are Amazon\'s marketplace time (US Pacific)</span>' + (dpWhereNote() ? ` <span>· ${dpWhereNote()}</span>` : '');
  $('dpDemoBtn').textContent = DPX.demo ? 'Back to real data' : 'Demo data';
  $('dpDemoBtn').setAttribute('aria-pressed', String(!!DPX.demo));
  $('dpUpBtn').disabled = !!DPX.demo || b === 'ALL';
  $('dpDemoNote').classList.toggle('hide', !DPX.demo);
  $('dpDemoNote').innerHTML = DPX.demo ? '<b>Demo data</b> — made-up hours, schedule and daily sales, to see the page. Kept on this page only: nothing is saved, uploaded, sent to the review list or to Amazon.'
    + (DPX.demoMsg ? ` <span class="sta-bad">${dpEsc(DPX.demoMsg)}</span>` : '') + ' <button type="button" class="sta-linkbtn" data-dpdemo="0">Back to real data</button>' : '';
  dscPaint();
  if (!dpHas(b)) { $('dpMain').innerHTML = dpEmptyHtml(b === 'ALL' ? 'SP' : b); return; }
  if (b === 'ALL') {
    // Both brands: the hours of both uploads together (the boxes, the heatmap, an hour's figures). ACoS has no one target to
    // colour by, and a schedule, its proposals and Amazon's rules are each brand's own.
    const sp = dpSpan(b, DPX.period), A = dpAgg(dpRowsOf(b), sp.from, sp.to, null), P = { list: [] };
    DPX.prop = null;
    $('dpMain').innerHTML = dpBoxesHtml(A, null, P) + dpHeatHtml(A, null, P, sp) + dpStripHtml(A, null, sp)
      + '<div class="card sta-msg dp-both" role="note"><b>Both brands</b>: the hours of both uploads together. Each brand has its own target, schedule and proposals: pick Ridhi or Cotton Print Club to colour ACoS by its target, edit its schedule or send changes.</div>';
    return;
  }
  const sched = dpSched(b), only = dpTicked(b, { cids: dpCidsNow(b) });
  const sp = dpSpan(b, DPX.period), A = dpAgg(dpRowsOf(b), sp.from, sp.to, only), L = dpLines(b, only);
  const P = dpPropose(b, dpTicked(b, sched), sched.cells || {}, { minSpend: DPX.minSpend, lift: DPX.lift, lines: dpLines(b, dpTicked(b, sched)) });
  DPX.prop = P;
  $('dpMain').innerHTML = dpBoxesHtml(A, L, P) + dpHeatHtml(A, L, P, sp) + dpStripHtml(A, L, sp)
    + dpEditorHtml(b) + dpPropHtml(b, P) + dpAmazonHtml(b);
  if (typeof pkTableKit === 'function') pkTableKit('dpPropTable', { page: 'daypart', act: ['Change'] });   // Stage 6: the proposals' frame
}
function dpEmptyHtml(b) {
  return `<div class="card dp-empty"><h3>Connect hourly data</h3><p>Dayparting reads Amazon's hourly campaign report for ${dpEsc(staBrandName(b))}. Nothing is shown until one is uploaded — Sellora makes up no hours.</p>`
    + '<ol><li>Amazon Ads console → <b>Reports</b> (Report Center) → <b>Create report</b>.</li><li>Ad product <b>Sponsored Products</b>, report category <b>Campaign</b>.</li>'
    + '<li><b>Time unit → Hourly</b>, the last 30 days (Amazon keeps hourly data for a limited time), CSV.</li><li>Download it, then <b>Upload hourly report</b> here, brand first.</li></ol>'
    + '<p><b>What it unlocks:</b> the hour-of-week heatmap (spend, sales, orders, ACoS, CVR, clicks), the hours worth bidding down or up, a saved schedule, and the increases sent to Amazon as schedule bid rules.</p>'
    + '<button type="button" class="sta-btn" data-dpup="1">Upload hourly report</button> <button type="button" class="ghost" data-dpdemo="1">See it with demo data</button></div>';
}
function dpBoxesHtml(A, L, P) {
  const acos = dpAcos(A.tot);
  const tgtTxt = L ? `target ${staPct(L.tgt)} · break-even ${staPct(L.be)}${L.src === 'list' ? ' (Lists & settings)' : L.src === 'mixed' ? ' (unit costs and Lists & settings)' : ''}` : 'no target';
  const cls = acos == null || !L ? '' : acos <= L.tgt ? 'is-ok' : acos >= L.be ? 'is-bad' : 'is-mid';
  // Window and scope after a money box's label (Stage 4): the period's calendar days and the brand.
  const sc = adsKit(() => pkScope(pkWinTxt('calendar', A.from, A.to), DPX.brand === 'ALL' ? 'both brands' : staBrandName(DPX.brand)));
  const box = (k, label, big, unit, q, head) => `<div class="adx-box sta-box dp-box" data-box="${k}"><div class="adx-l"><span>${label}${head || ''}</span></div><div class="sta-big"><b>${big}</b><span>${unit}</span></div><div class="sta-q">${q}</div></div>`;
  const nUp = P.list.filter(x => x.kind === 'strong').length, nDn = P.list.length - nUp;
  return '<div class="sta-boxes dp-boxes">'
    + box('sp', 'Ad spend', staMoney0(A.tot.sp), '', `${staShortDay(A.from)} – ${staShortDay(A.to)} · the campaigns in the schedule`, sc)
    + box('s', 'Ad sales', staMoney0(A.tot.s), '', `${staInt(A.tot.o)} orders (7-day) · ${staInt(A.tot.c)} clicks`, sc)
    + box('acos', 'ACoS', `<span class="dp-acos ${cls}">${staPct(acos)}</span>`, '', dpEsc(tgtTxt))
    + (DPX.brand === 'ALL' ? box('prop', 'Proposed hour changes', '—', '', 'Each brand\'s own: pick one') : box('prop', 'Proposed hour changes', staInt(P.list.length), P.list.length === 1 ? 'hour' : 'hours', `${staInt(nDn)} down or paused · ${staInt(nUp)} up · last 30 days`))
    + '</div>';
}
// A slot's value for a metric (null = no value).
function dpVal(x, m) { return m === 'acos' ? dpAcos(x) : m === 'cvr' ? dpCvr(x) : x[m] || 0; }
const dpFmt = (v, m) => (v == null ? '—' : m === 'acos' || m === 'cvr' ? staPct(v) : m === 'sp' || m === 's' ? staMoney0(v) : staInt(v));
// ACoS colour: green at or under target, amber between, red at or over break-even; grey no value; no target → the blue scale.
function dpAcosClass(acos, L) {
  if (acos == null) return 'dp-na';
  if (!L) return '';
  return acos <= L.tgt ? 'dp-good' : acos >= L.be ? 'dp-bad' : 'dp-mid';
}
function dpHeatHtml(A, L, P, sp) {
  const m = DPX.metric, cells = dpCellsNow(DPX.brand);
  const prop = new Map(P.list.map(x => [dpKey(x.d, x.h), x]));
  let max = 0;
  A.slot.forEach(r => r.forEach(x => { const v = dpVal(x, m); if (v != null && m !== 'acos' && v > max) max = v; }));
  const head = '<tr><th class="dp-hd"></th>' + Array.from({ length: 24 }, (_, h) => `<th class="dp-hh">${dpHH(h)}</th>`).join('') + '</tr>';
  const rows = A.slot.map((r, d) => `<tr><th class="dp-hd" scope="row">${DP_DAYS[d]}</th>` + r.map((x, h) => {
    const v = dpVal(x, m), sv = cells[dpKey(d, h)], pr = prop.get(dpKey(d, h)), on = DPX.sel && DPX.sel.d === d && DPX.sel.h === h;
    const amt = m === 'acos' ? '' : v != null && max > 0 ? ` style="--h:${(v / max).toFixed(3)}"` : '';
    const cls = ['dp-c', m === 'acos' ? dpAcosClass(v, L) || 'dp-amt' : v == null || v === 0 ? 'dp-na' : 'dp-amt', pr ? 'dp-prop' : '', on ? 'on' : ''].filter(Boolean).join(' ');
    const tip = `${DP_DAYS[d]} ${dpHH(h)}:00–${dpHH(h + 1 === 24 ? 0 : h + 1)}:00 Pacific · ${DP_METRICS.find(y => y[0] === m)[1]} ${dpFmt(v, m)}${sv != null ? ' · schedule ' + dpValTxt(sv) : ''}${pr ? ' · proposed ' + dpPctTxt(pr.ch) : ''}`;
    return `<td class="${cls}"${amt} tabindex="${on || (!DPX.sel && d === 0 && h === 0) ? 0 : -1}" data-dpd="${d}" data-dph="${h}" role="gridcell" aria-selected="${on}" title="${dpEsc(tip)}">`
      + (sv != null ? `<span class="dp-sv">${sv === 'P' ? 'P' : (sv > 0 ? '+' : '−') + Math.abs(sv)}</span>` : '') + '</td>';
  }).join('') + '</tr>').join('');
  const legend = m === 'acos' ? (L ? `<span><i class="dp-good"></i>at or under target ${staPct(L.tgt)}</span><span><i class="dp-mid"></i>between</span><span><i class="dp-bad"></i>at or over break-even ${staPct(L.be)}</span>` : '<span>No target: ACoS shown without colours</span>')
    : '<span><i class="dp-amt" style="--h:.15"></i>less</span><span><i class="dp-amt" style="--h:1"></i>more</span>';
  return `<div class="card sta-tcard dp-heatcard"><div class="sta-thead"><div class="tt"><b>Hour of the week</b><small>${staShortDay(sp.from)} – ${staShortDay(sp.to)} · Mon–Sun × 00–23, US Pacific (Amazon's marketplace time) · the campaigns in the schedule</small></div>`
    + `<div class="seg" role="group" aria-label="Metric">${DP_METRICS.map(([k, t]) => `<button class="segbtn${m === k ? ' on' : ''}" type="button" data-dpm="${k}" aria-pressed="${m === k}">${t}</button>`).join('')}</div></div>`
    + `<div class="dp-wrap"><table class="dp-heat" role="grid" aria-label="Hour-of-week heatmap">${head}${rows}</table></div>`
    + `<div class="dp-legend">${legend}<span><i class="dp-na"></i>no value</span><span><b class="dp-sv">+10</b> saved schedule</span><span><i class="dp-prop-k"></i>proposed</span><span class="sta-dash">click a cell or use the arrow keys</span></div></div>`;
}
function dpStripHtml(A, L, sp) {
  if (!DPX.sel) return '<div class="dp-strip sta-msg" id="dpStripBox">Pick an hour in the heatmap to see its figures.</div>';
  const { d, h } = DPX.sel, x = A.slot[d][h], n = A.nDays[d] || 1;
  const camps = [...dpTicked(DPX.brand, { cids: dpCidsNow(DPX.brand) })];
  let E = null;
  try { E = staEnt(DPX.brand); } catch (e) { E = null; }
  const ids = camps.map(id => (dpCampaigns(DPX.brand).find(c => c.id === id) || {}).cid).filter(Boolean);
  const budgets = ids.map(id => (E && E.cp && E.cp[id] ? Number(E.cp[id][2]) : NaN));
  const budget = budgets.length && budgets.every(v => v > 0) ? budgets.reduce((t, v) => t + v, 0) : null;
  const sv = dpCellsNow(DPX.brand)[dpKey(d, h)];
  const used = budget ? `${staPct(x.sp / n / budget * 100)} of the daily budget (${staMoney0(x.sp / n)} a ${DP_DAYS[d]} on average of ${staMoney0(budget)})` : 'daily budget not known (Amazon\'s campaign record)';
  return `<div class="dp-strip" id="dpStripBox" role="status"><b>${DP_DAYS[d]} ${dpHH(h)}:00–${dpHH((h + 1) % 24)}:00 Pacific</b>`
    + `<span>Spend <b>${staMoney(x.sp)}</b></span><span>Sales <b>${staMoney(x.s)}</b></span><span>Orders <b>${staInt(x.o)}</b></span>`
    + `<span>CVR <b>${staPct(dpCvr(x))}</b></span><span>ACoS <b class="dp-acos ${dpAcosClass(dpAcos(x), L)}">${staPct(dpAcos(x))}</b></span>`
    + `<span>Budget used in this hour: <b>${used}</b></span><span>Schedule: <b>${dpValTxt(sv == null ? '' : sv)}</b></span>`
    + `<span class="sta-dash">${staInt(n)} ${DP_DAYS[d]}${n === 1 ? '' : 's'} in ${staShortDay(sp.from)} – ${staShortDay(sp.to)}</span></div>`;
}
function dpEditorHtml(b) {
  const cells = dpCellsNow(b), ids = dpTicked(b, { cids: dpCidsNow(b) }), camps = dpCampaigns(b), sched = dpSched(b);
  const span = dpSpan(b, DP.PROPOSE_DAYS), A = dpAgg(dpRowsOf(b), span.from, span.to, ids);
  let n = 0, msp = 0, ms = 0;
  Object.keys(cells).forEach(k => { const [d, h] = k.split('|').map(Number); n++; msp += A.slot[d][h].sp; ms += A.slot[d][h].s; });
  const dirty = !!(DPX.draft && DPX.draft.brand === b), lock = dpMode(b) === 'observe';
  const grid = '<tr><th class="dp-hd"></th>' + Array.from({ length: 24 }, (_, h) => `<th class="dp-hh">${dpHH(h)}</th>`).join('') + '</tr>'
    + DP_DAYS.map((t, d) => `<tr><th class="dp-hd" scope="row">${t}</th>` + Array.from({ length: 24 }, (_, h) => {
      const v = cells[dpKey(d, h)];
      return `<td class="dp-e ${v == null ? '' : v === 'P' ? 'dp-e-p' : v > 0 ? 'dp-e-up' : 'dp-e-dn'}" data-dped="${d}|${h}" title="${t} ${dpHH(h)}:00 · ${dpValTxt(v == null ? '' : v)}">${v == null ? '' : v === 'P' ? 'P' : (v > 0 ? '+' : '−') + Math.abs(v)}</td>`;
    }).join('') + '</tr>').join('');
  const last = (sched.trail || []).slice(-1)[0];
  return `<div class="card dp-edcard"><div class="sta-thead"><div class="tt"><b>Schedule</b><small>${staBrandName(b)} · set an hour by clicking it, or drag across hours · Normal = the bid as it is</small></div>`
    + `<div class="seg dp-chips" role="group" aria-label="Set hours to">${DP_VALS.map(([v, t]) => `<button class="segbtn${String(DPX.chip) === String(v) ? ' on' : ''}" type="button" data-dpchip="${v}" aria-pressed="${String(DPX.chip) === String(v)}">${t}</button>`).join('')}</div></div>`
    + `<div class="dp-wrap"><table class="dp-heat dp-ed${lock ? ' dp-lock' : ''}" aria-label="Schedule editor">${grid}</table></div>`
    + '<div class="dp-edrow"><div class="dp-cps"><b>Campaigns in this schedule</b>'
    + camps.map(c => `<label class="dp-cp"><input type="checkbox" class="sta-cb" data-dpcp="${dpEsc(c.id)}"${ids.has(c.id) ? ' checked' : ''}${lock ? ' disabled' : ''}> ${dpEsc(c.cn || c.cid)} <small class="sta-dash">${staMoney0(c.sp)} · 30 days${c.cid ? '' : ' · no id in the report'}</small></label>`).join('') + '</div>'
    + `<div class="dp-prev"><b>Preview</b><span>${staInt(n)} hour${n === 1 ? '' : 's'} of the week changed</span><span>${staInt(ids.size)} campaign${ids.size === 1 ? '' : 's'} affected</span>`
    + `<span>Last 30 days in those hours: ${staMoney0(msp)} spend · ${staMoney0(ms)} sales${msp ? ' · ACoS ' + staPct(ms > 0 ? msp / ms * 100 : null) : ''}</span>`
    + `<span class="sta-dash">${last ? `Saved by ${dpEsc(ppchName(last))} · ${dpEsc(ppchDevName(last))} · ${dpEsc(new Date(last.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}` : 'Not saved yet'}</span>`
    + `<div class="btns"><button type="button" class="ghost" data-dped-discard="1"${dirty ? '' : ' disabled'}>Discard</button><button type="button" class="sta-btn" data-dped-save="1"${dirty && !lock ? '' : ' disabled'}>Save</button></div></div></div></div>`;
}
function dpPropHtml(b, P) {
  const lock = dpMode(b) === 'observe';
  const rows = P.list.map(x => `<tr><td>${DP_DAYS[x.d]}</td><td class="num">${dpHH(x.h)}:00</td><td>${staBadge(dpPctTxt(x.ch), x.kind === 'strong' ? 'ok' : 'bad')}</td>`
    + `<td class="dp-find">${dpEsc(x.finding)} <button type="button" class="sta-linkbtn pk-dlink" data-dpdr="${x.d}|${x.h}">Details</button></td><td class="num">${staMoney(x.sp)}</td><td class="num">${staMoney(x.s)}</td><td class="num">${staPct(x.acos)}</td><td class="num">${staPct(x.cvr)}</td><td class="num">${staPct(x.dCvr)}</td></tr>`).join('');
  return `<div class="card sta-tcard dp-propcard"><div class="sta-thead"><div class="tt"><b>Hourly proposal</b><small>last 30 days of the upload (${staShortDay(P.span.from)} – ${staShortDay(P.span.to)}) · the campaigns in the saved schedule · only hours Normal there</small></div>`
    + `<div class="dp-knobs"><label>Min spend a slot $<input id="dpMin" type="number" min="0.5" step="0.5" value="${DPX.minSpend}"></label><label>Strong: CVR above the weekday by <input id="dpLift" type="number" min="5" max="300" step="5" value="${DPX.lift}">%</label></div></div>`
    + (P.why ? `<div class="sta-tgtwarn dp-why" role="note"><div>${dpEsc(P.why)}</div></div>` : '')
    + `<div class="sta-wrap"><table id="dpPropTable" class="xl dp-prop"><thead><tr><th>Weekday</th><th class="num">Hour</th><th>Change</th><th>Finding</th><th class="num">Spend</th><th class="num">Sales</th><th class="num">ACoS</th><th class="num">CVR</th><th class="num">Weekday CVR</th></tr></thead>`
    + `<tbody>${rows || '<tr><td colspan="9" class="muted" style="padding:14px">No hour stands out: nothing to change.</td></tr>'}</tbody></table></div>`
    + `<div class="sta-more"><button type="button" class="sta-btn" data-dpprop="apply"${P.list.length && !lock ? '' : ' disabled'}>Apply to schedule</button>`
    + `<button type="button" class="ghost" data-dpprop="review"${P.list.length && !lock ? '' : ' disabled'}>Send to review</button><span class="sta-dash" id="dpPropNote">${dpEsc(DPX.msg || '')}</span></div></div>`;
}
// Apply to Amazon: the increases as rules (the button, or what it waits for), the decreases for the hourly job, and the steps.
function dpAmazonHtml(b) {
  const sched = dpSched(b), cells = sched.cells || {}, ids = dpTicked(b, sched);
  const up = dpRules(b, cells, ids, 'up'), dn = dpRules(b, cells, ids, 'down');
  const steps = staApplySteps(), left = steps.filter(s => !s.ok), lock = dpMode(b) === 'observe';
  const applyBtn = `<button type="button" class="sta-btn" data-dpamz="1"${up.length && !left.length && !lock ? '' : ' disabled'}>Apply to Amazon</button>`;
  const missing = left.length ? `<div class="dp-locked"><b>Apply to Amazon is locked</b> — waiting for: <ul>${left.map(s => `<li>${dpEsc(s.t)} — <span class="sta-dash">${dpEsc(s.who)}</span></li>`).join('')}</ul></div>` : '';
  const items = ST_RL.items.filter(x => x.kind === 'daypart' && x.brand === b && ['approved', 'applying', 'applied', 'failed', 'undone'].includes(x.status));
  const appr = sched.status === 'approved' && sched.approved;
  const ruleLi = r => `<li><b>${dpEsc(dpDaysTxt(r.days))} ${dpHH(r.start)}:00–${dpHH(r.end)}:00</b> ${dpPctTxt(r.v)} <span class="sta-dash">· ${staInt(r.cnames.length)} campaign${r.cnames.length === 1 ? '' : 's'}</span></li>`;
  return `<div class="card dp-amzcard"><div class="sta-thead"><div class="tt"><b>Apply to Amazon</b><small>the SAVED schedule · ${staBrandName(b)} · US Pacific</small></div></div><div class="dp-amz">`
    + `<section><h4>Increases → Amazon's schedule bid rules</h4>${up.length ? `<ul class="dp-rules">${up.map(ruleLi).join('')}</ul>` : '<p class="sta-dash">No +10% / +20% hours in the saved schedule.</p>'}`
    + `${applyBtn}${missing}${items.length ? `<ul class="dp-items">${items.map(x => `<li>${staRlChip(x)} ${dpEsc(x.what)}${x.status === 'applied' ? ` <button type="button" class="sta-btn sm dim" data-dpundo="${dpEsc(x.id)}">Undo</button>` : ''}${x.err ? ` <span class="sta-bad">${dpEsc(x.err)}</span>` : ''}</li>`).join('')}</ul>` : ''}</section>`
    + `<section><h4>Decreases and pauses → Sellora's hourly job</h4><p class="sta-dash">Amazon's rules can raise a bid but not lower it, so −10%, −20% and Paused wait for Sellora's own hourly job. Nothing is sent.</p>`
    + `${dn.length ? `<ul class="dp-rules">${dn.map(ruleLi).join('')}</ul>` : '<p class="sta-dash">No decreases or pauses in the saved schedule.</p>'}`
    + (appr ? `<div class="dp-wait">${staBadge('Approved', 'ok')} Waiting for Sellora's hourly job (new server) · approved by ${dpEsc(sched.approved.by || '')} ${dpEsc(new Date(sched.approved.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div>` : '')
    + `<button type="button" class="ghost" data-dpappr="1"${dn.length && !lock ? '' : ' disabled'}>Approve for the hourly job</button></section>`
    + `<section><h4>Set it in Amazon (works today)</h4><pre class="dp-steps" id="dpSteps">${dpEsc(dpStepsText(b, up))}</pre><button type="button" class="ghost" data-dpcopy="1"${up.length ? '' : ' disabled'}>Copy</button></section>`
    + '</div></div>';
}
// The increase rules as steps for the Ads console, by hand.
function dpStepsText(b, up) {
  if (!up.length) return 'No increases in the saved schedule.';
  return [`Amazon Ads console → Campaign manager → Sponsored Products → Rules → Create rule → Schedule-based bidding (${staBrandName(b)}).`,
    'Times are the marketplace\'s (US Pacific).', ''].concat(up.map((r, i) => `${i + 1}. "${r.name}"\n   Days: ${dpDaysTxt(r.days)} · from ${dpHH(r.start)}:00 to ${r.end >= 24 ? '23:59' : dpHH(r.end) + ':00'}\n   Increase bids by ${r.v}%\n   Campaigns: ${r.cnames.join('; ')}`)).join('\n');
}

/* ---------- 8. the dialogs ---------- */
function dpUpOpen() {
  if (DPX.demo) { dpDemoRefuse('Uploading'); renderDaypart(); return; }
  DPX.up = { brand: DPX.brand, res: null, file: '' };
  $('dpUpDlg').classList.remove('hide');
  dpUpDraw();
}
function dpUpDraw() {
  const U = DPX.up;
  $('dpUpBrand').querySelectorAll('[data-b]').forEach(x => { x.classList.toggle('on', x.dataset.b === U.brand); x.setAttribute('aria-pressed', String(x.dataset.b === U.brand)); });
  const R = U.res;
  $('dpUpBody').innerHTML = '<div class="sta-f"><label for="dpUpFile">Sponsored Products campaign report, Time unit Hourly (CSV, or .xlsx)</label><input id="dpUpFile" type="file" accept=".csv,.txt,.tsv,.xlsx"'
    + `${U.brand ? '' : ' disabled'}><small>Ads console → Reports → Create report → Sponsored Products · Campaign · Time unit <b>Hourly</b>.</small></div>`
    + (!R ? '' : !R.ok ? `<div class="sta-check bad">${dpEsc(R.err)}</div>`
      : `<div class="dp-upsum"><b>${dpEsc(U.file)}</b><span>${staInt(R.read)} hourly rows · ${staShortDay(R.from)} – ${staShortDay(R.to)} · ${staInt(R.campaigns)} campaign${R.campaigns === 1 ? '' : 's'}${R.skipped ? ` · ${staInt(R.skipped)} lines skipped (totals, blank)` : ''}</span>`
        + `<span>Saved with what is kept: ${staInt(R.merge.added)} new, ${staInt(R.merge.replaced)} replaced (same date, hour and campaign) — never added twice.</span>`
        + (R.other ? `<span class="sta-bad">Most campaigns of this file belong to ${dpEsc(staBrandName(U.brand === 'SP' ? 'CPC' : 'SP'))} in Sellora's records — check the brand.</span>` : '')
        + `<div class="btns"><button type="button" class="sta-btn" data-dpupsave="1">Save</button></div></div>`);
  $('dpUpNote').textContent = U.brand ? 'Hours are read as Amazon writes them: the marketplace\'s time (US Pacific).' : 'Pick the brand first.';
}
async function dpUpFile(file) {
  const U = DPX.up;
  U.file = file.name;
  try {
    const R = dpParse(await dpReadFile(file), U.brand, dpKnown());
    if (R.ok) R.merge = dpMerge(dpRowsOf(U.brand), R.rows);
    U.res = R;
  } catch (e) { U.res = { ok: false, err: 'Could not read the file: ' + (e.message || e) }; }
  dpUpDraw();
}
async function dpUpSave() {
  const U = DPX.up, R = U && U.res;
  if (!R || !R.ok) return;
  try {
    await dpSaveHourly(U.brand, R.merge.rows, { file: U.file, from: R.from, to: R.to });
    DPX.brand = U.brand;
    $('dpUpDlg').classList.add('hide');
    renderDaypart();
  } catch (e) { $('dpUpNote').textContent = 'Could not save: ' + (e.message || e); }
}
// The Apply confirm dialog: every rule (days, hours, %, campaigns), the campaigns Amazon may refuse, the dry run first.
function dpApOpen() {
  if (DPX.demo) { dpDemoRefuse('Apply to Amazon'); renderDaypart(); return; }
  const b = DPX.brand, sched = dpSched(b), ids = dpTicked(b, sched);
  DPX.ap = { brand: b, rules: dpRules(b, sched.cells || {}, ids, 'up'), dry: null, busy: false };
  $('dpApDlg').classList.remove('hide');
  dpApDraw();
}
function dpApDraw() {
  const P = DPX.ap, elig = dpElig(P.brand, new Set(P.rules.flatMap(r => r.cids)));
  const left = staApplySteps().filter(s => !s.ok);
  const res = P.dry ? new Map(P.dry.results.map(x => [x.rule.key, x])) : new Map();
  $('dpApBody').innerHTML = `<p>${staInt(P.rules.length)} schedule bid rule${P.rules.length === 1 ? '' : 's'} for ${dpEsc(staBrandName(P.brand))}, in the marketplace's time (US Pacific):</p>`
    + `<table class="xl dp-aptbl"><thead><tr><th>Rule</th><th>Days</th><th>Hours</th><th class="num">Bids</th><th>Campaigns</th><th>Dry run</th></tr></thead><tbody>${P.rules.map(r => {
      const x = res.get(r.key);
      return `<tr><td>${dpEsc(r.name)}</td><td>${dpEsc(dpDaysTxt(r.days))}</td><td>${dpHH(r.start)}:00–${dpHH(r.end)}:00</td><td class="num">+${r.v}%</td><td>${dpEsc(r.cnames.join(', '))}${r.noId ? ` <small class="sta-bad">${r.noId} without an id: left out</small>` : ''}</td>`
        + `<td>${!x ? '<span class="sta-dash">not run yet</span>' : x.ok ? `<span class="sta-ok">would: ${dpEsc(x.would || 'create the rule')}</span>` : `<span class="sta-bad">${dpEsc(x.error)}</span>`}</td></tr>`;
    }).join('')}</tbody></table>`
    + (elig.length ? `<div class="sta-tgtwarn dp-elig" role="note"><div><b>Amazon may refuse:</b> rule-based bidding asks for campaigns running 10+ days, a daily budget of $10+ and 10+ orders in 30 days (unconfirmed whether this holds for schedule rules).<ul>${elig.map(e => `<li>${dpEsc(e.cn)} — ${dpEsc(e.why.join('; '))}</li>`).join('')}</ul></div></div>` : '')
    + (left.length ? `<div class="dp-locked"><b>Apply to Amazon is locked</b> — waiting for: <ul>${left.map(s => `<li>${dpEsc(s.t)} — <span class="sta-dash">${dpEsc(s.who)}</span></li>`).join('')}</ul></div>` : '');
  const dryOk = P.dry && P.dry.results.length && P.dry.results.every(x => x.ok);
  $('dpApDry').disabled = !!left.length || P.busy || !P.rules.length;
  $('dpApReal').disabled = !!left.length || P.busy || !dryOk || ADS_CFG.dryRun;
  $('dpApReal').title = ADS_CFG.dryRun ? 'The Apply switch is set to dry run (config/adsApply dryRun): only "would"' : dryOk ? 'Creates the rules at Amazon now, with an Undo that pauses each one' : 'Run the dry run first';
  $('dpApNote').textContent = P.msg || (left.length ? '' : 'Dry run first: Amazon is asked, nothing changes. Then Apply for real.');
}
async function dpApRun(dry) {
  const P = DPX.ap;
  if (!P || P.busy) return;
  P.busy = true;
  P.msg = dry ? 'Asking Amazon (dry run)…' : 'Creating the rules at Amazon…';
  dpApDraw();
  const r = await dpApply(P.rules, dry);
  P.busy = false;
  P.msg = r.msg;
  if (dry) P.dry = r;
  dpApDraw();
  if (!dry) renderDaypart();
}
function dpLegendOpen() {
  $('dpLegendBody').innerHTML = [
    ['The data', 'Only the Sponsored Products campaign report with Time unit Hourly that a person uploads (Ads console → Reports). No hour column: the file is refused. Uploading again replaces the rows with the same brand, date, hour and campaign — never adds them twice.'],
    ['The time zone', 'Every hour and day is Amazon\'s marketplace time, US Pacific, as the report writes it — not this computer\'s.'],
    ['The figures', 'Spend, 7-day sales, 7-day orders and clicks of the campaigns in the schedule, over the period picked (7, 14 or 30 days ending on the last uploaded day). ACoS = spend ÷ sales; CVR = orders ÷ clicks. The heatmap\'s cells add up to the boxes.'],
    ['Target and break-even', 'Each campaign\'s own from the products\' unit costs where Sellora has them, else the brand\'s target in Lists & settings, weighted by each campaign\'s spend. No target: ACoS is shown without colours and no strong hour is proposed.'],
    ['Weak hours', `A slot (weekday × hour, last 30 days) with at least $${DPX.minSpend} of spend and ACoS above break-even → −20%; with no sales at all → Paused. Without a break-even, only ACoS over ${DP.LOSS}% (or no sales). At most ${DP.WEAK_MAX} a weekday, highest ACoS first.`],
    ['Strong hours', `At least $${DPX.minSpend} of spend, CVR at least ${DPX.lift}% above that weekday's CVR, and ACoS within the target → +10%. At most ${DP.STRONG_MAX} a weekday. Only hours Normal in the saved schedule are proposed.`],
    ['What reaches Amazon', 'Nothing, until Search Term Analysis\'s Apply switches allow it (the Apply switch and your Apply right). Then only the INCREASES of the saved schedule, as Amazon\'s schedule bid rules — a dry run first, then for real, each rule recorded in PPC History with an Undo that pauses it. Decreases and pauses cannot be set by Amazon\'s rules: they wait, approved, for Sellora\'s hourly job on the new server. "Set it in Amazon" lists the same rules as steps to make by hand, today.'],
  ].concat(dscLegendHtml()).map(([t, x]) => `<h4>${t}</h4><p>${dpEsc(x)}</p>`).join('');
  $('dpLegend').classList.remove('hide');
}
// Export: every slot of the heatmap, with the schedule and the proposal.
function dpCsv() {
  const b = DPX.brand;
  if (!dpHas(b)) return;
  const sp = dpSpan(b, DPX.period), A = dpAgg(dpRowsOf(b), sp.from, sp.to, dpTicked(b, { cids: dpCidsNow(b) })), cells = dpCellsNow(b);
  const prop = new Map(((DPX.prop || {}).list || []).map(x => [dpKey(x.d, x.h), x]));
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Brand', 'Weekday', 'Hour (Pacific)', 'Spend', 'Sales', 'Orders', 'Clicks', 'ACoS %', 'CVR %', 'Schedule', 'Proposed'].join(',')];
  A.slot.forEach((r, d) => r.forEach((x, h) => lines.push([staBrandName(b), DP_DAYS[d], dpHH(h) + ':00', dpRound2(x.sp), dpRound2(x.s), x.o, x.c,
    dpAcos(x) == null ? '' : dpAcos(x).toFixed(1), dpCvr(x) == null ? '' : dpCvr(x).toFixed(1), dpValTxt(cells[dpKey(d, h)] == null ? '' : cells[dpKey(d, h)]),
    prop.has(dpKey(d, h)) ? dpPctTxt(prop.get(dpKey(d, h)).ch) : ''].map(cell).join(','))));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = `dayparting-${b}-${sp.from}-to-${sp.to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- 9. the schedule: edit, save, discard; the proposal into it ---------- */
function dpDraft() {
  const b = DPX.brand, s = dpSched(b);
  if (!DPX.draft || DPX.draft.brand !== b) DPX.draft = { brand: b, cells: Object.assign({}, s.cells || {}), cids: s.cids ? s.cids.slice() : null };
  return DPX.draft;
}
function dpSetCell(d, h, v) {
  const D = dpDraft(), k = dpKey(d, h);
  if (v === '' || v == null) delete D.cells[k]; else D.cells[k] = v;
}
const dpChipVal = s => (s === '' ? '' : s === 'P' ? 'P' : Number(s));
// Save the draft: the cells and the campaigns, one trail step (who, which device, when). A schedule that changes leaves any
// earlier "approved for the hourly job" behind: it is approved again from the new one.
async function dpSave() {
  const D = DPX.draft;
  if (!D) return '';
  const changed = Object.keys(D.cells).length;
  await dpSaveSched(D.brand, { cells: D.cells, cids: D.cids, status: 'saved', approved: null, savedAt: Date.now() }, 'saved', { hours: changed });
  DPX.draft = null;
  return `Saved: ${changed} hour${changed === 1 ? '' : 's'} of the week changed.`;
}
function dpDiscard() { DPX.draft = null; }
// The proposal into the saved schedule (the draft first, then saved, one trail step).
async function dpPropToSchedule() {
  const P = DPX.prop;
  if (!P || !P.list.length) return '';
  const D = dpDraft();
  P.list.forEach(x => { D.cells[dpKey(x.d, x.h)] = x.ch; });
  const n = Object.keys(D.cells).length;
  await dpSaveSched(D.brand, { cells: D.cells, cids: D.cids, status: 'saved', approved: null, savedAt: Date.now() }, 'proposal-applied', { hours: P.list.length });
  DPX.draft = null;
  return `${P.list.length} proposed hour${P.list.length === 1 ? '' : 's'} put into the schedule (${n} changed in all).`;
}
// The proposal to the review list: one item per rule it makes (kind 'daypart'), like every other review item.
/* DETAILS (3 Dec 2026, the page kit): a proposal row (one weekday hour) opens the details drawer — the finding, the change
   (one schedule rule for that hour over the campaigns of the saved schedule) with Apply / review, every campaign it covers
   with its state, budget and that hour's figures over the 30 days and the last 7, the advertised ASINs and the history.
   Amazon's bulk sheet has no hour schedule, and Amazon's rules raise bids only: the drawer says both, per change. */
function dpDrOpen(dh) {
  const P = DPX.prop, b = DPX.brand;
  const [d, h] = String(dh).split('|').map(Number);
  const x = P && P.list.find(y => y.d === d && y.h === h);
  if (!x) return null;
  const sched = dpSched(b), ids = dpTicked(b, sched), camps = dpCampaigns(b).filter(c => ids.has(c.id));
  const rule = dpRules(b, { [dpKey(d, h)]: x.ch }, ids, 'all')[0];
  if (!rule) return null;
  const up = rule.v > 0, open = dpItemFor(rule), item = open || dpItem(rule, 'review', 'proposal');
  const slot = `${DP_DAYS[d]} ${dpHH(h)}:00–${dpHH(h + 1)}:00 (Pacific)`;
  const own = open ? [] : [{ act: 'dp', rule, item, what: `${dpPctTxt(x.ch)} bids · ${slot}`, where: `${staInt(camps.length)} campaign${camps.length === 1 ? '' : 's'} of the saved schedule`,
    now: 'Bids as set', after: `${dpPctTxt(x.ch)} on ${DP_DAYS[d]}s at ${dpHH(h)}:00`, on: true, note: x.finding,
    bulkSkip: 'Amazon\'s bulk sheet has no hour schedule',
    noCall: up ? (rule.cids.length ? '' : 'no campaign id on record') : 'Amazon\'s rules raise bids only: a decrease or pause waits for Sellora\'s hourly job' }];
  const sp = dpSpan(b, DP.PROPOSE_DAYS), rows = dpRowsOf(b);
  const at = (from, to, only) => { if (!from) return null; const A = dpAgg(rows, from, to, only); const s0 = A.slot[d][h]; return s0 && (s0.c || s0.sp || s0.i) ? s0 : null; };
  const from7 = sp ? dpDay(sp.to, -6) : '';
  const E = pkEnt(b) || {};
  const where = camps.map(c => {
    const rec = c.cid ? (E.cp || {})[c.cid] : null, one = new Set([c.id]);
    return { cid: c.cid || c.id, ag: '', cn: c.cn || c.id, agn: 'Campaign level', level: 'cp', sku: '', asin: '', cpSt: rec ? pkState(rec[1]) : '', agSt: '', budget: rec && pkHas(rec[2]) ? Number(rec[2]) : null,
      own: { label: 'Campaign', st: '' }, bid: null, w: pkFigs(at(sp && sp.from, sp && sp.to, one)), d7: pkFigs(at(from7, sp && sp.to, one)),
      d7Why: 'No click in this hour in the last 7 days of the upload', covered: open ? 'In the review list already' : `In the rule: ${dpPctTxt(x.ch)}`,
      act: { act: 'none', opts: ['none'], now: rec ? 'Campaign ' + pkState(rec[1]) : (c.cid ? 'Campaign not in Amazon\'s record' : 'No campaign id in the upload'), after: dpPctTxt(x.ch) + ' in this hour', note: c.cid ? '' : 'No campaign id: Amazon\'s rule cannot name it' } };
  });
  const W = { win: sp ? `${DP.PROPOSE_DAYS} days of the upload, ${pkRange(sp.from, sp.to)} · ${DP_DAYS[d]}s at ${dpHH(h)}:00` : 'Not uploaded', d7: sp ? `Last 7 days of the upload, ${pkRange(from7, sp.to)}` : '' };
  const all = at(sp && sp.from, sp && sp.to, ids), last7 = at(from7, sp && sp.to, ids);
  const numbers = pkNumbersHtml({ label: W.win, m: pkFigs(all) }, { label: W.d7, m: pkFigs(last7), why: 'No click in this hour in the last 7 days of the upload' },
    Object.assign([['CVR this hour', pkPct(x.cvr)], ['CVR, the weekday', pkPct(x.dCvr)], ['ACoS this hour', pkPct(x.acos)]], { label: 'Against the rest of the day' }));
  const history = pkHistoryHtml(y => y.brand === b && y.kind === 'daypart', 'No dayparting rule sent from Sellora yet.');
  const why = `<p>${staBadge(dpPctTxt(x.ch), x.kind === 'strong' ? 'ok' : 'bad')} ${dpEsc(x.finding)}</p>` + (open ? `<p class="pk-dim">This rule is already in the review list (${dpEsc(open.status)}).</p>` : '')
    + (dpMode(b) === 'observe' ? '<p class="pk-dim">The schedule is in Observe mode: nothing is changed from it.</p>' : '');
  return pkRecOpen({ key: 'dp:' + b + '|' + dh, brand: b, reason: 'dayparting', title: `${DP_DAYS[d]} ${dpHH(h)}:00 · ${dpPctTxt(x.ch)}`, sub: `${staBrandName(b)} · ${staInt(camps.length)} campaign${camps.length === 1 ? '' : 's'} · US Pacific`,
    why, own, rows: where, win: W.win, d7: W.d7, numbers, history, advertised: camps.map(c => String(c.cid)).filter(Boolean), winShort: '30 d',
    demo: () => !!DPX.demo,
    apply: async (l, dry) => {
      const res = await dpApply(l.map(c => c.rule).filter(Boolean), dry);
      return { msg: res.msg, results: (res.results || []).map(r => ({ ok: r.ok, would: r.would, error: r.error })) };
    },
    review: async l => {
      let n = 0;
      for (const c of l) { if (!dpItemFor(c.rule)) { await staRlSave(dpItem(c.rule, 'review', 'proposal')); n++; } }
      return `${n} rule${n === 1 ? '' : 's'} sent to the review list${n < l.length ? ` (${l.length - n} already there)` : ''}.`;
    },
    done: () => renderDaypart(), reopen: () => dpDrOpen(dh), whereEmpty: 'No campaign in the saved schedule.' });
}
async function dpPropToReview() {
  if (DPX.demo) return dpDemoRefuse('Send to review (the shared review list)');
  const P = DPX.prop, b = DPX.brand;
  if (!P || !P.list.length) return '';
  const cells = {};
  P.list.forEach(x => { cells[dpKey(x.d, x.h)] = x.ch; });
  const rules = dpRules(b, cells, dpTicked(b, dpSched(b)), 'all');
  let n = 0;
  for (const r of rules) {
    if (ST_RL.items.some(x => x.kind === 'daypart' && x.key === 'dp:' + r.key && ['review', 'approved'].includes(x.status))) continue;
    await staRlSave(dpItem(r, 'review', 'proposal'));
    n++;
  }
  return `${n} rule${n === 1 ? '' : 's'} sent to the review list${n < rules.length ? ` (${rules.length - n} already there)` : ''}.`;
}
// Decreases and pauses: approved for the hourly job (saved with the schedule, one trail step); nothing is sent.
async function dpApprove() {
  const b = DPX.brand, s = dpSched(b), dn = dpRules(b, s.cells || {}, dpTicked(b, s), 'down');
  if (!dn.length) return '';
  await dpSaveSched(b, { status: 'approved', approved: { at: Date.now(), by: staWho(ME.email), rules: dn.map(r => ({ days: r.days, start: r.start, end: r.end, v: r.v, cids: r.cids })) } }, 'approved', { rules: dn.length });
  return `${dn.length} decrease rule${dn.length === 1 ? '' : 's'} approved — waiting for Sellora's hourly job (new server). Nothing was sent to Amazon.`;
}

/* ---------- 10. the listeners, once ---------- */
function dpWire() {
  if (DPX.wired) return;
  DPX.wired = true;
  const pane = $('paneDaypart');
  const say = async (p) => { try { DPX.msg = await p; } catch (e) { DPX.msg = 'Could not save: ' + (e.message || e); } renderDaypart(); };
  $('dpBrand').addEventListener('change', e => { DPX.brand = e.target.value; DPX.draft = null; DPX.sel = null; renderDaypart(); });
  // Stage 5: the brand, period and measure in the address ("#daypart?brand=ALL&period=14") and the saved views.
  DP_F = (typeof pkFilters === 'function') ? pkFilters('daypart', {
    form: { brand: 'dpBrand' },
    get: () => ({ brand: DPX.brand, period: String(DPX.period), metric: DPX.metric }),
    set: (o, reset) => {
      if (['SP', 'CPC', 'ALL'].includes(o.brand)) { DPX.brand = o.brand; DPX.draft = null; DPX.sel = null; }
      if (DP.PERIODS.includes(Number(o.period))) DPX.period = Number(o.period); else if (reset) DPX.period = 30;
      if (DP_METRICS.some(m => m[0] === o.metric)) DPX.metric = o.metric;
    },
    def: { brand: 'SP', period: '30', metric: 'sp' },
    views: 'dpViews', redraw: renderDaypart,
  }) : null;
  $('dpUpBtn').addEventListener('click', dpUpOpen);
  $('dpLegendBtn').addEventListener('click', dpLegendOpen);
  if ($('dpRlBtn')) $('dpRlBtn').addEventListener('click', () => staRlOpen('daypart'));   // the review list on Dayparting's view
  $('dpCsv').addEventListener('click', dpCsv);
  $('dpDemoBtn').addEventListener('click', () => dpDemoSet(!DPX.demo));
  pane.addEventListener('click', e => {
    // a proposal row: its Details link, or a click on the row itself (not on a control)
    const prow = !e.target.closest('a,button,input,select,label,summary,th') && e.target.closest('table.dp-prop tbody tr');
    const dr = e.target.closest('[data-dpdr]') || (prow ? prow.querySelector('[data-dpdr]') : null);
    if (dr) { dpDrOpen(dr.dataset.dpdr); return; }
    const t = e.target.closest('[data-dpp],[data-dpm],[data-dpmode],[data-dpd],[data-dpchip],[data-dped-save],[data-dped-discard],[data-dpprop],[data-dpamz],[data-dpappr],[data-dpcopy],[data-dpundo],[data-dpup],[data-dpdemo]');
    if (!t) return;
    if (t.dataset.dpdemo != null) { dpDemoSet(t.dataset.dpdemo === '1'); return; }
    if (t.dataset.dpp) { DPX.period = Number(t.dataset.dpp); renderDaypart(); }
    else if (t.dataset.dpm) { DPX.metric = t.dataset.dpm; renderDaypart(); }
    else if (t.dataset.dpmode) {
      if (t.dataset.dpmode === 'auto') { if (DPX.demo && DPX.brand !== 'ALL') { DPX.autoPrev = !DPX.autoPrev; renderDaypart(); } }
      else { DPX.autoPrev = false; say(dpSaveSched(DPX.brand, { mode: t.dataset.dpmode }, 'mode', { mode: t.dataset.dpmode }).then(() => '')); }
    }
    else if (t.dataset.dpd != null && t.dataset.dph != null) { DPX.sel = { d: Number(t.dataset.dpd), h: Number(t.dataset.dph) }; renderDaypart(); dpFocusSel(); }
    else if (t.dataset.dpchip != null) { DPX.chip = dpChipVal(t.dataset.dpchip); renderDaypart(); }
    else if (t.dataset.dpedSave) say(dpSave());
    else if (t.dataset.dpedDiscard) { dpDiscard(); renderDaypart(); }
    else if (t.dataset.dpprop === 'apply') say(dpPropToSchedule());
    else if (t.dataset.dpprop === 'review') say(dpPropToReview());
    else if (t.dataset.dpamz) dpApOpen();
    else if (t.dataset.dpappr) say(dpApprove());
    else if (t.dataset.dpcopy) { try { navigator.clipboard.writeText($('dpSteps').textContent); t.textContent = 'Copied'; } catch (x) { t.textContent = 'Select the text and copy it'; } }
    else if (t.dataset.dpundo) say(dpUndo(t.dataset.dpundo));
    else if (t.dataset.dpup) dpUpOpen();
  });
  // The schedule editor: click or drag sets hours to the chip picked.
  pane.addEventListener('pointerdown', e => {
    const c = e.target.closest('[data-dped]');
    if (!c || dpMode(DPX.brand) === 'observe') return;
    DPX.drag = true;
    const [d, h] = c.dataset.dped.split('|').map(Number);
    dpSetCell(d, h, DPX.chip);
    renderDaypart();
  });
  pane.addEventListener('pointerover', e => {
    if (!DPX.drag) return;
    const c = e.target.closest('[data-dped]');
    if (!c) return;
    const [d, h] = c.dataset.dped.split('|').map(Number);
    if (dpCellsNow(DPX.brand)[dpKey(d, h)] === DPX.chip || (DPX.chip === '' && dpCellsNow(DPX.brand)[dpKey(d, h)] == null)) return;
    dpSetCell(d, h, DPX.chip);
    renderDaypart();
  });
  document.addEventListener('pointerup', () => { DPX.drag = false; });
  pane.addEventListener('change', e => {
    if (e.target.dataset.dpcp != null) {
      const D = dpDraft(), all = dpCampaigns(DPX.brand).map(c => c.id), cur = new Set(D.cids && D.cids.length ? D.cids : all);
      if (e.target.checked) cur.add(e.target.dataset.dpcp); else cur.delete(e.target.dataset.dpcp);
      D.cids = [...cur];
      renderDaypart();
    } else if (e.target.id === 'dpMin') { DPX.minSpend = Math.max(0.5, Number(e.target.value) || DP.MIN_SPEND); renderDaypart(); }
    else if (e.target.id === 'dpLift') { DPX.lift = Math.min(300, Math.max(5, Number(e.target.value) || DP.LIFT)); renderDaypart(); }
  });
  // Arrow keys move the strip's slot.
  pane.addEventListener('keydown', e => {
    if (!e.target.closest || !e.target.closest('.dp-heatcard [data-dpd]')) return;
    const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!mv && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const s = DPX.sel || { d: Number(e.target.dataset.dpd), h: Number(e.target.dataset.dph) };
    DPX.sel = mv ? { d: (s.d + mv[0] + 7) % 7, h: (s.h + mv[1] + 24) % 24 } : s;
    renderDaypart();
    dpFocusSel();
  });
  // The dialogs.
  $('dpUpBrand').addEventListener('click', e => { const x = e.target.closest('[data-b]'); if (x && DPX.up) { DPX.up.brand = x.dataset.b; DPX.up.res = null; dpUpDraw(); } });
  $('dpUpBody').addEventListener('change', e => { if (e.target.id === 'dpUpFile' && e.target.files && e.target.files[0]) dpUpFile(e.target.files[0]); });
  $('dpUpBody').addEventListener('click', e => { if (e.target.closest('[data-dpupsave]')) dpUpSave(); });
  ['dpUpX', 'dpUpClose'].forEach(id => $(id).addEventListener('click', () => $('dpUpDlg').classList.add('hide')));
  ['dpApX', 'dpApClose'].forEach(id => $(id).addEventListener('click', () => $('dpApDlg').classList.add('hide')));
  $('dpApDry').addEventListener('click', () => dpApRun(true));
  $('dpApReal').addEventListener('click', () => dpApRun(false));
  $('dpLegendX').addEventListener('click', () => $('dpLegend').classList.add('hide'));
}
function dpFocusSel() {
  if (!DPX.sel) return;
  const el = document.querySelector(`#paneDaypart .dp-heatcard [data-dpd="${DPX.sel.d}"][data-dph="${DPX.sel.h}"]`);
  if (el && el.focus) el.focus();
}

/* ---------- 11. Download Excel (3 Dec 2026, the page kit's pkExport; the button data-pkxl="daypart") ----------
 * Read only: every figure is the one the page draws (dpAgg, dpPropose, dpRules over the same inputs). Sheets in the page's
 * order: Hours (the heatmap, all 168 slots: the CSV's columns and the ones the screen hides), Campaigns (the schedule's
 * campaigns with their Advertised ASINs from the adGroup cache), Hourly proposal (the card: one row per hour with its
 * action, "now → after" and where it goes), Schedule rules (the saved schedule's rules, increases then decreases), and the
 * Sales calendar's days when it is drawn. Demo data: DEMO in the file name and the Summary. */
// The ASINs and SKUs some campaigns advertise (Search Term Analysis's adGroup cache, ST.ag[b].rows by campaign id).
function dpAdvertised(b, cids) {
  const want = new Set([...(cids || [])].map(String)), a = new Set(), s = new Set();
  ((pkAgPack(b) || {}).rows || []).forEach(r => { if (want.has(String(r.cid))) { if (r.a) a.add(String(r.a).toUpperCase()); if (r.sku) s.add(String(r.sku)); } });
  return { asins: [...a], skus: [...s] };
}
function dpXlSpec() {
  // Both brands: each brand's file as the page makes it, put together (a Brand column on every sheet).
  if (DPX.brand === 'ALL') {
    const specs = [];
    try { ['SP', 'CPC'].filter(dpHas).forEach(x => { DPX.brand = x; specs.push(dpXlSpec()); }); } finally { DPX.brand = 'ALL'; }
    return adsKit(() => pkSpecMerge(specs)) || null;
  }
  const b = DPX.brand;
  if (!dpHas(b)) return null;
  const sched = dpSched(b), saved = dpTicked(b, sched), cells = dpCellsNow(b), only = dpTicked(b, { cids: dpCidsNow(b) });
  const sp = dpSpan(b, DPX.period), rows = dpRowsOf(b), A = dpAgg(rows, sp.from, sp.to, only), L = dpLines(b, only);
  // the proposal exactly as renderDaypart makes it (the saved schedule's campaigns and cells)
  const P = dpPropose(b, saved, sched.cells || {}, { minSpend: DPX.minSpend, lift: DPX.lift, lines: dpLines(b, saved) });
  const prop = new Map(P.list.map(x => [dpKey(x.d, x.h), x]));
  const camps = dpCampaigns(b), nameOf = id => (camps.find(c => c.id === id) || {}).cn || id, cidOf = id => (camps.find(c => c.id === id) || {}).cid || '';
  const hasU = rows.some(x => x.u != null), hasI = rows.some(x => Number(x.i) > 0);
  const E = pkEnt(b) || {}, cpRec = cid => (cid && E.cp ? E.cp[cid] : null);
  const acosTxt = v => (v == null ? '' : !L ? 'no target' : v <= L.tgt ? 'at or under target' : v >= L.be ? 'at or over break-even' : 'between target and break-even');
  const yes = v => (v ? 'yes' : 'no');
  // --- Hours: the heatmap's 168 slots, Mon 00 … Sun 23 ---
  const hours = [];
  A.slot.forEach((r, d) => r.forEach((x, h) => hours.push({ d, h, x, n: A.nDays[d], sv: cells[dpKey(d, h)], pr: prop.get(dpKey(d, h)) })));
  const sHours = pkSheet('Hours', [
    ['Weekday', 'text', r => DP_DAYS[r.d]], ['Hour (US Pacific)', 'text', r => dpHH(r.h) + ':00'], ['Hour', 'int', r => r.h],
    ['Spend', 'money', r => dpRound2(r.x.sp)], ['Ad sales (7-day)', 'money', r => dpRound2(r.x.s)], ['Orders (7-day)', 'int', r => r.x.o],
    ['Units (7-day)', 'int', r => (hasU ? r.x.u : null)], ['Clicks', 'int', r => r.x.c], ['Impressions', 'int', r => (hasI ? r.x.i : null)],
    ['ACoS', 'pct', r => dpAcos(r.x)], ['CVR', 'pct', r => dpCvr(r.x)], ['CTR', 'pct', r => (hasI && r.x.i > 0 ? r.x.c / r.x.i * 100 : null)],
    ['CPC', 'money', r => (r.x.c > 0 ? r.x.sp / r.x.c : null)], ['ACoS against the lines', 'text', r => acosTxt(dpAcos(r.x))],
    ['Days of this weekday in the period', 'int', r => r.n], ['Spend a day (average)', 'money', r => (r.n ? r.x.sp / r.n : null)],
    ['Schedule', 'text', r => dpValTxt(r.sv == null ? '' : r.sv)], ['Proposed', 'text', r => (r.pr ? dpPctTxt(r.pr.ch) : '')],
    ['Proposal', 'text', r => (r.pr ? (r.pr.kind === 'strong' ? 'Strong hour' : 'Weak hour') : '')], ['Finding', 'text', r => (r.pr ? r.pr.finding : '')]], hours);
  // --- Campaigns: the schedule's campaigns (the editor's ticks), each with what it advertises ---
  const sCamps = pkSheet('Campaigns', [
    ['Campaign', 'text', c => c.cn || c.cid], ['Campaign ID', 'text', c => c.cid], ['Campaign state', 'text', c => (cpRec(c.cid) ? pkState(cpRec(c.cid)[1]) : '')],
    ['Daily budget', 'money', c => (cpRec(c.cid) && pkHas(cpRec(c.cid)[2]) ? Number(cpRec(c.cid)[2]) : null)], ['In the schedule', 'text', c => yes(only.has(c.id))],
    ['Spend 30 d', 'money', c => dpRound2(c.sp)], ['Ad sales 30 d', 'money', c => dpRound2(c.s)], ['Orders 30 d', 'int', c => c.o],
    ['ACoS 30 d', 'pct', c => (c.s > 0 ? c.sp / c.s * 100 : null)], ['Advertised ASINs', 'text', c => dpAdvertised(b, [c.cid]).asins.join(', ')],
    ['Advertised SKUs', 'text', c => dpAdvertised(b, [c.cid]).skus.join(', ')], ['Product ads read', 'int', c => (c.cid ? ((pkAgPack(b) || {}).rows || []).filter(r => String(r.cid) === String(c.cid)).length : null)]], camps);
  // --- Hourly proposal: the card's rows, each with its action, now → after, and where it goes ---
  const savedIds = [...saved], adv = dpAdvertised(b, savedIds.map(cidOf).filter(Boolean));
  const sProp = pkSheet('Hourly proposal', [
    ['Weekday', 'text', x => DP_DAYS[x.d]], ['Hour (US Pacific)', 'text', x => dpHH(x.h) + ':00'],
    ['Proposed action', 'text', x => (x.ch === 'P' ? 'Pause the bids in this hour' : `Bids ${dpPctTxt(x.ch)} in this hour`)], ['Change', 'text', x => dpPctTxt(x.ch)],
    ['Change %', 'pct', x => (x.ch === 'P' ? null : x.ch)], ['Kind', 'text', x => (x.kind === 'strong' ? 'Strong hour' : 'Weak hour')], ['Finding', 'text', x => x.finding],
    ['State now', 'text', () => 'Normal (bids as set)'], ['After', 'text', x => `${dpPctTxt(x.ch)} on ${DP_DAYS[x.d]}s at ${dpHH(x.h)}:00`],
    ['Goes to', 'text', x => (x.ch !== 'P' && x.ch > 0 ? 'Amazon\'s schedule bid rules (Apply, dry run first)' : 'Sellora\'s hourly job (Amazon\'s rules raise bids only)')],
    ['In the review list', 'text', x => { const r = dpRules(b, { [dpKey(x.d, x.h)]: x.ch }, saved, 'all')[0], it = r ? dpItemFor(r) : null; return it ? it.status : ''; }],
    ['Spend 30 d', 'money', x => x.sp], ['Ad sales 30 d', 'money', x => x.s], ['Orders 30 d', 'int', x => x.o], ['Clicks 30 d', 'int', x => x.c],
    ['ACoS', 'pct', x => x.acos], ['CVR', 'pct', x => x.cvr], ['Weekday CVR', 'pct', x => x.dCvr],
    ['Campaigns', 'text', () => savedIds.map(nameOf).join('; ')], ['Campaign IDs', 'text', () => savedIds.map(cidOf).filter(Boolean).join(', ')],
    ['Advertised ASINs', 'text', () => adv.asins.join(', ')]], P.list);
  // --- Schedule rules: the SAVED schedule as the Apply card lists it (increases, then decreases and pauses) ---
  const rules = dpRules(b, sched.cells || {}, saved, 'up').concat(dpRules(b, sched.cells || {}, saved, 'down'));
  const sRules = pkSheet('Schedule rules', [
    ['Rule', 'text', r => r.name], ['Days', 'text', r => dpDaysTxt(r.days)], ['From (US Pacific)', 'text', r => dpHH(r.start) + ':00'],
    ['To (US Pacific)', 'text', r => (r.end >= 24 ? '24:00' : dpHH(r.end) + ':00')], ['Hours a day', 'int', r => r.end - r.start], ['Change', 'text', r => dpPctTxt(r.v)],
    ['Change %', 'pct', r => (r.v === 'P' ? null : r.v)], ['Goes to', 'text', r => (r.v !== 'P' && r.v > 0 ? 'Amazon\'s schedule bid rules (Apply, dry run first)' : 'Sellora\'s hourly job (approve; nothing is sent)')],
    ['Status', 'text', r => { if (r.v !== 'P' && r.v > 0) { const it = ST_RL.items.filter(x => x.kind === 'daypart' && x.key === 'dp:' + r.key).sort((p, q) => (q.at || 0) - (p.at || 0))[0]; return it ? it.status : 'saved'; }
      return sched.status === 'approved' && sched.approved ? 'approved for the hourly job' : 'saved'; }],
    ['Campaigns', 'text', r => r.cnames.join('; ')], ['Campaign IDs', 'text', r => r.cids.join(', ')], ['Campaigns without an id', 'int', r => r.noId],
    ['Advertised ASINs', 'text', r => dpAdvertised(b, r.cids).asins.join(', ')]], rules);
  const sheets = [sHours, sCamps, sProp, sRules];
  // --- the Sales calendar (its own section, its own data) when it is drawn ---
  const M = typeof DSC !== 'undefined' ? DSC.model : null;
  if (M && M.rows) {
    const mt = DSC.metric, mType = mt === 'tacos' ? 'pct' : mt === 'units' || mt === 'orders' ? 'int' : 'money';
    const days = M.rows.flatMap(r => r.days).filter(x => !x.future);
    sheets.push(pkSheet('Sales calendar', [
      ['Date', 'date', x => x.d], ['Weekday', 'text', x => (typeof SDC_DOW !== 'undefined' ? SDC_DOW[x.dow] : DSC_DOW_LONG[x.dow])], ['Brand', 'text', () => dscBrandTxt(dscPick())],
      ['Sales', 'money', x => (x.x ? x.x.sales : null)], ['Units', 'int', x => (x.x ? x.x.units : null)], ['Orders', 'int', x => (x.x ? x.x.orders : null)],
      ['Ad spend', 'money', x => (x.x ? x.x.spend : null)], ['Ad sales', 'money', x => (x.x ? x.x.adSales : null)], ['TACoS', 'pct', x => (x.x ? dscVal(x.x, 'tacos') : null)],
      [DSC_METRICS.find(k => k[0] === mt)[1], mType, x => x.v], ['vs usual weekday', 'pct', x => x.vs], ['No data', 'text', x => (x.x ? '' : 'no data')],
      ['Spike', 'text', x => (x.spike ? 'spike' : '')], ['Event', 'text', x => (x.event ? x.event.join('; ') : '')]], days));
  }
  const up = DPX.hourly[b] || {}, ent = typeof ST !== 'undefined' && ST.ent ? ST.ent.at : '';
  const nUp = P.list.filter(x => x.kind === 'strong').length, acos = dpAcos(A.tot);
  const sources = [['Hourly report (uploaded)', up.uploadedAt ? `${new Date(up.uploadedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC · data to ${dpLast(b)}${DPX.demo ? ' · demo data' : ''}` : ''],
    ['Campaign record (budgets, states)', ent || ''], ['Advertised products (adGroup cache)', (pkAgPack(b) || {}).stAt || '']];
  if (M && M.rows) sources.push(['Sales calendar (Amazon daily sales)', (dscData() || {}).at || '']);
  return {
    page: 'Dayparting', brand: staBrandName(b), from: sp.from, to: sp.to, demo: !!DPX.demo,
    winNote: `the last ${DPX.period} days of the uploaded hourly data (US Pacific) · the proposal reads ${P.span ? pkRange(P.span.from, P.span.to) : '30 days'} · the upload holds ${pkRange(rows.reduce((m, x) => (!m || x.d < m ? x.d : m), ''), dpLast(b))}`,
    sources,
    filters: [['Period', `${DPX.period} days`], ['Campaigns in the schedule', `${only.size} of ${camps.length}`], ['Schedule shown', DPX.draft && DPX.draft.brand === b ? 'unsaved changes' : 'saved'],
      ['Heatmap metric', (DP_METRICS.find(x => x[0] === DPX.metric) || ['', ''])[1]], ['Min spend a slot', '$' + DPX.minSpend], ['Strong: CVR above the weekday by', DPX.lift + '%'], ['Mode', dpMode(b)]],
    totals: [['Ad spend', dpRound2(A.tot.sp), 'money'], ['Ad sales', dpRound2(A.tot.s), 'money'], ['Orders', A.tot.o, 'int'], ['Clicks', A.tot.c, 'int'], ['ACoS', acos, 'pct'],
      ['Target ACoS', L ? L.tgt : null, 'pct'], ['Break-even ACoS', L ? L.be : null, 'pct'], ['Proposed hour changes', P.list.length, 'int'], ['Proposed: down or paused', P.list.length - nUp, 'int'],
      ['Proposed: up', nUp, 'int'], ['Hours of the week changed in the schedule', Object.keys(cells).length, 'int'],
      ['Increase rules (saved)', rules.filter(r => r.v !== 'P' && r.v > 0).length, 'int'], ['Decrease and pause rules (saved)', rules.filter(r => !(r.v !== 'P' && r.v > 0)).length, 'int']],
    note: (L ? '' : P.why) || '', sheets,
  };
}
pkExportReg('daypart', dpXlSpec);
