/* The PC check (tools/pc-check.mjs), with stand-ins only: no server is started, no database or network is touched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { FORCED, HEAP_MB, childEnv, count, hide, leftOut, newFigures, pageCounts, refusals, report, run, settingsOf, unsafe } from '../tools/pc-check.mjs';
import { withErpDefaults } from '../src/lib/erp-defaults.ts';
import { withJobDefaults, DRY_BY_DEFAULT, WRITE_BY_DEFAULT } from '../src/lib/job-defaults.ts';
import { alertsOn } from '../src/lib/alerts.ts';

const GOOD = 'SUPABASE_SERVICE_KEY=made-up-key-123\nDATABASE_URL=postgres://u:made-up-pass@h/db\n';
const ALL = GOOD + 'API_KEY=made-up-api\nTELEGRAM_BOT_TOKEN=made-up-bot\nTELEGRAM_CHAT_ID=1\nSP_REFRESH_TOKEN=made-up-sp\n';

test('a plain .env is let through; a missing key is named, its value never', () => {
  assert.deepEqual(refusals(settingsOf(GOOD), '24.1.0'), []);
  const no = refusals(settingsOf('SUPABASE_SERVICE_KEY=none\n'), '24.1.0').join(' ');
  assert.match(no, /SUPABASE_SERVICE_KEY is missing/);
  assert.match(no, /DATABASE_URL is missing/);
  assert.match(refusals(settingsOf(GOOD), '22.0.0').join(' '), /24 or newer/);
});

test('any setting that would allow a job or a save is refused by name', () => {
  for (const line of ['TIMERS=on', 'ERP_SAVES=on', 'ERP_ACTIONS_OPEN=on', 'QUEUE=durable', 'INV_ORDERS_JOB=write', 'ALERTS_JOB=dry', 'MIS_LIVE=on']) {
    const name = line.split('=')[0];
    const no = refusals(settingsOf(GOOD + line + '\n'), '24.0.0');
    assert.equal(no.length, 1, line);
    assert.ok(no[0].includes(name), line);
  }
  assert.deepEqual(refusals(settingsOf(GOOD + 'TIMERS=off\nERP_SAVES=off\nINV_ORDERS_JOB=off\nMIS_LIVE=\n'), '24.0.0'), []);
  // set in the window, not in the file: the server would see it, so it counts
  assert.equal(refusals(settingsOf(GOOD, { INV_CATALOG_JOB: 'write' }), '24.0.0').length, 1);
});

test('the server gets only the listed settings, and as the server reads them nothing can save, run or alert', () => {
  const s = settingsOf(ALL);
  const env = childEnv(s, { Path: 'x', NODE_OPTIONS: '--max-old-space-size=4000', API_KEY: 'from-the-window' });
  for (const n of ['API_KEY', 'TELEGRAM_BOT_TOKEN', 'SP_REFRESH_TOKEN', 'NODE_OPTIONS']) assert.equal(env[n], undefined, n);
  assert.equal(env.Path, 'x');
  assert.deepEqual(leftOut(s), ['API_KEY', 'SP_REFRESH_TOKEN', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID']);
  const read = withErpDefaults(withJobDefaults(n => (/^(none|-|n\/a)$/i.test(env[n] || '') ? '' : env[n] || '')));
  assert.equal(read('TIMERS'), 'off');
  assert.equal(read('ERP_SAVES'), 'off');
  assert.equal(read('ERP_DRY'), 'on');
  assert.equal(read('HOST'), '127.0.0.1');
  assert.equal(read('QUEUE'), '');
  for (const n of [...DRY_BY_DEFAULT, ...WRITE_BY_DEFAULT, 'ALERTS_JOB', 'MIS_LIVE', 'MIS_FEEDS']) assert.equal(read(n), '', n);
  assert.equal(alertsOn(read), false);
  assert.equal(FORCED.ERP_ACTIONS_OPEN, 'off');
});

test('the log is counted without keeping anything of a person', () => {
  const f = newFigures();
  assert.equal(count(f, JSON.stringify({ read: 'flow', who: 'a@made-up.test', start: true, memMb: 120 })), '');
  count(f, JSON.stringify({ read: 'flow', who: 'a@made-up.test', ok: true, ms: 2400, memMb: 210 }));
  count(f, JSON.stringify({ read: 'flow', who: 'a@made-up.test', ok: false, ms: 10, error: 'secret text' }));
  count(f, JSON.stringify({ door: 'dry/qc-pass', who: 'a@made-up.test', ok: true, ms: 300 }));
  count(f, JSON.stringify({ door: 'save', ok: false }));   // the start-up probe is not a question of the owner's
  count(f, 'not json');
  assert.deepEqual(f.screens.flow, { asked: 2, failed: 1, busy: 0, slowestMs: 2400, maxMb: 210 });
  assert.equal(f.screens['qc-pass'].asked, 1);
  assert.deepEqual(Object.keys(f.screens), ['flow', 'qc-pass']);
  assert.ok(!JSON.stringify(f).includes('made-up.test'));
  assert.ok(!report(f).includes('secret text'));
});

test('the page log adds same and different, only since the check began, and none of its text', () => {
  const at = '2026-12-25T10:00:00.000Z';
  const log = [{ at: '2026-12-24T10:00:00.000Z', name: 'flow', kind: 'same' }, { at, name: 'flow', kind: 'same' },
    { at, name: 'flow', kind: 'differs', text: 'Person 12', first: ['Person 12'] }, { at, name: 'ppc', kind: 'none' }];
  const page = pageCounts('﻿' + JSON.stringify(log), at);
  assert.deepEqual(page, { flow: { same: 1, differs: 1, unsure: 0, none: 0 }, ppc: { same: 0, differs: 0, unsure: 0, none: 1 } });
  assert.ok(!report(newFigures(), page).includes('Person 12'));
  assert.throws(() => pageCounts('{}'));
});

test('keys and emails are taken out of an error that is shown', () => {
  const s = settingsOf(GOOD);
  const t = hide('bad made-up-key-123 at postgres://u:made-up-pass@h/db for a@made-up.test', s);
  assert.ok(!/made-up-key|made-up-pass|a@made-up/.test(t), t);
});

const answers = (health: object, save: object) => async (url: string) => ({ json: async () => (url.endsWith('/health') ? health : save) });
const SAFE = { timers: [], queue: { durable: false }, reads: { memMb: 200, noRoom: 0 } };

test('a server with a timer, the database queue or an open save is not accepted', async () => {
  assert.equal(await unsafe('x', answers(SAFE, { code: 'saves_off' }) as any), '');
  assert.match(await unsafe('x', answers({ ...SAFE, timers: ['heartbeat'] }, { code: 'saves_off' }) as any), /timers/);
  assert.match(await unsafe('x', answers({ ...SAFE, queue: { durable: true } }, { code: 'saves_off' }) as any), /queue/);
  assert.match(await unsafe('x', answers(SAFE, { ok: true }) as any), /save/);
});

function fakeChild() {
  const c: any = new EventEmitter();
  c.stdout = new PassThrough();
  c.stderr = new PassThrough();
  c.kills = [] as string[];
  c.kill = (sig?: string) => { c.kills.push(sig || 'kill'); setImmediate(() => c.emit('exit', 0)); return true; };
  return c;
}
const stand = (more: object) => {
  const said: string[] = [], child = fakeChild(), signals = new EventEmitter();
  let started: any = null;
  const o = { settings: settingsOf(GOOD), shell: {}, say: (t: string) => said.push(t), portFree: async () => true, nodeVersion: '24.0.0', waitMs: 5, signals,
    spawn: (_exe: string, args: string[], opts: any) => { started = { args, opts }; return child; },
    fetch: answers(SAFE, { code: 'saves_off' }), ...more };
  return { o, said, child, signals, started: () => started };
};

test('refused settings or a taken port: nothing is started', async () => {
  for (const more of [{ settings: settingsOf(GOOD + 'ERP_SAVES=on\n') }, { portFree: async () => false }]) {
    const t = stand(more);
    assert.equal((await run(t.o)).code, 1);
    assert.equal(t.started(), null);
  }
});

test('a normal run: forced settings, the live memory limit, a clean stop, a report', async () => {
  const t = stand({});
  const going = run(t.o);
  setTimeout(() => t.child.stdout.write(JSON.stringify({ read: 'flow', who: 'a@made-up.test', ok: true, ms: 50, memMb: 222 }) + '\n'), 15);
  setTimeout(() => t.signals.emit('SIGINT'), 60);
  const res = await going;
  assert.equal(res.code, 0);
  assert.equal(res.figures!.screens.flow.asked, 1);
  assert.equal(res.figures!.maxMb, 222);
  assert.equal(res.figures!.ended, 'Stopped by you.');
  assert.deepEqual(t.child.kills, ['SIGINT']);
  assert.ok(t.started().args.includes(`--max-heap-size=${HEAP_MB}`));
  assert.ok(!t.started().args.some((a: string) => a.includes('env-file')), 'the .env must not be handed over whole');
  assert.equal(t.started().opts.env.HOST, '127.0.0.1');
  assert.ok(!t.said.join('\n').includes('made-up'));
});

test('an unsafe server is stopped at once; one that runs out of memory is a failed check', async () => {
  const bad = stand({ fetch: answers({ ...SAFE, timers: ['heartbeat'] }, { code: 'saves_off' }) });
  const a = await run(bad.o);
  assert.equal(a.code, 1);
  assert.match(a.figures!.ended, /did not run/);
  assert.deepEqual(bad.child.kills, ['kill']);

  const oom = stand({});
  const going = run(oom.o);
  setTimeout(() => oom.child.stderr.write('FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\n'), 15);
  setTimeout(() => oom.child.emit('exit', 134), 40);
  const b = await going;
  assert.equal(b.code, 1);
  assert.match(b.figures!.ended, /OUT OF MEMORY/);
});
