import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { shutdown, shutdownMs, onStopSignals, makeStartGate, RunningTasks, SHUTDOWN_MS, STOPPED_ERROR, type ShutdownParts } from '../src/lib/shutdown.ts';
import type { RunLog } from '../src/lib/db.ts';
import type { Task } from '../src/lib/tasks.ts';

/** every part a fake that notes the order it was called in */
function parts(over: Partial<ShutdownParts> = {}) {
  const steps: string[] = [], rows: RunLog[] = [], lines: any[] = [];
  const p: ShutdownParts = {
    totalMs: 2_100,                                   // 100 ms of waiting + the 2 s kept for the end
    stopTimers: () => { steps.push('timers'); },
    server: () => undefined, queue: () => undefined, startedAt: () => undefined,
    logRun: async r => { steps.push('row'); rows.push(r); },
    closeDb: async () => { steps.push('db'); },
    exit: code => { steps.push('exit ' + code); },
    log: l => lines.push(l), ...over,
  };
  return { p, steps, rows, lines };
}

test('the default fits inside Docker\'s 10 s, and SHUTDOWN_SECONDS can only raise it', () => {
  assert.ok(SHUTDOWN_MS < 10_000);
  for (const s of [undefined, '', 'abc', '0', '-5', '3']) assert.equal(shutdownMs(s), SHUTDOWN_MS, String(s));
  assert.equal(shutdownMs('30'), 30_000);
  assert.equal(shutdownMs('99999'), 300_000);
});

test('a running task gets a job_runs row with its real start, waiting ones are named, then the database closes and it exits 0', async () => {
  const cut: Task = { job: 'repl-snap', brand: 'SP' }, start = Date.parse('2026-12-23T04:00:00Z');
  const { p, steps, rows, lines } = parts({
    startedAt: t => (t === cut ? start : undefined),
    queue: () => ({ stop: async () => ({ finished: false, running: [cut], dropped: [{ job: 'mis-sales' }, { job: 'orders', brand: 'CPC' }] }) }),
  });
  await shutdown(p);
  assert.deepEqual(steps, ['timers', 'row', 'db', 'exit 0']);
  assert.equal(rows[0].job, 'repl-snap:SP');
  assert.equal(rows[0].ok, false);
  assert.equal(rows[0].error, STOPPED_ERROR);
  assert.equal(rows[0].started_at, '2026-12-23T04:00:00.000Z');
  assert.deepEqual(lines.find(l => /waiting tasks dropped/.test(l.msg || '')).jobs, ['mis-sales', 'orders:CPC']);
});

test('one row that cannot be written does not lose the others, and the process still exits', async () => {
  const { p, steps, rows } = parts({
    queue: () => ({ stop: async () => ({ finished: false, running: [{ job: 'a' }, { job: 'b' }], dropped: [] }) }),
    logRun: async r => { if (r.job === 'a') throw new Error('refused'); rows.push(r); },
  });
  await shutdown(p);
  assert.deepEqual(rows.map(r => r.job), ['b']);
  assert.deepEqual(steps, ['timers', 'db', 'exit 0']);
});

test('parts that never answer cannot hold the stop past the total time', async () => {
  const never = () => new Promise<never>(() => {});
  const { p, steps } = parts({
    server: () => ({ close: () => {}, closeIdleConnections: () => {} }),
    queue: () => ({ stop: async () => ({ finished: false, running: [{ job: 'a' }], dropped: [] }) }),
    logRun: never, closeDb: never,
  });
  const t0 = Date.now();
  await shutdown(p);
  const took = Date.now() - t0;
  assert.ok(took < p.totalMs + 500, `took ${took} ms`);
  assert.deepEqual(steps, ['timers', 'exit 0']);
});

test('a stop before the server and the queue exist, or with a broken part, still exits', async () => {
  const a = parts();
  await shutdown(a.p);
  assert.deepEqual(a.steps, ['timers', 'db', 'exit 0']);
  const b = parts({ stopTimers: () => { throw new Error('bug'); } });
  await shutdown(b.p);
  assert.deepEqual(b.steps, ['exit 0']);
});

test('an open request gets its answer before the database is closed; a kept-alive connection does not hold the stop', async () => {
  const order: string[] = [];
  let arrived = () => {}, answer = () => {};
  const got = new Promise<void>(r => { arrived = r; });
  const server = createServer((_req, res) => { answer = () => { order.push('answered'); res.end('saved'); }; arrived(); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const reply = fetch(url).then(r => r.text());       // fetch keeps its connection alive
  await got;
  const { p } = parts({ totalMs: 8_000, server: () => server, closeDb: async () => { order.push('db'); }, exit: () => { order.push('exit'); } });
  const t0 = Date.now();
  const stopping = shutdown(p);
  setTimeout(() => answer(), 50);
  assert.equal(await reply, 'saved');
  await stopping;
  assert.deepEqual(order, ['answered', 'db', 'exit']);
  assert.ok(Date.now() - t0 < 4_000);                 // did not wait for the whole limit
  await assert.rejects(fetch(url));                   // no new requests
});

test('both signals start the stop once; a second signal exits at once', () => {
  const on = new Map<string, () => void>(), exits: number[] = []; let stops = 0;
  onStopSignals(() => { stops++; return new Promise(() => {}); }, { on: (s, fn) => on.set(s, fn), exit: c => exits.push(c), log: () => {} });
  assert.deepEqual([...on.keys()], ['SIGTERM', 'SIGINT']);
  on.get('SIGTERM')!();
  assert.equal(stops, 1);
  assert.deepEqual(exits, []);
  on.get('SIGINT')!();
  assert.equal(stops, 1);
  assert.deepEqual(exits, [1]);
});

test('the start gate lets startup through until a stop is asked for, and never after it', async () => {
  const gate = makeStartGate();
  await gate.pass();
  gate.close();
  const soon = new Promise<string>(r => setTimeout(() => r('held'), 20));
  assert.equal(await Promise.race([gate.pass().then(() => 'passed'), soon]), 'held');
});

test('RunningTasks knows what runs and since when, and forgets it when it ends, also after an error', async () => {
  let release = () => {};
  const r = new RunningTasks(() => 77), task: Task = { job: 'x' };
  const run = r.wrap(async () => { await new Promise<void>(ok => { release = ok; }); throw new Error('bug'); });
  const p = run(task);
  assert.deepEqual(r.list(), [task]);
  assert.equal(r.startedAt(task), 77);
  release();
  await assert.rejects(p, /bug/);
  assert.deepEqual(r.list(), []);
});
