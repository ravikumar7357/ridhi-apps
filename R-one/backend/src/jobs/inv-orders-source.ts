/* WHERE THE ORDERS REPORT COMES FROM: Amazon, ONLY through the gateway (lib/gateway.ts) and the shared report helpers
 * (lib/reports.ts: reuse a matching report of the last hour before asking for a new one; createReport is limited to about 1 a
 * minute per brand). Jobs depend on the ReportSource type, not on Amazon, so the tests give them a fake.
 *
 * The answer is one of three, never a guess:
 *   text     the report is ready: its text
 *   empty    Amazon cancelled it — for the Orders report that is how a window WITHOUT orders ends (InvSync.gs treats it the
 *            same). It is NOT a result to replace stored orders with.
 *   pending  still being made after we waited `waitMs` — come back later with its reportId. (A window that ends "now" has a new
 *            end time at every run, so only the id finds that report again.)
 * A report that FAILED (FATAL), an error, a pause or a speed limit (ThrottledError) is thrown, never turned into an answer. */

import type { AmazonGateway } from '../lib/gateway.ts';
import type { Brand } from '../lib/env.ts';
import { DOWNLOAD_TIMEOUT_MS, collectReport, findOrCreateReport, type DownloadOpts, type ReportSpec } from '../lib/reports.ts';

export type ReportOutcome =
  | { kind: 'text'; text: string; reportId?: string }
  | { kind: 'empty'; why: string }
  | { kind: 'pending'; reportId: string };

/** `reportId` = a report asked for earlier: look at that one and ask for nothing new. `totalMs` = the time for everything, the download
 *  included: its three tries share what is left, so that a file that hangs cannot outlast the run. */
export type ReportSource = (brand: Brand, spec: ReportSpec, waitMs: number, reportId?: string, totalMs?: number) => Promise<ReportOutcome>;

const TRY_MIN_MS = 15_000;
/** The download's limits for the time that is left (its default limits when that is not known). */
export function downloadLimits(leftMs: number | undefined): DownloadOpts {
  if (leftMs === undefined) return {};
  return { tries: 3, waitMs: 1500, timeoutMs: Math.max(TRY_MIN_MS, Math.min(DOWNLOAD_TIMEOUT_MS, Math.floor((leftMs - 5000) / 3))) };
}

export const JOB_NAME = 'inv-orders';
const CALL = { dataset: 'orders-report' as const, job: JOB_NAME };

export interface SourceOpts {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** between two looks at a report (InvSync waited 15 s) */
  pollEveryMs?: number;
}

/** The real source: findOrCreateReport + collectReport on a gateway, polling for at most waitMs and at most a fixed number of looks. */
export function gatewaySource(gw: AmazonGateway, o: SourceOpts = {}): ReportSource {
  const now = o.now || Date.now;
  const sleep = o.sleep || ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  const every = Math.max(1000, o.pollEveryMs ?? 15_000);
  return async (brand, spec, waitMs, known, totalMs) => {
    if (!Number.isFinite(waitMs) || waitMs < 0) throw new Error('the report wait must be a number of milliseconds');
    const end = totalMs === undefined ? undefined : now() + totalMs;
    const reportId = known || (await findOrCreateReport(gw, brand, spec, CALL, now)).reportId;
    const until = now() + waitMs;
    const maxLooks = Math.floor(waitMs / every) + 2;          // a hard limit besides the clock
    for (let look = 0; look < maxLooks; look++) {
      try {
        const text = await collectReport(gw, brand, reportId, CALL, downloadLimits(end === undefined ? undefined : end - now()));
        if (text !== null) return { kind: 'text', text, reportId };
      } catch (e) {
        if (/^Amazon cancelled report /.test(String((e as Error)?.message))) return { kind: 'empty', why: `Amazon cancelled report ${reportId} (no orders in the window)` };
        throw e instanceof Error ? Object.assign(e, { reportId }) : e;     // the job may keep the id and collect the same report later
      }
      if (now() + every > until) break;
      await sleep(every);
    }
    return { kind: 'pending', reportId };
  };
}
