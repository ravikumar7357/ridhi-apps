/* The ERP lists read with the server key (src/lib/lists-by-key.ts), run through the real registers cache with a made-up database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ListsByKey } from '../src/lib/lists-by-key.ts';
import { RegistersCache } from '../src/erp/registers-cache.ts';

function fake(answers: Record<string, (a: any) => unknown>) {
  const asked: { fn: string; args: any; headers: any }[] = [];
  const f = (async (url: string, init: any) => {
    const fn = String(url).split('/').pop()!, args = JSON.parse(init.body);
    asked.push({ fn, args, headers: init.headers });
    if (!answers[fn]) return new Response(JSON.stringify({ message: 'no such function' }), { status: 404 });
    return new Response(JSON.stringify(answers[fn](args) ?? null), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, asked };
}

test('a whole read, then only what changed; the marks are asked before the list', async () => {
  let now = 10, ch: any = { a: { n: 2 } };
  const { f, asked } = fake({ rt_upto: () => now, rt_list_upto: () => 8, rt_value: () => ({ a: { n: 1 }, b: { n: 1 } }), rt_changes: () => ({ upto: now, ch }) });
  const c = new RegistersCache(new ListsByKey('https://made-up.test/', 'sb_secret_x', f), ['pt_x']);
  assert.deepEqual(await c.refresh(), []);
  assert.deepEqual(c.data.pt_x, { a: { n: 2 }, b: { n: 1 } }, 'the record saved after the ready-built copy is in');
  assert.deepEqual(asked.map(a => a.fn), ['rt_list_upto', 'rt_upto', 'rt_value', 'rt_changes']);
  assert.equal(asked[0].headers['Content-Profile'], 'core');
  assert.equal(asked[0].headers.Authorization, undefined);
  now = 11; ch = { b: null }; asked.length = 0;
  assert.deepEqual(await c.refresh(), []);
  assert.deepEqual(c.data.pt_x, { a: { n: 2 } });
  assert.deepEqual(asked.map(a => a.fn), ['rt_changes']);
});

test('the change feed cannot say it: the list is built fresh', async () => {
  const { f } = fake({ rt_upto: () => 10, rt_list_upto: () => 8, rt_value: () => ({ old: 1 }), rt_changes: () => ({ full: true }), rt_build: () => ({ fresh: 1 }) });
  const c = new RegistersCache(new ListsByKey('https://made-up.test', 'k', f), ['pt_x']);
  assert.deepEqual(await c.refresh(), []);
  assert.deepEqual(c.data.pt_x, { fresh: 1 });
});

test('a refusal, no mark, or a broken answer fails the list; a silent database is cut off', async () => {
  const none = fake({ rt_upto: () => null, rt_list_upto: () => 8 });
  const a = new RegistersCache(new ListsByKey('https://made-up.test', 'k', none.f), ['pt_x']);
  assert.deepEqual(await a.refresh(), ['pt_x']);
  assert.match(a.last.pt_x.error!, /no change mark/);
  const no = new RegistersCache(new ListsByKey('https://made-up.test', 'k', fake({}).f), ['pt_x']);
  assert.deepEqual(await no.refresh(), ['pt_x']);
  assert.match(no.last.pt_x.error!, /database 404: no such function/);
  let cut = false;
  const silent = ((_u: string, i: any) => new Promise((_ok, bad) => i.signal.addEventListener('abort', () => { cut = true; bad(new Error('cut')); }))) as unknown as typeof fetch;
  const s = new RegistersCache(new ListsByKey('https://made-up.test', 'k', silent), ['pt_x'], { listMs: 40, minMs: 1 });
  assert.deepEqual(await s.refresh(), ['pt_x']);
  assert.ok(cut);
});

test('anything that is not one of the three questions is refused and never sent', async () => {
  const { f, asked } = fake({});
  const link = new ListsByKey('https://made-up.test', 'k', f);
  for (const t of ["select core.rt_set('pt_x', '{}')", 'delete from core.docs', 'begin', 'begin read only; delete from core.docs', 'select core.rt_value($1) as v'])
    await assert.rejects(link.withClient(c => c.query(t, ['pt_x'])), /only reads/, t);
  assert.equal(asked.length, 0);
});
