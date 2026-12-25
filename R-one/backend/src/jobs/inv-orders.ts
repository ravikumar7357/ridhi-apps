/* JOB · INVENTORY ORDERS (12 Dec 2026). Port of the `ord` and `hist` steps of Pricing-API/InvSync.gs into the `inventory` tables
 * (sql/inventory_schema.sql) through InventoryStore (lib/inventory-store.ts).
 *
 *   INV_ORDERS_JOB unset / 'off'   the job does nothing (the default)
 *   INV_ORDERS_JOB = 'dry'         asks Amazon for the report (through the gateway), parses it, and COMPARES it with what the store
 *                                  holds for the same dates: lines the same / new / changed / only in the store, with samples.
 *                                  WRITES NOTHING (not even the history's progress record)
 *   INV_ORDERS_JOB = 'write'       also writes (needs Umesh's yes before it is ever set anywhere)
 *   anything else counts as 'off' — never as 'write'.
 *
 * Task: { job: 'inv-orders', brand?: 'SP'|'CPC', args: { step: 'ord' | 'hist', force?: true, restart?: true, windows?: 1..12 } }.
 * No brand = both, one after the other. `step` is required; unknown args are refused (a typo must not become a default).
 *
 *   step 'ord'   the rolling orders: the last 20 PT days. Write = store.replaceOrders(brand, from, rows): the window is replaced
 *                all-or-nothing, so a cancelled or changed order does not linger. NEVER on a failed, cut, empty or shrunken
 *                report (see the refusals); then the stored orders stay as they are.
 *   step 'hist'  the full history from 2025-01-01, 30 days (29 + 1) per Amazon report, loaded once. Write = store.upsertOrders month by
 *                month, then the progress record meta `inv-hist-<brand>` = { cursor, lines, windows, done, ... } moves forward. A
 *                run resumes at the cursor and never repeats a finished window; once `done`, later runs only say so (args.restart
 *                = true starts again from the beginning; the upsert makes a repeat harmless).
 *
 * REFUSALS (nothing written for that brand/window; the rest of the run goes on; the run then fails so it is seen):
 *   - the report has no Order ID / purchase date / SKU / quantity / price column, or its last line is cut short, or it is larger
 *     than the size limits; Amazon says FATAL (thrown by the report helper)
 *   - more than 5% (and more than 2) of its lines cannot be stored (no Order ID or SKU, no real date, a number that is no number)
 *   - ord: the window would come out EMPTY; or (write) fewer than 60% of the lines the store holds for the window (when it holds
 *     50 or more) — args.force === true lifts the 60% rule only; when the stored lines cannot be read the check cannot be made,
 *     so nothing is written (again unless forced)
 *   Amazon "cancelled" (a window without orders) is NOT a failure: ord skips (stored orders kept), hist moves on.
 *   A report not ready after the wait is `pending`:
 *     ord, write  its id and window are kept in meta `inv-ord-<brand>` and the task asks the queue to come back in 5 minutes. The retry
 *                 collects THAT report (the window ends "now", so it could not be found again by its dates) and leaves alone a brand
 *                 already written in the same cycle. The id is dropped after an hour, when the Los Angeles day has changed, or when the
 *                 report failed or was refused; a broken connection or a store that did not answer keeps it and is tried again. Still not ready after the queue's last try = a failed task, so it is seen.
 *     ord, dry    not a failure, nothing is kept.   hist: not a failure; its next timer finds the same report again (lib/reports.ts).
 *
 * LIMITS: every Amazon call through ctx.gateway() (rates, pause switches and the dataset owner `orders-report` are the gateway's);
 * a wait per report (default 4 min, 15 s between looks, a look limit); the whole run has a time budget (default 7 min; a task is
 * cut at 9), shared equally when hist runs for both brands, and no window starts without time left; every store read has a timeout;
 * one run at a time (a second one is skipped; an ord that meets a running hist comes back in 5 minutes instead).
 *
 * KEPT FROM InvSync.gs: the Los Angeles day cut, the ten columns, MCF = sales channel says Non-Amazon, status as Amazon wrote it,
 * Order ID + SKU de-duplication (last one wins), units/revenue by parseFloat (NaN → 0), the report end never later than 3 minutes ago.
 * DIFFERENT, ON PURPOSE: de-duplication is over the whole window (the table key has no month); lines the table cannot hold are
 * counted and, if many, refuse the report; ord never replaces from an empty report (the .gs would have emptied the window);
 * the .gs's "skip ord while a hist step is queued" guard is gone (hist only upserts, so the two cannot undo each other). */

import type { JobDef, JobCtx, Task } from '../lib/tasks.ts';
import type { Brand, InventoryStore, OrderRow } from '../lib/inventory-store.ts';
import { AmazonError, NotOwnerError, PausedError, SwitchesUnreadError, ThrottledError } from '../lib/gateway.ts';
import { marketplaceId } from '../lib/amazon.ts';
import { gatewaySource, JOB_NAME, type ReportSource } from './inv-orders-source.ts';
import {
  ORD, addDaysStr, compareOrders, dedupeWindow, droppedLines, isDay, ordBody, ordParse, ptToday, reportShape, toOrderRows, tooManyBad,
  type DroppedLines, type OrderDiff, type Skipped,
} from './inv-orders-rules.ts';

export type InvOrdersMode = 'off' | 'dry' | 'write';
export const invOrdersMode = (v: string | undefined): InvOrdersMode => { const s = String(v ?? '').trim().toLowerCase(); return s === 'dry' || s === 'write' ? s : 'off'; };

export interface InvOrdersDeps {
  mode: InvOrdersMode;
  store: InventoryStore;
  /** where reports come from; default: Amazon through ctx.gateway() */
  source?: ReportSource;
  now?: () => number;
  log?: (line: object) => void;
  /** the whole run's time budget (default 7 minutes; a task is cut at 9) */
  budgetMs?: number;
  /** the longest one report is waited for inside a run (default 4 minutes) */
  reportWaitMs?: number;
  /** one store read or write (default 2 minutes) */
  storeTimeoutMs?: number;
  /** pause between two looks at a report (default 15 s; tests: tiny) */
  pollEveryMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface HistState { cursor: string; lines: number; windows: number; done: boolean; startedAt: string; updatedAt: string }
export const histKey = (b: Brand) => `inv-hist-${b}`;

const BRANDS: readonly Brand[] = ['SP', 'CPC'];

/** THE HISTORY LOAD'S TIMER (21 Dec: inventory.orders held only ~20 days because nothing ever started the 'hist' step, and stock and the Replenish snapshot
 *  were built from that). Every tick asks each brand to carry the load on a few windows (the run's own time budget cuts it); a brand that is DONE answers
 *  from its progress record with no Amazon call, so the timer is harmless once the history is in. ONE task for both brands (two tasks met the
 *  "one run at a time" lock and the second was skipped); each brand has its own share of the run's time, so a slow SP never starves CPC.
 *  Only in 'write': a 'dry' run records no progress, so it would fetch the same reports again and again. */
export const HIST_TIMER_SCHEDULE = 'every 30 minutes';
export const histTasks = (mode: InvOrdersMode): Task[] => (mode === 'write' ? [{ job: 'inv-orders', args: { step: 'hist' } }] : []);

/** What step 'ord' (write mode) remembers per brand: the report it still waits for, and when the window was last written. */
export interface OrdPending { reportId: string; from: string; to: string; askedAt: string; /** when the first run of this cycle began */ cycle: string }
export interface OrdState { pending: OrdPending | null; writtenAt: string | null }
export const ordKey = (b: Brand) => `inv-ord-${b}`;
/** The queue tries 5 times: with runs of up to 7 minutes that stays inside the hour a report id is kept. Longer than a history run takes. */
export const COME_BACK_MS = 5 * 60_000;
export const PENDING_MAX_MS = 60 * 60_000;
/** how lib/reports.ts says that Amazon will never finish this report */
const REPORT_DEAD = /^Amazon (failed|cancelled) report /;

/** Only a help for the next run, so a record that cannot be used counts as none: the worst case is one more report. */
export function parseOrdState(raw: unknown, nowMs: number): OrdState {
  const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
  const r = (raw && typeof raw === 'object' ? raw : {}) as { pending?: unknown; writtenAt?: unknown };
  const p = (r.pending && typeof r.pending === 'object' ? r.pending : {}) as Partial<OrdPending>;
  let pending: OrdPending | null = null;
  if (typeof p.reportId === 'string' && p.reportId && isDay(p.from) && isDay(p.to) && isTime(p.askedAt) && isTime(p.cycle)) {
    const age = nowMs - Date.parse(p.askedAt);
    if (age >= 0 && age < PENDING_MAX_MS) pending = { reportId: p.reportId, from: p.from, to: p.to, askedAt: p.askedAt, cycle: p.cycle };
  }
  return { pending, writtenAt: isTime(r.writtenAt) ? r.writtenAt : null };
}

const SHRINK_MIN_STORED = 50, SHRINK_KEEP = 0.6;
const MIN_WINDOW_MS = 45_000;           // no report is started with less time than this left
const MAX_WINDOWS = 12;

const within = <T>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  const guard = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} did not answer within ${Math.round(ms / 1000)} seconds.`)), ms); });
  return Promise.race([p, guard]).finally(() => clearTimeout(t));
};
const msg = (e: unknown) => String((e as Error)?.message || e).slice(0, 300);

interface Args { step: 'ord' | 'hist'; force: boolean; restart: boolean; windows?: number }
export function parseArgs(raw: Record<string, unknown> | undefined): Args {
  const a = raw || {};
  const bad = Object.keys(a).filter(k => !['step', 'force', 'restart', 'windows'].includes(k));
  if (bad.length) throw new Error(`inv-orders: unknown argument ${bad.join(', ')}.`);
  if (a.step !== 'ord' && a.step !== 'hist') throw new Error('inv-orders: args.step must be "ord" or "hist".');
  for (const k of ['force', 'restart']) if (a[k] !== undefined && typeof a[k] !== 'boolean') throw new Error(`inv-orders: args.${k} must be true or false.`);
  if (a.windows !== undefined && (!Number.isInteger(a.windows) || (a.windows as number) < 1 || (a.windows as number) > MAX_WINDOWS)) throw new Error(`inv-orders: args.windows must be a whole number from 1 to ${MAX_WINDOWS}.`);
  if (a.step === 'ord' && (a.restart !== undefined || a.windows !== undefined)) throw new Error('inv-orders: restart and windows belong to step "hist".');
  return { step: a.step, force: a.force === true, restart: a.restart === true, windows: a.windows as number | undefined };
}

/** The history's progress record, checked: a record that cannot be believed stops the step instead of restarting the load. */
export function parseHistState(raw: unknown, today: string, brand: Brand): HistState | null {
  if (raw === null || raw === undefined) return null;
  const r = raw as Partial<HistState>;
  const ok = typeof raw === 'object' && isDay(r.cursor) && r.cursor >= ORD.start && r.cursor <= addDaysStr(today, 1)
    && Number.isInteger(r.lines) && (r.lines as number) >= 0 && Number.isInteger(r.windows) && (r.windows as number) >= 0 && typeof r.done === 'boolean';
  if (!ok) throw new Error(`the history progress record ${histKey(brand)} is not valid; look at it, or send args.restart = true to begin again.`);
  return { cursor: r.cursor as string, lines: r.lines as number, windows: r.windows as number, done: r.done as boolean, startedAt: String(r.startedAt || ''), updatedAt: String(r.updatedAt || '') };
}

interface WindowReport { from: string; to: string; lines?: number; rows?: number; skipped?: Skipped; dropped?: DroppedLines; compare?: OrderDiff; wrote?: number; note?: string }
interface BrandReport {
  brand: Brand; step: 'ord' | 'hist'; window?: { from: string; to: string }; lines?: number; rows?: number; skipped?: Skipped; dropped?: DroppedLines; compare?: OrderDiff | { error: string };
  wrote?: number; windows?: WindowReport[]; cursor?: string; done?: boolean; pending?: { from: string; to: string }; skippedWhy?: string; refused?: string; warnings?: string[]; error?: string; ms: number;
}

export function makeInvOrdersJob(d: InvOrdersDeps): JobDef {
  const budget = d.budgetMs ?? 7 * 60_000, waitMs = d.reportWaitMs ?? 4 * 60_000, storeMs = d.storeTimeoutMs ?? 120_000;
  let busy: false | 'ord' | 'hist' = false;

  return {
    name: JOB_NAME,
    async run(task: Task, ctx: JobCtx) {
      if (d.mode === 'off') return { rows: 0, details: { skipped: 'INV_ORDERS_JOB is off' } };
      // a history run ends well before the queue's last try, so this wait never ends as a failed task
      if (busy === 'hist' && task?.args?.step === 'ord') throw Object.assign(new Error('the history load is running; the orders step comes back in a few minutes'), { retryAfterMs: COME_BACK_MS });
      if (busy) return { rows: 0, details: { skipped: 'the last run is still going' } };
      if (task?.brand !== undefined && !BRANDS.includes(task.brand)) throw new Error(`inv-orders: the brand "${String(task.brand)}" is not SP or CPC.`);
      const a = parseArgs(task?.args);
      if (!d.store) throw new Error('inv-orders: no inventory store.');
      busy = a.step;
      try {
        const now = d.now || ctx?.now || Date.now, t0 = now();
        const source = d.source || gatewaySource(await ctx.gateway(), { now, sleep: d.sleep, pollEveryMs: d.pollEveryMs });
        const brands = task?.brand ? [task.brand] : [...BRANDS];
        const reports: BrandReport[] = [];
        let written = 0, throttle: ThrottledError | undefined, comeBack = false;

        const env = (ctx?.env || (() => '')) as (n: string) => string;
        // ord, write: what the last run left behind. A brand still waiting for its report means this run carries on that cycle.
        const keeps = a.step === 'ord' && d.mode === 'write';
        const states = new Map<Brand, OrdState>();
        let cycle = t0, resumed = false;
        if (keeps) for (const b of brands) {
          let st: OrdState = { pending: null, writtenAt: null };
          try { st = parseOrdState(await within(d.store.getMeta(ordKey(b)), storeMs, 'the note of the last orders run'), t0); } catch { /* only a help: ask Amazon as if there were none */ }
          states.set(b, st);
          if (st.pending) { resumed = true; cycle = Math.min(cycle, Date.parse(st.pending.cycle)); }
        }

        for (const [i, b] of brands.entries()) {
          const tb = now(), rep: BrandReport = { brand: b, step: a.step, ms: 0 };
          reports.push(rep);
          const st = states.get(b);
          if (resumed && st && !st.pending && st.writtenAt && Date.parse(st.writtenAt) >= cycle) { rep.skippedWhy = `already written at ${st.writtenAt}, while the other brand's report was not ready`; continue; }
          // hist with both brands: each has its share of the time; ord: whoever comes first may use it
          const deadline = t0 + (a.step === 'hist' ? budget * (i + 1) / brands.length : budget);
          let wait = false, run: Run | undefined;
          try {
            run = { b, a, rep, t0, deadline, now, source, mp: marketplaceId(env, b), st, cycle };
            if (a.step === 'ord') await runOrd(run); else await runHist(run);
            written += rep.wrote || 0;
          } catch (e) {
            rep.error = msg(e);
            const asked = keeps ? run?.asked : undefined;                                     // a report made in this very run
            if (e instanceof ThrottledError) { throttle = e; wait = true; }
            else if (e instanceof SwitchesUnreadError) { wait = true; comeBack = true; }     // nobody paused it and nothing was asked: again in 5 minutes
            else if ((st?.pending || asked) && !REPORT_DEAD.test(rep.error) && !(e instanceof AmazonError && e.status >= 400 && e.status < 500)) {
              wait = true;                                                                    // the report itself may be fine: keep its id (for an hour at most)
              if (!(e instanceof PausedError || e instanceof NotOwnerError)) comeBack = true;  // a switch is a person's choice: no retry against it
            }
            if (asked && wait) await saveOrd(b, { pending: asked, writtenAt: st?.writtenAt ?? null });   // not kept? then the retry asks for a new one
          } finally { rep.ms = now() - tb; }
          // the kept report was no use (failed, cancelled, unknown to Amazon, refused): forget it, or every retry would get it again
          if (st?.pending && !rep.pending && rep.wrote === undefined && !wait) await saveOrd(b, { ...st, pending: null });
        }

        const facts = { mode: d.mode, step: a.step, force: a.force, brands: reports, ms: now() - t0 };
        d.log?.({ job: JOB_NAME, ...facts });
        const waiting = keeps && reports.some(r => r.pending);
        const failed = reports.filter(r => r.error || r.refused || (keeps && r.pending));
        if (failed.length) {
          const text = failed.map(r => `${r.brand}: ${r.error || (r.refused ? 'refused to write: ' + r.refused : `the report ${r.pending?.from} → ${r.pending?.to} is not ready yet; the same report is collected in a few minutes`)}`).join(' · ');
          const retryAfterMs = Math.max(throttle?.retryAfterMs ?? 0, waiting || comeBack ? COME_BACK_MS : 0);
          throw Object.assign(new Error(text), { details: facts }, retryAfterMs ? { retryAfterMs } : {});
        }
        return { rows: written, details: facts };
      } finally { busy = false; }
    },
  };

  /* ---------- shared pieces ---------- */

  interface Run { b: Brand; a: Args; rep: BrandReport; t0: number; deadline: number; now: () => number; source: ReportSource; mp: string; st: OrdState | undefined; cycle: number; asked?: OrdPending }
  // function declarations on purpose: they sit after the `return` above and must still exist when run() is called
  /** the time this brand may still use for asking and waiting */
  function left(r: Run): number { return r.deadline - r.now(); }
  /** the time the whole run has: what was fetched may still be written in it */
  function runLeft(r: Run): number { return budget - (r.now() - r.t0); }
  /** Keep the brand's note. Answers '' or why it could not be kept. */
  async function saveOrd(b: Brand, st: OrdState): Promise<string> {
    try { await within(d.store.setMeta(ordKey(b), st), storeMs, 'the note of this orders run'); return ''; } catch (e) { return msg(e); }
  }
  function read(what: string, p: Promise<OrderRow[]>): Promise<OrderRow[]> { return within(p, storeMs, what); }

  /** Ask for the window's report and turn it into rows. Returns what to do next; never throws for "empty" or "not ready". */
  async function fetchWindow(r: Run, from: string, to: string, keepWindow: boolean, reportId?: string):
    Promise<{ kind: 'pending'; reportId: string } | { kind: 'empty'; why: string } | { kind: 'rows'; reportId?: string; lines: number; rows: OrderRow[]; skipped: Skipped; dropped: DroppedLines } | { kind: 'refused'; why: string }> {
    const body = ordBody(from, to, r.now(), r.mp);
    if (!body) return { kind: 'empty', why: 'the window has not begun yet (nothing to ask Amazon for)' };
    const forAmazon = Math.max(0, left(r) - 20_000);                   // the rest is for the store
    const got = await r.source(r.b, body, Math.min(waitMs, forAmazon), reportId, forAmazon);
    if (got.kind === 'pending') return { kind: 'pending', reportId: got.reportId };
    if (got.kind === 'empty') return { kind: 'empty', why: got.why };
    const shape = reportShape(got.text);
    if (!shape.ok) return { kind: 'refused', why: shape.reason };
    if (shape.empty) return { kind: 'empty', why: 'the report has no text (no orders in the window)' };
    const lines = ordParse(got.text);
    if (!lines.length) return { kind: 'empty', why: 'the report has a header and no order lines' };
    const kept = dedupeWindow(lines, from, to), { rows, skipped } = toOrderRows(kept, keepWindow ? { from, to } : undefined);
    const why = tooManyBad(lines.length, skipped);
    if (why) return { kind: 'refused', why };
    return { kind: 'rows', reportId: got.reportId, lines: lines.length, rows, skipped, dropped: droppedLines(lines, kept) };
  }

  /* ---------- step ord ---------- */

  async function runOrd(r: Run) {
    const today = ptToday(r.now()), from = addDaysStr(today, -(ORD.syncDays - 1));
    r.rep.window = { from, to: today };
    // only a report of exactly today's window may replace today's window
    const old = r.st?.pending, held = old && old.from === from && old.to === today ? old : null;
    const askedAt = new Date(r.now()).toISOString();
    // a new report that exists at Amazon: if anything after it fails, run() keeps its id
    const note = (reportId: unknown) => { if (!held && typeof reportId === 'string' && reportId) r.asked = { reportId, from, to: today, askedAt, cycle: new Date(r.cycle).toISOString() }; };
    const got = await fetchWindow(r, from, today, true, held?.reportId).catch(e => { note((e as { reportId?: unknown })?.reportId); throw e; });
    if (got.kind === 'rows') note(got.reportId);
    if (got.kind === 'pending') {
      if (d.mode === 'write' && !held) {
        const why = await saveOrd(r.b, { pending: { reportId: got.reportId, from, to: today, askedAt, cycle: new Date(r.cycle).toISOString() }, writtenAt: r.st?.writtenAt ?? null });
        if (why) throw new Error(`the report is not ready and its id could not be kept (${why}); the next run asks again`);
      }
      r.rep.pending = { from, to: today };
      return;
    }
    if (got.kind === 'empty') { r.rep.skippedWhy = `${got.why}; the stored orders were left as they are`; return; }
    if (got.kind === 'refused') { r.rep.refused = got.why; return; }
    r.rep.lines = got.lines; r.rep.rows = got.rows.length; r.rep.skipped = got.skipped; r.rep.dropped = got.dropped;
    if (!got.rows.length) { r.rep.refused = 'no line of the report can be stored'; return; }

    let stored: OrderRow[] | null = null, readErr = '';
    try { stored = await read('the stored orders', d.store.getOrders(r.b, from, today)); } catch (e) { readErr = msg(e); }

    if (d.mode === 'dry') {
      r.rep.compare = stored ? compareOrders(got.rows, stored) : { error: 'the stored orders could not be read: ' + readErr };
      return;
    }
    if (!r.a.force) {
      // an error, not a refusal: the report is good, so its id is kept and the same report is written when the store answers again
      if (!stored) throw new Error(`the stored orders could not be read (${readErr}), so the shrink check cannot be made; nothing was written`);
      if (stored.length >= SHRINK_MIN_STORED && got.rows.length < Math.ceil(stored.length * SHRINK_KEEP)) {
        r.rep.refused = `the report has ${got.rows.length} lines for ${from} → ${today}, the store holds ${stored.length}: fewer than ${SHRINK_KEEP * 100}%, so it looks partial`;
        return;
      }
    }
    if (runLeft(r) <= 0) throw new Error('the run is over its time budget; nothing was written');
    const n = await within(d.store.replaceOrders(r.b, from, got.rows), storeMs, 'replaceOrders');
    r.rep.wrote = n;
    const warnings: string[] = [];
    if (n !== got.rows.length) warnings.push(`the store took ${n} lines, the report gave ${got.rows.length}`);
    const why = await saveOrd(r.b, { pending: null, writtenAt: new Date(r.now()).toISOString() });
    if (why) warnings.push(`the orders were written, but the note of this run was not kept: ${why}`);
    if (warnings.length) r.rep.warnings = warnings;
  }

  /* ---------- step hist ---------- */

  async function runHist(r: Run) {
    const today = ptToday(r.now());
    const raw = r.a.restart ? null : await within(d.store.getMeta(histKey(r.b)), storeMs, 'the history progress record');
    const prev = parseHistState(raw, today, r.b);
    const stamp = new Date(r.now()).toISOString();
    const st: HistState = prev || { cursor: ORD.start, lines: 0, windows: 0, done: false, startedAt: stamp, updatedAt: stamp };
    r.rep.windows = [];
    if (st.done) { r.rep.done = true; r.rep.cursor = st.cursor; r.rep.skippedWhy = `the history is already loaded (${st.lines} lines up to ${addDaysStr(st.cursor, -1)}); args.restart = true loads it again`; return; }

    const max = r.a.windows ?? (d.mode === 'dry' ? 1 : 6);
    let n = 0;
    while (st.cursor <= today && n < max) {
      if (left(r) < MIN_WINDOW_MS + 20_000) { r.rep.skippedWhy = 'time budget used up; the history goes on at the next run'; break; }
      const from = st.cursor, to = addDaysStr(from, ORD.histSpanDays) > today ? today : addDaysStr(from, ORD.histSpanDays);
      const w: WindowReport = { from, to };
      const got = await fetchWindow(r, from, to, false);
      if (got.kind === 'pending') { r.rep.pending = { from, to }; break; }
      if (got.kind === 'refused') { r.rep.refused = `${from} → ${to}: ${got.why}`; break; }
      if (got.kind === 'empty') w.note = got.why;
      else {
        w.lines = got.lines; w.rows = got.rows.length; w.skipped = got.skipped; w.dropped = got.dropped;
        if (d.mode === 'dry') {
          try { w.compare = compareOrders(got.rows, await read('the stored orders', d.store.getOrders(r.b, from, to))); }
          catch (e) { w.note = 'the stored orders could not be read: ' + msg(e); }
        } else {
          if (runLeft(r) <= 0) throw new Error('the run is over its time budget; this window was not written');
          const months = new Map<string, OrderRow[]>();
          for (const o of got.rows) { const ym = o.order_date.slice(0, 7); (months.get(ym) || months.set(ym, []).get(ym)!).push(o); }
          let wrote = 0;
          for (const ym of [...months.keys()].sort()) wrote += await within(d.store.upsertOrders(r.b, months.get(ym)!), storeMs, `upsertOrders ${ym}`);
          w.wrote = wrote; r.rep.wrote = (r.rep.wrote || 0) + wrote;
        }
      }
      r.rep.windows.push(w);
      st.cursor = addDaysStr(to, 1); st.lines += got.kind === 'rows' ? got.rows.length : 0; st.windows++; st.done = st.cursor > today; st.updatedAt = new Date(r.now()).toISOString();
      if (d.mode === 'write') await within(d.store.setMeta(histKey(r.b), st), storeMs, 'the history progress record');
      n++;
    }
    r.rep.cursor = st.cursor; r.rep.done = st.done;
  }
}
