process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SinkDoc, DocSink } from '../src/lib/doc-sink.ts';
import { makeReplSnapJob, replSnapMode, currentFromFeed, BUDGET_MS, LOAD_TIMEOUT_MS, type CurrentSnapshots, type ReplSnapDeps } from '../src/jobs/repl-snap-job.ts';
import { replFeedProvider } from '../src/erp/reads/repl-feed.ts';
import { buildBrandSnapshot, diffRows, type BrandInputs, type Brand, type SnapshotInputs } from '../src/erp/rules-biz/repl-snap.ts';

const NOW = Date.UTC(2026, 11, 12, 6, 30);
const KEY = 'sb_secret_0123456789abcdefghij';
const COLS = ['SKU', 'Total Stock', 'Warehouse', 'Last 30 Days', 'Last 90 Days', 'Last 90 Days $'];

/* (the writer itself is the shared one in lib/doc-sink.ts, tested in fs-doc-sink.test.ts, including the replshop mirror) */

/* ---------------- the job ---------------- */
const mkRow = (i: number) => [`S${i}`, 10 + (i % 7), 10, 30, 90, 9000];
const inputsFor = (n: number): BrandInputs => ({ inv: { cols: COLS, rows: Array.from({ length: n }, (_, i) => mkRow(i)), at: NOW - 1000 }, ships: [], cat: [['s1'], ['S2'], ['s1']],
  orders: { at: 0, months: [], read: async () => [] } });
const provider = (n: number, over: Partial<Record<Brand, BrandInputs | Error>> = {}): SnapshotInputs => ({
  async forBrand(b) { const o = over[b]; if (o instanceof Error) throw o; return o ?? inputsFor(n); },
});
/** a sink that keeps documents like ERP data does (path → value), and records the calls */
function memSink(store: Map<string, any> = new Map(), failOn?: (docs: SinkDoc[], n: number) => boolean) {
  const calls: SinkDoc[][] = [];
  const sink: DocSink = { async put(docs) { calls.push(docs); if (failOn?.(docs, calls.length)) throw new Error('sink down'); for (const d of docs) { if (d.k === 'delete') store.delete(d.p); else store.set(d.p, JSON.parse(JSON.stringify(d.v))); } } };
  return { sink, calls, store };
}
const readerOf = (store: Map<string, any>) => async (coll: string, id: string) => store.get(`${coll}/${id}`) ?? null;
const currentOf = (store: Map<string, any>) => currentFromFeed(replFeedProvider({ fsDoc: readerOf(store) }));

function setup(o: { mode?: 'off' | 'dry' | 'write'; n?: number; over?: Partial<Record<Brand, BrandInputs | Error>>; store?: Map<string, any>; failOn?: (d: SinkDoc[], n: number) => boolean; budgetMs?: number; now?: () => number; loadTimeoutMs?: number; current?: () => Promise<CurrentSnapshots> } = {}) {
  const m = memSink(o.store, o.failOn), logs: any[] = [];
  const job = makeReplSnapJob({ mode: o.mode ?? 'write', inputs: provider(o.n ?? 30, o.over), sink: m.sink, current: o.current ?? currentOf(m.store), now: o.now ?? (() => NOW), log: l => logs.push(l), budgetMs: o.budgetMs, loadTimeoutMs: o.loadTimeoutMs });
  return { job, ...m, logs };
}
/** a job ctx whose switches (backend.controls) are these rows; a function is asked at every read */
const OWNED = [{ key: 'owner:fba-inventory', value: 'backend' }];
const ctxOf = (rows: object[] | (() => object[]) = OWNED) => ({ db: { select: async () => (typeof rows === 'function' ? rows() : rows) } });
const run = (job: ReturnType<typeof makeReplSnapJob>, task: object = { job: 'repl-snap' }, ctx: object = ctxOf()) => (job.run as any)(task, ctx);

test('the switch: only dry and write are modes; anything else is off, never write', () => {
  assert.equal(replSnapMode(undefined), 'off'); assert.equal(replSnapMode(''), 'off'); assert.equal(replSnapMode('on'), 'off'); assert.equal(replSnapMode('true'), 'off');
  assert.equal(replSnapMode('dry'), 'dry'); assert.equal(replSnapMode(' WRITE '), 'write'); assert.equal(replSnapMode('writes'), 'off');
});

test('off: nothing is read, nothing is written', async () => {
  let touched = 0;
  const job = makeReplSnapJob({ mode: 'off', inputs: { forBrand: async () => { touched++; return inputsFor(3); } }, sink: { put: async () => { touched++; } }, current: async () => { touched++; return {}; } });
  const r = await run(job);
  assert.deepEqual([r.rows, touched], [0, 0]);
});

test('dry: builds, compares with what is stored, writes nothing', async () => {
  const store = new Map<string, any>();
  const first = setup({ store });
  await run(first.job);                                                   // a snapshot to compare with
  const stored = new Map(store); first.calls.length = 0;
  store.get('replrows/SP_0').r[0].last30 = 99;                            // someone changed a figure
  store.get('replrows/SP_0').r.pop(); store.get('repl/SP').n = 29;          // and a row is missing (the header agrees, so the reader accepts it)
  const d = setup({ mode: 'dry', store, n: 30 });
  const res = await run(d.job);
  assert.equal(d.calls.length, 0); assert.equal(res.rows, 0);
  const sp = res.details.brands.find((b: any) => b.brand === 'SP');
  assert.deepEqual([sp.rows, sp.compare.newRows, sp.compare.storedRows, sp.compare.changed, sp.compare.onlyNew], [30, 30, 29, 1, ['S29']]);
  assert.deepEqual(sp.compare.byField, { last30: 1 }); assert.equal(sp.compare.samples[0].sku, 'S0');
  assert.deepEqual([...store.keys()].sort(), [...stored.keys()].sort());   // the store is untouched (apart from the edit made above)
});

test('dry with no snapshot yet and with an unreadable store', async () => {
  const empty = setup({ mode: 'dry', n: 5 });
  const r = await run(empty.job);
  assert.equal(r.details.brands[0].compare.onlyNewCount, 5);
  const broken = setup({ mode: 'dry', n: 5, current: async () => { throw new Error('rpc down'); } });
  const r2 = await run(broken.job);
  assert.match(r2.details.brands[0].compare.error, /could not be read: rpc down/); assert.equal(broken.calls.length, 0);
});

test('write: rows first, headers last, and a reader sees the snapshot whole (rows equal, chunk counts right)', async () => {
  const w = setup({ n: 1600 });
  const r = await run(w.job);
  assert.equal(r.rows, 3200);                                              // both brands
  const order = w.calls.map(c => c.map(d => d.p.split('/')[0]));
  assert.deepEqual(order[0].filter((x, i, a) => a.indexOf(x) === i), ['replrows', 'replslimrows', 'replshoprows']);
  assert.deepEqual(order[1], ['repl', 'replslim', 'replshop']);            // SP: rows call, then headers call; CPC the same
  assert.equal(w.calls.length, 4);
  const seen = await replFeedProvider({ fsDoc: readerOf(w.store) })();
  assert.equal(seen.snapshot.SP!.rows.length, 1600); assert.equal(seen.snapshot.CPC!.rows.length, 1600);
  assert.deepEqual((seen.snapshot.SP!.rows[5] as any).sku, 'S5');
  assert.equal(w.store.get('repl/SP').chunks, 3); assert.equal(w.store.get('replshoprows/SP_1').r.length, 100);
  assert.deepEqual(seen.snapshot.SP!.catalogSkus, ['S1', 'S2']);          // catalogue: upper case, no repeats
});

test('write: a failure while writing the headers leaves the old header (the reader never sees a header ahead of its rows)', async () => {
  const store = new Map<string, any>();
  await run(setup({ store, n: 50 }).job);
  const oldHeader = JSON.stringify(store.get('repl/SP'));
  const w = setup({ store, n: 60, failOn: (docs) => docs[0].p.startsWith('repl/') });
  await assert.rejects(run(w.job), /SP: sink down/);
  assert.equal(JSON.stringify(store.get('repl/SP')), oldHeader);
  assert.equal(w.calls.length, 4);                                         // SP rows, SP header (failed); CPC rows, CPC header (failed) — each brand fails alone
});

test('write: a smaller snapshot deletes the chunks it no longer uses, after the headers', async () => {
  const store = new Map<string, any>();
  await run(setup({ store, n: 1500 }).job);                                // 3 full chunks
  assert.ok(store.has('replrows/SP_2'));
  const w = setup({ store, n: 1300 });                                     // 1300 ≥ 80% of 1500: 2 chunks
  await run(w.job);
  assert.ok(!store.has('replrows/SP_2')); assert.equal(store.get('repl/SP').chunks, 2);
  const last = w.calls.at(-1)!;
  assert.deepEqual(last.map(d => d.k), ['delete']);                        // the delete call is after the header call
  assert.deepEqual(w.calls.map(c => c[0].p.split('/')[0]).slice(0, 3), ['replrows', 'repl', 'replrows']);
});

test('write refuses an implausible snapshot: empty, or under 80% of the current; force lifts only the second', async () => {
  const store = new Map<string, any>();
  await run(setup({ store, n: 100 }).job);
  const before = JSON.stringify([...store.entries()]);
  const low = setup({ store, n: 79 });
  await assert.rejects(run(low.job), /refused to write: the new snapshot has 79 rows, fewer than 80% of the current 100/);
  assert.equal(low.calls.length, 0); assert.equal(JSON.stringify([...store.entries()]), before);
  const ok = setup({ store, n: 80 });
  assert.equal((await run(ok.job)).rows, 160);
  const forced = setup({ store, n: 10 });
  assert.equal((await run(forced.job, { job: 'repl-snap', args: { force: true } })).rows, 20);
  assert.equal(store.get('repl/SP').n, 10);
  const empty = setup({ store, n: 0 });
  await assert.rejects(run(empty.job, { job: 'repl-snap', args: { force: true } }), /no inventory stored/);        // an empty inventory is not a snapshot, forced or not
  assert.equal(store.get('repl/SP').n, 10);
  await assert.rejects(run(setup({ store, n: 5 }).job, { job: 'repl-snap', args: { force: 'yes' } }), /refused to write/);   // only the boolean true forces
});

test('write: when the current snapshot cannot be read the 80% check cannot be made, so nothing is written (unless forced)', async () => {
  const w = setup({ n: 10, current: async () => { throw new Error('rpc down'); } });
  await assert.rejects(run(w.job), /could not be read \(rpc down\)/);
  assert.equal(w.calls.length, 0);
  const f = setup({ n: 10, current: async () => { throw new Error('rpc down'); } });
  assert.equal((await run(f.job, { job: 'repl-snap', args: { force: true } })).rows, 20);
});

test('write: one brand failing does not stop or spoil the other; the run reports the failure', async () => {
  const w = setup({ n: 20, over: { CPC: new Error('inventory storage down') } });
  await assert.rejects(run(w.job), /CPC: inventory storage down/);
  assert.ok(w.store.has('repl/SP') && !w.store.has('repl/CPC'));
  assert.equal(w.logs[0].brands.find((b: any) => b.brand === 'SP').wrote.rows, 20);
  const one = setup({ n: 20 });
  assert.equal((await run(one.job, { job: 'repl-snap', brand: 'CPC' })).rows, 20);
  assert.ok(!one.store.has('repl/SP') && one.store.has('repl/CPC'));
});

test('inputs that do not answer, a brand that is not a brand, write without a sink, the time budget, one run at a time', async () => {
  const slow = makeReplSnapJob({ mode: 'dry', inputs: { forBrand: () => new Promise(() => {}) }, current: async () => ({}), loadTimeoutMs: 20 });
  await assert.rejects(run(slow), /SP inputs did not answer within/);
  const w = setup({ n: 5 });
  await assert.rejects(run(w.job, { job: 'repl-snap', brand: 'XX' }), /not SP or CPC/);
  await assert.rejects(run(makeReplSnapJob({ mode: 'write', inputs: provider(5), current: async () => ({}) })), /needs a document sink/);
  let t = NOW; const late = setup({ n: 5, budgetMs: 1000, now: () => (t += 600) });
  await assert.rejects(run(late.job), /time budget/);
  assert.ok(late.calls.length < 4);
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const busy = makeReplSnapJob({ mode: 'dry', inputs: { forBrand: async () => { await gate; return inputsFor(3); } }, current: async () => ({}) });
  const first = run(busy), second = await run(busy);
  assert.deepEqual(second.details, { skipped: 'the last run is still going' });
  release(); await first;
});

/* ---------------- write mode: who may write, and from which stock ---------------- */

test('write is refused before anything is read unless fba-inventory belongs to the backend and nothing is paused; dry does not need the switches', async () => {
  const cases: [string, object, RegExp][] = [
    ['no switch set', ctxOf([]), /"fba-inventory" belongs to apps-script/],
    ['apps-script', ctxOf([{ key: 'owner:fba-inventory', value: 'apps-script' }]), /belongs to apps-script/],
    ['pause_all', ctxOf([...OWNED, { key: 'pause_all', value: true }]), /paused/],
    ['pause:repl-snap', ctxOf([...OWNED, { key: 'pause:repl-snap', value: true }]), /the job "repl-snap" is paused/],
    ['switches unreadable', ctxOf(() => { throw new Error('controls down'); }), /paused/],
    ['no database in the ctx', {}, /paused/],
  ];
  for (const [name, ctx, why] of cases) {
    let read = 0;
    const m = memSink();
    const job = makeReplSnapJob({ mode: 'write', inputs: { forBrand: async () => { read++; return inputsFor(5); } }, sink: m.sink, current: async () => { read++; return {}; }, now: () => NOW });
    await assert.rejects(run(job, { job: 'repl-snap', args: { force: true } }, ctx), why, name);           // force does not lift it
    assert.deepEqual([read, m.calls.length], [0, 0], name);
    assert.equal((await run(job)).rows, 10, name + ': the refusal does not leave the job "still going"');
  }
  assert.equal((await run(setup({ mode: 'dry', n: 5 }).job, { job: 'repl-snap' }, {})).rows, 0);
});

test('write reads the switches again just before each brand is written: a switch turned while the inputs load stops it', async () => {
  for (const late of [[{ key: 'owner:fba-inventory', value: 'apps-script' }], [...OWNED, { key: 'pause_all', value: true }]]) {
    let turned = false;
    const m = memSink();
    const job = makeReplSnapJob({ mode: 'write', inputs: { forBrand: async () => { turned = true; return inputsFor(5); } }, sink: m.sink, current: async () => ({}), now: () => NOW });
    await assert.rejects(run(job, { job: 'repl-snap' }, ctxOf(() => (turned ? late : OWNED))), /SP: refused to write: Not fetched.*CPC: refused to write/);
    assert.equal(m.calls.length, 0);
  }
});

test('write refuses stock older than 60 minutes, or with no usable time, forced or not; the fresh brand is still written', async () => {
  const aged = (at: number): BrandInputs => { const i = inputsFor(5); i.inv!.at = at; return i; };
  const MIN = 60_000;
  for (const [at, why] of [[NOW - 61 * MIN, /SP: refused to write: the stock is 61 minutes old/], [0, /no readable time/], [NaN, /no readable time/], [NOW + 30 * MIN, /in the future/]] as const) {
    const w = setup({ n: 5, over: { SP: aged(at) } });
    await assert.rejects(run(w.job, { job: 'repl-snap', args: { force: true } }), why);
    assert.ok(!w.store.has('repl/SP') && !w.store.has('replrows/SP_0') && w.store.has('repl/CPC'));
  }
  const ok = setup({ n: 5, over: { SP: aged(NOW - 59 * MIN) } });
  assert.equal((await run(ok.job)).rows, 10);
  assert.equal(ok.logs[0].brands[0].stockAt, new Date(NOW - 59 * MIN).toISOString());
  assert.equal((await run(setup({ mode: 'dry', n: 5, over: { SP: aged(NOW - 61 * MIN) } }).job)).details.brands[0].rows, 5);     // dry still compares, and says how old
});

test('write: stock that is only too old asks the queue back in 5 minutes and is then written; no other refusal does', async () => {
  const aged = (min: number): BrandInputs => { const i = inputsFor(5); i.inv!.at = min ? NOW - min * 60_000 : 0; return i; };
  const err = (p: Promise<unknown>): Promise<any> => p.then(() => assert.fail('the run should have thrown'), e => e);
  const over: Partial<Record<Brand, BrandInputs | Error>> = { SP: aged(180) };
  const w = setup({ n: 5, over });
  assert.equal((await err(run(w.job))).retryAfterMs, 5 * 60_000);
  assert.ok(!w.store.has('repl/SP') && w.store.has('repl/CPC'));
  over.SP = aged(1);
  assert.equal((await run(w.job)).rows, 10); assert.ok(w.store.has('repl/SP'));

  const store = new Map<string, any>(); await run(setup({ store, n: 100 }).job);
  const paused = ctxOf([...OWNED, { key: 'pause_all', value: true }]);
  for (const [name, e] of [
    ['old, but the other brand really failed', await err(run(setup({ n: 5, over: { SP: aged(180), CPC: new Error('down') } }).job))],
    ['no readable time', await err(run(setup({ n: 5, over: { SP: aged(0) } }).job))],
    ['far fewer rows', await err(run(setup({ store, n: 10 }).job))],
    ['paused', await err(run(setup({ n: 5, over: { SP: aged(180) } }).job, { job: 'repl-snap' }, paused))],
  ] as [string, any][]) assert.equal(e.retryAfterMs, undefined, name);
});

test('write: switches that cannot be read write nothing, but ask the queue back, at the start and just before a brand is written', async () => {
  const err = (p: Promise<unknown>): Promise<any> => p.then(() => assert.fail('the run should have thrown'), e => e);
  const down = () => { throw new Error('controls down'); };
  const first = setup({ n: 5 });
  assert.equal((await err(run(first.job, { job: 'repl-snap' }, ctxOf(down)))).retryAfterMs, 2 * 60_000);
  let looks = 0;
  const later = setup({ n: 5 });
  const e = await err(run(later.job, { job: 'repl-snap' }, ctxOf(() => (++looks > 1 ? down() : OWNED))));
  assert.equal(e.retryAfterMs, 5 * 60_000); assert.match(e.message, /could not be read/);
  assert.ok(!first.store.size && !later.store.size);
});

test('both modes wait for the stock run before the inputs are read', async () => {
  for (const mode of ['dry', 'write'] as const) {
    const order: string[] = [];
    const job = makeReplSnapJob({ mode, sink: memSink().sink, current: async () => ({}), now: () => NOW, inputs: { forBrand: async b => { order.push('read ' + b); return inputsFor(3); } },
      dryStock: { settle: async b => { order.push('settle ' + b); }, origin: () => undefined } });
    await run(job);
    assert.deepEqual(order, ['settle SP', 'read SP', 'settle CPC', 'read CPC'], mode);
  }
});

test('the default time budget fits the longest wait for the stock and two brands at the load limit: both are written', async () => {
  let t = NOW;
  const m = memSink();
  const job = makeReplSnapJob({ mode: 'write', sink: m.sink, current: async () => ({}), now: () => t,
    inputs: { forBrand: async () => { t += LOAD_TIMEOUT_MS; const i = inputsFor(3); i.inv!.at = t; return i; } },
    dryStock: { settle: async b => { if (b === 'SP') t += 4 * 60_000; }, origin: () => undefined } });
  assert.equal((await run(job)).rows, 6);
  assert.ok(m.store.has('repl/SP') && m.store.has('repl/CPC'));
  assert.ok(BUDGET_MS < 15 * 60_000, 'the durable queue gives a task up after 15 minutes');
});

/* ---------------- the dry report ---------------- */

test('dry: the gap between the stock used and the live snapshot, and comparable only for a dry stock run less than 20 minutes apart', async () => {
  const iso = (min: number) => new Date(NOW + min * 60_000).toISOString();
  const dry = async (origin: { source: 'dry-run' | 'table'; at: string | null } | undefined, live: CurrentSnapshots[Brand], current?: ReplSnapDeps['current']) => {
    const job = makeReplSnapJob({ mode: 'dry', inputs: provider(3), now: () => NOW, current: current ?? (async () => ({ SP: live })), dryStock: { settle: async () => {}, origin: () => origin } });
    const b = (await run(job, { job: 'repl-snap', brand: 'SP' })).details.brands[0];
    return [b.ageGapMin, b.comparable];
  };
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(0) }, { rows: [], at: iso(-19) }), [19, true]);
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(-19) }, { rows: [], at: iso(0) }), [19, true]);     // either may be the newer one
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(0) }, { rows: [], at: iso(-20) }), [20, false]);
  assert.deepEqual(await dry({ source: 'table', at: iso(0) }, { rows: [], at: iso(0) }), [0, false]);
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(0) }, { rows: [] }), [null, false]);                // a live snapshot without a time
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(0) }, null), [null, false]);
  assert.deepEqual(await dry(undefined, { rows: [], at: iso(0) }), [null, false]);
  assert.deepEqual(await dry({ source: 'dry-run', at: iso(0) }, null, async () => { throw new Error('down'); }), [null, false]);
});

test('dry: the decision fields are always counted, and the header lists are compared (catalogSkus as a set, recCols for equality)', async () => {
  const store = new Map<string, any>();
  await run(setup({ store, n: 5 }).job);
  const clean = (await run(setup({ mode: 'dry', store, n: 5 }).job)).details.brands[0];
  assert.deepEqual(clean.compare.decisions, { stopped: 0, airExcluded: 0, airReq: 0, seaReq: 0, decision: 0 });
  assert.deepEqual(clean.header, { catalogSkus: { newCount: 2, storedCount: 2, onlyNewCount: 0, onlyStoredCount: 0, onlyNew: [], onlyStored: [] }, recCols: { equal: true } });
  store.get('repl/SP').catalogSkus = ['S2', 'OLD', 'S1']; store.get('repl/SP').recCols = ["Jan '27 Rec."];
  store.get('replrows/SP_0').r[1].stopped = true;
  const d = (await run(setup({ mode: 'dry', store, n: 5 }).job)).details.brands[0];
  assert.equal(d.compare.decisions.stopped, 1);
  assert.deepEqual([d.header.catalogSkus.onlyNewCount, d.header.catalogSkus.onlyStored], [0, ['OLD']]);
  assert.deepEqual(d.header.recCols, { equal: false, new: [], stored: ["Jan '27 Rec."] });
});

test('diffRows: every differing field is counted, not only the 15 most frequent', () => {
  const many = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['f' + i, 1]));
  const next = [{ sku: 'A', ...many, decision: 'Air' }, { sku: 'B', ...many, decision: 'OK' }], stored = [{ sku: 'A', decision: 'Sea' }, { sku: 'B', decision: 'OK' }];
  const d = diffRows(next, stored);
  assert.equal(Object.keys(d.byField).length, 17); assert.equal(d.byField.decision, 1);
  assert.equal(d.decisions.decision, 1);
});

/* A year ago, two orders an hour apart: one lies in "the 30 days that ended a year ago" when the window ends now, the other one only when it
   ends at the moment Apps Script built its history, 6 hours before. */
const HOUR = 3600_000, YEAR = 365 * 24 * HOUR, D30 = 30 * 24 * HOUR;
const histInputs = (): BrandInputs => {
  const o = (id: string, ms: number, units: number) => [id, new Date(ms).toISOString(), new Date(ms).toISOString().slice(0, 10), 'S0', 'A', units, 1, 'Shipped', 'Amazon.com', ''];
  const all = [o('edge-old', NOW - YEAR - D30 - 3 * HOUR, 5), o('edge-new', NOW - YEAR - 3 * HOUR, 7), o('recent', NOW - 40 * HOUR, 1), o('late', NOW - HOUR, 2)];
  const by = new Map<string, unknown[][]>();
  for (const r of all) { const ym = String(r[2]).slice(0, 7); by.set(ym, [...(by.get(ym) || []), r]); }
  return { ...inputsFor(1), orders: { at: NOW, months: [...by.keys()], read: async ym => by.get(ym) || [] } };
};
const liveDiag = { builtAt: new Date(NOW - 6 * HOUR).toISOString(), histEnd: new Date(NOW - 40 * HOUR).toISOString() };

test('dry: the year history is built as of the live snapshot\'s own, so its age alone makes no difference; write never does that', async () => {
  const { rows } = await buildBrandSnapshot('SP', histInputs(), NOW, { at: NOW - 6 * HOUR, until: NOW - 40 * HOUR });          // what Apps Script holds
  const report = async (histDiag: unknown) => (await run(setup({ mode: 'dry', over: { SP: histInputs() }, current: async () => ({ SP: { rows: JSON.parse(JSON.stringify(rows)), histDiag } }) }).job, { job: 'repl-snap', brand: 'SP' })).details.brands[0];
  const fair = await report(liveDiag);
  assert.deepEqual([fair.compare.same, fair.compare.byField, fair.histAsOf], [1, {}, liveDiag.builtAt]);
  assert.equal(fair.ordersTo, new Date(NOW - HOUR).toISOString());
  for (const bad of [undefined, null, 'x', {}, { ...liveDiag, builtAt: 'soon' }, { ...liveDiag, histEnd: '' }, { ...liveDiag, builtAt: new Date(NOW + HOUR).toISOString() }, { ...liveDiag, builtAt: new Date(NOW - 25 * HOUR).toISOString() }]) {
    const b = await report(bad);
    assert.equal(b.histAsOf, undefined);
    assert.equal(b.compare.byField.lyw30, 1);
    assert.deepEqual(b.compare.examples.lyw30, [{ sku: 'S0', new: '7', stored: '5' }]);
  }
  const m = memSink();
  await run(makeReplSnapJob({ mode: 'write', inputs: provider(1, { SP: histInputs() }), sink: m.sink, now: () => NOW, current: async () => ({ SP: { rows, histDiag: liveDiag } }) }), { job: 'repl-snap', brand: 'SP' });
  assert.equal(m.store.get('replrows/SP_0').r[0].lyw30, 7);
});

test('diffRows: both values per field, and worked-out figures split by the inputs that differ on the same row', () => {
  const base = { last90: 90, warehouse: 10, avgSale: 1, seaQty: 90, subcat: 'Quilt', airExcluded: true, airReq: 0 };
  const mk = (over: Record<string, object>) => Object.entries(over).map(([sku, o]) => ({ sku, ...base, ...o }));
  const next = mk({ SALES: { last90: 91, seaQty: 91 }, BOTH: { last90: 91, warehouse: 9, seaQty: 91 }, TEXT: { subcat: 'Comforters', airExcluded: false, airReq: 5 }, RULE: { avgSale: 2, subcat: 'Comforters' }, SAME: {}, ONLYIN: { last90: 91 } });
  const d = diffRows(next, mk(Object.fromEntries(next.map(r => [r.sku, {}]))));
  assert.deepEqual(d.results, { rows: 4, by: { sales: 1, 'sales+stock': 1, subcat: 1 }, noInput: 1, noInputSamples: [{ sku: 'RULE', fields: { avgSale: ['2', '1'] } }] });
  assert.deepEqual(d.examples.last90, ['SALES', 'BOTH', 'ONLYIN'].map(sku => ({ sku, new: '91', stored: '90' })));
  assert.deepEqual(d.examples.subcat, [{ sku: 'TEXT', new: 'Comforters', stored: 'Quilt' }]);                       // one is enough for a text
  // lyw30 / lyw90 are only shown, no figure comes from them: a wrong average beside them still points at the rules; lym moves with the year's orders
  const hist = diffRows([{ sku: 'LYW', avgSale: 2, lyw30: 7, lyw90: 9 }, { sku: 'LYM', avgSale: 2, lym: [1] }], [{ sku: 'LYW', avgSale: 1, lyw30: 5, lyw90: 8 }, { sku: 'LYM', avgSale: 1, lym: [2] }]);
  assert.deepEqual(hist.results, { rows: 2, by: { history: 1 }, noInput: 1, noInputSamples: [{ sku: 'LYW', fields: { avgSale: ['2', '1'] } }] });
  const long = diffRows([{ sku: 'L', image: 'x'.repeat(500), last7: 1 }], [{ sku: 'L' }]);
  assert.equal(long.examples.image[0].new.length, 101); assert.equal(long.examples.last7[0].stored, '(none)');
  const many = Array.from({ length: 9 }, (_, i) => ({ sku: 'M' + i, avgSale: 1 }));
  const m = diffRows(many, many.map(r => ({ ...r, avgSale: 2 })));
  assert.deepEqual([m.examples.avgSale.length, m.results.noInput, m.results.noInputSamples.length], [3, 9, 5]);
});

test('currentFromFeed: "no snapshot" is an answer, any other failure is passed on; nothing secret in the logs', async () => {
  assert.deepEqual(await currentFromFeed(async () => { throw new Error('There is no replenishment snapshot for either brand.'); })(), { SP: null, CPC: null });
  await assert.rejects(currentFromFeed(async () => { throw new Error('repl/SP_1 is missing'); })(), /missing/);
  const w = setup({ n: 5 });
  await run(w.job);
  assert.ok(!JSON.stringify(w.logs).includes(KEY));
});
