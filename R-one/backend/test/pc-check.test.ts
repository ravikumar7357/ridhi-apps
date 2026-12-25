/* The PC check (tools/pc-check.mjs), with stand-ins only: no server is started, no database or network is touched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BACKEND, FIRST, FIRST_HEAP_MB, FORCED, HEAP_MB, LIVE_MB, PEAK, READ_SWITCHES,childEnv, count, hide, leftOut, missingPackages, newFigures, pageCounts, pageFromClipboard, powerText, refusals, report, run, settingsOf, unsafe, whyNot } from '../tools/pc-check.mjs';
import { withErpDefaults } from '../src/lib/erp-defaults.ts';
import { withJobDefaults, DRY_BY_DEFAULT, WRITE_BY_DEFAULT } from '../src/lib/job-defaults.ts';
import { alertsOn } from '../src/lib/alerts.ts';

const GOOD = 'SUPABASE_SERVICE_KEY=made-up-key-123\nDATABASE_URL=postgres://u:made-up-pass@h/db\n';
const ALL = GOOD + 'API_KEY=made-up-api\nTELEGRAM_BOT_TOKEN=made-up-bot\nTELEGRAM_CHAT_ID=1\nSP_REFRESH_TOKEN=made-up-sp\n';

test('a plain .env is let through; a missing key is named, its value never', () => {
  assert.deepEqual(refusals(settingsOf(GOOD), '24.1.0'), []);
  const keyOnly = settingsOf('SUPABASE_SERVICE_KEY=made-up-key-123\nDATABASE_URL=\n');
  assert.deepEqual(refusals(keyOnly, '24.1.0'), [], 'screens need no database password');
  assert.equal(childEnv(keyOnly, {}).LISTS_BY_KEY, 'on');
  assert.equal(childEnv(settingsOf(GOOD), {}).LISTS_BY_KEY, undefined);
  const no = refusals(settingsOf('SUPABASE_SERVICE_KEY=none\n'), '24.1.0', true).join(' ');
  assert.match(no, /SUPABASE_SERVICE_KEY is missing/);
  assert.match(no, /DATABASE_URL is missing/);
  assert.match(refusals(settingsOf(GOOD), '22.0.0').join(' '), /24 or newer/);
});

test('any setting that would allow a job or a save is refused by name', () => {
  for (const line of ['TIMERS=on', 'ERP_SAVES=on', 'ERP_ACTIONS_OPEN=on', 'QUEUE=durable', 'INV_ORDERS_JOB=write', 'ALERTS_JOB=dry', 'MIS_LIVE=on', 'MCF_CREATE=on']) {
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
  assert.equal(leftOut(s), 4);
  const read = withErpDefaults(withJobDefaults(n => (/^(none|-|n\/a)$/i.test(env[n] || '') ? '' : env[n] || '')));
  assert.equal(read('TIMERS'), 'off');
  assert.equal(read('ERP_SAVES'), 'off');
  assert.equal(read('ERP_DRY'), 'off');            // a tried save can hold its locks for about 2 minutes: only when asked for
  assert.equal(read('ERP_ACTION_PAGES'), 'off');
  const tried = childEnv(s, {}, true);
  assert.deepEqual([tried.ERP_DRY, tried.ERP_ACTION_PAGES, tried.ERP_SAVES, tried.TIMERS, tried.JOBS_DEFAULT, tried.QUEUE], ['on', 'on', 'off', 'off', 'off', 'none']);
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
  assert.deepEqual(pageCounts(JSON.stringify(log), '2026-12-24T09:00:00.000Z', '2026-12-24T11:00:00.000Z'), { flow: { same: 1, differs: 0, unsure: 0, none: 0 } });
  const full = pageCounts(JSON.stringify(Array.from({ length: 200 }, () => ({ at, name: 'flow', kind: 'same' }))), at);
  assert.match(report(newFigures(), full), /keeps only its last 200/);
  assert.doesNotMatch(report(newFigures(), page), /keeps only/);
});

test('memory: a peak inside a read counts, and over the live limit is said so', () => {
  const f = newFigures();
  assert.equal(count(f, JSON.stringify({ peakMb: LIVE_MB + 1 })), '');
  assert.equal(f.maxMb, LIVE_MB + 1);
  assert.match(report(f), /OVER THE LIMIT/);
});

test('the real Node takes the memory limit and says its peak', () => {
  const r = spawnSync(process.execPath, [`--max-heap-size=${HEAP_MB}`, '--import', PEAK, '-e',
    'console.log(JSON.stringify({ heap: require("node:v8").getHeapStatistics().heap_size_limit / 1048576 })); setTimeout(() => {}, 2600)'], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
  const lines = r.stdout.trim().split(/\r?\n/).map(l => JSON.parse(l));
  assert.ok(Math.abs(lines.find(l => l.heap).heap - HEAP_MB) <= 5, r.stdout);
  const peak = lines.find(l => l.peakMb).peakMb;
  assert.ok(peak > 10 && peak < 1000, r.stdout);
});

test('every screen the Test page compares is switched on here, by a switch the server knows', () => {
  const page = readFileSync(new URL('../../../ERP/frontend/app/src/app/core/erp-server.js', import.meta.url), 'utf8');
  const server = readFileSync(new URL('../src/standalone.ts', import.meta.url), 'utf8');
  const names = [...page.split('const SRV_READS = Object.freeze({')[1].split('});')[0].matchAll(/(?:'([a-z-]+)'|\b([a-z]+)): '/g)].map(m => m[1] || m[2]);
  assert.ok(names.length >= FIRST.length, String(names));      // the page on main compares six, the newer Test page more: every one it has must be on
  for (const n of names) {
    const sw = n === 'order-lines' ? 'ORDER_LINES' : n === 'payout-lists' ? 'READ_PAYOUTS' : 'READ_' + n.toUpperCase().replaceAll('-', '_');
    assert.equal((FORCED as Record<string, string>)[sw], 'on', n);
    assert.ok(server.includes(`'${sw}'`), sw);
  }
});

test('keys and emails are taken out of an error that is shown', () => {
  const s = settingsOf(GOOD);
  const t = hide('bad made-up-key-123 at postgres://u:made-up-pass@h/db for a@made-up.test', s);
  assert.ok(!/made-up-key|made-up-pass|a@made-up/.test(t), t);
});

const answers = (health: object, save: object) => async (url: string) => ({ json: async () => (url.endsWith('/health') ? health : save) });
const SAFE = { timers: [], queue: { durable: false }, reads: { memMb: 200, noRoom: 0 } };

test('why a question failed is shown in the window, without keys or emails', () => {
  const s = settingsOf(GOOD);
  assert.equal(whyNot(JSON.stringify({ read: 'flow', ok: true }), s), '');
  assert.equal(whyNot('not json', s), '');
  assert.equal(whyNot(JSON.stringify({ read: 'flow', ok: false, error: 'fetch failed for a@made-up.test made-up-key-123' }), s), ' (fetch failed for [email] [hidden])');
});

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
  const o = { settings: settingsOf(GOOD), shell: {}, say: (t: string) => said.push(t), portFree: async () => true, missing: [] as string[], nodeVersion: '24.0.0', waitMs: 5, lookMs: 5, signals,
    spawn: (_exe: string, args: string[], opts: any) => { started = { args, opts }; return child; },
    fetch: answers(SAFE, { code: 'saves_off' }), ...more };
  return { o, said, child, signals, started: () => started };
};

test('refused settings or a taken port: nothing is started', async () => {
  for (const more of [{ settings: settingsOf(GOOD + 'ERP_SAVES=on\n') }, { portFree: async () => false }, { missing: ['pg'] }]) {
    const t = stand(more);
    assert.equal((await run(t.o)).code, 1);
    assert.equal(t.started(), null);
    if ('missing' in more) assert.match(t.said.join('\n'), /npm\.cmd ci/);
  }
});

test('missing packages are found by looking in node_modules', () => {
  const all = Object.keys(JSON.parse(readFileSync(join(BACKEND, 'package.json'), 'utf8')).dependencies);
  assert.ok(all.includes('pg'));
  assert.deepEqual(missingPackages(), all.filter(n => !existsSync(join(BACKEND, 'node_modules', n))));
});

test('a pasted address in the .env is never shown, not even as a name', async () => {
  const t = stand({ settings: settingsOf(GOOD + 'postgresql://user:hush-word@host/postgres?pgbouncer=true\nabcHUSHword123==\n') });
  const going = run(t.o);
  setTimeout(() => t.signals.emit('SIGINT'), 30);
  await going;
  assert.match(t.said.join('\n'), /2 other setting/);
  assert.doesNotMatch(t.said.join('\n'), /hush|pgbouncer/i);
});

test('screens only unless saves are asked for, and the report says which', async () => {
  for (const saves of [false, true]) {
    const t = stand({ saves });
    const going = run(t.o);
    setTimeout(() => t.signals.emit('SIGINT'), 30);
    const res = await going;
    assert.equal(t.started().opts.env.ERP_DRY, saves ? 'on' : 'off');
    assert.equal(/Do not try a save before/.test(t.said.join('\n')), saves);
    assert.equal(/no save was tried/.test(report(res.figures!)), !saves);
  }
});

test('the clipboard: a wrong copy is asked for again and never shown; giving up ends it', async () => {
  const at = '2026-12-25T10:00:00.000Z', said: string[] = [];
  const held = ['node tools/pc-check.mjs --page-log', '[]', JSON.stringify([{ at, name: 'flow', kind: 'same' }])];
  const o = { say: (t: string) => said.push(t), read: () => held.shift() ?? '', from: '2026-12-25T09:00:00.000Z', to: '2026-12-25T11:00:00.000Z' };
  assert.deepEqual(await pageFromClipboard({ ...o, ask: async () => '' }), { flow: { same: 1, differs: 0, unsure: 0, none: 0 } });
  assert.match(said.join('\n'), /not the results/);
  assert.match(said.join('\n'), /nothing from the time/);
  assert.doesNotMatch(said.join('\n'), /--page-log/);
  assert.equal(await pageFromClipboard({ ...o, ask: async () => null }), null);
});

test('text comes out of PowerShell unchanged (the clipboard itself is not read here)', { skip: process.platform !== 'win32' }, () => {
  assert.equal(powerText('[string][char]0x201C + [char]0x20B9 + [char]34'), '\u201C\u20B9"');
});

test('the guide names the page\'s own words and never asks for a save on the way', () => {
  const guide = readFileSync(join(BACKEND, 'PC-CHECK.md'), 'utf8');
  const bar = readFileSync(new URL('../../../ERP/frontend/app/tests/uat-guard.js', import.meta.url), 'utf8').replaceAll('\\u00b7', '\u00b7');
  for (const words of ['Test \u00b7 live data \u00b7 saving off', 'UAT mode on', 'UAT off']) { assert.ok(guide.includes(words), words); assert.ok(bar.includes(words), words); }
  assert.doesNotMatch(guide, /4 seconds|Out-File/);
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

test('the first check: six screens only, room enough, still nothing that saves, and memory is not judged', async () => {
  const t = stand({ first: true });
  const going = run(t.o);
  setTimeout(() => t.child.stdout.write(JSON.stringify({ read: 'flow', ok: true, ms: 50, memMb: LIVE_MB + 200 }) + '\n'), 15);
  setTimeout(() => t.signals.emit('SIGINT'), 60);
  const res = await going, env = t.started().opts.env;
  assert.deepEqual(READ_SWITCHES.filter((n: string) => env[n] === 'on'), [...FIRST]);
  assert.ok(READ_SWITCHES.every((n: string) => env[n] === 'on' || env[n] === 'off'));
  assert.deepEqual([env.ERP_SAVES, env.ERP_DRY, env.TIMERS, env.QUEUE], ['off', 'off', 'off', 'none']);
  assert.ok(t.started().args.includes(`--max-heap-size=${FIRST_HEAP_MB}`));
  const text = report(res.figures);
  assert.match(text, /says nothing about memory/);
  assert.doesNotMatch(text, /OVER THE LIMIT|firm limit/);
});

test('the go-back switch or a dead database is said once, not at every look', async () => {
  const t = stand({ fetch: answers({ ...SAFE, oldWay: { on: true, why: 'switched on' }, database: { ok: false } }, { code: 'saves_off' }) });
  const going = run(t.o);
  setTimeout(() => t.signals.emit('SIGINT'), 80);
  await going;
  assert.equal(t.said.filter(x => /go-back switch/.test(x)).length, 1);
  assert.equal(t.said.filter(x => /DATABASE_URL/.test(x)).length, 1);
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
