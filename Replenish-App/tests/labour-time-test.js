/* Reports & analysis → Labour & making time (src/app/reports/labour-time.js). Ravi, 7 Dec 2026:
 * "analysis basis to be like product type -> colour -> then per stage".
 * Pins: database rows → product → colour → stage order, few-days marking, escaping, failed read shows the error.
 *   node tests/labour-time-test.js      (LABOUR_TIME=<file> to test another copy) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILE = process.env.LABOUR_TIME || path.join(__dirname, '..', 'src', 'app', 'reports', 'labour-time.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

function load(fetchAnswer) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', value: '', addEventListener() {} });
  const ctx = { console: { warn() {}, log() {} }, setTimeout: (f) => { f(); return 0; }, clearTimeout() {}, AbortController: class { constructor() { this.signal = {}; } abort() {} },
    esc: s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])), nf: v => String(v),
    $: el, ptEmpty: (id, msg) => { el(id).innerHTML = 'EMPTY:' + msg; },
    auth: { currentUser: { getIdToken: async () => 'token' } }, fetch: fetchAnswer };
  vm.createContext(ctx);
  vm.runInContext('const LBR = { tab: "x", from: "2026-12-01", to: "2026-12-05" };\n' + fs.readFileSync(FILE, 'utf8') + '\nfunction lbrDraw() { labRender(); }\n;this.__t = { LAB, labClean, labByProduct, labRender, labLoad, labStageRow };', ctx);
  return { t: ctx.__t, el };
}
const dbRow = (product, colour, stage, pieces, days, median, ideal, rej) =>
  ({ product, colour, stage, pieces, days, median, ideal, unit: 'u', reject_pct: rej });
const ROWS = [
  dbRow('Pillow Cover', 'Emerald Green', '4 QC', 6085, 40, 50, 100, 2.3),
  dbRow('Pillow Cover', 'Emerald Green', '3 Stitching', 832, 28, 16, 16, 1.4),
  dbRow('Pillow Cover', 'Emerald Green', '2 Cutting', 6886, 30, 269, 498, null),
  dbRow('Pillow Cover', 'Yellow Citrine', '3 Stitching', 48, 4, 60, 29.1, 1.5),
  dbRow('Tablecloth', 'Oak <b>', '3 Stitching', 147, 10, 36.9, 24.3, 0.1),
];

(async () => {
  console.log('Labour & making time');
  const { t } = load();
  const tree = t.labByProduct(t.labClean(ROWS));
  ok('products biggest first', tree[0].product === 'Pillow Cover' && tree[1].product === 'Tablecloth');
  ok('colours biggest first inside a product', tree[0].colours[0].colour === 'Emerald Green' && tree[0].colours[1].colour === 'Yellow Citrine');
  ok('stages in making order', tree[0].colours[0].stages.map(s => s.stage).join(',') === 'Cutting,Stitching,QC');
  ok('a missing reject % stays missing, not 0', tree[0].colours[0].stages[0].rejectPct === null);
  ok('empty database answer → empty list', t.labByProduct(t.labClean(null)).length === 0);

  const few = t.labStageRow(t.labClean([ROWS[3]])[0]);
  ok('under 5 days is marked "few days"', /few days/.test(few));
  const enough = t.labStageRow(t.labClean([ROWS[1]])[0]);
  ok('5 days or more is not marked', !/few days/.test(enough));

  const good = load(async () => ({ ok: true, json: async () => ROWS }));
  await good.t.labLoad();
  good.t.LAB.open.add('Tablecloth'); good.t.labRender();
  const html = good.el('lbrBody').innerHTML;
  ok('opened product shows its colour', html.includes('Oak &lt;b&gt;'));
  ok('colour names are escaped', !html.includes('Oak <b>'));
  ok('closed product hides its colours', !html.includes('Emerald Green'));

  const bad = load(async () => ({ ok: false, status: 500, text: async () => 'boom' }));
  await bad.t.labLoad();
  ok('failed read shows the reason and Try again', /Could not load/.test(bad.el('lbrBody').innerHTML) && /labRetry/.test(bad.el('lbrBody').innerHTML));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
