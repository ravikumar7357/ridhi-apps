/* Reports & analysis → Labour page (src/app/reports/labour-page.js). Ravi, 7 Dec 2026: "mujhe ek complete page alag chahiye".
 * Pins: quick date buttons, printer score (speed 40 + on time 30, cut and running ranked apart, under 5 deliveries
 * = data kam), the Excel (CSV) rows per tab, and that the Labour tab is registered everywhere an admin-only tab must be.
 *   node tests/labour-page-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = ['labour-time.js', 'labour-printers.js', 'labour-people.js', 'labour-page.js'].map(f => read('app/reports/' + f)).join('\n');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

const els = {};
const el = id => els[id] || (els[id] = { id, innerHTML: '', value: '', addEventListener() {} });
const ctx = { console: { warn() {}, log() {} }, esc: s => String(s == null ? '' : s), nf: v => String(v), $: el, Date, Math, ptEmpty() {}, toast() {}, csvDownload() {} };
vm.createContext(ctx);
vm.runInContext(SRC + '\n;this.__t = { lbrQuickRange, lbrScores, lbrExportArticles, lbrExportPrinters, lbrExportPeople, lbrExportScores, lbrPeopleTotals, LBR_MIN_DELIVERIES };', ctx);
const t = ctx.__t;

console.log('Labour page');
/* 2026-12-09 is a Wednesday. */
const q = k => t.lbrQuickRange(k, '2026-12-09');
ok('Is hafte starts on Monday', JSON.stringify(q('week')) === '{"from":"2026-12-07","to":"2026-12-09"}', JSON.stringify(q('week')));
ok('Is hafte on a Sunday still starts the Monday before', t.lbrQuickRange('week', '2026-12-13').from === '2026-12-07');
ok('Pichle 30 din = 30 days counting today', JSON.stringify(q('d30')) === '{"from":"2026-11-10","to":"2026-12-09"}', JSON.stringify(q('d30')));
ok('Is mahine starts on the 1st', JSON.stringify(q('month')) === '{"from":"2026-12-01","to":"2026-12-09"}');
ok('Pichle mahine is the whole of November', JSON.stringify(q('lastmonth')) === '{"from":"2026-11-01","to":"2026-11-30"}');
ok('Pichle mahine in January reaches back to December', JSON.stringify(t.lbrQuickRange('lastmonth', '2027-01-15')) === '{"from":"2026-12-01","to":"2026-12-31"}');
ok('Pichle 90 din = 90 days counting today', q('d90').from === '2026-09-11');

const row = o => Object.assign({ printer: 'P1', kind: 'cut', fabric: 'Cotton', colour: 'Blue', product: 'Pillow Cover', orderDate: '2026-11-01',
  due: '2026-11-10', deliveredOn: '2026-11-05', delivered: 10, acceptedOn: null, accepted: null, receiver: '' }, o);
const many = (n, o) => Array.from({ length: n }, () => row(o));
const rows = [
  ...many(6, { printer: 'Fast' }),                                              // 4 days, on time
  ...many(6, { printer: 'Slow', deliveredOn: '2026-11-09' }),                   // 8 days, on time
  ...many(6, { printer: 'Late', deliveredOn: '2026-11-09', due: '2026-11-05' }),// 8 days, all late
  ...many(2, { printer: 'Few' }),
  ...many(6, { printer: 'RunA', kind: 'running', deliveredOn: '2026-11-21' }),  // different kind: not compared with cut
];
const s = t.lbrScores(rows);
const by = n => s.find(x => x.printer === n);
ok('fastest printer gets all 40 speed points', by('Fast').speedPts === 40, by('Fast').speedPts);
ok('a printer twice as slow gets 20 speed points', by('Slow').speedPts === 20, by('Slow').speedPts);
ok('on-time points fall with late % (all late = 0 of 30)', by('Late').onTimePts === 0 && by('Fast').onTimePts === 30);
ok('score is out of 100 on the 70 measured points: Fast 100, Slow 71 (50 of 70)', by('Fast').score === 100 && by('Slow').score === 71, [by('Fast').score, by('Slow').score]);
ok('ranked best first inside cut', ['Fast', 'Slow', 'Late'].every((n, i) => by(n).rank === i + 1), s.map(x => x.printer + ':' + x.rank));
ok('under 5 deliveries = data kam, no score, no rank', by('Few').few && by('Few').score === null && by('Few').rank === null);
ok('data kam printers are listed after the ranked ones of their kind', s.findIndex(x => x.printer === 'Few') > s.findIndex(x => x.printer === 'Late'));
ok('running is ranked on its own (rank 1, full speed points)', by('RunA').rank === 1 && by('RunA').speedPts === 40);
ok('a printer with no due dates is scored on speed alone', t.lbrScores(many(5, { due: null })).every(x => x.onTimePts === null && x.score === 100));

const arts = t.lbrExportArticles([{ product: 'Pillow', colour: 'Blue', stage: 'QC', pieces: 5, days: 3, median: 2, ideal: 1, unit: 'u', rejectPct: null }]);
ok('articles download: one row per product, colour, stage', arts.rows.length === 1 && arts.cols.length === arts.rows[0].length);
const prn = t.lbrExportPrinters(rows);
ok('printers download: one row per printer, kind, fabric, colour', prn.rows.length === 5 && prn.cols.length === prn.rows[0].length, prn.rows.length);
const ppl = t.lbrExportPeople([{ dept: 'QC', person: 'A', product: 'P', colour: 'C', day: '2026-12-01', pieces: 10, rejected: 1, waste: null, singleDay: true }]);
ok('people download: one row per person, product, colour', ppl.rows.length === 1 && ppl.cols.length === ppl.rows[0].length);
const sc = t.lbrExportScores(s);
ok('score download says data kam / quality pending', sc.rows.some(r => r[9] === 'data kam') && sc.rows.some(r => r[9] === 'quality pending') && sc.cols.length === sc.rows[0].length);
const tot = t.lbrPeopleTotals([{ dept: 'QC', person: 'A', pieces: 200, rejected: 4 }, { dept: 'Stitching', person: 'B', pieces: 95, rejected: 5 }, { dept: 'Cutting', person: 'C', pieces: 50, rejected: 0 }]);
ok('card totals: 3 people, 345 pieces, reject % over QC + stitching (9 of 300 = 3)', tot.people === 3 && tot.pieces === 345 && tot.rejectPct === 3, JSON.stringify(tot));

/* Registration: the tab must be wired in every list that gates it, and must NOT be in a role bundle that hands it out. */
const has = (file, needle) => read(file).includes(needle);
ok('index.html: nav link, pane, and the Reports group lists it', has('index.html', 'id="tabLbr"') && has('index.html', 'id="paneLbr"') && has('index.html', 'data-tabs="rep,pa,ka,lbr"'));
ok('index.html: Labour no longer sits in the Reports drop-down', !/<option value="lab/.test(read('index.html')));
ok('nav.js: opens the page and routes the click', has('app/core/nav.js', "lbrOpen()") && has('app/core/nav.js', "showTab('lbr')") && has('app/core/nav.js', 'lbr: \'paneLbr\''));
ok('factory tab lists (setup, auth, access host) include lbr', ['app/core/setup.js', 'app/core/auth.js', 'app/core/access-host.js'].every(f => has(f, "'lbr'")));
ok('access design offers Labour under Reports', has('app/core/access-design.js', "['lbr', 'Labour']"));
ok('no role bundle hands lbr out (admin only)', !/tabs:[^\]]*'lbr'/.test(read('app/core/r1-roles.js')));
ok('page script is in the build order', /reports\/labour-page\.js/.test(read('app/ORDER')));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
