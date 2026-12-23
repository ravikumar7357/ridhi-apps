import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalQueue, dueSoon, everyMs, nextOnClock, onClock, startTimers } from '../src/lib/local-queue.ts';
import { toCron } from '../src/lib/pg-queue.ts';
import { SHIPMENTS_SCHEDULE, SNAPSHOT_SCHEDULE, STOCK_SCHEDULE } from '../src/jobs/inv-times.ts';
import type { Task, TaskResult } from '../src/lib/tasks.ts';

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
const res = (job: string, outcome: TaskResult['outcome'], extra: Partial<TaskResult> = {}): TaskResult =>
  ({ job, ok: outcome === 'done', rows: 0, ms: 1, outcome, ...extra });

test('runs every task, a few at a time', async () => {
  let live = 0, most = 0; const seen: string[] = [];
  const q = new LocalQueue(async (t) => {
    live++; most = Math.max(most, live); seen.push(t.job);
    await new Promise(r => setImmediate(r)); live--;
    return res(t.job, 'done');
  }, { concurrency: 2 });
  for (const j of ['a', 'b', 'c', 'd', 'e']) q.enqueue({ job: j });
  await settle();
  assert.deepEqual(seen.sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(most, 2);
  assert.deepEqual(q.stats(), { pending: 0, running: 0, done: 5, failed: 0, retried: 0 });
});

test('"wait" goes back on the queue after at least the wait Amazon asked for, growing each time', async () => {
  const waits: number[] = []; let tries = 0;
  const q = new LocalQueue(async (t) => (++tries < 3 ? res(t.job, 'retry', { retryAfterMs: 30_000 }) : res(t.job, 'done')), {
    minBackoffMs: 10_000, setTimer: (fn, ms) => { waits.push(ms); fn(); },
  });
  q.enqueue({ job: 'orders', brand: 'SP' });
  await settle();
  assert.equal(tries, 3);
  assert.deepEqual(waits, [30_000, 30_000]);        // Amazon's 30 s beats our 10 s, then 20 s
  assert.equal(q.stats().done, 1);
  assert.equal(q.stats().retried, 2);
});

test('our own backoff grows when it is longer than what Amazon asked for, and stops at the cap', async () => {
  const waits: number[] = [];
  const q = new LocalQueue(async (t) => res(t.job, 'retry', { retryAfterMs: 1 }), {
    minBackoffMs: 10_000, maxBackoffMs: 25_000, maxAttempts: 4, setTimer: (fn, ms) => { waits.push(ms); fn(); },
  });
  q.enqueue({ job: 'orders' });
  await settle();
  assert.deepEqual(waits, [10_000, 20_000, 25_000]);
  assert.equal(q.stats().failed, 1);                // the 4th try is the last: counted as failed, not retried again
});

test('a failure is not retried, and a job that throws does not stop the queue', async () => {
  let n = 0;
  const q = new LocalQueue(async (t) => { n++; if (t.job === 'boom') throw new Error('bug'); return res(t.job, 'failed'); });
  q.enqueue({ job: 'boom' }); q.enqueue({ job: 'bad' }); q.enqueue({ job: 'next' });
  await settle();
  assert.equal(n, 3);
  assert.equal(q.stats().failed, 3);
  assert.equal(q.stats().retried, 0);
});

test('everyMs reads "every N minutes/hours" and nothing else', () => {
  assert.equal(everyMs('every 30 minutes'), 1_800_000);
  assert.equal(everyMs('every 1 minute'), 60_000);
  assert.equal(everyMs('Every 2 hours'), 7_200_000);
  assert.equal(everyMs('every 0 minutes'), null);
  assert.equal(everyMs('*/10 * * * *'), null);
  assert.equal(everyMs('every day'), null);
});

test('timers: each starts on its own interval, runs once at start when asked, and a cron that is not plain daily is named and skipped', () => {
  const intervals: number[] = []; const queued: Task[] = []; const lines: object[] = [];
  const started = startTimers([
    { name: 'heartbeat', schedule: 'every 30 minutes', tasks: () => [{ job: 'heartbeat' }] },
    { name: 'orders', schedule: 'every 10 minutes', tasks: () => [{ job: 'orders', brand: 'SP' }, { job: 'orders', brand: 'CPC' }] },
    { name: 'mondays', schedule: '0 5 * * 1', tasks: () => [{ job: 'mondays' }] },
  ], t => queued.push(t), { runAtStart: true, setEvery: (_fn, ms) => { intervals.push(ms); }, log: l => lines.push(l) });
  assert.deepEqual(started, ['heartbeat', 'orders']);
  assert.deepEqual(intervals, [1_800_000, 600_000]);
  assert.deepEqual(queued.map(t => t.job + (t.brand ? ':' + t.brand : '')), ['heartbeat', 'orders:SP', 'orders:CPC']);
  assert.equal(lines.length, 1);
  assert.match(JSON.stringify(lines[0]), /mondays/);
});

const DAY = 86_400_000, HOUR = 3_600_000;

test('onClock reads "once a day" and "every N hours at minute M", and nothing else', () => {
  assert.deepEqual(onClock('30 2 * * *'), { at: 150 * 60_000, every: DAY });
  assert.deepEqual(onClock(' 0 0 * * * '), { at: 0, every: DAY });
  assert.deepEqual(onClock('59 23 * * *'), { at: 1439 * 60_000, every: DAY });
  assert.deepEqual(onClock('20 */3 * * *'), { at: 20 * 60_000, every: 3 * HOUR });
  assert.deepEqual(onClock('0 */24 * * *'), { at: 0, every: DAY });
  for (const s of ['60 2 * * *', '0 24 * * *', '*/10 * * * *', '60 */3 * * *', '0 */0 * * *', '0 */5 * * *', '0 */48 * * *', '20 */3 * * 1', '30 2 * * 1', '30 2 1 * *', 'every 30 minutes', '']) assert.equal(onClock(s), null, s);
});

test('nextOnClock counts in India time, and is always in the future', () => {
  const next = (cron: string, now: string) => new Date(nextOnClock(onClock(cron)!, Date.parse(now))).toISOString().slice(0, 16);
  // 02:30 India = 21:00 UTC the day before
  assert.equal(next('30 2 * * *', '2026-12-23T10:00:00Z'), '2026-12-23T21:00');
  assert.equal(next('30 2 * * *', '2026-12-23T20:59:59Z'), '2026-12-23T21:00');
  assert.equal(next('30 2 * * *', '2026-12-23T21:00:00Z'), '2026-12-24T21:00');
  // 0:20, 3:20 … 21:20 India = 18:50, 21:50 … 15:50 UTC
  assert.equal(next('20 */3 * * *', '2026-12-23T07:33:02Z'), '2026-12-23T09:50');   // 13:03 India → 15:20
  assert.equal(next('20 */3 * * *', '2026-12-23T09:50:00Z'), '2026-12-23T12:50');   // exactly on one → the next
  assert.equal(next('20 */3 * * *', '2026-12-23T15:51:00Z'), '2026-12-23T18:50');   // 21:21 India → 00:20 the next day
  assert.equal(next('20 */3 * * *', '2026-12-23T18:40:00Z'), '2026-12-23T18:50');   // 00:10 India, before the first of the day
});

test('the stock round runs at the same India times whenever the server started: shipments, stock, snapshot', () => {
  const round = [SHIPMENTS_SCHEDULE, STOCK_SCHEDULE, SNAPSHOT_SCHEDULE];
  for (const start of ['2026-12-23T07:33:02Z', '2026-12-23T08:59:00Z', '2026-12-23T06:55:00Z']) {
    const at = round.map(s => new Date(nextOnClock(onClock(s)!, Date.parse(start))).toISOString().slice(11, 16));
    assert.deepEqual(at, ['09:40', '09:50', '09:51'], start);                        // 15:10, 15:20, 15:21 India
  }
  for (const s of round) assert.equal(toCron(s), s);                                 // the durable queue takes them as they are
});

test('an "every N hours" cron runs at each of its times, and once after a long sleep', () => {
  const w = { now: Date.parse('2026-12-23T07:33:00Z'), waits: [] as number[], n: 0, fn: () => {} };
  const started = startTimers([{ name: 'invstock', schedule: '20 */3 * * *', tasks: () => [{ job: 'inv-stock' }] }], () => { w.n++; }, {
    runAtStart: false, now: () => w.now, setOnce: (fn, ms) => { w.waits.push(ms); w.fn = fn; },
  });
  assert.deepEqual(started, ['invstock']);
  assert.deepEqual(w.waits, [137 * 60_000]);
  w.now = Date.parse('2026-12-23T09:50:00Z'); w.fn();
  assert.deepEqual([w.n, w.waits[1]], [1, 3 * HOUR]);
  w.now = Date.parse('2026-12-23T20:00:00Z'); w.fn();
  assert.deepEqual([w.n, w.waits[2]], [2, 110 * 60_000]);
});

test('a start just before a fixed time leaves the run to that time; "every N" timers and far-off times still run at start', () => {
  const at = (start: string) => {
    const queued: string[] = [], lines: object[] = []; let fire = () => {};
    let now = Date.parse(start);
    startTimers([
      { name: 'invstock', schedule: STOCK_SCHEDULE, tasks: () => [{ job: 'inv-stock' }] },
      { name: 'heartbeat', schedule: 'every 30 minutes', tasks: () => [{ job: 'heartbeat' }] },
    ], t => queued.push(t.job), { runAtStart: true, now: () => now, setOnce: fn => { fire = fn; }, setEvery: () => {}, log: l => lines.push(l) });
    const first = [...queued];
    now = Date.parse('2026-12-23T09:50:00Z'); fire();
    return { first, all: queued.filter(j => j === 'inv-stock').length, lines: lines.length };
  };
  assert.deepEqual(at('2026-12-23T09:42:00Z'), { first: ['heartbeat'], all: 1, lines: 1 });               // 15:12 India: only the 15:20 run, and the log says so
  assert.deepEqual(at('2026-12-23T07:33:00Z'), { first: ['inv-stock', 'heartbeat'], all: 2, lines: 0 });  // 13:03 India: now, and at 15:20
  assert.equal(dueSoon(STOCK_SCHEDULE, Date.parse('2026-12-23T09:50:00Z')), false);                       // exactly on it: the next is 3 hours away
  assert.equal(dueSoon('every 5 minutes', Date.parse('2026-12-23T09:49:00Z')), false);
});

/** a daily timer on a clock the test moves; fire() runs the waiting timeout */
function daily(runAtStart: boolean, start: string) {
  const w = { now: Date.parse(start), waits: [] as number[], queued: [] as string[], cancels: [] as (() => void)[], fn: () => {} };
  const started = startTimers([{ name: 'sku', schedule: '30 2 * * *', tasks: () => [{ job: 'shopify-sku-sales' }] }], t => w.queued.push(t.job), {
    runAtStart, now: () => w.now, setOnce: (fn, ms) => { w.waits.push(ms); w.fn = fn; }, onStarted: c => w.cancels.push(c),
  });
  return { w, started };
}

test('a daily timer is started, runs once at start when asked, then once a day at its India time', () => {
  const { w, started } = daily(true, '2026-12-23T20:00:00Z');
  assert.deepEqual(started, ['sku']);
  assert.equal(w.queued.length, 1);                   // at start
  assert.deepEqual(w.waits, [3_600_000]);
  w.now = Date.parse('2026-12-23T21:00:00Z') - 3;     // Node may wake a few ms early: still one run, and the next is tomorrow's
  w.fn();
  assert.equal(w.queued.length, 2);
  assert.equal(w.waits[1], 86_400_000 + 3);
  w.now = Date.parse('2026-12-27T00:00:00Z');         // slept through some days: one run, not one per missed day
  w.fn();
  assert.equal(w.queued.length, 3);
  assert.equal(w.waits[2], 21 * 3_600_000);
});

test('a daily timer woken long before its time waits again, and does not run after it is stopped', () => {
  const { w } = daily(false, '2026-12-23T20:00:00Z');
  w.now = Date.parse('2026-12-23T20:30:00Z');
  w.fn();
  assert.deepEqual(w.queued, []);
  assert.deepEqual(w.waits, [3_600_000, 1_800_000]);
  assert.equal(w.cancels.length, 1);
  w.cancels[0]();
  w.now = Date.parse('2026-12-23T21:00:00Z');
  w.fn();
  assert.deepEqual(w.queued, []);
});

test('onFailed is told about a failed task with its error, also when the tries run out; a retry or a good run is not reported', async () => {
  const told: string[] = [];
  const q = new LocalQueue(async (t) => {
    if (t.job === 'boom') throw new Error('bug');
    if (t.job === 'slow') return res(t.job, 'retry', { error: 'Amazon said wait' });
    return res(t.job, 'done');
  }, { maxAttempts: 3, setTimer: fn => { fn(); }, onFailed: r => { told.push(`${r.job}: ${r.error}`); throw new Error('the alert broke'); } });
  q.enqueue({ job: 'good' }); q.enqueue({ job: 'boom' }); q.enqueue({ job: 'slow' });
  await settle();
  assert.deepEqual(told.sort(), ['boom: bug', 'slow: Amazon said wait']);
  assert.deepEqual(q.stats(), { pending: 0, running: 0, done: 1, failed: 2, retried: 2 });
});

test('stop: running tasks may end, waiting and retrying ones are dropped, and nothing new is taken', async () => {
  let release = () => {}; const ran: string[] = []; let retryFn = () => {};
  const q = new LocalQueue(async (t) => {
    ran.push(t.job);
    if (t.job === 'again') return res(t.job, 'retry');
    await new Promise<void>(r => { release = r; });
    return res(t.job, 'done');
  }, { concurrency: 1, setTimer: fn => { retryFn = fn; } });
  q.enqueue({ job: 'again' });
  await settle();                                     // now held for another try
  q.enqueue({ job: 'long' }); q.enqueue({ job: 'waiting' });
  await settle();
  const stopping = q.stop(5_000);
  q.enqueue({ job: 'late' });
  retryFn();                                          // the retry wait ends after the stop: it must not come back
  release();
  const out = await stopping;
  assert.equal(out.finished, true);
  assert.deepEqual(out.running, []);
  assert.deepEqual(out.dropped.map(t => t.job).sort(), ['again', 'late', 'waiting']);
  assert.deepEqual(ran, ['again', 'long']);
  assert.equal(q.stats().done, 1);
});

test('stop: a task that does not end in time is answered as still running; an idle queue stops at once', async () => {
  const q = new LocalQueue(() => new Promise(() => {}));
  const task: Task = { job: 'repl-snap', brand: 'SP' };
  q.enqueue(task);
  const out = await q.stop(10);
  assert.equal(out.finished, false);
  assert.equal(out.running[0], task);                 // the same object, so its start time can be looked up
  assert.deepEqual(await new LocalQueue(async t => res(t.job, 'done')).stop(60_000), { finished: true, running: [], dropped: [] });
});

test('stop: a task that asks for another try while the queue is stopping is dropped, not held', async () => {
  let release = () => {}, timers = 0;
  const q = new LocalQueue(async (t) => { await new Promise<void>(r => { release = r; }); return res(t.job, 'retry'); }, { setTimer: () => { timers++; } });
  q.enqueue({ job: 'orders' });
  const stopping = q.stop(5_000);
  release();
  assert.deepEqual((await stopping).dropped, [{ job: 'orders' }]);
  assert.equal(timers, 0);
});
