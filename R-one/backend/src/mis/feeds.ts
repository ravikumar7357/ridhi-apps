/* THE HOURLY MIS RUN (Umesh, 30 Nov 2026: "get all the missing data"). Separate from the 30-minute live tick, so a slow
 * Amazon report never delays live sales. Writes sellora.mis_snapshot (one JSON row per brand × kind × day), read by the
 * MIS page through sellora.mis_data(). Each step runs on its own and leaves a row in sellora.fetch_runs (job mis_…).
 *
 *   step            how often   what
 *   mis_inventory   every hour  FBA inventory: fulfillable, inbound, reserved, unfulfillable per SKU          → inventory
 *   mis_reports     every hour  collects reports asked for last hour, asks for those due:                    →
 *                                 traffic  (oldest missing day,     sessions, page views, Buy Box, conversion    traffic
 *                                           14 to 3 days back)
 *                                 returns  (twice a day, 30 days)   units, reasons, products                     returns
 *                                 health   (once a day)             ODR, late shipment, cancels, policy issues  health
 *                                 aged     (once a day)             stock by age, storage cost next month        aged
 *                                 stranded (twice a day)            stock that cannot sell                       stranded
 *                                 inactive (once a day)             listings switched off, and why               inactive
 *   mis_inbound     6 hours     shipments on their way to Amazon                                               → inbound
 *   mis_bsr         once a day  sales rank of the top 15 ASINs by yesterday's sales                           → bsr
 *   mis_fees        6 hours     Amazon fees and refunds posted in the last 3 days (hourly, + 4 older days a run,
 *                               until 31 days are filled in)                                                   → fees
 *   mis_shopify     every hour  new vs returning, refunds by product, orders to ship, abandoned checkouts,    → shop_*
 *                               sessions + conversion (ShopifyQL; needs read_reports)
 *
 * Amazon quotas: createReport allows a burst of 15 — this asks at most 5 per brand per hour. */

import type { Db } from './supabase.ts';
import { BRANDS, brandConfig, type Env, type Brand, type BrandConfig } from './config.ts';
import { Db as TableDb } from '../lib/db.ts';
import { ptDay, ptMidnight, shiftDay, daysBetween, PT } from './time.ts';
import * as sp from './spapi.ts';
import * as sx from './shopextra.ts';
import type { StepResult } from './live.ts';

const HOUR = 3600000;
const msg = (e: unknown) => String((e as Error)?.message || e).slice(0, 500);
const iso = (ms: number) => new Date(ms).toISOString();
type Out = { rows: number; details?: unknown };

const snap = (brand: Brand, kind: string, day: string, data: unknown, at: number) => ({ brand, kind, day, data, fetched_at: iso(at) });

/** Run `fn` only when `everyMs` has passed since it last succeeded (kept in job_state). */
async function due(db: Db, key: string, everyMs: number, now: number): Promise<boolean> {
  const st = await db.getState<{ last?: number }>(key);
  return !st.last || now - st.last >= everyMs - 5 * 60000;
}
const mark = (db: Db, key: string, now: number) => db.setState(key, { last: now });

/* ---------------- Amazon ---------------- */
export async function misInventory(db: Db, cfg: BrandConfig, now: number): Promise<Out> {
  const inv = await sp.inventorySummaries(cfg.sales!);
  const n = await db.upsert('mis_snapshot', [snap(cfg.brand, 'inventory', ptDay(now), inv, now)], 'brand,kind,day');
  return { rows: n, details: inv.totals };
}

/* askedFor = the day the pending report was asked for; doneFor = the newest day that was really SAVED. (Before 23 Dec 2026
 * doneFor was set at the asking, so a traffic report that then failed was never asked for again and its day stayed empty.)
 * tries = traffic only: per day, how many reports were made for it and when it was last asked; late = Amazon made them all, without figures yet. */
interface RepState { pending?: string; askedMs?: number; askedFor?: string; doneFor?: string; lastMs?: number; err?: string; tries?: Record<string, { n: number; at: number; late?: true }> }

/* WHICH TRAFFIC DAY TO ASK FOR: the oldest one not in mis_snapshot, from 14 days ago up to 3 days ago. Traffic (sessions,
 * page views, per-ASIN) is only complete ~72 h later (1 Dec: yesterday's came back with 0 sessions and no ASINs).
 * A day whose report failed waits 6 hours and is given up after 5 reports; until then the next missing day goes first. A day Amazon is only
 * late with is not given up: after those 5 it is asked for once a day, until it leaves the 14 days. */
const TRAFFIC_BACK = 14, TRAFFIC_LAG = 3, TRAFFIC_TRIES = 5, TRAFFIC_WAIT = 6 * HOUR;

async function nextTrafficDay(db: Db, b: Brand, x: RepState, today: string, now: number): Promise<{ day: string; info: Record<string, unknown> }> {
  const oldest = shiftDay(today, -TRAFFIC_BACK), newest = shiftDay(today, -TRAFFIC_LAG);
  const tries = x.tries = Object.fromEntries(Object.entries(x.tries || {}).filter(([d]) => d >= oldest));
  const info: Record<string, unknown> = {};
  let missing: string[];
  try {
    // the table itself says what is saved: one small read (at most 12 dates), so nothing already saved is asked for again
    const rows = await new TableDb(db.url, db.key, db.schema).select<{ day: string }>('mis_snapshot',
      `select=day&brand=eq.${b}&kind=eq.traffic&day=gte.${oldest}&day=lte.${newest}`);
    const saved = new Set(rows.map(r => String(r.day).slice(0, 10)));
    missing = daysBetween(oldest, newest).filter(d => !saved.has(d));
  } catch (e) {
    info.trafficDays = 'saved days not readable: ' + msg(e);
    missing = x.doneFor === newest ? [] : [newest];                       // cannot tell about older days: only the newest one
  }
  const gaveUp = missing.filter(d => (tries[d]?.n || 0) >= TRAFFIC_TRIES && !tries[d].late);
  if (gaveUp.length) info.trafficGaveUp = gaveUp;
  const day = missing.find(d => !gaveUp.includes(d) && (!tries[d] || now - tries[d].at >= (tries[d].late ? 24 * HOUR : TRAFFIC_WAIT) - 5 * 60000)) || '';
  return { day, info };
}

/* Once a day for inactive listings: a listing that switched itself off is not going to switch back on within the
   hour, and asking more often only spends report quota. createReport allows a burst of 15 and this is the sixth
   kind, so the worst hour — every kind due at once — is 6 per brand, 12 across both. */
const REPORT_EVERY: Record<sp.ReportKind, number> = { traffic: 24 * HOUR, returns: 12 * HOUR, health: 24 * HOUR, aged: 24 * HOUR, stranded: 12 * HOUR, inactive: 24 * HOUR };

export async function misReports(db: Db, cfg: BrandConfig, now: number): Promise<Out> {
  const b = cfg.brand, c = cfg.sales!, key = 'mis_reports:' + b, st = await db.getState<Partial<Record<sp.ReportKind, RepState>>>(key);
  const today = ptDay(now);
  let rows = 0;
  const done: string[] = [], asked: string[] = [], errors: string[] = [];
  let info: Record<string, unknown> = {};
  for (const kind of Object.keys(sp.REPORTS) as sp.ReportKind[]) {
    const x: RepState = st[kind] || (st[kind] = {});
    // a report the old code asked for: its doneFor is the day ASKED for, not a saved one
    if (x.pending && !x.askedFor && x.doneFor) { x.askedFor = x.doneFor; x.doneFor = ''; }
    let collecting = !!x.pending, haveFile = false;
    try {
      if (x.pending) {
        const s = await sp.reportState(c, x.pending);
        if (s.ready) {
          const text = await sp.reportText(c, s.documentId);
          haveFile = true;
          const day = x.askedFor || today, newest = !x.doneFor || day >= x.doneFor;
          rows += await writeReport(db, b, kind, text, day, now, newest, x.askedMs || now);
          if (newest) x.doneFor = day;                                    // only now: it is saved
          x.pending = ''; x.lastMs = now; x.err = ''; done.push(kind);
          continue;
        }
        if (s.failed) { x.err = 'report ' + s.status; x.pending = ''; x.lastMs = now; errors.push(kind + ': ' + x.err); continue; }
        if (now - (x.askedMs || 0) < 3 * HOUR) continue;                 // still being built
        x.pending = ''; collecting = false;                               // never finished: ask again below
      }
      let from: string | undefined, to: string | undefined, forDay = today;
      if (kind === 'traffic') {
        const t = await nextTrafficDay(db, b, x, today, now);
        info = t.info;
        if (!t.day) continue;
        forDay = t.day; from = iso(ptMidnight(forDay)); to = iso(ptMidnight(shiftDay(forDay, 1)) - 1000);
      } else if (x.lastMs && now - x.lastMs < REPORT_EVERY[kind] - 5 * 60000) continue;
      if (kind === 'returns') { from = iso(ptMidnight(shiftDay(today, -30))); to = iso(now); }
      // Noted before asking, so a day Amazon refuses waits its turn too; only a report really made counts towards the cap
      // (a login that is out for days must not use up every day's tries).
      const before = x.tries?.[forDay], n = before?.n || 0;
      if (kind === 'traffic') x.tries = { ...x.tries, [forDay]: { ...before, n, at: now } };
      x.pending = await sp.createReport(c, kind, from, to); x.askedMs = now; x.askedFor = forDay; asked.push(kind);
      if (kind === 'traffic') x.tries = { ...x.tries, [forDay]: { ...before, n: n + 1, at: now } };
    } catch (e) {
      x.err = msg(e); errors.push(kind + ': ' + x.err);
      const useless = e instanceof sp.BadReport || (haveFile && e instanceof SyntaxError);   // before the file is here, a SyntaxError is a garbled answer to one of our calls
      if (collecting && !useless) {
        // Amazon, the download or our database was away: the report itself is fine, so the same one is collected next hour. After 3 hours a
        // new one is asked for; lastMs stays, so that is not put off for a day.
        if (now - (x.askedMs || 0) >= 3 * HOUR) x.pending = '';
        continue;
      }
      // the asking itself failed: again in 6 hours, not in a day
      x.pending = ''; x.lastMs = collecting ? now : now - REPORT_EVERY[kind] + 6 * HOUR;
      const d = x.askedFor || '', t = x.tries?.[d];
      if (e instanceof NoProductsYet && t && t.n >= TRAFFIC_TRIES) x.tries = { ...x.tries, [d]: { ...t, late: true } };
    }
  }
  await db.setState(key, st);
  if (errors.length === Object.keys(sp.REPORTS).length) throw new Error(errors.join(' · '));
  return { rows, details: { done, asked, errors, ...info } };
}

/** `newest`: false for an older traffic day filled in late, whose top ASINs must not replace the current ones.
 *  `askedMs`: the report covers the days up to then, however much later it is collected.
 *  A file that is not the report (blank, an error page, other columns) is refused: read as "nothing", it would overwrite good figures with zeros. */
class NoProductsYet extends sp.BadReport {}
async function writeReport(db: Db, b: Brand, kind: sp.ReportKind, text: string, day: string, now: number, newest: boolean, askedMs: number): Promise<number> {
  sp.checkReport(kind, text);
  if (kind === 'traffic') {
    const t = sp.parseTraffic(text);
    if (!t.asins.length) throw new NoProductsYet(`the traffic report of ${day} has no products yet; not saved, so it is asked for again`);
    if (newest) await rememberTopAsins(db, b, t);
    return db.upsert('mis_snapshot', [snap(b, 'traffic', day, t, now)], 'brand,kind,day');
  }
  if (kind === 'health') return db.upsert('mis_snapshot', [snap(b, 'health', day, sp.parseHealth(text), now)], 'brand,kind,day');
  if (kind === 'aged') return db.upsert('mis_snapshot', [snap(b, 'aged', day, sp.parseAged(text), now)], 'brand,kind,day');
  if (kind === 'stranded') return db.upsert('mis_snapshot', [snap(b, 'stranded', day, sp.parseStranded(text), now)], 'brand,kind,day');
  if (kind === 'inactive') return db.upsert('mis_snapshot', [snap(b, 'inactive', day, sp.parseInactive(text), now)], 'brand,kind,day');
  // returns: one row per day it covers (a day with none is written as zero, so a quiet day reads 0, not "missing")
  const byDay = sp.parseReturns(text), rows = [], last = ptDay(askedMs);
  for (let d = shiftDay(last, -30); d <= last; d = shiftDay(d, 1)) rows.push(snap(b, 'returns', d, byDay.get(d) || { units: 0, reasons: {}, products: {} }, now));
  return db.upsert('mis_snapshot', rows, 'brand,kind,day');
}

export async function misInbound(db: Db, cfg: BrandConfig, now: number): Promise<Out> {
  const x = await sp.inboundShipments(cfg.sales!);
  return { rows: await db.upsert('mis_snapshot', [snap(cfg.brand, 'inbound', ptDay(now), x, now)], 'brand,kind,day'), details: { count: x.count, byStatus: x.byStatus } };
}

export async function misBsr(db: Db, cfg: BrandConfig, now: number, topAsins: string[]): Promise<Out> {
  if (!topAsins.length) return { rows: 0, details: 'no traffic report yet to pick the top ASINs from' };
  const x = await sp.salesRanks(cfg.sales!, topAsins);
  return { rows: await db.upsert('mis_snapshot', [snap(cfg.brand, 'bsr', ptDay(now), x, now)], 'brand,kind,day'), details: { asins: x.items.length } };
}

/* Fees and refunds by day. Each run reads the last 3 days again (late postings), and — until 31 days are covered — one
 * older 4-day chunk, walking back (1 Dec: only 4 days were kept, so "Refunds this month" showed 4 days). A whole month
 * in one run would be ~300 finance pages, too many for one run; 4 days is ~40.
 * AFTER AN OUTAGE: when the last good run is older than those 3 days, the days between were never read. The walk back then
 * starts again from 3 days ago, one chunk an hour, until the 31 days are covered again. */
const FEES_BACK_DAYS = 31, FEES_CHUNK = 4;
export async function misFees(db: Db, cfg: BrandConfig, now: number): Promise<Out> {
  const today = ptDay(now), from = ptMidnight(shiftDay(today, -3)), to = now - 3 * 60000;  // Amazon wants PostedBefore ≥ 2 min ago
  const days = sp.foldFinances(await sp.financialEvents(cfg.sales!, iso(from), iso(to)), ptDay);
  let n = await db.upsert('mis_snapshot', [...days].filter(([d]) => d >= ptDay(from)).map(([d, v]) => snap(cfg.brand, 'fees', d, v, now)), 'brand,kind,day');
  const key = 'mis_fees_back:' + cfg.brand, st = await db.getState<{ back?: string }>(key);
  const lastOk = (await db.getState<{ last?: number }>(`mis_fees:${cfg.brand}:last`)).last;   // runMis marks it after each good run
  const gap = !!lastOk && ptDay(lastOk) < ptDay(from);
  let back = !gap && st.back && st.back <= ptDay(from) ? st.back : ptDay(from), olderError = '';        // every day from here to today is read in full
  // Kept before the older days are read: this run is marked good for the last 3 days alone, and the next one would not see the gap.
  if (back !== st.back) await db.setState(key, { back });
  const limit = shiftDay(today, -FEES_BACK_DAYS);
  if (back > limit) {
    // The older days never cost us the last 3: a chunk that cannot be read or saved leaves `back` where it is and is read again next run.
    try {
      const cFrom = shiftDay(back, -FEES_CHUNK) < limit ? limit : shiftDay(back, -FEES_CHUNK);
      const older = sp.foldFinances(await sp.financialEvents(cfg.sales!, iso(ptMidnight(cFrom)), iso(ptMidnight(back) - 1000)), ptDay);
      n += await db.upsert('mis_snapshot', [...older].filter(([d]) => d >= cFrom && d < back).map(([d, v]) => snap(cfg.brand, 'fees', d, v, now)), 'brand,kind,day');
      await db.setState(key, { back: cFrom });
      back = cFrom;
    } catch (e) { olderError = msg(e); }
  }
  return { rows: n, details: { days: n, back, ...(gap ? { refillAfterGap: iso(lastOk!) } : {}), ...(olderError ? { olderError } : {}) } };
}

/* ---------------- Shopify ---------------- */
export async function misShopify(db: Db, cfg: BrandConfig, now: number): Promise<Out> {
  const s = cfg.shop!, b = cfg.brand, today = ptDay(now), from30 = ptMidnight(shiftDay(today, -30));
  const { orders, noCustomers } = await sx.recentOrders(s.store, s.token, iso(from30));
  const rows: object[] = [];
  if (!noCustomers) for (const [d, v] of sx.foldCustomers(orders, ptDay)) rows.push(snap(b, 'shop_customers', d, v, now));
  rows.push(snap(b, 'shop_refunds', today, sx.foldRefunds(orders), now));
  rows.push(snap(b, 'shop_fulfil', today, sx.foldFulfilment(orders, now), now));
  const parts: Record<string, string> = { customers: noCustomers || 'ok' };
  try { for (const [d, v] of await sx.abandonedCheckouts(s.store, s.token, iso(from30), ptDay)) rows.push(snap(b, 'shop_checkouts', d, v, now)); parts.checkouts = 'ok'; }
  catch (e) { parts.checkouts = msg(e); }
  try { for (const [d, v] of await sx.sessionsByDay(s.store, s.token, 30)) rows.push(snap(b, 'shop_sessions', d, v, now)); parts.sessions = 'ok'; }
  catch (e) { parts.sessions = msg(e); }
  return { rows: await db.upsert('mis_snapshot', rows, 'brand,kind,day'), details: { orders: orders.length, ...parts } };
}

/* ---------------- the run ---------------- */
export async function runMis(db: Db, env: Env, now = Date.now()): Promise<StepResult[]> {
  const out: StepResult[] = [];
  const step = async (job: string, brand: Brand, every: number, fn: () => Promise<Out>) => {
    const key = `${job}:${brand}:last`;
    if (!(await due(db, key, every, now))) return;
    const t0 = Date.now();
    let r: StepResult;
    try { const x = await fn(); r = { job, brand, ok: true, rows: x.rows, ms: Date.now() - t0, details: x.details }; await mark(db, key, now); }
    catch (e) { r = { job, brand, ok: false, rows: 0, ms: Date.now() - t0, error: msg(e) }; }
    out.push(r);
    try { await db.logRun({ job, brand, started_at: iso(t0), finished_at: iso(Date.now()), ok: r.ok, rows_written: r.rows, error: r.error || null, details: r.details ?? null }); }
    catch { /* the figures are in; only the log line is lost */ }
  };
  for (const brand of BRANDS) {
    const cfg = brandConfig(env, brand);
    if (cfg.sales) {
      await step('mis_inventory', brand, HOUR, () => misInventory(db, cfg, now));
      await step('mis_reports', brand, HOUR, () => misReports(db, cfg, now));
      await step('mis_inbound', brand, 6 * HOUR, () => misInbound(db, cfg, now));
      // hourly until the 31 days of fees / refunds are filled in, then every 6 hours
      const fb = await db.getState<{ back?: string }>('mis_fees_back:' + brand);
      const feesFull = !!fb.back && fb.back <= shiftDay(ptDay(now), -FEES_BACK_DAYS);
      await step('mis_fees', brand, feesFull ? 6 * HOUR : HOUR, () => misFees(db, cfg, now));
      await step('mis_bsr', brand, 24 * HOUR, async () => {
        const st = await db.getState<{ top?: string[] }>('mis_top_asins:' + brand);
        return misBsr(db, cfg, now, st.top || []);
      });
    }
    if (cfg.shop) await step('mis_shopify', brand, HOUR, () => misShopify(db, cfg, now));
  }
  return out;
}

/** After a traffic report lands, remember the brand's top ASINs for the next sales-rank read. */
export async function rememberTopAsins(db: Db, brand: Brand, traffic: { asins: { asin: string; sales: number }[] }) {
  await db.setState('mis_top_asins:' + brand, { top: traffic.asins.slice(0, 15).map(a => a.asin).filter(Boolean) });
}
export { PT };
