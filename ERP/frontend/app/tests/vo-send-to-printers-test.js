/* VENDOR-PORTAL ORDERS IN "Send to printers" (Ravi, 18 Dec). Runs the real block at the end of flow/flow-challan.js with stand-ins.
 *   node tests/vo-send-to-printers-test.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'flow', 'flow-challan.js'), 'utf8');
const i = src.indexOf('/* ---- VENDOR-PORTAL ORDERS IN THE SEND TO PRINTERS WINDOW');
if (i < 0) throw new Error('block not found');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' -- ' + x : '')); } };
const order = { id: 'vpo_1', orderNo: 'VPO-261218-7OD', vendorCode: 'VND001', lines: [
  { sku: 'RBP-A', fabricType: 'Sheeting 112', color: 'Red', printDirection: 'Vertical', meters: 100, kind: 'running' },
  { sku: 'RBP-B', fabricType: 'Sheeting 112', color: 'Blue', printDirection: 'Vertical', meters: 200, kind: 'running' }] };
const sends = [], written = [];
const ctx = { console, Math, Object, Array, String, Number, Set, Map, parseFloat, JSON, Date,
  VO: { rows: [order] }, FLOW_SH: null, esc: s => String(s), nf: n => String(n), obUC: s => String(s || '').toUpperCase(), dToday: () => '2026-12-18', ME: { email: 'x@test' },
  flowFabKey: n => String(n || '').trim().toUpperCase(), rfdFabKey: n => 'M__' + String(n).toUpperCase(),
  voLines: o => o.lines, voKind: l => l.kind, rfdLineNeed: (o, l) => ({ fabric: l.fabricType, metres: l.meters }),
  rfdOrderRows: () => [{ _order: order, orderId: 'vpo_1', orderNo: order.orderNo, key: 'M__SHEETING 112', unit: 'm', what: 'Sheeting 112', vendorCode: 'VND001', vendorName: 'RBP-Bagru', placed: 1, need: 300, withYou: 0, sent: 0, toSend: 300 }],
  flowShVen: c => ({ code: c, name: 'RBP-Bagru' }), flowChallanWrite: async (ch) => { ch.no = 'RFD-T1'; written.push(ch); return ''; },
  rfdOfficeSend: async (o, k, q) => { sends.push([o.id, k, q]); return ''; }, ptIsoDate: s => s.slice(0, 10), flowChallanPrint: () => '', flowShelfChallanShow() {}, ptOpenDialog() {}, flowShCommit: function () {},
  flowChStock: () => ({ free: 500, short: 0 }), flowChPill: () => '', $: () => ({ value: '' }), flowShDraw() {}, ptDlgMsg() {}, setTimeout: f => 0, document: undefined };
vm.createContext(ctx);
/* the window's own beginning and end of a save, from the same file */
const from = src.indexOf('const flowShAsking = '), to = src.indexOf('/** Yes: printer by printer', from);
if (from < 0 || to < 0) throw new Error('flowShAsking … flowShEnd not found');
vm.runInContext(src.slice(from, to) + src.slice(i) +'\nthis.T={flowVoShRows,flowVoSplit,flowVoQty,flowVoGoing,flowVoCommit,flowVoChallanLines,flowVoByPrinter,setSH:s=>{FLOW_SH=s}};', ctx);
const T = ctx.T;
const rows = T.flowVoShRows('Sheeting 112');
ok('one row for the order and fabric', rows.length === 1 && rows[0].toSend === 300 && rows[0].lines.length === 2);
ok('another fabric gives nothing', T.flowVoShRows('Cambric').length === 0);
const sp = T.flowVoSplit(rows[0], 250);
ok('250 m split first line 100, second 150', sp.length === 2 && sp[0].take === 100 && sp[1].take === 150, JSON.stringify(sp.map(x => x.take)));
const S = { fabric: 'Sheeting 112', vo: rows, voQty: {}, tick: new Set([rows[0].id]), q: '', show: '', review: { note: 'van' }, kind: 'vo' };
T.setSH(S);
ok('qty defaults to what is to send', T.flowVoQty(S, rows[0]) === 300);
S.voQty[rows[0].id] = 250;
(async () => {
  const er = await T.flowVoCommit();
  ok('commit succeeds', er === '', er);
  ok('one challan to the order printer, 250 m, lines flagged vo', written.length === 1 && written[0].vendor.code === 'VND001' && written[0].lines.every(l => l.vo) && written[0].lines.reduce((a, l) => a + l.metres, 0) === 250);
  ok('order records the same 250 m as sent', sends.length === 1 && sends[0][0] === 'vpo_1' && sends[0][2] === 250, JSON.stringify(sends));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
