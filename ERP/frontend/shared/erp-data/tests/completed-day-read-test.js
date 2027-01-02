/* A completed Job Work day is never answered from a saved copy that could not be caught up (2 Jan 2027: one PC showed the
 * register without the whole of 31 Dec). node shared/erp-data/tests/completed-day-read-test.js
 * Runs layer.js as the page does, with stand-ins for ERP data. LAYER_SRC=<file> runs another copy of the layer. */
'use strict';
const path = require('path'), fs = require('fs'), vm = require('vm');
const layer = fs.readFileSync(process.env.LAYER_SRC || path.join(__dirname, '..', 'layer.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' — ' + x : '')); } };

/* the saved whole list is old (no 31 Dec); ERP data itself has it */
const OLD = { _ver: { '2026-12-30': 1 }, '2026-12-30': { a: { id: 'a' } } };
const NOW = { _ver: { '2026-12-30': 1, '2026-12-31': 2 }, '2026-12-30': { a: { id: 'a' } }, '2026-12-31': { b: { id: 'b' }, c: { id: 'c' } } };

function page(changes) {
  const calls = [], R = (v, s) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status: s || 200 });
  const f = async (url, init) => {
    const u = String(url), body = init && init.body ? JSON.parse(init.body) : {};
    if (u.includes('manifest.json')) return R({ pt_baseDone: { upto: 10 } });
    if (u.includes('/erp-lists/pt_baseDone.json')) return R(OLD);
    if (u.includes('/rpc/rt_changes')) { calls.push('changes'); return changes(R); }
    if (u.includes('/rpc/rt_get')) { calls.push('direct ' + body.p_path); const s = body.p_path.split('/'); return R(NOW[s[1]] || null); }
    return R('null');
  };
  const w = { __R1_DATA: { url: 'https://db.example', key: 'k', mode: 'live', app: 'ERP', sha: '', retryWaits: [0, 0] }, fetch: f };
  const ctx = vm.createContext({ window: w, location: { hash: '' }, localStorage: { getItem: () => null }, document: { addEventListener() {} }, console: { warn() {}, log() {}, info() {} },
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, Date, URL, Response, Promise });
  vm.runInContext(layer, ctx);
  const read = async p => (await w.fetch('https://x.firebaseio.com/' + p + '.json?auth=t')).json();
  return { read, calls };
}

(async () => {
  const bad = page(R => R({ message: 'canceling statement due to statement timeout' }, 500));
  const ver = await bad.read('pt_baseDone/_ver'), day = await bad.read('pt_baseDone/2026-12-31');
  ok('catch-up fails: the day list comes from ERP data, so 31 Dec is known', ver && ver['2026-12-31'] === 2, JSON.stringify(ver));
  ok('catch-up fails: the day comes from ERP data, complete', day && Object.keys(day).length === 2, JSON.stringify(day));

  const full = page(R => R({ full: true }));                                     // "read it all again" that still gives the old list
  const day2 = await full.read('pt_baseDone/2026-12-31');
  ok('asked to reload the whole list, never caught up: the day comes from ERP data', day2 && Object.keys(day2).length === 2, JSON.stringify(day2));

  const good = page(R => R({ upto: 11, ch: { '_ver/2026-12-31': 2, '2026-12-31/b': { id: 'b' }, '2026-12-31/c': { id: 'c' } } }));
  const day3 = await good.read('pt_baseDone/2026-12-31');
  ok('catch-up works: the day comes from the saved copy, no extra read', day3 && Object.keys(day3).length === 2 && !good.calls.some(c => c.startsWith('direct')), JSON.stringify(good.calls));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
