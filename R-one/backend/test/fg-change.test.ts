import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fgChange, checkChange, effectOf, editLocked, isoOf } from '../src/erp/actions/fg-change.ts';
import { fgStock } from '../src/erp/actions/fg-store.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z');
const deps = (db: any, perms: any = { fgiEdit: true }, extra: any = {}) => ({ tx: db.tx, perms: async () => perms, now: () => NOW, ...extra });
let n = 0;
const R = () => 'req-f' + String(++n).padStart(6, '0');
const START = () => ({
  'pt_fgiLedger/o1': { _id: 'o1', txnType: 'OPENING', sku: 'AA-1', qty: 100, createdAt: '2026-12-01T00:00:00Z', createdBy: 'a@x.com' },
  'pt_fgiLedger/r1': { _id: 'r1', txnType: 'RECEIVE', sku: 'AA-1', qty: 50, date: '05/12/2026', receivedFrom: 'Press A', orderNo: 'ORD-1', orderSource: 'console', createdAt: '2026-12-05T00:00:00Z', createdBy: 'a@x.com' },
  'pt_fgiLedger/i1': { _id: 'i1', txnType: 'ISSUE', sku: 'AA-1', qty: 120, date: '06/12/2026', issuedFor: 'Shop', createdAt: '2026-12-06T00:00:00Z', createdBy: 'a@x.com' },
  'pt_fgiLedger/t1': { _id: 't1', txnType: 'TRANSFER_IN', sku: 'BB-2', qty: 30, fromPress: 'P1', confirmed: true, createdAt: '2026-12-04T00:00:00Z' },
  'pt_fgiLedger/c1': { _id: 'c1', txnType: 'RECEIPT_CONFIRM', sku: 'BB-2', qty: 30, linkedTransferId: 't1' },
  'pt_fgiLedger/f1': { _id: 'f1', txnType: 'FBA', sku: 'CC-3', qty: 10, issuedFor: 'FBA US', fbaAcceptedAt: 'x' },
  'pt_fgiLedger/f0': { _id: 'f0', txnType: 'OPENING', sku: 'CC-3', qty: 40 },
  'pt_fgiLedger/fr': { _id: 'fr', txnType: 'FBA_RETURN', sku: 'CC-3', qty: 4, linkedFbaId: 'f1' },
  'pt_fgiLedger/l1': { _id: 'l1', txnType: 'ISSUE', sku: 'DD-4', qty: 1, fbaListId: 'LST', issuedFor: 'FBA' },
  'pt_pressInventory/P1': { sku: 'BB-2', pieces: 100, transferredQty: 30 },
  'pt_masterDB/m1': { sku: 'AA-1' }, 'pt_masterDB/m2': { sku: 'AA-9' },
});
/** a ledger row as the database shows it: fields written at the row's own path (…/<id>/qty) are inside it */
const row = (db: any, id: string) => {
  const o: any = { ...db.store['pt_fgiLedger/' + id] };
  for (const [k, v] of Object.entries<any>(db.store)) if (k.startsWith('pt_fgiLedger/' + id + '/')) o[k.slice(('pt_fgiLedger/' + id + '/').length)] = v;
  return o;
};
/** the history lines of a row, each a child of its own */
const history = (db: any, id: string) => Object.entries<any>(db.store).filter(([k]) => k.startsWith('pt_fgiLedger/' + id + '/edits/')).map(([, v]) => v);
const ledger = (db: any) => Object.entries(db.store).filter(([k]) => /^pt_fgiLedger\/[^/]+$/.test(k)).map(([, v]) => v as any);

test('the page rules: stock, effect, locks, dates', () => {
  assert.equal(effectOf({ txnType: 'TRANSFER_IN', qty: 5, confirmed: true }), 5); assert.equal(effectOf({ txnType: 'TRANSFER_IN', qty: 5 }), 0);
  assert.equal(effectOf({ txnType: 'FBA', qty: 5 }), -5); assert.equal(effectOf({ txnType: 'RECEIPT_CONFIRM', qty: 5 }), 0);
  assert.match(editLocked({ txnType: 'FBA', fbaShippedAt: 'x' }), /already acted on/); assert.equal(editLocked({ txnType: 'ISSUE' }), '');
  assert.equal(isoOf('05/12/2026'), '2026-12-05'); assert.equal(isoOf('2026-12-05'), '2026-12-05'); assert.equal(isoOf('x'), '');
});

test('the right and the input', async () => {
  const db = fakeTxDb(START());
  for (const p of [null, {}, { vendor: true, admin: true }, { fgiEntry: true }]) await assert.rejects(fgChange('e@x.com', { op: 'delete', ids: ['r1'] }, deps(db, p)), /Can edit finished goods/);
  assert.match(checkChange({ op: 'edit', id: 'a b' }), /Which movement/);
  assert.match(checkChange({ op: 'edit', id: 'r1', qty: 2.5 }), /whole number/);
  assert.match(checkChange({ op: 'bulk-edit', ids: ['r1'] }), /every box is empty/);
  assert.match(checkChange({ op: 'sku-edit', requestId: R(), sku: 'AA-1', tag: 'Weird' }), /not one of the list/);
  assert.match(checkChange({ op: 'nope' }), /Pick what to do/);
  assert.equal(db.writes(), 0);
});

test('edit: only the changed fields, what it was is kept, the balance follows', async () => {
  const db = fakeTxDb(START());
  const r = await fgChange('e@x.com', { op: 'edit', id: 'r1', qty: 60, remarks: 'recount', date: '2026-12-04' }, deps(db));
  assert.deepEqual(r.changed.sort(), ['date', 'qty', 'remarks']);
  const rw = row(db, 'r1');
  assert.equal(rw.qty, 60); assert.equal(rw.date, '04/12/2026'); assert.equal(rw.remarks, 'recount');
  const h = history(db, 'r1');
  assert.equal(h.length, 1); assert.deepEqual(h[0].was, { qty: 50, date: '05/12/2026', remarks: '' }); assert.equal(h[0].by, 'e@x.com');
  assert.equal(db.store['pt_fgiLedger/r1/edits'], undefined);   // never the whole list: somebody else's line would be dropped
  assert.match(r.text, /AA-1 now reads 40/);
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'r1', qty: 60 }, deps(db)), /Nothing was changed/);
});

test('edit: refusals — below zero, unknown SKU, the kind, markers, locked rows, missing name', async () => {
  const db = fakeTxDb(START());
  const e = (o: any) => fgChange('e@x.com', { op: 'edit', ...o }, deps(db));
  await assert.rejects(e({ id: 'r1', qty: 10 }), /take AA-1 to -10, below zero.*has 30/);   // AA-1 holds 100+50-120 = 30
  await assert.rejects(e({ id: 'r1', sku: 'ZZ-0' }), /ZZ-0 is not in the master database/);
  await assert.rejects(e({ id: 'r1', txnType: 'ISSUE', qty: 5 }), /making a movement an issue needs the store-share check/);
  await assert.rejects(e({ id: 'i1', txnType: 'RECEIVE', orderNo: 'ORD-1' }), /order check for a receipt is not on this server/);
  await assert.rejects(e({ id: 'i1', txnType: 'FBA' }), /only by an FBA list/);
  await assert.rejects(e({ id: 'i1', txnType: 'toString' }), /Pick what kind of movement/);
  await assert.rejects(e({ id: 't1', txnType: 'ISSUE' }), /only the date, reason and note/);
  await assert.rejects(e({ id: 'c1', remarks: 'x' }), /marker/);
  await assert.rejects(e({ id: 't1', qty: 20 }), /only the date, reason and note/);
  await assert.rejects(e({ id: 'f1', qty: 9 }), /FBA team has already acted/);
  await assert.rejects(e({ id: 'r1', who: ' ' }), /Say where these came from/);
  await assert.rejects(e({ id: 'gone1', remarks: 'x' }), /somebody deleted it/);
  // a locked row still takes a date, reason and note
  const ok = await e({ id: 't1', reason: 'count checked' });
  assert.deepEqual(ok.changed, ['reason']);
  // already below zero and the change makes it no worse: allowed
  db.store['pt_fgiLedger/i1'] = { ...db.store['pt_fgiLedger/i1'], qty: 200 };   // AA-1 now -50
  await e({ id: 'i1', qty: 190 });
  assert.equal(row(db, 'i1').qty, 190);
  await assert.rejects(e({ id: 'i1', qty: 210 }), /store-share check/);   // raising an issue asks for the share check before anything else
});

test('edit: moving pieces of an issue or an order change needs checks this server has to be given; FBA pieces never here', async () => {
  const db = fakeTxDb(START());
  // lowering an issue is fine without the share check
  await fgChange('e@x.com', { op: 'edit', id: 'i1', qty: 100 }, deps(db));
  // raising it asks for the share check
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'i1', qty: 110 }, deps(db)), /store-share check/);
  const seen: any[] = [];
  await fgChange('e@x.com', { op: 'edit', id: 'i1', qty: 110 }, deps(db, { fgiEdit: true }, { shareRefusal: async (_s: any, _r: any, w: any) => { seen.push(w); return ''; } }));
  assert.equal(seen[0][0].qty, 10); assert.equal(row(db, 'i1').qty, 110);
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'i1', qty: 120 }, deps(db, { fgiEdit: true }, { shareRefusal: async () => 'Held for the shop.' })), /Held for the shop/);
  // a receive's order number
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'r1', orderNo: 'ord-2' }, deps(db)), /order check for a receipt is not on this server/);
  const r = await fgChange('e@x.com', { op: 'edit', id: 'r1', orderNo: 'ord-2' }, deps(db, { fgiEdit: true }, { recvOrderCheck: async (rows: any[], v: any) => ({ orderNo: v.orderNo, orderSource: 'external', seen: rows.length }) }));
  assert.deepEqual(r.changed.sort(), ['orderNo', 'orderSource']);
  assert.equal(row(db, 'r1').orderNo, 'ORD-2');
});

/** the page's receipt-order check over made-up orders: { 'ORD|SKU': pieces ordered }, the rest external */
const recvCheck = (orders: Record<string, number>, seen: any[] = []) => async (rows: any[], v: any) => {
  seen.push({ rows: rows.map(r => r._id), v });
  const qty = orders[v.orderNo + '|' + v.sku] || 0, known = Object.keys(orders).some(k => k.startsWith(v.orderNo + '|'));
  if (known && !qty) return { err: `${v.orderNo} is in the Order Console but has no line for ${v.sku}. Pick one of this SKU's orders.` };
  const got = rows.filter(r => r.txnType === 'RECEIVE' && r.orderNo === v.orderNo).reduce((n, r) => n + r.qty, 0), over = qty ? Math.max(0, Math.min(v.qty, got + v.qty - qty)) : 0;
  if (over && !v.over) return { needOver: true, err: 'say why' };
  return { orderNo: v.orderNo, orderSource: known ? 'console' : 'external', overQty: over, overReason: over ? v.over : '', overOrdered: over ? qty : 0 };
};

test('edit: the kind changes as on the page — the name moves, an order belongs to a receive, the shares judge the whole issue without the row', async () => {
  const db = fakeTxDb(START()), wants: any[] = [];
  const more = { recvOrderCheck: recvCheck({ 'ORD-1|AA-1': 50 }), shareRefusal: async (_s: any, rows: any[], w: any) => { wants.push({ ids: rows.map(r => r._id), w }); return ''; } };
  db.store['pt_fgiLedger/i1'] = { ...db.store['pt_fgiLedger/i1'], qty: 20 };   // AA-1 = 130
  const r = await fgChange('e@x.com', { op: 'edit', id: 'r1', txnType: 'ISSUE', qty: 5, who: 'Shop' }, deps(db, undefined, more));
  assert.deepEqual(r.changed.sort(), ['issuedFor', 'orderNo', 'qty', 'receivedFrom', 'txnType']);
  const rw = row(db, 'r1');
  assert.equal(rw.txnType, 'ISSUE'); assert.equal(rw.issuedFor, 'Shop'); assert.equal(db.store['pt_fgiLedger/r1/receivedFrom'], undefined);
  assert.deepEqual(history(db, 'r1')[0].was, { txnType: 'RECEIVE', qty: 50, issuedFor: '', receivedFrom: 'Press A', orderNo: 'ORD-1' });
  assert.deepEqual(wants, [{ ids: ['o1', 'i1'], w: [{ sku: 'AA-1', qty: 5, orders: [{ orderNo: 'ORD-1', qty: 5 }] }] }]);   // the order it still names, as the page asks
  // and an issue that should have been a receive: it has to name its order
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'i1', txnType: 'RECEIVE', orderNo: '', who: 'Press B' }, deps(db, undefined, more)), /needs the order it belongs to/);
  await fgChange('e@x.com', { op: 'edit', id: 'i1', txnType: 'RECEIVE', orderNo: 'ord-1', who: 'Press B' }, deps(db, undefined, more));
  const i = row(db, 'i1');
  assert.equal(i.txnType, 'RECEIVE'); assert.equal(i.receivedFrom, 'Press B'); assert.equal(i.orderNo, 'ORD-1'); assert.equal(i.orderSource, 'console');
});

test('edit: an issue raised for a named order says which order the extra pieces are for', async () => {
  const db = fakeTxDb({ ...START(), 'pt_fgiLedger/i1': { _id: 'i1', txnType: 'ISSUE', sku: 'AA-1', qty: 20, issuedFor: 'Order SO-1', stockForOrder: 'SO-1' } }), wants: any[] = [];
  await fgChange('e@x.com', { op: 'edit', id: 'i1', qty: 26 }, deps(db, undefined, { shareRefusal: async (_s: any, _r: any, w: any) => { wants.push(w[0]); return ''; } }));
  assert.deepEqual(wants, [{ sku: 'AA-1', qty: 6, orders: [{ orderNo: 'SO-1', qty: 6 }] }]);
});

test('edit: a send to FBA may shrink or become an issue; nothing here sends more', async () => {
  const start = { ...START(), 'pt_fgiLedger/f2': { _id: 'f2', txnType: 'FBA', sku: 'CC-3', qty: 6, issuedFor: 'FBA US' } };
  const db = fakeTxDb(start), more = { shareRefusal: async () => '' };
  await assert.rejects(fgChange('e@x.com', { op: 'edit', id: 'f2', qty: 7 }, deps(db, undefined, more)), /only by an FBA list/);
  await fgChange('e@x.com', { op: 'edit', id: 'f2', qty: 4 }, deps(db, undefined, more));
  assert.equal(row(db, 'f2').qty, 4);
  await fgChange('e@x.com', { op: 'edit', id: 'f2', txnType: 'ISSUE', who: 'Shop' }, deps(db, undefined, more));
  assert.equal(row(db, 'f2').txnType, 'ISSUE');
});

test('edit: "more than ordered" is judged afresh when the pieces, SKU or order change, and only then', async () => {
  const over = { overQty: 20, overReason: 'extra cut', overOrdered: 100, overStatus: 'reviewed' };
  const start = { ...START(), 'pt_fgiLedger/r1': { ...START()['pt_fgiLedger/r1'], qty: 120, ...over } };
  const ask = async (o: any, from: any = start) => { const db = fakeTxDb(from), seen: any[] = []; const r = await fgChange('e@x.com', { op: 'edit', id: 'r1', ...o }, deps(db, undefined, { recvOrderCheck: recvCheck({ 'ORD-1|AA-1': 100 }, seen) })); return { r, rw: row(db, 'r1'), seen }; };
  const fixed = await ask({ qty: 100 });
  assert.deepEqual(fixed.r.changed.sort(), ['overQty', 'qty']); assert.equal(fixed.rw.overQty, 0); assert.equal(fixed.rw.overStatus, 'reviewed');
  assert.deepEqual(fixed.seen[0].rows, ['o1', 'i1']);   // judged without this receipt's old pieces
  const grown = await ask({ qty: 125 });
  assert.equal(grown.rw.overQty, 25); assert.equal(grown.rw.overStatus, 'open');
  assert.deepEqual((await ask({ remarks: 'x' })).r.changed, ['remarks']);
  const plain = { ...START() };   // 50 received, no reason on the row
  await assert.rejects(ask({ qty: 130 }, plain), /receipt above its order needs a reason/);
  await assert.rejects(ask({ sku: 'AA-9' }, plain), /has no line for AA-9/);
});

test('bulk edit: only filled boxes, markers skipped, the name only where it fits, no balance moves', async () => {
  const db = fakeTxDb(START());
  const r = await fgChange('e@x.com', { op: 'bulk-edit', ids: ['r1', 'i1', 'o1', 'c1'], who: 'Godown', reason: 'audit' }, deps(db));
  assert.equal(r.changed, 3); assert.equal(r.noWho, 1);
  assert.equal(row(db, 'r1').receivedFrom, 'Godown'); assert.equal(row(db, 'i1').issuedFor, 'Godown');
  assert.equal(row(db, 'o1').reason, 'audit'); assert.equal(row(db, 'c1').reason, undefined);
  assert.equal(history(db, 'r1')[0].was.receivedFrom, 'Press A');
  await assert.rejects(fgChange('e@x.com', { op: 'bulk-edit', ids: ['r1'], reason: 'audit' }, deps(db)), /already says that/);
  assert.equal(fgStock(ledger(db), 'AA-1').current, 30);
});

test('delete: one plan — below zero refused, a transfer takes its marker and gives pieces back, FBA takes its returns', async () => {
  const db = fakeTxDb(START());
  const dry = await fgChange('e@x.com', { op: 'delete', ids: ['o1'], dry: true }, deps(db));
  assert.equal(dry.dry, true); assert.deepEqual(dry.skus, [{ sku: 'AA-1', before: 30, after: -70 }]); assert.ok(db.store['pt_fgiLedger/o1']);
  await assert.rejects(fgChange('e@x.com', { op: 'delete', ids: ['o1'] }, deps(db)), /AA-1 to -70.*below zero/);
  const t = await fgChange('e@x.com', { op: 'delete', ids: ['t1'] }, deps(db));
  assert.deepEqual(t.gone.sort(), ['c1', 't1']); assert.equal(db.store['pt_fgiLedger/t1'], undefined); assert.equal(db.store['pt_fgiLedger/c1'], undefined);
  assert.equal(db.store['pt_pressInventory/P1'].transferredQty, 0);
  const f = await fgChange('e@x.com', { op: 'delete', ids: ['f1'] }, deps(db));
  assert.deepEqual(f.gone.sort(), ['f1', 'fr']); assert.ok(f.notes[0].includes('accepted'));
  assert.equal(fgStock(ledger(db), 'CC-3').current, 40);
});

test('delete: a marker alone, a list-shipped row, a lone return, a gone row are refused in words', async () => {
  const db = fakeTxDb(START());
  const dry = await fgChange('e@x.com', { op: 'delete', ids: ['c1', 'l1', 'fr', 'nope9'], dry: true }, deps(db));
  const why = Object.fromEntries(dry.refused.map((x: any) => [x.id, x.why]));
  assert.match(why.c1, /marker for a transfer/); assert.match(why.l1, /FBA list/); assert.match(why.fr, /store-share check is not on this server/); assert.equal(why.nope9, 'gone already');
  await assert.rejects(fgChange('e@x.com', { op: 'delete', ids: ['c1'] }, deps(db)), /Nothing could be deleted: a marker/);
  // a lone return, with the share check given, hands its pieces back off the dispatch
  const ok = await fgChange('e@x.com', { op: 'delete', ids: ['fr'] }, deps(db, { fgiEdit: true }, { shareRefusal: async () => '' }));
  assert.deepEqual(ok.gone, ['fr']); assert.equal(db.store['pt_fgiLedger/f1/fbaReturned'], 0);
});

test('delete a SKU removes every movement it has; a repeat has nothing left', async () => {
  const db = fakeTxDb(START());
  await fgChange('e@x.com', { op: 'delete', ids: ['i1'] }, deps(db));   // AA-1 is now 150, so the rest can go
  const r = await fgChange('e@x.com', { op: 'delete', skus: ['aa-1'] }, deps(db));
  assert.deepEqual(r.gone.sort(), ['o1', 'r1']);
  await assert.rejects(fgChange('e@x.com', { op: 'delete', skus: ['aa-1'] }, deps(db)), /no movements to delete/);
});

test('SKU count correction and settings', async () => {
  const db = fakeTxDb(START());
  const x = { op: 'sku-edit' as const, requestId: R(), sku: 'aa-1', count: 25, reason: 'physical count', reorder: 10, tag: 'Listed' };
  await assert.rejects(fgChange('e@x.com', { ...x, reason: '' }, deps(db)), /say why/);
  const r = await fgChange('e@x.com', x, deps(db));
  assert.equal(r.diff, -5);
  const adj = ledger(db).find(l => l.adjust);
  assert.equal(adj.qty, -5); assert.equal(adj.txnType, 'OPENING'); assert.equal(adj.date, '09/12/2026'); assert.match(adj.remarks, /counted 25, the ledger said 30/);
  assert.deepEqual({ ...db.store['pt_fgiSettings/AA-1'], at: 0 }, { reorder: 10, remark: 'Listed', at: 0, by: 'e@x.com' });
  const w = db.writes();
  assert.equal((await fgChange('e@x.com', x, deps(db))).repeat, true); assert.equal(db.writes(), w);
  await assert.rejects(fgChange('e@x.com', { op: 'sku-edit', requestId: R(), sku: 'AA-1', count: 25 }, deps(db)), /Nothing was changed/);
  await assert.rejects(fgChange('e@x.com', { op: 'sku-edit', requestId: R(), sku: 'AA-1', count: -3 }, deps(db)), /whole number/);
  const b = await fgChange('e@x.com', { op: 'sku-bulk-edit', skus: ['aa-1', 'AA-9'], tag: '', reorder: 0 }, deps(db));
  assert.equal(b.changed, 2); assert.equal(db.store['pt_fgiSettings/AA-9/remark'], ''); assert.equal(db.store['pt_fgiSettings/AA-1/remark'], '');
});
