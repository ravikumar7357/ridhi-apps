/* THE SERVER CHECK OF THE FINISHED GOODS SAVES (24 Dec): press to store, count in / send back, opening stock, stock entry, change and delete,
 * corrections, repeat FBA refused, the Excel sheets, a Custom web order, complete from stock. The real functions of the page run on made-up
 * SKUs and people. What must hold is what erp-server-people-test.js says: off = nothing asked; on = the same writes, words and answer
 * whatever the server does; the server's own action, run for real, agrees; a second press while it is waited for never saves twice; and a
 * store that changed meanwhile is never written over with a figure worked out before.
 *   node tests/erp-server-goods-test.js */
const K = require('./erp-server-goods-kit.js');
const { ok, same, copy, tick, src, cut, line, fn, listed, ME, page, slow, vm } = K;
const FG = 'inventory/finished-goods.js', OM = 'inventory/fg-other-movements.js', XL = 'inventory/fg-receive-excel.js', RP = 'inventory/fg-fba-repeat.js', AC = 'inventory/fg-entry-access.js';
const HELPERS = [
  line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), fn('core/database-read.js', 'ptList'), fn('core/database-read.js', 'ptDtMs'), cut('production/whatsapp.js', 'const ptIsoDate = ', 'function bdEdit('),
  cut('core/helpers.js', 'const dToday = ', '/** Dates that must'), line(FG, 'const fgiNum = '), line('inventory/fg-change-remove.js', 'const fgiRowId = '),
].join('\n');
/* The order checks: on the page, and (the server runs the page's own code for these) for the server too. */
const CHECKS = [
  cut(OM, 'const FGI_KINDS = {', '/** The types'), fn(OM, 'fgiRecvOrderCheck'), cut(AC, 'const fgiCanEntry = ', '/** Fill the order box'), fn('inventory/fg-external-orders.js', 'fgiExtOrder'),
  fn('orders/vendor-holdings.js', 'fgiOutOrderCheck'), line('orders/vendor-holdings.js', 'const fgiOutTxt = '),
  /* made up: the order lines, and dealing an issue to them (the oldest order that still has pieces in the store first) */
  `const ordLines = () => (PTG.ob || []).map(r => ({ orderNo: obUC(r.orderNo), sku: obUC(r.sku), qty: +r.qty, orderDate: '', made: +r.stockDone || 0, pressed: +r.stockDone || 0 }));
   const flowFgOwns = () => false, fgiOutParts = r => r.orders || [];
   function fgiOutAlloc(sku, qty, type, first, taken) {
     const c = fgiOrdersFor(sku).map(o => ({ orderNo: o.orderNo, store: o.got - (FGI.rows || []).filter(r => r.txnType === 'ISSUE' && obUC(r.sku) === sku).reduce((a, r) => a + fgiOutParts(r).filter(p => p.orderNo === o.orderNo).reduce((b, p) => b + p.qty, 0), 0) - ((taken && taken.get(o.orderNo)) || 0) })).filter(o => o.store > 0);
     const i = first ? c.findIndex(x => x.orderNo === obUC(first)) : -1;
     if (first && i < 0) return { err: first + ' has no pieces' };
     if (i > 0) c.unshift(c.splice(i, 1)[0]);
     let left = qty; const orders = []; c.forEach(x => { if (left <= 0) return; const q = Math.min(left, x.store); orders.push({ orderNo: x.orderNo, qty: q }); left -= q; });
     return { orders, loose: Math.max(0, left) };
   }`,
].join('\n');
const CODE = [src('core/erp-server.js'), HELPERS, CHECKS,
  cut(FG, 'let FGI_SEQ = ', 'let FGI = {'), line(FG, 'const FGI_SRV = '), line(FG, 'function fgiSrvStale('), fn(FG, 'fgiStockReread'), fn(FG, 'fgiStock'), line(FG, 'const fgiOf = '), fn(FG, 'fgiNeedMaster'), line(FG, 'const fgiPressLeft = '),
  line(FG, 'let FGT = '), fn(FG, 'fgiTransferSave'), line(FG, 'const FGI_COUNT_LIKE = '), fn(FG, 'fgiReceiveSave'), fn(FG, 'fgiReturnSave'), fn(FG, 'fgiOpeningQty'), fn(FG, 'fgiOpeningParse'), fn(FG, 'fgiOpeningShort'), fn(FG, 'fgiOpeningSave'),
  src('inventory/fg-issue-guard.js'), src('inventory/fg-change-remove.js').replace(/^const fgiRowId = .*$/m, ''), src('inventory/fg-corrections.js'),
  cut(OM, 'const fgiPickTypes = ', '/** The FBA accounts'), line(OM, 'const FGI_FBA_ACCOUNTS = '), fn(OM, 'fgiOutCheck'), fn(OM, 'fgiEntrySave'),
  fn('inventory/fg-shop-hold.js', 'shpHoldPartsOf'), fn('inventory/fg-shop-hold.js', 'fgiFbaEditWants'), fn('inventory/fg-shop-hold.js', 'fgiFbaReturnWants'), fn('inventory/fg-store-alloc.js', 'fgaIssueEditWants'),
  line('orders/approve-stock-check.js', 'const SO_STOCK_REASON = '), src('inventory/fg-custom-issue.js'), src('orders/complete-from-stock.js'),
  line(RP, 'const FAP_PATH = '), line(RP, 'const FAP_CLAIM_MS = '), line(RP, 'const FAP_NOT_APPROVER = '), line(RP, 'const fapMayApprove = '), line(RP, 'const fapAll = '), line(RP, 'const fapKeep = '), line(RP, 'const fapKeepOne = '),
  line(RP, 'const fapClaimStale = '), line(RP, 'const fapOpen = '), cut(RP, 'const fapDecidedWhy = ', '/** The movement an approval'), fn(RP, 'fapReject'),
  line(XL, 'const FGI_XL_CHUNK = '), line('inventory/amazon-listing-status.js', 'const lstKey = '), cut(XL, 'let FGI_XL = ', '\n'), fn(XL, 'fgiRecvXlPlan'), fn(XL, 'fgiIssXlPlan'), fn(XL, 'fgsDate'), fn(XL, 'fgsRealDay'), fn(XL, 'fgiXlDateWhy'),
  fn(XL, 'fgiXlRowId'), fn(XL, 'fgiRecvXlSave'), fn(XL, 'fgiXlUnsaved'), fn(XL, 'fgiXlMerge'), fn(XL, 'fgiXlWrite'), fn(XL, 'fgiXlPartWhy'),
  `;this.T = { srvLog, FGT, fgiTransferSave, fgiReceiveSave, fgiReturnSave, fgiOpeningSave, fgiEntrySave, fgiEditSave, fgiBulkEditSave, fgiBulkDeleteAsk, fgiSkuEditSave, fgiSkuBulkEditSave, fgiCorrSave, fgiCorrApprove, fgiCorrReject,
     fgcWebWrite, ordStockSave, ordStockWrite, fapReject, fgiRecvXlSave, fgiDeletePlan, fgiDeleteRun, FGC_REASON, FGC_REASON_IN_PRODUCTION, SO_STOCK_REASON, corr: v => { FGC.rows = v; }, pick: (k, ids) => { FGI_PICK[k] = new Set(ids); },
     sheet: (kind, rows, name) => { FGI_XL = kind === 'ISSUE' ? fgiIssXlPlan(rows, name) : fgiRecvXlPlan(rows, name); return FGI_XL; } };`,
].join('\n');

/* ---- the made-up store ---- */
const row = (id, o) => ({ [id]: Object.assign({ _id: id, createdAt: '2026-12-20T05:00:00.000Z', createdBy: 'staff@example.test', remarks: '' }, o) });
const LEDGER = Object.assign({},
  row('OPN-1', { txnType: 'OPENING', sku: 'TESTSKU1', qty: 50 }), row('OPN-3', { txnType: 'OPENING', sku: 'TESTSKU3', qty: 9 }),
  row('RCP-1', { txnType: 'RECEIVE', sku: 'TESTSKU1', qty: 20, date: '20/12/2026', orderNo: 'ORD-1', orderSource: 'console', receivedFrom: 'Press floor', reason: '' }),
  row('RCP-9', { txnType: 'RECEIVE', sku: 'TESTSKU1', qty: 3, date: '20/12/2026', orderNo: 'EXT-20122026-01', orderSource: 'external', extOrderFrom: 'A shop', extOrderQty: 5, receivedFrom: 'Press floor', reason: '', createdBy: ME }),
  row('ISS-1', { txnType: 'ISSUE', sku: 'TESTSKU1', qty: 5, date: '19/12/2026', issuedFor: 'Sample room', noOrderWhy: 'sample', reason: 'sample', edits: { 'E-0': { at: '2026-12-19T05:00:00.000Z', by: 'x@example.test', was: { qty: 4 } } } }),
  row('TRF-1', { txnType: 'TRANSFER_IN', sku: 'TESTSKU2', qty: 4, fromPress: 'pp1', orderNo: 'ORD-2', confirmed: false }),
  row('TRF-2', { txnType: 'TRANSFER_IN', sku: 'TESTSKU2', qty: 6, fromPress: 'pp2', orderNo: '', confirmed: true, confirmedAt: '2026-12-20T06:00:00.000Z', receivedBy: 'x', receivedQty: 6 }),
  row('RCV-2', { txnType: 'RECEIPT_CONFIRM', sku: 'TESTSKU2', qty: 6, linkedTransferId: 'TRF-2', receivedBy: 'x' }),
  row('FBA-1', { txnType: 'FBA', sku: 'TESTSKU1', qty: 3, date: '18/12/2026', issuedFor: 'CPC FBA', reason: '' }));
const withRow = (id, o) => Object.assign({}, LEDGER, { [id]: Object.assign({}, LEDGER[id], o) });
const PRESS = { pp1: { id: 'pp1', sku: 'TESTSKU2', pieces: 10, transferredQty: 4, orderNo: 'ORD-2' }, pp2: { id: 'pp2', sku: 'TESTSKU2', pieces: 6, transferredQty: 6 }, pp3: { id: 'pp3', sku: 'testsku3', pieces: '8', orderNo: 'ORD-3' } };
const BOOK = { ob1: { id: 'ob1', orderNo: 'ORD-1', sku: 'TESTSKU1', qty: 30 }, ob2: { id: 'ob2', orderNo: 'ORD-2', sku: 'TESTSKU1', qty: 10, stockDone: 2, stockLog: [{ qty: 2, at: '2026-12-01T00:00:00.000Z', by: 'x', fgi: 'ISS-0', note: '' }] }, ob3: { id: 'ob3', orderNo: 'ORD-3', sku: 'TESTSKU3', qty: 4 } };
const MASTER = { m1: { sku: 'TESTSKU1', brand: 'CPC' }, m2: { sku: 'TESTSKU2', brand: 'CPC' }, m3: { sku: 'TESTSKU3', brand: 'RBP' } };
const ask = (id, o) => { const r = LEDGER[id] || {}, snap = copy(r); delete snap.edits; return { [id]: Object.assign({ id, status: 'pending', kind: 'edit', change: {}, why: 'typed wrong', by: 'staff@example.test', at: '2026-12-21T05:00:00.000Z', sku: r.sku || 'TESTSKU1', txnType: r.txnType || 'RECEIVE', qty: r.qty || 1, snapshot: snap }, o) }; };
const SETTINGS = { TESTSKU1: { reorder: 5, remark: 'Listed', at: '2026-12-01T00:00:00.000Z', by: 'x' }, _fbaRepeat: { q1: { id: 'q1', status: 'waiting', sku: 'TESTSKU1', qty: 3, askedBy: 'staff@example.test', askedAt: '2026-12-21T05:00:00.000Z', row: { sku: 'TESTSKU1', qty: 3 } } } };

const stubs = db => ({
  flowFgOwnsMsg: () => '', PTG: { ob: listed(db.pt_orderBook), press: listed(db.pt_pressInventory), mdb: listed(db.pt_masterDB) },
  FGI: { rows: listed(db.pt_fgiLedger), set: copy(db.pt_fgiSettings) || {} },
  fgaOn: () => false, lineHoldOn: () => true, shpHoldOn: () => false, shpListsOn: () => false, fgaIssueRefusal: () => '', fgaIsOpen: () => true, ordIsMto: no => /^(SHP|ONL)-/.test(no), mdbOf: () => null,
  renderFgi: () => {}, renderOrd: () => {}, fbaBadge: () => {}, fgiOverBadge: () => {}, pbCount: () => 0, lstAlertFor: async () => '', fapWho: x => x, ptDlgMsg: () => {},
});
/** What the door gives the server's actions beside the database: the page's own order checks over the rows they read, and the order line. */
const deps = (db, name) => {
  const c = vm.createContext(Object.assign({ Date: K.Clock, ME: { admin: true }, spIsVendor: () => false }, stubs(db)));
  vm.runInContext(HELPERS + CHECKS + ';this.C = { fgiRecvOrderCheck, fgiOutOrderCheck };', c);
  const over = f => async (rows, v) => { c.FGI.rows = rows; return copy(c.C[f](v)); };
  const lineAt = (no, sku) => Object.values(db.pt_orderBook || {}).find(r => r.orderNo === no && r.sku === sku);
  return Object.assign({ recvOrderCheck: over('fgiRecvOrderCheck'), outOrderCheck: over('fgiOutOrderCheck'), shareRefusal: async () => '' },
    name === 'complete-from-stock' ? { lineOf: async (no, sku) => { const r = lineAt(no, sku), n = r ? +r.stockDone || 0 : 0; return r ? { orderNo: no, sku, qty: +r.qty, made: n, pressed: n, fromStock: n, pendingMake: +r.qty - n, open: true } : null; } } : {},
    name === 'fg-custom-issue' ? { lineOf: async (sql, no, sku) => !!lineAt(no, sku) } : {});
};
const P = o => Object.assign({ code: CODE, given: stubs, deps, says: ['fgMsg'], db: Object.assign({ pt_fgiLedger: LEDGER, pt_pressInventory: PRESS, pt_orderBook: BOOK, pt_masterDB: MASTER, pt_fgiSettings: SETTINGS, pt_fgiCorrReqs: {} }, (o || {}).db) }, o && o.boxes ? { boxes: o.boxes } : {}, o && o.ME ? { ME: o.ME, perms: o.perms } : {});
const editOf = (id, o) => { const r = LEDGER[id]; return { boxes: Object.assign({ fgeType: r.txnType, fgeDate: (r.date || '20/12/2026').split('/').reverse().join('-'), fgeSku: r.sku, fgeQty: String(r.qty), fgeWho: r.issuedFor || r.receivedFrom || '', fgeOrd: r.orderNo || '', fgeReason: r.reason || '', fgeRemarks: r.remarks || '' }, o) }; };
const entry = o => ({ boxes: Object.assign({ fgmDate: '2026-12-22', fgmSku: 'testsku1', fgmQty: '7', fgmWho: 'Press floor', fgmReason: ' new ', fgmRemarks: ' box 4 ' }, o) });
const recvRow = (n, o) => Object.assign({ line: n, date: '21-12-2026', sku: 'TESTSKU1', pick: '', orderNo: 'ORD-1', qty: '4', who: 'Press floor', reason: '', remarks: 'box', extFrom: '', extQty: '', over: '' }, o);
const outRow = (n, o) => Object.assign({ line: n, date: '', sku: 'TESTSKU1', qty: '2', who: 'Shop A', order: '', noOrderWhy: '', inv: '', trans: '', lr: '', reason: '', remarks: '' }, o);
const lineL = (key, o) => { const r = BOOK[key], n = r.stockDone || 0; return Object.assign({ orderNo: r.orderNo, sku: r.sku, qty: r.qty, made: n, pressed: n }, o); };
const STAFF = { ME: { email: ME, admin: false, fgiEntry: true }, perms: { fgiEntry: true } };
const corrBoxes = o => Object.assign({ fgcKind: 'edit', fgcType: 'RECEIVE', fgcDate: '2026-12-20', fgcSku: 'TESTSKU1', fgcQty: '3', fgcWho: 'Press floor', fgcOrd: 'EXT-20122026-01', fgcReason: '', fgcWhy: ' typed wrong ' }, o);

/* [what is done, the save it is, the page, the person's act, how many writes it is (1)] */
const SAVES = [
  ['two press rows sent, one in part', 'fg-transfer-to-store', P({ boxes: { fgtRemarks: ' by van ' } }), S => { S.T.FGT.picked = new Map([['pp1', '3'], ['pp3', '8']]); return S.T.fgiTransferSave(); }],
  ['a transfer counted in', 'fg-count-transfer', P({ boxes: { fgrGot: '4', fgrRemarks: ' all fine ' } }), S => S.T.fgiReceiveSave('TRF-1')],
  ['a transfer sent back to press', 'fg-count-transfer', P({ boxes: { fgrRemarks: 'wrong colour' } }), S => S.T.fgiReturnSave('TRF-1')],
  ['opening stock, one line taking pieces away', 'fg-opening-stock', P({ boxes: { fgoText: 'testsku1, 1,200\nTESTSKU3 -4', fgoRemarks: ' count ' } }), S => S.T.fgiOpeningSave()],
  ['a receipt against a console order', 'fg-stock-entry', P(entry({ fgmType: 'RECEIVE', fgmOrd: 'ord-1', fgmOrdSrc: 'console' })), S => S.T.fgiEntrySave()],
  ['a receipt of more than was ordered, with why', 'fg-stock-entry', P(entry({ fgmType: 'RECEIVE', fgmQty: '15', fgmOrd: 'ORD-1', fgmOrdSrc: 'console', fgmOver: ' extra cut ' })), S => S.T.fgiEntrySave()],
  ['a receipt of an outside order', 'fg-stock-entry', P(entry({ fgmType: 'RECEIVE', fgmOrd: 'EXT-22122026-01', fgmOrdSrc: 'external', fgmExtFrom: 'A shop', fgmExtQty: '9' })), S => S.T.fgiEntrySave()],
  ['an issue dealt to the orders by itself', 'fg-stock-entry', P(entry({ fgmType: 'ISSUE', fgmWho: 'Shop A', fgmInv: 'INV-1', fgmTrans: 'A courier', fgmLr: '77' })), S => S.T.fgiEntrySave()],
  ['an issue for no order, with why', 'fg-stock-entry', P(entry({ fgmType: 'ISSUE', fgmWho: 'Shop A', fgmOutOrd: '__none', fgmOutWhy: 'sample' })), S => S.T.fgiEntrySave()],
  ['a second issue to the same person on the day, pressed again', 'fg-stock-entry', P(entry({ fgmType: 'ISSUE', fgmWho: 'sample room', fgmDate: '2026-12-19' })), async S => { await S.T.fgiEntrySave(); return S.T.fgiEntrySave(); }],
  ['a movement: pieces, date and note changed', 'fg-change', P(editOf('ISS-1', { fgeQty: '8', fgeDate: '2026-12-18', fgeRemarks: ' counted ' })), S => S.T.fgiEditSave('ISS-1')],
  ['a receipt: more pieces, still inside its order', 'fg-change', P(editOf('RCP-1', { fgeQty: '25' })), S => S.T.fgiEditSave('RCP-1')],
  ['a receipt that was more than ordered, put right: its flag goes', 'fg-change', P(Object.assign({ db: { pt_fgiLedger: withRow('RCP-1', { qty: 35, overQty: 5, overOrdered: 30, overReason: 'extra cut', overStatus: 'open' }) } }, editOf('RCP-1', { fgeQty: '28' }))), S => S.T.fgiEditSave('RCP-1')],
  ['a movement whose history is still an old list', 'fg-change', P(Object.assign({ db: { pt_fgiLedger: withRow('ISS-1', { edits: [{ at: '2026-12-19T05:00:00.000Z', by: 'x', was: { qty: 4 } }] }) } }, editOf('ISS-1', { fgeSku: 'testsku3' }))), S => S.T.fgiEditSave('ISS-1')],
  ['a receipt turned into an issue', 'fg-change', P(editOf('RCP-1', { fgeType: 'ISSUE', fgeWho: 'Shop A' })), S => S.T.fgiEditSave('RCP-1')],
  ['a transfer: only its note', 'fg-change', P(editOf('TRF-2', { fgeRemarks: 'late van' })), S => S.T.fgiEditSave('TRF-2')],
  ['an FBA dispatch made smaller', 'fg-change', P(editOf('FBA-1', { fgeQty: '2' })), S => S.T.fgiEditSave('FBA-1')],
  ['many movements: a reason and a name', 'fg-change', P({ boxes: { fgbWho: 'Shop B', fgbReason: 'moved' } }), S => { S.T.pick('ledger', ['ISS-1', 'RCP-1', 'TRF-2', 'RCV-2']); return S.T.fgiBulkEditSave(); }],
  ['movements deleted, a transfer giving its pieces back', 'fg-change', P(), S => { S.T.pick('ledger', ['ISS-1', 'TRF-2']); S.T.fgiBulkDeleteAsk(); return S.dlg.onSave(); }],
  ['a SKU counted, with its re-order level', 'fg-change', P({ boxes: { fgkCount: '60', fgkReason: 'count', fgkReorder: '12', fgkTag: 'Listed' } }), S => S.T.fgiSkuEditSave('testsku1')],
  ['only the tag of a SKU', 'fg-change', P({ boxes: { fgkCount: '', fgkReorder: '5', fgkTag: 'Etsy' } }), S => S.T.fgiSkuEditSave('TESTSKU1')],
  ['many SKUs: a tag, the re-order level cleared', 'fg-change', P({ boxes: { fgbTag: 'Etsy', fgbReorder: '0' } }), S => { S.T.pick('stock', ['TESTSKU1', 'TESTSKU2']); return S.T.fgiSkuBulkEditSave(); }],
  ['many SKUs: only the re-order level', 'fg-change', P({ boxes: { fgbTag: '_keep', fgbReorder: '8' } }), S => { S.T.pick('stock', ['TESTSKU1', 'TESTSKU2']); return S.T.fgiSkuBulkEditSave(); }],
  ['a correction asked for', 'fg-correction', P(Object.assign({ boxes: corrBoxes({ fgcQty: '2', fgcReason: 'short' }) }, STAFF)), S => S.T.fgiCorrSave('RCP-9')],
  ['a removal asked for again after a no', 'fg-correction', P(Object.assign({ boxes: corrBoxes({ fgcKind: 'delete' }), db: { pt_fgiCorrReqs: ask('RCP-9', { status: 'rejected', note: 'it is right', answeredBy: 'x', answeredAt: '2026-12-21T06:00:00.000Z' }) } }, STAFF)), S => S.T.fgiCorrSave('RCP-9')],
  ['a correction approved', 'fg-correction', P({ db: { pt_fgiCorrReqs: ask('ISS-1', { change: { qty: '6', who: 'Shop A' } }) } }), S => S.T.fgiCorrApprove('ISS-1')],
  ['a correction of the kind approved', 'fg-correction', P({ db: { pt_fgiCorrReqs: ask('RCP-1', { change: { txnType: 'ISSUE', who: 'Shop A', orderNo: '' } }) } }), S => S.T.fgiCorrApprove('RCP-1')],
  ['a removal approved', 'fg-correction', P({ db: { pt_fgiCorrReqs: ask('ISS-1', { kind: 'delete' }) } }), S => S.T.fgiCorrApprove('ISS-1')],
  ['a request whose entry is gone is closed', 'fg-correction', P({ db: { pt_fgiCorrReqs: ask('GONE-1') } }), S => S.T.fgiCorrApprove('GONE-1')],
  ['a correction refused, with why', 'fg-correction', P({ db: { pt_fgiCorrReqs: ask('ISS-1', { change: { qty: '6' } }) } }), S => S.T.fgiCorrReject('ISS-1', ' it is right ')],
  ['a repeat FBA request refused', 'fg-fba-repeat', P(), S => S.T.fapReject('q1', ' enough there ')],
  ['a sheet of receipts, one of an outside order', 'fg-excel', P(), S => { S.T.sheet('RECEIVE', [recvRow(2), recvRow(3, { date: '', qty: '9', over: 'extra cut', remarks: '' }), recvRow(4, { pick: 'external', orderNo: 'EXT-1', extFrom: 'A shop', extQty: '20' })], 'receive.xlsx'); return S.T.fgiRecvXlSave(); }],
  ['a sheet of issues', 'fg-excel', P(), S => { S.T.sheet('ISSUE', [outRow(2), outRow(3, { qty: '10', order: 'ORD-1', inv: 'INV-2' }), outRow(4, { sku: 'TESTSKU3', noOrderWhy: 'sample' })], 'issue.xlsx'); return S.T.fgiRecvXlSave(); }],
  ['a Shopify order that is not on the book', 'fg-custom-issue', P(), S => S.T.fgcWebWrite({ orderNo: 'SHP-9001', sku: 'TESTSKU1', web: true }, { pcs: 2, note: ' gift ', reason: S.T.FGC_REASON })],
  ['a line completed from the Order Console', 'complete-from-stock', P(), S => S.T.ordStockSave(lineL('ob2'), { pcs: '5', note: ' from shelf ' }), 3],
  ['a sales order approved from stock', 'complete-from-stock', P(), S => S.T.ordStockWrite(lineL('ob1'), { pcs: 30, note: '', reason: S.T.SO_STOCK_REASON }), 3],
  ['a Custom order issued from Finished Goods, more than it still owes', 'complete-from-stock', P(), S => S.T.ordStockWrite(lineL('ob2'), { pcs: 9, note: '', reason: S.T.FGC_REASON }), 3],
  ['a Custom order in production, an admin going on', 'complete-from-stock', P({ db: { pt_flowDemand: { 'ORD-1__TESTSKU1': { fabricReady: { vendor: 'V1' } } } } }), S => S.T.ordStockWrite(lineL('ob1'), { pcs: 4, note: '', reason: S.T.FGC_REASON_IN_PRODUCTION }), 3],
];
const A = 'actions/';
const ACTIONS = {
  'fg-transfer-to-store': [A + 'fg-store', 'transferToStore', 'checkTransfer'], 'fg-count-transfer': [A + 'fg-store', 'countOrReturnTransfer', 'checkCount'], 'fg-opening-stock': [A + 'fg-store', 'addOpeningStock', 'checkOpening'],
  'fg-stock-entry': [A + 'fg-entry', 'stockEntry', 'checkEntry'], 'fg-change': [A + 'fg-change', 'fgChange', 'checkChange'], 'fg-correction': [A + 'fg-correction', 'fgCorrection', 'checkCorrection'], 'fg-fba-repeat': [A + 'fg-fba-repeat', 'fbaRepeat', 'checkFap'],
  'fg-excel': [A + 'fg-excel', 'fgExcel', 'checkExcel'], 'fg-custom-issue': [A + 'fg-custom-issue', 'issueForWebOrder', 'checkCustomIssue'], 'complete-from-stock': [A + 'complete-from-stock', 'completeFromStock', 'checkCompleteFromStock'],
};
const act = (what, name) => SAVES.find(s => s[0] === what && (!name || s[1] === name));

(async () => {
  const server = await K.loadServer(__filename, ACTIONS);
  await K.runSaves(server, SAVES);

  console.log('== the questions not asked ==');
  { const none = async (what, o, go, writes) => { const S = page(Object.assign({}, o, { on: true, mode: 'other' })); const r = await go(S); ok(what, !S.sent.length && S.writes().length === writes, JSON.stringify([r, S.sent, S.writes().length])); };
    await none('a count that does not match what was sent', P({ boxes: { fgrGot: '3' } }), S => S.T.fgiReceiveSave('TRF-1'), 0);
    await none('a transfer sent back with no reason', P({ boxes: {} }), S => S.T.fgiReturnSave('TRF-1'), 0);
    await none('opening stock of a SKU the master does not know', P({ boxes: { fgoText: 'NOSUCH 5' } }), S => S.T.fgiOpeningSave(), 0);
    await none('an issue of more than the store has', P(entry({ fgmType: 'ISSUE', fgmQty: '900' })), S => S.T.fgiEntrySave(), 0);
    await none('the first press of a second issue on the day', P(entry({ fgmType: 'ISSUE', fgmWho: 'Sample room', fgmDate: '2026-12-19' })), S => S.T.fgiEntrySave(), 0);
    await none('an entry with its date left blank: saved as today, not compared', P(entry({ fgmType: 'ISSUE', fgmWho: 'Shop A', fgmDate: '' })), S => S.T.fgiEntrySave(), 1);
    await none('an edit that takes the store below zero', P(editOf('ISS-1', { fgeQty: '900' })), S => S.T.fgiEditSave('ISS-1'), 0);
    await none('an edit that sends more to FBA: saved as today, not compared', P(editOf('FBA-1', { fgeQty: '4' })), S => S.T.fgiEditSave('FBA-1'), 1);
    await none('a correction asked for twice', P(Object.assign({ boxes: corrBoxes({ fgcQty: '2' }), db: { pt_fgiCorrReqs: ask('RCP-9') } }, STAFF)), S => S.T.fgiCorrSave('RCP-9'), 0);
    await none('a repeat FBA request refused with no reason', P(), S => S.T.fapReject('q1', ' '), 0);
    await none('a sheet with a row to fix', P(), S => { S.T.sheet('RECEIVE', [recvRow(2, { sku: 'NOSUCH' })], 'a.xlsx'); return S.T.fgiRecvXlSave(); }, 0);
    await none('more than the line still owes', P(), S => S.T.ordStockSave(lineL('ob2'), { pcs: '9', note: '' }), 0); }

  console.log('== pressed again while the server is waited for ==');
  const WAIT = /still being saved/;
  for (const what of ['two press rows sent, one in part', 'a transfer counted in', 'opening stock, one line taking pieces away', 'an issue dealt to the orders by itself', 'movements deleted, a transfer giving its pieces back', 'a correction refused, with why',
    'a repeat FBA request refused', 'a sheet of issues', 'a Shopify order that is not on the book', 'a line completed from the Order Console']) {
    const [, , o, go, writes] = act(what), S = slow(o);
    const a = go(S); await tick(); const b = await (/^a sheet/.test(what) ? S.T.fgiRecvXlSave() : go(S)); S.open(); const r = await a;   // a sheet: Save again, not the sheet chosen again
    ok(what + ': the second press is told to wait and the first saves once', r === '' && WAIT.test(b) && S.writes().length === (writes || 1) && S.sent.length === 1, JSON.stringify([r, b, S.writes().length, S.sent.length]));
  }
  { const [, , o, go] = act('a transfer counted in'), S = slow(o);
    const a = go(S); await tick(); S.box('fgrRemarks').value = 'wrong colour'; const b = await S.T.fgiReturnSave('TRF-1'); S.open(); await a;
    ok('"Send it back to press" while the count waits does nothing', WAIT.test(b) && S.db.pt_fgiLedger['TRF-1'].confirmed === true && !S.db.pt_fgiLedger['TRF-1'].reversed, b); }

  console.log('== the store changed while the server was asked ==');
  { const [, , o, go] = act('an issue dealt to the orders by itself'), S = slow(o);
    const a = go(S); await tick();
    S.db.pt_fgiLedger['ISS-7'] = { _id: 'ISS-7', txnType: 'ISSUE', sku: 'TESTSKU1', qty: 64, createdAt: '2026-12-22T05:29:00.000Z' }; S.ctx.FGI.rows = listed(S.db.pt_fgiLedger);
    S.open(); const r = await a;
    ok('an issue: the last pieces went out meanwhile, so nothing is saved', /Nothing was saved/.test(r) && !S.writes().length, r);
    ok('…and the next press is judged on the store as it is', /enough stock/.test(await go(S)) && !S.writes().length); }
  { const [, , o, go] = act('a movement: pieces, date and note changed'), S = slow(o);
    const a = go(S); await tick(); S.ctx.FGI.rows = listed(S.db.pt_fgiLedger); S.open(); const r = await a;
    ok('an edit: the list read again with nothing changed does not stop it, and the new list shows it', r === '' && S.ctx.FGI.rows.find(x => x._id === 'ISS-1').qty === 8, r); }
  { const [, , o, go] = act('a movement: pieces, date and note changed'), S = slow(o);
    const a = go(S); await tick(); S.ctx.FGI.rows.find(x => x._id === 'ISS-1').qty = 1; S.open(); const r = await a;
    ok('an edit: the row was changed meanwhile, so nothing is saved', /Nothing was saved/.test(r) && !S.writes().length, r); }
  { const [, , o, go] = act('a SKU counted, with its re-order level'), S = slow(o);
    const a = go(S); await tick(); S.ctx.FGI.rows.push({ _id: 'ISS-8', txnType: 'ISSUE', sku: 'TESTSKU1', qty: 5 }); S.open(); const r = await a;
    ok('a count: pieces left meanwhile, so the difference is not written', /Nothing was saved/.test(r) && !S.writes().length, r); }
  { const [, , o, go] = act('a sheet of receipts, one of an outside order'), S = slow(o);
    const a = go(S); await tick(); S.T.sheet('RECEIVE', [recvRow(2, { qty: '1' })], 'other.xlsx'); S.open(); const r = await a;
    ok('a sheet: another one was chosen meanwhile, so neither is saved', /another sheet was chosen/.test(r) && !S.writes().length, r); }
  { const [, , o, go] = act('a repeat FBA request refused'), S = slow(o);
    const a = go(S); await tick(); S.db.pt_fgiSettings._fbaRepeat.q1.status = 'approved'; S.open(); const r = await a;
    ok('a repeat FBA request: somebody approved it meanwhile, still refused by the database', /Somebody else decided/.test(r) && S.db.pt_fgiSettings._fbaRepeat.q1.status === 'approved', r); }

  console.log('== another figure is found ==');
  if (server) for (const [what, spoil] of [
    ['a receipt of more than was ordered, with why', c => { c[0].v.overQty = 1; }], ['a movement: pieces, date and note changed', c => { c.find(x => /\/qty$/.test(x.p)).v = 9; }],
    ['movements deleted, a transfer giving its pieces back', c => c.pop()], ['a line completed from the Order Console', c => { c.find(x => /stockDone$/.test(x.p)).v = 6; }], ['a sheet of issues', c => { c[1].v.qty = 11; }],
    ['a transfer counted in', c => { const x = c.find(y => /RCV-/.test(y.p)); x.v = Object.assign({}, x.v, { qty: 3 }); }]]) {
    const [, , o, go] = act(what);
    const S = page(Object.assign({}, o, { on: true, mode: async (name, body, db) => { const a = await K.trial(server, name, body, db, o); if (a.ok) spoil(a.changes); return a; } }));
    const r = await go(S), l = S.log().slice(-1)[0] || {};
    ok(what + ': one figure of the server changed is a difference, and the page saves its own', r === '' && l.kind === 'differs' && S.writes().length > 0, JSON.stringify([r, l]));
  }

  console.log('== a save that fails still says so, and holds nothing ==');
  for (const what of ['a transfer counted in', 'an issue dealt to the orders by itself', 'a movement: pieces, date and note changed', 'a repeat FBA request refused', 'a sheet of receipts, one of an outside order', 'a line completed from the Order Console']) {
    const [, , o, go] = act(what);
    const run = async on => { const S = page(Object.assign({}, o, { on, mode: 'other', failWrite: true })), one = async () => { try { return await go(S); } catch (e) { return 'threw: ' + e.message; } }; return [await one(), S.said(), await one()]; };
    const a = await run(false), b = await run(true);
    ok(what + ': the same words with the check on and off, and it can be pressed again', same(a, b) && /offline/.test(a[0]) && !WAIT.test(b[2]), JSON.stringify([a, b]));
  }
  K.finish();
})().catch(e => { console.error(e); process.exit(1); });
