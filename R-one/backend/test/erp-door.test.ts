import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { startServer } from '../src/lib/http-server.ts';
import { readFileSync } from 'node:fs';
import { erpDoor, ERP_ALL_SECTIONS } from '../src/erp/door.ts';
import { OutcomeUnknown } from '../src/lib/guard.ts';
import { FakeDb, env } from './fakes.ts';

// A fake database: remembers what it was asked, answers like Supabase.
const asked: { fn: string; auth: string; body: any }[] = [];
const fakeFetch = (async (url: string, init: any) => {
  const fn = String(url).split('/rpc/')[1];
  const body = JSON.parse(init.body);
  asked.push({ fn, auth: init.headers.Authorization, body });
  if (body.p_path === 'pt_secret') return new Response(JSON.stringify({ message: 'rt_get: permission denied' }), { status: 400 });
  if (fn === 'rt_save') return new Response(JSON.stringify(body.p_changes.length), { status: 200 });
  return new Response(JSON.stringify({ a: 1 }), { status: 200 });
}) as unknown as typeof fetch;

const server = await startServer({
  env, db: new FakeDb(), apiRoutes: [], saveRoutes: [],
  verifyIdToken: async t => (t === 'good-token' ? 'staff@ridhihome.com' : null),
  erpFetch: fakeFetch,
}, 0, '127.0.0.1');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

const post = async (path: string, body: object) =>
  (await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).json();

test('an old full-access account gets only sections the page itself has (REPL_TABS)', () => {
  const src = readFileSync(new URL('../../../ERP/frontend/app/src/app/core/setup.js', import.meta.url), 'utf8');
  const from = src.indexOf('const REPL_TABS = ['), list = src.slice(from, src.indexOf('];', from)).replace(/\/\*[\s\S]*?\*\//g, '');
  const tabs = new Set([...list.matchAll(/'([a-z]+)'/g)].map(m => m[1]));
  assert.ok(from >= 0 && tabs.size > 40, `REPL_TABS not read (${tabs.size})`);
  assert.deepEqual(ERP_ALL_SECTIONS.filter(s => !tabs.has(s)), []);
});

test('no sign-in: refused before the database is asked', async () => {
  asked.length = 0;
  const j = await post('/erp/save', { idToken: 'bad', changes: [{ k: 'put', p: 'x/1', v: 1 }] });
  assert.equal(j.ok, false);
  assert.match(j.error, /Sign in again/);
  assert.equal(asked.length, 0);
});

test('save: signed-in person, sent to rt_save as that person', async () => {
  asked.length = 0;
  const j = await post('/erp/save', { idToken: 'good-token', changes: [{ k: 'put', p: 'x/1', v: 1 }, { k: 'put', p: 'x/2', v: 2 }], screen: 'Masters' });
  assert.deepEqual(j, { ok: true, saved: 2 });
  assert.equal(asked[0].fn, 'rt_save');
  assert.equal(asked[0].auth, 'Bearer good-token');
  assert.equal(asked[0].body.p_screen, 'Masters');
});

test('save with nothing in it is refused', async () => {
  const j = await post('/erp/save', { idToken: 'good-token', changes: [] });
  assert.equal(j.ok, false);
});

test('read: answers the list', async () => {
  const j = await post('/erp/read', { idToken: 'good-token', path: 'pt_baseData' });
  assert.deepEqual(j, { ok: true, value: { a: 1 } });
});

test('the database saying no comes back as ok:false in plain words — its own text (names inside) stays in the log', async () => {
  const j = await post('/erp/read', { idToken: 'good-token', path: 'pt_secret' });
  assert.equal(j.ok, false);
  assert.match(j.error, /^You are not allowed to do this\. Ref [0-9A-F]{6}$/);
  assert.doesNotMatch(j.error, /rt_get|permission denied/);
});

/* WHAT THE PERSON IS TOLD WHEN AN ANSWER DOES NOT COME: "nothing was saved" only when that is sure. */
const UNKNOWN = /^We could not confirm whether this was saved\. Refresh and check before trying again\./;
const doorWith = (f: () => Promise<Response>, action = 'save') => erpDoor({ verifyIdToken: async () => 'a@x.com', fetch: f as unknown as typeof fetch },
  action, JSON.stringify({ idToken: 't', path: 'pt_x', changes: [{ k: 'put', p: 'x/1', v: 1 }] })) as Promise<any>;
const failing = (message: string, code?: string) => async (): Promise<Response> => { throw Object.assign(new TypeError(message), code ? { cause: { code } } : {}); };
const answering = (status: number, body: string) => async () => new Response(body, { status });

test('a save with no answer: "could not confirm", never "nothing was saved"', async () => {
  for (const [what, f] of Object.entries({
    'our wait ended': failing('The operation was aborted due to timeout'),
    'the line dropped': failing('fetch failed', 'ECONNRESET'),
    'a gateway answered, not the database': answering(502, '<html>Bad gateway</html>'),
    'the database lost its connection halfway': answering(503, JSON.stringify({ code: '08006', message: 'connection failure' })),
    'the answer was cut short': answering(200, '{"a":'),
  })) {
    const j = await doorWith(f);
    assert.equal(j.ok, false, what);
    assert.match(j.error, UNKNOWN, what);
  }
});

test('a save the database refused, or that never left: "nothing was saved"', async () => {
  for (const [what, f] of Object.entries({
    'the database\'s own time limit (it undid the save)': answering(500, JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' })),
    'a rule in the database': answering(409, JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "x"' })),
    'nobody took the connection': failing('fetch failed', 'ECONNREFUSED'),
  })) assert.match((await doorWith(f)).error, /nothing was saved/, what);
});

test('a read with no answer says nothing about saving', async () => {
  for (const f of [failing('The operation was aborted due to timeout'), answering(502, 'fetch failed'), answering(200, '{"a":')]) {
    const j = await doorWith(f, 'read');
    assert.equal(j.ok, false);
    assert.doesNotMatch(j.error, /saved|JSON/);
  }
});

test('an action whose commit was not confirmed says so', async () => {
  const j: any = await erpDoor({ verifyIdToken: async () => 'a@x.com', rules: { getRecord: async () => null, isAdmin: async () => true, fsDoc: async () => ({ admin: true }) },
    tx: async () => { throw new OutcomeUnknown('the commit was not confirmed: read ECONNRESET'); } },
  'action/approve-sales-order', JSON.stringify({ idToken: 't', requestId: 'req-so-0001', orderId: 'SO-1', mode: 'lines' }));
  assert.equal(j.ok, false);
  assert.match(j.error, UNKNOWN);
});

test('GET and unknown doors are refused', async () => {
  assert.equal((await (await fetch(base + '/erp/save')).json()).ok, false);
  assert.equal((await (await fetch(base + '/erp/delete', { method: 'POST', body: '{}' })).json()).ok, false);
});
