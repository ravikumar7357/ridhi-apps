process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSupabaseDocSink, makeSupabaseDocSource, mirrorDoc, cutBatches, ERP_PROJECT, type SinkDoc } from '../src/jobs/doc-sink.ts';
import { FakeShopify, loadGs, haveGs, plainJson } from './support-shopify.ts';

const NOW = Date.UTC(2026, 10, 18, 6, 30);
const ALLOWED = ['shopify_cache', 'shopify_cache_days'];
const fsName = (p: string) => `projects/${ERP_PROJECT}/databases/(default)/documents/${p}`;
const put = (p: string, json: string, at = 5): SinkDoc => ({ k: 'put', p, v: { json, at } });

function fakeCore(answer: (fn: string, args: any) => any = (_f, a) => a.p_docs.filter((d: any) => d.k === 'put').length) {
  const calls: { fn: string; args: any }[] = [];
  return { calls, rpc: async (fn: string, args: object) => { calls.push({ fn, args }); return answer(fn, args); } } as any;
}

test('payload is exactly what SbMirror.gs sent (same documents, same batches), on fixed + large sets', { skip: !haveGs('SbMirror.gs') }, async () => {
  const sets: SinkDoc[][] = [
    [put('shopify_cache/meta', '{"v":1}', 123), { k: 'delete', p: 'shopify_cache_days/SP_2026-01-01' }, put('shopify_cache_days/SP_2026-11-18', '{"orders":{}}', 7)],
    Array.from({ length: 650 }, (_, i) => put(`shopify_cache_days/CPC_d${i}`, '{"x":' + i + '}', i)),
    Array.from({ length: 5 }, (_, i) => put(`shopify_cache_days/SP_big${i}`, JSON.stringify({ s: 'y'.repeat(1_100_000) }), i)),
    Array.from({ length: 40 }, (_, i) => (i % 3 ? put(`shopify_cache_days/SP_m${i}`, '{"k":"' + 'z'.repeat(i * 5000) + '"}', i) : { k: 'delete', p: `shopify_cache_days/SP_m${i}` } as SinkDoc)),
  ];
  for (const docs of sets) {
    const oldCalls: any[] = [];
    const w = loadGs(['SbMirror.gs'], { clock: { ms: NOW }, shop: new FakeShopify([]), props: { SUPABASE_SERVICE_KEY: 'sb_secret_x' },
      other: (url, opts) => { const b = JSON.parse(opts.payload); oldCalls.push({ url, args: b }); return { status: 200, headers: {}, text: String(b.p_docs.filter((d: any) => d.k === 'put').length) }; } });
    const writes = docs.map(d => d.k === 'delete' ? { delete: fsName(d.p) } : { update: { name: fsName(d.p), fields: { json: { stringValue: d.v.json }, at: { integerValue: String(d.v.at) } } } });
    w.ctx.W = writes;
    w.run('sbMirror_(W)');
    const core = fakeCore();
    await makeSupabaseDocSink(core, { allowed: ALLOWED, now: () => NOW }).put(docs);
    assert.equal(core.calls.length, oldCalls.length, 'same number of sends');
    core.calls.forEach((c: any, i: number) => {
      assert.equal(c.fn, 'fs_docs_put'); assert.ok(oldCalls[i].url.endsWith('/rpc/fs_docs_put'));
      assert.deepEqual(plainJson(c.args), plainJson(oldCalls[i].args));
    });
  }
});

test('refusals happen before anything is sent: path, collection, value, time', async () => {
  const core = fakeCore();
  const sink = makeSupabaseDocSink(core, { allowed: ALLOWED, now: () => NOW });
  const good = put('shopify_cache/meta', '{}');
  for (const bad of [put('shopify_cache', '{}'), put('shopify_cache/a/b', '{}'), put('other_coll/x', '{}'), put('shopify_cache/ba d', '{}'), put('../x/y', '{}'),
    { k: 'put', p: 'shopify_cache/x', v: { json: 5 as any, at: 1 } }, { k: 'put', p: 'shopify_cache/x', v: { json: '{}', at: NaN } }, { k: 'put', p: 'shopify_cache/x' } as any,
    { k: 'zap', p: 'shopify_cache/x' } as any, null as any, { k: 'delete', p: 'other/x' }]) {
    await assert.rejects(sink.put([good, bad]), Error);
  }
  await assert.rejects(sink.put('x' as any), /list/);
  assert.equal(core.calls.length, 0);
  await sink.put([]); assert.equal(core.calls.length, 0);
  assert.deepEqual(mirrorDoc({ k: 'delete', p: 'shopify_cache_days/SP_2026-01-01' }, ALLOWED, 't'), { k: 'delete', p: 'shopify_cache_days/SP_2026-01-01', v: null, t: 't' });
});

test('a short or odd count from ERP data is a failure (the job must not move its cursor)', async () => {
  const docs = [put('shopify_cache/a', '{}'), put('shopify_cache/b', '{}')];
  for (const ans of [1, 'x', null, undefined, {}]) await assert.rejects(makeSupabaseDocSink(fakeCore(() => ans), { allowed: ALLOWED }).put(docs), /took/);
  await makeSupabaseDocSink(fakeCore(() => '2'), { allowed: ALLOWED }).put(docs);                  // a number as text is fine
  await makeSupabaseDocSink(fakeCore(() => 0), { allowed: ALLOWED }).put([{ k: 'delete', p: 'shopify_cache/zz' }]);   // a delete of nothing takes 0
  await assert.rejects(makeSupabaseDocSink({ rpc: async () => { throw new Error('ERP data fs_docs_put 500'); } } as any, { allowed: ALLOWED }).put(docs), /500/);
});

test('batches: cut by count and size, nothing lost or reordered', () => {
  const list = Array.from({ length: 1000 }, (_, i) => ({ i, s: 'a'.repeat(i % 50) }));
  const b = cutBatches(list, { sendChars: 3_000_000, maxDocs: 300 });
  assert.deepEqual(b.map(x => x.length), [300, 300, 300, 100]); assert.deepEqual(b.flat(), list);
  const c = cutBatches(list.slice(0, 10), { sendChars: 60, maxDocs: 300 });
  assert.ok(c.length > 1); assert.deepEqual(c.flat(), list.slice(0, 10));
  assert.deepEqual(cutBatches([]), []);
});

test('source: null for a missing document, the value otherwise, a bad path or a silent ERP data refused', async () => {
  const seen: any[] = [];
  const src = makeSupabaseDocSource({ rpc: async (fn: string, a: any) => { seen.push([fn, a]); return a.p_id === 'meta' ? { json: '{}', at: 1 } : undefined; } } as any);
  assert.deepEqual(await src.get('shopify_cache', 'meta'), { json: '{}', at: 1 });
  assert.equal(await src.get('shopify_cache', 'nope'), null);
  assert.deepEqual(seen[0], ['fs_get', { p_coll: 'shopify_cache', p_id: 'meta' }]);
  await assert.rejects(src.get('shopify cache', 'x'), /not allowed/);
  await assert.rejects(makeSupabaseDocSource({ rpc: () => new Promise(() => {}) } as any, 30).get('shopify_cache', 'meta'), /did not answer/);
  await assert.rejects(makeSupabaseDocSource({ rpc: async () => { throw new Error('fs_get: permission denied'); } } as any).get('shopify_cache', 'meta'), /permission/);
});
