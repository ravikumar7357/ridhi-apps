/* RECEIVE WITHOUT THE PRINTER'S ENTRY (orders/board-receive-bypass.js).
 *   node tests/board-receive-bypass-test.js
 * The whole file runs against stubs; flowDueRecvSave and what it needs are the real ones, cut out of flow/flow-receive.js. The save runs with
 * the blocking rule both ways: off (as on dev) and on (as on the live ERP since 15 Dec). */
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const BP = rd('orders/board-receive-bypass.js'), FR = rd('flow/flow-receive.js'), SB = rd('orders/shp-board.js');
const cut = (src, head) => { const i = src.indexOf(head); if (i < 0) throw new Error(head + ' not found'); return src.slice(i, src.indexOf('\n}', i) + 2); };
const line = (src, head) => { const i = src.indexOf(head); if (i < 0) throw new Error(head + ' not found'); return src.slice(i, src.indexOf('\n', i)); };
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };

const RULE = /const must = (true|false);/;
if (!RULE.test(FR)) throw new Error('the rule switch in flowVsCheck was not found');
const LINE = { orderNo: 'SHP-1', sku: 'S1' }, KEY = 'SHP-1__S1';

function load(o) {
  const writes = [], els = {};
  const el = id => els[id] || (els[id] = { className: '', textContent: '' });
  const row = Object.assign({ printer: 'Sanganer Prints', code: 'P1', orderNo: 'SHP-1', sku: 'S1', l: { key: KEY, sku: 'S1' }, unit: 'pcs', need: 10, back: 0, left: 10, notSent: 0, mPerPc: 1, po: '', test: false }, o.row);
  const ch = o.noChallan ? {} : { 'RFD-1': { no: 'RFD-1', date: '2026-12-20', lines: [{ key: KEY, sent: 10 }], receipts: {} } };
  const ctx = { $: id => (id === 'shpbBpDed' ? (o.ded === undefined ? null : { checked: o.ded }) : el(id)), esc: s => String(s), dToday: () => '2026-12-24', ME: { email: 'store@x' }, FLOW: o.unread ? {} : { ppc: {}, ch },
    spIsVendor: () => !!o.vendor, shpbMay: a => (o.may || ['prcv', 'cut', 'issue']).includes(a), shpbLineOf: () => LINE, shpbAfter: () => { ctx.drawn = true; },
    ptOpenDialog: c => { ctx.dlg = c; }, flowKey: (a, b) => a + '__' + b, flowDueToTakeIn: () => (o.nothing ? [] : [row]), flowQtyTxt: (q, u) => q + ' ' + u,
    flowR2: n => Math.round(n * 100) / 100, flowVsPending: () => ({ vs: o.said || 0, pending: o.said || 0, blocked: !o.said }), flowVsRuleOn: () => true,
    flowChSent: l => l.sent, flowChMoved: () => false, flowChRecv: c => { const s = {}; Object.values(c.receipts || {}).forEach(r => Object.entries(r.items).forEach(([k, q]) => { s[k] = (s[k] || 0) + q; })); return s; },
    flowGuard: async () => o.guard || '', flowServerNo: async n => n, flowChallanNo: () => 'RFD-NEW', flowClaim: async (p, v) => { writes.push({ [p]: v }); return ''; }, flowChSeenFresh: async () => {}, ptCas: async () => '',
    ptPatch: async p => { if (o.down) throw new Error('network down'); writes.push(p); } };
  const names = Object.keys(ctx);
  const src = [line(FR, 'const FLOW_CLOTH_OVER ='), line(FR, 'const flowMostOf ='), line(FR, 'const flowDueOf ='), cut(FR, 'function flowDueOpenChs('), cut(FR, 'function flowRecvDateErr('), cut(FR, 'function flowDateAsk('),
    cut(FR, 'function flowVsCheck(').replace(RULE, 'const must = ' + !!o.rule + ';'), cut(FR, 'async function flowDueRecvSave('), BP].join('\n');
  const api = new Function(...names, src + '\nreturn { shpbBypassBtn, shpbBypassOpen, shpbBypassSave, flowDueRecvSave };')(...names.map(k => ctx[k]));
  return Object.assign(api, { ctx, writes, els });
}
const V = o => Object.assign({ qty: 10, date: '2026-12-24', why: 'here', note: '' }, o);
const receiptOf = w => { const p = w[0] || {}, k = Object.keys(p).find(x => /\/receipts\//.test(x)); return p[k]; };

(async () => {
  for (const rule of [false, true]) {
    const as = rule ? 'rule on (live): ' : 'rule off (dev): ';
    const A = load({ rule }), er = await A.shpbBypassSave(LINE, V()), rc = receiptOf(A.writes) || {};
    ok(as + 'goods the printer never entered are received on the challan', er === '' && rc.items && rc.items[KEY] === 10, er);
    ok(as + 'the receipt says who, why, and it is in the note', !!rc.noPrinterEntry && rc.noPrinterEntry.by === 'store@x' && /has not entered/.test(rc.noPrinterEntry.why) && /without the printer's entry/.test(rc.note), JSON.stringify(rc));
    const B = load({ rule }), more = await B.shpbBypassSave(LINE, V({ qty: 11 }));
    ok(as + 'more than is still to come is refused', /more than/.test(more) && !B.writes.length, more);
    const C = load({ rule, noChallan: true, row: { notSent: 10 } }), e3 = await C.shpbBypassSave(LINE, V({ deduct: false })), rec = (C.writes[0] || {})['pt_flowChallans/RFD-NEW'] || {};
    ok(as + 'no RFD challan: one record challan, marked the same, the RFD stock choice kept', e3 === '' && rec.recordOnly && rec.deduct === false && rec.receipts.r0.noPrinterEntry.by === 'store@x', e3 + JSON.stringify(rec));
  }
  { const A = load({ rule: true }), er = await A.flowDueRecvSave('P1', { [KEY]: 10 }, {});
    ok('the ordinary receive is still stopped by the live rule', /has not said it sent/.test(er) && !A.writes.length, er);
    const er2 = await A.flowDueRecvSave('P1', { [KEY]: 10 }, { bypass: { why: '  ' } });
    ok('…and a bypass with no reason is not one', /has not said it sent/.test(er2) && !A.writes.length, er2);
    const B = load({}); await B.flowDueRecvSave('P1', { [KEY]: 10 }, {});
    ok('…an ordinary receipt carries no mark', !('noPrinterEntry' in receiptOf(B.writes))); }

  { const A = load({}); let asked = 0; global.srvOn = () => { asked++; return false; };
    await A.shpbBypassSave(LINE, V()); const byBypass = asked; await load({}).flowDueRecvSave('P1', { [KEY]: 10 }, {}); delete global.srvOn;
    ok('the R-one server check is not asked about a bypass (it does not know the mark), and still is for an ordinary receipt', byBypass === 0 && asked === 1, byBypass + '/' + asked); }

  const no = async (n, o, v, re) => { const A = load(o), er = await A.shpbBypassSave(LINE, V(v)); ok(n, re.test(er) && !A.writes.length, er); };
  await no('no reason picked: refused', {}, { why: '' }, /Pick why/);
  await no('"Other" with no note: refused', {}, { why: 'other' }, /reason in the note/);
  await no('no quantity: refused', {}, { qty: '' }, /how much came/);
  await no('part of a piece: refused', {}, { qty: 1.5 }, /whole/);
  await no('a day after today: refused', {}, { date: '2026-12-25' }, /after today/);
  await no('somebody else saved first: refused', { guard: 'Somebody else saved here just now' }, {}, /Somebody else/);
  await no('the network is down: said, not saved', { down: true }, {}, /Could not save: network down/);
  await no('nothing is owed any more: refused', { nothing: true }, {}, /Nothing is still to come/);
  await no('somebody who only does QC: refused', { may: ['qc'] }, {}, /do not have the right/);
  await no('a vendor: refused', { vendor: true }, {}, /do not have the right/);

  ok('the button: for those who receive, cut or issue, only while something waits', ['prcv', 'cut', 'issue'].every(a => /data-shpb-act="bypass"/.test(load({ may: [a] }).shpbBypassBtn(KEY, 5)))
    && load({}).shpbBypassBtn(KEY, 0) === '' && load({ may: ['qc'] }).shpbBypassBtn(KEY, 5) === '' && load({ vendor: true }).shpbBypassBtn(KEY, 5) === '');
  { const A = load({}); A.shpbBypassOpen(KEY); const d = A.ctx.dlg;
    ok('the window offers what is still to come and asks why', d && d.fields.find(f => f.key === 'qty').value === 10 && d.fields.find(f => f.key === 'why').value === '');
    const er = await d.onSave(V());
    ok('…saving draws the board again and says what was done', er === '' && A.ctx.drawn && /RFD-1/.test(A.els.odMsg.textContent), er); }
  { const A = load({ said: 10 }); A.shpbBypassOpen(KEY); ok('the printer has entered all of it: sent to the ordinary Receive', !A.ctx.dlg && /Use the Receive button/.test(A.els.odMsg.textContent)); }
  { const A = load({ said: 4 }); A.shpbBypassOpen(KEY); ok('the printer entered only part: the window opens and says so', !!A.ctx.dlg && /entered only 4 pcs/.test(A.ctx.dlg.subtitle)); }
  { const A = load({ unread: true }); A.shpbBypassOpen(KEY); ok('the printers\' orders not read yet: said, no window', !A.ctx.dlg && /still being read/.test(A.els.odMsg.textContent)); }
  ok('the board draws the button in the Printer receive cell and opens the window', /shpbPrcvFmt\(r\), shpbBypassBtn\(k, s\.prcW\)\)/.test(SB) && /if \(act === 'bypass'\) return shpbBypassOpen\(key\);/.test(SB));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
