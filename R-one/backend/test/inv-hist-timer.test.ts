import { test } from 'node:test';
import assert from 'node:assert/strict';
import { histTasks, HIST_TIMER_SCHEDULE, parseArgs } from '../src/jobs/inv-orders.ts';
import { toCron } from '../src/lib/pg-queue.ts';
import { everyMs } from '../src/lib/local-queue.ts';

test('the history timer: one task per brand in write mode, nothing in dry or off', () => {
  assert.deepEqual(histTasks('write'), [
    { job: 'inv-orders', brand: 'SP', args: { step: 'hist' } },
    { job: 'inv-orders', brand: 'CPC', args: { step: 'hist' } },
  ]);
  assert.deepEqual(histTasks('dry'), []);      // a dry run records no progress: it would fetch the same reports every tick
  assert.deepEqual(histTasks('off'), []);
});

test('every task the timer makes is accepted by the job, and the schedule runs on both queues', () => {
  for (const t of histTasks('write')) assert.doesNotThrow(() => parseArgs(t.args), t.brand);
  assert.equal(everyMs(HIST_TIMER_SCHEDULE), 30 * 60_000);
  assert.equal(toCron(HIST_TIMER_SCHEDULE), '*/30 * * * *');
});
