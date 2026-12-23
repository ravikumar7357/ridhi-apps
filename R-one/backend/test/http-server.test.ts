import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { request, type ClientRequest } from 'node:http';
import { startServer } from '../src/lib/http-server.ts';
import { ROUTES } from '../src/routes/index.ts';
import { SAVE_ROUTES } from '../src/saves/index.ts';
import { FakeDb, env } from './fakes.ts';

const NOW = Date.parse('2026-11-26T10:00:00Z');
const server = await startServer({
  env, db: new FakeDb(), now: () => NOW,
  apiRoutes: ROUTES, saveRoutes: SAVE_ROUTES,
  health: () => ({ queue: { pending: 0 } }),
}, 0, '127.0.0.1');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

test('/health answers without a key and shows the queue', async () => {
  const r = await fetch(base + '/health');
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, queue: { pending: 0 } });
});

test('a moved route answers through the server exactly as through the router', async () => {
  const r = await fetch(base + '/?weekly=keys&weeks=2&key=secret-key', { headers: { Origin: 'https://fabricrush-replenish.web.app' } });
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://fabricrush-replenish.web.app');   // an ERP site: its own name back
  assert.deepEqual(await r.json(), { ok: true, weeks: ['2026-11-15', '2026-11-22'] });
  const other = await fetch(base + '/?weekly=keys&weeks=2&key=secret-key', { headers: { Origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);                                  // any other site: nothing (was '*')
  await other.text();
  const r2 = await fetch(base + '/api?weekly=keys&weeks=1&key=secret-key');
  assert.deepEqual(await r2.json(), { ok: true, weeks: ['2026-11-22'] });
});

test('the wrong key is refused', async () => {
  const j = await (await fetch(base + '/?weekly=keys&key=nope')).json();
  assert.equal(j.ok, false);
  assert.match(j.error, /Unauthorized/);
});

test('POST: JSON sent as text, key inside, as pages send it to Apps Script', async () => {
  const r = await fetch(base + '/save', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: 'secret-key', mcf: 'create' }) });
  const j = await r.json();
  assert.equal(j.ok, false);
  assert.match(j.error, /has not moved to the new backend yet/);
});

test('an unknown path is a 404 with JSON', async () => {
  const r = await fetch(base + '/nothing-here');
  assert.equal(r.status, 404);
  assert.deepEqual(await r.json(), { ok: false, error: 'Not found.' });
});

/** A raw POST; `write` decides what is really sent. Answers what came back. */
const rawPost = (headers: Record<string, string>, write: (r: ClientRequest) => void) => new Promise<{ body: any; connection?: string }>((resolve, reject) => {
  let done = false;
  const r = request(base + '/', { method: 'POST', headers }, res => {
    let t = '';
    res.setEncoding('utf8');
    res.on('data', c => { t += c; });
    res.on('end', () => { done = true; resolve({ body: JSON.parse(t), connection: res.headers.connection }); r.destroy(); });
  });
  r.on('error', e => { if (!done) reject(e); });   // after the answer the server closes the connection: that is no failure
  write(r);
});

test('a body over 1 MB gets the real "Body too large." answer, not a dropped connection', async () => {
  const big = await fetch(base + '/', { method: 'POST', body: 'x'.repeat(1_100_000), headers: { Origin: 'https://fabricrush-replenish.web.app' } });
  assert.equal(big.headers.get('access-control-allow-origin'), 'https://fabricrush-replenish.web.app');   // the page may read it
  assert.deepEqual(await big.json(), { ok: false, error: 'Body too large.' });
  // the same when the size is not said beforehand
  const chunked = await rawPost({ 'Transfer-Encoding': 'chunked' }, r => { r.write(Buffer.alloc(1_100_000, 120)); r.end(); });
  assert.deepEqual(chunked.body, { ok: false, error: 'Body too large.' });
});

test('a far too large body is not read to its end: answered at 5 MB, and the connection closed', { timeout: 8000 }, async () => {
  // says 50 MB and sends nothing yet: refused on the number alone
  const said = await rawPost({ 'Content-Length': '50000000' }, r => r.flushHeaders());
  assert.deepEqual(said.body, { ok: false, error: 'Body too large.' });
  assert.equal(said.connection, 'close');
  // does not say, sends just over 5 MB and never ends
  const endless = await rawPost({ 'Transfer-Encoding': 'chunked' }, r => { r.write(Buffer.alloc(5_000_001, 120)); });
  assert.deepEqual(endless.body, { ok: false, error: 'Body too large.' });
  assert.equal(endless.connection, 'close');
});
