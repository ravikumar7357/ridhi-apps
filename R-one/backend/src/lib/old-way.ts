/* THE GO-BACK SWITCH (Umesh, 25 Dec): one row in backend.controls puts everything back on the way it worked before this backend.
 *
 *   old_way   missing or false   → as each screen, save and job is set
 *             anything else      → THE OLD WAY, for all of them at once:
 *                 jobs      not started (OldWayError); every owner:<dataset> reads as 'apps-script' (controls.ts)
 *                 saves     refused before anything is written, code 'old_way': the page saves by itself, as it always did
 *                 screens   refused, code 'old_way': the page keeps the rows it works out by itself
 *
 * No deploy and no restart: the row is looked at again after FRESH_MS. Set back to false, every single switch is as it was, because none
 * of them was changed. How to use it: R-one/backend/GO-BACK.md.
 *
 * WHEN THE SWITCH CANNOT BE READ the answer is the old way too: the page can always work without this server.
 * WHAT IS ALREADY RUNNING is let finish: a save is one database transaction in the same data the page saves to, and cutting a job in the
 * middle could leave half a snapshot. Only new work is turned away. */

import type { DbLike } from './db.ts';
import type { JobDef } from './tasks.ts';

export const OLD_WAY_KEY = 'old_way';
/** How long one look at the switch is used, so a busy screen does not ask the database at every request. */
export const FRESH_MS = 5_000;
const WAIT_MS = 3_000;

/** Jobs with nothing to go back to: the MIS jobs' Firebase version was deleted on 10 Dec, and the heartbeat only says "I am up".
 *  Stopping them would only make Sellora's figures old. pause_all and pause:<job> still stop MIS. */
export const NO_OLD_WAY: ReadonlySet<string> = new Set(['heartbeat', 'mis-live', 'mis-feeds', 'mis-sales']);

/** Only a missing row or a real `false` means "go on": a mistyped value ("true", 1, "on") must still bring the old way. */
export const isOldWay = (rows: readonly { key: string; value: unknown }[]): boolean => {
  const row = rows.find(r => r.key === OLD_WAY_KEY);
  return row !== undefined && row.value !== false;
};

export interface OldWayState { on: boolean; why: 'off' | 'switched on' | 'the switch could not be read' }

/** The job was not started because of the switch. The queue does not try it again: its next timer looks again. */
export class OldWayError extends Error {
  constructor(job: string) { super(`Not run: everything is switched back to the old way, so "${job}" is left to the old system.`); }
}
/** Not started because nobody could say how the switch stands: worth another try soon (retryAfterMs, as lib/jobs.ts reads it). */
export class OldWayUnreadError extends Error {
  retryAfterMs = 2 * 60_000;
  constructor(job: string) { super(`Not run: the go-back switch could not be read, so "${job}" waits.`); }
}

export class OldWay {
  private db: DbLike;
  private now: () => number;
  private log?: (line: object) => void;
  private waitMs: number;
  private last: { at: number; state: OldWayState } | null = null;
  private asking: Promise<OldWayState> | null = null;

  constructor(db: DbLike, o: { now?: () => number; log?: (line: object) => void; waitMs?: number } = {}) {
    this.db = db; this.now = o.now || Date.now; this.log = o.log; this.waitMs = o.waitMs ?? WAIT_MS;
  }

  /** How the switch stands, at most FRESH_MS old. Never throws. Requests that come together share one question. */
  async state(): Promise<OldWayState> {
    if (this.last && this.now() - this.last.at < FRESH_MS) return this.last.state;
    if (!this.asking) this.asking = this.look().finally(() => { this.asking = null; });
    return this.asking;
  }
  async on(): Promise<boolean> { return (await this.state()).on; }
  /** For /health: the last look, without a new one. */
  lastKnown(): OldWayState | null { return this.last?.state ?? null; }

  private async look(): Promise<OldWayState> {
    let timer: ReturnType<typeof setTimeout> | undefined, state: OldWayState, error = '';
    try {
      const rows = await Promise.race([
        this.db.select<{ key: string; value: unknown }>('controls', `select=key,value&key=eq.${OLD_WAY_KEY}`),
        new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${this.waitMs} ms`)), this.waitMs); }),
      ]);
      if (!Array.isArray(rows)) throw new Error('the answer was not a list');
      state = isOldWay(rows) ? { on: true, why: 'switched on' } : { on: false, why: 'off' };
    } catch (e) {
      error = String((e as Error)?.message || e).slice(0, 200);
      state = { on: true, why: 'the switch could not be read' };
    } finally { clearTimeout(timer); }
    if (this.last?.state.why !== state.why && (this.last || state.on)) this.log?.({ oldWay: state.on, why: state.why, ...(error ? { error } : {}) });
    this.last = { at: this.now(), state };
    return state;
  }
}

/** The same job, asking the switch first. A job without an old way (NO_OLD_WAY) is given back as it is. */
export function withOldWay(job: JobDef, sw: OldWay): JobDef {
  if (NO_OLD_WAY.has(job.name)) return job;
  return {
    name: job.name,
    async run(task, ctx) {
      const s = await sw.state();
      if (s.on) {
        if (s.why === 'switched on') return { rows: 0, details: { skipped: new OldWayError(job.name).message } };   // chosen, so not a failure and no alert
        throw new OldWayUnreadError(job.name);
      }
      return job.run(task, ctx);
    },
  };
}

/** What a page is told. `nothing was saved` is true: this is said before the save is begun. */
export const oldWayAnswer = (saving: boolean) => ({
  ok: false as const, code: 'old_way' as const,
  error: 'The ERP is switched back to the old way.' + (saving ? ' Nothing was saved by this server.' : ''),
});
