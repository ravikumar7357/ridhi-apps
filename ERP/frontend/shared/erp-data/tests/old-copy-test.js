/* An old copy is never shown silently: a failed catch-up is retried, then the list is downloaded again, else a red bar says so;
 * and a copy that differs from ERP data is downloaded again. node shared/erp-data/tests/old-copy-test.js
 * Runs layer.js as the page does, with stand-ins for ERP data. LAYER_SRC=<file> runs another copy of the layer. */
'use strict';
const path = require('path'), fs = require('fs'), vm = require('vm');
const layer = fs.readFileSync(process.env.LAYER_SRC || path.join(__dirname, '..', 'layer.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' — ' + x : '')); } };
const tick = () => new Promise(r => setTimeout(r, 20));

const OLD = { a: { id: 'a' } }, NOW = { a: { id: 'a' }, b: { id: 'b' } };
const token = 'x.' + Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600 })).toString('base64') + '.y';

/* world: what ERP data does now; the test changes it as it goes */
function page(world) {
  const calls = [], notes = [], R = (v, s) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status: s || 200 });
  const down = () => R({ message: 'canceling statement due to statement timeout' }, 500);
  const f = async (url, init) => {
    const u = String(url), body = init && init.body ? JSON.parse(init.body) : {};
    if (u.includes('manifest.json')) return R({ jw: { upto: 10 } });
    if (u.includes('/erp-lists/jw.json')) return R(OLD);
    if (u.includes('/rpc/rt_changes')) {
      calls.push('changes'); if (world.changesFail > 0) { world.changesFail--; return down(); }
      if (world.denied) return R({ message: 'rt_changes: not an ERP sign-in' }, 400);
      if (world.stall) return new Promise((res, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
      return R({ upto: body.p_upto, ch: {} });
    }
    if (u.includes('/rpc/rt_list_upto')) return world.dbFail ? down() : R('11');
    if (u.includes('/rpc/rt_get_text')) { calls.push('download'); return world.dbFail ? down() : R(NOW); }
    if (u.includes('/rpc/rt_list_count')) { calls.push('count'); return world.count === undefined ? R({ message: 'Could not find the function' }, 404) : R(String(world.count)); }
    if (u.includes('/rpc/rt_copy_note')) { notes.push(body.p_kind); return R('null'); }
    return R('null');
  };
  const els = {};
  const el = () => { const e = { style: {}, children: [], setAttribute() {}, appendChild(c) { e.children.push(c); if (c.id) els[c.id] = c; } }; Object.defineProperty(e, 'firstChild', { get: () => e.children[0] }); return e; };
  const w = { __R1_DATA: { url: 'https://db.example', key: 'k', mode: 'live', app: 'ERP', sha: '', retryWaits: [0, 0], timeoutMs: 40 }, fetch: f };
  const ctx = vm.createContext({ window: w, location: { hash: '' }, localStorage: { getItem: () => null, setItem() {} }, navigator: { userAgent: 'test' },
    document: { addEventListener() {}, visibilityState: 'visible', body: el(), createElement: el, getElementById: id => els[id] || null },
    console: { warn() {}, log() {}, info() {} }, setTimeout, setInterval: () => 0, clearTimeout, clearInterval, Date, URL, Response, Promise, atob, AbortController });
  vm.runInContext(layer, ctx);
  const read = async () => (await w.fetch('https://x.firebaseio.com/jw.json?auth=' + token)).json();
  const bar = () => els.r1Late && els.r1Late.style.display !== 'none' ? els.r1Late.children[0].textContent : '';
  return { read, bar, calls, notes, r1: w.__R1 };
}
const n = (calls, what) => calls.filter(c => c === what).length;

(async () => {
  let p = page({ changesFail: 2 }), v = await p.read();
  ok('catch-up fails twice then works: retried, no bar, nothing downloaded', n(p.calls, 'changes') === 3 && !p.bar() && n(p.calls, 'download') === 0, JSON.stringify(p.calls));

  p = page({ changesFail: 99 }); v = await p.read();
  ok('catch-up keeps failing: downloaded again, complete, and the bar says it cannot be kept current', !!(v && v.b) && n(p.calls, 'download') === 1 && !!p.bar(), JSON.stringify({ v, c: p.calls, bar: p.bar() }));

  const world = { changesFail: 99, dbFail: true }; p = page(world); v = await p.read(); await tick();
  ok('nothing works: the copy is shown under a red bar', !!(v && v.a) && /^Data not updated since \d\d:\d\d\./.test(p.bar()), p.bar());
  ok('nothing works: a note is sent', p.notes.includes('not updated'), JSON.stringify(p.notes));
  const before = p.calls.length; await p.read();
  ok('already late: a read asks once, without the retries', p.calls.length - before === 1, String(p.calls.length - before));
  world.changesFail = 0; world.dbFail = false; await p.read(); await tick();
  ok('ERP data answers again: the bar goes', !p.bar() && p.notes.includes('recovered'), p.bar());

  p = page({ count: 2 }); await p.read(); await p.r1.sbCheck(); await tick(); v = await p.read();
  ok('copy differs from ERP data: downloaded again and noted', !!(v && v.b) && n(p.calls, 'download') === 1 && p.notes.includes('different'), JSON.stringify({ v, c: p.calls }));

  p = page({ count: 1 }); await p.read(); await p.r1.sbCheck(); await tick();
  ok('copy matches: nothing downloaded', n(p.calls, 'count') === 1 && n(p.calls, 'download') === 0, JSON.stringify(p.calls));

  p = page({}); await p.read(); await p.r1.sbCheck(); await p.r1.sbCheck(); await tick();
  ok('change 016 not on the server: asked once, then left alone', n(p.calls, 'count') === 1 && !p.bar(), JSON.stringify(p.calls));

  const w2 = { count: 2 }; p = page(w2); await p.read(); w2.dbFail = true; await p.r1.sbCheck(); await tick(); await p.read(); await tick();
  ok('differs and the download fails: the bar stays although the catch-up answers', !!p.bar(), JSON.stringify(p.calls));

  const w3 = {}; p = page(w3); await p.read(); w3.denied = true;
  const res = await p.read();
  ok('refused: "not allowed", never the old copy', !!res.error && !res.a, JSON.stringify(res));

  const w4 = {}; p = page(w4); await p.read(); w4.stall = true; v = await p.read(); await tick();
  ok('ERP data never answers: given up, and said', !!p.bar(), JSON.stringify(p.calls));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
