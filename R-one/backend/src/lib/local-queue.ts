/* The job queue and timers for running the backend as one ordinary Node process: on this PC, or on a plain
 * server (DigitalOcean). Same contract as the Google version (Cloud Tasks + Cloud Scheduler in index.ts):
 *
 *   a timer puts tasks on the queue → the queue runs a few at a time → runTask answers done / retry / failed
 *
 * Retries happen only for "retry" (Amazon or our own speed limit said wait), with a growing wait, like Cloud Tasks.
 * The queue lives in memory: if the process stops, waiting tasks are lost and the next timer tick queues them again.
 * That is fine because every job reads what it needs fresh; nothing is half-done between runs. A planned stop calls
 * stop(), which gives running tasks a little time and answers what was cut or never ran (lib/shutdown.ts logs it). */

import type { Task, TaskResult } from './tasks.ts';

export interface QueueOpts {
  /** How many tasks run at the same time. */
  concurrency?: number;
  /** Tries per task, counting the first. */
  maxAttempts?: number;
  minBackoffMs?: number;
  maxBackoffMs?: number;
  /** Stand-in for setTimeout, so tests control time. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  log?: (line: object) => void;
  /** Told about each task that ended as failed (not about one that will be tried again). In-memory queue only. */
  onFailed?: (r: TaskResult) => void;
}

export interface StopResult {
  /** True when nothing was still running at the end of the wait. */
  finished: boolean;
  running: Task[];
  /** Tasks that were waiting (or waiting for another try) and never ran. */
  dropped: Task[];
}

interface Item { task: Task; attempt: number }
interface Retry { item: Item; timer: unknown }

export class LocalQueue {
  private run: (t: Task) => Promise<TaskResult>;
  private o: QueueOpts;
  private waiting: Item[] = [];
  private active = new Set<Item>();
  private retries = new Set<Retry>();
  private counts = { done: 0, failed: 0, retried: 0 };
  private stopping = false;
  private dropped: Task[] = [];
  private idleWaiters = new Set<() => void>();

  constructor(run: (t: Task) => Promise<TaskResult>, o: QueueOpts = {}) {
    this.run = run;
    this.o = o;
  }

  enqueue(task: Task, attempt = 1): void {
    if (this.stopping) { this.dropped.push(task); return; }
    this.waiting.push({ task, attempt });
    this.pump();
  }

  stats() {
    return { pending: this.waiting.length, running: this.active.size, ...this.counts };
  }

  /** Take no more tasks, forget the waiting ones and the retry waits, and give the running ones up to waitMs to end.
   *  Never throws. The running tasks cannot be cut from here: the caller ends the process. */
  async stop(waitMs: number): Promise<StopResult> {
    this.stopping = true;
    for (const i of this.waiting.splice(0)) this.dropped.push(i.task);
    for (const r of this.retries) {
      clearTimeout(r.timer as ReturnType<typeof setTimeout>);
      this.dropped.push(r.item.task);
    }
    this.retries.clear();
    if (this.active.size) {
      await new Promise<void>(resolve => {
        const end = () => { clearTimeout(timer); this.idleWaiters.delete(end); resolve(); };
        const timer = setTimeout(end, Math.max(0, waitMs));
        this.idleWaiters.add(end);
      });
    }
    return { finished: this.active.size === 0, running: [...this.active].map(i => i.task), dropped: [...this.dropped] };
  }

  private pump(): void {
    const max = Math.max(1, this.o.concurrency ?? 2);
    while (!this.stopping && this.active.size < max && this.waiting.length) {
      const item = this.waiting.shift()!;
      this.active.add(item);
      this.run(item.task)
        .catch((e): TaskResult => ({ job: item.task.job, ok: false, rows: 0, ms: 0, error: String((e as Error)?.message || e), outcome: 'failed' }))
        .then(r => this.after(item, r))
        .finally(() => {
          this.active.delete(item);
          this.pump();
          if (!this.active.size) for (const w of [...this.idleWaiters]) w();
        });
    }
  }

  private after(item: Item, r: TaskResult): void {
    const maxTries = this.o.maxAttempts ?? 5;
    if (r.outcome === 'retry' && item.attempt < maxTries) {
      if (this.stopping) { this.dropped.push(item.task); return; }   // no time left for another try
      const min = this.o.minBackoffMs ?? 10_000, cap = this.o.maxBackoffMs ?? 600_000;
      const wait = Math.min(cap, Math.max(r.retryAfterMs || 0, min * 2 ** (item.attempt - 1)));
      this.counts.retried++;
      const retry: Retry = { item, timer: undefined };
      this.retries.add(retry);
      retry.timer = (this.o.setTimer ?? setTimeout)(() => {
        if (this.retries.delete(retry)) this.enqueue(item.task, item.attempt + 1);   // not there any more = stop() dropped it
      }, wait);
      this.o.log?.({ job: r.job, outcome: 'retry', attempt: item.attempt, waitMs: wait });
      return;
    }
    if (r.outcome === 'done') this.counts.done++; else this.counts.failed++;
    this.o.log?.({ job: r.job, outcome: r.outcome, attempt: item.attempt, rows: r.rows, ms: r.ms, error: r.error });
    if (r.outcome !== 'done') {
      try { this.o.onFailed?.(r); } catch { /* telling somebody must never stop the queue */ }
    }
  }
}

/** "every 30 minutes" / "every 2 hours" → milliseconds, counted from the start of the server. Anything else (cron) is null; see onClock. */
export function everyMs(schedule: string): number | null {
  const m = /^every\s+(\d+)\s+(minutes?|hours?)$/i.exec(String(schedule).trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (!(n >= 1)) return null;
  return n * (m[2].toLowerCase().startsWith('hour') ? 3_600_000 : 60_000);
}

const HOUR_MS = 3_600_000, DAY_MS = 24 * HOUR_MS;
const INDIA_MS = 330 * 60_000;   // UTC+5:30 all year, no summer time

/** Fixed India times: the first one of the day (milliseconds after midnight) and the step to the next. */
export interface ClockTimes { at: number; every: number }

/** The two crons the in-memory queue runs: once a day, "M H * * *", and every N hours at a fixed minute, "M *\/N * * *" (counted from
 *  midnight, so N must divide 24). Any other cron: null. */
export function onClock(schedule: string): ClockTimes | null {
  const m = /^(\d{1,2})\s+(\*\/)?(\d{1,2})\s+\*\s+\*\s+\*$/.exec(String(schedule).trim());
  if (!m) return null;
  const minute = Number(m[1]), hour = Number(m[3]);
  if (minute > 59) return null;
  if (m[2]) return hour >= 1 && 24 % hour === 0 ? { at: minute * 60_000, every: hour * HOUR_MS } : null;
  return hour <= 23 ? { at: (hour * 60 + minute) * 60_000, every: DAY_MS } : null;
}

/** The first of those times after `now`. */
export function nextOnClock(c: ClockTimes, now: number): number {
  const first = Math.floor((now + INDIA_MS) / DAY_MS) * DAY_MS - INDIA_MS + c.at;      // today's first
  return first > now ? first : first + (Math.floor((now - first) / c.every) + 1) * c.every;
}

/** A job with a fixed time this close is not also run at start: the two runs would follow each other and ask Amazon for everything twice. */
const START_SKIP_MS = 30 * 60_000;
export function dueSoon(schedule: string, now: number): boolean {
  const c = onClock(schedule);
  return c !== null && nextOnClock(c, now) - now <= START_SKIP_MS;
}

export interface TimerLike { name: string; schedule: string; tasks(): Task[] }

export interface TimerOpts {
  /** Queue each timer's tasks once at start, so a fresh start shows a run straight away (not when its fixed time is near: dueSoon). */
  runAtStart?: boolean;
  setEvery?: (fn: () => void, ms: number) => unknown;
  /** Stand-ins for setTimeout and the clock, used by the timers with fixed times. */
  setOnce?: (fn: () => void, ms: number) => unknown;
  now?: () => number;
  /** Given one function per started timer that stops it (used at shutdown). */
  onStarted?: (cancel: () => void) => void;
  log?: (line: object) => void;
}

/** Run `tick` at those India times; answers the function that stops it. */
function startOnClock(c: ClockTimes, tick: () => void, o: TimerOpts): () => void {
  const now = o.now ?? Date.now;
  let next = nextOnClock(c, now()), handle: unknown, cancelled = false;
  const arm = () => {
    handle = (o.setOnce ?? setTimeout)(() => {
      if (cancelled) return;
      if (now() < next - 1000) { arm(); return; }   // woken too early (the clock was set back): wait for the real time
      // from the planned time, not from now, so waking a few ms early can never run it twice; times slept through are not made up
      next = nextOnClock(c, Math.max(next, now()));
      arm();
      tick();
    }, Math.max(0, next - now()));
  };
  arm();
  return () => { cancelled = true; clearTimeout(handle as ReturnType<typeof setTimeout>); };
}

/** Start every timer this process can run; answers the names started. A timer it can't read is named in the log. */
export function startTimers(timers: TimerLike[], enqueue: (t: Task) => void, o: TimerOpts = {}): string[] {
  const started: string[] = [];
  for (const t of timers) {
    const ms = everyMs(t.schedule), clock = ms === null ? onClock(t.schedule) : null;
    const tick = () => { for (const task of t.tasks()) enqueue(task); };
    if (ms !== null) {
      const handle = (o.setEvery ?? setInterval)(tick, ms);
      o.onStarted?.(() => clearInterval(handle as ReturnType<typeof setInterval>));
    } else if (clock !== null) {
      const cancel = startOnClock(clock, tick, o);
      o.onStarted?.(cancel);
    } else {
      o.log?.({ timer: t.name, skipped: `schedule "${t.schedule}" is not "every N minutes/hours", a daily "M H * * *" or "M */N * * *"` });
      continue;
    }
    if (o.runAtStart) {
      if (dueSoon(t.schedule, (o.now ?? Date.now)())) o.log?.({ timer: t.name, atStart: 'not run: its fixed time is near', schedule: t.schedule });
      else tick();
    }
    started.push(t.name);
  }
  return started;
}
