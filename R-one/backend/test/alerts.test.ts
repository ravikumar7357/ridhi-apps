import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAlerter, makeDbWatch, alertsOn, alertJobFailed, isHealthy, DEDUP_MS, DB_STALE_MS, PING_FORGET_MS } from '../src/lib/alerts.ts';

const envOf = (m: Record<string, string>) => (k: string) => m[k];
const withTg = envOf({ TELEGRAM_BOT_TOKEN: 'tok', TELEGRAM_CHAT_ID: '42' });

test('sends to Telegram when settings are present', async () => {
  const calls: { url: string; body: any }[] = [];
  const send = makeAlerter({ env: withTg, log: () => {}, fetch: async (url, init) => { calls.push({ url, body: JSON.parse(String(init.body)) }); return { ok: true, status: 200 }; } });
  assert.equal(await send('db down'), 'sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.telegram.org/bottok/sendMessage');
  assert.deepEqual(calls[0].body, { chat_id: '42', text: 'db down' });
});

test('only logs without settings', async () => {
  let fetched = 0; const logs: object[] = [];
  const send = makeAlerter({ env: envOf({}), log: l => logs.push(l), fetch: async () => { fetched++; return { ok: true, status: 200 }; } });
  assert.equal(await send('x'), 'logged');
  assert.equal(fetched, 0);
  assert.equal(logs.length, 1);
});

test('de-duplicates the same text within 30 minutes', async () => {
  let t = 1_000_000, fetched = 0;
  const send = makeAlerter({ env: withTg, log: () => {}, now: () => t, fetch: async () => { fetched++; return { ok: true, status: 200 }; } });
  assert.equal(await send('a'), 'sent');
  assert.equal(await send('a'), 'duplicate');
  assert.equal(await send('b'), 'sent');
  t += DEDUP_MS;
  assert.equal(await send('a'), 'sent');
  assert.equal(fetched, 3);
});

test('never throws on a failing fetch', async () => {
  const send = makeAlerter({ env: withTg, log: () => {}, fetch: async () => { throw new Error('network'); } });
  assert.equal(await send('z'), 'error');
  const send2 = makeAlerter({ env: withTg, log: () => {}, fetch: async () => ({ ok: false, status: 500 }) });
  assert.equal(await send2('z'), 'error');
});

test('alertsOn needs both Telegram settings', () => {
  assert.equal(alertsOn(withTg), true);
  assert.equal(alertsOn(envOf({ TELEGRAM_BOT_TOKEN: 'tok' })), false);
  assert.equal(alertsOn(envOf({ TELEGRAM_CHAT_ID: '42' })), false);
  assert.equal(alertsOn(envOf({ TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' })), false);
});

test('a failed job is alerted by name with the start of its error, once per job in 30 minutes even when the error text changes', async () => {
  let t = 1_000_000; const texts: string[] = [];
  const send = makeAlerter({ env: withTg, log: () => {}, now: () => t, fetch: async (_url, init) => { texts.push(JSON.parse(String(init.body)).text); return { ok: true, status: 200 }; } });
  alertJobFailed(send, { job: 'inv-stock:SP', error: 'x'.repeat(400) });
  alertJobFailed(send, { job: 'inv-stock:SP', error: 'another text at 10:05' });
  alertJobFailed(send, { job: 'mis-live' });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(texts, ['R-one backend: job inv-stock:SP failed: ' + 'x'.repeat(150), 'R-one backend: job mis-live failed: no error text']);
  t += DEDUP_MS;
  alertJobFailed(send, { job: 'inv-stock:SP', error: 'still broken' });
  await new Promise(r => setImmediate(r));
  assert.equal(texts[2], 'R-one backend: job inv-stock:SP failed: still broken');
});

test('the database watch alerts when the very first ping fails, and again when the link is back', async () => {
  const texts: string[] = []; let ok = false;
  const w = makeDbWatch({ ping: async () => { if (!ok) throw new Error('refused'); return { ok: true, ms: 3 }; }, alert: t => texts.push(t), log: () => {}, now: () => 5_000 });
  await w.check();
  assert.deepEqual(texts, ['R-one backend: database link is failing']);
  assert.deepEqual(w.state(), { last: { ok: false, ms: 0 }, lastOkAt: null });
  ok = true;
  await w.check();
  await w.check();
  assert.deepEqual(texts, ['R-one backend: database link is failing', 'R-one backend: database link recovered']);
  assert.deepEqual(w.state(), { last: { ok: true, ms: 3 }, lastOkAt: 5_000 });
});

test('a ping that never answers counts as failed after the limit, and no second ping is sent beside it until it is given up', async () => {
  let pings = 0, now = 1_000; const texts: string[] = [];
  const w = makeDbWatch({ ping: () => { pings++; return pings === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true, ms: 1 }); },
    alert: t => texts.push(t), log: () => {}, now: () => now, limitMs: 10 });
  await Promise.all([w.check(), w.check()]);
  assert.equal(w.state().last.ok, false);
  assert.equal(texts.length, 1);
  now += 60_000;
  await w.check();
  assert.equal(pings, 1);
  now += PING_FORGET_MS;
  await w.check();                                    // the dead one is given up: a recovered database is seen
  assert.equal(pings, 2);
  assert.equal(w.state().last.ok, true);
});

test('isHealthy', () => {
  const now = 10_000_000;
  assert.equal(isHealthy({ dbConfigured: true, lastOk: true, lastOkAt: now - 1000, now }), true);
  assert.equal(isHealthy({ dbConfigured: true, lastOk: false, lastOkAt: now - 1000, now }), false);
  assert.equal(isHealthy({ dbConfigured: true, lastOk: true, lastOkAt: now - DB_STALE_MS - 1, now }), false);
  assert.equal(isHealthy({ dbConfigured: true, lastOk: true, lastOkAt: null, now }), false);
  assert.equal(isHealthy({ dbConfigured: false, lastOk: false, lastOkAt: null, now }), true);
});
