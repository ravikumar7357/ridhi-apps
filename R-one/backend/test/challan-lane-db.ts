/* A small made-up database for the challan lane's tests: one transaction at a time, kept or thrown away whole. Not a test itself. */
import assert from 'node:assert/strict';
import { DryRun } from '../src/erp/dry-run.ts';

const clone = (v: any) => JSON.parse(JSON.stringify(v ?? null));
const at = (o: any, p: string) => p.split('/').reduce((x: any, k) => (x == null ? undefined : x[k]), o) ?? null;
const put = (o: any, p: string, v: any) => {
  const ks = p.split('/'), last = ks.pop()!; let x = o;
  for (const k of ks) x = x[k] ??= {};
  if (v === null || v === undefined) delete x[last]; else x[last] = v;
};
const canon = (v: any): string => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => k + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v ?? null));

export const NOW = Date.parse('2026-11-30T06:00:00Z'), TODAY = '2026-11-30';
export const PEOPLE: Record<string, any> = {
  'boss@x.com': { admin: true, tabs: [] }, 'demand@x.com': { tabs: ['fldem'] }, 'fabric@x.com': { tabs: ['flchl'] }, 'accounts@x.com': { tabs: ['gdpoappr'] },
  'printers@x.com': { tabs: ['flprn'] }, 'nobody@x.com': { tabs: ['qc'] }, 'vendor@x.com': { admin: true, vendor: 'P1', tabs: ['fldem', 'flchl', 'flprn', 'gdpoappr'] },
};

/** o.race: what somebody else saves just before this action's first compare-and-set. o.breakSave: rt_save fails. o.counter: the last number given. */
export function laneDb(start: object, o: { race?: (tree: any) => void; breakSave?: boolean; counter?: number } = {}) {
  let tree = clone(start), counter = o.counter ?? 0, raced = false;
  const writes: string[] = [];
  const db = {
    get tree() { return tree; }, writes, get: (p: string) => clone(at(tree, p)),
    tx: async (work: (sql: any) => Promise<any>, email: string) => {
      assert.ok(email in PEOPLE, 'every transaction runs as the signed-in person');
      const mine = clone(tree), done: string[] = [];
      const out = await work({ query: async (q: string, a: any[] = []) => {
        if (/pg_advisory_xact_lock|set_config/.test(q)) return [{}];
        if (/rt_get/.test(q)) {
          const v = at(mine, a[0]);
          return [{ v: clone(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]: any) => r && r[a[1]] === JSON.parse(a[2]))) : v) }];
        }
        if (/next_no/.test(q)) return [{ n: ++counter }];
        if (/rt_cas/.test(q)) {
          if (o.race && !raced) { raced = true; o.race(mine); o.race(tree); }
          if (canon(at(mine, a[0])) !== canon(JSON.parse(a[1]))) return [{ r: 'changed' }];
          put(mine, a[0], JSON.parse(a[2])); done.push(a[0]); return [{ r: '' }];
        }
        if (/rt_save/.test(q)) {
          if (o.breakSave) throw new Error('the database went away');
          for (const c of JSON.parse(a[0])) { put(mine, c.p, c.v); done.push(c.p); }
          return [{}];
        }
        throw new Error('unexpected ' + q);
      } });
      tree = mine; writes.push(...done);      // a throw above = nothing kept
      return out;
    },
  };
  return db;
}
export const deps = (db: any) => ({ tx: db.tx, now: () => NOW, perms: async (e: string) => PEOPLE[e] ?? null });

/** The action tried through the real dry-run.ts must list exactly the places the real run writes, and leave the data alone. */
export async function sameWhenTried(action: any, email: string, input: object, start: object, o: object = {}) {
  const real = laneDb(start, o); await action(email, input, deps(real));
  const kept = laneDb(start, o), before = canon(kept.tree), dry = new DryRun(kept.tx as any, () => NOW);
  await action(email, input, { ...deps(kept), tx: dry.tx });
  assert.deepEqual(dry.changes.map(c => c.p).sort(), [...real.writes].sort());
  for (const c of dry.changes) assert.equal(canon(c.v), canon(at(real.tree, c.p)), c.p);
  assert.equal(canon(kept.tree), before);
}
