import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteRequests, odrId } from '../src/erp/actions/delete-requests.ts';
import { fakeTxDb } from './fake-tx-db.ts';
import { exactDb } from './orders-exact-db.ts';

const NOW = Date.UTC(2026, 11, 25, 6), WHO = 'asha@example.test', ID = odrId('B2B-1', 'TC-BLUE-60');
const LINE = { orderNo: 'B2B-1', sku: 'TC-BLUE-60', qty: 10, color: 'Blue', cut: 4, issued: 3, received: 2, pressed: 1 };
const start = (more: Record<string, any> = {}) => ({
  'pt_orderBook/k1': { orderNo: 'B2B-1', sku: 'TC-BLUE-60', qty: 6 }, 'pt_orderBook/k2': { orderNo: 'b2b-1', sku: 'tc-blue-60', qty: 4 }, 'pt_orderBook/k3': { orderNo: 'B2B-1', sku: 'NAP', qty: 5 },
  'pt_salesOrders/B2B-1': { status: 'approved', lines: [{ sku: 'TC-BLUE-60', qty: 6 }, { sku: 'NAP', qty: 5 }, { sku: 'tc-blue-60', qty: 4 }], removedLines: [{ sku: 'OLD' }] }, ...more,
});
const REQ = { id: ID, status: 'pending', orderNo: 'B2B-1', sku: 'TC-BLUE-60', qty: 10, why: 'twice', by: 'ravi@example.test', at: 'x' };
const deps = (db: any, perms: any = { tabs: ['so', 'ord'] }, line: any = LINE) => ({ tx: db.tx, perms: async () => perms, now: () => NOW, lineOf: async (no: string, sku: string) => (line && line.orderNo === no && line.sku === sku ? line : null) });

test('ask: files the line with its figures; an answered one is kept inside; a repeat writes nothing', async () => {
  const db = fakeTxDb(start({ ['pt_obDeleteReqs/' + ID]: { ...REQ, status: 'kept', note: 'needed', answeredBy: 'm@example.test', answeredAt: 'y' } }));
  const x = { requestId: 'req-ask-1', op: 'ask' as const, lines: [{ orderNo: 'b2b-1', sku: 'tc-blue-60' }], why: ' cancelled ' };
  assert.equal((await deleteRequests(WHO, x, deps(db))).asked, 1);
  const r = db.store['pt_obDeleteReqs/' + ID];
  assert.deepEqual([r.status, r.why, r.qty, r.work.cut, r.previous.length, r.previous[0].note], ['pending', 'cancelled', 10, 4, 1, 'needed']);
  const n = db.writes();
  assert.equal((await deleteRequests(WHO, x, deps(db))).repeat, true); assert.equal(db.writes(), n);
  await assert.rejects(deleteRequests(WHO, { ...x, requestId: 'req-ask-2' }, deps(db)), /already been asked for/);
});

test('ask: who may, the reason, a line that is gone', async () => {
  const x = { requestId: 'req-ask-3', op: 'ask' as const, lines: [{ orderNo: 'B2B-1', sku: 'TC-BLUE-60' }], why: 'x' };
  const no = async (y: any, re: RegExp, perms?: any, line?: any) => { const db = fakeTxDb(start()); await assert.rejects(deleteRequests(WHO, y, deps(db, perms, line)), re); assert.equal(db.writes(), 0); };
  await no(x, /Order Console/, { tabs: ['so'] });
  await no(x, /Order Console/, { admin: true, vendor: true });
  await no({ ...x, why: ' ' }, /Say why/);
  await no(x, /not in the order book any more/, undefined, null);
  const db = fakeTxDb(start()), { lineOf, ...bare } = deps(db);
  await assert.rejects(deleteRequests(WHO, x, bare), /not switched on/);
});

test('delete: the book rows, the lines of the order, the request, in one save', async () => {
  const db = fakeTxDb(start({ ['pt_obDeleteReqs/' + ID]: REQ })), x = { requestId: 'req-del-1', op: 'delete' as const, ids: [ID] };
  const r = await deleteRequests(WHO, x, deps(db));
  assert.deepEqual([r.answered, r.rowsGone, r.pieces, db.commits()], [1, 2, 10, 1]);
  assert.equal(db.store['pt_orderBook/k1'], undefined); assert.equal(db.store['pt_orderBook/k2'], undefined); assert.ok(db.store['pt_orderBook/k3']);
  assert.deepEqual(db.store['pt_salesOrders/B2B-1/lines'], [{ sku: 'NAP', qty: 5 }]);
  assert.deepEqual(db.store['pt_salesOrders/B2B-1/removedLines'][1], { sku: 'TC-BLUE-60', qty: 10, at: new Date(NOW).toISOString(), by: WHO, reqId: ID, why: 'twice', askedBy: 'ravi@example.test' });
  const q = db.store['pt_obDeleteReqs/' + ID];
  assert.deepEqual([q.status, q.obRowsRemoved, q.soQtyRemoved, q.workAtDelete.cut], ['deleted', 2, 10, 4]);
  const n = db.writes();
  assert.equal((await deleteRequests(WHO, x, deps(db))).repeat, true); assert.equal(db.writes(), n);
  await assert.rejects(deleteRequests(WHO, { ...x, requestId: 'req-del-2' }, deps(db)), /no longer waiting/);
});

test('delete: a book row stored in small letters goes too, though the database compares exactly; the book is read once', async () => {
  const id = odrId('SHP-7', 'NAP'), db = exactDb(start({ ['pt_obDeleteReqs/' + ID]: REQ, ['pt_obDeleteReqs/' + id]: { ...REQ, id, orderNo: 'SHP-7', sku: 'NAP' }, 'pt_orderBook/z': { orderNo: 'SHP-7', sku: 'NAP', qty: 1 } }));
  assert.equal((await deleteRequests(WHO, { requestId: 'req-del-9', op: 'delete', ids: [ID, id] }, deps(db))).rowsGone, 3);
  assert.equal(db.store['pt_orderBook/k2'], undefined); assert.ok(db.store['pt_orderBook/k3']); assert.equal(db.reads.pt_orderBook, 1);
});

test('delete: an order that is not a sales order here loses only its book row; one answered request stops the rest', async () => {
  const id = odrId('SHP-7', 'NAP'), req = { ...REQ, id, orderNo: 'SHP-7', sku: 'NAP', work: { cut: 9 } };
  const db = fakeTxDb({ 'pt_orderBook/z': { orderNo: 'SHP-7', sku: 'NAP', qty: 1 }, ['pt_obDeleteReqs/' + id]: req });
  const r = await deleteRequests(WHO, { requestId: 'req-del-3', op: 'delete', ids: [id] }, deps(db));
  assert.deepEqual([r.rowsGone, r.pieces, r.notSalesOrders], [1, 0, ['SHP-7']]);
  assert.equal(db.store['pt_obDeleteReqs/' + id].workAtDelete.cut, 9);        // the line is gone from the server's list: as it was asked
  const two = fakeTxDb(start({ ['pt_obDeleteReqs/' + ID]: REQ, ['pt_obDeleteReqs/' + id]: { ...req, status: 'kept' } }));
  await assert.rejects(deleteRequests(WHO, { requestId: 'req-del-4', op: 'delete', ids: [ID, id] }, deps(two)), /no longer waiting/);
  assert.equal(two.writes(), 0);
  await assert.rejects(deleteRequests(WHO, { requestId: 'req-del-5', op: 'delete', ids: [ID] }, deps(two, { tabs: ['ord'] })), /Only the sales team/);
});

test('keep: the note goes on the request, nothing else moves', async () => {
  const db = fakeTxDb(start({ ['pt_obDeleteReqs/' + ID]: REQ }));
  await assert.rejects(deleteRequests(WHO, { requestId: 'req-keep-1', op: 'keep', ids: [ID], note: '' }, deps(db)), /Say why these lines stay/);
  await deleteRequests(WHO, { requestId: 'req-keep-1', op: 'keep', ids: [ID], note: 'for March' }, deps(db));
  assert.deepEqual([db.store['pt_obDeleteReqs/' + ID].status, db.store['pt_obDeleteReqs/' + ID].note, db.writes()], ['kept', 'for March', 1]);
});
