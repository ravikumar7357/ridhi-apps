/* JOB · REPLENISH SNAPSHOT (12 Dec 2026). Port of Pricing-API/ReplSnap.gs, step `repl` of InvSync.
 *
 *   REPL_SNAP_JOB unset / 'off'   the job does nothing (the default)
 *   REPL_SNAP_JOB = 'dry'         builds the snapshot and compares it, row by row, with what ERP data holds now (read through the
 *                                 server's own reader, erp/reads/repl-feed.ts); reports the differences; WRITES NOTHING
 *   REPL_SNAP_JOB = 'write'       also writes it (needs Umesh's yes before it is ever set anywhere)
 *   anything else counts as 'off' — never as 'write'.
 *
 * Task: { job: 'repl-snap', brand?: 'SP'|'CPC', args?: { force?: true } }. No brand = both, one after the other.
 *
 * Every run, per brand: wait for a stock run that is going (dry-stock.ts) → load the inputs (timeout) → build the rows
 * (rules-biz/repl-snap.ts) → in 'write' only: refuse old stock and an implausible snapshot, read the switches again
 * → write ALL OR NOTHING in the page's order: the rows chunks first (replrows, replslimrows, replshoprows), the headers
 * last (repl, replslim, replshop) — the reader refuses a header whose row count differs, so a half-written snapshot is never read
 * as whole; chunks a smaller snapshot no longer uses are deleted after the headers. One run at a time; a time budget for the run.
 *
 * WHO MAY WRITE ('write' only; this job makes no Amazon call, so the gateway's own checks never see it): the switches in
 * backend.controls are read before anything else and again just before a brand's first write. Unless owner:fba-inventory is `backend`
 * and neither pause_all nor pause:repl-snap is on, nothing is written; switches that cannot be read count as "no" (loadControls).
 * Giving the dataset back to Apps Script is therefore enough to stop this job, without a restart.
 * STOCK AGE ('write' only): stock older than 60 minutes is refused: the stock run of this tick failed or has not run, and its old figures
 * must not go out under a new time. args.force lifts neither of these two.
 *
 * READING A DRY REPORT, per brand: `comparable` is true only when the stock came from a dry stock run and is less than 20 minutes apart
 * from the live snapshot (`ageGapMin`); judge the switch-over on those runs only, by `compare.decisions` first.
 *
 *   histAsOf     the year history (lym, lyw30, lyw90 …) is built as of the live snapshot's own history, which Apps Script keeps for up to 20 hours;
 *                missing = the live header gave no usable time, so ours is as of this run and lyw30 / lyw90 differ by the age of theirs.
 *   ordersTo     the newest order we had. Both sides pull orders every 6 hours, at different times: sales may differ by what came in between.
 *   compare.examples  per field, a few SKUs with both values.
 *   compare.results   differing worked-out figures, by the inputs that differ on the same row. Only `noInput` can point at the rules.
 *
 * THE PLAUSIBILITY RULE (code: implausible() in rules-biz/repl-snap.ts): nothing is written when the new snapshot is empty, or has
 * fewer than 80% of the rows of the current one — unless the task carries args.force === true (which lifts the 80% rule only). When
 * the current snapshot cannot be read the check cannot be made, so nothing is written either (again unless forced).
 *
 * WHAT THE LATER InvSync PORT MUST PROVIDE: `SnapshotInputs.forBrand(brand)` (see BrandInputs in rules-biz/repl-snap.ts), i.e. what
 * InvSync.gs keeps in the fabricrush-inventory project and ReplSnap read with invReadSet_/invGet_:
 *   inv    = { cols: idx/inv_<B>.cols (the sheet header row, text), rows: inv/<B>_<i> rows concatenated, at: idx/inv_<B>.at (ms) };
 *            null when idx/inv_<B> has no chunks.   Needed headers: SKU, Image, ASIN, Parent ASIN, Color, Size, Sub-Category,
 *            Total Stock, Warehouse, Fulfillable, Unsellable, Reserved_Orders, Inbound_Receiving, AWD Available, AWD Transit,
 *            Last 7/14/30/90 Days, Last 90 Days $, Air DOS/Qty, Sea DOS/Qty, and one "<Mon> '<yy> Rec." column per month.
 *   ships  = ship/<B>_<i> rows (INV_SHIP_COLS order: Ship Date ms, ETA ms, Selling Month, FBA ID, SKU, Qty, Mode, Status, Transit Days,
 *            Shipment Name, Date From); [] when none.
 *   cat    = cat/<B>_<i> rows (column 0 = SKU); [] when none.
 *   orders = { at: idx/ord_<B>.at, months: Object.keys(idx/ord_<B>.months), read(ym) → ord/<B>_<ym> rows concatenated }
 *            (INV_ORD_COLS order: Order ID, Purchase Date/Time, Date, SKU, ASIN, Units, Revenue, Order Status, Sales Channel, MCF).
 * Until InvSync is ported, the real provider can read the Firestore project fabricrush-inventory (a later piece). */

import type { JobCtx, JobDef, Task } from '../lib/tasks.ts';
import type { DocSink, SinkDoc } from '../lib/doc-sink.ts';
import type { StockOrigin } from './dry-stock.ts';
import { loadControls, type Dataset } from '../lib/controls.ts';
import { NotOwnerError, PausedError, SwitchesUnreadError } from '../lib/gateway.ts';
import { REPL, buildBrandSnapshot, diffHeaders, diffRows, implausible, snapshotDocs, staleChunkPaths, type Brand, type BrandInputs, type HeaderDiff, type HeaderLists, type HistAsOf, type Row, type SnapshotDiff, type SnapshotInputs } from '../erp/rules-biz/repl-snap.ts';

export type ReplSnapMode = 'off' | 'dry' | 'write';
export const replSnapMode = (v: string | undefined): ReplSnapMode => { const s = String(v ?? '').trim().toLowerCase(); return s === 'dry' || s === 'write' ? s : 'off'; };

/** What ERP data holds now, per brand (null = that brand has no snapshot). The default reads it through replFeedProvider. */
export type CurrentSnapshot = { rows: readonly Row[]; at?: unknown; /** repl/<B>.histDiag: when its year history was built, and its last order */ histDiag?: unknown } & HeaderLists;
export type CurrentSnapshots = Partial<Record<Brand, CurrentSnapshot | null>>;
export const NO_SNAPSHOT = /^There is no replenishment snapshot/;

/** Adapter: the server's reader (replFeedProvider(...)) → the current rows per brand. "No snapshot at all" is an answer (both null). */
export function currentFromFeed(feed: () => Promise<{ snapshot: unknown }>): () => Promise<CurrentSnapshots> {
  return async () => {
    try {
      const s = (await feed()).snapshot as Record<string, CurrentSnapshot | null | undefined>;
      return { SP: s?.SP ?? null, CPC: s?.CPC ?? null };
    } catch (e) {
      if (NO_SNAPSHOT.test(String((e as Error)?.message))) return { SP: null, CPC: null };
      throw e;
    }
  };
}

export interface ReplSnapDeps {
  mode: ReplSnapMode;
  inputs: SnapshotInputs;
  /** needed in 'write' only */
  sink?: DocSink;
  current: () => Promise<CurrentSnapshots>;
  /** wait for the stock run of the same tick (dry-stock.ts), in both modes; in dry mode it also says afterwards which stock the inputs used */
  dryStock?: { settle(brand: Brand): Promise<void>; origin(brand: Brand): StockOrigin | undefined };
  now?: () => number;
  log?: (line: object) => void;
  /** the whole run's time budget; no new brand or write starts after it (default BUDGET_MS) */
  budgetMs?: number;
  /** loading one brand's inputs, the same in both modes (default LOAD_TIMEOUT_MS) */
  loadTimeoutMs?: number;
}

/** One brand's inputs took up to 146 s (22 Dec) once the orders went back to 2025, with other jobs reading beside it. */
export const LOAD_TIMEOUT_MS = 210_000;
/** Reading the snapshot that is live now. */
export const CURRENT_TIMEOUT_MS = 120_000;
/** Room for the first read of the live snapshot (2 minutes), the longest wait for the stock run (4) and two brands at the load limit (7);
 *  below the 15 minutes after which the durable queue (pg-boss) gives a task up. The in-memory queue cuts nothing. */
export const BUDGET_MS = 13 * 60_000;
/** write: stock that is only too old is tried again after this: the stock run may itself be waiting for Amazon's speed limit */
export const COME_BACK_MS = 5 * 60_000;
/** write: the oldest stock a snapshot may be built from */
export const MAX_STOCK_AGE_MS = 60 * 60_000;
/** dry: stock and live snapshot further apart than this do not prove anything */
export const COMPARABLE_GAP_MS = 20 * 60_000;
const DATASET: Dataset = 'fba-inventory', JOB = 'repl-snap';
const CONTROLS_MS = 60_000;

const BRANDS: readonly Brand[] = ['SP', 'CPC'];
/** A time as ERP data holds it (ISO text, or milliseconds) → ms; anything else NaN. */
const timeOf = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN);

/** dry: the purchase time of our newest order (the source gives ISO texts, so they sort as text); '' when there is none. */
async function newestOrder(i: BrandInputs): Promise<string> {
  const last = [...i.orders.months].sort().at(-1);
  let max = '';
  if (last) for (const r of await i.orders.read(last)) { const t = String(r[1] ?? ''); if (t > max) max = t; }
  return max;
}

/** dry: the moment of the live snapshot's year history; undefined when its header does not say so, or says something impossible. */
function histAsOf(diag: unknown, nowMs: number): HistAsOf | undefined {
  const d = (diag && typeof diag === 'object' ? diag : {}) as { builtAt?: unknown; histEnd?: unknown };
  const at = timeOf(d.builtAt), until = timeOf(d.histEnd);
  return at <= nowMs && nowMs - at < 24 * 3600_000 && until <= at ? { at, until } : undefined;       // NaN fails every comparison
}

/** Why this job may not write now, as the error the gateway would give; null = it may. */
async function notAllowed(ctx: JobCtx): Promise<Error | null> {
  const c = await within(loadControls(ctx?.db), CONTROLS_MS, 'the switches').catch(() => null);      // null: no answer in time
  if (!c || c.unreadable) return new SwitchesUnreadError();                 // nobody chose that: the queue tries again
  if (c.pausedAll) return new PausedError('everything, so repl-snap');
  if (c.paused(JOB)) return new PausedError(`the job "${JOB}"`);
  const owner = c.owner(DATASET);
  return owner === 'backend' ? null : new NotOwnerError(DATASET, owner);
}

/** Why this stock is too old (or has no usable time) to publish; null = it is fresh. `old` = only its age is wrong, so waiting can help. */
function staleStock(atMs: number, nowMs: number): { why: string; old: boolean } | null {
  if (!Number.isFinite(atMs) || atMs <= 0) return { why: 'the stock has no readable time', old: false };
  const age = nowMs - atMs;
  if (age > MAX_STOCK_AGE_MS) return { why: `the stock is ${Math.round(age / 60_000)} minutes old (limit ${MAX_STOCK_AGE_MS / 60_000}): the stock run of this round has not written`, old: true };
  if (age < -5 * 60_000) return { why: 'the time of the stock is in the future', old: false };
  return null;
}

const within = <T>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  const guard = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} did not answer within ${Math.round(ms / 1000)} seconds.`)), ms); });
  return Promise.race([p, guard]).finally(() => clearTimeout(t));
};
const oldCounts = (n: number) => ({ full: Math.ceil(n / REPL.chunk) || 1, slim: Math.ceil(n / REPL.slimChunk) || 1, shop: Math.ceil(n / REPL.shopChunk) || 1 });

interface BrandReport { brand: Brand; rows?: number; stopped?: number; stockAt?: string; stockFrom?: StockOrigin; storedAt?: unknown; ageGapMin?: number | null; comparable?: boolean; histAsOf?: string; ordersTo?: string; compare?: SnapshotDiff | { error: string }; header?: HeaderDiff; refused?: string; oldStock?: true; tryAgain?: true; wrote?: { docs: number; rows: number }; warnings?: string[]; error?: string; ms: number }

export function makeReplSnapJob(d: ReplSnapDeps): JobDef {
  const now = d.now || Date.now, budget = d.budgetMs ?? BUDGET_MS, loadMs = d.loadTimeoutMs ?? LOAD_TIMEOUT_MS;
  let busy = false;

  return {
    name: JOB,
    async run(task: Task, ctx: JobCtx) {
      if (d.mode === 'off') return { rows: 0, details: { skipped: 'REPL_SNAP_JOB is off' } };
      if (busy) return { rows: 0, details: { skipped: 'the last run is still going' } };
      if (task?.brand !== undefined && !BRANDS.includes(task.brand)) throw new Error(`repl-snap: the brand "${String(task.brand)}" is not SP or CPC.`);
      if (d.mode === 'write' && !d.sink) throw new Error('repl-snap: write mode needs a document sink.');
      busy = true;
      try {
        if (d.mode === 'write') { const no = await notAllowed(ctx); if (no) throw no; }      // before anything is read
        const t0 = now(), force = task?.args?.force === true;
        const brands = task?.brand ? [task.brand] : [...BRANDS];
        let cur: CurrentSnapshots = {}, curErr = '';
        try { cur = await within(d.current(), Math.min(loadMs, CURRENT_TIMEOUT_MS), 'the current snapshot'); } catch (e) { curErr = String((e as Error)?.message || e).slice(0, 300); }

        const reports: BrandReport[] = [];
        let written = 0;
        for (const b of brands) {
          const tb = now(), rep: BrandReport = { brand: b, ms: 0 };
          reports.push(rep);
          try {
            if (now() - t0 > budget) throw new Error('the run is over its time budget; this brand was not started');
            if (d.dryStock) await d.dryStock.settle(b);
            const inputs = await within(Promise.resolve(d.inputs.forBrand(b)), loadMs, `${b} inputs`);
            const cb = cur[b] ?? null;
            if (d.mode === 'dry') {
              rep.stockFrom = d.dryStock?.origin(b);
              /* Apps Script has normally written its snapshot before this run (inv-times.ts), but on a slow round it comes while this one waits:
                 read it again now, so that new is compared with new. If that read fails, the one from the start stands. */
              let live = cb, liveErr = curErr;
              try { live = (await within(d.current(), loadMs, 'the current snapshot'))[b] ?? null; liveErr = ''; } catch (e) { if (curErr) liveErr = String((e as Error)?.message || e).slice(0, 300); }
              const asOf = liveErr ? undefined : histAsOf(live?.histDiag, now());
              if (asOf) rep.histAsOf = new Date(asOf.at).toISOString();
              const snap = await buildBrandSnapshot(b, inputs, now(), asOf);
              rep.rows = snap.rows.length; rep.stopped = snap.stoppedN;
              const newest = await newestOrder(inputs);
              if (newest) rep.ordersTo = newest;
              rep.storedAt = live?.at;
              const gap = Math.abs(timeOf(rep.stockFrom?.at) - timeOf(live?.at));             // NaN when either time is not known
              rep.ageGapMin = Number.isFinite(gap) ? Math.round(gap / 60_000) : null;
              rep.comparable = !liveErr && rep.stockFrom?.source === 'dry-run' && gap < COMPARABLE_GAP_MS;
              rep.compare = liveErr ? { error: 'the current snapshot could not be read: ' + liveErr } : diffRows(snap.rows, live ? live.rows : []);
              if (!liveErr) rep.header = diffHeaders(snap, live);
              continue;
            }
            const snap = await buildBrandSnapshot(b, inputs, now());          // what is written always has a fresh history
            rep.rows = snap.rows.length; rep.stopped = snap.stoppedN;
            const stockMs = Number(inputs.inv?.at), old = staleStock(stockMs, now());
            if (old) { rep.refused = old.why; if (old.old) rep.oldStock = true; continue; }                                        // force does not lift this
            rep.stockAt = new Date(stockMs).toISOString();
            const why = curErr && !force ? `the current snapshot could not be read (${curErr}), so the 80% check cannot be made` : implausible(snap.rows.length, cb ? cb.rows.length : null, force);
            if (why) { rep.refused = why; continue; }
            const docs = snapshotDocs(b, snap, now());
            const no = await notAllowed(ctx);                     // again: loading takes minutes, and a switch may have been turned meanwhile
            if (no) { rep.refused = no.message; if (no instanceof SwitchesUnreadError) rep.tryAgain = true; continue; }
            if (now() - t0 > budget) throw new Error('the run is over its time budget; nothing was written for this brand');
            const t = new Date(now()).toISOString();
            const put = (list: { p: string; v: Row }[]): SinkDoc[] => list.map(x => ({ k: 'put', p: x.p, v: x.v, t }));
            await d.sink!.put(put(docs.rowDocs));                 // the rows first …
            await d.sink!.put(put(docs.headerDocs));              // … the headers last: a reader never meets a header ahead of its rows
            rep.wrote = { docs: docs.rowDocs.length + docs.headerDocs.length, rows: snap.rows.length };
            written += snap.rows.length;
            const stale = cb ? staleChunkPaths(b, docs.counts, oldCounts(cb.rows.length)) : [];
            if (stale.length) {
              try { await d.sink!.put(stale.map(p => ({ k: 'delete' as const, p, v: null, t }))); }
              catch (e) { rep.warnings = ['the snapshot is written; deleting old unused chunks failed: ' + String((e as Error)?.message || e).slice(0, 200)]; }
            }
          } catch (e) { rep.error = String((e as Error)?.message || e).slice(0, 300); }
          finally { rep.ms = now() - tb; }
        }

        const facts = { mode: d.mode, force, brands: reports, currentReadError: curErr || undefined, ms: now() - t0 };
        d.log?.({ job: 'repl-snap', ...facts });
        const failed = reports.filter(r => r.error || r.refused);
        if (failed.length) {
          const msg = failed.map(r => `${r.brand}: ${r.error || 'refused to write: ' + r.refused}`).join(' · ');
          // only old stock (the stock run may write in the meantime) or unreadable switches: ask the queue back; any other reason needs a person or the next timer
          throw Object.assign(new Error(msg), { details: facts }, failed.every(r => r.oldStock || r.tryAgain) ? { retryAfterMs: COME_BACK_MS } : {});
        }
        return { rows: written, details: facts };
      } finally { busy = false; }
    },
  };
}
