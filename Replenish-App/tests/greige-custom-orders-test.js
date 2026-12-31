/* Greige Desk Inventory → To printer / To cutting: every line of Demand → RFD split by whether it is cut first, a date range, a printer filter, a tick on the lines that can
 * go, then Make challan (the Send-to-printer card's own review) or Put on cutting list. Made-up lines only.   node tests/greige-custom-orders-test.js   (GD_FILE=<a broken greige-desk.js> for the teeth check) */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(process.env.GD_FILE || __dirname + '/../src/app/flow/greige-desk.js', 'utf8');
const b = src.indexOf("/** What PPC's demand asks of this fabric");
const mk = (rows, ready) => {
  const listeners = {}, calls = { review: 0, alerts: [] };
  const ctx = { UI: { invBoard: 'all', cuFrom: '', cuTo: '', cuPrn: '', cuSel: {}, invView: 'custom', tab: 'prn', cuKind: 'run', cuQ: '', cuOnly: '', cuSort: '', cuGroup: '' }, lmToday: () => '2026-11-30', flowRemDays: (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, INV_CSS: '', esc: x => String(x == null ? '' : x), nf: x => String(x), m1: x => (+x).toFixed(1),
    plural: (n, o) => n + ' ' + o + (n === 1 ? '' : 's'), uniq: a => [...new Set(a)], lmMatch: () => true, th: l => '<thead>' + l.map(h => (h === '' ? '<th class="frz"></th>' : '<th>' + h + '</th>')).join('') + '</thead>',
    emptyRow: (c, w) => '<tr>' + w + '</tr>', gdFlowReady: () => ready, render() { calls.rendered = (calls.rendered || 0) + 1; }, alert(m) { calls.alerts.push(m); }, lmSay(k, m) { calls.alerts.push(m); }, r2: x => Math.round((x || 0) * 100) / 100, flowRfdStock: n => ({ 'Sheeting 62': 20, Percale: 100 }[n] || 0),
    document: { addEventListener: (k, f) => { const prev = listeners[k]; listeners[k] = prev ? e => { prev(e); f(e); } : f; } }, flowScreenAllowed: () => [['drfd']],
    flowRows: () => rows, flowInView: () => true, flowCpActive: () => false,
    flowRfdCover: () => ({ line: { k1: { name: 'Sheeting 62', short: 0 }, k2: { name: 'Sheeting 62', short: 12.5 }, k5: { name: 'Percale', short: 0 } } }),
    flowShLine: x => ({ x, key: x.s.key, pcs: x.r.qty, metres: x.r.qty * 2, printer: x.r.prn || '', printerName: x.r.prnName || '', perPc: x.r.noCloth ? 0 : 2 }),
    flowShKind: l => (l.noPrint || l.x.r.cut ? 'cut' : 'run'), flowShWhyNot: (S, l) => (l.noPrint ? '' : l.perPc > 0 ? (l.printer ? '' : 'PPC has not given it a printer yet — PPC sets it first') : 'No cloth per piece on its master row — add it there first'),
    gdPrinterStockForget() { calls.forgot = (calls.forgot || 0) + 1; }, flowShReviewOpen() { calls.review++; }, flowShCommit() {}, FLOW_SH: null, calls, listeners,
    pslSlot: l => '<slot ' + l.orderNo + '|' + l.sku + '|' + l.qty + '>', pslFill() {} };
  vm.createContext(ctx);
  /* the real order cloth goes in (flow-demand.js): Shopify board first, then oldest */
  const dm = fs.readFileSync(__dirname + '/../src/app/flow/flow-demand.js', 'utf8');
  vm.runInContext(dm.slice(dm.indexOf('const flowIsShpOrder'), dm.indexOf('function flowRfdCover(')), ctx);
  vm.runInContext("var UI_ = UI; function render() { calls.rendered = (calls.rendered || 0) + 1; }", ctx);
  vm.runInContext(src.slice(src.indexOf('var CU_BOARDS'), b), ctx);
  ctx.cuOpen('run');
  /* 1 Dec: `document` is the desk's shadow root, there only once mounted — nothing may be wired at load; open() wires it */
  ctx.wiredAtLoad = Object.keys(listeners).length;
  vm.runInContext('wireCustom()', ctx); return ctx;
};
const R = (no, key, qty, o) => ({ r: Object.assign({ orderNo: no, sku: 'S-' + key, qty, orderDate: '2026-11-2' + key.slice(1), prn: 'p1', prnName: 'RBP-Bagru', size: { k1: '60x60', k2: '90x90', k5: '54x54' }[key] || '' }, o || {}), s: { key, route: 'print', plan: { fabric: { name: key === 'k5' ? 'Percale' : 'Sheeting 62' } } } });
let ok = 0; const t = (c, m) => { assert(c, m); ok++; };
const rows = [R('SHP-7862', 'k1', 4), R('AMZ-24112026-01-AIR', 'k3', 2), R('ONL-12', 'k2', 3, { prn: 'p2', prnName: 'Bhavya' }), R('ETSY-5', 'k4', 0), R('SHP-9', 'k5', 2, { noCloth: true })];
const c = mk(rows, true);
const L = vm.runInContext('cuLines()', c);
t(L.length === 4 && L.map(x => x.board).join() === 'shp,shp,onl,amz', 'every board is in, Amazon too; only the 0-pcs line is out; Shopify board first, then oldest');
t(vm.runInContext("cuBoardOf({ orderNo: 'B2B-1' }) + cuBoardOf({ orderNo: '77', src: 'shp' }) + cuBoardOf({ orderNo: 'X-1' })", c) === 'b2bshpoth', 'B2B by prefix, else by source, else Other');
let h = vm.runInContext('cuHtml()', c);
t(/data-cusel="k1"/.test(h) && /data-cusel="k2"/.test(h), 'lines that can go have a tick');
t(!/data-cusel="k5"/.test(h) && /No cloth per piece/.test(h), 'a line with no cloth per piece has none, and says why');
t(/data-cuf="cuFrom"/.test(h) && /data-cuf="cuTo"/.test(h) && /All printers/.test(h) && /RBP-Bagru/.test(h) && /Bhavya/.test(h), 'date range and printer filter');
t(!/Pivot/.test(h), 'no pivot buttons');
t(/<slot SHP-7862\|S-k1\|4>/.test(h) && /<slot ONL-12\|S-k2\|3>/.test(h), 'each line draws the printer-stock slot for its order, SKU and pieces to make (orders/printer-stock-lines.js)');
// printer filter + date range
vm.runInContext("UI.cuPrn='p2'", c); h = vm.runInContext('cuHtml()', c); t(/data-cusel="k2"/.test(h) && !/data-cusel="k1"/.test(h), 'printer filter');
vm.runInContext("UI.cuPrn=''; UI.cuFrom='2026-11-22'", c); h = vm.runInContext('cuHtml()', c); t(!/data-cusel="k1"/.test(h) && /data-cusel="k2"/.test(h), 'date range from');
vm.runInContext("UI.cuFrom=''; UI.cuTo='2026-11-21'", c); h = vm.runInContext('cuHtml()', c); t(/data-cusel="k1"/.test(h) && !/data-cusel="k2"/.test(h), 'date range to');
// ticks and Make challan
vm.runInContext("UI.cuTo=''", c);
vm.runInContext("UI.cuSel={k1:true,k2:true,k5:true}", c);
h = vm.runInContext('cuHtml()', c); t(/2 selected · 7 pcs · 14\.0 m/.test(h), 'the selection counts only what can go: k5 is dropped'); t(!/data-cumake="1" disabled/.test(h), 'Make challan is on');
c.listeners.change({ target: { getAttribute: k => (k === 'data-cuall' ? '1' : null), checked: false } }); t(Object.keys(vm.runInContext('UI.cuSel', c)).length === 0, 'select-all off clears');
c.listeners.change({ target: { getAttribute: k => (k === 'data-cuall' ? '1' : null), checked: true } }); t(Object.keys(vm.runInContext('UI.cuSel', c)).sort().join() === 'k1,k2,k3', 'select-all ticks what can go');
vm.runInContext('cuMake()', c);
t(c.calls.review === 1, 'the review opens');
const S = vm.runInContext('FLOW_SH', c);
t(S.lines.length === 3 && S.tick.has('k1') && S.tick.has('k2') && S.review && typeof S.after === 'function', 'the card state carries the ticked lines');
vm.runInContext("UI.cuSel={}", c); vm.runInContext('cuMake()', c); t(c.calls.alerts.length === 1 && c.calls.review === 1, 'nothing ticked: no review');
t(c.wiredAtLoad === 0 && typeof c.listeners.change === 'function', 'no listener is added at load (the shadow root is not there yet); wireCustom adds them');
t(/data-cuf="cuPrn"/.test(src) && /wireCustom\(\); \}/.test(src), 'open() calls wireCustom with the other wire functions');
// the printer filter through the change listener (what the screen does)
vm.runInContext("UI.cuSel={}; UI.cuPrn=''; UI.cuRep=false", c);
c.listeners.change({ target: { getAttribute: k => (k === 'data-cuf' ? 'cuPrn' : null), value: 'p2' } });
t(vm.runInContext('UI.cuPrn', c) === 'p2' && !/data-cusel="k1"/.test(vm.runInContext('cuHtml()', c)), 'choosing a printer filters the list');
vm.runInContext("UI.cuPrn=''", c);
// PRINTER-WISE TOTAL (1 Dec): per printer, under the filters, view only
h = vm.runInContext('cuHtml()', c); t(/data-curep="1"/.test(h) && !/Printer-wise total to send/.test(h), 'the Printer-wise total button, report off by default');
c.listeners.click({ target: { closest: s => (/data-curep/.test(s) ? { getAttribute: k => (k === 'data-curep' ? '1' : null) } : null) } });
h = vm.runInContext('cuHtml()', c);
t(/Printer-wise total to send/.test(h) && /Pick a printer in the filter above/.test(h) && !/<th class="tl">Size<\/th>/.test(h), 'no printer picked: the report asks for one');
vm.runInContext("UI.cuPrn='p1'", c); h = vm.runInContext('cuHtml()', c);
t(/RBP-Bagru · all order dates/.test(h) && /<td class="tl">60x60<\/td><td class="num">4<\/td>/.test(h) && /<td class="tl">54x54<\/td><td class="num">2<\/td>/.test(h) && /Total<\/td><td class="num"[^>]*>8<\/td>/.test(h) && /<td class="tl">size not known<\/td><td class="num">2<\/td>/.test(h) && !/90x90/.test(h), 'RBP-Bagru only: size by size, 60x60 4 + 54x54 2 + the Amazon line 2 = 8; Bhavya\'s 90x90 not in it');
vm.runInContext("UI.cuPrn='p2'", c); h = vm.runInContext('cuHtml()', c);
t(/<td class="tl">90x90<\/td><td class="num">3<\/td>/.test(h) && !/60x60/.test(h), 'Bhavya only: 90x90 3');
vm.runInContext("UI.cuPrn='p1'; UI.cuFrom='2026-11-22'", c); h = vm.runInContext('cuHtml()', c);
t(/2026-11-22 → today/.test(h) && /<td class="tl">54x54<\/td><td class="num">2<\/td>/.test(h) && !/<td class="tl">60x60<\/td>/.test(h), 'the report follows the date range');
vm.runInContext("UI.cuPrn=''; UI.cuFrom=''; UI.cuRep=false", c);
// TO CUTTING (30 Dec): only the lines that are cut first; Put on cutting list allots them fabric by fabric. To printer never shows them.
(async () => { const mixed = [R('SHP-1', 'k1', 4, { cut: true }), R('AMZ-2', 'k2', 3, { cut: true }), R('SHP-3', 'k5', 2, { cut: true }), R('SHP-4', 'k8', 1)];
  const cc = mk(mixed, true); vm.runInContext("cuOpen('cut')", cc);
  const cps = []; cc.flowCpCardSave = async S => { cps.push(S.fabric + ':' + [...S.tick].join('+') + ':' + S.kind); return ''; };
  const hh = vm.runInContext('cuHtml()', cc);
  t(/>To cutting</.test(hh) && /data-cusel="k1"/.test(hh) && /data-cusel="k2"/.test(hh) && !/data-cusel="k8"/.test(hh), 'To cutting holds the lines that are cut first, all boards, and no running cloth');
  t(/>Put on cutting list</.test(hh) && !/data-cutab=/.test(hh) && !/data-cugrp/.test(vm.runInContext("UI.cuPrn='p1'; cuHtml()", cc)), 'its button says so; no History tabs and no fabric groups');
  vm.runInContext("UI.cuPrn=''; UI.cuSel={k1:true,k2:true,k5:true}", cc); vm.runInContext('cuMake()', cc);
  await new Promise(r => setTimeout(r, 0));
  t(cps.join() === 'Sheeting 62:k1+k2:cut,Percale:k5:cut' && cc.calls.review === 0, 'ticked cut pieces go to the cutting list, one fabric at a time — no printer challan review');
  const pr = mk(mixed, true), ph = vm.runInContext('cuHtml()', pr);
  t(/>To printer</.test(ph) && /data-cusel="k8"/.test(ph) && !/data-cusel="k1"/.test(ph) && />Make challan</.test(ph), 'To printer holds the running cloth only');
  vm.runInContext("UI.cuSel={k8:true}; UI.cuPrn='p1'; cuOpen('cut')", pr);
  t(Object.keys(vm.runInContext('UI.cuSel', pr)).length === 0 && vm.runInContext('UI.cuPrn', pr) === '', 'opening the other list carries no ticks or printer filter over');
t(/Loading the orders/.test(vm.runInContext('cuHtml()', mk([], false))), 'loading state');
// PENDING CHALLAN · HISTORY (1 Dec): the list is what still needs a challan; History lists the challans made for board orders
{ const hc = mk(rows, true);
  hc.FLOW = { ch: {
    'RFD-1': { no: 'RFD-1', date: '2026-11-29', vendor: { code: 'p1', name: 'RBP-Bagru' }, lines: [{ key: 'SHP-7__S1', sku: 'S1', fabric: 'Sheeting 62', pcs: 2, print: { kind: 'sku' } }, { key: 'AMZ-1__S9', sku: 'S9', metres: 5 }], receipts: { r1: { items: { 'SHP-7__S1': 2 } } } },
    'RFD-2': { no: 'RFD-2', date: '2026-11-30', vendor: { code: 'p2', name: 'Bhavya' }, lines: [{ key: 'ONL-3__S2', sku: 'S2', fabric: 'Percale', metres: 3 }] },
    'RFD-3': { no: 'RFD-3', date: '2026-11-30', cancelled: { why: 'x' }, vendor: { code: 'p1' }, lines: [{ key: 'SHP-8__S3', pcs: 1, print: { kind: 'sku' } }] } } };
  hc.flowChUnit = l => (l && l.print && l.print.kind === 'sku' ? 'pcs' : 'm'); hc.flowChSent = l => (hc.flowChUnit(l) === 'pcs' ? +l.pcs || 0 : +l.metres || 0);
  hc.flowChRecv = c => { const o = {}; Object.values(c.receipts || {}).forEach(rc => Object.entries(rc.items || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; })); return o; };
  hc.flowChMoved = () => false;
  let hh = vm.runInContext('cuHtml()', hc);
  t(/data-cutab="pend"[^>]*>Pending challan <span class="n">4<\/span>/.test(hh) && /data-cutab="hist"[^>]*>History · challans made <span class="n">3<\/span>/.test(hh) && /data-cusel="k1"/.test(hh), 'the Pending challan tab is the list (4 lines); History counts 3 challan lines (cancelled left out)');
  hc.listeners.click({ target: { closest: s => (/data-cutab/.test(s) ? { getAttribute: k => (k === 'data-cutab' ? 'hist' : null) } : null) } });
  hh = vm.runInContext('cuHtml()', hc);
  t(/data-cuprint="RFD-2"/.test(hh) && /data-cuprint="RFD-1"/.test(hh) && !/RFD-3/.test(hh) && /AMZ-1/.test(hh) && !/data-cusel=/.test(hh), 'History shows the made challans (newest first), no ticks, no cancelled challan, Amazon lines too');
  t(hh.indexOf('RFD-2') < hh.indexOf('RFD-1') && /back in full/.test(hh) && /with the printer/.test(hh), 'newest first; RFD-1 back in full, RFD-2 still with the printer');
  vm.runInContext("UI.cuPrn='p2'", hc); hh = vm.runInContext('cuHtml()', hc);
  t(/RFD-2/.test(hh) && !/data-cuprint="RFD-1"/.test(hh), 'the printer filter works on History');
  vm.runInContext("UI.cuPrn=''; UI.cuTo='2026-11-29'", hc); hh = vm.runInContext('cuHtml()', hc);
  t(/data-cuprint="RFD-1"/.test(hh) && !/data-cuprint="RFD-2"/.test(hh), 'the date range works on the challan date'); }
// ---- one printer picked: its running-cloth lines by fabric (Vishesh, 3 Dec) ----
vm.runInContext("UI.cuSel={}; UI.cuPrn='p1'", c); h = vm.runInContext('cuHtml()', c);
t(!/data-cugrp/.test(vm.runInContext("UI.cuPrn=''; cuHtml()", c)), 'no printer picked: the flat list, no fabric headers');
vm.runInContext("UI.cuPrn='p1'", c); h = vm.runInContext('cuHtml()', c);
t(/data-cugrp="Sheeting 62"/.test(h) && /data-cugrp="Percale"/.test(h) && h.indexOf('data-cugrp="Sheeting 62"') < h.indexOf('data-cusel="k1"'), 'a printer picked: each fabric has its own header row, lines under it');
t(/12.0 m needed · 20.0 m on the shelf · enough/.test(h), 'the header says the metres needed against the shelf: enough');
t(/nothing here can go yet/.test(h) && /data-cugrp="Percale"[^>]* disabled/.test(h), 'a fabric with no line that can go: said, and its tick is off');
c.listeners.change({ target: { getAttribute: k => (k === 'data-cugrp' ? 'Sheeting 62' : null), checked: true } });
t(Object.keys(vm.runInContext('UI.cuSel', c)).sort().join() === 'k1,k3', 'one tick for the whole fabric ticks its lines that can go (p1 only: k2 is another printer)');
c.listeners.change({ target: { getAttribute: k => (k === 'data-cugrp' ? 'Sheeting 62' : null), checked: false } });
t(Object.keys(vm.runInContext('UI.cuSel', c)).length === 0, '…and the same tick clears them');
// a fabric whose lines need more than the shelf holds
c.flowRfdStock = n => ({ 'Sheeting 62': 5, Percale: 100 }[n] || 0);
h = vm.runInContext('cuHtml()', c);
t(/needs 12.0 m · only 5.0 m on the shelf · cannot go as a whole/.test(h) && /data-cugrp="Sheeting 62"[^>]* disabled/.test(h), 'short of cloth: the whole-fabric tick is off and the header says why');
vm.runInContext("UI.cuSel={k1:true}", c); h = vm.runInContext('cuHtml()', c); const before = c.calls.review;
t(/8.0 m ticked, the shelf holds 5.0 m/.test(h), 'ticking beyond the shelf is said at the fabric');
vm.runInContext('cuMake()', c); t(c.calls.review === before && /Sheeting 62: 8.0 m ticked, the shelf holds 5.0 m/.test(c.calls.alerts[c.calls.alerts.length - 1]), 'Make challan refuses a fabric ticked beyond the shelf, in words');
c.flowRfdStock = n => ({ 'Sheeting 62': 20 }[n] || 0); vm.runInContext('cuMake()', c);
t(c.calls.review === before + 1, 'with enough on the shelf the same ticks go through to the review');
t(/Loading the orders/.test(vm.runInContext('cuHtml()', mk([], false))), 'loading state');
// the tick of one fabric ticks that fabric only, not the printer's other fabrics
const k6 = R('SHP-5', 'k6', 1); k6.s.plan.fabric.name = 'Percale';
const c2 = mk([R('SHP-7862', 'k1', 4), k6], true); vm.runInContext("UI.cuPrn='p1'", c2); vm.runInContext('cuHtml()', c2);
c2.listeners.change({ target: { getAttribute: k => (k === 'data-cugrp' ? 'Sheeting 62' : null), checked: true } });
t(Object.keys(vm.runInContext('UI.cuSel', c2)).join() === 'k1', 'the tick of Sheeting 62 leaves the Percale line alone');
// a cut-piece line is not on To printer at all, so it is never counted in a fabric group
const k7 = R('SHP-6', 'k7', 5, { cut: true }); k7.s.plan.fabric.name = 'Sheeting 62';
const c3 = mk([R('SHP-7862', 'k1', 4), k7], true); vm.runInContext("UI.cuPrn='p1'", c3); const h3 = vm.runInContext('cuHtml()', c3);
t(/8.0 m needed · 20.0 m on the shelf · enough/.test(h3) && !/data-cusel="k7"/.test(h3), "the fabric group needs k1's 8.0 m only — k7 (cut) is on To cutting");
// NO-PRINTING LINES (30 Dec): only cut, so To cutting holds them (waiting and marked-ready alike), To printer never
{ const nx = (key, o) => { const row = R('SHP-' + key, key, 5, { prn: '', prnName: '' }); return Object.assign({ x: row, key, fabric: 'Percale', pcs: 5, metres: 10, perPc: 2, printer: '', printerName: '', noPrint: true }, o || {}); };
  const n = mk([R('SHP-1', 'k1', 4)], true); n.flowCpNoPrintLines = () => [nx('k5'), nx('k9', { ready: true, was: { what: 'Percale' } })];
  t(!/data-cusel="k[59]"/.test(vm.runInContext('cuHtml()', n)), 'no-printing lines are never on To printer');
  vm.runInContext("cuOpen('cut')", n); const hn = vm.runInContext('cuHtml()', n);
  t(/data-cusel="k5"/.test(hn) && /data-cusel="k9"/.test(hn) && /No printing/.test(hn), 'a waiting and a marked-ready line are on To cutting and can be ticked');
  t(!/short 10\.0 m/.test(hn.slice(hn.indexOf('data-cusel="k9"'))) && !/Printer not chosen \(/.test(hn), 'the marked-ready line has its cloth; neither counts as printer not chosen');
  let got; n.flowCpCardSave = async S => { got = S.lines; return ''; };
  vm.runInContext("UI.cuSel={k9:true}", n); vm.runInContext('cuMake()', n);
  t(got && got.length === 1 && got[0].noPrint && got[0].was.what === 'Percale', 'the line reaches the cutting list with its no-printing mark and what it was'); }
// SPY has its own board
t(vm.runInContext("cuBoardOf({ orderNo: 'SPY-08122026-02', src: 'SO' })", c) === 'spy', 'SPY orders are the SPY board, not Other');
// opening a list shows all of it
vm.runInContext("UI.invBoard='amz'; UI.cuFrom='2026-11-22'; UI.cuTo='2026-11-23'; cuOpen('run')", c);
t(vm.runInContext("UI.invBoard + UI.cuFrom + UI.cuTo", c) === 'all', 'no board or date filter is carried into the other list');
// a refused printer is said, not swallowed
{ const d = mk(rows, true); vm.runInContext("cuChallanDone('RFD-1', 'Bhavya: refused')", d); t(/RFD-1 made\. Bhavya: refused/.test(d.calls.alerts.join()), 'what was refused is shown with what was made'); t(d.calls.forgot === 1, 'and the printer cloth is read again'); }
// History draws one page
{ const many = mk(rows, true); many.FLOW = { ch: { 'RFD-9': { no: 'RFD-9', date: '2026-11-01', vendor: {}, lines: Array.from({ length: 305 }, (_, i) => ({ key: 'SHP-' + i + '__S', sku: 'S', metres: 1 })) } } };
  many.flowChUnit = () => 'm'; many.flowChSent = l => l.metres; many.flowChRecv = () => ({}); many.flowChMoved = () => false;
  vm.runInContext("UI.cuTab='hist'; UI.invBoard='all'; UI.cuFrom=''; UI.cuTo=''; UI.cuPrn=''", many); const hm = vm.runInContext('cuHtml()', many);
  t((hm.match(/data-cuprint=/g) || []).length === 300 && /Showing the newest 300 of 305/.test(hm), 'History shows 300 lines and says so'); }
// THE ORDER'S PICTURE (30 Dec): on the list and History, filled when it arrives, big on a click
{ const p = mk(rows, true); const zoomed = [], asked = [];
  p.ptImgSpan = (sku) => '<span data-img="' + sku + '">—</span>'; p.ptImgInner = sku => '<img alt="' + sku + '">'; p.ptImgFill = async skus => { asked.push(...skus); }; p.flowShZoom = sku => zoomed.push(sku);
  const hp = vm.runInContext('cuHtml()', p);
  t(/<th>Picture<\/th>/.test(hp) && /data-cuzoom="S-k1"[^>]*><span data-img="S-k1"/.test(hp), 'each line has its order picture');
  p.listeners.click({ target: { closest: s => (/data-cuzoom/.test(s) ? { getAttribute: k => (k === 'data-cuzoom' ? 'S-k1' : null) } : null) } });
  t(zoomed.join() === 'S-k1', 'a click makes the picture big');
  const box = { getAttribute: k => (k === 'data-img' ? 'S-k1' : null), innerHTML: '—', querySelector: () => null }, has = { getAttribute: k => (k === 'data-img' ? 'S-k1' : null), innerHTML: 'its picture', querySelector: () => ({}) };
  vm.runInContext('cuFillPictures', p)({ querySelectorAll: () => [box, has] });
  await new Promise(r => setTimeout(r, 0));
  t(asked.includes('S-k1') && box.innerHTML === '<img alt="S-k1">', 'pictures are looked up and filled into the drawn boxes');
  t(has.innerHTML === 'its picture', 'a picture already there is left alone'); }
// SEARCH, SUMMARY BOXES, SORT, GROUP, EXCEL, WHATSAPP (31 Dec)
{ const q = mk([R('SHP-1', 'k1', 4), R('AMZ-2', 'k2', 3, { prn: 'p2', prnName: 'Bhavya', orderDate: '2026-11-29' }), R('B2B-3', 'k5', 2, { orderDate: '2026-11-28' })], true);
  const keys = () => (vm.runInContext('cuHtml()', q).match(/data-cusel="[^"]+"/g) || []).map(x => x.slice(12, -1)).join();
  const click = (attr, val) => q.listeners.click({ target: { closest: s => (s.indexOf('[' + attr + ']') >= 0 ? { getAttribute: k => (k === attr ? val : null), parentNode: { querySelector: () => ({ value: 'bhavya amz' }) } } : null) } });
  const set = (k, v) => vm.runInContext('UI.' + k + ' = ' + JSON.stringify(v), q);
  click('data-cusearch', '1'); t(keys() === 'k2', 'the Search button reads the box; every word must be found');
  set('cuQ', 's-k5'); t(keys() === 'k5', 'search finds a SKU');
  click('data-cuclear', '1'); t(keys().split(',').length === 3, 'Clear filters clears the search');
  let h = vm.runInContext('cuHtml()', q);
  const tile = key => +h.match(new RegExp('data-cuonly="' + key + '"><span class="gdx-n">(\\d+)'))[1];
  t(tile('') === 3 && tile('old') === 1 && tile('short') === 1 && tile('urgent') === 0, 'the boxes count all, old (over 7 days), short of RFD and urgent');
  click('data-cuonly', 'old'); t(keys() === 'k1', 'a click on a box shows only those');
  click('data-cuonly', 'old'); t(keys().split(',').length === 3, 'a second click shows all again');
  const shl = q.flowShLine; q.flowShLine = x => Object.assign(shl(x), { priority: x.r.orderNo === 'B2B-3' ? 'P1' : '' });
  h = vm.runInContext('cuHtml()', q); t(tile('urgent') === 1 && />P1</.test(h), 'priority shows on the line and in its box');
  set('cuSort', 'pri'); t(keys().split(',')[0] === 'k5', 'priority first');
  set('cuSort', 'old'); t(keys() === 'k1,k5,k2', 'oldest first'); set('cuSort', '');
  set('cuGroup', 'printer'); h = vm.runInContext('cuHtml()', q);
  t(h.indexOf('data-cupgrp="p2"') < h.indexOf('data-cupgrp="p1"') && /data-cuwa="p2"/.test(h), 'by printer, in name order, each with WhatsApp');
  q.listeners.change({ target: { getAttribute: k => (k === 'data-cupgrp' ? 'p2' : null), checked: true } });
  t(Object.keys(q.UI.cuSel).join() === 'k2', 'one tick for a printer ticks its lines');
  let url = '', sheet = null; q.window = { open: u => { url = u; } }; q.flowRemPhone = c => (c === 'p2' ? '919999999999' : '');
  click('data-cuwa', 'p2'); t(/wa\.me\/919999999999/.test(url) && /AMZ-2/.test(decodeURIComponent(url)) && !/SHP-1/.test(decodeURIComponent(url)) && /planned for you/.test(decodeURIComponent(url)), 'WhatsApp carries that printer’s lines only');
  url = ''; q.calls.alerts.length = 0; set('cuSel', {}); click('data-cuwa', 'p1'); t(url === '' && /no cellphone/.test(q.calls.alerts.join()), 'no cellphone: said, nothing opened');
  q.flowRepXlsx = s => { sheet = s[0].rows; return 'x'; }; q.cuSaveFile = () => {}; q.console = console;
  set('cuSel', { k2: true }); click('data-cuxlsx', '1'); t(sheet.length === 2 && sheet[1][0].v === 'AMZ-2', 'Excel: the ticked lines only');
  set('cuSel', {}); click('data-cuxlsx', '1'); t(sheet.length === 4, 'Excel: nothing ticked, every line shown');
  vm.runInContext("cuOpen('cut')", q); t(q.UI.cuQ === '' && q.UI.cuOnly === '', 'opening a list clears search and box'); }
// a test order and a real one never share a challan
{ const q = mk([R('SHP-1', 'k1', 4), R('SHP-2', 'k2', 1)], true); q.flowRows()[1].r.__t = 1; q.UI.cuSel = { k1: true, k2: true }; vm.runInContext('cuMake()', q);
  t(q.calls.review === 0 && /test order and a real one/.test(q.calls.alerts.join()), 'mixed test and real: refused'); }
// CUT LINES ON TO PRINTER (31 Dec): cut done, not yet sent
(async () => {
  const q = mk([R('SHP-1', 'k1', 4)], true);
  const rec = (no, o) => Object.assign({ status: 'cut', orderNo: no, sku: 'CUT-' + no, size: '20x20', orderDate: '2026-11-01', pcs: 30, perPc: 1, metres: 30, fabric: 'Sheeting 62', printer: { code: 'p9', name: 'Cutter Prints' } }, o || {});
  q.FLOW = { dem: { c1: rec('SHP-90'), c2: rec('SHP-91', { status: 'wait' }), c3: rec('SHP-92', { noPrint: true }), c4: rec('SHP-93', { status: 'sending' }), c5: rec('SHP-94', { printer: { code: 'gone', name: 'Old' } }) } };
  q.flowCpActive = k => q.FLOW.dem[k] || null; q.flowShVen = c => (c === 'p9' ? { code: c } : null);
  q.flowRows = () => [R('SHP-1', 'k1', 4)].concat(['c1'].map(key => ({ r: { orderNo: 'SHP-90', sku: 'CUT-SHP-90', orderDate: '2026-11-01' }, s: { key, plan: {} } })));
  let h = vm.runInContext('cuHtml()', q);
  t(/data-cusel="c1"/.test(h) && /Cut pieces<\/span>/.test(h) && /cloth already out/.test(h), 'a cut line is on To printer, marked, with a tick');
  t(!/CUT-SHP-91|CUT-SHP-92|CUT-SHP-93/.test(h), 'waiting to be cut, no printing and going-now lines stay out');
  t(/CUT-SHP-94/.test(h) && !/data-cusel="c5"/.test(h) && /order line is no longer open/.test(h), 'a closed order line shows, untickable, and says why');
  t(!/slot SHP-90/.test(h), 'no printer-stock hint on cut pieces');
  const pick = v => q.listeners.click({ target: { closest: s => (s.indexOf('[data-cutype]') >= 0 ? { getAttribute: k => (k === 'data-cutype' ? v : null) } : null) } });
  const ticks = () => (vm.runInContext('cuHtml()', q).match(/data-cusel="[^"]+"/g) || []).map(x => x.slice(12, -1)).sort().join();
  t(/Running fabric <span class="n">1</.test(h) && /Cut pieces <span class="n">2</.test(h) && /pill">Running fabric<\/span>/.test(h), 'each line says which it is, and the filter counts both');
  pick('cut'); t(ticks() === 'c1', 'Cut pieces only'); pick('run'); t(ticks() === 'k1', 'Running fabric only'); pick(''); t(ticks() === 'c1,k1', 'Both');
  vm.runInContext("UI.cuRep=true; UI.cuPrn='p9'", q); pick('cut'); t(/· Cut pieces · view only/.test(vm.runInContext('cuHtml()', q)), 'the printer total says it holds cut pieces only'); vm.runInContext("UI.cuRep=false; UI.cuPrn=''", q);
  pick('cut'); vm.runInContext("cuOpen('cut')", q); t(q.UI.cuType === '' && !/data-cutype/.test(vm.runInContext('cuHtml()', q)), 'To cutting has no such filter, and opening clears it');
  vm.runInContext("cuOpen('cut')", q); t(!/CUT-SHP-90/.test(vm.runInContext('cuHtml()', q)), 'not on To cutting'); vm.runInContext("cuOpen('run')", q);
  const asked = []; let answer = { ok: true, text: 'Challan 7 made' };
  q.flowCpMakeMany = async (keys, also) => { asked.push([keys.join(), also]); return answer; };
  const make = async sel => { q.UI.cuSel = sel; q.calls.review = 0; vm.runInContext('cuMake()', q); await new Promise(setImmediate); };
  await make({ c1: true }); t(asked[0][0] === 'c1' && asked[0][1] === '' && q.calls.review === 0 && !q.UI.cuSel.c1, 'cut only: its own challan, no cloth review; the tick is cleared');
  await make({ c1: true, k1: true }); t(asked[1][0] === 'c1' && /own challan next/.test(asked[1][1]) && q.calls.review === 1 && vm.runInContext('FLOW_SH.lines.map(l => l.key).join()', q) === 'k1', 'both: cut pieces first, then the review holds the uncut line only');
  answer = null; await make({ c1: true, k1: true }); t(q.calls.review === 0 && q.UI.cuSel.c1 && q.UI.cuSel.k1, 'saying no sends nothing and keeps the ticks');
  answer = { ok: false, text: 'Refused: cloth limit' }; q.calls.alerts.length = 0; await make({ c1: true }); t(/cloth limit/.test(q.calls.alerts.join()), 'a refusal is shown');
  answer = { ok: true, text: 'made' }; asked.length = 0; q.calls.review = 0;
  let finish; q.flowCpMakeMany = () => new Promise(res => { asked.push(1); finish = res; });
  q.UI.cuSel = { c1: true, k1: true }; vm.runInContext('cuMake(); cuMake()', q); await new Promise(setImmediate);
  t(asked.length === 1 && q.calls.review === 0, 'a second press while the challan is saving does nothing');
  q.FLOW.dem.k1 = rec('SHP-1', { status: 'sent' }); finish({ ok: true, text: 'made' }); await new Promise(setImmediate);
  t(q.calls.review === 0 && /changed meanwhile/.test(q.calls.alerts.join()), 'an uncut line that moved on meanwhile is not offered again');
  delete q.FLOW.dem.k1; q.flowCpMakeMany = async (keys) => { asked.push(keys.join()); return answer; };
  h = vm.runInContext("UI.cuSel={c1:true,k1:true}; cuHtml()", q); t(/2 selected · 34 pcs · 8\.0 m/.test(h), 'cut pieces add pieces but no metres from the shelf');
  let msg = ''; q.window = { open: u => { msg = decodeURIComponent(u); } }; q.flowRemPhone = () => '919999999999'; q.UI.cuSel = {};
  vm.runInContext("cuWhatsApp('gone')", q); t(msg === '' && /None of the ticked lines/.test(q.calls.alerts.join()), 'a closed order line is never sent to a printer');
  asked.length = 0; q.flowRfdStock = () => 0; answer = { ok: true, text: 'made' }; asked.length = 0; await make({ c1: true }); t(asked.length === 1, 'an empty RFD shelf does not stop cut pieces');
  console.log(ok + ' passed, 0 failed');
})().catch(e => { console.error(e); process.exit(1); }); })().catch(e => { console.error(e); process.exit(1); });
