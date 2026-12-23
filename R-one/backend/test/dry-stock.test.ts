process.env.TZ = 'Asia/Kolkata';

/* THE DRY STOCK COMPARE (23 Dec): while Apps Script owns fba-inventory, a dry stock run may read Amazon, writes nothing, and hands its rows to the
 * dry snapshot in memory. Fakes only: no network, no database. */

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AmazonGateway, NotOwnerError, PausedError } from '../src/lib/gateway.ts';
import { MemoryLimiter } from '../src/lib/limiter.ts';
import { controlsFrom, loadControls } from '../src/lib/controls.ts';
import { clearTokenCache } from '../src/lib/amazon.ts';
import { DryStock } from '../src/jobs/dry-stock.ts';
import { makeInvStockJob, type InvStockMode } from '../src/jobs/inv-stock.ts';
import { makeReplSnapJob } from '../src/jobs/repl-snap-job.ts';
import { wireInventoryPieces } from '../src/jobs/inventory-wiring.ts';
import { diffRows } from '../src/erp/rules-biz/repl-snap.ts';
import type { JobDef } from '../src/lib/tasks.ts';
import { MemInventoryStore } from './support-inventory.ts';
import { FakeGateway } from './support-inv-stock.ts';
import { FakeDb, env, fakeFetch, json, lwa } from './fakes.ts';

const NOW = Date.UTC(2026, 11, 23, 6, 30);
const FBA = 'fbaInventory.getInventorySummaries', AWD = 'awd.listInventory';
const SP_HOST = 'sellingpartnerapi-na.amazon.com';
const items = (n: number, qty = 10) => Array.from({ length: n }, (_, i) => ({ sellerSku: 'S' + (i + 1), asin: 'B0' + i, totalQuantity: qty, inventoryDetails: { fulfillableQuantity: qty } }));
const stockCtx = (gw: any) => ({ env: (n: string) => (n.endsWith('_MARKETPLACE_ID') ? 'MP' : ''), db: {} as any, now: () => NOW, gateway: async () => gw });
const stockJob = (store: MemInventoryStore, mode: InvStockMode, dryStock?: DryStock) => makeInvStockJob({ mode, store, dryStock, now: () => NOW, sleep: async () => {} });
const writes = (s: MemInventoryStore) => s.calls.filter(c => /^(set|upsert|replace|delete)/.test(c));

beforeEach(() => clearTokenCache());

/* ---------- the gateway ---------- */

const realGateway = (rows: { key: string; value: unknown }[]) => new AmazonGateway({ env, controls: controlsFrom([{ key: 'share', value: 1 }, ...rows]), limiter: new MemoryLimiter(() => NOW), now: () => NOW, sleep: async () => {} });
const amazon = () => fakeFetch([lwa, (url: URL) => (url.hostname === SP_HOST ? json({ ok: 1 }) : null)]);

test('gateway: a compare-only read of the FBA or AWD list goes through while Apps Script owns the dataset', async () => {
  const f = amazon();
  try {
    const gw = realGateway([{ key: 'owner:fba-inventory', value: 'apps-script' }]);
    for (const op of [FBA, AWD] as const) assert.deepEqual(await gw.call(op, 'SP', { path: '/x' }, { dataset: 'fba-inventory', job: 'inv-stock', compareOnly: true }), { ok: 1 });
  } finally { f.restore(); }
});

test('gateway: everything else is still refused before anything is sent: no flag, another call, another dataset, a call that is not a plain read', async () => {
  const f = amazon();
  try {
    const gw = realGateway([]), own = { dataset: 'fba-inventory' as const, compareOnly: true as const };
    await assert.rejects(gw.call(FBA, 'SP', { path: '/x' }, { dataset: 'fba-inventory' }), NotOwnerError);
    await assert.rejects(gw.call(FBA, 'SP', { path: '/x' }, { dataset: 'fba-inventory', compareOnly: 'yes' as any }), NotOwnerError);
    await assert.rejects(gw.call('inboundV0.getShipments', 'SP', { path: '/x' }, own), NotOwnerError);
    await assert.rejects(gw.call('listings.patchListingsItem', 'SP', { path: '/x', method: 'PATCH', body: {} }, { dataset: 'listing-writes', compareOnly: true }), NotOwnerError);
    await assert.rejects(gw.call(FBA, 'SP', { path: '/x' }, { dataset: 'pricing', compareOnly: true }), NotOwnerError);
    await assert.rejects(gw.call(FBA, 'SP', { path: '/x', method: 'POST' }, own), NotOwnerError);
    await assert.rejects(gw.call(FBA, 'SP', { path: '/x', body: {} }, own), NotOwnerError);
    assert.equal(f.calls.length, 0);
  } finally { f.restore(); }
});

test('gateway: the pause switches stop a compare-only read too, and so do switches that cannot be read', async () => {
  const f = amazon();
  try {
    const c = { dataset: 'fba-inventory' as const, job: 'inv-stock', compareOnly: true as const };
    await assert.rejects(realGateway([{ key: 'pause_all', value: true }]).call(FBA, 'SP', { path: '/x' }, c), PausedError);
    await assert.rejects(realGateway([{ key: 'pause:inv-stock', value: true }]).call(FBA, 'SP', { path: '/x' }, c), PausedError);
    const db = new FakeDb(); db.failSelect = true;
    const blind = new AmazonGateway({ env, controls: await loadControls(db), limiter: new MemoryLimiter(() => NOW) });
    // still a PausedError for whoever stops on one, but it asks the queue back: no person paused anything
    await assert.rejects(blind.call(FBA, 'SP', { path: '/x' }, c), (e: any) => e instanceof PausedError && e.retryAfterMs === 120_000 && /could not be read/.test(e.message));
    assert.equal(f.calls.length, 0);
  } finally { f.restore(); }
});

/* ---------- the stock job ---------- */

test('stock dry: every Amazon call is marked compare-only; the rows are handed over; nothing is written', async () => {
  const store = new MemInventoryStore(), dry = new DryStock({ now: () => NOW }), gw = new FakeGateway({ fbaItems: items(4), awdItems: [] });
  await stockJob(store, 'dry', dry).run({ job: 'inv-stock' }, stockCtx(gw));
  assert.ok(gw.calls.length >= 4 && gw.calls.every(c => c.ctx.compareOnly === true));
  assert.deepEqual(writes(store), []);
  assert.equal((await dry.overlay(store).getStock('SP')).rows.length, 4);
  assert.equal((await dry.overlay(store).getStock('CPC')).rows.length, 4);
});

test('stock write: never marked compare-only, so the gateway keeps refusing it until the owner switch says backend; no handover', async () => {
  const store = new MemInventoryStore(), dry = new DryStock({ now: () => NOW }), gw = new FakeGateway({ fbaItems: items(4), awdItems: [] });
  await stockJob(store, 'write', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(gw));
  assert.ok(gw.calls.every(c => !('compareOnly' in c.ctx)));
  let from: any; await dry.overlay(store, (_b, o) => { from = o; }).getStock('SP');
  assert.equal(from.source, 'table');
  const f = amazon();
  try { await assert.rejects(stockJob(new MemInventoryStore(), 'write').run({ job: 'inv-stock', brand: 'SP' }, stockCtx(realGateway([]))), /belongs to apps-script/); assert.equal(f.calls.length, 0); } finally { f.restore(); }
});

test('stock dry that fails, or that write would refuse, hands nothing on and drops what an earlier run left', async () => {
  const store = new MemInventoryStore(), dry = new DryStock({ now: () => NOW });
  const source = async () => { let s = ''; await dry.overlay(store, (_b, o) => { s = o.source; }).getStock('SP'); return s; };
  await stockJob(store, 'write').run({ job: 'inv-stock', brand: 'SP' }, stockCtx(new FakeGateway({ fbaItems: items(10), awdItems: [] })));
  await stockJob(store, 'dry', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(new FakeGateway({ fbaItems: items(10), awdItems: [] })));
  assert.equal(await source(), 'dry-run');
  const cut: any = await stockJob(store, 'dry', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(new FakeGateway({ fbaItems: items(3), awdItems: [] })));
  assert.match(cut.details.brands[0].wouldRefuse, /fewer than 80%/);
  assert.equal(cut.details.brands[0].storedAt, new Date(NOW).toISOString());
  assert.equal(await source(), 'table');
  dry.put('SP', [{ SKU: 'OLD' }], new Date(NOW).toISOString());
  const down = new FakeGateway({ fbaItems: [], awdItems: [] }); down.hook = () => Promise.reject(new Error('down'));
  await assert.rejects(Promise.resolve(stockJob(store, 'dry', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(down))), /failed/);
  assert.equal(await source(), 'table');
});

/* ---------- the handover ---------- */

test('handover: settle waits for a run that is going, ends when the brand is answered, when the run ends, and at the limit', async () => {
  const d = new DryStock({ now: () => NOW, waitMs: 10_000 });
  await d.settle('SP');                                          // nothing going: at once
  d.begin(['SP', 'CPC']);
  let sp = false, cpc = false;
  const a = d.settle('SP').then(() => { sp = true; }), b = d.settle('CPC').then(() => { cpc = true; });
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual([sp, cpc], [false, false]);
  d.put('SP', [{ SKU: 'A' }], new Date(NOW).toISOString()); await a;
  assert.deepEqual([sp, cpc], [true, false]);
  d.end(); await b;
  const slow = new DryStock({ waitMs: 10 }); slow.begin(['SP']); await slow.settle('SP');   // the limit passes: no error, no hang
});

test('handover: rows past their age, or from the future, are not used; every other store method is the real one', async () => {
  const store = new MemInventoryStore(); let t = NOW;
  await store.setStock('SP', [{ SKU: 'T' }], '2026-12-21T04:25:20.000Z');
  const d = new DryStock({ now: () => t, maxAgeMs: 1000 }), seen: any[] = [], o = d.overlay(store, (_b, x) => seen.push(x));
  d.put('SP', [{ SKU: 'D' }], new Date(NOW).toISOString());
  assert.equal((await o.getStock('SP')).rows[0].SKU, 'D');
  t = NOW + 1001; assert.equal((await o.getStock('SP')).rows[0].SKU, 'T');
  t = NOW - 1; assert.equal((await o.getStock('SP')).rows[0].SKU, 'T');
  assert.deepEqual(seen.map(x => x.source), ['dry-run', 'table', 'table']);
  assert.equal(seen[1].at, '2026-12-21T04:25:20.000Z');
  assert.deepEqual(await o.getOrders('SP', '2026-01-01', '2026-12-31'), []);
});

/* ---------- the snapshot ---------- */

test('compare: the order of an object\'s keys is not a difference; a value, a missing key and the order of a list are', () => {
  const row = { sku: 'A', rec: { "Dec '26 Rec.": 1, "Jan '27 Rec.": 2 }, inflow: { m: 1, awd: 2, awdDay: 3, fut: [{ l: 'x', q: 1, d: 9 }] } };
  const asDb = { inflow: { m: 1, awd: 2, fut: [{ d: 9, l: 'x', q: 1 }], awdDay: 3 }, rec: { "Jan '27 Rec.": 2, "Dec '26 Rec.": 1 }, sku: 'A' };
  assert.deepEqual([diffRows([row], [asDb]).same, diffRows([row], [asDb]).changed], [1, 0]);
  assert.deepEqual(diffRows([row], [{ ...asDb, rec: { "Dec '26 Rec.": 1, "Jan '27 Rec.": 3 } }]).byField, { rec: 1 });
  assert.deepEqual(diffRows([row], [{ ...asDb, rec: { "Dec '26 Rec.": 1 } }]).byField, { rec: 1 });
  assert.equal(diffRows([{ sku: 'A', lym: [1, 2] }], [{ sku: 'A', lym: [2, 1] }]).changed, 1);
});

test('snapshot dry compares with what is live at the END of the run, not with the copy from its start; a failing second read keeps the first', async () => {
  const inputs = { forBrand: async () => ({ inv: { cols: ['SKU', 'Total Stock'], rows: [['S1', 5]], at: NOW }, ships: [], cat: [], orders: { at: 0, months: [], read: async () => [] } }) };
  const live = (n: number) => ({ SP: { rows: [{ sku: 'S' + n }], at: 'v' + n } });
  let reads = 0;
  const job = makeReplSnapJob({ mode: 'dry', inputs, now: () => NOW, current: async () => live(reads++ === 0 ? 9 : 1) });
  const r: any = await job.run({ job: 'repl-snap', brand: 'SP' }, {} as any);
  assert.deepEqual([r.details.brands[0].storedAt, r.details.brands[0].compare.onlyNewCount], ['v1', 0]);
  let again = 0;
  const job2 = makeReplSnapJob({ mode: 'dry', inputs, now: () => NOW, current: async () => { if (again++) throw new Error('being written'); return live(9); } });
  const r2: any = await job2.run({ job: 'repl-snap', brand: 'SP' }, {} as any);
  assert.equal(r2.details.brands[0].storedAt, 'v9');
});

/** the ctx of a snapshot run while fba-inventory belongs to the backend */
const owned = { db: { select: async () => [{ key: 'owner:fba-inventory', value: 'backend' }] } } as any;

/** both jobs wired as standalone.ts does (the same mode for both), on a table frozen at 21 Dec with stock 10; Amazon now says 25 */
async function wired(replMode: 'dry' | 'write') {
  const store = new MemInventoryStore();
  for (const b of ['SP', 'CPC'] as const) await store.setStock(b, [{ SKU: 'S1', 'Total Stock': 10 }, { SKU: 'S2', 'Total Stock': 10 }], '2026-12-21T04:25:20.000Z');
  store.calls.length = 0;
  const dryStock = new DryStock({ now: () => NOW }), jobs: Record<string, JobDef> = {}, puts: any[] = [];
  const core = { rpc: async (fn: string, a: any) => { if (fn === 'fs_get') return null; if (fn === 'mirror') return a.p_changes.length; puts.push(...a.p_docs); return a.p_docs.length; } };
  wireInventoryPieces({ env: n => (n === 'REPL_SNAP_JOB' ? replMode : ''), timersOff: false, store, dryStock, coreDb: () => core as any, jobs, timerList: [], log: () => {}, now: () => NOW });
  return { store, dryStock, puts, repl: jobs['repl-snap'], stock: stockJob(store, replMode, dryStock) };
}

test('end to end: started on the same tick, the dry snapshot waits for the dry stock run and builds from its rows; nothing is written', async () => {
  const w = await wired('dry'), gw = new FakeGateway({ fbaItems: items(3, 25), awdItems: [] });
  const [, r]: any[] = await Promise.all([w.stock.run({ job: 'inv-stock' }, stockCtx(gw)), w.repl.run({ job: 'repl-snap' }, {} as any)]);
  for (const b of r.details.brands) { assert.deepEqual(b.stockFrom, { source: 'dry-run', at: new Date(NOW).toISOString() }); assert.equal(b.rows, 3); }
  assert.deepEqual(writes(w.store), []); assert.deepEqual(w.puts, []);
});

test('end to end: with no dry stock the snapshot still runs, from the table, and says how old that is', async () => {
  const w = await wired('dry');
  const r: any = await w.repl.run({ job: 'repl-snap', brand: 'SP' }, {} as any);
  assert.deepEqual(r.details.brands[0].stockFrom, { source: 'table', at: '2026-12-21T04:25:20.000Z' });
  assert.equal(r.details.brands[0].rows, 2);
});

test('a snapshot in write mode never uses dry rows, even when some are held', async () => {
  const w = await wired('write');
  await w.store.setStock('SP', [{ SKU: 'S1', 'Total Stock': 10 }, { SKU: 'S2', 'Total Stock': 10 }], new Date(NOW - 60_000).toISOString());
  w.dryStock.put('SP', items(3).map(i => ({ SKU: i.sellerSku })), new Date(NOW).toISOString());
  const r: any = await w.repl.run({ job: 'repl-snap', brand: 'SP' }, owned);
  assert.equal(r.rows, 2);
  assert.equal(w.puts.find(d => d.p === 'repl/SP').v.n, 2);
});

test('end to end, both in write: started on the same tick, the snapshot waits until the stock is written and is built from it', async () => {
  const w = await wired('write'), gw = new FakeGateway({ fbaItems: items(3, 25), awdItems: [] });
  const [, r]: any[] = await Promise.all([w.stock.run({ job: 'inv-stock' }, stockCtx(gw)), w.repl.run({ job: 'repl-snap' }, owned)]);
  assert.equal(r.rows, 6);
  for (const b of ['SP', 'CPC']) assert.deepEqual([w.puts.find(d => d.p === 'repl/' + b).v.n, w.puts.find(d => d.p === 'replshop/' + b).v.dataAt], [3, new Date(NOW).toISOString()]);
});

test('end to end, both in write: when the stock run fails the old stock is not published under a new time', async () => {
  const w = await wired('write'), down = new FakeGateway({ fbaItems: [], awdItems: [] }); down.hook = () => Promise.reject(new Error('down'));
  const [s, r] = await Promise.allSettled([w.stock.run({ job: 'inv-stock' }, stockCtx(down)), w.repl.run({ job: 'repl-snap' }, owned)]);
  assert.equal(s.status, 'rejected');
  assert.equal(r.status, 'rejected'); assert.match(String((r as PromiseRejectedResult).reason?.message), /SP: refused to write: the stock is \d+ minutes old.*CPC: refused/);
  assert.deepEqual(w.puts, []);
});

test('stock write: the signal is given (a waiter is held until the brand is written, and let go when the run fails), the rows are not', async () => {
  const store = new MemInventoryStore(), dry = new DryStock({ now: () => NOW, waitMs: 10_000 });
  let handed = 0; const put = dry.put.bind(dry); dry.put = (...a: Parameters<typeof put>) => { handed++; put(...a); };
  const seen: boolean[] = [];
  const going = stockJob(store, 'write', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(new FakeGateway({ fbaItems: items(4), awdItems: [] })));
  const waited = dry.settle('SP').then(() => { seen.push(store.stock.has('SP')); });
  await Promise.all([going, waited]);
  assert.deepEqual([seen, handed], [[true], 0]);
  const down = new FakeGateway({ fbaItems: [], awdItems: [] }); down.hook = () => Promise.reject(new Error('down'));
  const failing = assert.rejects(Promise.resolve(stockJob(store, 'write', dry).run({ job: 'inv-stock', brand: 'SP' }, stockCtx(down))));
  await dry.settle('SP'); await failing;
});
