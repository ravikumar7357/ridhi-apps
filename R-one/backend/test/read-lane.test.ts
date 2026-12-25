import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { getHeapStatistics } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { LaneBusy, ReadLane, LANE_DEFAULTS, cleanUpNow, nearlyFull } from '../src/lib/read-lane.ts';
import { Copies } from '../src/lib/copies.ts';
import { startServer } from '../src/lib/http-server.ts';
import { RegistersCache, REFRESH_MS } from '../src/erp/registers-cache.ts';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** wait for something to be so, not for a time: a slow machine must not fail a test */
const until = async (is: () => boolean) => { const end = Date.now() + 10_000; while (!is()) { if (Date.now() > end) throw new Error('it never came to that'); await wait(2); } };
/** a piece of work that ends when told to */
const gate = () => { let open!: (v?: unknown) => void, fail!: (e: Error) => void; const p = new Promise<any>((a, b) => { open = a; fail = b; }); return { p, open, fail }; };

/* ---- the line itself ---- */
test('one read at a time, in the order they came', async () => {
  const lane = new ReadLane(), said: string[] = [];
  let now = 0, most = 0;
  const job = (n: string) => lane.run(n, 'p' + n, async () => { now++; most = Math.max(most, now); said.push(n); await wait(5); now--; return n; });
  assert.deepEqual(await Promise.all(['1', '2', '3', '4', '5', '6'].map(job)), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(said, ['1', '2', '3', '4', '5', '6']);
  assert.equal(most, 1);
});

test('a read that fails (or throws at once) says its own error and the next one goes', async () => {
  const lane = new ReadLane();
  const a = lane.run('a', 'x', async () => { throw new Error('broken a'); });
  const b = lane.run('b', 'y', (() => { throw new Error('broken b'); }) as any);
  const c = lane.run('c', 'z', async () => 'fine');
  await assert.rejects(a, /broken a/); await assert.rejects(b, /broken b/);
  assert.equal(await c, 'fine');
});

test('the line is short: full, or too many of one person, is "busy" at once and is never worked out', async () => {
  const lane = new ReadLane({ maxWaiting: 2, maxPerPerson: 2 }), g = gate();
  let ran = 0, on = false;
  const first = lane.run('1', 'a', () => { on = true; return g.p; }); await until(() => on);   // working
  const second = lane.run('2', 'a', async () => { ran++; });          // a waits
  await assert.rejects(lane.run('3', 'a', async () => { ran += 100; }), LaneBusy);   // a's third
  const third = lane.run('4', 'b', async () => { ran++; });
  await assert.rejects(lane.run('5', 'c', async () => { ran += 100; }), LaneBusy);   // two wait already
  g.open(); await Promise.all([first, second, third]);
  assert.equal(ran, 2);
  assert.equal(await lane.run('6', 'a', async () => 'again'), 'again');              // free again afterwards
});

test('waiting too long is "busy", and that read is never started', async () => {
  const lane = new ReadLane({ maxWaitMs: 400 }), g = gate();
  let ran = false, on = false;
  const first = lane.run('1', 'a', () => { on = true; return g.p; }); await until(() => on);
  await assert.rejects(lane.run('2', 'b', async () => { ran = true; }), LaneBusy);
  g.open('done'); assert.equal(await first, 'done');
  await wait(5); assert.equal(ran, false); assert.equal(lane.waiting, 0);
});

test('a read that takes longer than the waiting limit is not cut off: the limit is for waiting only', async () => {
  const lane = new ReadLane({ maxWaitMs: 400 });
  assert.equal(await lane.run('1', 'a', async () => { await wait(700); return 'slow'; }), 'slow');
});

test('somebody who has gone is skipped', async () => {
  const lane = new ReadLane(), g = gate();
  let left = false, ran = false;
  const first = lane.run('1', 'a', () => g.p); await wait(5);
  const second = lane.run('2', 'b', async () => { ran = true; }, () => left);
  const third = lane.run('3', 'c', async () => 'third');
  left = true; g.open(); await first;
  await assert.rejects(second, LaneBusy);
  assert.equal(await third, 'third'); assert.equal(ran, false);
});

test('those who have gone take no place: their page asked again is let in', async () => {
  const lane = new ReadLane({ maxPerPerson: 2 }), g = gate(); let on = false, left = false;
  const first = lane.run('1', 'a', () => { on = true; return g.p; }); await until(() => on);
  const old = lane.run('2', 'a', async () => 'old', () => left); old.catch(() => {});
  await assert.rejects(lane.run('3', 'a', async () => 'x'), LaneBusy);
  left = true;                                              // the page was loaded again
  const again = lane.run('4', 'a', async () => 'again');
  await assert.rejects(old, LaneBusy); assert.equal(lane.waiting, 1);
  g.open(); await first; assert.equal(await again, 'again');
});

test('no room in memory: the read is not started, it says so in the log, and the next one is let in when there is room', async () => {
  let full = true, ran = false; const lines: any[] = [], lane = new ReadLane({ full: () => full, log: l => lines.push(l) });
  await assert.rejects(lane.run('1', 'a', async () => { ran = true; }), LaneBusy);
  assert.equal(ran, false); assert.ok(lines.some(l => /nearly full/.test(l.warn || '') && l.heapMaxMb > 0));
  full = false; assert.equal(await lane.run('2', 'a', async () => 'fine'), 'fine');
});

test('no room in memory: the screens let their copies go, and /health can say it', async () => {
  let made = 0, full = true; const copies = new Copies();
  const svc = copies.keep(() => { const id = ++made; return { id, async query() { return { ok: true, from: this.id }; } }; });
  const lane = new ReadLane({ full: () => full, letGo: () => copies.letGo(), cleanUp: () => {} });
  assert.equal(made, 1);
  await assert.rejects(lane.run('1', 'a', () => svc.query()), LaneBusy);
  full = false;
  assert.deepEqual(await lane.run('2', 'a', () => svc.query()), { ok: true, from: 2 });      // a new one, and it works
  assert.equal((lane.state() as any).noRoom, 1); assert.match((lane.state() as any).noRoomAt, /^20/);
  const bad = new ReadLane({ full: () => true, letGo: () => { throw new Error('no'); }, cleanUp: () => { throw new Error('no'); } });
  await assert.rejects(bad.run('1', 'a', async () => 1), LaneBusy); await assert.rejects(bad.run('2', 'a', async () => 1), LaneBusy);
});

/* ---- not busy for no reason: what was let go counts as "in use" until it is cleaned up ---- */
test('nearly full only by what was let go: let go, clean up, look again, and the read is worked out', async () => {
  const said: string[] = [], lines: any[] = []; let rubbish = true;
  const lane = new ReadLane({ full: () => rubbish, letGo: () => said.push('let go'), cleanUp: () => { said.push('clean up'); rubbish = false; }, log: l => lines.push(l) });
  assert.equal(await lane.run('flow', 'a', async () => { said.push('work'); return 'fine'; }), 'fine');
  assert.deepEqual(said, ['let go', 'clean up', 'work']);
  assert.equal((lane.state() as any).noRoom, 0); assert.ok(lines.some(l => l.cleaned && l.read === 'flow') && !lines.some(l => l.warn));
  await lane.run('flow', 'a', async () => 1); assert.deepEqual(said, ['let go', 'clean up', 'work']);   // room enough: nothing is cleaned
});

test('really full: cleaned up once, not again for each read of the line; every one is "busy"', async () => {
  let cleaned = 0; const lane = new ReadLane({ full: () => true, cleanUp: () => { cleaned++; } });
  const out = await Promise.allSettled(['a', 'b', 'c', 'd'].map(who => lane.run('flow', who, async () => 1)));
  assert.ok(out.every(r => r.status === 'rejected' && r.reason instanceof LaneBusy)); assert.equal(cleaned, 1); assert.equal((lane.state() as any).noRoom, 4);
});

test('the clean-up is a real one, and the page\'s code never sees the switch for it', () => {
  const used = () => getHeapStatistics().used_heap_size;
  let much: any = Array.from({ length: 400_000 }, (_, i) => ({ i, a: [i, i + 1, i + 2, i + 3] })); cleanUpNow(); const was = used();
  assert.equal(much.length, 400_000); much = null; cleanUpNow();
  assert.ok(was - used() > 20 * 1048576, `${was} -> ${used()}`);
  assert.equal(runInNewContext('typeof gc'), 'undefined');
});

/* ---- only one screen's copies at a time ---- */
test('a different screen: the copies of the one before are let go before it is worked out; the same screen keeps its own', async () => {
  const said: string[] = [], lane = new ReadLane({ full: () => { said.push('look'); return false; }, letGo: () => said.push('let go') });
  const ask = (n: string, who = 'a') => lane.run(n, who, async () => { said.push(n); });
  await ask('flow'); await ask('flow', 'b');
  assert.deepEqual(said, ['look', 'flow', 'look', 'flow']);                    // the first screen has nothing to let go, and the same one keeps its copy
  said.length = 0; await ask('ppc'); await ask('ppc'); await ask('flow');
  assert.deepEqual(said, ['let go', 'look', 'ppc', 'look', 'ppc', 'let go', 'look', 'flow']);   // before the look at the memory
});

test('one screen\'s copies, with the real copies: asked again it answers from the same one, after another screen from a new one', async () => {
  const copies = new Copies(); let n = 0;
  const kept = () => copies.keep(() => { const id = ++n; return { async query() { return id; } }; }), flow = kept(), ppc = kept();
  const lane = new ReadLane({ full: () => false, letGo: () => copies.letGo() });
  const one = await lane.run('flow', 'a', () => flow.query());
  assert.equal(await lane.run('flow', 'b', () => flow.query()), one);
  await lane.run('ppc', 'a', () => ppc.query());
  assert.notEqual(await lane.run('flow', 'a', () => flow.query()), one);
});

test('a read that was not started leaves no copy: nothing is let go for it', async () => {
  let gos = 0, left = false; const lane = new ReadLane({ full: () => false, letGo: () => { gos++; } }), g = gate(); let on = false;
  const first = lane.run('flow', 'a', () => { on = true; return g.p; }); await until(() => on);
  const gone = lane.run('ppc', 'b', async () => 1, () => left), again = lane.run('flow', 'c', async () => 'again');
  left = true; g.open(); await first; await assert.rejects(gone, LaneBusy);
  assert.equal(await again, 'again'); assert.equal(gos, 0);                    // flow after flow: the skipped one between them does not count
});

test('the copies could not be let go: the read is worked out all the same, the log says it, and it is tried again', async () => {
  const lines: any[] = []; let gos = 0; const lane = new ReadLane({ full: () => false, letGo: () => { gos++; throw new Error('stuck'); }, log: l => lines.push(l) });
  await lane.run('flow', 'a', async () => 1);
  assert.equal(await lane.run('ppc', 'a', async () => 'fine'), 'fine'); assert.equal(await lane.run('flow', 'a', async () => 'fine'), 'fine');
  assert.equal(gos, 2); assert.ok(lines.some(l => /were not let go/.test(l.warn || '') && l.error === 'stuck'));
});

test('a copy let go while a read works on it: that read ends with the one it began with', async () => {
  const copies = new Copies(), g = gate(); let n = 0;
  const svc = copies.keep(() => { const id = ++n; return { async query() { await g.p; return id; } }; });
  const early = svc.query(); copies.letGo(); const late = svc.query(); g.open();
  assert.deepEqual(await Promise.all([early, late]), [1, 2]);
  assert.equal('query' in svc, true); assert.equal((svc as any).book, undefined);
});

test('nearly full: by the container or by the heap; a limit that is not set counts as none', () => {
  const m = { rss: 100, box: 384, heap: 50, heapMax: 200 };
  assert.equal(nearlyFull(m), false);
  assert.equal(nearlyFull({ ...m, rss: 330 }), true);
  assert.equal(nearlyFull({ ...m, heap: 165 }), true);
  assert.equal(nearlyFull({ ...m, box: 0, rss: 9e9 }), false);
  assert.equal(LANE_DEFAULTS.full(), false);                // this test itself has room
});

test('a read that never ends does not close the line; ending later does not let two in', async () => {
  const lines: any[] = [], lane = new ReadLane({ maxRunMs: 20, log: l => lines.push(l) }), g = gate(), g2 = gate();
  await assert.rejects(lane.run('stuck', 'a', () => g.p), LaneBusy);
  assert.ok(lines.some(l => /did not end/.test(l.warn || '')));
  const lane2 = lane as any; lane2.o.maxRunMs = 5000;
  let third = false;
  const second = lane.run('2', 'b', () => g2.p); await wait(5);
  const t = lane.run('3', 'c', async () => { third = true; });
  g.open(); await wait(10);                                 // the stuck one ends now, while 2 works
  assert.equal(third, false);
  g2.open(); await second; await t; assert.equal(third, true);
});

test('the other work of the server goes between two reads', async () => {
  const lane = new ReadLane(), said: string[] = [];
  const a = lane.run('a', '1', async () => { said.push('a'); setImmediate(() => said.push('other')); });
  const b = lane.run('b', '2', async () => { said.push('b'); });
  await Promise.all([a, b]);
  assert.deepEqual(said, ['a', 'other', 'b']);
});

test('the limits fit together: "busy" comes before the page gives up (30 s)', () => {
  assert.ok(LANE_DEFAULTS.maxWaitMs + 20_000 <= 30_000);    // the waiting, and 20 s for the work
  assert.ok(LANE_DEFAULTS.maxRunMs > 2 * REFRESH_MS);       // RFD cover may refresh the registers twice in one read
});

/* ---- through the real web server ---- */
const post = (port: number, path: string, body: object) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body) }).then(r => r.json() as any);
async function serverWith(reads: Record<string, any>, orderLines: any, lane?: ReadLane) {
  const lines: any[] = [];
  const s = await startServer({ env: () => '', db: {} as any, gateway: (async () => ({})) as any, apiRoutes: [], saveRoutes: [], log: (l: object) => { lines.push(l); },
    verifyIdToken: async (t: string) => (t.startsWith('ok-') ? t.slice(3) + '@x.com' : null), erpRules: { isVendor: async () => false } as any, screenReads: reads, orderLines, readLane: lane } as any, 0, '127.0.0.1');
  return { port: (s.address() as AddressInfo).port, lines, close: () => new Promise(r => { s.close(r); s.closeAllConnections(); }) };
}

test('the server: order lines and the screens share one line; every one is answered', async () => {
  let now = 0, most = 0;
  const slow = (n: string) => ({ query: async () => { now++; most = Math.max(most, now); await wait(10); now--; return { ok: true, total: 1, n }; } });
  const s = await serverWith({ flow: slow('flow'), ppc: slow('ppc'), reserve: slow('reserve') }, slow('order-lines'));
  try {
    const out = await Promise.all(['order-lines', 'flow', 'ppc', 'reserve'].map((n, i) => post(s.port, '/erp/read/' + n, { idToken: 'ok-p' + i })));
    assert.deepEqual(out.map(o => [o.ok, o.n]), [[true, 'order-lines'], [true, 'flow'], [true, 'ppc'], [true, 'reserve']]);
    assert.equal(most, 1);
    assert.ok(s.lines.some(l => l.read === 'flow' && l.start && l.memMb > 0) && s.lines.some(l => l.read === 'flow' && l.ok === true && l.memMb > 0));
  } finally { await s.close(); }
});

test('the server: busy is a plain answer with its own code; no sign-in takes no place; /health answers meanwhile', async () => {
  const g = gate(), s = await serverWith({ flow: { query: async () => { await g.p; return { ok: true }; } } }, undefined, new ReadLane({ maxPerPerson: 1, log: l => s.lines.push(l) }));
  try {
    const first = post(s.port, '/erp/read/flow', { idToken: 'ok-a' }); await until(() => s.lines.some(l => l.start));
    const busy = await post(s.port, '/erp/read/flow', { idToken: 'ok-a' });
    assert.deepEqual([busy.ok, busy.code], [false, 'busy']); assert.match(busy.error, /busy with other screens/);
    assert.ok(s.lines.some(l => l.busy === 'too many of one person'));
    assert.match((await post(s.port, '/erp/read/flow', { idToken: 'bad' })).error, /Sign in again/);
    assert.equal((await (await fetch(`http://127.0.0.1:${s.port}/health`)).json() as any).ok, true);
    g.open(); assert.equal((await first).ok, true);
  } finally { g.open(); await s.close(); }
});

test('the server: a page that was closed while waiting is not worked out', async () => {
  const g = gate(), lane = new ReadLane({ log: l => s.lines.push(l) }); let asked = 0;
  const s = await serverWith({ flow: { query: async () => { asked++; await g.p; return { ok: true }; } } }, undefined, lane);
  try {
    const first = post(s.port, '/erp/read/flow', { idToken: 'ok-a' }); await until(() => asked === 1);
    const req = request({ port: s.port, host: '127.0.0.1', path: '/erp/read/flow', method: 'POST' }); req.on('error', () => {});
    req.end(JSON.stringify({ idToken: 'ok-b' })); await until(() => lane.waiting === 1);
    req.destroy(); await until(() => (lane as any).line[0].gone());   // the server has heard that the line was cut
    g.open(); await first; await until(() => s.lines.some(l => /has gone/.test(l.skipped || '')));
    assert.equal(asked, 1);
  } finally { g.open(); await s.close(); }
});

/* ---- the registers: a database that goes silent ---- */
function fakeDb(answer: (list: string, sql: string) => Promise<any> | any) {
  const seen: string[] = []; let ended = 0;
  const db = { withClient: async (work: any) => {
    let cut!: (e: Error) => void; const dead = new Promise((_a, b) => { cut = b; }); dead.catch(() => {});
    return work({ end: async () => { ended++; cut(new Error('Connection terminated')); }, query: async (t: string, p: any[] = []) => {
      if (!/rt_changes|rt_value/.test(t)) return { rows: [] };
      seen.push(p[0] + (/rt_changes/.test(t) ? ':changes' : ':full'));
      return { rows: [await Promise.race([dead, answer(p[0], t)])] };
    } });
  } };
  return { db: db as any, seen, ended: () => ended };
}
const whole = (v: any) => ({ u: 5, v });

test('a list with no answer is given up on, its connection is closed, and the other lists are still read', async () => {
  const f = fakeDb(l => (l === 'pt_b' ? new Promise(() => {}) : whole({ r1: { id: l } })));
  const c = new RegistersCache(f.db, ['pt_a', 'pt_b', 'pt_c'], { listMs: 30 });
  assert.deepEqual(await c.refresh(), ['pt_b']);
  assert.match(String(c.last.pt_b.error), /no answer in/); assert.equal(f.ended(), 1);
  assert.equal(c.complete, false); assert.deepEqual(Object.keys(c.data).sort(), ['pt_a', 'pt_c']);
});

test('an answer that comes after we gave up is not put over a newer one', async () => {
  let late!: (v: any) => void, n = 0;
  const f = fakeDb(() => (++n === 1 ? new Promise(r => { late = r; }) : whole({ r1: { id: 'new' } })));
  (f.db as any).withClient = (orig => (work: any) => orig((c: any) => work({ query: c.query })))((f.db as any).withClient);   // a connection that cannot be cut
  const c = new RegistersCache(f.db, ['pt_a'], { listMs: 20 });
  assert.deepEqual(await c.refresh(), ['pt_a']);
  assert.deepEqual(await c.refresh(), []);
  late({ u: 1, v: { r1: { id: 'old' } } }); await wait(10);
  assert.equal((c.data.pt_a as any).r1.id, 'new'); assert.equal(c.upto.pt_a, 5);
});

test('out of time: the lists not asked keep their copy and their mark, and the next refresh asks only for changes', async () => {
  let slow = false;
  const f = fakeDb(async (l, t) => { if (slow) await wait(1200); return /rt_changes/.test(t) ? { a: { upto: 9, ch: {} } } : whole({ r1: { id: l } }); });
  const c = new RegistersCache(f.db, ['pt_a', 'pt_b', 'pt_c'], { refreshMs: 5000, listMs: 10_000, minMs: 4000 });
  assert.deepEqual(await c.refresh(), []);
  slow = true; const failed = await c.refresh();
  assert.ok(failed.includes('pt_c')); assert.equal(c.last.pt_c.error, 'not asked: the refresh took too long'); assert.equal(c.upto.pt_c, 5);
  slow = false; f.seen.length = 0;
  assert.deepEqual(await c.refresh(), []); assert.ok(f.seen.includes('pt_c:changes'));
});

test('readFrom is when the last WHOLE refresh began; a refresh that failed on a list does not move it', async () => {
  let bad = false;
  const f = fakeDb(async (l, t) => { if (bad && l === 'pt_b') throw new Error('no'); await wait(15); return /rt_changes/.test(t) ? { a: { upto: 9, ch: {} } } : whole({ r1: { id: l } }); });
  const c = new RegistersCache(f.db, ['pt_a', 'pt_b']);
  assert.equal(c.readFrom, 0);
  const t0 = Date.now(); assert.deepEqual(await c.refresh(), []);
  const first = c.readFrom; assert.ok(first >= t0 && first < Date.now() - 10, String(first - t0));
  bad = true; assert.deepEqual(await c.refresh(), ['pt_b']); assert.equal(c.readFrom, first);
  bad = false; assert.deepEqual(await c.refresh(), []); assert.ok(c.readFrom > first);
});

test('a first read cut short goes on where it stopped', async () => {
  let ms = 1200;
  const f = fakeDb(async (l, t) => { await wait(ms); return /rt_changes/.test(t) ? { a: { upto: 9, ch: {} } } : whole({ r1: { id: l } }); });
  const c = new RegistersCache(f.db, ['pt_a', 'pt_b', 'pt_c', 'pt_d'], { refreshMs: 5000, listMs: 10_000, minMs: 4000 });
  await c.refresh(); assert.equal(c.complete, false); assert.deepEqual(f.seen, ['pt_a:full']);
  ms = 0; f.seen.length = 0; await c.refresh(); assert.equal(c.complete, true);
  assert.deepEqual(f.seen, ['pt_a:changes', 'pt_b:full', 'pt_c:full', 'pt_d:full']);
});

/* ---- the ready-built copy the database hands over can be minutes old ---- */
test('a record saved after the ready copy was built is not lost', async () => {
  // the copy holds everything up to 940; r2 was saved as number 970; the database is at 1000
  const asked: any[] = [];
  const db = { withClient: async (work: any) => work({ query: async (t: string, p: any[] = []) => {
    if (/rt_value/.test(t)) return { rows: [{ now: 1000, u: /rt_list_upto/.test(t) ? 940 : 1000, v: { r1: { id: 'r1' } } }] };
    if (/rt_changes/.test(t)) { asked.push(p[1]); return { rows: [{ a: { upto: 1000, ch: p[1] < 970 ? { r2: { id: 'r2' } } : {} } }] }; }
    return { rows: [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_a']);
  assert.deepEqual(await c.refresh(), []);
  assert.deepEqual(Object.keys(c.data.pt_a as any), ['r1', 'r2']); assert.deepEqual([asked, c.upto.pt_a], [[0], 1000]);
});

test('the ready copy is older than a save of the whole list: the database builds the list fresh, and the old copy is never shown', async () => {
  let fail = false, saved = 0; const said: string[] = [];
  const db = { withClient: async (work: any) => work({ query: async (t: string) => {
    if (/rt_value/.test(t)) { said.push('copy'); return { rows: [{ now: 5000 + saved, u: 4000, v: { old: 1 } }] }; }
    if (/rt_build/.test(t)) { said.push('fresh'); if (fail) throw new Error('cut'); return { rows: [{ u: 5000 + saved, v: { n: saved } }] }; }
    return { rows: /rt_changes/.test(t) ? [{ a: { full: true } }] : [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_a']);
  assert.deepEqual(await c.refresh(), []);
  assert.deepEqual([c.data.pt_a, c.upto.pt_a, said], [{ n: 0 }, 5000, ['copy', 'fresh']]);
  saved = 1; fail = true;                                   // saved whole again, and the fresh one fails: ours stays, and the list is told as failed
  assert.deepEqual(await c.refresh(), ['pt_a']); assert.deepEqual(c.data.pt_a, { n: 0 });
  fail = false; assert.deepEqual(await c.refresh(), []); assert.deepEqual([c.data.pt_a, c.upto.pt_a], [{ n: 1 }, 5001]);
});

test('a save that got its number early and was finished late is not lost', async () => {
  // number 5100 is given out but not finished; 5101 is finished: the mark goes to 5101 and passes it
  let late = false; const asked: number[] = [];
  const db = { withClient: async (work: any) => work({ query: async (t: string, p: any[] = []) => {
    if (/rt_value/.test(t)) return { rows: [{ now: 5000, u: 5000, v: { r1: 1 } }] };
    if (/rt_changes/.test(t)) { asked.push(p[1]); return { rows: [{ a: { upto: 5101, ch: { ...(p[1] < 5101 ? { b: 1 } : {}), ...(late && p[1] < 5100 ? { a: 1 } : {}) } } }] }; }
    return { rows: [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_a'], { settleMs: 1000 });
  await c.refresh(); await c.refresh();
  assert.deepEqual([c.data.pt_a, c.upto.pt_a], [{ r1: 1, b: 1 }, 5101]);
  late = true; await wait(1100);                            // finished now, and we ask again only much later
  await c.refresh(); assert.deepEqual(c.data.pt_a, { r1: 1, b: 1, a: 1 });
  await c.refresh(); assert.equal(asked.at(-1), 5101);      // and the older mark follows, so the question stays small
});

test('a late save of the WHOLE list is not lost either: read whole once more when it must be finished, and only once', async () => {
  // number 5100 = the whole list, finished only after the mark has passed it
  let late = false; const said: string[] = [];
  const db = { withClient: async (work: any) => work({ query: async (t: string, p: any[] = []) => {
    if (/rt_value/.test(t)) { said.push('copy'); return { rows: [{ now: 5000, u: 5000, v: { rate: 1 } }] }; }
    if (/rt_build/.test(t)) { said.push('fresh'); return { rows: [{ u: 5101, v: { rate: 2 } }] }; }
    if (/rt_changes/.test(t)) return { rows: [{ a: late && p[1] < 5100 ? { full: true } : { upto: 5101, ch: {} } }] };
    return { rows: [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_rateList'], { settleMs: 1000 });
  await c.refresh(); await c.refresh(); assert.equal(c.upto.pt_rateList, 5101);
  late = true; await c.refresh();
  assert.deepEqual(said, ['copy']);                         // not at once: mostly it is a save we have
  await wait(1100); await c.refresh();
  assert.deepEqual([c.data.pt_rateList, said], [{ rate: 2 }, ['copy', 'fresh']]);
  await c.refresh(); await wait(1100); await c.refresh(); await c.refresh();
  assert.deepEqual(said, ['copy', 'fresh']);
});

test('the numbers went back below our mark: the older ready copy does not replace what we hold', async () => {
  let back = false;
  const db = { withClient: async (work: any) => work({ query: async (t: string) => {
    if (/rt_value/.test(t)) return { rows: [back ? { now: 3999, u: 3999, v: { r1: 'old' } } : { now: 5000, u: 5000, v: { r1: 'new' } }] };
    if (/rt_build/.test(t)) return { rows: [{ u: 3999, v: { r1: 'new' } }] };
    return { rows: /rt_changes/.test(t) ? [{ a: { full: true } }] : [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_a']);
  await c.refresh(); back = true;
  assert.deepEqual(await c.refresh(), []); assert.deepEqual([c.data.pt_a, c.upto.pt_a], [{ r1: 'new' }, 3999]);
});

test('a save of the whole list just before the mark: asked again from the mark itself, not read whole each time', async () => {
  const said: string[] = [];
  const db = { withClient: async (work: any) => work({ query: async (t: string, p: any[] = []) => {
    if (/rt_value|rt_build/.test(t)) { said.push('whole'); return { rows: [{ now: 5000, u: 5000, v: { r1: 1 } }] }; }
    if (/rt_changes/.test(t)) return { rows: [{ a: p[1] < 5000 ? { full: true } : { upto: 5001, ch: { r2: 1 } } }] };
    return { rows: [] };
  } }) };
  const c = new RegistersCache(db as any, ['pt_a']);
  await c.refresh(); await c.refresh(); await c.refresh();
  assert.deepEqual([c.data.pt_a, said], [{ r1: 1, r2: 1 }, ['whole']]);
});

test('no connection to be had: nothing was asked, so the copy keeps its mark', async () => {
  const f = fakeDb(l => whole({ r1: { id: l } })), c = new RegistersCache(f.db, ['pt_a']);
  await c.refresh(); const good = (f.db as any).withClient;
  (f.db as any).withClient = async () => { throw new Error('timeout exceeded when trying to connect'); };
  assert.deepEqual(await c.refresh(), ['pt_a']); assert.equal(c.upto.pt_a, 5);
  (f.db as any).withClient = good;
});
