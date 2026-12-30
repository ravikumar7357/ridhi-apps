/* Reorder plan (src/app/replenishment/reorder-plan.js + public/reorder-plan/): the rows handed to the page, what a save
 * sends, and that the new screen is an addition only.   node tests/reorder-plan-test.js */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

/* ---- the ERP side: rplBuild is pure ---- */
const rplBuild = new Function(read('src/app/replenishment/reorder-plan.js') + '\nreturn rplBuild;')();
const rows = { SP: [
  { sku: 'A-1', asin: 'B0A', parent: 'B0P', color: 'Red', size: '60x90', subcat: 'Tablecloth', status: 'Listed', category: 'A', avgSale: 2.5, avgHist: true,
    last14: 30, last30: 70, last90: 200, totalStock: 400, warehouse: 300, fulfillable: 250, rec: { "Jan '27 Rec.": 50, "Mar '27 Rec.": 20 }, inbReceiving: 5, awdAvail: 6, awdTransit: 7,
    l90amt: 4000.4, lym: [1, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 12], lyw90: 80, lyw30: 20, image: 'https://m.media-amazon.com/images/I/abc.jpg' },
  { sku: 'A-2', color: 'Blue', size: '4.5x4.5x5', subcat: 'Napkin', status: 'Need Listing', category: 'D', last90: 0 },
  { sku: 'GONE', last90: 9 },
], CPC: [{ sku: 'C^1;x', color: 'Red', subcat: 'Tablecloth', last90: 300, avgSale: null }] };
const rd = rplBuild(rows, { msl: { 'A-1': 120 }, hidden: { 'A-2': 1, 'OLD': null }, nonUs: r => r.sku === 'GONE', thumb: u => u + '#t',
  recCols: { SP: ["Mar '27 Rec.", "Jan '27 Rec."], CPC: ["Jan '27 Rec."] }, today: new Date(2027, 0, 5), asOf: '5 Jan 2027', canEdit: false, saved: { hand: { 'A-1': { 24329: 9 } } } });
const sp = rd.SP.split(';').map(s => s.split('^'));
ok(sp.length === 2 && sp[0][0] === 'A-1' && sp[1][0] === 'A-2', 'non-US row left out, best seller first');
ok(sp[0].length === 30, 'a row has 30 fields, has ' + sp[0].length);
ok(sp[0][6] === 'L' && sp[1][6] === 'N' && sp[0][7] === 'A', 'status code and class');
ok(sp[0][8] === '2.5' && sp[0][9] === '1' && sp[0][12] === '200' && sp[0][16] === '120', 'sale average, history flag, L90, MSL');
ok(rd.recL.join('|') === "Jan '27 Rec|Mar '27 Rec" && sp[0][17] === '50' && sp[0][18] === '20' && sp[0][19] === '', 'receipt columns in month order');
ok(sp[0][23] === '5' && sp[0][24] === '6' && sp[0][25] === '7' && sp[0][26] === '4000', 'inbound, AWD, L90 amount');
ok(sp[0][27] === '1,,3,,,,,,,,,12', 'last-year months');
ok(rd.colors.split('|')[+sp[0][3]] === 'Red' && rd.sizes.split('|')[+sp[1][4]] === '4.5x4.5x5' && rd.subs.split('|')[+sp[1][5]] === 'Napkin', 'colour, size, sub-category come back from the lists');
ok(rd.CPC.split('^')[0] === 'C 1 x' && rd.CPC.split('^')[8] === '', 'a SKU cannot break the packing; no average = blank');
ok(rd.H === 'A-2' && rd.IMGU['A-1'].endsWith('#t') && rd.X === 'A-1^^^80^20', 'hidden list, picture, last-year window');
ok(rd.today.join('-') === '2027-0-5' && rd.canEdit === false && rd.saved.hand['A-1'][24329] === 9 && rd.live === 1, 'today, right, saved');

/* ---- a month that is over ---- */
{ const o = rplBuild({ SP: [Object.assign({}, rows.SP[0], { rec: { "Aug '26 Rec.": 6, "Oct '26 Rec.": 108, "Nov '26 Rec.": 135, "Dec '26 Rec.": 9, "Mar '27 Rec.": 20 } })], CPC: [] },
    { today: new Date(2026, 11, 28), recCols: { SP: ["Aug '26 Rec.", "Oct '26 Rec.", "Nov '26 Rec.", "Dec '26 Rec.", "Mar '27 Rec."] } }), f = o.SP.split('^');
  ok(o.recL.join('|') === "Dec '26 Rec|Mar '27 Rec" && f[17] === '9' && f[18] === '20' && f[19] === '', 'no receipt column for a month that is over: ' + o.recL);
  ok(f[29] === '249' && sp[0][29] === '', 'its units are overdue, not a receipt: ' + f[29]);
  const j = rplBuild({ SP: [rows.SP[0]], CPC: [] }, { today: new Date(2027, 1, 1), recCols: { SP: ["Jan '27 Rec.", "Mar '27 Rec."] } });
  ok(j.recL.join() === "Mar '27 Rec" && j.SP.split('^')[29] === '50', 'on the 1st the month before turns overdue'); }

/* ---- today / yesterday ---- */
ok(rd.daily === null, 'no daily sale read: no such columns');
const rd2 = rplBuild(rows, { day: { SP: { day: '2027-01-01', at: '2027-01-01T22:33:00Z', s: { 'a-1': [3, 7], 'A-2': [0, 2] } } }, today: new Date(2027, 0, 2) });
ok(rd2.X.split(';').includes('A-1^3^7^80^20') && rd2.X.split(';').includes('A-2^^2^^'), 'today and yesterday per SKU: ' + rd2.X);
ok(rd2.daily.t === '1 Jan · so far' && rd2.daily.y === '31 Dec', 'the two days are named: ' + JSON.stringify(rd2.daily));

/* ---- the page side: what a change sends ---- */
const sent = []; let onMsg = null; const parent = { postMessage: m => sent.push(m) };
const el = {}, mk = id => el[id] || (el[id] = { style: {}, remove() {}, textContent: '', value: '' });
const win = { parent, addEventListener: (t, f) => { if (t === 'message') onMsg = f; }, dispatchEvent() {}, localStorage: { getItem: () => null, setItem() {} } };
const doc = { getElementById: mk, createElement: () => ({}), body: { appendChild() {} } };
new Function('window', 'document', 'location', 'Event', read('public/reorder-plan/boot.js'))(win, doc, { origin: 'https://erp' }, function () {});
ok(sent[0] && sent[0].type === 'rplan-ready', 'the page asks for its data');
onMsg({ origin: 'https://evil', source: parent, data: { type: 'rplan-data', rd } }); ok(!win.RD, 'data from another site is ignored');
onMsg({ origin: 'https://erp', source: parent, data: { type: 'rplan-data', rd: Object.assign({}, rd, { saved: { mult: { s: { '4%2E5x4%2E5x5': 1.2 } } } }) } });
ok(win.RD && JSON.parse(win.RLS.getItem('reorder.mult')).s['4.5x4.5x5'] === 1.2, 'a saved name with a dot comes back as typed');
win.RLS.setItem('reorder.mult', JSON.stringify({ a: {}, c: { Red: 1.1 }, s: {}, m: { a: {}, c: {}, s: {} } }));
ok(sent.length === 1, 'view only: nothing is sent');
onMsg({ origin: 'https://erp', source: parent, data: { type: 'rplan-data', rd } });        // a second answer is ignored
const win2 = { parent, addEventListener: (t, f) => { if (t === 'message') onMsg = f; }, dispatchEvent() {}, localStorage: null };
sent.length = 0;
new Function('window', 'document', 'location', 'Event', read('public/reorder-plan/boot.js'))(win2, doc, { origin: 'https://erp' }, function () {});
onMsg({ origin: 'https://erp', source: parent, data: { type: 'rplan-data', rd: Object.assign({}, rd, { canEdit: true, saved: { mult: { c: { Red: 1.1 }, s: { '2%2F3 pcs': 1.4 } } } }) } });
win2.RLS.setItem('reorder.mult', JSON.stringify({ a: {}, c: { Red: 1.1, 'Oak Brown': 0.9 }, s: {}, m: { a: {}, c: { Red: { 9: 1.5 } }, s: {} } }));
const p = sent[1] && sent[1].patch;
ok(sent[1] && sent[1].type === 'rplan-save' && sent[1].key === 'mult', 'a multiplier change is sent');
ok(p && p.c && p.c['Oak Brown'] === 0.9 && !('Red' in p.c) && p.s && p.s['2%2F3 pcs'] === null && p.m.c.Red['9'] === 1.5, 'only what changed is sent; a cleared one is null: ' + JSON.stringify(p));
win2.RLS.setItem('reorder.hand', JSON.stringify({ 'A-1': { 24329: 12 } }));
ok(JSON.stringify(sent[2].patch) === '{"A-1":{"24329":12}}', 'a typed projection is sent');

/* ---- an addition only ---- */
const order = read('src/app/ORDER').split(/\r?\n/);
ok(order.includes('replenishment/reorder-plan.js') && order.indexOf('replenishment/reorder-plan.js') > order.indexOf('shopify/creator-orders.js'), 'in ORDER, after the screens it copies');
const src = read('src/app/replenishment/reorder-plan.js');
ok(!/renderRepl\s*\(|saveHidden\s*\(|REPL\.(SP|CPC)\s*=|\.rows\s*=|deleteDoc|updateDoc/.test(src), 'it changes nothing of the Replenishment tab');
ok(/doc\(db, 'repl', 'reorderplan'\)/.test(src) && /\{ merge: true \}/.test(src), 'saves are merges into repl/reorderplan');
for (const f of ['index.html', 'app.js', 'boot.js', 'static.js']) ok(fs.existsSync(path.join(APP, 'public/reorder-plan', f)), 'public/reorder-plan/' + f);
{ const pg = read('public/reorder-plan/index.html'), s = pg.indexOf('id="setBox"'), k = pg.indexOf('class="card kpi"'), u = pg.indexOf('class="note"');
  ok(s > 0 && u > s && u < k && pg.split('class="note"').length === 2, 'the notes are inside Settings, not under the table'); }
ok(/data-why/.test(read('public/reorder-plan/app.js')) && /id="whyBox"/.test(read('public/reorder-plan/index.html')), 'Total Required Qty shows how it was worked out');
ok(!/localStorage\./.test(read('public/reorder-plan/app.js')), 'the page keeps nothing shared in the browser');
{ const js = read('public/reorder-plan/app.js'); ok(js.indexOf("addEventListener('input', subPrune)") > 0 && js.indexOf("addEventListener('input', subPrune)") < js.indexOf("for (const ev of ['input','change'])"), 'ticked sub-categories are cleaned before the redraw'); }
ok(/id=\\?"whyX/.test(read('public/reorder-plan/app.js')) && /#whyBox\.pin/.test(read('public/reorder-plan/index.html')), 'a click keeps the formula card open');
ok(JSON.parse(read('firebase.json')).hosting.headers.some(h => h.source === '/reorder-plan/**' && /no-cache/.test(h.headers[0].value)), 'the page and its scripts are always asked for afresh');
ok(/ly pj">Proj /.test(read('public/reorder-plan/app.js')), 'each month cell shows its projected sale, also when nothing is to be ordered');
{ const js = read('public/reorder-plan/app.js'), i = k => js.indexOf("{k:'" + k + "'");
  ok(i('status') < i('stock') && i('stock') < i('msl') && i('msl') < i('awdT') && i('awdT') < i('day') && i('day') < i('req'), 'stock comes first, as in Replenishment');
  ok(/lockQ\(r, MONTHS\[i\]\)/.test(js) && js.indexOf('lockQ(r, MONTHS[i])') < js.indexOf('const safety = r.p.reduce('), 'a locked month is used before the safety and the required qty'); }
ok(/reorderlock_/.test(src) && !/reorderlock[\s\S]{0,200}delete/.test(src), 'a lock is kept in its own document and never deleted');
ok(rplBuild(rows, { locks: { 24324: { q: { 'A-1': 5 }, at: 'x' } } }).locks[24324].q['A-1'] === 5, 'the locks reach the page');
{ const s = rplBuild(rows, { supply: { india: { 'A-1': 15 }, prod: { 'A-1': { qty: 1488 } }, pack: k => (k === 'A-1' ? 4 : 1) } });
  ok(s.sup === 'A-1^15^1488^4' && rd.sup === undefined && rplBuild(rows, { supErr: 'no' }).supErr === 'no', 'India stock, pieces in production and pack reach the page; not read = said so: ' + s.sup);
  const js = read('public/reorder-plan/app.js');
  ok(/r\.inprod = Math\.floor\(r\.prodPcs \/ r\.pack\)/.test(js) && js.indexOf('r.prodPcs / r.pack') < js.indexOf('r.short = Math.max'), 'pieces become units before the shortage');
  ok(/loadIndiaStock\(\), loadInProdOnce\(\)/.test(src) && /prod: rplAmzProd\(INPROD_ROWS\)/.test(src), 'the same loaders as Replenishment, Amazon orders only'); }
{ const w = {}; new Function('window', read('public/reorder-plan/static.js'))(w);
  ok(w.RD_STATIC.V.split(';').every(s => s.split('^').length >= 13) && Object.keys(w.RD_STATIC).sort().join() === 'V,tg', 'v17 gives the projected qty of twelve months and nothing else');
  { const a = read('public/reorder-plan/app.js'), h = read('public/reorder-plan/index.html'), line = a.match(/const isV = .*/)[0], isV = v => new Function('$', 'V_FIRST', line + ';return isV;')(() => ({ value: v }), 24323);
    ok(isV('mix')({ vApr: true }, { key: 24327 }) && !isV('mix')({ vApr: true }, { key: 24328 }) && !isV('mix')({ vApr: false }, { key: 24324 }) && isV('v17')({ vApr: false }, { key: 24328 }) && !isV('target')({ vApr: true }, { key: 24324 }), 'current = v17 till April only; v17 = every month');
    ok(/id="proj"[^>]*>\s*<option value="mix"/.test(h) && (h.match(/id="proj"/g) || []).length === 1, 'both methods are in the list and the current one stays the default'); }
  { const a = read('public/reorder-plan/app.js'), at = a.indexOf('function v17of('), f = new Function('V_FIRST', 'fmt', a.slice(at, a.indexOf('\n}', at) + 2) + ';return v17of;')(24323, String);
    const v = w.RD_STATIC.V.split(';').find(s => s.startsWith('RTBXRU-327^')).split('^').slice(1).map(Number), r = { v17: v, l90: 90, multM: 1, mmM: Array(12).fill(1) }, mo = (key, days, full) => ({ key, ci: key % 12, days, full });
    ok(f(r, mo(24328, 31, 31)).q === 429 && f(r, mo(24331, 31, 31)).q === 386, "May and Aug '27 are v17's own numbers, not LY x target x trend");
    ok(f(r, mo(24323, 4, 31)).q === 133 / 4 && f(r, mo(24336, 31, 31)).q === f(r, mo(24324, 31, 31)).q, "December is 16 days of plan; January '28 = January '27");
    r.multM = 1.5; ok(f(r, mo(24327, 30, 30)).q === 392 && f(r, mo(24328, 31, 31)).q === 643.5, 'a typed trend counts from May');
    r.multM = 1; r.v17 = null; ok(Math.abs(f(r, mo(24328, 30, 31)).q - 28) < .01, 'a SKU outside v17: last 90 days, less returns'); }
  const js = read('public/reorder-plan/app.js'); ok(/if \(SUP\) \{\n?\r?\n?\s*c\.push\(\{k:'india'/.test(js) && /id="supWarn"/.test(read('public/reorder-plan/index.html')), 'stock not read: no shortage, and the page says so'); }
{ const js = read('public/reorder-plan/app.js'), k = js.indexOf('const isLaunch = '), f = new Function(js.slice(k, js.indexOf(';\n', k) + 1) + 'return isLaunch;')();
  ok(f(19, 19, 943) && f(12, 12, 460), 'a SKU launched in the window a year ago is left out of the trend');
  ok(!f(340, 110, 1098) && !f(300, 290, 500) && !f(0, 0, 900), 'a SKU with a real sale a year ago stays in it'); }
{ const a = read('public/reorder-plan/app.js'), at = a.indexOf('function flow('), flow = new Function(a.slice(at, a.indexOf('\n}', at) + 2) + ';return flow;')(), J = JSON.stringify;
  ok(J(flow([100, 100, 100], 150, [])) === J({ m: [0, 50, 100], av: [150, 50, 0], req: 150 }), 'projected sale less stock, no safety in it');
  ok(flow([100, 100, 100], 150 + 60, []).req === 90, 'AWD Available comes off the requirement');
  ok(J(flow([100, 100, 100], 150, [0, 200])) === J({ m: [0, 0, 0], av: [150, 250, 150], req: 0 }), 'AWD Transit counts from the month it lands');
  ok(J(flow([100, 100, 100], 20, [0, 500])) === J({ m: [80, 0, 0], av: [20, 500, 400], req: 80 }), 'a shortage before it lands stays in its month');
  { const k = a.indexOf('function recOf('), rec = new Function('MONTHS', 'RD', 'MN', 'REC_K', a.slice(k, a.indexOf('\n}', k) + 2) + ';return recOf;')([{ key: 24323 }, { key: 24324 }, { key: 24325 }],
      { recL: ["Dec '26 Rec", "Jan '27 Rec", "Aug '27 Rec"] }, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ['aug', 'oct', 'nov'])({ aug: 5, oct: 7, nov: 9 });
    ok(rec.map(o => o.i + ':' + o.q).join() === '1:7,-1:9', 'a Rec of this month is stock now, of a later month counts from it, after the plan not at all: ' + J(rec)); }
  ok(!/safety/.test(a.slice(a.indexOf('r.rec = recOf(r)'), a.indexOf('r.risk ='))), 'safety stock is in neither the required qty nor the shortage');
  const i = a.indexOf('function awdIdx('), idx = new Function('MONTHS', 'START', a.slice(i, a.indexOf('\n}', i) + 2) + ';return awdIdx;')([{ key: 24323 }, { key: 24324 }, { key: 24325 }], new Date(2026, 11, 27));
  ok(idx({ awdT: 5, awdDay: null }) === 1 && idx({ awdT: 5, awdDay: 2 }) === 0 && idx({ awdT: 5, awdDay: -9 }) === 0 && idx({ awdT: 5, awdDay: 40 }) === 2 && idx({ awdT: 5, awdDay: 400 }) === -1 && idx({ awdT: 0 }) === -1, 'landing month: no date = next month, past = now, after the plan = not counted');
  const d = rplBuild({ SP: [{ sku: 'T1', awdTransit: 7, inflow: { awdDay: 12 } }, { sku: 'T2', awdTransit: 7 }], CPC: [] }, {}).SP.split(';').map(s => s.split('^')[28]);
  ok(d.includes('12') && d.includes(''), 'the arrival day reaches the page'); }
/* ---- 28 Dec: Amazon orders only, the cards, hidden for part of the year ---- */
{ const amz = new Function(src + '\nreturn rplAmzProd;')(), o = amz([{ sku: 'a-1', qty: 5, orderNo: 'AMZ-011226-01-SEA' }, { sku: 'A-1', qty: '7', orderNo: 'amz-1' }, { sku: 'A-1', qty: 90, orderNo: 'SHP-5607' },
    { sku: 'A-2', qty: 9, orderNo: 'SPY-1' }, { sku: 'A-2', qty: 9, orderNo: 'B2B-1' }, { sku: 'A-2', qty: 9, orderNo: 'ONL-1' }, { sku: '', qty: 3, orderNo: 'AMZ-1' }, null]);
  ok(JSON.stringify(o) === '{"A-1":{"qty":12}}' && JSON.stringify(amz(null)) === '{}', 'In Production = Amazon orders only: ' + JSON.stringify(o));
  const js = read('public/reorder-plan/app.js'), pick = (n, args, vals) => { const i = js.indexOf('function ' + n + '('); return new Function(...(args || []), js.slice(i, js.indexOf('\n}', i) + 2) + ';return ' + n + ';')(...(vals || [])); };
  const late = pick('seaLate'), M = [{ end: 3, late: true }, { end: 34, late: true }, { end: 93, late: true }, { end: 123, late: false }];
  ok(late([5, 10, 20, 99], M, 0, 65) === 35, 'every short unit before the lead time ends counts, later ones do not');
  ok(late([5, 10, 20, 99], M, 12, 65) === 23, 'India stock helps only a month a sea shipment of now can reach');
  ok(late([5, 10, 20, 99], M, 500, 65) === 15, 'and never the months before that');
  const left = pick('leftAfter'), m30 = Array(8).fill({ days: 30 });
  ok(left(Array(8).fill(10), m30, 100, [], 180) === 40 && left(Array(8).fill(10), m30, 100, [], 45) === 85, 'stock less the sale of the days asked for');
  ok(left(Array(8).fill(10), m30, 5, [0, 100], 180) === 50, 'what lands later cannot serve the sale before it');
  ok(left(Array(8).fill(10), m30, 0, [0, 0, 0, 0, 0, 0, 70], 180) === 0, 'what lands after the 6 months is not in the excess');
  const ly = pick('vsLy'), r = ly([10, 60, 60], [{ ci: 11, days: 15, full: 30 }, { ci: 0, days: 31, full: 31 }, { ci: 1, days: 28, full: 28 }], [30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20]);
  ok(r[0] === 70 && r[1] === 40, 'only months with a sale last year, a part month against its part: ' + r);
  const i = js.indexOf('const schOf ='), s = new Function('SCH', 'skuKey', js.slice(i, js.indexOf('const isHid =')) + ';return { schOf, inYear, offM };')({ X: 101206, W: 110208 }, v => String(v).toUpperCase());
  ok(JSON.stringify(s.schOf('x')) === '{"f":10,"t":12,"s":6}' && s.schOf('Y') === null, 'a schedule is read back from its number');
  ok(s.offM('X', 9) && !s.offM('X', 10) && !s.offM('X', 12) && s.offM('X', 1) && !s.offM('Y', 1), 'a projection only in the months of sale');
  ok(!s.offM('W', 12) && !s.offM('W', 2) && s.offM('W', 3) && s.inYear(1, 8, 2) && !s.inYear(5, 8, 2), 'a season can go round the new year');
  ok(js.indexOf('if (offM(r.sku, m.ci + 1)) return 0;') > 0 && js.indexOf('let SCH') < js.indexOf('function calc()'), 'the schedule is used in the calculation');
  const h = read('public/reorder-plan/index.html'); ok(['nosea', 'noq', 'excess', 'x2'].every(k => h.includes('<option value="' + k + '"') && js.includes("card('" + k + "'")), 'each card has its own choice in the Show list');
  ok(/reorder\.hs': 'hs'/.test(read('public/reorder-plan/boot.js')) && /d\.key === 'hs'/.test(src) && /hs: d\.hs \|\| \{\}/.test(src), 'a schedule is saved and read back'); }
{ const a = read('public/reorder-plan/app.js'), i = a.indexOf('function useOf('), u = new Function(a.slice(i, a.indexOf('\n}', i) + 2) + ';return useOf;')(), J = JSON.stringify;
  ok(J(u([59, 170, 251], 20, 365)) === J({ ui: [20, 0, 0], up: [39, 170, 156], sm: [0, 0, 95] }), 'India stock, then production, the earliest month first; the rest is still to be produced');
  ok(J(u([5, 0, 7], 0, 0)) === J({ ui: [0, 0, 0], up: [0, 0, 0], sm: [5, 0, 7] }), 'nothing in hand: the whole shortage is to be produced');
  const f0 = a.indexOf('function monCell('), cellOf = SUP => new Function('fmt', 'esc', 'SUP', a.slice(f0, a.indexOf('\n}', f0) + 2) + a.match(/function lyOf.*/)[0] + ';return monCell;')(String, String, SUP),
    r = { m: [59, 0], ui: [20, 0], up: [39, 0], sm: [0, 0], av: [95, 0], p: [153, 0], ly: [113, 0], inprod: 365 }, c = cellOf(true)(r, { label: "Jan '27", ci: 0 }, 0);
  ok(/Short <b>59</.test(c) && c.includes('India 20 + Prod 39') && c.includes('Stk 95') && c.includes('Proj 153') && c.includes('LY 113'), 'a month cell: shortage, what covers it, stock, last year, projection');
  ok(!/India|Prod/.test(cellOf(false)(r, { label: 'Jan', ci: 0 }, 0)), 'ERP stock not read: the cell says nothing of India stock or production');
  ok(!/Short/.test(cellOf(true)(r, { label: 'Feb', ci: 1 }, 1)), 'a month the stock covers does not say Short');
  const h = read('public/reorder-plan/index.html'), p = read('src/app/replenishment/reorder-plan.js');
  ok(!h.includes('id="grp"') && !a.includes("$('grp')") && /id="sumBox" hidden/.test(h) && ['setBtn', 'xlsx', 'svS', 'sumBtn', 'kpiW'].every(k => h.split('id="' + k + '"').length === 2), 'compact page: every control is there once, the brand summary starts closed');
  ok(["what: 'settings'", "what: 'xlsx'"].every(k => p.includes(k)) && a.includes("'rplan-do'"), 'Settings and Export Excel on the ERP line reach the page'); }
ok(/data-cps=/.test(read('public/reorder-plan/app.js')) && /closest\('\.cps'\)/.test(read('public/reorder-plan/app.js')), 'a click on a SKU copies it');
ok(read('public/index.html').includes('tabRplan'), 'the assembled page has the new tab');

console.log(fails ? `${fails} of ${n} FAILED` : `reorder-plan: all ${n} checks passed`);
process.exit(fails ? 1 : 0);
