/* RECEIVE WITHOUT THE PRINTER'S ENTRY (orders/board-receive-bypass.js).
 *   node tests/board-receive-bypass-test.js
 * The file runs against a small stubbed page. The rule (flowVsNewOrder, flowVsOfKey, flowVsPending, flowVsCheck) and the save
 * (flowDueRecvSave) are the real ones, cut out of flow/flow-receive.js, as they stand: a print order dated 15 Dec 2026 or later can be
 * received only for what its printer entered as sent. */
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const BP = rd('orders/board-receive-bypass.js'), FR = rd('flow/flow-receive.js'), SB = rd('orders/shp-board.js');
const cut = (src, head) => { const i = src.indexOf(head); if (i < 0) throw new Error(head + ' not found'); return src.slice(i, src.indexOf('\n}', i) + 2); };
const line = (src, head) => { const i = src.indexOf(head); if (i < 0) throw new Error(head + ' not found'); return src.slice(i, src.indexOf('\n', i)); };
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };

const LINE = { orderNo: 'SHP-1', sku: 'S1' }, KEY = 'SHP-1__S1';

/* o.day: the print order's date (null = no print order known); o.said: pieces its printer entered as sent; o.back: pieces already in */
function load(o) {
  const writes = [], els = {}, back = o.back || 0;
  const el = id => els[id] || (els[id] = { className: '', textContent: '' });
  const row = Object.assign({ printer: 'Sanganer Prints', code: 'P1', orderNo: 'SHP-1', sku: 'S1', l: { key: KEY, sku: 'S1' }, unit: 'pcs', need: 10, back, left: 10 - back, notSent: 0, mPerPc: 1, po: 'PO-1', test: false }, o.row);
  const ch = o.noChallan ? {} : { 'RFD-1': { no: 'RFD-1', date: '2026-12-20', lines: [{ key: KEY, sent: 10 }], receipts: back ? { r1: { items: { [KEY]: back } } } : {} } };
  const day = o.day === undefined ? '16/12/2026' : o.day;
  const po = day === null ? {} : { 'PO-1': { items: { [KEY]: { unit: 'pcs' } }, vo: { cut: { code: 'P1', id: 'V1' } } } };
  const VO = { rows: day === null ? [] : [{ vendorCode: 'P1', id: 'V1', orderDate: day, lines: [{ flowPart: KEY, said: o.said || 0 }] }] };
  const ctx = { $: id => (id === 'shpbBpDed' ? (o.ded === undefined ? null : { checked: o.ded }) : el(id)), esc: s => String(s), dToday: () => '2026-12-24', ME: { email: 'store@x' }, FLOW: o.unread ? {} : { ppc: {}, ch, po }, VO, FLOW_RUF: '~r',
    spIsVendor: () => !!o.vendor, shpbMay: a => (o.may || ['prcv', 'cut', 'issue']).includes(a), shpbLineOf: () => LINE, shpbAfter: () => { ctx.drawn = true; },
    shpbFlowState: () => { if (o.broken) throw new Error('not readable'); return o.noState ? null : { key: KEY, po: 'PO-1', fabUnit: 'pcs', fabNeed: 10, challan: back ? { recv: back } : null }; },
    ptOpenDialog: c => { ctx.dlg = c; }, flowKey: (a, b) => a + '__' + b, flowDueToTakeIn: () => (o.nothing ? [] : [row]), flowQtyTxt: (q, u) => q + ' ' + u,
    flowR2: n => Math.round(n * 100) / 100, flowVsRuleOn: () => true, voLines: v => v.lines, vpVsOf: (v, l) => [l.said], vpVsSum: a => a.reduce((x, y) => x + y, 0), vpSentKept: (v, l) => l.said,
    flowChIndex: () => (back ? { [KEY]: { recv: back } } : {}),
    flowChSent: l => l.sent, flowChMoved: () => false, flowChRecv: c => { const s = {}; Object.values(c.receipts || {}).forEach(r => Object.entries(r.items).forEach(([k, q]) => { s[k] = (s[k] || 0) + q; })); return s; },
    flowGuard: async () => o.guard || '', flowServerNo: async n => n, flowChallanNo: () => 'RFD-NEW', flowClaim: async (p, v) => { writes.push({ [p]: v }); return ''; }, flowChSeenFresh: async () => {}, ptCas: async () => '',
    srvOn: () => { ctx.asked = (ctx.asked || 0) + 1; return false; }, console: { warn() {}, log() {} },
    ptPatch: async p => { if (o.down) throw new Error('network down'); writes.push(p); } };
  const names = Object.keys(ctx);
  const src = [line(FR, 'const FLOW_CLOTH_OVER ='), line(FR, 'const flowMostOf ='), line(FR, 'const flowDueOf ='), line(FR, 'const FLOW_VS_FROM ='), line(FR, 'let FLOW_VOIX ='),
    cut(FR, 'function flowVoIndex('), cut(FR, 'function flowVsNewOrder('), cut(FR, 'function flowVsOfKey('), cut(FR, 'function flowVsPending('), cut(FR, 'function flowVsCheck('),
    cut(FR, 'function flowDueOpenChs('), cut(FR, 'function flowRecvDateErr('), cut(FR, 'function flowDateAsk('), cut(FR, 'async function flowDueRecvSave('), cut(FR, 'async function flowDueRecvDo('), BP].join('\n');
  const api = new Function(...names, src + '\nreturn { shpbBypassBtn, shpbBypassOpen, shpbBypassSave, flowDueRecvSave };')(...names.map(k => ctx[k]));
  return Object.assign(api, { ctx, writes, els });
}
const V = o => Object.assign({ qty: 10, date: '2026-12-24', why: 'here', note: '' }, o);
const receiptOf = w => { const p = w[0] || {}, k = Object.keys(p).find(x => /\/receipts\//.test(x)); return p[k]; };
const has = (o, waiting) => /data-shpb-act="bypass"/.test(load(o).shpbBypassBtn(LINE, KEY, waiting === undefined ? 5 : waiting));

(async () => {
  console.log('The save');
  { const A = load({}), er = await A.flowDueRecvSave('P1', { [KEY]: 10 }, {});
    ok('the problem: the ordinary receive is stopped while the printer has entered nothing', /has not said it sent/.test(er) && !A.writes.length, er);
    const er2 = await A.flowDueRecvSave('P1', { [KEY]: 10 }, { bypass: { why: '  ' } });
    ok('a bypass with no reason is not one', /has not said it sent/.test(er2) && !A.writes.length, er2); }
  { const A = load({}), er = await A.shpbBypassSave(LINE, V()), rc = receiptOf(A.writes) || {};
    ok('the bypass takes the same goods in, on the challan', er === '' && rc.items && rc.items[KEY] === 10, er);
    ok('the receipt says who and why, and it is in the note', !!rc.noPrinterEntry && rc.noPrinterEntry.by === 'store@x' && /has not entered/.test(rc.noPrinterEntry.why) && /without the printer's entry/.test(rc.note), JSON.stringify(rc));
    ok('the R-one server check is asked about it as about any receipt (its action knows the mark, 25 Dec)', A.ctx.asked === 1, String(A.ctx.asked)); }
  { const A = load({ said: 10 }), er = await A.flowDueRecvSave('P1', { [KEY]: 10 }, {});
    ok('an ordinary receipt is as before: no mark, and the server check is asked', er === '' && !('noPrinterEntry' in receiptOf(A.writes)) && A.ctx.asked === 1, er); }
  { const A = load({ noChallan: true, row: { notSent: 10 } }), er = await A.shpbBypassSave(LINE, V({ deduct: false })), rec = (A.writes[0] || {})['pt_flowChallans/RFD-NEW'] || {};
    ok('no RFD challan: one record challan, marked the same, the RFD stock choice kept', er === '' && rec.recordOnly && rec.deduct === false && rec.receipts.r0.noPrinterEntry.by === 'store@x', er + JSON.stringify(rec)); }

  console.log('Refused');
  const no = async (n, o, v, re) => { const A = load(o), er = await A.shpbBypassSave(LINE, V(v)); ok(n, re.test(er) && !A.writes.length, er); };
  await no('more than is still to come', {}, { qty: 11 }, /more than/);
  await no('more than is left after a part receipt', { back: 4 }, { qty: 7 }, /more than/);
  await no('no reason picked', {}, { why: '' }, /Pick why/);
  await no('"Other" with no note', {}, { why: 'other' }, /reason in the note/);
  await no('no quantity', {}, { qty: '' }, /how much came/);
  await no('part of a piece', {}, { qty: 1.5 }, /whole/);
  await no('a day after today', {}, { date: '2026-12-25' }, /after today/);
  await no('somebody else saved first', { guard: 'Somebody else saved here just now' }, {}, /Somebody else/);
  await no('the network is down: said, not saved', { down: true }, {}, /Could not save: network down/);
  await no('nothing is owed any more', { nothing: true }, {}, /Nothing is still to come/);
  await no('somebody who only does QC', { may: ['qc'] }, {}, /do not have the right/);
  await no('a vendor', { vendor: true }, {}, /do not have the right/);

  console.log('The button');
  ok('for those who receive, cut or issue', ['prcv', 'cut', 'issue'].every(a => has({ may: [a] })));
  ok('not for QC only, nor for a vendor', !has({ may: ['qc'] }) && !has({ vendor: true }));
  ok('not when nothing waits at the printer', !has({}, 0));
  ok('a print order of 15 Dec has it, one of 14 Dec does not (the rule does not hold that one)', has({ day: '15/12/2026' }) && !has({ day: '14/12/2026' }));
  ok('no print order known: not there', !has({ day: null }));
  ok('the printer entered part: there. All of it: not there', has({ said: 4 }) && !has({ said: 10 }));
  ok('4 entered and 4 in, 6 to come: there. 10 entered and 4 in: not there', has({ said: 4, back: 4 }) && !has({ said: 10, back: 4 }));
  ok('a line whose state cannot be read keeps the button and does not stop the board; a line not in the flow has none', has({ broken: true }) && !has({ noState: true }));

  console.log('The window');
  { const A = load({}); A.shpbBypassOpen(KEY); const d = A.ctx.dlg;
    ok('it offers what is still to come and asks why', d && d.fields.find(f => f.key === 'qty').value === 10 && d.fields.find(f => f.key === 'why').value === '');
    const er = await d.onSave(V());
    ok('saving draws the board again and says what was done', er === '' && A.ctx.drawn && /RFD-1/.test(A.els.odMsg.textContent), er); }
  const sentTo = (n, o, re) => { const A = load(o); A.shpbBypassOpen(KEY); ok(n, !A.ctx.dlg && re.test(A.els.odMsg.textContent), A.els.odMsg && A.els.odMsg.textContent); };
  sentTo('the printer has entered all of it: the ordinary Receive', { said: 10 }, /has entered this line.*Use the Receive button/);
  sentTo('an order from before 15 Dec: the ordinary Receive', { day: '14/12/2026' }, /does not need.*Use the Receive button/);
  sentTo('the printers\' orders not read yet: said', { unread: true }, /still being read/);
  { const A = load({ said: 4 }); A.shpbBypassOpen(KEY); ok('the printer entered only part: it opens and says so', !!A.ctx.dlg && /entered only 4 pcs/.test(A.ctx.dlg.subtitle)); }
  ok('the board draws the button in the Printer receive cell and opens the window', /shpbPrcvFmt\(r\), shpbBypassBtn\(r, k, s\.prcW\)\)/.test(SB) && /if \(act === 'bypass'\) return shpbBypassOpen\(key\);/.test(SB));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
