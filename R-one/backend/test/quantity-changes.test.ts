import test from 'node:test';
import assert from 'node:assert/strict';
import { quantityChanges } from '../src/erp/actions/quantity-changes.ts';
import { fakeTxDb } from './fake-tx-db.ts';
import { exactDb } from './orders-exact-db.ts';

const NOW = Date.UTC(2026, 11, 25, 6), WHO = 'asha@example.test', NO = 'AMZ-1', SKU = 'TC-BLUE-60', KEY = NO + '__' + SKU;
const order = (to: number, more: Record<string, any> = {}) => ({ status: 'approved',
  lines: [{ sku: SKU, qty: 60, deliveryDate: '2027-01-10' }, { sku: 'NAP', qty: 5 }, { sku: SKU, qty: 40, deliveryDate: '2027-02-10' }],
  qtyAdjustments: { adj_1: { id: 'adj_1', sku: SKU, from: 100, to, why: 'less', by: 'm@example.test', at: 'x', stage: 'pending' } }, ...more });
const start = (to = 50, more: Record<string, any> = {}) => ({ ['pt_salesOrders/' + NO]: order(to), ['pt_orderBook/ob_so_' + KEY.replace('__', '_')]: { orderNo: NO, sku: SKU, qty: 100 }, ...more });
const deps = (db: any, perms: any = { tabs: ['ord'] }, more: any = {}) => ({ tx: db.tx, perms: async () => perms, now: () => NOW, ...more });
const yes = (id = 'req-app-1') => ({ requestId: id, op: 'approve' as const, orderNo: NO, logId: 'adj_1' });
const at = (i: number, f: string) => `pt_salesOrders/${NO}/lines/${i}/${f}`;

test('approve down: the latest date first, the book, the request; a repeat writes nothing', async () => {
  const db = fakeTxDb(start(50)), r = await quantityChanges(WHO, yes(), deps(db));
  assert.deepEqual([r.from, r.to, r.orderBook, db.commits()], [100, 50, true, 1]);
  assert.deepEqual([db.store[at(2, 'qty')], db.store[at(2, 'previousQty')], db.store[at(0, 'qty')], db.store[at(0, 'previousQty')]], [0, 40, 50, 60]);
  assert.equal(db.store['pt_orderBook/ob_so_AMZ-1_TC-BLUE-60/qty'], 50);
  assert.equal(db.store[`pt_salesOrders/${NO}/qtyAdjustments/adj_1/stage`], 'applied');
  assert.equal(db.store[`pt_salesOrders/${NO}/qtyAdjustments/adj_1/appliedFrom`], 100);
  const n = db.writes();
  assert.equal((await quantityChanges(WHO, yes(), deps(db))).repeat, true); assert.equal(db.writes(), n);
  await assert.rejects(quantityChanges(WHO, yes('req-app-2'), deps(db)), /already been answered/);
});

test('approve up: onto the latest date; a line the book never got changes on the order only', async () => {
  const db = fakeTxDb({ ['pt_salesOrders/' + NO]: order(130) }), r = await quantityChanges(WHO, yes(), deps(db));
  assert.equal(db.store[at(2, 'qty')], 70); assert.equal(r.orderBook, false);
  assert.ok(!Object.keys(db.store).some(k => k.startsWith('pt_orderBook/')));
});

test('approve: never below what was cut, received (finished days too) or pressed', async () => {
  const no = async (more: any, re: RegExp, d: any = {}) => { const db = fakeTxDb(start(50, more)); await assert.rejects(quantityChanges(WHO, yes(), deps(db, undefined, d)), re); assert.equal(db.writes(), 0); };
  const row = { orderNo: NO, sku: SKU };
  await no({ 'pt_cuttingData/c1': { ...row, pieces: 70, rejPieces: 5, rejected: true } }, /65 piece\(s\) have already been cut/);
  await no({ 'pt_baseData/b1': { ...row, receivedPieces: 20 }, 'pt_baseDone/2026-12-01': { b2: { ...row, receivedPieces: 40 } } }, /60 piece\(s\) have already been received/);
  await no({ 'pt_pressInventory/p1': { ...row, pieces: 10 }, 'pt_qcChecks/q1': { ...row, ok: 51 } }, /51 piece\(s\) have already been pressed/);
  await no({}, /80 piece\(s\) have already been received/, { lineOf: async () => ({ received: 80 }) });
  const ok = fakeTxDb(start(50, { 'pt_cuttingData/c1': { ...row, pieces: 50 }, 'pt_cuttingData/c2': { orderNo: NO, sku: 'NAP', pieces: 500 } }));
  assert.equal((await quantityChanges(WHO, yes(), deps(ok))).to, 50);
});

test('approve down: the printers\' papers follow, never below what the printer worked on', async () => {
  const other = NO + '__NAP', V = 'pt_vendorOrders/VND9';
  const db = fakeTxDb(start(50, {
    ['pt_ppc/' + KEY]: { qty: 100, fabric: { perPc: 1.5, metres: 150 } }, ['pt_ppc/' + other]: { qty: 100 },
    'pt_flowPrintOrders/PRN-1': { items: { [KEY]: { pcs: 100 } } }, 'pt_flowPrintOrders/PRN-T': { test: true, items: { [KEY]: { pcs: 100 } } },
    [V]: {
      v1: { id: 'v1', orderNo: 'VPO-1', status: 'Placed', lines: [{ lineId: 'l1', kind: 'cut', flowKey: KEY, qty: 100, forOrders: [{ orderNo: NO, qty: 100 }] }], vSent: { s1: { lineId: 'l1', qty: 60 } } },
      v2: { id: 'v2', orderNo: 'VPO-2', status: 'Placed', lines: [{ lineId: 'l2', kind: 'running', flowPart: `${KEY}|a+${other}|b`, meters: 200, forOrders: [{ orderNo: NO, qty: 200 }, { orderNo: 'X', qty: 1 }] }] },
      v3: { id: 'v3', orderNo: 'VPO-3', status: 'Placed', lines: [{ lineId: 'l3', kind: 'cut', flowKey: KEY, qty: 100, deliveries: [{ qty: 1 }] }] },
      v4: { id: 'v4', orderNo: 'VPO-4', status: 'Cancelled', lines: [{ lineId: 'l4', kind: 'cut', flowKey: KEY, qty: 100 }] } } }));
  const r = await quantityChanges(WHO, yes(), deps(db)), S = db.store;
  assert.deepEqual([S[`pt_ppc/${KEY}/qty`], S[`pt_ppc/${KEY}/fabric/metres`], S[`pt_flowPrintOrders/PRN-1/items/${KEY}/pcs`], S[`pt_flowPrintOrders/PRN-T/items/${KEY}/pcs`]], [50, 75, 50, undefined]);
  assert.equal(S[V + '/v1/lines/0/qty'], 60);
  assert.deepEqual([S[V + '/v2/lines/0/meters'], S[V + '/v2/lines/0/forOrders']], [150, [{ orderNo: NO, qty: 150 }, { orderNo: 'X', qty: 1 }]]);
  assert.ok(!Object.keys(S).some(k => k.startsWith(V + '/v3/') || k.startsWith(V + '/v4/')));
  assert.ok(r.papers.some((x: string) => /VPO-3 has deliveries/.test(x)));
});

test('cloth on a challan keeps its metres; not when the challan was cancelled, moved or for embroidery', async () => {
  const run = async (c: any) => { const db = fakeTxDb(start(50, { ['pt_ppc/' + KEY]: { qty: 100, fabric: { perPc: 1 } }, 'pt_flowChallans/C1': { lines: [{ key: KEY }], ...c } })); await quantityChanges(WHO, yes(), deps(db)); return db.store[`pt_ppc/${KEY}/fabric/metres`]; };
  assert.equal(await run({}), undefined);
  assert.equal(await run({ cancelled: true }), 50); assert.equal(await run({ kind: 'emb' }), 50); assert.equal(await run({ moved: { [KEY]: 'C2' } }), 50);
});

test('reject: only the request; a reason is needed', async () => {
  const db = fakeTxDb(start()), x = { requestId: 'req-rej-1', op: 'reject' as const, orderNo: NO, logId: 'adj_1', why: 'already cut' };
  await assert.rejects(quantityChanges(WHO, { ...x, why: '' }, deps(db)), /Say why/);
  await quantityChanges(WHO, x, deps(db));
  assert.equal(db.store[`pt_salesOrders/${NO}/qtyAdjustments/adj_1/decidedWhy`], 'already cut');
  assert.ok(!Object.keys(db.store).some(k => k.startsWith(`pt_salesOrders/${NO}/lines/`)));
});

test('ask: one waiting request a line, nothing moves; all or nothing', async () => {
  const none = { ['pt_salesOrders/' + NO]: order(0, { qtyAdjustments: { old: { id: 'old', sku: SKU, to: 90 } } }) };   // an old record without a stage was applied on the spot
  const ask = (items: any[], id = 'req-qty-1') => ({ requestId: id, op: 'ask' as const, via: 'sheet', items: items.map(i => ({ orderNo: NO, why: 'less', ...i })) });
  const sales = { soApprove: true, tabs: [] }, db = fakeTxDb(none);
  const x = ask([{ sku: 'tc-blue-60', to: '80' }, { sku: 'NAP', to: 6 }]);
  assert.equal((await quantityChanges(WHO, x, deps(db, sales))).asked, 2);
  const made = Object.entries<any>(db.store).filter(([k]) => k.includes('/qtyAdjustments/')).map(([, v]) => [v.sku, v.from, v.to, v.stage, v.via]);
  assert.deepEqual(made, [[SKU, 100, 80, 'pending', 'sheet'], ['NAP', 5, 6, 'pending', 'sheet']]);
  assert.equal(db.store[at(0, 'qty')], undefined);
  const n = db.writes();
  assert.equal((await quantityChanges(WHO, x, deps(db, sales))).repeat, true); assert.equal(db.writes(), n);
  await assert.rejects(quantityChanges(WHO, ask([{ sku: SKU, to: 70 }], 'req-qty-2'), deps(db, sales)), /already waiting/);
  const no = async (items: any[], re: RegExp, perms: any = sales) => { const d = fakeTxDb(none); await assert.rejects(quantityChanges(WHO, ask(items), deps(d, perms)), re); assert.equal(d.writes(), 0); };
  await no([{ sku: SKU, to: 80 }, { sku: 'NOPE', to: 1 }], /Nothing was asked: AMZ-1 NOPE: That SKU is not on this order/);
  await no([{ sku: SKU, to: 80.5 }], /whole number/); await no([{ sku: SKU, to: 100 }], /what it already says/); await no([{ sku: SKU, to: -1 }], /What should/);
  await no([{ sku: SKU, to: 80, why: '' }], /Say why/); await no([{ sku: SKU, to: 80 }], /Can approve sales orders/, { tabs: ['ord'] });
  await no([{ orderNo: 'AMZ-9', sku: SKU, to: 80 }], /That order is gone/);
});

test('ask, turned down, the same ask sent again: nothing is filed twice', async () => {
  const db = fakeTxDb({ ['pt_salesOrders/' + NO]: order(0, { qtyAdjustments: {} }) }), all = { soApprove: true, tabs: ['ord'] };
  const x = { requestId: 'req-qty-7', op: 'ask' as const, items: [{ orderNo: NO, sku: SKU, to: 80, why: 'less' }] };
  await quantityChanges(WHO, x, deps(db, all));
  const logId = Object.keys(db.store).find(k => k.includes('/qtyAdjustments/'))!.split('/').pop()!, no = { requestId: 'req-rej-7', op: 'reject' as const, orderNo: NO, logId, why: 'cut' };
  await quantityChanges(WHO, no, deps(db, all));
  const n = db.writes();
  assert.equal((await quantityChanges(WHO, x, deps(db, all))).repeat, true); assert.equal((await quantityChanges(WHO, no, deps(db, all))).repeat, true);
  assert.equal(db.writes(), n);
});

test('a sheet of many lines reads each register once; work booked under small letters counts', async () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({ sku: 'S' + i, qty: 10 })), items = lines.map(l => ({ orderNo: NO, sku: l.sku, to: 5, why: 'less' }));
  const from = (more: any = {}) => exactDb({ ['pt_salesOrders/' + NO]: { status: 'approved', lines }, 'pt_baseDone/2026-12-01': { b: { orderNo: NO, sku: 'S1', receivedPieces: 2 } }, ...more });
  const ask = (db: any, more: any = {}) => quantityChanges(WHO, { requestId: 'req-qty-8', op: 'ask', items }, deps(db, { soApprove: true }, more));
  const regs = (db: any) => ['pt_cuttingData', 'pt_baseData', 'pt_pressInventory', 'pt_qcChecks', 'pt_baseDone'].map(r => db.reads[r] || 0);
  const a = from(); assert.equal((await ask(a)).asked, 40); assert.deepEqual(regs(a), [1, 1, 1, 1, 1]);
  const b = from(); await ask(b, { lineOf: async () => null }); assert.deepEqual(regs(b), [1, 1, 1, 1, 0]);
  await assert.rejects(ask(from({ 'pt_cuttingData/c': { orderNo: 'amz-1 ', sku: 's3', pieces: 7 } })), /S3: 7 piece\(s\) have already been cut/);
});

test('answering needs the Order Console, and an approved order', async () => {
  const db = fakeTxDb(start());
  await assert.rejects(quantityChanges(WHO, yes(), deps(db, { soApprove: true })), /Approving a quantity change needs the Order Console/);
  await assert.rejects(quantityChanges(WHO, yes(), deps(db, { admin: true, vendor: true })), /needs the Order Console/);
  await assert.rejects(quantityChanges(WHO, { ...yes(), logId: 'nope' }, deps(db)), /That request is gone/);
  await assert.rejects(quantityChanges(WHO, yes(), deps(fakeTxDb({ ['pt_salesOrders/' + NO]: order(50, { status: 'returned' }) }))), /Only an approved order/);
  assert.equal(db.writes(), 0);
});
