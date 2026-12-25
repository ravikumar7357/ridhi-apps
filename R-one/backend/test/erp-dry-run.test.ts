/* The three locks and the trial run the ERP page is connected through (23 Dec):
 *   /erp/dry/<name>   an action tried without saving: its transaction is always undone
 *   ERP_SAVES=off     a server that saves nothing
 *   the test site     may never save, whatever the switches say
 *   guardedRead       a screen read only for somebody who may read every register it uses
 * Made-up names and SKUs only. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { startServer, type ServerDeps } from '../src/lib/http-server.ts';
import { erpDoor, TEST_SITE } from '../src/erp/door.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { guardedRead } from '../src/erp/reads/guard.ts';
import { withErpDefaults, LIVE } from '../src/lib/erp-defaults.ts';
import type { Sql } from '../src/lib/pg.ts';
import { FakeDb, env } from './fakes.ts';

/** A small database: a transaction works on a copy, and the copy is kept only when the work ends without an error. */
function world(start: Record<string, any> = {}) {
  const w = { data: structuredClone(start), commits: 0, rollbacks: 0, statements: [] as string[],
    tx: async <T>(work: (sql: Sql) => Promise<T>): Promise<T> => {
      const copy = structuredClone(w.data);
      const sql: Sql = { query: async (text: string, p: any[] = []) => {
        w.statements.push(text);
        if (/rt_get/.test(text)) return [{ v: copy[p[0]] ?? null }] as any;
        if (/rt_cas/.test(text)) {
          if (JSON.stringify(copy[p[0]] ?? null) !== JSON.stringify(JSON.parse(p[1]) ?? null)) return [{ r: 'changed' }] as any;
          copy[p[0]] = JSON.parse(p[2]); return [{ r: '' }] as any;
        }
        if (/rt_save/.test(text)) { for (const c of JSON.parse(p[0])) copy[c.p] = c.v; return [] as any; }
        if (/next_no/.test(text)) { copy.no = (copy.no || 0) + 1; return [{ n: copy.no }] as any; }
        return [] as any;
      } };
      try { const out = await work(sql); w.data = copy; w.commits++; return out; } catch (e) { w.rollbacks++; throw e; }
    } };
  return w;
}
const save = (sql: Sql, ch: any[]) => sql.query('select core.rt_save($1::jsonb, $2)', [JSON.stringify(ch), 'x']);

test('a dry run lists what would be written, gives the action its answer, and undoes everything (the counter too)', async () => {
  const w = world({ 'pt_x/1': { a: 1 } }), d = new DryRun(w.tx);
  const out = await d.tx(async sql => {
    const n = (await sql.query('select core.next_no($1, $2, 0) as n', ['RFD', '2026']))[0].n;
    await save(sql, [{ k: 'put', p: 'pt_x/2', v: { n } }, { k: 'patch', p: 'pt_x/1/a', v: null }]);
    assert.equal((await sql.query('select core.rt_cas($1, $2::jsonb, $3::jsonb) as r', ['pt_y/1', 'null', '{"b":2}']))[0].r, '');
    return { ok: true, n };
  }, 'a@x.com');
  assert.deepEqual(out, { ok: true, n: 1 });
  assert.deepEqual(d.changes, [{ k: 'put', p: 'pt_x/2', v: { n: 1 } }, { k: 'delete', p: 'pt_x/1/a', v: null }, { k: 'put', p: 'pt_y/1', v: { b: 2 }, cas: true }]);
  assert.deepEqual(w.data, { 'pt_x/1': { a: 1 } });
  assert.equal(w.commits, 0);
});

test('a compare-and-set that lost is not listed as written', async () => {
  const w = world({ 'pt_y/1': { b: 9 } }), d = new DryRun(w.tx);
  await d.tx(sql => sql.query('select core.rt_cas($1, $2::jsonb, $3::jsonb) as r', ['pt_y/1', 'null', '{"b":2}']), 'a@x.com');
  assert.deepEqual(d.changes, []);
  assert.equal(w.commits, 0);
});

test('the action\'s own refusal comes out as it is, and the half-made list is dropped', async () => {
  const w = world(), d = new DryRun(w.tx);
  await assert.rejects(d.tx(async sql => { await save(sql, [{ k: 'put', p: 'pt_x/1', v: 1 }]); throw new Error('Only 5 m are left.'); }, 'a@x.com'), /Only 5 m are left/);
  assert.deepEqual(d.changes, []);
  assert.equal(w.commits, 0);
});

test('no save statement ever reaches the database, so a trial never holds the one save slot', async () => {
  const w = world({ 'pt_y/1': { b: 1, a: 2 } }), d = new DryRun(w.tx);
  await d.tx(async sql => {
    await save(sql, [{ k: 'put', p: '/pt_x/2/', v: 1 }]);
    assert.equal((await sql.query('select core.rt_cas($1, $2::jsonb, $3::jsonb) as r', ['pt_y/1', '{"a":2,"b":1}', '{"a":3}']))[0].r, '');   // keys in another order: the same record
  }, 'a@x.com');
  assert.deepEqual(d.changes.map(c => c.p), ['pt_x/2', 'pt_y/1']);
  assert.ok(w.statements.every(t => !/rt_save|rt_cas/.test(t)), w.statements.join('\n'));
  assert.match(w.statements[0], /statement_timeout/);
});

test('an action that reads back its own write cannot be tried (the trial would show it the old record)', async () => {
  for (const [wrote, read] of [['pt_x/1', 'pt_x/1'], ['pt_x/1', 'pt_x'], ['pt_x/1', 'pt_x/1/a']]) {
    const d = new DryRun(world().tx);
    await assert.rejects(d.tx(async sql => { await save(sql, [{ k: 'put', p: wrote, v: { a: 1 } }]); await sql.query('select core.rt_get($1, null, null, null) as v', [read]); }, 'a@x.com'), /cannot be tried/, read);
  }
  const d = new DryRun(world().tx);
  await d.tx(async sql => { await save(sql, [{ k: 'put', p: 'pt_x/1', v: 1 }]); await sql.query('select core.rt_get($1, null, null, null) as v', ['pt_x/10']); }, 'a@x.com');
  assert.equal(d.changes.length, 1);
});

test('a trial that takes too long stops by itself', async () => {
  let t = 0;
  const w = world(), d = new DryRun(w.tx, () => t);
  await assert.rejects(d.tx(async sql => { await sql.query('select core.rt_get($1, null, null, null) as v', ['pt_x']); t = 5000; await save(sql, [{ k: 'put', p: 'pt_x/1', v: 1 }]); }, 'a@x.com'), /timeout/);
  assert.deepEqual(d.changes, []);
});

test('a trial that waits without asking the database is ended by its timer, and may send nothing afterwards', async () => {
  const w = world(), d = new DryRun(w.tx, Date.now, 30);
  let go = () => {}, after: Promise<unknown> = Promise.resolve();
  const wait = new Promise<void>(r => { go = r; });
  await assert.rejects(d.tx(sql => {
    const work = (async () => { await save(sql, [{ k: 'put', p: 'pt_x/1', v: 1 }]); await wait; await sql.query('select core.rt_get($1, null, null, null) as v', ['pt_z']); })();
    after = work.catch(e => e);
    return work;
  }, 'a@x.com'), /timeout/);
  assert.equal(w.rollbacks, 1);
  assert.deepEqual(d.changes, []);
  const sent = w.statements.length;
  go();
  assert.match(String(await after), /timeout/);
  assert.equal(w.statements.length, sent);
});

test('the page lookups are read before a trial begins its transaction, and only for an action that uses them', async () => {
  const steps: string[] = [], w = world(order());
  const more = { jobWorkPage: { ready: async () => { steps.push('ready'); } }, tx: (work: any) => { steps.push('tx'); return w.tx(work); } };
  await door(w, 'dry/approve-sales-order', more);
  assert.ok(!steps.includes('ready'), steps.join());
  steps.length = 0;
  const down = { ...more, jobWorkPage: { ready: async () => { throw new Error('registers not read'); } } };
  const j = await door(w, 'dry/issue-job-work', down);
  assert.equal(j.ok, false);
  assert.deepEqual(steps, []);                                       // no transaction, so no lock was taken
  await door(w, 'dry/issue-job-work', more);
  assert.equal(steps[0], 'ready');
});

test('page lookups that are slow: the trial is told to try again, no transaction begins and the one trial place stays free', async () => {
  const w = world(order());
  const j = await door(w, 'dry/flow-fg', { jobWorkPage: { ready: () => new Promise(() => {}) } });
  assert.equal(j.code, 'busy');
  assert.match(j.error, /still being read/);
  assert.equal(w.statements.length, 0);
  assert.notEqual((await door(w, 'dry/approve-sales-order')).code, 'busy');
});

test('a statement the dry run does not know is refused, never run', async () => {
  for (const text of ['insert into core.x values (1)', 'delete from core.x', 'select core.fs_docs_put($1)', 'commit', 'select core.rt_get(1); delete from core.x']) {
    const w = world(), d = new DryRun(w.tx);
    await assert.rejects(d.tx(sql => sql.query(text), 'a@x.com'), /cannot be tried/, text);
    assert.deepEqual(w.statements, [], text);
  }
});

/* ---- through the door ---- */
const admin = { getRecord: async () => null, isAdmin: async () => true, isVendor: async () => false, fsDoc: async () => ({ admin: true }) };
const order = () => ({ 'pt_salesOrders/SO-1': { id: 'SO-1', status: 'pending', lines: [{ sku: 'SKU-A', qty: 5, status: 'pending' }] } });
const body = (o: object = {}) => JSON.stringify({ idToken: 't', requestId: 'req-so-0001', orderId: 'SO-1', mode: 'lines', ...o });
const door = (w: ReturnType<typeof world>, action: string, more: object = {}) => erpDoor({ verifyIdToken: async () => 'boss@x.com', rules: admin, tx: w.tx as any, ...more }, action, body()) as Promise<any>;

test('/erp/dry of a real action never commits, whatever it answers', async () => {
  const w = world(order()), before = structuredClone(w.data);
  const j = await door(w, 'dry/approve-sales-order');
  assert.equal(w.commits, 0);
  assert.deepEqual(w.data, before);
  if (j.ok) { assert.equal(j.dryRun, true); assert.ok(Array.isArray(j.changes)); }
  else { assert.doesNotMatch(j.error, /saved/); assert.notEqual(j.code, 'unknown'); }
});

test('an action that writes outside the transaction, or has no database link, has no dry run', async () => {
  const w = world();
  for (const n of ['creator-orders', 'report-reads']) assert.match((await door(w, 'dry/' + n)).error, /cannot be tried/);
  assert.match(((await erpDoor({ verifyIdToken: async () => 'boss@x.com', rules: admin }, 'dry/approve-sales-order', body())) as any).error, /cannot be tried/);
  assert.equal(w.statements.length, 0);
});

test('one trial at a time: a second one is told to try again, and the next one after it runs', async () => {
  const w = world(order()); let free = () => {}, started = () => {};
  const held = new Promise<void>(r => { free = r; }), inside = new Promise<void>(r => { started = r; });
  const slow = { tx: async (work: any) => { started(); await held; return w.tx(work); } };
  const first = door(w, 'dry/approve-sales-order', slow);
  await inside;
  assert.equal((await door(w, 'dry/approve-sales-order')).code, 'busy');
  free(); await first;
  assert.notEqual((await door(w, 'dry/approve-sales-order')).code, 'busy');
  assert.equal(w.commits, 0);
});

test('a dry run needs a sign-in', async () => {
  const j: any = await erpDoor({ verifyIdToken: async () => null, tx: world().tx as any }, 'dry/approve-sales-order', body());
  assert.equal(j.code, 'sign_in');
});

test('ERP_SAVES=off and the test site: a save is refused before the database or the sign-in is asked; a dry run still answers', async () => {
  for (const more of [{ savesOff: true }, { origin: TEST_SITE }, { origin: TEST_SITE.toUpperCase() + '/' }]) {
    const w = world(order());
    let asked = 0;
    const deps = { ...more, verifyIdToken: async () => { asked++; return 'boss@x.com'; }, fetch: (async () => { asked++; return new Response('1'); }) as any };
    for (const a of ['save', 'action/approve-sales-order', 'action/receive-challan']) {
      const j = await door(w, a, deps);
      assert.equal(j.code, 'saves_off', a);
      assert.match(j.error, /Nothing was saved\./);
    }
    assert.equal(asked, 0);
    assert.equal(w.statements.length, 0);
    assert.notEqual((await door(w, 'dry/approve-sales-order', more)).code, 'saves_off');
  }
});

test('another site saves as before', async () => {
  assert.notEqual((await door(world(order()), 'action/approve-sales-order', { origin: 'https://fabricrush-replenish.web.app' })).code, 'saves_off');
});

/* ---- over http ---- */
const servers: { close(): void }[] = [];
after(() => servers.forEach(s => s.close()));
async function serve(more: Partial<ServerDeps>) {
  const s = await startServer({ env, db: new FakeDb(), apiRoutes: [], saveRoutes: [], verifyIdToken: async () => 'boss@x.com', erpRules: admin, ...more }, 0, '127.0.0.1');
  servers.push(s);
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  return async (path: string) => { const r = await fetch(base + path, { method: 'POST', body: body() }); return { status: r.status, j: await r.json() as any }; };
}

test('the dry address exists only with ERP_DRY=on, and only for real action names', async () => {
  const off = await serve({ erpTx: world(order()).tx as any });
  assert.equal((await off('/erp/dry/approve-sales-order')).status, 404);
  const w = world(order()), on = await serve({ erpTx: w.tx as any, erpDry: true, erpSavesOff: true });
  assert.equal((await on('/erp/dry/approve-sales-order')).status, 200);
  assert.equal((await on('/erp/dry/no-such-thing')).status, 404);
  assert.equal(w.commits, 0);
  assert.equal((await on('/erp/action/approve-sales-order')).j.code, 'saves_off');
  assert.equal((await on('/erp/save')).j.code, 'saves_off');
  assert.equal((await on('/save')).j.code, 'saves_off');
});

/* ---- who may ask for a screen read ---- */
const ctxDeps = (perm: any, vendor: any = null) => ({ getRecord: async (p: string) => (p.startsWith('pt_perms/') ? perm : p.startsWith('pt_vendorByEmail/') ? vendor : null), fsDoc: async () => perm });

test('a guarded read works nothing out for somebody who may not read a register it uses', async () => {
  let ran = 0;
  const svc = { query: async () => { ran++; return { ok: true, rows: [] }; }, book: async () => { ran++; return { ok: true }; } };
  const ask = (deps: any, who?: string) => guardedRead(svc, ['pt_payoutFreezes', 'pt_vendorByEmail'], deps, 'Payouts are not open to you.');
  assert.deepEqual(await ask(ctxDeps(null)).query({}, 'nobody@x.com'), { ok: false, code: 'not_allowed', error: 'Payouts are not open to you.' });
  assert.equal((await ask(ctxDeps(null)).book!({}, 'nobody@x.com')).ok, false);
  assert.equal((await ask(ctxDeps({ admin: true })).query({}, undefined)).ok, false);                       // no person: refused
  assert.equal((await ask({ getRecord: async () => { throw new Error('down'); } }).query({}, 'a@x.com')).ok, false);   // could not tell: refused
  assert.equal(ran, 0);
  assert.equal((await ask(ctxDeps({ admin: true })).query({}, 'boss@x.com')).ok, true);
  assert.equal(ran, 1);
});

test('a read with no registers cannot be wired', () => {
  assert.throws(() => guardedRead({ query: async () => ({ ok: true }) }, [], ctxDeps(null), 'x'), /no registers/);
});

/* ---- the built-in switches ---- */
test('live server: every ERP switch stays as it is in its settings; test server: reads and dry runs on, saves off', () => {
  const from = (o: Record<string, string>) => withErpDefaults(n => (Object.hasOwn(o, n) ? o[n] : ''));
  const live = from({}), testServer = from({ TIMERS: 'off' });
  assert.deepEqual(LIVE, {});
  for (const n of ['ERP_SAVES', 'ERP_DRY', 'READ_FLOW', 'ORDER_LINES', 'constructor']) assert.equal(live(n), '', n);
  assert.equal(testServer('ERP_SAVES'), 'off');
  assert.equal(testServer('ERP_DRY'), 'on');
  assert.equal(testServer('READ_FLOW'), 'on');
  assert.equal(from({ TIMERS: 'off', READ_FLOW: 'off' })('READ_FLOW'), 'off');   // a set switch wins
});
