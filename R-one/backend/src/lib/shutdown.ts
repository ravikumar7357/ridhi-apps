/* A clean stop (deploy, docker stop, Ctrl+C), so a restart does not cut a staff save and leaves a trace of every job it cut:
 *
 *   timers stop → no new requests, no new tasks → open requests and running tasks get time to end →
 *   a job_runs row for each task still running, a log line for the waiting ones → database link closed → exit 0
 *
 * All of it fits in ONE total time. Docker kills the process 10 s after asking it to stop, unless the compose file says otherwise
 * (stop_grace_period), so the default is 8 s; SHUTDOWN_SECONDS raises it, and must stay below stop_grace_period. Long jobs
 * (minutes) are not waited for: every job is safe to run again, and its timer or RUN_AT_START does that. */

import type { RunLog } from './db.ts';
import type { StopResult } from './local-queue.ts';
import { runName, type Task } from './tasks.ts';

export const SHUTDOWN_MS = 8_000;
const SHUTDOWN_MAX_MS = 300_000;
/** Kept back from the waiting, for writing the job_runs rows and closing the database link. */
const TAIL_MS = 2_000;
export const STOPPED_ERROR = 'stopped by a server restart; it runs again at the next start';

/** SHUTDOWN_SECONDS → milliseconds: never under the 8 s default; anything unreadable = the default. */
export function shutdownMs(raw: string | undefined): number {
  const ms = Number(raw) * 1000;
  return ms > SHUTDOWN_MS ? Math.min(ms, SHUTDOWN_MAX_MS) : SHUTDOWN_MS;
}

/** Remembers which tasks run now and since when, for either queue. */
export class RunningTasks {
  private since = new Map<Task, number>();
  private now: () => number;
  constructor(now: () => number = Date.now) { this.now = now; }

  wrap<R>(run: (t: Task) => Promise<R>): (t: Task) => Promise<R> {
    return async t => {
      this.since.set(t, this.now());
      try { return await run(t); } finally { this.since.delete(t); }
    };
  }
  list(): Task[] { return [...this.since.keys()]; }
  startedAt(t: Task): number | undefined { return this.since.get(t); }
}

/** The parts of node:http's Server used here. */
export interface StoppableServer {
  close(done: (e?: Error) => void): unknown;
  closeIdleConnections(): void;
}

export interface ShutdownParts {
  totalMs: number;
  stopTimers: () => void;
  /** Asked at the moment of stopping: a stop may arrive before the server or the queue exists. */
  server: () => StoppableServer | undefined;
  queue: () => { stop(waitMs: number): Promise<StopResult> } | undefined;
  startedAt: (t: Task) => number | undefined;
  logRun: (r: RunLog) => Promise<void>;
  closeDb: () => Promise<void>;
  exit: (code: number) => void;
  log: (line: object) => void;
  now?: () => number;
}

/** Wait for `work`, but at most `ms`. Answers undefined when it was late or failed; never throws. */
async function within<T>(work: () => Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work(), new Promise<undefined>(r => { timer = setTimeout(() => r(undefined), Math.max(0, ms)); })]);
  } catch { return undefined; }
  finally { clearTimeout(timer); }
}

/** No new connections; true once every open request has been answered. */
function drain(server: StoppableServer): Promise<true> {
  return new Promise(resolve => {
    // a kept-alive connection turns idle only after its answer, so idle ones are closed again and again until none is left
    const sweep = setInterval(() => server.closeIdleConnections(), 100);
    sweep.unref();
    server.close(() => { clearInterval(sweep); resolve(true); });
    server.closeIdleConnections();
  });
}

/** Stop everything and exit 0, inside totalMs. Never throws. */
export async function shutdown(p: ShutdownParts): Promise<void> {
  const now = p.now ?? Date.now;
  const end = now() + p.totalMs;
  const left = () => Math.max(0, end - now());
  try {
    p.stopTimers();
    const wait = Math.max(0, p.totalMs - TAIL_MS);
    const server = p.server(), queue = p.queue();
    const [answered, stopped] = await Promise.all([
      server ? within(() => drain(server), wait) : true,
      queue ? within(() => queue.stop(wait), wait + 200) : undefined,   // the queue keeps the limit itself; the extra is only a safety net
    ]);
    if (!answered) p.log({ warn: 'stopping: some requests were still open and are cut' });
    const running = stopped?.running ?? [], dropped = stopped?.dropped ?? [];
    if (dropped.length) p.log({ msg: 'stopping: waiting tasks dropped', jobs: dropped.map(runName) });
    if (running.length) {
      p.log({ warn: 'stopping: running tasks are cut', jobs: running.map(runName) });
      const at = now();
      const rows = running.map((t): RunLog => ({ job: runName(t), started_at: new Date(p.startedAt(t) ?? at).toISOString(),
        finished_at: new Date(at).toISOString(), ok: false, rows_written: 0, error: STOPPED_ERROR }));
      // one row failing must not lose the others; 500 ms stay for closing the database link
      await within(() => Promise.all(rows.map(r => p.logRun(r).catch(e =>
        p.log({ warn: 'could not record a cut job', job: r.job, error: String((e as Error)?.message || e).slice(0, 200) })))), left() - 500);
    }
    await within(p.closeDb, left());
    p.log({ msg: 'stopped', cut: running.length, dropped: dropped.length });
  } catch (e) {
    try { p.log({ warn: 'the clean stop failed', error: String((e as Error)?.message || e).slice(0, 200) }); } catch { /* exit anyway */ }
  } finally { p.exit(0); }
}

/** Startup passes the gate before it starts the queue and the server. Once a stop was asked for, the gate never opens again: startup waits
 *  there while shutdown() (whose own time limit keeps the process alive) ends the process. */
export function makeStartGate(): { close(): void; pass(): Promise<void> } {
  let closed = false;
  return { close() { closed = true; }, pass: () => (closed ? new Promise<void>(() => {}) : Promise.resolve()) };
}

/** SIGTERM and SIGINT start the clean stop once; a second signal exits at once. */
export function onStopSignals(stop: (signal: string) => Promise<void>, o: {
  on: (signal: 'SIGTERM' | 'SIGINT', fn: () => void) => unknown; exit: (code: number) => void; log: (line: object) => void;
}): void {
  let asked = false;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    o.on(signal, () => {
      if (asked) { o.log({ msg: `${signal} again: exiting at once` }); o.exit(1); return; }
      asked = true;
      o.log({ msg: `${signal}: stopping` });
      void stop(signal);
    });
  }
}
