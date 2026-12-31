/* Greige Desk → To printer, the three steps (Printer → SKU → Orders). Runs the page's own code with made-up lines; nothing is read or saved anywhere.
 * What must hold: a challan is for one printer only; picks of the other printers stay; no more cloth than the shelf has; a line that cannot go is never sent;
 * what changed while the person was picking is dropped and said.   node tests/greige-steps-test.js   (GD_FILE=<a broken greige-desk.js> for the teeth check) */
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(process.env.GD_FILE || __dirname + '/../src/app/flow/greige-desk.js', 'utf8');
let pass = 0, fail = 0;
const ok = (name, good, got) => { if (good) { pass++; } else { fail++; console.log('  FAIL ' + name + (got === undefined ? '' : ' — got ' + JSON.stringify(got))); } };

const R = (no, key, qty, o) => ({ r: Object.assign({ orderNo: no, sku: 'S-A', qty, orderDate: '2026-11-20', prn: 'p1', prnName: 'Bagru', size: '60x60' }, o || {}), s: { key, route: 'print', plan: { fabric: { name: (o || {}).fabric === undefined ? 'Sheeting 62' : o.fabric } } } });
/* 'Sheeting 62' has 20 m, Percale 100 m; every piece takes 2 m */
const ROWS = () => [
  R('SHP-1', 'k1', 4), R('SHP-2', 'k2', 3, { orderDate: '2026-10-01' }), R('ONL-3', 'k3', 2, { sku: 'S-B' }),
  R('ONL-4', 'k4', 5, { prn: 'p2', prnName: 'Akshar', fabric: 'Percale', sku: 'S-A' }), R('AMZ-5', 'k5', 1, { prn: '', prnName: '' }), R('AMZ-6', 'k6', 40, { sku: 'S-BIG' }), R('AMZ-7', 'k7', 1, { fabric: '' }), R('AMZ-8', 'k8', 1, { noCloth: true })];

function mk(rows, o) {
  o = o || {};
  const L = {}, calls = { review: 0, said: [], alerts: [], rendered: 0 };
  const ctx = { calls, L, console: { error() {}, warn() {}, log: console.log }, setTimeout: (f, ms) => (ms === 150 ? f() : setTimeout(f, ms)), clearTimeout, ARMED: { id: '', t: null }, armed: () => { calls.asked = (calls.asked || 0) + 1; return !o.unsure; }, meUser: () => ({ id: o.who || 'a' }), UI: { tab: 'prn', q: '' }, lmToday: () => '2026-11-30', flowRemDays: (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, INV_CSS: '',
    esc: x => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), nf: x => String(Math.round(x)), m1: x => (+x || 0).toFixed(1), fmtD: d => d,
    plural: (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), uniq: a => [...new Set(a)], lmMatch: () => true, r2: x => Math.round((x || 0) * 100) / 100, th: () => '', emptyRow: () => '',
    gdFlowReady: () => o.ready !== false, gdPpcMap: () => (o.noFlow ? null : o.ready === false ? { __loading: true } : {}), gdPrinterStockForget() { calls.forgot = true; }, gdToFlow: v => { calls.flow = v; },
    alert: m => calls.alerts.push(m), lmSay: (k, m) => calls.said.push(k + ': ' + m), flowRfdStock: n => ({ 'Sheeting 62': 20, Percale: 100 }[n] || 0),
    $: () => null, document: { addEventListener: (k, f) => { (L[k] = L[k] || []).push(f); }, querySelectorAll: () => [], querySelector: () => null, activeElement: null }, window: { addEventListener() {}, innerWidth: 1536, innerHeight: 800, sessionStorage: o.store },
    flowScreenAllowed: () => (o.noAccess ? [] : [['drfd']]), flowRows: () => rows, flowInView: () => true, flowCpActive: k => (o.cp || {})[k] || null, FLOW: { dem: o.cp || {}, ch: o.ch || {} }, FLOW_SH: null,
    flowRfdCover: () => ({ line: {} }), flowShVen: c => ({ code: c }), flowShVname: c => c,
    flowShLine: x => ({ x, key: x.s.key, pcs: x.r.qty, metres: x.r.qty * 2, printer: x.r.prn, printerName: x.r.prnName, perPc: x.r.noCloth ? 0 : 2 }), flowShKind: l => (l.x.r.cut ? 'cut' : 'run'),
    flowShWhyNot: (S, l) => (l.perPc > 0 ? (l.printer ? '' : 'PPC has not given it a printer yet — PPC sets it first') : 'No cloth per piece on its master row — add it there first'),
    flowShReviewOpen() { calls.review++; }, flowShCommit() {}, flowChallanPrint: no => { calls.printed = no; return ''; },
    flowChUnit: () => 'm', flowChSent: l => l.metres, flowChRecv: c => c.back || {}, flowChMoved: () => false, pslSlot: () => '' };
  vm.createContext(ctx);
  const dm = fs.readFileSync(__dirname + '/../src/app/flow/flow-demand.js', 'utf8');
  vm.runInContext(dm.slice(dm.indexOf('const flowIsShpOrder'), dm.indexOf('function flowRfdCover(')), ctx);
  vm.runInContext(src.slice(src.indexOf('var CU_BOARDS'), src.indexOf("/** What PPC's demand asks of this fabric")), ctx);
  /* the desk's own order of things: UI.invView is set just above the block; render() draws this page */
  vm.runInContext("UI.invView = 'fab'; UI.invBoard = 'all'; UI.cuSel = {}; UI.cuKind = 'run'; UI.cuFrom = UI.cuTo = UI.cuPrn = UI.cuQ = UI.cuOnly = UI.cuType = UI.cuSort = UI.cuGroup = ''; UI.cuTab = 'pend'; UI.cuRep = false; UI.st.by = '" + (o.by || 'sku') + "'; function render() { calls.rendered++; calls.html = renderPrn(); } wireSteps(); render();", ctx);
  const run = code => vm.runInContext(code, ctx);
  const press = (act, v, more) => { const el = { disabled: false, getAttribute: k => (k === 'data-st' ? act : k === 'data-v' ? v : (more || {})[k] || null) }; L.click.forEach(f => f({ target: { closest: s => (s === '[data-st]' ? el : null) }, shiftKey: !!(more || {}).shift })); return calls.html; };
  const type = (k, value) => ['input', 'change'].forEach(kind => L[kind].forEach(f => f({ target: { value, getAttribute: a => (a === 'data-stin' ? k : null) } })));
  const picked = () => Object.keys(run('UI.stSel')).sort().join();
  const orders = () => (calls.html.match(/data-key="o[^"]+"/g) || []).map(x => x.slice(11, -1)).join();
  return { ctx, calls, run, press, type, picked, orders, L };
}

console.log('== the page ==');
{
  const p = mk(ROWS()), h = p.calls.html;
  ok('opens on the first printer by name, with its lines only', p.run('UI.st.prn') === 'p2' && p.orders() === 'k4', [p.run('UI.st.prn'), p.orders()]);
  p.press('printer', 'p1');
  ok('a printer shows its orders, oldest first, then by order number; those that cannot go come after them', p.orders() === 'k2,k3,k1,k6,k7,k8', p.orders());
  ok('each printer has its count of what can go; lines with no printer have a card of their own, last', /data-v="p1"[^]*?st-k">3</.test(p.calls.html) && /st-av">\?<\/i><span class="st-t"><b>No printer<\/b><small><span class="st-k">1<\/span> · ask PPC</.test(p.calls.html) && (p.calls.html.match(/data-st="printer" data-v="[^"]*"/g) || []).join() === 'data-st="printer" data-v="p2",data-st="printer" data-v="p1",data-st="printer" data-v="-"');
  ok('SKUs: the one with most orders first', p.calls.html.indexOf('data-st="tile" data-v="S-A"') < p.calls.html.indexOf('data-st="tile" data-v="S-B"'));
  ok('two tabs: 4 to send, 0 sent; no On hold anywhere', /To send<b>4</.test(h) && /Sent<b>0</.test(h) && !/On hold/i.test(h));
  ok('nothing is picked to begin with, and Send is off', p.picked() === '' && /st-go"[^>]* disabled/.test(h));
  const steps = html => (html.match(/st-no[^"]*">\d/g) || []).map(x => x.slice(-1) + (/ st-done"/.test(x) ? '+' : '')).join(' ');
  ok('the four steps are numbered; only the printer is done to begin with, and the bar says what to do', steps(h) === '1+ 2 3 4' && /Tap a SKU, or tick orders/.test(h), steps(h));
  ok('a printer card says its name, initials and how many are to send', /st-av">BA?<\/i><span class="st-t"><b>Bagru<\/b><small><span class="st-k">3<\/span> to send</.test(h));
  ok('printer, SKU, orders and Send are one panel', (h.match(/st-panel"/g) || []).length === 1 && h.indexOf('st-panel"') < h.indexOf('id="stP"') && h.indexOf('id="stO"') < h.indexOf('st-bar'));
  { const q = mk(ROWS()); q.press('tileall'); ok('…with orders picked all four are done, and the hint is gone', steps(q.calls.html) === '1+ 2+ 3+ 4+' && !/Tap a SKU/.test(q.calls.html), steps(q.calls.html)); }
  ok('while the orders are being read it says so', /Loading the orders/.test(mk([], { ready: false }).calls.html));
  ok('without the flow in the app it says so', /not in this app/.test(mk([], { noFlow: true }).calls.html));
  ok('no line at all: no crash, nothing to pick', /Nothing here/.test(mk([]).calls.html));
  {
    const row = (html, k) => (new RegExp('<tr data-st="pick"[^>]*data-key="o' + k + '"[^]*?</tr>').exec(html) || [''])[0], full = mk(ROWS()); full.ctx.flowChItem = () => 'Round Tablecloth · Coral Pink · 72 Round'; full.ctx.flowPrintTxt = w => '<b>' + w.code + '</b>';
    full.run('var was = flowShLine; flowShLine = function (x) { return Object.assign(was(x), { print: { code: "FP-7" }, priority: "P1" }); }'); full.press('printer', 'p1'); full.run('render()'); const r = row(full.calls.html, 'k2');
    ok('a row explains the product: SKU, priority, what it is, its print', />S-A<\/b>/.test(r) && />P1</.test(r) && />Round Tablecloth · Coral Pink · 72 Round</.test(r) && /Print: <b>FP-7<\/b>/.test(r), r);
    ok('…its order and how long it waits, its cloth against the shelf, its pieces', />60 days</.test(r) && /2026-10-01/.test(r) && />Sheeting 62</.test(r) && /Needs <b>6.0 m<\/b> · Shelf 20 m/.test(r) && />3<\/span>/.test(r) && /2.0 m each/.test(r));
    ok('…and that it is ready', /Ready to send</.test(r)); ok('without those words in the app the size stands there', />60x60</.test(row(mk(ROWS()).press('printer', 'p1'), 'k2')));
  }
}

console.log('== what cannot go ==');
{
  const p = mk(ROWS()); p.press('printer', 'p1'); const h = p.calls.html, none = mk(ROWS()).press('printer', '-');
  ok('each says why in a word or two', />No fabric</.test(h) && />Metres not set</.test(h) && />No cloth</.test(h) && />No printer</.test(none));
  ok('…and in full under it', /title="Needs 80.0 m, the shelf has 20.0 m">60.0 m short</.test(h) && />No RFD fabric set on its plan in PPC</.test(h) && />PPC sets it first</.test(none));
  ok('…red only for no cloth', /st-pill st-bad">No cloth</.test(h) && /st-pill st-amber">No fabric</.test(h) && /st-pill st-amber">No printer</.test(none));
  ok('it has no tick box, and a screen reader hears that it cannot go', (h.match(/st-tick st-notick"/g) || []).length >= 3 && /aria-disabled="true" aria-label="AMZ 6[^"]*cannot go: No cloth/.test(h));
  p.press('pick', null, { 'data-i': '3' }); ok('a tap on it picks nothing and says why', p.picked() === '' && /warn: No cloth: 60.0 m short/.test(p.calls.said.join()), [p.picked(), p.calls.said]);
  p.press('all'); ok('Pick all shown, Pick all, shift and its SKU leave it out too: it is never picked, not even until the next reading', p.picked() === 'k1,k2,k3' && !/cannot go now/.test(p.calls.html) && p.run('stPick(ST.data.all, true); Object.keys(UI.stSel).sort().join()') === 'k1,k2,k3,k4');  p.run('delete UI.stSel.k4'); p.press('all'); p.press('tileall'); ok('…', p.picked() === 'k1,k2,k3'); p.press('tileall'); p.press('pick', null, { 'data-i': '0' }); p.press('pick', null, { 'data-i': '5', shift: true }); p.press('pick', null, { 'data-i': '2' }); ok('…', !/k[678]/.test(p.picked()), p.picked()); p.run('UI.stSel = {}; ST.last = null; render()');
  p.press('tile', 'S-BIG'); ok('a SKU with nothing that can go: a tap shows it, picks nothing', p.orders() === 'k6' && p.picked() === ''); p.run('render()'); ok('…also after a refresh', p.orders() === 'k6'); p.press('tile', 'S-BIG'); ok('…a second tap shows all again', p.orders() === 'k2,k3,k1,k6,k7,k8', p.orders());
  { const q = mk(ROWS()); q.press('printer', '-'); q.press('tileall'); q.press('send'); ok('the No printer card: nothing can be picked or sent', q.picked() === '' && q.calls.review === 0 && /st-go"[^>]* disabled/.test(q.calls.html) && /data-st="tileall"[^>]* disabled/.test(q.calls.html)); }
  ok('the page opens on a printer that has something to send', mk([R('A-1', 'x', 40), R('A-2', 'y', 1, { prn: 'p9', prnName: 'Zari' })]).run('UI.st.prn') === 'p9');
  p.press('type', 'cut'); ok('nothing under a filter: said, with a button that clears it', /data-st="clear" data-key="stclear2"[^>]*>Clear filters<\/button>Nothing under these filters/.test(p.calls.html)); p.press('type', ''); ok('…gone once the filter is off', /AMZ-6/.test(p.calls.html) && !/stclear2/.test(p.calls.html));
}

console.log('== picking ==');
{
  const p = mk(ROWS()); p.press('printer', 'p1');
  p.press('tile', 'S-A');
  ok('a tap on a SKU picks all its orders at this printer only, and shows only that SKU, what cannot go last', p.picked() === 'k1,k2' && p.orders() === 'k2,k1,k7,k8', [p.picked(), p.orders()]);
  p.press('tile', 'S-B'); ok('a second SKU joins it', p.picked() === 'k1,k2,k3' && p.orders() === 'k2,k3,k1,k7,k8', p.orders());
  p.press('tile', 'S-A'); ok('tapping again lets them go', p.picked() === 'k3' && p.orders() === 'k3');
  p.press('printer', 'p2'); p.press('tileall');
  ok('Pick all is this printer\'s; the other printer\'s picks stay', p.picked() === 'k3,k4' && /st-k">1 of 1</.test(p.calls.html) && /st-k">1 of 3</.test(p.calls.html), p.picked());
  ok('the bar counts this printer only', /st-big">1 order</.test(p.calls.html) && /Send to Akshar/.test(p.calls.html));
  p.press('none'); ok('Clear lets go of this printer\'s picks only', p.picked() === 'k3');
  p.press('printer', 'p1'); p.press('none'); p.press('pick', null, { 'data-i': '0' }); p.press('pick', null, { 'data-i': '2', shift: true });
  ok('shift picks the rows between', p.picked() === 'k1,k2,k3', p.picked());
  p.press('all'); ok('the head tick lets go of all shown', p.picked() === '');
  p.press('tile', 'S-A'); p.press('pick', null, { 'data-i': '0' }); p.press('tile', 'S-A');
  ok('a tap on a SKU with one order unticked does not put that order back', p.picked() === '', p.picked());
  const q = mk(ROWS(), { unsure: true }); q.press('printer', 'p1'); q.press('tileall'); q.press('none');
  ok('Unpick asks first when there is more than one order', q.picked() === 'k1,k2,k3' && q.calls.asked === 1 && />Unpick 3</.test(q.calls.html));
}

console.log('== filters ==');
{
  const p = mk(ROWS()); p.press('printer', 'p1');
  p.type('q', 'onl-3'); ok('looking in SKUs, an order number is not found, but a button says where it is', /data-st="by" data-v="no"[^>]*>In Order ID: 1</.test(p.calls.html) && p.orders() === '', p.orders()); p.press('by', 'no'); ok('search by order', p.orders() === 'k3', p.orders());
  p.type('q', 'ONL-4'); ok('an order at another printer: the page goes to that printer', p.run('UI.st.prn') === 'p2' && p.orders() === 'k4');
  p.type('q', 'nothing like it'); ok('nothing found: the printer stays', p.run('UI.st.prn') === 'p2' && /Not found/.test(p.calls.html));
  p.type('q', 'amz-5'); ok('an order that cannot go is found like any other: counted, shown, with its reason', /To send<b>1</.test(p.calls.html) && p.orders() === 'k5' && p.run('UI.st.prn') === '-', p.orders());
  p.type('q', ''); p.press('printer', 'p1'); p.type('board', 'shp'); ok('board', p.orders() === 'k2,k1');
  p.press('all'); p.type('board', 'onl'); ok('a pick hidden by a filter is still picked and still counted', p.picked() === 'k1,k2' && /st-big">2 orders</.test(p.calls.html), p.picked());
  ok('…and the bar says how many are not shown', />\+2 not shown</.test(p.calls.html));
  p.press('hidden'); ok('…a press shows every pick and nothing else', p.orders() === 'k2,k1' && !/not shown/.test(p.calls.html), p.orders());
  p.press('by', 'sku'); p.press('tile', 'S-B'); ok('…until something else is chosen', p.orders() === 'k3', p.orders());
}

console.log('== cloth ==');
{
  const p = mk(ROWS().concat([R('ONL-9', 'k9', 5, { orderDate: '2026-11-29' })])); p.press('printer', 'p1'); p.press('tileall');
  ok('28 m picked of 20: said in words and red, Send off, how many to take out', /st-cl bad"[^>]*>Sheeting 62 short 8.0 m</.test(p.calls.html) && /st-go"[^>]* disabled/.test(p.calls.html) && />Take out 1</.test(p.calls.html));
  ok('…and step 4 is not shown as done', /st-no">4</.test(p.calls.html));
  p.run('stSend()'); ok('…and sending is refused however it is pressed', p.calls.review === 0 && /err: Not enough cloth/.test(p.calls.said.join()));
  p.press('fit'); ok('Take out: cloth in the app\'s order, the newest let go, said and marked', p.picked() === 'k1,k2,k3' && /1 order taken out/.test(p.calls.said.join()) && /data-key="ok9"[^>]*class=" out"/.test(p.calls.html), p.picked());
  ok('…now Send is on', !/st-go"[^>]* disabled/.test(p.calls.html));
  /* two printers want the same cloth; one is sent */
  const rows = [R('SHP-1', 'k1', 8), R('SHP-2', 'k2', 8, { prn: 'p2', prnName: 'Akshar' }), R('SHP-3', 'k3', 1, { prn: 'p3', prnName: 'Zari' })], q = mk(rows);
  q.run('UI.stSel = { k1: true, k2: true }'); q.ctx.flowRfdStock = () => 4; q.run('render()');
  ok('picks whose cloth is used up elsewhere: said until pressed', q.picked() === '' && /data-st="lost"[^>]*>2 picks cannot go now/.test(q.calls.html));
  ok('…and the note is gone', !/cannot go now/.test(q.press('lost')));
}

(async () => {
  console.log('== sending ==');
  {
    const p = mk(ROWS()); p.press('printer', 'p2'); p.press('tileall'); p.press('printer', 'p1'); p.press('tileall'); p.press('send');
    const S = p.ctx.FLOW_SH;
    ok('the review opens with this printer\'s lines only', p.calls.review === 1 && S.lines.map(l => l.key).sort().join() === 'k1,k2,k3' && S.lines.every(l => l.printer === 'p1'), S && S.lines.map(l => l.key));
    ok('nothing is let go before the review says yes', p.picked() === 'k1,k2,k3,k4');
    S.after('', 'refused by the server'); ok('refused: the picks stay and the reason is shown', p.picked() === 'k1,k2,k3,k4' && /refused by the server/.test(p.calls.said.join()));
    S.after('RFD-1', ''); ok('made: this printer\'s picks go, the other printer\'s stay', p.picked() === 'k4' && /Challan RFD-1 made/.test(p.calls.said.join()), p.picked());
  }
  {
    const kept = {}, store = { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); } }, p = mk(ROWS(), { store }); p.press('printer', 'p1'); p.press('tile', 'S-A');
    const again = mk(ROWS(), { store });
    ok('a reload keeps the picks, and opens on the printer that has them', again.picked() === 'k1,k2' && again.run('UI.st.prn') === 'p1', [again.picked(), again.run('UI.st.prn')]);
    ok('…but not for another person', mk(ROWS(), { store, who: 'b' }).picked() === '');
    ok('…and a store that cannot be read is no trouble', mk(ROWS(), { store: { getItem() { throw new Error('off'); }, setItem() { throw new Error('off'); } } }).picked() === '');
  }
  {
    const rows = [R('SHP-1', 'k1', 1, { prnName: 'B' }), R('SHP-2', 'k2', 1, { prn: 'p2', prnName: 'A' }), R('SHP-3', 'k3', 1, { prn: 'p3', prnName: 'C' })], p = mk(rows);
    p.press('printer', 'p3'); p.press('tileall'); p.press('printer', 'p1'); rows.splice(0, 1); p.run('render()');
    ok('a printer all sent: on to the one whose picks are waiting, not the first by name', p.run('UI.st.prn') === 'p3', p.run('UI.st.prn'));
    const FOUR = [['A R Textile Printer', '#8474B0'], ['Choudhary Hand Block', '#B5708F'], ['RBP-Bagru', '#6A9468'], ['SS Hand Block', '#5592AE']];
    const many = mk(Array.from({ length: 14 }, (x, i) => R('SHP-' + i, 'k' + i, 1, { prn: 'v' + i, prnName: i > 9 ? FOUR[i - 10][0] : 'P' + i }))), hue = many.run('ST.data.hues');
    ok('the four fixed printers have their own colours, whatever their codes', FOUR.every((f, i) => hue['v' + (10 + i)] === f[1]), JSON.stringify(hue));
    ok('…with ten more printers, 14 colours', new Set(Object.values(hue)).size === 14);
    ok('…a name written a little differently is the same printer; a different firm is not', many.run("stHues(['x'], { x: 'Ar Textile  PRINTER' }).x") === '#8474B0' && many.run("stHues(['x'], { x: 'A R Textile Prints' }).x") !== '#8474B0');
    ok('…nobody else gets one of the four, even while they have no orders; six others use only the colours that are easy to tell apart', many.run("Object.values(stHues(['a','b','c','d','e','f'])).every(function (h) { return ST_HUES.indexOf(h) >= 0 && ['#8474B0','#B5708F','#6A9468','#5592AE'].indexOf(h) < 0; })"));
    { const m = mk([R('SHP-1', 'k1', 1, { prn: 'VND001', prnName: 'RBP-Bagru' })]); ok('…and the page wears it', /id="stPage" style="--pc:#6A9468/.test(m.calls.html)); }
    ok('25 printers: every one has a colour', many.run("Object.values(stHues(Array.from({ length: 25 }, function (x, i) { return 'z' + i; }))).every(function (h) { return /^#[0-9A-F]{6}$/.test(h); })"));
  }
  {
    const rows = ROWS(), p = mk(rows); p.press('printer', 'p1'); p.press('tile', 'S-A'); rows.splice(0, 1); p.press('send');
    ok('a line somebody else sent meanwhile: said, dropped, nothing opened', p.calls.review === 0 && p.picked() === 'k2' && /1 line can no longer go/.test(p.calls.said.join()), [p.picked(), p.calls.said]);
    p.press('send'); ok('…the next press sends what is left', p.calls.review === 1);
  }
  {
    const rows = ROWS(), p = mk(rows); p.press('printer', 'p1'); p.press('tile', 'S-A'); rows.splice(0, 2); p.run('render()');
    ok('a SKU whose orders are all gone no longer hides the rest', p.orders() === 'k3,k6,k7,k8', p.orders());
  }
  {
    const rows = ROWS(); rows[0].r.__t = 1; const p = mk(rows); p.press('printer', 'p1'); p.press('tileall'); p.press('send');
    ok('a test order and a real one never share a challan', p.calls.review === 0 && /test order and a real one/.test(p.calls.said.join()));
    const q = mk(ROWS(), { noAccess: true }); q.press('printer', 'p1'); q.press('tileall'); q.press('send');
    ok('without Demand → RFD access nothing is sent, and it says so', q.calls.review === 0 && /access/.test(q.calls.said.join()));
  }
  {
    const cp = { c1: { status: 'cut', orderNo: 'SHP-90', sku: 'S-CUT', size: '20x20', orderDate: '2026-11-01', pcs: 30, perPc: 1, metres: 30, fabric: 'Sheeting 62', printer: { code: 'p1', name: 'Bagru' } } };
    const rows = ROWS().concat([R('SHP-90', 'c1', 30, { sku: 'S-CUT' })]), p = mk(rows, { cp }); p.press('printer', 'p1');
    ok('cut pieces are in the list, marked Cut', /<tr[^>]*data-key="oc1"[^]*?>Cut<[^]*?Already cut, cloth given/.test(p.calls.html));
    p.press('type', 'cut'); ok('Cut shows only them', p.orders() === 'c1', p.orders()); p.press('type', '');
    let asked = null, answer = null; p.ctx.flowCpMakeMany = async keys => { asked = keys.join(); return answer; };
    p.press('tileall'); ok('cut and running picked together: two challans are said before Send', /2 challans: Cut 1 · Running 3</.test(p.calls.html)); ok('cut pieces take no more cloth from the shelf', /Sheeting 62: 18.0 of 20.0 m/.test(p.calls.html));
    p.press('send'); await new Promise(setImmediate);
    ok('saying no to the cut pieces sends nothing and keeps every pick', asked === 'c1' && p.calls.review === 0 && p.picked() === 'c1,k1,k2,k3', p.picked());
    answer = { ok: true, text: 'Challan 7 made' }; p.press('send'); await new Promise(setImmediate);
    ok('yes: cut pieces on their own challan, then the review holds the running cloth only', p.calls.review === 1 && p.ctx.FLOW_SH.lines.map(l => l.key).sort().join() === 'k1,k2,k3' && p.picked() === 'k1,k2,k3', p.picked());
    ok('…with no false word that lines changed meanwhile', p.calls.alerts.length === 0, p.calls.alerts);
    let done; asked = 0; p.ctx.flowCpMakeMany = () => { asked++; return new Promise(r => { done = r; }); }; p.run('render()'); p.run('UI.stSel = { c1: true }'); p.press('send'); p.press('send');
    ok('a second press while a challan is being saved does nothing', asked === 1); done(null); await new Promise(setImmediate);
  }

  console.log('== how much there is, how much can go ==');
  {
    const cell = (p, k) => { const m = new RegExp('data-key="stsum' + k + '"[^>]*><b class="st-k">(\\d+)</b><span>([^<]*)</span><small>([^<]*)<').exec(p.calls.html); return m ? m.slice(1).join('|') : ''; };
    /* Bagru: 28 m wanted of 20 m on the shelf, one order that needs 80 m by itself, one with no metres set */
    const p = mk(ROWS().concat([R('ONL-9', 'k9', 5, { orderDate: '2026-11-29' })])); p.press('printer', 'p1');
    ok('every line of the printer is in one place only, and they add up to the total', [cell(p, 'all'), cell(p, 'can'), cell(p, 'wait')].join(' / ') === '7|Total|56 pcs · 112 m / 3|Can send now|9 pcs · 18 m / 4|Cannot go yet|2 short of cloth · 2 to fix', [cell(p, 'all'), cell(p, 'can'), cell(p, 'wait')]);
    ok('the order the shelf is short for says so on its row, with what is left for it; the others say Ready', /data-key="ok9"[^]*?Needs <b>10.0 m<\/b> · 2.0 m left[^]*?>Cloth short</.test(p.calls.html) && (p.calls.html.match(/<\/svg>Ready to send</g) || []).length === 3);
    ok('a SKU says how many of its orders can go when not all can, else its pieces', /data-v="S-A"[^]*?st-few">2 can go</.test(p.calls.html) && /data-v="S-BIG"[^]*?st-few">No cloth</.test(p.calls.html) && /data-v="S-B"[^]*?<small>2 pcs</.test(p.calls.html));
    p.press('can'); ok('a press on Can send now picks exactly those, and Send is on', p.picked() === 'k1,k2,k3' && !/st-go"[^>]* disabled/.test(p.calls.html), p.picked());
    p.press('can'); ok('…again lets them go', p.picked() === '');
    p.press('wait'); ok('Cannot go yet shows only those, picks nothing', p.orders() === 'k9,k6,k7,k8' && p.picked() === '' && /data-st="wait" aria-pressed="true"/.test(p.calls.html), p.orders()); p.press('wait'); ok('…again shows all', p.orders() === 'k2,k3,k1,k9,k6,k7,k8', p.orders());
    p.press('pick', null, { 'data-i': '3' }); ok('a pick takes its cloth first: what can go is what still fits with it', cell(p, 'can').split('|')[0] === '3' && /Ready to send</.test(/data-key="ok9"[^]*?<\/tr>/.exec(p.calls.html)[0]), cell(p, 'can'));
    p.press('tileall'); p.press('can'); ok('with too much picked, Can send now puts it right', !/st-go"[^>]* disabled/.test(p.calls.html) && p.run('stCheck(stPicks()).over') === false, p.picked());
    const q = mk(ROWS()); q.press('printer', 'p1'); q.press('tile', 'S-A'); q.type('board', 'onl'); ok('picks a filter hides keep their cloth: 14 of 20 m taken, 4 m wanted, it fits', cell(q, 'can').split('|')[0] === '1' && cell(q, 'all').split('|')[0] === '1'); q.ctx.flowRfdStock = () => 16; q.run('render()'); ok('…with 16 m it does not', cell(q, 'wait').split('|')[0] === '1', cell(q, 'wait'));
    ok('no printer at all: no strip', !/st-sums/.test(mk([]).calls.html));
  }

  console.log('== to cutting ==');
  {
    const C = (no, key, qty, o) => R(no, key, qty, Object.assign({ cut: true }, o)), cp = {};
    const rows = [R('SHP-1', 'k1', 4), C('SHP-2', 'c2', 3), C('ONL-3', 'c3', 2, { sku: 'S-B', fabric: 'Percale' }), C('AMZ-4', 'c4', 5, { orderDate: '2026-11-25' }), C('AMZ-5', 'c5', 1, { prn: 'p2', prnName: 'Akshar' }), C('AMZ-6', 'c6', 1, { prn: '', prnName: '' })];
    const kept = {}, store = { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); } };
    const p = mk(rows, { cp, store }), nx = C('SHP-8', 'n8', 2, { prn: '', prnName: '' }); p.ctx.flowCpNoPrintLines = () => (cp.n8 ? [] : [{ x: nx, key: 'n8', fabric: 'Percale', pcs: 2, metres: 4, perPc: 2, printer: '', printerName: '', noPrint: true }]);
    p.ctx.flowShWhyNot = (S, l) => (l.noPrint || l.printer ? '' : 'PPC has not given it a printer yet — PPC sets it first');
    const asked = []; let answer = () => ''; p.ctx.flowCpCardSave = async S => { asked.push(S.fabric + ':' + [...S.tick].sort().join('+') + ':' + S.kind); const no = answer(S); if (!no) { S.lines.forEach(l => { cp[l.key] = { status: 'wait', orderNo: l.x.r.orderNo, sku: l.x.r.sku, size: '60x60', orderDate: l.x.r.orderDate, pcs: l.pcs, metres: l.metres, fabric: S.fabric, noPrint: l.noPrint, printer: { code: l.printer, name: l.printerName }, at: '2026-11-30T05:00:00Z' }; }); setTimeout(() => S.after('', 'saved'), 0); } return no; };
    p.press('printer', 'p1'); ok('To printer has none of the lines that are cut first', p.orders() === 'k1', p.orders()); p.press('tileall');
    p.press('kind', 'cut'); let h = p.calls.html;
    ok('To cutting is the same page with the lines that are cut first; the printer stays', p.orders() === 'c3,c2,c4' && p.run('UI.st.prn') === 'p1' && /id="stSums"/.test(h) && /Can cut now/.test(h) && /To cut<b>5</.test(h) && !/On hold/.test(h) && /data-st="printer" data-v="-"/.test(h) && /Ready to cut</.test(h) && /In cutting<b>0</.test(h) && />Put on cutting list</.test(h), [p.orders(), p.run('UI.st.prn')]);
    ok('…it opens with its own picks: none yet', p.picked() === '');
    ok('…no Running / Cut choice, and each row names its fabric', /id="stTypes" hidden/.test(h) && /title="Percale">Percale</.test(h));
    ok('lines with no printing have a card of their own, after the printers and before No printer', /data-st="printer" data-v="\*"[^>]*title="No printing"/.test(h) && (h.match(/data-st="printer" data-v="[^"]*"/g) || []).map(x => x.slice(26, -1)).join() === 'p2,p1,*,-', (h.match(/data-st="printer" data-v="[^"]*"/g) || []));
    p.press('printer', '*'); ok('…and can be picked', p.orders() === 'n8'); p.press('printer', 'p1');
    p.press('tileall'); ok('picks here are not picks there', p.picked() === 'c2,c3,c4'); p.press('kind', 'run'); ok('…each page finds its own again', p.picked() === 'k1', p.picked()); p.press('kind', 'cut'); ok('…', p.picked() === 'c2,c3,c4');
    { const again = mk(rows, { cp, store }); again.press('kind', 'cut'); ok('a reload keeps both', again.picked() === 'c2,c3,c4' && again.run('Object.keys(stSelOf("run")).join()') === 'k1', again.picked()); }
    answer = S => (S.fabric === 'Percale' ? 'No cutting list was made — you pressed Cancel.' : ''); p.press('send'); await new Promise(r => setTimeout(r, 5));
    ok('Put on cutting list asks fabric by fabric, oldest first; a no stops there, keeps the picks and is said, with no alarm', asked[0] === 'Percale:c3:cut' && asked.length === 1 && p.picked() === 'c2,c3,c4' && p.calls.alerts.length === 0 && /Nothing was put on the cutting list/.test(p.calls.said.join()), [asked, p.picked(), p.calls.said]);
    answer = S => (S.fabric === 'Percale' ? 'The lots hold less.' : ''); p.press('send'); await new Promise(r => setTimeout(r, 5));
    ok('one fabric refused: the other goes, the refused one keeps its picks and its reason is shown', p.picked() === 'c3' && /Percale: The lots hold less/.test(p.calls.alerts.join()), [p.picked(), p.calls.alerts]);
    ok('…no challan was made', p.calls.review === 0 && p.ctx.FLOW_SH.kind === 'cut');
    ok('…what went is under In cutting, without a false word about lost picks', /In cutting<b>2</.test(p.calls.html) && !/already gone/.test(p.calls.html));
    p.press('tab', 'sent'); ok('…with its fabric and printer', /SHP-|AMZ-/.test(p.calls.html) && /Waiting to cut/.test(p.calls.html) && /Bagru/.test(p.calls.html) && !/ONL-/.test(p.calls.html));
    cp.c2.status = 'cut'; p.run('render()'); ok('once cut it leaves here…', /In cutting<b>1</.test(p.calls.html)); p.press('kind', 'run'); ok('…and is on To printer, marked Cut', p.orders() === 'k1,c2' || p.orders() === 'c2,k1', p.orders());
    p.press('kind', 'cut'); let done; p.ctx.flowCpCardSave = () => { asked.push('x'); return new Promise(r => { done = r; }); }; const n = asked.length; p.press('send'); p.press('send'); ok('a second press while it is being saved does nothing', asked.length === n + 1, asked.length - n); done('No cutting list was made'); await new Promise(setImmediate);
    p.type('more', 'list'); ok('More → Full list opens the cutting list\'s own', p.run('UI.invView + UI.cuKind') === 'customcut' && />To cutting<[^]*Full list/.test(p.calls.html));
    const lots = mk(rows, { cp: {} }); lots.ctx.gdCutLots = () => [{ lot: 'L1', left: 7 }]; lots.ctx.GD_STATE = 'ok'; lots.ctx.DB = {}; lots.press('kind', 'cut'); ok('no more cloth is promised than the desk\'s lots hold, as the save checks', lots.run('ST.data.shelf["Sheeting 62"]') === 7); lots.press('kind', 'run'); ok('…on To printer the shelf is as before', lots.run('ST.data.shelf["Sheeting 62"]') === 20);
    const no = mk(rows, { noAccess: true }); no.press('kind', 'cut'); no.press('tileall'); no.press('send'); ok('without access nothing goes to cutting', /access/.test(no.calls.said.join()));
  }

  console.log('== by order ID ==');
  {
    const rows = ROWS().concat([R('SHP-1', 'k1b', 1, { sku: 'S-B' }), R('SHP-1', 'k1x', 1, { fabric: '', sku: 'S-C' })]), p = mk(rows, { by: 'no' }); p.press('printer', 'p1');
    const tiles = () => (p.calls.html.match(/data-st="tile" data-v="[^"]*"/g) || []).map(x => x.slice(23, -1)).join(), cls = k => (new RegExp('data-key="o' + k + '"[^>]*class="([^"]*)"').exec(p.calls.html) || [])[1], bar = /st-hint">([^<]*)</.exec(p.calls.html)[1];
    ok('the page opens on order IDs, not SKUs', mk(ROWS()).run("stFresh('run', '').by") === 'no' && /data-v="no"[^>]*aria-pressed="true"/.test(p.calls.html));
    ok('step 2 has one tile an order, the one waiting longest first, those that cannot go last', tiles() === 'SHP-2,ONL-3,SHP-1,AMZ-6,AMZ-7,AMZ-8', tiles());
    ok('…a tile says the order, how long it waits and how many items; no photo and no SKU', /data-v="SHP-1"[^]*?st-oid"><span title="SHP-1"><i class="st-bd st-shp">SHP<\/i>1<\/span><\/b><span><span class="st-days st-soon">10 days<[^]*?st-k">3 items<[^]*?st-few">2 can go</.test(p.calls.html) && !/st-tile[^>]*title="S-/.test(p.calls.html));
    ok('…and the words are of orders and items', bar === 'Tap an order ID, or tick items' && /Items<div class="st-pager"/.test(p.calls.html) && /placeholder="Find order ID"/.test(p.calls.html), bar);
    ok('the order comes first in a row, before the product', p.calls.html.indexOf('<th class="st-co">') < p.calls.html.indexOf('<th class="st-cp">'));
    p.press('tile', 'SHP-1'); ok('a tap on an order picks all of it that can go, and shows only it', p.picked() === 'k1,k1b' && p.orders() === 'k1,k1b,k1x', [p.picked(), p.orders()]);
    ok('…its rows stand together: only the first has the order in bold', cls('k1') === 'on' && cls('k1b') === 'on st-same' && cls('k1x') === ' st-off st-same', [cls('k1'), cls('k1b'), cls('k1x')]);
    ok('…counted as one order', /st-big">1 order</.test(p.calls.html) && /st-k">2 of 3</.test(p.calls.html));
    p.press('by', 'sku'); ok('SKUs instead: the picks stay, every order shows again', p.picked() === 'k1,k1b' && p.orders() === 'k2,k3,k1,k1b,k6,k7,k8,k1x' && /data-st="tile" data-v="S-A"/.test(p.calls.html), [p.picked(), p.orders()]);
    p.press('by', 'no'); p.press('tile', 'SHP-1'); ok('a tap on an order that is all picked lets it go', p.picked() === '', p.picked());
    p.press('tile', 'AMZ-6'); ok('an order with nothing that can go: shown, not picked', p.orders() === 'k6' && p.picked() === ''); p.press('tile', 'AMZ-6');
    p.type('q', 'shp'); ok('the search looks in order numbers only', p.orders() === 'k2,k1,k1b,k1x', p.orders()); p.type('q', 's-big'); ok('…a SKU is not found there, but a button says where it is', p.orders() === '' && /data-st="by" data-v="sku"[^>]*>In SKU: 1</.test(p.calls.html)); p.press('by', 'sku'); ok('…and a press finds it', p.orders() === 'k6', p.orders());
    p.type('q', ''); p.press('by', 'no'); p.press('kind', 'cut'); ok('the choice holds on To cutting', p.run('UI.st.by') === 'no'); p.press('kind', 'run');
    p.press('printer', 'p1'); p.press('tile', 'SHP-1'); rows.splice(rows.findIndex(x => x.s.key === 'k1'), 1); p.run('render()'); ok('part of the order gone: the rest stays shown', p.orders() === 'k1b,k1x', p.orders());
    p.press('send'); ok('Send takes what is picked of the order', p.calls.review === 1 && p.ctx.FLOW_SH.lines.map(l => l.key).join() === 'k1b', p.picked());
  }

  console.log('== every printer of the vendor master ==');
  {
    const ALL = [{ code: 'p1', desc: 'Bagru' }, { code: 'p2', desc: 'Akshar' }, { code: 'p8', desc: 'Bhavya' }, { code: 'p9', name: 'Aarti' }, { desc: 'no code' }];
    const ch = { 'RFD-5': { no: 'RFD-5', date: '2026-11-29', vendor: { code: 'p8', name: 'Bhavya' }, lines: [{ key: 'SHP-7__A', sku: 'A', metres: 5 }] }, 'RFD-6': { no: 'RFD-6', date: '2026-11-29', vendor: { code: 'p1', name: 'Bagru' }, lines: [{ key: 'SHP-9__A', sku: 'A', metres: 5 }] } };
    const all = (rows, o) => { const p = mk(rows, o); p.ctx.flowPrinters = () => ALL; p.ctx.$ = () => null; p.run('ST.data = null; UI.st.prn = ""; render()'); return p; }, cards = p => (p.calls.html.match(/data-st="printer" data-v="[^"]*"/g) || []).map(x => x.slice(26, -1)).join();
    const p = all(ROWS(), { ch }); ok('all have a card: those with orders first, then those with none, No printer last', cards(p) === 'p2,p1,p9,p8,-', cards(p));
    ok('…with its name, a colour of its own and 0 to send', /data-v="p8"[^>]*style="--pc:#[^"]*"><i class="st-av">B<\/i><span class="st-t"><b>Bhavya<\/b><small><span class="st-k">0<\/span> to send</.test(p.calls.html));
    ok('the page still opens on one that has orders', p.run('UI.st.prn') === 'p2');
    p.press('printer', 'p8'); ok('a tap on one with none opens it and says so; Send is off and no hint to pick', p.run('UI.st.prn') === 'p8' && p.orders() === '' && /Nothing to send now/.test(p.calls.html) && /st-go"[^>]* disabled/.test(p.calls.html) && !/Tap a SKU/.test(p.calls.html));
    p.run('render()'); ok('…it stays open when the page reads again', p.run('UI.st.prn') === 'p8');
    ok('…with what it was sent before in the list, its own challans only', /Sent before: 1</.test(p.calls.html) && /data-v="RFD-5"/.test(p.calls.html) && !/data-v="RFD-6"/.test(p.calls.html));
    p.press('printer', 'p9'); ok('never sent anything: only the words', /st-none">Nothing to send now</.test(p.calls.html) && !/Sent before/.test(p.calls.html)); p.press('printer', 'p1'); ok('a printer with orders shows those, not its challans', p.orders() === 'k2,k3,k1,k6,k7,k8' && !/RFD-6/.test(p.calls.html));
    p.press('by', 'no'); p.type('q', 'onl-3'); ok('a search leaves it for the printer that has the order', p.run('UI.st.prn') === 'p1' && p.orders() === 'k3'); p.type('q', '');
    const rows = [R('SHP-1', 'k1', 1), R('SHP-2', 'k2', 1, { prn: 'p2', prnName: 'Akshar' })], q = all(rows); q.press('printer', 'p1'); rows.splice(0, 1); q.run('render()');
    ok('a printer whose last order was just sent keeps its card, and the page goes on to the next', cards(q) === 'p2,p9,p1,p8' && q.run('UI.st.prn') === 'p2', [cards(q), q.run('UI.st.prn')]);
    ok('no order anywhere: the printers still show', cards(all([])) === 'p9,p2,p1,p8', cards(all([])));
    p.press('kind', 'cut'); ok('To cutting has them too', /data-v="p8"[^]*?st-k">0<\/span> to cut</.test(p.calls.html));
    const w = all(ROWS(), { cp: { w1: { status: 'wait', orderNo: 'SHP-70', sku: 'S-W', size: '60x60', orderDate: '2026-11-20', pcs: 2, metres: 4, fabric: 'Percale', printer: { code: 'p8', name: 'Bhavya' }, at: '2026-11-30T05:00:00Z' } } }); w.press('kind', 'cut'); w.press('printer', 'p8'); ok('…with what of it is in cutting already, as such', /Nothing to cut now · In cutting: 1</.test(w.calls.html) && /Waiting to cut</.test(w.calls.html) && /4.0 m<\/b> given/.test(w.calls.html) && !/Cloth short/.test(w.calls.html));
    const bad = mk(ROWS()); bad.ctx.flowPrinters = () => { throw new Error('not read'); }; bad.run('render()'); ok('a vendor master that cannot be read: those with orders, as before', cards(bad) === 'p2,p1,-', cards(bad));
  }

  console.log('== sent, and the other lists ==');
  {
    const ch = { 'RFD-1': { no: 'RFD-1', date: '2026-11-29', vendor: { code: 'p1', name: 'Bagru' }, lines: [{ key: 'SHP-7__A', sku: 'A', metres: 5 }, { key: 'SHP-8__B', sku: 'B', metres: 4 }], back: { 'SHP-7__A': 5 } },
      'RFD-2': { no: 'RFD-2', date: '2026-11-30', vendor: { code: 'p2', name: 'Akshar' }, lines: [{ key: 'ONL-3__B', sku: 'B', metres: 3 }] }, 'RFD-3': { no: 'RFD-3', date: '2026-11-30', cancelled: { why: 'x' }, vendor: {}, lines: [{ key: 'SHP-9__C', metres: 1 }] } };
    const p = mk(ROWS(), { ch }); p.press('tab', 'sent'); const h = p.calls.html;
    ok('one row a challan, newest first, cancelled ones out', /Sent<b>2</.test(h) && h.indexOf('data-v="RFD-2"') < h.indexOf('data-v="RFD-1"') && !/RFD-3/.test(h));
    ok('its orders, metres and where it stands', /SHP-7, SHP-8/.test(h) && />9.0</.test(h) && /Part back/.test(h) && /With printer/.test(h));
    p.press('day', 'yday'); ok('Yesterday shows only yesterday\'s', !/data-v="RFD-2"/.test(p.calls.html) && /data-v="RFD-1"/.test(p.calls.html)); p.press('day', 'today'); ok('…Today only today\'s', /data-v="RFD-2"/.test(p.calls.html) && !/data-v="RFD-1"/.test(p.calls.html)); p.press('day', '');
    p.press('print', 'RFD-1'); ok('the challan number opens it to print', p.calls.printed === 'RFD-1');
    p.type('hp', 'p1'); ok('its printer choice', !/data-v="RFD-2"/.test(p.calls.html) && /data-v="RFD-1"/.test(p.calls.html));
    p.type('more', 'drfd'); ok('More → Demand → RFD', p.calls.flow === 'drfd');
    p.type('more', 'list'); ok('More → Full list opens the old list, and the steps let go of the screen', p.run('UI.invView') === 'custom' && p.run('stOn()') === false && /data-cumake/.test(p.calls.html));
  }
  {
    /* the page against a screen of 900 px with a menu bar of 60 */
    const p = mk(ROWS()), page = { style: {}, top: 200, getBoundingClientRect() { return { top: this.top, height: 700 }; }, querySelectorAll: () => [] }, moved = [];
    p.ctx.$ = () => page; Object.assign(p.ctx.window, { innerHeight: 900, scrollY: 0, scrollBy: o => moved.push(Math.round(o.top)), getComputedStyle: () => ({ position: 'sticky' }), document: { documentElement: { scrollHeight: 1050 }, querySelector: () => ({ getBoundingClientRect: () => ({ width: 1536, height: 60 }) }) } });
    p.run('stDraw()'); ok('the page is as high as the screen under the menu bar', page.style.height === '810px' || page.style.height === '820px', page.style.height);
    ok('the first scroll slides it up under the menu bar, once', p.run('stRise()') === true && p.run('stRise()') === true && moved.join() === '130', moved);
    page.top = 70; ok('…after that the list scrolls', p.run('stRise()') === false && moved.length === 1);
    page.top = 200; p.ctx.window.innerWidth = 390; ok('…on a phone nothing is moved', p.run('stRise()') === false);
  }
  ok('the page is wired from open(), before wireCustom', /wireSteps\(\); wireCustom\(\); \}/.test(src));
  ok('the desk has its To printer tab', /data-tab=\\"prn\\">To printer</.test(src));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
