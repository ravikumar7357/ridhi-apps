/* What the two MIS jobs share: how a run of many steps is reported back to runJob, and what "switched off" looks like.
 *
 * A MIS run is many small steps (one source, one brand each). Each step already catches its own failure and writes its
 * own row to sellora.fetch_runs, so one source being down never stops the others. That leaves one question for the
 * job: when should the whole run count as failed in backend.job_runs?
 *
 *   some steps failed   the run is OK, and the errors are kept in details — a token out on one brand is not an outage
 *   EVERY step failed   the run failed: that is not one bad source, it is the network, Supabase, or the keys
 *
 * This is deliberately NOT "retry": a MIS run that fails is tried again by its own timer, with fresh data, rather than
 * being replayed by the queue. Replaying it would ask Amazon for the same reports twice. */

import type { StepResult } from '../mis/live.ts';
import type { JobCtx } from '../lib/tasks.ts';
import { controlsFrom } from '../lib/controls.ts';

/** What a job answers when its switch is off: a run that did nothing, said plainly, instead of a silent zero. */
export function SKIPPED(envName: string): { rows: number; details: unknown } {
  return { rows: 0, details: { skipped: `${envName} is not "on"` } };
}

/** The same, for a job that is ON by default and was turned OFF by name (mis-sales: MIS_SALES=off). */
export function SKIPPED_OFF(envName: string): { rows: number; details: unknown } {
  return { rows: 0, details: { skipped: `${envName} is "off"` } };
}

const SWITCHES_WAIT_MS = 10_000;

/** The pause switches in backend.controls: pause_all, or pause:<job>. Answers the skipped run, or null to go on.
 *
 * When the switches cannot be READ (an error, or no answer in 10 s) the job RUNS, unlike the gateway, which then refuses
 * every call (loadControls). On purpose: these jobs feed the sales dashboard and must not stop on a small database hiccup. */
export async function pausedRun(ctx: JobCtx, job: string, waitMs = SWITCHES_WAIT_MS): Promise<{ rows: number; details: unknown } | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const rows = await Promise.race([
      ctx.db.select<{ key: string; value: unknown }>('controls', 'select=key,value'),
      new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${waitMs} ms`)), waitMs); }),
    ]);
    const c = controlsFrom(rows);
    const by = c.pausedAll ? 'pause_all' : c.paused(job) ? 'pause:' + job : '';
    return by ? { rows: 0, details: { skipped: `paused by ${by} in backend.controls` } } : null;
  } catch (e) {
    console.error(`${job}: the pause switches could not be read, so it runs as usual: ${String((e as Error)?.message || e).slice(0, 300)}`);
    return null;
  } finally { clearTimeout(timer); }
}

/** Fold a run's steps into runJob's answer. Throws only when every step failed. */
export function summarise(what: string, steps: StepResult[]): { rows: number; details: unknown } {
  const rows = steps.reduce((t, s) => t + (s.rows || 0), 0);
  const bad = steps.filter(s => !s.ok);
  const errors = bad.map(s => `${s.job}${s.brand ? ':' + s.brand : ''} — ${s.error}`);
  if (steps.length > 0 && bad.length === steps.length) {
    throw new Error(`${what}: every step failed · ${errors.slice(0, 3).join(' · ')}`);
  }
  return {
    rows,
    details: {
      steps: steps.length,
      failed: bad.length,
      ...(errors.length ? { errors } : {}),
      ran: steps.filter(s => s.ok).map(s => `${s.job}${s.brand ? ':' + s.brand : ''}`),
    },
  };
}
