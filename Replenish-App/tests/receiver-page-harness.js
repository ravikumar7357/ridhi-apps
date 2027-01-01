/* The Receiver's new page run without a browser: the real page files, the real readers and the real receipt writer
 * (vprReceiveFor → flowDueRecvSave), over a made-up database kept in memory. All printers, orders and SKUs are made up.
 * RCV_DIR / PR_SRC / FR_SRC point at broken copies (tests/teeth/teeth-receiver-page.js). */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const own = (name, env) => read(process.env[env] || path.join(APP, name));

/** One top-level function or const out of a source file: from its first line to where it reads as complete code. */
function part(src, name) {
  const lines = src.split('\n'), start = lines.findIndex(l => new RegExp(`^(?:async )?(?:function|const|let) ${name}\\b`).test(l));
  if (start < 0) throw new Error('not found in the app: ' + name);
  for (let end = start + 1; end <= lines.length; end++) {
    if (/^\s+(\.|&&|\|\||\?|:)/.test(lines[end] || '')) continue;
    const text = lines.slice(start, end).join('\n');
    try { new Function(text); return text; } catch (e) { /* not closed yet: read on */ }
  }
  throw new Error('never closes: ' + name);
}
const parts = (src, names) => names.split(' ').map(n => part(src, n)).join('\n');
const from = (file, names) => parts(read(path.join(APP, file)), names);
const REAL = () => [
  from('core/gates.js', 'obUC'), from('core/database-read.js', 'ptList ptDtMs'), from('core/helpers.js', 'dToday'), from('vendors/rfd/rfd-stock-auto.js', 'fabKey'),
  from('flow/flow-core.js', 'flowKey flowGuard flowClaim'), from('flow/flow-ppc.js', 'flowR2'), from('flow/flow-printorder.js', 'FLOW_RUF'), from('flow/flow-test-order.js', 'flowIsTest'),
  from('flow/flow-challan.js', 'flowFlagOff flowSwitchOn flowClothLinesOn flowClothArrived flowClothPrinterSent flowClothPrintedBack flowProgBack'),
  parts(own('flow/flow-receive.js', 'FR_SRC'), 'flowQtyTxt flowChUnit flowChSent FLOW_CHX flowChMoved flowChRecv flowChIndex flowDateAsk flowDateAskNote flowRecvRows flowRecvDateErr flowVsRuleOn flowVsCheck'
    + ' FLOW_VOIX flowVoIndex FLOW_CLOTH_OVER flowMostOf flowDueDay flowExtraAsks flowExtraAnswer flowDueOf flowDueOpenChs flowDueRecvSave flowDueRecvDo'),
  from('flow/flow-vendor.js', 'flowVpGate flowVpHoldApply'), from('vendors/portal/gate-page-entry.js', 'gatChallansOf'),
  from('vendors/orders/accept-delivery.js', 'vlOk vlNo vlQtyOf'), from('vendors/orders/day-by-day.js', 'voDayOf'),
  from('vendors/orders/vendor-orders.js', 'voLines voRunning voUnit voQty voDels voDone voWant voProm voDue voDays VO_SOON VO_DUE_CTX voFlowCtx voParts voDueOf'),
  from('vendors/portal/vendor-portal.js', 'voWhenMs vpVisible vpPortalRows vpIsShop vpIsPpcShop vpIsCustom vpLineIsDone vpFullOf vpQty vpDone vpForOrders vpOrderIso vpColour'
    + ' VP_RECV_CNT vpRecvKey vpRecvCnt vpRecvOf vpRecvAll vpVsKey vpVsAll vpVsOf vpVsRound vpVsCounts vpVsWaits vpVsSum vpVsWait vpVsApproved vpOrdOf vpRejAll vpRejOf vpRejSum vpSentKept vpRawCtx vpLineRaw vpPicSku'),
  from('vendors/portal/printer-cloth.js', 'pclCopies pclLineKeys pclIsHeld pclPrinterSent'),
  parts(own('vendors/portal/printer-receive.js', 'PR_SRC'), 'VPR vprKeys VPR_IX vprDueIndex vprTargets vprOffer vprKeysPending vprPendingAll vprIsoOfDmy vprSplit vprShareOut vprWholePieces vprRoundMetres vprOnlyGiven'
    + ' vprReceive vprReceiveLine vprReceiveFor vprFabricOf vprSkuFabric vprOfferAs vprReject VPR_REJ_REASONS VPR_REJ vprReady'),
  read(path.join(APP, 'vendors/portal/vendor-lines.js')),
].join('\n');
const PAGE_FILES = ['', '-data', '-goods', '-save', '-orders', '-requests', '-history'].map(n => `receiver-page${n}.js`);
const PAGE = () => PAGE_FILES.map(name => {
  const broken = process.env.RCV_DIR && path.join(process.env.RCV_DIR, name);
  return read(broken && fs.existsSync(broken) ? broken : path.join(APP, 'vendors/portal', name));
}).join('\n');

const copy = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const at = (db, p) => p.split('/').reduce((node, k) => (node == null ? null : node[k]), db);
function put(db, p, v) {
  const keys = p.split('/'), last = keys.pop(), node = keys.reduce((n, k) => (n[k] = n[k] || {}), db);
  if (v === null) delete node[last]; else node[last] = copy(v);
}

/** Printer VND001: one order, two cut SKUs of 100 pieces; it has sent 60 of A and 30 of B; our challan RFD-1 is open. */
function makeDb() {
  const line = (sku, color) => ({ lineId: 'l_' + sku, sku, qty: 100, color, size: '18x18', articleSubtype: 'Pillow', deliveryDate: '2099-01-01', flowPart: `AMZ-1__${sku}|x` });
  const batch = (sku, qty) => ({ lineId: 'l_' + sku, sku, qty, at: '2026-12-05T04:00:00Z', unit: 'pcs', challan: 'DC-1' });
  const flat = sku => ({ key: 'AMZ-1__' + sku, orderNo: 'AMZ-1', sku, pcs: 100, metres: 0, print: { kind: 'sku' } });
  return {
    pt_vendorOrders: { VND001: { o1: { id: 'o1', orderNo: 'VPO-1', vendorCode: 'VND001', vendorName: 'Sample Printer', orderType: 'cut', orderDate: '01/12/2026', status: 'Placed', demandSource: 'ppc',
      lines: [line('A', 'Sage'), line('B', 'Teal')], vSent: { k1: batch('A', 60), k2: batch('B', 30) } } } },
    pt_flowChallans: { 'RFD-1': { no: 'RFD-1', date: '2026-12-01', vendor: { code: 'VND001', name: 'Sample Printer' }, lines: [flat('A'), flat('B')], receipts: {} } },
    pt_gateEntries: { 1: { no: 1, kind: 'printer', status: 'Open', flag: '', vendorCode: 'VND001', sent: 'DC-1', values: { printer: 'Sample Printer', pieces: '90', pDesigns: '2' } } },
    pt_vendorIssues: { VND001: { i1: { id: 'i1', at: '2026-12-06T05:00:00Z', about: 'o1', items: [{ fabric: 'Cambric', type: 'Less cloth came', note: 'two short' }], status: 'Open' } } },
  };
}

/** The app as a signed-in office account sees it. faults.patch(updates) may return 'lost' (written, answer lost) or 'fail'. */
function app({ db = makeDb(), me = { admin: true, tabs: [], email: 'office@example.com' }, faults = {}, viewAs = null } = {}) {
  const writes = [], reads = [], dialogs = [], els = {};
  const element = () => ({ innerHTML: '', classList: { contains: () => false, add() {}, remove() {} }, open: false, close() {}, showModal() {}, contains: () => false,
    addEventListener() {}, querySelector: () => element(), querySelectorAll: () => [] });
  const ctx = {
    FLOW: { ppc: null, ch: null, po: {}, rev: {}, cloth: null, err: '' }, VO: { rows: null, err: '' }, VP: { code: '', name: '', rows: null, dueOnly: '' }, FLOW_ON: true, FLOW_VP_AS: viewAs, ME: me,
    $: id => els[id] || (els[id] = element()), document: { activeElement: null, addEventListener() {} }, window: { scrollTo() {} }, console: { warn() {} }, localStorage: { getItem: () => null },
    navigator: {}, CSS: { escape: s => s },
    esc: s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])), nf: String, voName: c => 'Printer ' + c,
    flowMay: tab => !!(me.admin || (me.tabs || []).includes(tab)), ptImgSrc: u => u, ptImgSpan: () => '', ptImgPatch() {}, ptImgFill: async () => {}, cutSkuOf: () => null,
    ptOpenDialog: cfg => dialogs.push(cfg), flowServerNo: async no => no, flowChallanNo: () => 'RFD-NEW', flowChSeenFresh: async () => {},
    flowRows: () => ctx.rowsOf(ctx.FLOW.ch),
    flowDueToTakeIn: () => ['A', 'B'].map(sku => {
      const back = Object.values((ctx.FLOW.ch || {})['RFD-1'].receipts || {}).reduce((t, r) => t + (+r.items['AMZ-1__' + sku] || 0), 0);
      return { l: { key: 'AMZ-1__' + sku, unit: 'pcs' }, code: 'VND001', printer: 'Sample Printer', unit: 'pcs', need: 100, back, notSent: 0, sku, orderNo: 'AMZ-1' };
    }),
    rowsOf: (() => { const seen = new Map(); return key => { if (!seen.has(key)) seen.set(key, []); return seen.get(key); }; })(),
    flowVoProgSync() {}, flowLoad: async () => { reads.push('flow'); Object.assign(ctx.FLOW, { ppc: {}, ch: copy(db.pt_flowChallans), rev: copy(db.pt_flowRev) || {}, err: '' }); },
    flowClothLoad: async () => { ctx.FLOW.cloth = {}; }, flowEnsureData: async () => { await ctx.flowLoad(true); await ctx.ensureVo(); },
    ensureVo: async () => { if (ctx.VO.rows === null) ctx.VO.rows = Object.entries(copy(db.pt_vendorOrders)).flatMap(([code, list]) => Object.values(list).map(o => Object.assign({ vendorCode: code }, o))); },
    ptGet: async p => copy(at(db, p)), ptGetFresh: async p => copy(at(db, p)),
    ptPut: async (p, v) => { writes.push([p]); put(db, p, v); },
    ptPatch: async updates => {
      const fault = faults.patch && faults.patch(updates);
      if (fault === 'fail') throw new Error('offline');
      writes.push(Object.keys(updates));
      Object.entries(updates).forEach(([p, v]) => put(db, p, v));
      if (fault === 'lost') throw new Error('no answer');
    },
    ptCas: async (p, expect, next) => {
      if (faults.casChanged) return 'changed';
      if (JSON.stringify(at(db, p) == null ? null : at(db, p)) !== JSON.stringify(expect == null ? null : expect)) return 'changed';
      put(db, p, next); if (!p.startsWith('pt_flowRev')) writes.push([p]);
      return '';
    },
    recipeXlsx: rows => JSON.stringify(rows), URL: { createObjectURL: () => '', revokeObjectURL() {} }, Blob: function () {},
  };
  const api = 'RCV, RCV_ACT, rcvRender, rcvDraw, rcvD, rcvReady, rcvReadAgain, rcvRead, rcvPlan, rcvSaveTakes, rcvAskReceive, rcvAskFinish, rcvFinish, rcvGieJudge, rcvGieFind, rcvTakesOf, rcvPageNow,'
    + ' rcvDeliveriesToReceive, rcvHistoryRows, rcvGieRowsCame, rcvGieTally, rcvGieDifference, rcvAskExtra, rcvAnswerExtras, rcvExtraAsks, rcvSendReply, rcvOrdersExcel, rcvReminderText, rcvQtyText, rcvLine, rcvIsLate';
  const made = new Function(...Object.keys(ctx), `${REAL()}\n${PAGE()}\nreturn { ${api} };`)(...Object.values(ctx));
  const receipts = () => Object.values(db.pt_flowChallans['RFD-1'].receipts || {});
  return Object.assign(made, { db, ctx, writes, reads, dialogs, receipts, html: () => made.rcvPageNow(),
    /** Read the page's figures and open GIE 1, as the receiver does. */
    async open(gie = '1') { await made.rcvRead(made.rcvReadAgain); made.RCV.tab = 'receive'; made.RCV.gieText = gie; made.rcvGieFind(); return this; },
    type(sku, fields) { made.RCV.take[`DC-1~o1|${sku === 'A' ? 0 : 1}`] = fields; } });
}

function checks() {
  let pass = 0, fail = 0;
  const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
  const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
  const done = () => { console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
  return { ok, same, done };
}
module.exports = { app, makeDb, checks };
