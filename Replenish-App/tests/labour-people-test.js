/* Reports & analysis → Labour · people (src/app/reports/labour-people.js, with labour-time.js and labour-printers.js).
 * Ravi, 7 Dec 2026: "isme labours ka data bhi ho" — each person's pieces, speed and rejects, for any dates.
 * Pins: pieces per day, minutes per piece only on one-product days, reject % per department, date range sent,
 * tree opening, escaping, failed read.   node tests/labour-people-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..', 'src', 'app', 'reports');
const SRC = ['labour-time.js', 'labour-printers.js', 'labour-people.js'].map(f => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

function load(fetchAnswer) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', value: '', addEventListener() {} });
  const sent = [];
  const ctx = { console: { warn() {}, log() {} }, setTimeout: f => { f(); return 0; }, clearTimeout() {}, AbortController: class { constructor() { this.signal = {}; } abort() {} },
    esc: s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])), nf: v => String(v),
    $: el, ptEmpty: (id, msg) => { el(id).innerHTML = 'EMPTY:' + msg; }, Date, Math,
    auth: { currentUser: { getIdToken: async () => 'token' } },
    fetch: async (url, o) => { sent.push(JSON.parse(o.body)); return fetchAnswer(); } };
  vm.createContext(ctx);
  vm.runInContext('const LBR = { tab: "x", from: "2026-12-01", to: "2026-12-05" };\n' + SRC + '\nfunction lbrDraw() { labpeRender(); }\n;this.__t = { LABPE, labpeClean, labpeMarkSingleDays, labpeFigures, labpeLoad, labpeClick };', ctx);
  return { t: ctx.__t, el, sent };
}
const work = (o) => Object.assign({ dept: 'Stitching', person: 'Karigar A', product: 'Pillow Cover', colour: 'Blue', day: '2026-12-01', pieces: 40, rejected: 0, waste: null }, o);
const ROWS = [
  work({}),                                                        // one product that day → 480/40 = 12 min
  work({ day: '2026-12-02', pieces: 60 }),                         // one product → 8 min
  work({ day: '2026-12-03', pieces: 20 }),                         // two products this day: not used for minutes
  work({ day: '2026-12-03', product: 'Napkin', pieces: 30 }),
  work({ day: '2026-12-02', pieces: 0, rejected: 5 }),             // rejects booked on the receiving day
  work({ dept: 'QC', person: 'Checker <X>', pieces: 200, rejected: 4 }),
];

(async () => {
  console.log('Labour · people');
  const { t } = load(async () => ({ ok: true, json: async () => [] }));
  const rows = t.labpeMarkSingleDays(t.labpeClean(ROWS));
  const kar = rows.filter(r => r.person === 'Karigar A' && r.product === 'Pillow Cover');
  const f = t.labpeFigures(kar);
  ok('days worked counts days with pieces (3)', f.days === 3, f.days);
  ok('usual minutes per piece only from one-product days (12, 8 → 480/50 = 9.6)', f.minUsual === 9.6, f.minUsual);
  ok('ideal minutes from the busiest 25 % of those days (480/55 = 8.7)', f.minIdeal === 8.7, f.minIdeal);
  ok('stitching reject % = rejected ÷ (handed in + rejected): 5 / 125', f.rejectPct === 4, f.rejectPct);
  const all = t.labpeFigures(rows.filter(r => r.person === 'Karigar A'));
  ok('pieces per day adds products done the same day (40, 60, 50 → 50)', all.usualPerDay === 50, all.usualPerDay);
  const qc = t.labpeFigures(rows.filter(r => r.dept === 'QC'));
  ok('QC reject % = rejected ÷ checked (4/200 = 2)', qc.rejectPct === 2, qc.rejectPct);
  ok('QC has no minutes per piece', qc.minUsual === null);
  ok('marking does not change the rows it was handed', !('singleDay' in ROWS[0]));

  const view = load(async () => ({ ok: true, json: async () => ROWS }));
  await view.t.labpeLoad();
  ok('the date range is what is asked for', view.sent[0].p_from === '2026-12-01' && view.sent[0].p_to === '2026-12-05');
  let html = view.el('lbrBody').innerHTML;
  ok('departments shown, people closed', html.includes('Stitching') && !html.includes('Karigar A'));
  view.t.labpeClick({ target: { closest: s => (s === 'tr.labpe-row' ? { getAttribute: () => '|QC' } : null) } });
  html = view.el('lbrBody').innerHTML;
  ok('opening a department shows its people, escaped', html.includes('Checker &lt;X&gt;') && !html.includes('Checker <X>'));

  const bad = load(async () => ({ ok: false, status: 400, text: async () => 'dates must be a range' }));
  await bad.t.labpeLoad();
  ok('failed read shows the reason and Try again', /Could not load Labour · people/.test(bad.el('lbrBody').innerHTML) && /labpeRetry/.test(bad.el('lbrBody').innerHTML));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
