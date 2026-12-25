/* The Replenishment saves on the page's own places (src/erp/actions/replen-saves.ts), on a made-up database: what is written and where, who may,
 * what is refused, that a repeat writes nothing twice, and that every one of them can be tried without saving (dry-run.ts).
 *   node --test test/replen-saves.test.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replenNotes, replenProjection, replenPo, replenPoRecord, RS_MAX_KEYS, RS_KEEP_KEYS } from '../src/erp/actions/replen-saves.ts';
import { DryRun } from '../src/erp/dry-run.ts';

const ME = 'made.up@example.test', NOW = Date.parse('2026-12-25T06:00:00Z'), RID = 'request-0001';
const DOCS = () => ({
  'repl/prodstatus': { statusOverride: { 'AAA-1': 'Listed' }, hidden: { 'OLD-1': 1 }, projOverride: { 'OLD-9|2026-12': 7, 'AAA-1|2026-12': 3 } },
  'repl/projoverride': { map: { 'AAA-1|2026-12': 10, 'BBB-2|2026-12': 0, 'AAA-1|2027-01': 5 }, by: ME },
}) as Record<string, any>;

/** core.fs_get and core.rt_save on fs/ places, as the database does them: all of a transaction or nothing. */
function db(start = DOCS()) {
  const D = { docs: start, saves: [] as any[][], sent: [] as string[], fail: '', tx: null as any };
  D.tx = async (work: any) => {
    const next = structuredClone(D.docs), saves: any[][] = [];
    const out = await work({ query: async (text: string, a: any[]) => {
      D.sent.push(text);
      if (/^select core\.fs_get\(/.test(text)) { const d = next[a[0] + '/' + a[1]] ?? null; return [{ v: structuredClone(/-> 'requestKey'/.test(text) ? d?.requestKey ?? null : d) }]; }
      if (/pg_advisory_xact_lock|set_config/.test(text)) return [{}];
      if (/^select core\.rt_save\(/.test(text)) {
        if (D.fail) throw new Error(D.fail);
        const list = JSON.parse(a[0]); saves.push(list);
        if (list.length > 2000) throw new Error('rt_save: at most 2,000 changes at once');   // rt_rights.sql
        for (const c of list) {
          const [fs, coll, id, ...rest] = c.p.split('/'); assert.equal(fs, 'fs');
          const doc = coll + '/' + id;
          if (!rest.length) { if (c.v == null) delete next[doc]; else next[doc] = c.v; continue; }
          let n = (next[doc] ??= {}); const last = rest.pop();
          for (const k of rest) n = (n[k] ??= {});
          if (c.v == null) delete n[last]; else n[last] = c.v;
        }
        return [{}];
      }
      throw new Error('unexpected ' + text);
    } });
    D.docs = next; D.saves.push(...saves);
    return out;
  };
  return D;
}
const deps = (D: any, perms: any = { admin: true }) => ({ tx: D.tx, perms: async () => perms, now: () => NOW });
const refused = (p: Promise<any>, re: RegExp) => assert.rejects(p, (e: any) => re.test(e.message) || assert.fail('another reason: ' + e.message));
/** What was written, without the mark of the request itself (tested on its own). */
const places = (D: any) => D.saves.flat().filter((c: any) => !c.p.endsWith('/requestKey')).map((c: any) => [c.k, c.p, c.v]);

test('status: set and back to Auto, on the page\'s own place, nobody else\'s touched', async () => {
  const D = db();
  await replenNotes(ME, { requestId: RID, op: 'status', sku: 'BBB-2', value: 'Discontinue' }, deps(D));
  assert.deepEqual(places(D), [['patch', 'fs/repl/prodstatus/statusOverride/BBB-2', 'Discontinue']]);
  await replenNotes(ME, { requestId: RID + 'b', op: 'status', sku: 'AAA-1', value: '' }, deps(D));
  assert.deepEqual(D.docs['repl/prodstatus'].statusOverride, { 'BBB-2': 'Discontinue' });
  assert.deepEqual(D.docs['repl/prodstatus'].hidden, { 'OLD-1': 1 });
});

test('hidden: several hidden and one shown again, in one save', async () => {
  const D = db();
  await replenNotes(ME, { requestId: RID, op: 'hidden', map: { 'NEW-1': 1, 'NEW-2': 1, 'OLD-1': null } }, deps(D));
  assert.equal(D.saves.length, 1);
  assert.deepEqual(D.docs['repl/prodstatus'].hidden, { 'NEW-1': 1, 'NEW-2': 1 });
});

test('projection: a cell, 0, blank, and a whole month; who and when beside it', async () => {
  const D = db();
  await replenProjection(ME, { requestId: RID, op: 'cells', map: { 'BBB-2|2027-01': 120, 'CCC-3|2027-01': 0, 'AAA-1|2027-01': null } }, deps(D));
  assert.deepEqual(D.docs['repl/projoverride'].map, { 'AAA-1|2026-12': 10, 'BBB-2|2026-12': 0, 'BBB-2|2027-01': 120, 'CCC-3|2027-01': 0 });
  assert.equal(D.docs['repl/projoverride'].by, ME);
  assert.equal(D.docs['repl/projoverride'].at, '2026-12-25T06:00:00.000Z');
});

test('clear a month: only the numbers that were named; one somebody typed meanwhile stays', async () => {
  const D = db(); D.docs['repl/projoverride'].map['NEW-7|2026-12'] = 44;
  const a = await replenProjection(ME, { requestId: RID, op: 'cells', map: { 'AAA-1|2026-12': null, 'BBB-2|2026-12': null, 'OLD-9|2026-12': null } }, deps(D));
  assert.equal(a.n, 3);
  assert.deepEqual(D.docs['repl/projoverride'].map, { 'AAA-1|2027-01': 5, 'NEW-7|2026-12': 44 });
  await refused(replenProjection(ME, { requestId: RID + 'b', op: 'clear', month: '2026-12' }, deps(D)), /Only typed projections/);   // "the month" alone cannot say which
});

test('more than the database takes in one call: several calls in the one transaction, all or nothing', async () => {
  const many = (v: any, end = '') => Object.fromEntries(Array.from({ length: 2500 }, (_, i) => ['S-' + i + end, v]));
  const D = db(); await replenProjection(ME, { requestId: RID, op: 'cells', map: many(7, '|2026-12') }, deps(D));
  assert.equal(Object.keys(D.docs['repl/projoverride'].map).length, 2503); assert.ok(D.saves.length > 1);
  await replenProjection(ME, { requestId: RID + 'b', op: 'cells', map: many(null, '|2026-12') }, deps(D)); assert.equal(Object.keys(D.docs['repl/projoverride'].map).length, 3);
  await replenNotes(ME, { requestId: RID, op: 'hidden', map: many(1) }, deps(D)); assert.equal(Object.keys(D.docs['repl/prodstatus'].hidden).length, 2501);
  const E = db(), was = JSON.stringify(E.docs), real = E.tx; let calls = 0;
  E.tx = (work: any) => real((sql: any) => work({ query: (t: string, a: any) => { if (/rt_save/.test(t) && ++calls === 2) throw new Error('lost halfway'); return sql.query(t, a); } }));
  await refused(replenNotes(ME, { requestId: RID, op: 'hidden', map: many(1) }, deps(E)), /lost halfway/); assert.equal(JSON.stringify(E.docs), was);
});

test('a late repeat of a request never lays its old value over a newer one', async () => {
  const D = db(), d = deps(D), first = { requestId: RID, op: 'status', sku: 'AAA-1', value: 'Discontinue' };
  await replenNotes(ME, first, d); await replenNotes(ME, { ...first, requestId: RID + 'b', value: 'Listed' }, d);
  const n = D.saves.length, again = await replenNotes(ME, first, d);
  assert.deepEqual([again.ok, again.repeat, again.n, D.saves.length], [true, true, 0, n]); assert.equal(D.docs['repl/prodstatus'].statusOverride['AAA-1'], 'Listed');
  await replenNotes('other@example.test', first, d); assert.equal(D.docs['repl/prodstatus'].statusOverride['AAA-1'], 'Discontinue');   // another person's request is another one
  const clear = { requestId: RID, op: 'cells', map: { 'AAA-1|2026-12': null } };
  await replenProjection(ME, clear, d); await replenProjection(ME, { ...clear, requestId: RID + 'b', map: { 'AAA-1|2026-12': 12 } }, d);
  assert.equal((await replenProjection(ME, clear, d)).repeat, true); assert.equal(D.docs['repl/projoverride'].map['AAA-1|2026-12'], 12);
  for (let i = 0; i < RS_KEEP_KEYS + 5; i++) await replenNotes(ME, { ...first, requestId: 'request-many-' + i }, d);
  assert.equal(D.docs['repl/prodstatus'].requestKey.length, RS_KEEP_KEYS);
});

test('may type projections but not read them: the save goes through, and nothing is read', async () => {
  const D = db(); await replenProjection(ME, { requestId: RID, op: 'cells', map: { 'AAA-1|2026-12': 1 } }, deps(D, { replProj: true }));
  assert.equal(D.docs['repl/projoverride'].map['AAA-1|2026-12'], 1); assert.ok(!D.sent.some(t => /fs_get/.test(t)));
});

const PO = () => ({ brand: 'SP', supplier: ' Made Up Mill ', mode: 'sea', orderDate: '2026-12-25', eta: '2027-02-01', priority: 'high', status: 'draft', note: ' ' + 'n'.repeat(600),
  lines: [{ sku: 'AAA-1', subcat: 'c'.repeat(50), color: 'Olive', size: '60x90', airQty: 5, seaQty: 20, qty: 999, note: '3 already in India' }, { sku: 'BBB-2', qty: 12 }] });

test('a new purchase order: the page\'s cuts and sums; a repeat finds it', async () => {
  const D = db(), a = await replenPo(ME, { requestId: RID, op: 'add', po: PO() }, deps(D));
  const r = D.docs['po/' + a.id];
  assert.equal(r.supplier, 'Made Up Mill'); assert.equal(r.note.length, 500); assert.deepEqual(r.followups, []); assert.equal(r.by, ME);
  assert.deepEqual(r.lines, [{ sku: 'AAA-1', subcat: 'c'.repeat(40), color: 'Olive', size: '60x90', airQty: 5, seaQty: 20, qty: 25 }, { sku: 'BBB-2', subcat: '', color: '', size: '', airQty: 0, seaQty: 0, qty: 12 }]);
  const b = await replenPo(ME, { requestId: RID, op: 'add', po: PO() }, deps(D));
  assert.deepEqual([b.id, b.repeat, D.saves.length], [a.id, true, 1]);
  const c = await replenPo(ME, { requestId: RID + 'x', op: 'add', po: PO() }, deps(D));
  assert.notEqual(c.id, a.id); assert.equal(D.saves.length, 2);
});

test('what cannot be saved is refused in plain words, and nothing is written', async () => {
  const D = db(), d = deps(D), n = (x: any) => replenNotes(ME, { requestId: RID, ...x }, d), j = (x: any) => replenProjection(ME, { requestId: RID, ...x }, d);
  await refused(replenNotes(ME, null, d), /Nothing was sent/); await refused(replenNotes(ME, { op: 'status' }, d), /requestId/);
  await refused(n({ op: 'other' }), /status or hidden/); await refused(n({ op: 'status', sku: 'A/1', value: 'Listed' }), /not a SKU/); await refused(n({ op: 'status', sku: 'aaa', value: 'Listed' }), /not a SKU/);
  await refused(n({ op: 'status', sku: 'AAA-1', value: 'Sold' }), /not a status/); await refused(n({ op: 'hidden', map: {} }), /nothing to save/);
  await refused(n({ op: 'hidden', map: { 'AAA-1': 2 } }), /either hidden/); await refused(n({ op: 'hidden', map: Object.fromEntries(Array.from({ length: RS_MAX_KEYS + 1 }, (_, i) => ['S' + i, 1])) }), /Too many/);
  await refused(j({ op: 'cells', map: { 'AAA-1|2026-13': 1 } }), /not a month/); await refused(j({ op: 'cells', map: { 'AAA-1': 1 } }), /not a SKU/); await refused(j({ op: 'cells', map: { 'AAA-1|2026-12': 1.5 } }), /whole number/);
  await refused(j({ op: 'cells', map: { 'AAA-1|2026-12': -1 } }), /whole number/); await refused(j({ op: 'other' }), /Only typed projections/);
  for (const [bad, re] of [[{ supplier: ' ' }, /supplier/], [{ lines: [] }, /at least one line/], [{ brand: 'X' }, /brand/], [{ status: '' }, /status/], [{ eta: '2026-12-01' }, /before the Order date/], [{ eta: '2026-02-30' }, /not a date/],
    [{ lines: [{ sku: 'A', airQty: 1.5 }] }, /whole pieces/], [{ lines: [{ sku: 'A', airQty: -1, seaQty: 3 }] }, /above 0/], [{ lines: [{ sku: 'A' }] }, /above 0/], [{ lines: [{ sku: '', qty: 1 }] }, /put in the SKU/]] as [any, RegExp][])
    assert.throws(() => replenPoRecord({ ...PO(), ...bad }), re);
  await refused(replenPo(ME, { requestId: RID, op: 'delete' }, d), /Only a new/);
  assert.equal(D.saves.length, 0); assert.equal(D.sent.length, 0);
});

test('who may: the database\'s own rules for these places', async () => {
  const S = { requestId: RID, op: 'status', sku: 'AAA-1', value: 'Listed' }, C = { requestId: RID, op: 'cells', map: { 'AAA-1|2026-12': 1 } }, A = { requestId: RID, op: 'add', po: PO() };
  const may = async (f: any, x: any, p: any) => { try { await f(ME, x, deps(db(), p)); return true; } catch (e: any) { assert.match(e.message, /Ask an admin/); return false; } };
  const old = { repl: true, replTabs: [] }, desk = { repl: true, replTabs: ['repl'] }, shop = { repl: true, replTabs: ['shop', 'shopret'] }, floor = { repl: true, replTabs: ['pcut'] };
  const all = async (p: any) => [await may(replenNotes, S, p), await may(replenProjection, C, p), await may(replenPo, A, p)];
  assert.deepEqual(await all({ admin: true }), [true, true, true]);
  assert.deepEqual(await all(old), [true, false, true]); assert.deepEqual(await all(desk), [true, false, true]);
  assert.deepEqual(await all({ ...desk, replProj: true }), [true, true, true]);
  assert.deepEqual(await all(shop), [false, false, false]); assert.deepEqual(await all(floor), [true, false, false]);
  assert.deepEqual(await all({}), [false, false, false]); assert.deepEqual(await all(null), [false, false, false]); assert.deepEqual(await all({ admin: true, vendor: true }), [false, false, false]);
});

test('all or nothing: a save the database refuses leaves everything as it was', async () => {
  const D = db(), was = JSON.stringify(D.docs); D.fail = 'permission denied';
  await refused(replenProjection(ME, { requestId: RID, op: 'cells', map: { 'AAA-1|2026-12': 1 } }, deps(D)), /permission denied/);
  await refused(replenPo(ME, { requestId: RID, op: 'add', po: PO() }, deps(D)), /permission denied/);
  assert.equal(JSON.stringify(D.docs), was);
});

test('every one can be tried without saving: the same places, nothing sent to the database', async () => {
  for (const [f, x] of [[replenNotes, { op: 'status', sku: 'AAA-1', value: '' }], [replenNotes, { op: 'hidden', map: { 'N-1': 1 } }], [replenProjection, { op: 'cells', map: { 'AAA-1|2026-12': 4 } }],
    [replenProjection, { op: 'cells', map: { 'AAA-1|2026-12': null, 'BBB-2|2026-12': null } }], [replenPo, { op: 'add', po: PO() }]] as [any, any][]) {
    const real = db(), D = db(), was = JSON.stringify(D.docs), dry = new DryRun(D.tx);
    await f(ME, { requestId: RID, ...x }, deps(real));
    await f(ME, { requestId: RID, ...x }, { ...deps(D), tx: dry.tx });
    assert.equal(dry.done, true);
    assert.deepEqual(dry.changes.filter(c => !c.p.endsWith('/requestKey')).map(c => [c.p, c.v]), places(real).map(([, p, v]: any) => [p, v]));
    assert.equal(JSON.stringify(D.docs), was); assert.ok(!D.sent.some(t => /rt_save|rt_cas/.test(t)));
  }
});
