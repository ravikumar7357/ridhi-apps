/* Reports & analysis → Labour · printers (src/app/reports/labour-printers.js, reads through labAsk in labour-time.js).
 * Ravi, 7 Dec 2026: what each printer prints (running/cut, fabric, colour), when delivered, when we took it in, how fast.
 * Pins: days to deliver (usual/ideal), late %, days to take in, tree order and opening, receivers, escaping, failed read.
 *   node tests/labour-printers-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..', 'src', 'app', 'reports');
const SRC = fs.readFileSync(path.join(DIR, 'labour-time.js'), 'utf8') + '\n' + fs.readFileSync(path.join(DIR, 'labour-printers.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

function load(fetchAnswer) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', value: '', addEventListener() {} });
  const ctx = { console: { warn() {}, log() {} }, setTimeout: f => { f(); return 0; }, clearTimeout() {}, AbortController: class { constructor() { this.signal = {}; } abort() {} },
    esc: s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])), nf: v => String(v),
    $: el, ptEmpty: (id, msg) => { el(id).innerHTML = 'EMPTY:' + msg; }, Date, Math,
    auth: { currentUser: { getIdToken: async () => 'token' } }, fetch: fetchAnswer };
  vm.createContext(ctx);
  vm.runInContext('const LBR = { tab: "x", from: "2026-12-01", to: "2026-12-05" };\n' + SRC + '\nfunction lbrDraw() { labpRender(); }\n;this.__t = { LABP, labpClean, labpFigures, labpDays, labpPct, labpRender, labpLoad, labpClick };', ctx);
  return { t: ctx.__t, el };
}
/** A made-up delivery: ordered 1 Nov, due 10 Nov. */
const delivery = (o) => Object.assign({ printer: 'Printer A', kind: 'cut', fabric: 'Cotton', colour: 'Blue', product: 'Pillow Cover', order_no: 'VO-1',
  ordered: 100, due: '2026-11-10', order_date: '2026-11-01', delivered_on: '2026-11-05', delivered: 50, accepted_on: '2026-11-06', accepted: 50, receiver: 'store1' }, o);
const ROWS = [
  delivery({}),                                                                    // 4 days, on time, taken next day
  delivery({ delivered_on: '2026-11-13', accepted_on: '2026-11-13' }),             // 12 days, late, same day
  delivery({ delivered_on: '2026-11-09', accepted_on: null, accepted: null, receiver: null, colour: 'Red' }),   // 8 days, not taken in
  delivery({ printer: 'Printer <B>', kind: 'running', fabric: 'Linen', delivered: 300 }),
];

(async () => {
  console.log('Labour · printers');
  const { t } = load();
  ok('days between dates', t.labpDays('2026-11-01', '2026-11-05') === 4 && t.labpDays(null, '2026-11-05') === null);
  ok('days across month end', t.labpDays('2026-10-30', '2026-11-02') === 3);
  ok('median of an even list sits between the two middles', t.labpPct([4, 12, 8, 2], 0.5) === 6);
  ok('empty list has no median', t.labpPct([], 0.5) === null);

  const a = t.labpFigures(t.labpClean(ROWS.slice(0, 3)));
  ok('usual days to deliver = median (4, 8, 12 → 8)', a.usual === 8, a.usual);
  ok('ideal = fastest 25 % (4, 8, 12 → 6)', a.ideal === 6, a.ideal);
  ok('late % counts deliveries after the due date (1 of 3)', a.latePct === 33, a.latePct);
  ok('taken in % (2 of 3)', a.takenPct === 67, a.takenPct);
  ok('days to take in = median of taken ones (1, 0 → 0.5)', a.daysToTake === 0.5, a.daysToTake);
  ok('a line with no due date is not counted late', t.labpFigures(t.labpClean([delivery({ due: null, delivered_on: '2026-12-30' })])).latePct === null);

  const view = load(async () => ({ ok: true, json: async () => ROWS }));
  await view.t.labpLoad();
  let html = view.el('lbrBody').innerHTML;
  ok('biggest printer first', html.indexOf('Printer A') < html.indexOf('Printer &lt;B&gt;'));
  ok('printer names are escaped', !html.includes('Printer <B>'));
  ok('closed printer hides running/cut', !/>\s*▸ cut</.test(html) && !html.includes('Cotton'));
  ok('receivers listed', html.includes('Taken in by') && html.includes('store1'));
  view.t.labpClick({ target: { closest: s => (s === 'tr.labp-row' ? { getAttribute: () => '|Printer A' } : null) } });
  html = view.el('lbrBody').innerHTML;
  ok('opening a printer shows running/cut under it', html.includes('▸ cut'));
  ok('fabric still closed', !html.includes('Cotton'));

  const bad = load(async () => ({ ok: false, status: 401, text: async () => 'not an ERP sign-in' }));
  await bad.t.labpLoad();
  ok('failed read shows the reason and Try again', /Could not load Labour · printers/.test(bad.el('lbrBody').innerHTML) && /labpRetry/.test(bad.el('lbrBody').innerHTML));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
