/* The printer's new page as the tests find it: the portal's own functions cut out of src/, the page's files whole, and a
 * stand-in browser and database. All printers, orders and SKUs are made up. VPG_FILE + VPG_SRC swap one file for a broken copy. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = name => fs.readFileSync(process.env.VPG_FILE === name ? process.env.VPG_SRC : path.join(APP, name), 'utf8').replace(/\r\n/g, '\n');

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
const parts = (file, names) => { const src = read(file); return names.split(' ').map(n => part(src, n)).join('\n'); };
const PAGE_FILES = ['', '-rules', '-words', '-cloth', '-issues', '-orders', '-send', '-save', '-slip', '-excel', '-pdf', '-links', '-uat'].map(x => `vendors/portal/vendor-page${x}.js`);
const code = () => [
  parts('core/setup.js', 'esc'), parts('core/gates.js', 'obUC'), parts('core/database-read.js', 'ptList ptDtMs'), parts('core/helpers.js', 'dToday dTodayIndia'), parts('vendors/rfd/rfd-stock-auto.js', 'fabKey'),
  parts('flow/flow-core.js', 'flowKey'),
  parts('flow/flow-challan.js', 'flowFlagOff flowSwitchOn flowClothLinesOn flowClothArrived flowClothPrinterSent flowClothPrintedBack flowProgBack'),
  parts('flow/flow-vendor.js', 'flowVpGate flowVpHoldApply'),
  parts('vendors/orders/accept-delivery.js', 'vlOk vlNo vlQtyOf'), parts('vendors/orders/day-by-day.js', 'voDayOf'),
  parts('vendors/orders/vendor-orders.js', 'voLines voRunning voUnit voQty voDels voDone voWant voProm voDue voDays VO_SOON VO_DUE_CTX voFlowCtx voParts voDueOf'),
  parts('vendors/portal/vendor-portal.js', 'voWhenMs vpVisible vpPortalRows vpIsShop vpIsPpcShop vpIsCustom vpLineIsDone vpFullOf vpQty vpDone vpForOrders vpOrderIso vpColour'
    + ' VP_RECV_CNT vpRecvKey vpRecvCnt vpRecvOf vpRecvAll vpVsKey vpVsAll vpVsOf vpVsRound vpVsCounts vpVsWaits vpVsSum vpVsWait vpVsApproved vpOrdOf vpRejAll vpRejOf vpRejSum vpSentKept vpRawCtx vpLineRaw vpPicSku vpVsCan vpVsSplit vpPromiseOnto'),
  parts('vendors/portal/printer-cloth.js', 'pclCopies pclLineKeys pclIsHeld pclPrinterSent pclMayReceive pclReceive pclWithLinesReceived'),
  parts('vendors/portal/printer-receive.js', 'vprIsoOfDmy'),
  parts('vendors/portal/daily-challan.js', 'dchDmy dchCompact dchToday dchNextNo dchArticle'),
  read('vendors/portal/vendor-lines.js'), ...PAGE_FILES.map(read),
].join('\n');

const copy = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
/** A database of paths: reads give copies, one patch writes all its paths or none. */
function database(tree) {
  const db = { tree: copy(tree), patches: [], failNext: '' };
  const at = p => p.split('/').reduce((v, k) => (v == null ? v : v[k]), db.tree);
  db.get = async p => copy(at(p));
  db.put = (p, v) => { const keys = p.split('/'), last = keys.pop(); let node = db.tree; keys.forEach(k => { node = node[k] = node[k] || {}; }); node[last] = copy(v); };
  db.patch = async patch => {
    const fail = db.failNext; db.failNext = '';
    if (fail === 'refused') throw new Error('permission denied');
    db.patches.push(copy(patch)); Object.entries(patch).forEach(([p, v]) => db.put(p, v));
    if (fail === 'lost') throw new Error('no answer');
  };
  return db;
}

const cutLine = (sku, qty, more) => Object.assign({ lineId: 'l_' + sku, sku, qty, color: 'Sage ' + sku, size: '18x18', articleSubtype: 'Pillow', priority: 'P1', deliveryDate: '2026-12-20', flowPart: 'AMZ-1__' + sku + '|x' }, more);
const order = (id, lines, more) => Object.assign({ id, orderNo: 'VPO-' + id, vendorCode: 'VND001', orderType: 'cut', orderDate: '01/12/2026', status: 'Placed', demandSource: 'ppc', lines }, more);
const cloth = (no, sku, pcs, more) => Object.assign({ kind: 'cloth', no, date: '2026-12-02', lines: [{ orderNo: 'AMZ-1', sku, pcs, metres: 0, unit: 'pcs' }] }, more);
const arrived = { received: { at: '2026-12-03T04:00:00Z' } };

/** The page for printer VND001. who: 'printer', or 'admin' looking as the printer. */
function app({ orders = [], challans = {}, who = 'printer', uat, tree = {} } = {}) {
  const db = database(Object.assign({ pt_vendorOrders: { VND001: Object.fromEntries(orders.map(o => [o.id, o])) }, pt_vendorChallans: { VND001: challans } }, tree));
  const els = {}, said = [];
  const el = id => els[id] || (els[id] = { id, innerHTML: '', value: '', open: false, classes: new Set(), classList: { add: c => els[id].classes.add(c), remove: c => els[id].classes.delete(c), contains: c => els[id].classes.has(c), toggle() {} },
    addEventListener() {}, insertAdjacentHTML(_, h) { els[id].innerHTML += h; }, showModal() { els[id].open = true; }, close() { els[id].open = false; }, scrollIntoView() {} });
  const admin = who === 'admin';
  const rows = orders.map(copy);
  const ctx = {
    $: el, document: { querySelector: () => null, querySelectorAll: () => [], activeElement: null, addEventListener() {} }, window: { scrollTo() {}, __UAT: uat },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console: { warn() {} }, setTimeout: () => 0, clearTimeout() {},
    ME: { admin, email: 'printer@example.com' }, NAV_IS_VENDOR: !admin, spIsVendor: () => !admin,
    VP: { code: 'VND001', name: 'Sample Printer', rows, viewAs: admin }, PCL: { code: 'VND001', read: 'VND001', rows: [], err: '', busy: '' }, DCH: { saved: null },
    FLOW: { cloth: null, ch: null }, FLOW_ON: true, FLOW_VP_AS: null,
    ptGet: db.get, ptPatch: p => db.patch(p), plCopyMark: async (code, no, what, stamp) => { const path = `pt_vendorChallans/${code}/${no}`, c = await db.get(path); if (!c) return `Challan ${no} is not in your list`; db.put(path + '/' + what, stamp); return ''; },
    plCopyMarkLines: async () => '', pswOn: () => true, vpOnPin: () => false, pinOpenChange() {}, ensureVp: async () => {}, pclLoad: async () => {},
    ptImgOf: () => undefined, ptImgSrc: u => u, ptImgFill() {}, flowRows: () => [], nf: String,
    pswShowVend: () => false, rfdFabrics: () => [], rfdSizeGroups: () => [], flowVoIsFlow: () => false, createImageBitmap: null,
  };
  const api = 'VPG, VPG_PAGES, VPG_CARDS, VPG_ACTIONS, vpgRender, vpgSetData, vpgLine, vpgSetValue, vpgSendNow, vpgCancelNow, vpgReceiveCloth, vpgSendIssue, vpgSaveOrderDates, vpgMaySave, vpgMayCancel, vpgActing,'
    + ' vpgIsLate, vpgIsPastWaiting, vpgPending, vpgLeftToSend, vpgClothLeft, vpgReadSend, vpgTyped, vpgNotes, vpgOrdersSheet, vpgShownLines, vpgChallanPdf, vpgChallanPaper, vpgXlFile, vpgSentEntry, pswShowVend: () => pswShowVend()';
  const made = new Function(...Object.keys(ctx), `${code()}\nvpgRender.data = () => VPG.data;\nreturn { ${api} };`)(...Object.values(ctx));
  made.db = db; made.VP = ctx.VP; made.PCL = ctx.PCL; made.els = els;
  made.said = () => (els.vpgToast ? els.vpgToast.innerHTML : '');
  /** Draw the page as after a load: the challan copies are those in the database. */
  made.load = () => { ctx.PCL.rows = Object.values(challans).filter(c => c.kind).map(copy); made.vpgRender(); return made; };
  return made.load();
}

function checks() {
  const t = { pass: 0, fail: 0 };
  t.ok = (name, cond, extra) => { if (cond) t.pass++; else { t.fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
  t.same = (name, got, want) => t.ok(name, JSON.stringify(got) === JSON.stringify(want), got);
  t.done = () => { console.log(`${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0); };
  return t;
}
module.exports = { app, checks, order, cutLine, cloth, arrived, read, PAGE_FILES };
