/* ONE COPY of completed job work (2 Jan 2027): with the ERP data layer on the page, the completed part is one read of the whole
 * list and nothing is kept a second time in the browser. Without the layer, day by day as before.
 * node tests/job-work-one-copy-test.js */
'use strict';
const path = require('path'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'core', 'job-work-split.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' — ' + x : '')); } };

const ALL = { _ver: { '2026-12-30': 1, '2026-12-31': 2 }, '2026-12-30': { a: { id: 'a' } }, '2026-12-31': { b: { id: 'b' }, c: { id: 'c' } } };
function page(withLayer) {
  const reads = [], opened = [], removed = [];
  const ptGet = async p => { reads.push(p); const s = p.split('/').slice(1); let v = ALL; for (const k of s) v = v && v[k]; return v; };
  const indexedDB = { open: n => { opened.push(n); const rq = {}; setTimeout(() => rq.onerror && rq.onerror()); return rq; }, deleteDatabase: n => removed.push(n) };
  const ctx = vm.createContext({ window: withLayer ? { __R1: { sbOn: true } } : {}, ptGet, indexedDB, console, setTimeout });
  vm.runInContext(src + '\n;this.done = baseDoneAll; this.forget = baseForget;', ctx);
  return { ctx, reads, opened, removed };
}

(async () => {
  let p = page(true), d = await p.ctx.done();
  ok('with the layer: one read of the whole list', p.reads.join() === 'pt_baseDone', p.reads.join());
  ok('with the layer: every completed entry, with its day', Object.keys(d.rows).join() === 'a,b,c' && d.where.get('c') === '2026-12-31', JSON.stringify(d.rows));
  await p.ctx.forget(['2026-12-31']);
  ok('with the layer: no second copy is opened, the old ones are removed', p.opened.length === 0 && p.removed.includes('replenish-cache-2') && p.removed.includes('replenish-cache'), JSON.stringify([p.opened, p.removed]));

  p = page(true); p.ctx.window.__R1.late = { k: { p: 'pt_baseDone' } };
  let err = ''; await p.ctx.done().catch(e => { err = e.message; });
  ok('the completed copy could not be updated: refused, not shown short', /could not be updated/.test(err), err);

  p = page(false); d = await p.ctx.done();
  ok('without the layer: day by day, as before', p.reads.join() === 'pt_baseDone/_ver,pt_baseDone/2026-12-30,pt_baseDone/2026-12-31' && Object.keys(d.rows).length === 3, p.reads.join());

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
