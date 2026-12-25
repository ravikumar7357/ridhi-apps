/* THE SERVER CHECK OF THE STORE BOOK, THE STORE SHELF AND THE FINISHED GOODS LIST (25 Dec), and of two finished-goods saves that had no
 * scenario yet (more than ordered: seen; held pieces released). The real functions of the page run on made-up goods, and what the R-one server
 * works out is its own code, run for real. What must hold is what erp-server-goods-test.js says: check off = the page does what it did and
 * nothing is asked; on = the same screen and the same writes, the server's own code agrees, and a figure that is not the same is found.
 *   node tests/erp-server-goods-2-test.js */
const K = require('./erp-server-goods-kit.js');
const { ok, same, copy, tick, src, cut, line, fn, listed, page, slow } = K;
const ST = 'inventory/store.js', SO = 'inventory/store-ops.js', FG = 'inventory/finished-goods.js', DB = 'core/database-read.js', LK = 'core/lookups.js';
/* the three new names are off until core/erp-server.js has them: they are added to this copy of it only */
const named = (() => {
  let t = src('core/erp-server.js');
  const add = (group, name, label) => { if (t.includes(`'${name}':`)) return; const at = `const ${group} = Object.freeze({`; if (!t.includes(at)) throw new Error('not found: ' + at); t = t.replace(at, `${at}\n  '${name}': '${label}',`); };
  add('SRV_READS', 'finished-goods', 'Finished goods'); add('SRV_READS', 'store-shelf', 'Store shelf (typed part)'); add('SRV_SAVES', 'store-book', 'Store book'); add('SRV_SAVES', 'fg-shoot', 'Photoshoot demand and requests');
  return t;
})();
const BASE = [named, line('core/setup.js', 'const nf = '), line('core/gates.js', 'const obUC = '), fn(DB, 'ptList'), cut(LK, 'let MDB_IX =', 'const mdbOf = '), line(LK, 'const mdbOf = ')];

/* ================= the store ================= */
const STORE_CODE = BASE.concat([line('production/attendance.js', 'const attToday = '), cut('production/attendance.js', '  return d.getFullYear()', '\n'), fn(DB, 'ptDtMs'), line(DB, 'const ptCi ='),
  cut('production/whatsapp.js', 'const ptIsoDate = v => {', '\n};') + '};\n', line('vendors/rfd/rfd-stock-auto.js', 'const fabKey = v'), fn('vendors/rfd/rfd-stock-auto.js', 'fabFilters'),
  ...['let STORE = ', 'const stNum = v', 'const stKey = r', 'const stName = r', 'const ST_ORD_RE', 'const ST_AUTO_FROM', 'const ST_NOT_YET', 'let ST_FROM', 'const ST_ACCEPT_FROM', 'const ST_CUTOVER_DAY', 'const ST_MANUAL_ONLY',
    'const stPlanTookOut', 'const ST_PICKS', 'const stOnShelf'].map(l => line(ST, l)),
  ...['stStart', 'stIssueOrder', 'stIssuedForLine', 'stFlowFrom', 'stFlowFromLabel', 'stCutting', 'stFlowMoves', 'stMoves', 'stBalances', 'stAllRow', 'stPickHas', 'stMarkNoOrder', 'renderStoreHand', 'stShelfCheck', 'renderStore'].map(f => fn(ST, f)),
  cut(ST, 'const ST_KINDS', '\n\n'), cut(ST, 'let ST_ASKING', 'async function stSave'), ...['stSave', 'stSheetRun', 'stReturnLeft', 'stReturnSave', 'stDelete', 'stIssueDone'].map(f => fn(ST, f)),
  line(SO, 'const stHeldWhy'), ...['stHeldSave', 'stHeldBook', 'soIssueSave', 'soFabricIssue', 'soIssueWhy', 'soIssueWrite'].map(f => fn(SO, f)),
  /* the Fabric issue window: one cloth on the shelf, two orders that take it */
  `const SO_DRAFTS = new Map(), lineHoldDraftId = () => 'st_draft', lineHoldDraftDone = () => {}, soWho = s => String(s || ''), soSay = t => { throw new Error(t); };
   const soSource = () => ({ stock: [{ key: 'M|COTTON 60|RED', name: 'Cotton 60 · Red', fabric: 'Cotton 60', colour: 'Red', unit: 'm', qty: 423 }] }), soOrdersAll = () => soOrdersFor().map(l => Object.assign({ art: 'Kurta', item: 'x' }, l));`,
  /* what one order line still takes: the order book itself is not this test's subject */
  `const SO_OVER = 1.1, soOrdersFor = () => ['SP-10122026-1', 'SP-10122026-2'].map(orderNo => ({ orderNo, sku: 'A1', need: 300, pcs: 100 })), soIssuedM = l => stIssuedForLine(l.orderNo, l.sku).m, soLeftM = l => Math.round((l.need * SO_OVER - soIssuedM(l)) * 100) / 100;`,
  `;this.T = { srvLog, renderStore, stSave, stSheetRun, stReturnSave, stDelete, stIssueDone, soIssueWrite, soFabricIssue, stMoves, ST_WAIT, ST_MOVED, STORE };`]).join('\n');
const RECEIPT = { src: 'printer', id: 'v1/C-1/0', unit: 'm', sku: '', fabric: 'Cotton 60', colour: 'Red', qty: 100, printer: 'Alpha', printerCode: 'AL', challan: 'C-1', orderNo: 'SP-10122026-1' };
const STORE_DB = {
  pt_masterDB: { a: { sku: 'A1', articleType: 'Kurta', color: 'Red', brand: 'Acme' }, b: { sku: 'B1', articleType: 'Napkin', brand: 'Beta' } },
  pt_storeLedger: {
    o1: { id: 'o1', kind: 'OPENING', unit: 'm', fabric: 'Cotton 60', colour: 'Red', qty: 500, sku: '', date: '2026-12-19', remark: 'count', at: '2026-12-19T05:00:00.000Z', by: 'x@example.test' },
    o2: { id: 'o2', kind: 'OPENING', unit: 'pcs', sku: 'A1', qty: 30, fabric: '', colour: 'Red', date: '2026-12-19', remark: '', at: '2026-12-19T05:10:00.000Z', by: 'x@example.test' },
    o3: { id: 'o3', kind: 'OUT', unit: 'pcs', sku: 'B1', qty: 4, fabric: '', colour: '', date: '2026-12-20', remark: 'gift', at: '2026-12-20T05:10:00.000Z', by: 'x@example.test' },
    o4: { id: 'o4', kind: 'IN', unit: 'm', fabric: 'Voil', colour: '', qty: 12.5, sku: '', date: '2026-12-20', remark: '', at: '2026-12-20T06:10:00.000Z', by: 'x@example.test' },
    o5: { id: 'o5', kind: 'OUT', unit: 'm', fabric: 'Voil', colour: '', qty: 12.5, sku: '', date: '2026-12-20', remark: '', at: '2026-12-20T07:10:00.000Z', by: 'x@example.test' },
    i1: { id: 'i1', kind: 'OUT', unit: 'm', fabric: 'Cotton 60', colour: 'Red', qty: 40, sku: '', date: '2026-12-20', remark: 'Fabric issue · for Kurta · SP-10122026-1 · to Binu', orderNo: 'SP-10122026-1', forSku: 'A1', article: 'Kurta', issuedTo: 'Binu', at: '2026-12-20T08:00:00.000Z', by: 'x@example.test' },
    i2: { id: 'i2', kind: 'OUT', unit: 'm', fabric: 'Cotton 60', colour: 'Red', qty: 20, sku: '', date: '2026-12-20', remark: 'Fabric issue', orderNo: 'SP-10122026-2', forSku: 'B1', article: 'Napkin', issuedTo: 'Binu', at: '2026-12-20T09:00:00.000Z', by: 'x@example.test',
      cutDone: true, cutAt: '2026-12-21T09:00:00.000Z', cutBy: 'c@example.test', cutPcs: 9, cutUsed: 15, wasteM: 5, wasteSend: true },
    r1: { id: 'r1', kind: 'RETURN', unit: 'm', fabric: 'Cotton 60', colour: 'Red', qty: 10, sku: '', printer: 'Alpha', printerCode: 'AL', challan: 'C-1', orderNo: 'SP-10122026-1', ref: 'v1/C-1/0', reason: 'stain', date: '2026-12-21', remark: '', at: '2026-12-21T05:00:00.000Z', by: 'x@example.test' },
  },
  pt_storeAccept: { 'v1_C-1_0': { kind: 'print', unit: 'm', accepted: 100, recorded: 100, from: 'Printer · Alpha', ref: 'C-1', orderNo: 'SP-10122026-1', item: 'Cotton 60 · Red', at: '2026-12-20T05:00:00.000Z' } },
};
const storeGiven = db => ({
  PTG: { mdb: listed(db.pt_masterDB), err: '' }, PT: { base: [], cut: [] }, FAB: { shown: [] }, FLOW_ON: true, lineHoldOn: () => false, renderFab: () => {}, ptEmpty: (id, t) => { STORE_EMPTY.push(t); }, ptImgSpan: () => '', ptImgFill: () => {}, ptIfTab: () => null, ptImgPatch: () => {},
  /* the flow took 12 m by a PPC plan: it is on the page's shelf, and must be on neither side of the comparison */
  FLOW: { ppc: { p1: { at: '2026-12-20T10:00:00.000Z', orderNo: 'SP-10122026-1', sku: 'A1', route: 'inhouse', fabric: { name: 'Cotton 60', fromPrinted: 12 }, by: 'p@example.test' } } }, cutSkuOf: () => ({ color: 'Red' }),
});
const STORE_EMPTY = [];
const storeStart = S => { S.T.STORE.rows = listed(copy(S.db.pt_storeLedger)); };
const SP = (more, o) => Object.assign({ code: STORE_CODE, given: storeGiven, start: storeStart, db: Object.assign({}, copy(STORE_DB), more) }, o);
/** The act, with the store book as the page then holds it. */
const act = go => async S => [await go(S), copy(S.T.STORE.rows)];
const CLOTH = { key: 'M|COTTON 60|RED', name: 'Cotton 60 · Red', fabric: 'Cotton 60', colour: 'Red' }, ISSUE = { qty: 60, to: 'Binu', art: 'Kurta', ordSku: 'SP-10122026-1|A1', arts: { Kurta: ['A1'] }, note: 'first lot' };
const INFO = { cutDone: true, cutAt: '2026-12-22T05:29:00.000Z', cutBy: K.ME, cutPcs: 12, cutUsed: 33.5, wasteM: 6.5, wasteSend: true };
const edited = (S, id, more) => { const r = S.T.STORE.rows.find(x => x.id === id); return Object.assign({ id, kind: r.kind, unit: r.unit, sku: r.sku, fabric: r.fabric, colour: r.colour, qty: r.qty, date: r.date, remark: r.remark }, more); };
const STORE_SAVES = [
  ['cloth taken in by hand', 'store-book', SP(), act(S => S.T.stSave({ kind: 'IN', unit: 'm', fabric: ' Cotton 60 ', colour: 'Blue', qty: '40.25', date: '2026-12-21', remark: ' from the shop ' }))],
  ['opening pieces, no date typed: today, and the colour of the master', 'store-book', SP(), act(S => S.T.stSave({ kind: 'OPENING', unit: 'pcs', sku: 'a1', colour: 'zzz', qty: '12' }))],
  ['a correction below zero', 'store-book', SP(), act(S => S.T.stSave({ kind: 'ADJUST', unit: 'pcs', sku: 'B1', qty: -3, date: '2026-12-22' }))],
  ['an entry corrected', 'store-book', SP(), act(S => S.T.stSave(edited(S, 'o1', { qty: '480', remark: 'counted again' })))],
  ['cloth turned into pieces', 'store-book', SP(), act(S => S.T.stSave(edited(S, 'o4', { unit: 'pcs', sku: 'A1', qty: 5 })))],
  ['a sheet of opening stock', 'store-book', SP(), act(S => S.T.stSheetRun([{ line: 2, unit: 'm', sku: '', fabric: 'Voil', colour: 'White', qty: 33.3, remark: '' }, { line: 3, unit: 'pcs', sku: 'b1', fabric: '', colour: '', qty: 7, remark: 'rack 2' }]))],
  ['cloth back to its printer', 'store-book', SP(), act(S => S.T.stReturnSave(copy(RECEIPT), { qty: '25.5', reason: 'wrong colour', date: '2026-12-22' }))],
  ['an entry deleted', 'store-book', SP(), act(S => S.T.stDelete('o2'))],
  ['a return taken back', 'store-book', SP(), act(S => S.T.stDelete('r1'))],
  ['a Fabric issue for an order', 'store-book', SP(), act(S => S.T.soIssueWrite(copy(CLOTH), copy(ISSUE), ''))],
  ['a Fabric issue while the cloth is held (its own id, the book read again)', 'store-book', SP(), act(S => S.T.soIssueWrite(copy(CLOTH), copy(ISSUE), 'st_draft1'))],
  ['the cutting of a Fabric issue is in', 'store-book', SP(), act(S => S.T.stIssueDone('i1', copy(INFO)))],
];
const STORE_SHAPE = { 'store-book': b => typeof b.requestId === 'string' && ['add', 'edit', 'sheet', 'return', 'delete', 'cut-done'].includes(b.op) };

/* ================= finished goods ================= */
const FG_CODE = BASE.concat([line(FG, 'let FGI = '), line(FG, 'const fgiNum = '), fn(FG, 'fgiStock'), line(FG, 'const fgiMaster = '), fn('inventory/fg-receive-excel.js', 'fgiStatus'), fn(FG, 'fgiSrvQuery'), line(FG, 'const fgiMatches = '),
  fn(FG, 'fgiStockNote'), fn(FG, 'fgiRenderStock'), fn(FG, 'fgiSrvCheck'), fn('inventory/fg-over-order.js', 'fgiOverReview'), fn('inventory/fg-shop-hold.js', 'fgiReleaseCreate'),
  `;this.T = { srvLog, FGI, fgiStock, fgiStatus, mdbOf, fgiMatches, fgiOverReview, fgiReleaseCreate, draw: () => fgiRenderStock(fgiStock()) };`]).join('\n');
const FG_DB = {
  pt_masterDB: { a: { sku: 'A1', articleType: 'Kurta', subtype: 'Long', color: 'Red', size: 'M', brand: 'Acme', inventoryValuationPrice: '250.5' }, b: { sku: 'B1', articleType: 'Napkin', brand: 'Beta ' }, c: { sku: 'C1', articleType: 'Tablecloth', brand: 'Beta', inventoryValuationPrice: 90 } },
  pt_fgiSettings: { A1: { reorder: 200, remark: 'winter' }, C1: { remark: 'old' } },
  pt_fgiLedger: {
    f1: { txnId: 'f1', txnType: 'OPENING', sku: 'A1', qty: 100, createdAt: '2026-12-01T05:00:00.000Z' }, f2: { txnId: 'f2', txnType: 'RECEIVE', sku: 'a1 ', qty: '60', createdAt: '2026-12-05T05:00:00.000Z', orderNo: 'SP-1', overOrdered: 50, overQty: 10, overReason: 'extra cut', overStatus: 'open' },
    f3: { txnId: 'f3', txnType: 'FBA', sku: 'A1', qty: 30, createdAt: '2026-12-06T05:00:00.000Z' }, f4: { txnId: 'f4', txnType: 'FBA_RETURN', sku: 'A1', qty: 5, createdAt: '2026-12-07T05:00:00.000Z' },
    f5: { txnId: 'f5', txnType: 'TRANSFER_IN', sku: 'B1', qty: 40, createdAt: '2026-12-07T05:00:00.000Z' }, f6: { txnId: 'f6', txnType: 'TRANSFER_IN', sku: 'B1', qty: 8, confirmed: true, createdAt: '2026-12-08T05:00:00.000Z' },
    f7: { txnId: 'f7', txnType: 'ISSUE', sku: 'B1', qty: 9, createdAt: '2026-12-09T05:00:00.000Z' }, f8: { txnId: 'f8', txnType: 'OPENING', sku: 'C1', qty: 6, createdAt: '2026-12-01T05:00:00.000Z' }, f9: { txnId: 'f9', txnType: 'ISSUE', sku: 'C1', qty: 6, createdAt: '2026-12-10T05:00:00.000Z' },
    g1: { txnId: 'g1', txnType: 'RECEIVE', sku: 'NOT-IN-MASTER', qty: 3, createdAt: '2026-12-11T05:00:00.000Z' },
  },
};
const SHARED = { fgaOn: () => true, fgaWithDispatched: s => s, fgaListed: r => r.current > 0, fgaListRows: l => l, fgaSearchNote: () => '', fgaCountWords: () => ' shared', fgiFbaAgeWhy: () => '', fgaSalesWhy: () => '' };
const fgGiven = more => db => Object.assign({ PTG: { mdb: listed(db.pt_masterDB), err: '' }, ptFillSelect: () => {}, ptImgFill: () => {}, ptImgPatch: () => {}, lstOf: () => ({ st: 'unknown' }), fgiDrawList: function (rows) { this.$('fgTable').innerHTML = JSON.stringify(rows); }, renderFgi: () => {}, fgiOverBadge: () => {},
  fgiCanEdit: () => true, FGI_NO_EDIT: 'no right', fgiRowId: r => r.txnId || r._key, SHP_HOLD_PATH: 'pt_fgiSettings/_shopHold' }, more);
const fgStart = S => { S.T.FGI.rows = listed(copy(S.db.pt_fgiLedger)); S.T.FGI.set = copy(S.db.pt_fgiSettings); S.box('fgZero').checked = false; S.box('fgTable'); };
const FP = (o, more) => Object.assign({ code: FG_CODE, given: S => { const g = fgGiven(more)(S); const d = g.fgiDrawList; g.fgiDrawList = rows => { DRAWN.rows = copy(rows); return d.call({ $: () => ({}) }, rows); }; return g; }, start: fgStart, db: copy(FG_DB) }, o);
const DRAWN = { rows: null };
const FG_SAVES = [
  ['a receipt above its order: seen', 'fg-over-review', FP(), async S => [await S.T.fgiOverReview('f2'), copy(S.T.FGI.rows.find(r => r.txnId === 'f2'))]],
  ['held pieces released', 'fg-release', FP(), S => S.T.fgiReleaseCreate({ id: 'REL-1', sku: 'a1', pieces: 4, reason: ' urgent shipment ' })],
];

/* ================= the photoshoot: a demand added and closed, a request rejected, pieces received back ================= */
const SD = 'inventory/fg-shoot-demand.js', SR = 'inventory/fg-shoot-requests.js';
const SHOOT_CODE = BASE.concat([line(FG, 'let FGI = '), line(FG, 'const fgiNum = '), line(FG, 'const fgiMaster = '), line('inventory/amazon-listing-status.js', 'const lstKey = '), line('inventory/fg-shop-hold.js', 'const shpHoldKey = '), line('inventory/fg-change-remove.js', 'const fgiRowId = '), fn('core/history.js', 'ptSame'),
  ...['const SHD_PATH', 'const SHD_RIGHT', 'const SHD_SAVE_MS', 'const SHD_NO_ADD', 'const shdCanAdd', 'const shdAll', 'const shdById', 'const shdMayClose'].map(l => line(SD, l)), ...['shdAddSave', 'shdKeep', 'shdClose'].map(f => fn(SD, f)),
  ...['const SHR_PATH', 'const SHR_FROM', 'const SHR_SAVE_MS', 'const shrCanDecide', 'const shrAll', 'const shrById', 'let SHR_OUT', 'const shrAtShoot', 'let SHR_ASKING', 'const SHR_WAIT', 'const shrLedgerDay', 'const shrSay'].map(l => line(SR, l)),
  ...['shrOutNow', 'shrTry', 'shrKeep', 'shrReject', 'shrClaim', 'shrCasFresh', 'shrReceiveBack', 'shrReturnRow'].map(f => fn(SR, f)),
  `;this.T = { srvLog, FGI, shdAddSave, shdClose, shrReject, shrReceiveBack, SHR_WAIT, shdKeep, shrKeep };`]).join('\n');
const SHOOT_DB = {
  pt_masterDB: { a: { sku: 'A1', articleType: 'Kurta' } },
  pt_fgiSettings: { _shootDemand: { d1: { id: 'd1', sku: 'A1', pcs: 3, needBy: '', why: 'spring', by: 'sales@example.test', at: '2026-12-10T05:00:00.000Z', status: 'open', orderNo: 'AMZ-11122026-1-PHOTO' }, d2: { id: 'd2', sku: 'A1', pcs: 1, by: 'sales@example.test', status: 'done' } },
    _shootReqs: { q1: { id: 'q1', sku: 'A1', pcs: 2, note: '', by: 'photo@example.test', at: '2026-12-10T05:00:00.000Z', status: 'pending' }, q2: { id: 'q2', sku: 'A1', pcs: 2, status: 'approved' } } },
  pt_fgiLedger: { 'ISS-1': { _id: 'ISS-1', txnType: 'ISSUE', sku: 'a1', qty: '2', forShoot: true }, 'ISS-2': { _id: 'ISS-2', txnType: 'ISSUE', sku: 'A1', qty: 4, forShoot: true }, 'RCP-ISS-2': { _id: 'RCP-ISS-2', txnType: 'RECEIVE', sku: 'A1', qty: 4, shootReturnOf: 'ISS-2' } },
};
const HP = o => Object.assign({ code: SHOOT_CODE, db: copy(SHOOT_DB), says: ['fgMsg'], start: S => { S.T.FGI.rows = listed(copy(S.db.pt_fgiLedger)); S.T.FGI.set = copy(S.db.pt_fgiSettings); },
  given: db => ({ PTG: { mdb: listed(db.pt_masterDB), err: '' }, renderFgi: () => {}, fgiOf: () => ({ current: 0 }), fgiCanEntry: () => true, FGI_NO_ENTRY: 'no right', fgiStockReread: async () => '', fgiNewId: p => p + '-ABC-0XYZ' }) }, o);
const held = go => async S => { const r = await go(S); return [r === undefined ? null : r, copy(S.T.FGI.set), copy(S.T.FGI.rows)]; };
const SHOOT_SAVES = [
  ['a photoshoot demand added', 'fg-shoot', HP(), held(S => S.T.shdAddSave(' a1 ', '3', '2026-12-30', ' Winter '))],
  ['a demand with no day and no reason', 'fg-shoot', HP(), held(S => S.T.shdAddSave('A1', 2.7, '', ''))],
  ['a demand marked as shot', 'fg-shoot', HP(), held(S => S.T.shdClose('d1', 'done'))],
  ['a demand cancelled', 'fg-shoot', HP(), held(S => S.T.shdClose('d1', 'cancelled'))],
  ['a photoshoot request rejected', 'fg-shoot', HP(), held(S => S.T.shrReject('q1', ' none left '))],
  ['pieces back from the shoot', 'fg-shoot', HP(), held(S => S.T.shrReceiveBack('ISS-1'))],
];
const ACTIONS = { 'fg-shoot': ['actions/fg-shoot', 'fgShoot', 'checkFgShoot'],'store-book': ['actions/store-book', 'storeBook', 'checkStoreBook'], 'fg-over-review': ['actions/fg-over-order', 'fgOverReview', 'fgOverReview'], 'fg-release': ['actions/fg-release', 'releaseHeld', 'checkRelease'],
  shelf: ['reads/store-shelf', 'StoreShelfService', 'checkShelfQuery'], stock: ['reads/finished-goods', 'stockRows', 'checkFgQuery'] };
const save = what => STORE_SAVES.concat(FG_SAVES).find(s => s[0] === what);

(async () => {
  const server = await K.loadServer(__filename, ACTIONS);
  if (server) server['fg-over-review'].check = b => (b && b.id && b.requestId ? '' : 'no id');     // that action checks its question inside itself
  await K.runSaves(server, STORE_SAVES, STORE_SHAPE);
  await K.runSaves(server, FG_SAVES);
  await K.runSaves(server, SHOOT_SAVES, { 'fg-shoot': b => typeof b.requestId === 'string' && ['demand-add', 'demand-close', 'reject', 'receive-back'].includes(b.op) });

  console.log('== fg-shoot: not asked, pressed again, changed meanwhile, another figure, a save that fails ==');
  { const said = r => r[0], find = what => SHOOT_SAVES.find(s => s[0] === what);
    for (const [what, go] of [['no SKU', S => S.T.shdAddSave('', 1)], ['a SKU not in the master', S => S.T.shdAddSave('NOPE', 1)], ['no pieces', S => S.T.shdAddSave('A1', 0)], ['a demand already closed', S => S.T.shdClose('d2', 'done')], ['a request already decided', S => S.T.shrReject('q2', 'x')],
      ['no reason', S => S.T.shrReject('q1', ' ')], ['pieces already back', S => S.T.shrReceiveBack('ISS-2')]]) { const S = page(HP({ on: true, mode: 'other' })); await go(S); ok(what + ': nothing asked, nothing saved', !S.sent.length && !S.writes().length, JSON.stringify(S.sent)); }
    for (const [what, , o, go] of SHOOT_SAVES) {
      const S = slow(o), a = go(S); await tick(); const b = await go(S), told = said(b) || S.box('fgMsg').textContent; S.open(); await a;
      ok(what + ': the second press is told to wait and the first saves once', told === S.T.SHR_WAIT && S.writes().length === 1 && S.sent.length === 1, JSON.stringify([told, S.writes().length, S.sent.length]));
      const words = async on => { const F = page(Object.assign({}, o, { on, mode: 'other', failWrite: true })); return [await go(F), F.box('fgMsg').textContent, await go(F)]; };
      const x = await words(false), y = await words(true); ok(what + ': a save that fails says the same with the check on, and can be done again', same(x, y) && same(x[0], x[2]) && /could not be/.test(said(x[0]) || x[1]), JSON.stringify([said(x[0]), said(y[0])]));
      if (!server) continue;
      const D = page(Object.assign({}, o, { on: true, mode: async (name, body, db) => { const t = await K.trial(server, name, body, db, o); if (t.ok) t.changes[0].v.sku = 'Z9'; return t; } })); await go(D); const l = D.log().slice(-1)[0] || {};
      ok(what + ': another figure of the server is a difference, and the page saves its own', l.kind === 'differs' && D.writes().length === 1, JSON.stringify(l));
    }
    const late = async (what, change) => { const [, , o, go] = find(what), S = slow(o), a = go(S); await tick(); change(S); S.open(); const r = await a; return [said(r) || S.box('fgMsg').textContent, S.writes().length]; };
    let r = await late('a demand marked as shot', S => S.T.shdKeep({ ...S.T.FGI.set._shootDemand.d1, status: 'cancelled' })); ok('the demand was closed by somebody else during the wait: nothing is saved', /changed by somebody else/.test(r[0]) && r[1] === 0, JSON.stringify(r));
    r = await late('a photoshoot request rejected', S => { S.db.pt_fgiSettings._shootReqs.q1.status = 'approved'; }); ok('the request was approved during the wait: nothing is saved', /decided this request first/.test(r[0]) && r[1] === 0, JSON.stringify(r));
    r = await late('pieces back from the shoot', S => { S.T.FGI.rows = S.T.FGI.rows.concat({ txnType: 'RECEIVE', shootReturnOf: 'ISS-1' }); }); ok('the pieces came back during the wait: nothing is saved', /already back/.test(r[0]) && r[1] === 0, JSON.stringify(r)); }

  console.log('== store-book: the questions not asked ==');
  { const none = async (what, go, writes, o) => { const S = page(Object.assign({}, SP(), { on: true, mode: 'other' }, o)); const r = await go(S); ok(what, !S.sent.length && S.writes().length === writes, JSON.stringify([r, S.sent, S.writes().length])); };
    await none('an entry with nothing changed: written as today, not compared', S => S.T.stSave(edited(S, 'o1')), 1);
    await none('no quantity', S => S.T.stSave({ kind: 'IN', unit: 'm', fabric: 'Voil', qty: '' }), 0);
    await none('a SKU that is not in the master', S => S.T.stSave({ kind: 'IN', unit: 'pcs', sku: 'NOPE', qty: 1 }), 0);
    await none('more than the shelf holds', S => S.T.soIssueWrite({ ...CLOTH, key: 'M|VOIL|', name: 'Voil', fabric: 'Voil', colour: '' }, copy(ISSUE), ''), 0);
    await none('more than the order takes', S => S.T.soIssueWrite(copy(CLOTH), { ...ISSUE, qty: 295 }, ''), 0);
    await none('more than the receipt can give back', S => S.T.stReturnSave(copy(RECEIPT), { qty: 91, reason: 'x', date: '2026-12-22' }), 0);
    await none('an entry that is gone', S => S.T.stDelete('nope'), 0);
    await none('an empty sheet', S => S.T.stSheetRun([]), 0);
    await none('a sheet of more than 1,000 lines: saved, not compared', S => S.T.stSheetRun(Array.from({ length: 1001 }, (_, i) => ({ line: i + 2, unit: 'm', fabric: 'F' + i, qty: 1 }))), 1);
    await none('somebody without the right', S => S.T.stSave({ kind: 'IN', unit: 'm', fabric: 'Voil', qty: 1 }), 0, { given: db => Object.assign(storeGiven(db), { ptCanEdit: () => false }) }); }

  console.log('== store-book: pressed again, or changed meanwhile, while the server is waited for ==');
  for (const what of ['cloth taken in by hand', 'an entry corrected', 'a sheet of opening stock', 'cloth back to its printer', 'an entry deleted', 'a Fabric issue for an order']) {
    const [, , o, go] = save(what), S = slow(o), a = go(S); await tick(); const b = await go(S); S.open(); const r = await a;
    ok(what + ': the second press is told to wait and the first saves once', r[0] === '' && b[0] === S.T.ST_WAIT && S.writes().length === 1 && S.sent.length === 1, JSON.stringify([r[0], b[0], S.writes().length, S.sent.length]));
    const again = await S.T.stSave({ kind: 'IN', unit: 'm', fabric: 'Voil', qty: 1 }); ok(what + ': the next entry can be saved', again === '' && S.writes().length === 2, String(again));
  }
  { const [, , o, go] = save('an entry corrected'), S = slow(o), a = go(S); await tick(); S.T.STORE.rows = S.T.STORE.rows.map(r => (r.id === 'o1' ? { ...r, qty: 444 } : r)); S.open(); const r = await a;
    ok('the entry was changed by somebody else (the list was read again): nothing is saved', r[0] === S.T.ST_MOVED && !S.writes().length, r[0]); }
  { const [, , o, go] = save('an entry corrected'), S = slow(o), a = go(S); await tick(); storeStart(S); S.open(); const r = await a;
    ok('the list was read again and says the same: saved', r[0] === '' && S.writes().length === 1, r[0]); }
  { const [, , o, go] = save('an entry deleted'), S = slow(o), a = go(S); await tick(); S.T.STORE.rows = S.T.STORE.rows.filter(r => r.id !== 'o2'); S.open(); const r = await a;
    ok('the entry was deleted by somebody else: nothing is saved', r[0] === S.T.ST_MOVED && !S.writes().length, r[0]); }
  { const [, , o, go] = save('a Fabric issue for an order'), S = slow(o), a = go(S); await tick(); S.T.STORE.rows = S.T.STORE.rows.concat([{ id: 'zz', kind: 'OUT', unit: 'm', fabric: 'Cotton 60', colour: 'Red', qty: 400, at: '2026-12-22T05:20:00.000Z' }]); S.open(); const r = await a;
    ok('the shelf was used up meanwhile: the page\'s own sentence, and nothing is saved', /on the shelf/.test(r[0]) && !S.writes().length, r[0]); }
  { const [, , o, go] = save('cloth back to its printer'), S = slow(o), a = go(S); await tick(); S.T.STORE.rows = S.T.STORE.rows.concat([{ id: 'zz', kind: 'RETURN', unit: 'm', ref: RECEIPT.id, qty: 80 }]); S.open(); const r = await a;
    ok('the rest of the receipt went back meanwhile: nothing is saved', r[0] === S.T.ST_MOVED && !S.writes().length, r[0]); }
  { const S = slow(SP()), a = S.T.stSave({ kind: 'IN', unit: 'm', fabric: 'Voil', qty: 1 }); await tick(); const b = await S.T.stIssueDone('i1', copy(INFO)); S.open(); const r = await a;
    ok('the cutting of an issue is never held up by another store save', b === '' && r === '' && S.writes().length === 2 && S.sent.length === 1 && S.db.pt_storeLedger.i1.cutDone === true, JSON.stringify([b, r, S.writes().length])); }
  { const S = slow(SP()), a = S.T.stIssueDone('i1', copy(INFO)); await tick(); S.T.STORE.rows = S.T.STORE.rows.filter(r => r.id !== 'i1'); S.open(); const r = await a;
    ok('an issue that is gone after the wait: the page\'s own sentence', /not in the store book any more/.test(r) && !S.writes().length, r); }

  console.log('== store-book: a Fabric issue for two orders is one turn of the store ==');
  { const both = { cloth: CLOTH.key, orders: ['SP-10122026-1|A1', 'SP-10122026-2|A1'], qty: 62, to: 'Binu', note: '' }, IN = { kind: 'IN', unit: 'm', fabric: 'Voil', qty: 1 };
    /* `between` runs while the first order's entry is being written: the server is not being asked at that moment */
    const press = async (o, between) => {
      const S = page(Object.assign({}, SP(), o)), real = S.ctx.ptPut; let once = false, said = null;
      S.ctx.ptPut = async (p, v) => { await real(p, v); if (!once) { once = true; said = between(S); await tick(); } };
      S.box('ptDlgBody').querySelector = () => null; S.T.soFabricIssue({}); const ret = await S.dlg.onSave(both); return { S, ret, said: await said, issues: S.writes().filter(w => w.v && w.v.kind === 'OUT').map(w => [w.v.orderNo, w.v.qty]) }; };
    const TWO = [['SP-10122026-1', 29], ['SP-10122026-2', 33]], modes = { on: true, mode: server ? 'real' : 'other', server };
    let r = await press({ mode: 'other' }, S => S.T.stSave(IN)); ok('off: as today, both orders and the other entry are saved, nothing is asked', r.ret === '' && r.said === '' && same(r.issues, TWO) && r.S.writes().length === 3 && !r.S.sent.length, JSON.stringify([r.ret, r.said, r.issues]));
    r = await press(modes, S => S.T.stSave(IN)); ok('on: another entry pressed between the two orders is told to wait, and both orders are issued', r.ret === '' && r.said === r.S.T.ST_WAIT && same(r.issues, TWO) && r.S.writes().length === 2 && r.S.sent.length === 2, JSON.stringify([r.ret, r.said, r.issues]));
    if (server) ok('on: the server agrees with both', r.S.log().length === 2 && r.S.log().every(l => l.kind === 'same'), JSON.stringify(r.S.log()));
    const again = await r.S.T.stSave(IN); ok('the turn is given back: the next entry is saved', again === '' && r.S.writes().length === 3, again);
    r = await press(modes, S => S.dlg.onSave(both)); ok('on: Issue pressed again between the two orders is told to wait, and each order is issued once', r.ret === '' && r.said === r.S.T.ST_WAIT && same(r.issues, TWO), JSON.stringify([r.ret, r.said, r.issues]));
    r = await press(modes, S => S.T.stSheetRun([{ line: 2, unit: 'm', fabric: 'Voil', qty: 3 }])); ok('on: a sheet between the two orders is told to wait', r.ret === '' && r.said === r.S.T.ST_WAIT && same(r.issues, TWO), JSON.stringify([r.ret, r.said, r.issues]));
    r = await press(modes, S => S.T.stSave(edited(S, 'o1'))); ok('on: an entry with nothing changed (it is never asked about) waits too', r.ret === '' && r.said === r.S.T.ST_WAIT && same(r.issues, TWO), JSON.stringify([r.ret, r.said, r.issues]));
    r = await press(modes, S => S.T.stIssueDone('i1', copy(INFO))); ok('on: the cutting of an issue is still never held up', r.ret === '' && r.said === '' && r.S.db.pt_storeLedger.i1.cutDone === true && r.S.sent.length === 2, JSON.stringify([r.ret, r.said, r.S.sent.length]));
    const F = page(Object.assign({}, SP(), modes, { failWrite: true })); F.box('ptDlgBody').querySelector = () => null; F.T.soFabricIssue({}); const f1 = await F.dlg.onSave(both), f2 = await F.dlg.onSave(both);
    ok('on: a save that fails gives the turn back, so it can be pressed again', /offline/.test(f1) && f1 === f2, JSON.stringify([f1, f2])); }

  console.log('== another figure is found, and a save that fails still says so ==');
  if (server) for (const [what, spoil] of [['cloth taken in by hand', c => { c[0].v.qty = 41; }], ['an entry corrected', c => { c[0].v.by = 'x'; c[0].v.remark = 'other'; }], ['a sheet of opening stock', c => { c.pop(); }],
    ['cloth back to its printer', c => { c[0].v.challan = 'C-2'; }], ['an entry deleted', c => { c.length = 0; }], ['a Fabric issue for an order', c => { c[0].v.forSku = 'B1'; }], ['the cutting of a Fabric issue is in', c => { c[0].v.wasteSend = false; }],
    ['a receipt above its order: seen', c => { c.length = 0; }], ['held pieces released', c => { c[0].v.pcs = 5; }]]) {
    const [, , o, go] = save(what), S = page(Object.assign({}, o, { on: true, mode: async (name, body, db) => { const a = await K.trial(server, name, body, db, o); if (a.ok) spoil(a.changes); return a; } }));
    await go(S); const l = S.log().slice(-1)[0] || {};
    ok(what + ': one figure of the server changed is a difference, and the page saves its own', l.kind === 'differs' && S.writes().length === 1, JSON.stringify(l));
  }
  for (const [what] of STORE_SAVES) {
    const [, , o, go] = save(what);
    const run = async on => { const S = page(Object.assign({}, o, { on, mode: 'other', failWrite: true })), one = async () => { try { return (await go(S))[0]; } catch (e) { return 'threw: ' + e.message; } }; return [await one(), await one(), copy(S.T.STORE.rows)]; };
    const a = await run(false), b = await run(true);
    ok(what + ': the same words with the check on and off, and it can be done again', same(a, b) && /offline/.test(a[0]) && a[0] === a[1], JSON.stringify([a.slice(0, 2), b.slice(0, 2)]));
  }
  if (server) {
    const S = page(Object.assign({}, SP(), { on: true, mode: 'real', server })); await S.T.stSave(edited(S, 'i1', { qty: 45 })); const l = S.log().slice(-1)[0] || {};
    ok('EXPECTED DIFFERENCE: a Fabric issue corrected with Edit. The page drops its order, the server keeps it; the page still saves its own', l.kind === 'differs' && /orderNo/.test(l.first.join(' ')) && S.db.pt_storeLedger.i1.qty === 45 && !S.db.pt_storeLedger.i1.orderNo, JSON.stringify(l));
    const T = page(Object.assign({}, SP({ pt_storeAccept: {} }), { on: true, mode: 'real', server })); const r = await T.T.stReturnSave(copy(RECEIPT), { qty: 5, reason: 'x', date: '2026-12-22' }), m = T.log().slice(-1)[0] || {};
    ok('EXPECTED DIFFERENCE: a receipt the store never accepted goes back. The server says no, the page saves it', r === '' && T.writes().length === 1 && m.kind === 'differs' && /not accepted/.test(m.text), JSON.stringify(m));
  }

  /* ---------------- the two screens ---------------- */
  const screens = async ({ NAME, real, see, drawn, list, again, spoils, notAsked }) => {
    for (const [what, o] of list) {
      const off = await see({ mode: 'other' }, o), on = await see({ on: true, mode: server ? real() : 'other' }, o);
      ok(what + ': off, nothing is asked; on, the screen is the same', !off.sent.length && !off.log().length && same(drawn(on), drawn(off)) && !!drawn(off).join(''), JSON.stringify([off.sent, drawn(on), drawn(off)]).slice(0, 400));
      if (server) { const l = on.log().slice(-1)[0] || {}; ok(what + ': asked once, and the server\'s own code has the same rows and figures', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/read/' + NAME) && l.kind === 'same', JSON.stringify([l, on.sent.length])); }
    }
    if (server) {
      await again(await see({ on: true, mode: real() }, {}));
      for (const [what, spoil] of spoils) { const T = await see({ on: true, mode: real(spoil) }, {}), l = T.log().slice(-1)[0] || {}; ok(what + ' of the server is not the page\'s: a difference, looked at twice', l.kind === 'differs' && T.sent.length === 2, JSON.stringify([l, T.sent.length])); }
    }
    for (const mode of ['down', 'refuses', 'silent']) { const off = await see({}, {}), S = await see({ on: true, mode }, {}); ok(`the server ${mode}: the screen is the same, and nothing is called the same`, same(drawn(S), drawn(off)) && S.sent.length === 1 && S.log().every(l => l.kind === 'none'), JSON.stringify(S.log())); }
    for (const [what, o, spoil] of notAsked) { const S = await see({ on: true, mode: 'other', spoil }, o || {}); ok('not asked ' + what, !S.sent.length, JSON.stringify(S.sent)); }
  };

  console.log('== store-shelf: the typed part of the store ==');
  {
    const real = spoil => async (name, body, db) => {
      const svc = new server.shelf.run({ cache: { data: { pt_storeLedger: copy(db.pt_storeLedger) || null }, complete: true, refresh: async () => [] }, now: () => K.NOW });
      const out = copy(await svc.query(body)); if (spoil) spoil(out); return out;
    };
    const see = async (o, x) => { const S = page(Object.assign(SP(), { start: T => { storeStart(T); if (x.pick) T.T.STORE.pick = x.pick; if (o.spoil) o.spoil(T); }, boxes: Object.assign({ fbQ: '', fbD1: '', fbD2: '' }, x.boxes) }, o)); S.T.renderStore('store'); await tick(150); return S; };
    const drawn = S => ['fbTable', 'fbKpis', 'fbMsg'].map(id => S.box(id).innerHTML + S.box(id).textContent);
    await screens({ NAME: 'store-shelf', real, see, drawn,
      list: [['the whole shelf', {}], ['cloth only', { pick: 'm' }], ['pieces only', { pick: 'pcs' }], ['below zero', { pick: 'neg' }], ['returned', { pick: 'ret' }], ['used up', { pick: 'used' }], ['a search', { boxes: { fbQ: ' Cotton ' } }],
        ['a search by the remark', { boxes: { fbQ: 'gift' } }], ['from a day', { boxes: { fbD1: '2026-12-20' } }], ['up to a day', { boxes: { fbD2: '2026-12-19' } }]],
      again: async S => {
        S.T.renderStore('store'); await tick(60); ok('drawn again: not asked again', S.sent.length === 1);
        S.box('fbQ').value = 'voil'; S.T.renderStore('store'); await tick(60); ok('another search: asked again, the same', S.sent.length === 2 && S.log().slice(-1)[0].kind === 'same', JSON.stringify(S.log().slice(-1)));
        S.T.STORE.rows = S.T.STORE.rows.slice(); S.T.renderStore('store'); await tick(60); ok('the book read again: asked again', S.sent.length === 3);
        ok('only the typed part is asked for, and the flow\'s 12 m are on the screen but not in the comparison', S.sent.every(q => q.body.typedOnly === true) && S.T.stMoves().some(m => m.src === 'plan' && m.qty === -12));
      },
      spoils: [['a figure', o => { o.rows[0].inStock++; }], ['an item less', o => { o.rows.pop(); o.total--; }], ['a total', o => { o.kpis.clothInStockM += 1; }], ['a filter\'s count', o => { o.picks.used++; }], ['the flow in the answer', o => { o.flowIncluded = true; }]],
      notAsked: [['when the book could not be read', {}, S => { S.T.STORE.err = 'x'; }], ['without the production flow', {}, S => { S.ctx.FLOW = null; }], ['while the store is being read', {}, S => { S.T.STORE.busy = true; }]] });
    if (server) { const S = await see({ on: true, mode: real() }, { pick: 'noord' }), l = S.log().slice(-1)[0] || {}; ok('"No open order" needs the order book: the whole shelf is compared instead', S.sent.length === 1 && S.sent[0].body.pick === 'all' && l.kind === 'same', JSON.stringify(l)); }
  }

  console.log('== finished-goods: the stock list ==');
  {
    /* the server runs the page's own functions (page-code.ts) on its own copy of the registers: here a second page, filled from the database */
    const real = spoil => async (name, body, db) => {
      const c = server.stock.check(body); if (c.error) return { ok: false, error: c.error };
      const P = page(FP({ db })), app = { call: (n, ...a) => P.T[n](...a), has: n => n in P.T, get: n => P.T[n] }, { rows, brands } = server.stock.run(app, c.q.f);
      const out = copy({ ok: true, total: rows.length, offset: c.q.offset, brands, rows: rows.slice(c.q.offset, c.q.offset + c.q.limit) }); if (spoil) spoil(out); return out;
    };
    const see = async (o, x) => { const S = page(FP(Object.assign({ start: T => { fgStart(T); if (x.zero) T.box('fgZero').checked = true; if (o.spoil) o.spoil(T); }, boxes: x.boxes }, o), x.more)); S.T.draw(); S.rows = DRAWN.rows; await tick(150); return S; };
    const drawn = S => [JSON.stringify(S.rows), S.box('fgMsg').textContent];
    await screens({ NAME: 'finished-goods', real, see, drawn,
      list: [['the whole register', {}], ['only what is left', { zero: true }], ['one brand', { boxes: { fgBrand: 'Beta' } }], ['low', { boxes: { fgStat: 'low' } }], ['out', { boxes: { fgStat: 'out' } }], ['a tag', { boxes: { fgTag: 'winter' } }], ['no tag', { boxes: { fgTag: '_none' } }],
        ['a search', { boxes: { fgQ: ' Napkin ' } }], ['stock shared between Custom, FBA and Excess: the register it is made from', { more: SHARED, boxes: { fgBrand: 'Beta' } }]],
      again: async S => {
        S.T.draw(); await tick(60); ok('drawn again: not asked again', S.sent.length === 1);
        S.box('fgBrand').value = 'Acme'; S.T.draw(); await tick(60); ok('another brand: asked again, the same', S.sent.length === 2 && S.log().slice(-1)[0].kind === 'same', JSON.stringify(S.log().slice(-1)));
        S.T.FGI.rows = S.T.FGI.rows.slice(); S.T.draw(); await tick(60); ok('the ledger read again: asked again', S.sent.length === 3);
      },
      spoils: [['a stock figure', o => { o.rows[0].current++; }], ['a SKU less', o => { o.rows.pop(); o.total--; }], ['a rate', o => { o.rows.find(r => r.sku === 'A1').price = 1; }], ['a status', o => { o.rows.find(r => r.sku === 'A1').status = { txt: 'ok' }; }]],
      notAsked: [['before the master database is in', {}, S => { S.ctx.PTG.mdb = []; }], ['when a register could not be read', {}, S => { S.ctx.PTG.err = 'x'; }], ['with the Amazon filter', { boxes: { fgAmz: 'listed' } }]] });
    if (server) { const S = await see({ on: true, mode: real() }, { more: SHARED, boxes: { fgBrand: 'Beta' } }); ok('with stock shared the whole register is asked for, without the screen\'s filters', same(S.sent[0].body.filters, {}), JSON.stringify(S.sent[0].body)); }
  }
  K.finish();
})().catch(e => { console.error(e); process.exit(1); });
