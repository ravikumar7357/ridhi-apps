/* THE ONLY WAY THIS BACKEND CALLS AMAZON. Every job and route goes through AmazonGateway.call; nothing else may fetch
 * an Amazon address. In order, for every call:
 *
 *   1. switches   paused? is this dataset ours? If not, refuse before anything is sent (controls.ts).
 *   2. speed      wait for a token under Amazon's limit for this kind of call, times our share (amazon-limits.ts,
 *                 limiter.ts). A long wait is not slept through: the call is put off (ThrottledError) and the job
 *                 comes back on its next run.
 *   3. send       with the brand's login; a try is given up after 30 s, the reading of the answer included. A GET is then
 *                 tried again; a POST is not, because Amazon may have accepted it.
 *   4. listen     429 → wait as long as Amazon's Retry-After says (or its rate header, or a doubling wait), then try
 *                 again; a long wait is put off the same way. 5xx → a short wait and try again. Other errors are
 *                 thrown with Amazon's words. An error is NEVER turned into an empty answer.
 *   5. count      every outcome is counted per brand and call; flush() adds the counts to backend.amazon_calls. */

import { OPS, effective, type Op } from './amazon-limits.ts';
import type { Limiter } from './limiter.ts';
import type { Controls, Dataset } from './controls.ts';
import type { Brand, Env } from './env.ts';
import type { DbLike } from './db.ts';
import { adsClientId, adsHost, adsToken, spHost, spToken } from './amazon.ts';

export class NotOwnerError extends Error {
  constructor(dataset: string, owner: string) { super(`Not fetched: "${dataset}" belongs to ${owner}, not this backend.`); }
}
export class PausedError extends Error {
  constructor(what: string) { super(`Not fetched: ${what} is paused.`); }
}
/** Paused only because the switches could not be read: nothing was asked and nobody chose it, so the queue tries again (retryAfterMs). */
export class SwitchesUnreadError extends PausedError {
  retryAfterMs = 2 * 60_000;
  constructor() { super('everything'); this.message = 'Not fetched: everything counts as paused, because the switches (backend.controls) could not be read.'; }
}
/** "Come back later": a job hands the wait (retryAfterMs) on, so that the queue tries the task again. */
export const isWait = (e: unknown): e is ThrottledError | SwitchesUnreadError => e instanceof ThrottledError || e instanceof SwitchesUnreadError;
/** Amazon (or our own limit) says wait. Nothing was lost: come back after retryAfterMs. */
export class ThrottledError extends Error {
  retryAfterMs: number;
  constructor(op: string, retryAfterMs: number, by: 'amazon' | 'limit') {
    super(`${op}: ${by === 'amazon' ? 'Amazon said slow down' : 'our speed limit is used up'}; try again in ${Math.ceil(retryAfterMs / 1000)} s.`);
    this.retryAfterMs = retryAfterMs;
  }
}
export class AmazonError extends Error {
  status: number;
  body: string;
  constructor(op: string, status: number, body: string) {
    super(`${op} ${status}: ${body.slice(0, 300)}`);
    this.status = status;
    this.body = body;
  }
}

export interface Req {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  /** Extra headers for this one call, on top of the login headers. Ads needs it: every Ads endpoint except
   *  /v2/profiles is scoped to a profile with Amazon-Advertising-API-Scope, and 401s without it. */
  headers?: Record<string, string>;
}

export interface CallCtx {
  /** Which data this call is for. Required, so ownership is always checked. */
  dataset: Dataset;
  /** The job making the call, for its pause switch. */
  job?: string;
  /** This read is only COMPARED with what the owner has; nothing is stored from it. Lets the calls in COMPARE_READS through while the
   *  dataset belongs to Apps Script. For any other call it changes nothing. The pause switches and the speed limit hold as always. */
  compareOnly?: true;
}

/** The only calls a dry run may make on a dataset this backend does not own (23 Dec: without them the stock could never be proven before
 *  the switch-over). Plain reads that change nothing at Amazon. Adding one doubles that read for as long as both systems run: ask first. */
const COMPARE_READS: Partial<Record<Dataset, readonly Op[]>> = {
  'fba-inventory': ['fbaInventory.getInventorySummaries', 'awd.listInventory'],
};
const mayCompare = (op: Op, req: Req, ctx: CallCtx): boolean =>
  ctx.compareOnly === true && (req.method ?? 'GET') === 'GET' && req.body === undefined && !!COMPARE_READS[ctx.dataset]?.includes(op);

/** How one Amazon API is reached: its address and login headers for a brand. */
export type Transport = (brand: Brand) => Promise<{ host: string; headers: Record<string, string> }>;

export interface GatewayDeps {
  env: Env;
  limiter: Limiter;
  controls: Controls;
  transports?: Partial<Record<'sp' | 'ads', Transport>>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Waits longer than this are put off instead of slept through (a function must not sit idle for minutes). */
  maxInlineWaitMs?: number;
  maxTries?: number;
  /** One try, from sending to the last byte of the answer (default 30 s). */
  callTimeoutMs?: number;
}

export const CALL_TIMEOUT_MS = 30_000;

type Outcome = 'ok' | 'throttled' | 'error' | 'deferred' | 'refused';

export class AmazonGateway {
  private d: GatewayDeps;
  private now: () => number;
  private sleep: (ms: number) => Promise<void>;
  private maxInline: number;
  private maxTries: number;
  private callTimeoutMs: number;
  private counts = new Map<string, number>();

  constructor(deps: GatewayDeps) {
    this.d = deps;
    this.now = deps.now || Date.now;
    this.sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    this.maxInline = deps.maxInlineWaitMs ?? 20_000;
    this.maxTries = deps.maxTries ?? 4;
    this.callTimeoutMs = deps.callTimeoutMs ?? CALL_TIMEOUT_MS;
  }

  private count(brand: Brand, op: Op, outcome: Outcome) {
    const k = `${brand}|${op}|${outcome}`;
    this.counts.set(k, (this.counts.get(k) || 0) + 1);
  }

  private async transport(api: 'sp' | 'ads', brand: Brand) {
    const t = this.d.transports?.[api];
    if (t) return t(brand);
    if (api === 'sp') {
      return { host: spHost(this.d.env, brand), headers: { 'x-amz-access-token': await spToken(this.d.env, brand, this.now()) } };
    }
    // Ads, like adsCall_: a bearer token plus the client id. The profile scope is per call, so it comes from req.headers.
    return {
      host: adsHost(this.d.env, brand),
      headers: {
        Authorization: 'Bearer ' + await adsToken(this.d.env, brand, this.now()),
        'Amazon-Advertising-API-ClientId': adsClientId(this.d.env, brand),
      },
    };
  }

  async call<T = any>(op: Op, brand: Brand, req: Req, ctx: CallCtx): Promise<T> {
    const spec = OPS[op];
    if (!spec) throw new Error(`Unknown Amazon call "${op}": add it to amazon-limits.ts with its limit first.`);
    const c = this.d.controls;

    // 1. switches
    if (c.unreadable) { this.count(brand, op, 'refused'); throw new SwitchesUnreadError(); }
    if (c.pausedAll) { this.count(brand, op, 'refused'); throw new PausedError('all Amazon calls'); }
    if (ctx.job && c.paused(ctx.job)) { this.count(brand, op, 'refused'); throw new PausedError(`the job "${ctx.job}"`); }
    const owner = c.owner(ctx.dataset);
    if (owner !== 'backend' && !mayCompare(op, req, ctx)) { this.count(brand, op, 'refused'); throw new NotOwnerError(ctx.dataset, owner); }

    const lim = effective(op, c.share);
    const key = `${brand}:${op}`;

    for (let attempt = 0; ; attempt++) {
      // 2. speed
      const wait = await this.d.limiter.take(key, lim.rate, lim.burst);
      if (wait > 0) {
        if (wait > this.maxInline) { this.count(brand, op, 'deferred'); throw new ThrottledError(op, wait, 'limit'); }
        await this.sleep(wait);
        const again = await this.d.limiter.take(key, lim.rate, lim.burst);
        if (again > 0) { this.count(brand, op, 'deferred'); throw new ThrottledError(op, again, 'limit'); }
      }

      // 3. send
      const t = await this.transport(spec.api, brand);
      const url = new URL(t.host + req.path);
      for (const [k, v] of Object.entries(req.query || {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
      const method = req.method || 'GET';
      const signal = AbortSignal.timeout(this.callTimeoutMs);                // one limit for the whole try, the reading of the answer included
      let r: Response, text = '', answered = false;
      try {
        const res = await fetch(url, {
          method,
          headers: { ...t.headers, ...(req.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(req.headers || {}) },
          body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
          signal,
        });
        r = res; answered = true;
        text = await res.text().catch(e => { if (res.ok) throw e; return ''; });      // an error answer is known by its status, with or without its words
      } catch (e) {
        this.count(brand, op, 'error');
        const late = signal.aborted;
        // After a timeout, or once Amazon had begun to answer, a POST may already have been accepted: only a GET is sent again then.
        const again = method === 'GET' || (!late && !answered);
        // routes/mcf.ts knows a time-out by the ending "took longer than N s": keep it
        if (!again || attempt + 1 >= this.maxTries) throw new AmazonError(op, 0, late ? `Amazon's answer took longer than ${Math.round(this.callTimeoutMs / 1000)} s` : 'network: ' + String((e as Error)?.message || e));
        await this.sleep(1500 * (attempt + 1));
        continue;
      }

      // 4. listen
      if (r.status === 429) {
        this.count(brand, op, 'throttled');
        const ra = Number(r.headers.get('retry-after'));
        const hinted = Number(r.headers.get('x-amzn-ratelimit-limit'));
        const backoff = ra > 0 ? ra * 1000
          : (hinted > 0 ? 1000 / hinted : Math.min(60_000, 1000 / lim.rate)) * 2 ** attempt;
        if (backoff > this.maxInline || attempt + 1 >= this.maxTries) throw new ThrottledError(op, backoff, 'amazon');
        await this.sleep(backoff);
        continue;
      }
      if (r.status >= 500) {
        this.count(brand, op, 'error');
        if (attempt + 1 >= this.maxTries) throw new AmazonError(op, r.status, text);
        await this.sleep(1500 * (attempt + 1));
        continue;
      }
      if (!r.ok) { this.count(brand, op, 'error'); throw new AmazonError(op, r.status, text); }

      // 5. count
      this.count(brand, op, 'ok');
      return (text ? JSON.parse(text) : null) as T;
    }
  }

  /** What this gateway did since the last flush: one row per brand, call and outcome. */
  stats(): { brand: string; op: string; outcome: string; n: number }[] {
    return [...this.counts].map(([k, n]) => { const [brand, op, outcome] = k.split('|'); return { brand, op, outcome, n }; });
  }

  /** Add the counts to backend.amazon_calls (per minute) and start again. Never throws: counting is best effort. */
  async flush(db: DbLike): Promise<void> {
    const rows = this.stats();
    if (!rows.length) return;
    this.counts.clear();
    try { await db.rpc('count_calls', { p_rows: rows }); } catch { /* the calls themselves went fine */ }
  }
}
