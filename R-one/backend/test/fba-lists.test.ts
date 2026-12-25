import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { JobWorkPage } from '../src/erp/job-work-page.ts';
import { FbaListPage } from '../src/erp/fba-list-page.ts';
import { fbaList } from '../src/erp/actions/fba-lists.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const PAGE = resolve(import.meta.dirname, '../../../ERP/frontend/app/public/index.html');
const NOW = Date.parse('2026-12-09T06:00:00Z');
const skip = existsSync(PAGE) ? false : 'the built page is not here';
const master = { sku: 'BS-K-RED', articleType: 'Bedsheet', subtype: 'Flat', color: 'Red', size: 'K' };
const cache = {
  refresh: async () => [] as string[], complete: true,
  data: { pt_orderBook: { a: { orderNo: 'ORD1', sku: 'BS-K-RED', qty: 10, orderDate: '2026-09-01' } }, pt_masterDB: { m1: master },
    pt_masters: {}, pt_pressInventory: null, pt_cuttingFreezes: null, pt_shopProd: null, pt_qcChecks: null, pt_cuttingData: null,
    pt_baseData: null, pt_baseDone: null, pt_customSkus: null, pt_salesOrders: null, pt_ppc: null, pt_cutRequired: null, pt_storeAccept: {},
    pt_fgiLedger: null } as any,
};
const base = new JobWorkPage({ cache, page: () => ({ path: PAGE }), now: () => NOW });
const checks = new FbaListPage(base, () => cache.data);
const deps = (db: any, perms: any = { tabs: ['fba'] }, more: any = {}) => ({ tx: db.tx, perms: async () => perms, now: () => NOW, ...checks, ...more });
const at = Date.now();
// 20 pieces in the store; ORD1 still waits for 10 (Custom); Replenishment asks 6 Air for the Ridhi account
const START = () => ({
  'pt_masterDB/m1': master,
  'pt_fgiLedger/o1': { _id: 'o1', txnType: 'OPENING', sku: 'BS-K-RED', qty: 20, date: '01/11/2026' },
  'pt_fgiSettings/_shopHold': { SP: { at, skus: {} }, CPC: { at, skus: {} } },
  'pt_fgiSettings/_fbaNeed': { SP: { snapAt: at, skus: { 'BS-K-RED': [6, 0, 0] } }, CPC: { snapAt: at, skus: {} } },
});
let n = 0;
const M = (o: any = {}) => ({ op: 'make', requestId: 'req-f' + String(++n).padStart(6, '0'), account: 'Ridhi FBA', lane: 'air', lines: [{ sku: 'bs-k-red', qty: 6 }], ...o });

test('make: the right, the input, and a list within the lane\'s share is written once', { skip }, async () => {
  const db = fakeTxDb(START());
  for (const p of [{}, { vendor: true, admin: true }, null]) await assert.rejects(fbaList('f@x.com', M() as any, deps(db, p)), /Only the FBA team/);
  await assert.rejects(fbaList('f@x.com', M({ account: 'X' }), deps(db)), /Pick the FBA account/);
  await assert.rejects(fbaList('f@x.com', M({ lane: 'rail' }), deps(db)), /Pick the lane/);
  await assert.rejects(fbaList('f@x.com', M({ lines: [{ sku: 'a', qty: 1.5 }] }), deps(db)), /whole number of pieces for A/);
  const q = M();
  const a = await fbaList('f@x.com', q, deps(db));
  assert.deepEqual([a.repeat, a.list.status, a.list.store, a.list.lane, a.list.by], [false, 'open', 'SP', 'air', 'f@x.com']);
  assert.equal(Object.values<any>(a.list.lines)[0].qty, 6);
  const w = db.writes();
  assert.equal((await fbaList('f@x.com', q, deps(db))).repeat, true);
  assert.equal(db.writes(), w);
  await assert.rejects(fbaList('f@x.com', { ...q, lines: [{ sku: 'BS-K-RED', qty: 5 }] }, deps(db)), /already saved a different list/);
});

test('make: more than the lane\'s share is refused in the page\'s words; another list keeps its pieces', { skip }, async () => {
  const db = fakeTxDb(START());
  await assert.rejects(fbaList('f@x.com', M({ lines: [{ sku: 'BS-K-RED', qty: 7 }] }), deps(db)), /BS-K-RED has 6 piece\(s\) free for this FBA list, not 7/);
  await fbaList('f@x.com', M({ lines: [{ sku: 'BS-K-RED', qty: 4 }] }), deps(db));
  await assert.rejects(fbaList('f@x.com', M({ lines: [{ sku: 'BS-K-RED', qty: 3 }] }), deps(db)), /has 2 piece\(s\) free for this FBA list, not 3/);
});

test('make: the figures from Replenishment missing → refused in plain words; no limits on this server → refused', { skip }, async () => {
  const bare = START(); delete (bare as any)['pt_fgiSettings/_fbaNeed'];
  await assert.rejects(fbaList('f@x.com', M(), deps(fakeTxDb(bare))), /Nothing was saved/);
  await assert.rejects(fbaList('f@x.com', M(), { ...deps(fakeTxDb(START())), makeCheck: undefined } as any), /not on this server yet/);
});

test('pack, ship: exactly the packed pieces, one movement per SKU, the list moves to the finished ones, a repeat writes nothing', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M(), deps(db));
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db)), /Pack this FBA list before shipping/);
  await assert.rejects(fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 7 } }, deps(db)), /pack no more than that/);
  await assert.rejects(fbaList('f@x.com', { op: 'pack', id, packed: { NOPE: 1 } }, deps(db)), /NOPE is not on this FBA list/);
  const p = await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 5 }, packId: 'PK1' }, deps(db));
  assert.equal(p.list.status, 'packed');
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: ' ' }, deps(db)), /shipment id/);
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1', packed: { 'BS-K-RED': 4 } }, deps(db)), /packing changed/);
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1', date: '2026-12-31' }, deps(db)), /in the future/);
  const s = await fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1', date: '2026-12-08', packed: { 'BS-K-RED': 5 } }, deps(db));
  assert.deepEqual([s.repeat, s.rows, s.list.status, s.list.shipment, s.list.shipDate], [false, 1, 'shipped', 'SH1', '08/12/2026']);
  const row = db.store[`pt_fgiLedger/FBA-${id}-1`];
  assert.deepEqual([row.txnType, row.sku, row.qty, row.issuedFor, row.fbaListId, row.fbaLane, row.fbaShipment, row.createdBy], ['FBA', 'BS-K-RED', 5, 'Ridhi FBA', id, 'air', 'SH1', 'f@x.com']);
  assert.equal(db.store[`pt_fgiSettings/_fbaLists/${id}`], undefined);
  assert.equal(db.store[`pt_fgiSettings/_fbaListsDone/${id}`].status, 'shipped');
  const w = db.writes();
  assert.equal((await fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db))).repeat, true);
  assert.equal(db.writes(), w);
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH2' }, deps(db)), /no longer waiting to ship/);
});

test('make for one sales order: the order is kept on the list; ship deals to it first; the movement is dated today, not the ship date', { skip }, async () => {
  // 6 pieces received for each of two outside orders: without an order on the list the older one (EXT-A) would be dealt first
  const got = (_id: string, orderNo: string, date: string) => ({ _id, txnType: 'RECEIVE', sku: 'BS-K-RED', qty: 6, date, orderNo, orderSource: 'external', extFrom: 'Etsy' });
  const db = fakeTxDb({ ...START(), 'pt_fgiLedger/x1': got('x1', 'EXT-A', '02/11/2026'), 'pt_fgiLedger/x2': got('x2', 'EXT-B', '05/11/2026') });
  await assert.rejects(fbaList('f@x.com', M({ orderNo: 7 }), deps(db)), /sales order number is not valid/);
  const { id, list } = await fbaList('f@x.com', M({ orderNo: 'ext-b' }), deps(db));
  assert.equal(list.orderNo, 'EXT-B');
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  await fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1', date: '2026-12-08' }, deps(db));
  const row = db.store[`pt_fgiLedger/FBA-${id}-1`];
  assert.deepEqual([row.date, row.fbaShipDate, row.orders], ['09/12/2026', '08/12/2026', [{ orderNo: 'EXT-B', qty: 6 }]]);
});

test('ship: the browser\'s own claim does not stop it; somebody else\'s, or another claim of its own, does', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M(), deps(db));
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  const claimAt = new Date(NOW - 1000).toISOString();
  Object.assign(db.store[`pt_fgiSettings/_fbaLists/${id}`], { status: 'shipping', claimBy: 'f@x.com', claimAt });
  const ship = (o: any = {}) => ({ op: 'ship' as const, id, shipment: 'SH1', ...o });
  await assert.rejects(fbaList('f@x.com', ship(), deps(db)), /f is working on this list just now/);
  await assert.rejects(fbaList('f@x.com', ship({ claimAt: new Date(NOW - 5000).toISOString() }), deps(db)), /is working on this list/);
  await assert.rejects(fbaList('g@x.com', ship({ claimAt }), deps(db)), /is working on this list/);
  await assert.rejects(fbaList('f@x.com', ship({ claimAt: 'x' }), deps(db)), /claim on this list is not valid/);
  const s = await fbaList('f@x.com', ship({ claimAt }), deps(db));
  assert.deepEqual([s.rows, s.list.claimBy, s.list.claimAt], [1, undefined, undefined]);
});

test('ship: a SKU another list sent in the past 7 days ships only by the repeat approver or an admin, and says who', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M(), deps(db));
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  const day = new Date().toISOString();   // the page's rule reads the real clock
  db.store['pt_fgiLedger/other'] = { _id: 'other', txnType: 'FBA', sku: 'BS-K-RED', qty: 1, date: '', createdAt: day, fbaShippedAt: day, fbaListId: 'FBL-other' };
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db)), /Not shipped — BS-K-RED went to FBA in the past 7 days/);
  const s = await fbaList('head@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db, { tabs: ['fba'], fbaRepeatApprove: true }));
  assert.equal(Object.values<any>(s.list.lines)[0].repeatBy, 'head@x.com');
  assert.equal(db.store[`pt_fgiLedger/FBA-${id}-1`].fbaRepeatBy, 'head@x.com');
});

test('ship: the stock beside the other lists is counted fresh; the ledger changing in between is seen', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M({ lines: [{ sku: 'BS-K-RED', qty: 6 }] }), deps(db));
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  // somebody issues 15 pieces after the list was made: 5 left in the store, the list wants 6
  db.store['pt_fgiLedger/i1'] = { _id: 'i1', txnType: 'ISSUE', sku: 'BS-K-RED', qty: 15, date: '08/12/2026' };
  await assert.rejects(fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db)), /Not shipped — BS-K-RED: the India Store has 5 piece\(s\) for this list, not 6/);
  assert.ok(db.store[`pt_fgiSettings/_fbaLists/${id}`], 'nothing was written on a refusal');
});

/** The same database with every statement noted; after(note) may act for somebody else right after it. */
const watched = (db: any, after: (note: string) => void = () => {}) => {
  const seen: string[] = [];
  const tx = (work: any, e: string) => db.tx((sql: any) => work({ query: async (t: string, p: any[]) => {
    const out = await sql.query(t, p), note = (t.includes('advisory') ? 'lock ' : t.includes('rt_get') ? 'get ' : 'write ') + p[0];
    seen.push(note); after(note); return out;
  } }), e);
  return { seen, tx };
};

test('make and ship take the store\'s own lock on each SKU, after the lists\' lock and before the ledger is read', { skip }, async () => {
  const db = fakeTxDb(START());
  const ordered = (w: any, what: string) => { const i = ['lock fba-lists', 'lock fg-sku:BS-K-RED', 'get pt_fgiLedger'].map(n => w.seen.indexOf(n)); assert.ok(i[0] >= 0 && i[0] < i[1] && i[1] < i[2], what + ': ' + w.seen.join(' · ')); };
  const w1 = watched(db), { id } = await fbaList('f@x.com', M(), { ...deps(db), tx: w1.tx });
  ordered(w1, 'make');
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  const w2 = watched(db);
  await fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, { ...deps(db), tx: w2.tx });
  ordered(w2, 'ship');
});

test('a release made while a list is made, shipped or cancelled is kept: nothing is saved, and the next try saves beside it', { skip }, async () => {
  const REL = 'pt_fgiSettings/_shopHold/releases', rel = (left: number) => ({ sku: 'BS-K-RED', pcs: left, left, at: '2026-12-08T05:00:00Z', by: 'boss@x.com' });
  const db = fakeTxDb({ ...START(), [REL]: { R1: rel(3) } });
  /* the act, with somebody releasing pieces right after the releases were read; then the same act undisturbed */
  const twice = async (name: string, x: any, at: string) => {
    let once = false;
    const w = watched(db, note => { if (note === at && !once) { once = true; db.store[REL] = { ...db.store[REL], [name]: rel(1) }; } });
    await assert.rejects(fbaList('f@x.com', x, { ...deps(db), tx: w.tx }), /released pieces were changed by somebody else just now. Nothing was saved/, x.op);
    const a = await fbaList('f@x.com', x, deps(db));
    assert.equal(a.repeat, false, x.op); assert.equal(db.store[REL][name].left, 1, x.op);
    return a.id;
  };
  const more = () => M({ lines: [{ sku: 'BS-K-RED', qty: 8 }] });   // 6 are its share, 2 come from the release
  const id = await twice('R2', more(), 'get pt_fgiSettings');
  assert.equal(db.store[REL].R1.left, 1);
  await twice('R3', { op: 'cancel', id }, 'get ' + REL);
  assert.equal(db.store[REL].R1.left, 3);
  const again = (await fbaList('f@x.com', more(), deps(db))).id;
  await fbaList('f@x.com', { op: 'pack', id: again, packed: { 'BS-K-RED': 4 } }, deps(db));
  await twice('R4', { op: 'ship', id: again, shipment: 'SH1' }, 'get pt_fgiSettings');
  assert.equal(db.store[REL].R1.left, 3);
});

test('cancel: the maker or an admin; the list moves to the finished ones; a repeat is quiet', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M(), deps(db));
  await assert.rejects(fbaList('g@x.com', { op: 'cancel', id }, deps(db)), /Only the person who made this FBA list or an admin/);
  assert.equal((await fbaList('f@x.com', { op: 'cancel', id }, deps(db))).repeat, false);
  assert.equal(db.store[`pt_fgiSettings/_fbaListsDone/${id}`].status, 'cancelled');
  assert.equal((await fbaList('f@x.com', { op: 'cancel', id }, deps(db))).repeat, true);
  // its pieces are free again
  await fbaList('f@x.com', M(), deps(db));
  assert.equal((await fbaList('x@x.com', { op: 'cancel', id: 'FBL-none-1' }, deps(db, { admin: true })).catch((e: Error) => e.message)), 'This FBA list is no longer open — press Refresh.');
});

test('undo a shipment: the movements go, the list is packed again; refused once pieces were returned', { skip }, async () => {
  const db = fakeTxDb(START());
  const { id } = await fbaList('f@x.com', M(), deps(db));
  await fbaList('f@x.com', { op: 'pack', id, packed: { 'BS-K-RED': 6 } }, deps(db));
  await fbaList('f@x.com', { op: 'ship', id, shipment: 'SH1' }, deps(db));
  const rowId = `pt_fgiLedger/FBA-${id}-1`;
  db.store['pt_fgiLedger/r1'] = { _id: 'r1', txnType: 'FBA_RETURN', sku: 'BS-K-RED', qty: 1, linkedFbaId: `FBA-${id}-1` };
  await assert.rejects(fbaList('f@x.com', { op: 'undo', id }, deps(db)), /returned from FBA — delete that return/);
  delete db.store['pt_fgiLedger/r1'];
  const u = await fbaList('f@x.com', { op: 'undo', id }, deps(db));
  assert.deepEqual([u.repeat, u.removed], [false, 1]);
  assert.equal(db.store[rowId], undefined);
  const back = db.store[`pt_fgiSettings/_fbaLists/${id}`];
  assert.deepEqual([back.status, Object.values<any>(back.lines)[0].packed, back.shipment], ['packed', 6, undefined]);
  assert.equal((await fbaList('f@x.com', { op: 'undo', id }, deps(db))).repeat, true);
});
