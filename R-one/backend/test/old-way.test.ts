/* THE GO-BACK SWITCH (src/lib/old-way.ts): one row puts every screen, save and job on the old way, and taking it off restores each as it was. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { OldWay, isOldWay, withOldWay, NO_OLD_WAY, FRESH_MS } from '../src/lib/old-way.ts';
import { controlsFrom, DATASETS } from '../src/lib/controls.ts';
import { runTask, type JobDef } from '../src/lib/tasks.ts';
import { startServer } from '../src/lib/http-server.ts';
import { erpDoor } from '../src/erp/door.ts';
import { RepeatGuard } from '../src/erp/actions/rfd-challan.ts';
import { OutcomeUnknown } from '../src/lib/guard.ts';
import { JOBS } from '../src/jobs/index.ts';
import { FakeDb, env } from './fakes.ts';

type Row = { key: string; value: unknown };
/** A database holding only the switches, on a clock the test moves. */
function setup(rows: Row[] = [], waitMs = 50) {
  const s = { rows, t: 1_000_000, asked: 0, fail: false, hang: false, log: [] as any[] };
  const db: any = new FakeDb();
  db.select = async () => { s.asked++; if (s.hang) return new Promise(() => {}); if (s.fail) throw new Error('Supabase 500'); return s.rows; };
  const sw = new OldWay(db, { now: () => s.t, log: l => s.log.push(l), waitMs });
  return { s, db, sw };
}
const ON: Row = { key: 'old_way', value: true };

test('only a missing row or a real false goes on; anything mistyped brings the old way', () => {
  assert.equal(isOldWay([]), false);
  assert.equal(isOldWay([{ key: 'old_way', value: false }]), false);
  assert.equal(isOldWay([{ key: 'pause_all', value: true }]), false);
  for (const v of [true, 'true', 'false', 'on', 1, 0, null, {}]) assert.equal(isOldWay([{ key: 'old_way', value: v }]), true, JSON.stringify(v));
});

test('the switch is seen within 5 seconds, both ways, with no restart; many requests share one question', async () => {
  const { s, sw } = setup();
  assert.deepEqual(await Promise.all([sw.on(), sw.on(), sw.on()]), [false, false, false]);
  assert.equal(s.asked, 1);
  s.rows = [ON];
  assert.equal(await sw.on(), false, 'the last look still counts');
  s.t += FRESH_MS;
  assert.equal(await sw.on(), true);
  assert.deepEqual(sw.lastKnown(), { on: true, why: 'switched on' });
  s.rows = [{ key: 'old_way', value: false }]; s.t += FRESH_MS;
  assert.equal(await sw.on(), false);
  assert.deepEqual(s.log.map(l => l.oldWay), [true, false], 'each change is logged once');
});

test('the switch cannot be read, or no answer comes: the old way', async () => {
  const { s, sw } = setup();
  assert.equal(await sw.on(), false);
  s.fail = true; s.t += FRESH_MS;
  assert.deepEqual(await sw.state(), { on: true, why: 'the switch could not be read' });
  s.fail = false; s.hang = true; s.t += FRESH_MS;
  assert.equal(await sw.on(), true);
  s.hang = false; s.t += FRESH_MS;
  assert.equal(await sw.on(), false, 'and on again by itself');
});

test('every dataset is Apps Script\'s while it is on, and exactly as before when it is off', () => {
  const own: Row[] = [{ key: 'owner:catalog', value: 'backend' }, { key: 'owner:listings', value: 'backend' }, { key: 'share', value: 0.5 }];
  assert.deepEqual(DATASETS.filter(d => controlsFrom([...own, ON]).owner(d) !== 'apps-script'), []);
  assert.deepEqual(DATASETS.filter(d => controlsFrom([...own, { key: 'old_way', value: false }]).owner(d) === 'backend'), ['listings', 'catalog']);
  assert.equal(controlsFrom([...own, ON]).pausedAll, false, 'MIS (paused by pause_all only) keeps running');
});

test('jobs: not started, not a failure; MIS and the heartbeat go on; unreadable = tried again soon', async () => {
  const { s, db, sw } = setup([ON]);
  let ran = 0;
  const job = (name: string): JobDef => ({ name, run: async () => { ran++; return 5; } });
  const run = (name: string) => runTask({ job: name }, { jobs: { [name]: withOldWay(job(name), sw) }, env, db, gateway: async () => { throw new Error('no'); }, now: () => s.t });
  for (const n of ['inv-stock', 'repl-snap', 'inv-catalog', 'inv-orders', 'inv-shipments', 'shopify-cache', 'shopify-sku-sales', 'order-audits', 'order-alerts']) {
    const r = await run(n);
    assert.deepEqual([r.outcome, r.rows, ran], ['done', 0, 0], n);
  }
  assert.match(String((db.runs.at(-1)!.details as any).skipped), /old way/);
  for (const n of NO_OLD_WAY) { ran = 0; assert.equal((await run(n)).rows, 5, n); assert.equal(ran, 1); }
  assert.deepEqual(Object.keys(JOBS).filter(n => !NO_OLD_WAY.has(n)), [], 'a new job in jobs/index.ts: does it have an old way? Then it belongs in this test');
  ran = 0; s.fail = true; s.t += FRESH_MS;
  assert.equal((await run('inv-stock')).outcome, 'retry');
  s.fail = false; s.rows = []; s.t += FRESH_MS;
  assert.equal((await run('inv-stock')).rows, 5);
});

/* ---- the server ---- */
let back = false, dbAsked = 0, readsRun = 0;
const server = await startServer({
  env, db: new FakeDb(), apiRoutes: [], saveRoutes: [], verifyIdToken: async t => (t === 'good' ? 'staff@ridhihome.com' : null), oldWay: async () => back, erpDry: true, erpActionsOpen: true,
  erpFetch: (async () => { dbAsked++; return new Response('1', { status: 200 }); }) as any, erpTx: (async () => { dbAsked++; throw new Error('not reached'); }) as any,
  orderLines: { query: async () => { readsRun++; return { ok: true, rows: [] }; } }, screenReads: { ppc: { query: async () => { readsRun++; return { ok: true, rows: [] }; } } },
}, 0, '127.0.0.1');
after(() => server.close());
const post = async (path: string, body: object) => (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`,
  { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).json() as Promise<any>;
const SAVE = { idToken: 'good', changes: [{ k: 'put', p: 'x/1', v: 1 }] };

test('the drill: on, back, on again. Every screen, trial and save is turned away with nothing asked of the database', async () => {
  assert.equal((await post('/erp/save', SAVE)).ok, true);
  assert.equal((await post('/erp/read/ppc', { idToken: 'good' })).ok, true);
  back = true; dbAsked = 0; readsRun = 0;
  const saving = ['/erp/save', '/erp/action/qc-pass', '/erp/action/rfd-challan', '/save'], looking = ['/erp/read', '/erp/read/order-lines', '/erp/read/ppc', '/erp/dry/qc-pass'];
  for (const path of [...saving, ...looking]) {
    const j = await post(path, { ...SAVE, path: 'pt_x', requestId: 'req-' + path });
    assert.deepEqual([j.ok, j.code], [false, 'old_way'], path);
    assert.equal(/Nothing was saved/.test(j.error), saving.includes(path), path);
  }
  assert.deepEqual([dbAsked, readsRun], [0, 0]);
  back = false;
  assert.equal((await post('/erp/save', SAVE)).ok, true);
  assert.equal((await post('/erp/read/order-lines', { idToken: 'good' })).ok, true);
});

test('a save already taken before the switch, sent again after it: its first answer, never "nothing was saved"', async () => {
  const repeat = new RepeatGuard(), ask = (requestId: string) => JSON.stringify({ idToken: 't', requestId });
  repeat.set('a@x.com|qc-pass|r1', Date.now(), Promise.resolve({ ok: true, first: 1 }));
  const d: any = { verifyIdToken: async () => 'a@x.com', repeat, oldWay: async () => true };
  assert.deepEqual(await erpDoor(d, 'action/qc-pass', ask('r1')), { ok: true, first: 1 });
  assert.equal((await erpDoor(d, 'action/qc-pass', ask('r2')) as any).code, 'old_way');
});

test('a save whose commit was not confirmed, sent again after the switch: its action looks what it wrote', async () => {
  let back2 = false, tries = 0;
  const d: any = { verifyIdToken: async () => 'a@x.com', repeat: new RepeatGuard(), oldWay: async () => back2,
    rules: { getRecord: async () => null, isAdmin: async () => true, fsDoc: async () => ({ admin: true }) },
    tx: async () => { tries++; throw new OutcomeUnknown('the commit was not confirmed'); } };
  const go = () => erpDoor(d, 'action/approve-sales-order', JSON.stringify({ idToken: 't', requestId: 'req-unsure-1', orderId: 'SO-1', mode: 'lines' })) as Promise<any>;
  assert.equal((await go()).code, 'unknown');
  back2 = true;
  const again = await go();
  assert.notEqual(again.code, 'old_way');
  assert.equal(tries, 2);
});

/* ---- the page's data layer (ERP/frontend/shared/erp-data/layer.js), run as written ---- */
const layer = readFileSync(join(import.meta.dirname, '..', '..', '..', 'ERP', 'frontend', 'shared', 'erp-data', 'layer.js'), 'utf8');
function pageWith(door: string, answer: () => Promise<any>) {
  const calls: string[] = [], clock = { t: 1_000_000 };
  const f = async (url: string) => {
    const u = String(url); calls.push(u.includes('/erp/save') ? 'server' : u.includes('/rpc/rt_save') ? 'direct' : 'other');
    return u.includes('/erp/save') ? { json: answer } : new Response('1', { status: 200 });
  };
  class D extends Date { static now() { return clock.t; } }
  const w: any = { __R1_DATA: { url: 'https://db.example', key: 'k', mode: 'live', app: 'ERP', sha: '', door }, fetch: f };
  const ctx: any = vm.createContext({ window: w, location: { hash: '#x' }, localStorage: { getItem: () => null }, document: { addEventListener() {} }, console: { warn() {}, log() {}, info() {} },
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, Date: D, URL, Response, Promise });
  vm.runInContext(layer, ctx);
  return { calls, clock, save: () => w.__R1.sbSave([{ k: 'put', p: 'x/1', v: 1 }], 'S', 't') as Promise<unknown> };
}

const oldPage = !layer.includes(`j.code === 'old_way'`) && 'the ERP page beside this backend does not know the go-back answer yet (it comes with the page part of erp-screens-2)';
test('the page: on "old way" the save goes straight to ERP data, once, and the server is left alone for a minute', { skip: oldPage }, async () => {
  const p = pageWith('https://srv.example', async () => ({ ok: false, code: 'old_way', error: 'x' }));
  await p.save(); assert.deepEqual(p.calls, ['server', 'direct']);
  await p.save(); assert.deepEqual(p.calls, ['server', 'direct', 'direct']);
  p.clock.t += 60_001;
  await p.save(); assert.deepEqual(p.calls.slice(3), ['server', 'direct']);
});

test('the page: any other refusal, or no answer, is never saved a second time; without a server nothing changes', async () => {
  for (const a of [async () => ({ ok: false, code: 'unknown', error: 'could not confirm' }), async () => ({ ok: false, error: 'no' }), async () => { throw new Error('cut'); }, async () => null]) {
    const p = pageWith('https://srv.example', a);
    await assert.rejects(p.save()); assert.deepEqual(p.calls, ['server']);
  }
  const p = pageWith('', async () => null);
  await p.save(); assert.deepEqual(p.calls, ['direct']);
});
