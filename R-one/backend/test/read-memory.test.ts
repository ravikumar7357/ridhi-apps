/* What the screen reads keep between two questions (24 Dec, tools/read-memory.mjs): a new page for every refresh, so the copies of the last one
 * can go; and the PPC board keeps its lots without the page's own order lines, with the same answers. Made-up rows only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PpcBoardService, keepLot, ppcSelect, slimLot } from '../src/erp/reads/ppc.ts';
import { FlowReadService } from '../src/erp/reads/flow.ts';

const NOW = Date.parse('2026-12-24T06:00:00Z');
const stg = (at: string) => Object.fromEntries(['plan', 'rfd', 'prn', 'cut', 'iss', 'kar', 'qc', 'alt', 'rdy', 'ship'].map(k => [k, { w: k === at ? 5 : 0, m: 0, na: false, done: false }]));
/** A lot as the page's p1Board makes it: with its order lines, which hang on the page's lists. */
const lot = (i: number, more: object = {}) => ({ gk: 'L' + i, lot: { id: 'L' + i, no: i, mon: 'Dec', month: '2026-12', end: 'GR', plan: {} }, sku: 'MU000' + i, what: 'Runner', ordered: 5, notPlanned: 0, isNew: false, orders: new Set(['AMZ-1']),
  lines: [{ r: { big: 1 }, s: {} }, { r: { big: 2 }, s: {} }], wl: [{}], ln: [{ x: {} }], holds: [{ who: 'Person 1' }], stg: stg(i % 2 ? 'cut' : 'qc'), D: { cut: { days: i, who: [] } }, at: 'cut', due: '2026-12-2' + i, over: i === 1 ? 3 : 0, stuck: i,
  chans: ['Amazon'], printers: ['Printer A'], kars: ['Person 1'], find: `MU000${i} RUNNER AMZ-1 PERSON 1`, ...more });

const page = (board: () => any[]) => ({ set() {}, get: () => undefined, list: () => [], has: (f: string) => f === 'p1Board' || f === 'p1DoneRead', call: (f: string) => (f === 'p1Board' ? board() : []) }) as any;
const cache = (failed: string[] = []) => ({ refresh: async () => failed, data: {}, complete: true }) as any;

test('a kept lot has nothing of the page left on it, and the board answers the same from it', () => {
  const all = [lot(1), lot(2), lot(3, { lot: null }), lot(4, { lines: undefined })], kept = all.map(keepLot);
  for (const k of kept) for (const f of ['wl', 'ln', 'holds']) assert.equal(f in k, false, f);
  assert.deepEqual(kept.map(k => k.lines.length), [2, 2, 2, 0]);
  const base = { q: '', ch: '', prn: '', kar: '', due: '', tab: '', stage: '', offset: 0, limit: 600 };
  for (const more of [{}, { q: 'PERSON 1' }, { kar: 'Person 1' }, { prn: 'Printer A' }, { ch: 'Etsy' }, { tab: 'late' }, { tab: 'stuck' }, { stage: 'cut' }, { due: 'over' }, { due: 'week' }]) {
    const a = ppcSelect(all, [], { ...base, ...more }, NOW), b = ppcSelect(kept, [], { ...base, ...more }, NOW);
    assert.deepEqual({ ...b, rows: b.rows.map(slimLot) }, { ...a, rows: a.rows.map(slimLot) }, JSON.stringify(more));
  }
});

test('the PPC board: a new page for each refresh, none between, and the last good lots when a refresh fails', async () => {
  let loads = 0, now = NOW, bad = false;
  const s = new PpcBoardService({ cache: cache(), page: () => ({ path: 'made-up' }), now: () => now, load: () => { loads++; return page(() => { if (bad) throw new Error('made to fail'); return [lot(1), lot(2)]; }); } });
  const first: any = await s.query({});
  assert.equal(first.total, 2); assert.equal(first.rows[0].lines, 2);
  await s.query({ tab: 'late' });
  assert.equal(loads, 1, 'fresh enough: no new page');
  now += 60_000; bad = true;
  const again: any = await s.query({});
  assert.equal(loads, 2);
  assert.deepEqual(again.rows, first.rows); assert.match(again.stale, /made to fail/);
});

test('the production flow: a new page for each refresh, and a page that cannot be loaded leaves the last one at work', async () => {
  let loads = 0, now = NOW, gone = false;
  const flow = () => ({ set() {}, get: () => undefined, list: () => [], has: () => false, call: (f: string) => (f === 'flowRows' ? [{ r: { orderNo: 'AMZ-1', sku: 'MU0001' }, s: {}, recent: true }] : f === 'flowInView' || f === 'flowFiltPass') }) as any;
  const s = new FlowReadService({ cache: cache(), page: () => ({ path: 'made-up' }), now: () => now, load: () => { loads++; if (gone) throw new Error('no page'); return flow(); } });
  assert.equal(((await s.query({})) as any).total, 1);
  now += 60_000; gone = true;
  const r: any = await s.query({});
  assert.equal(loads, 2); assert.equal(r.ok, true); assert.equal(r.total, 1); assert.match(r.stale, /no page/);
});
