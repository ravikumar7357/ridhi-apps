import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storeBook, checkStoreBook, STB_NO_EDIT, STB_MAX_SHEET } from '../src/erp/actions/store-book.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-22T05:30:00Z'), ME = 'm@x.com', L = 'pt_storeLedger/';
const ISSUE = { id: 'st_i', kind: 'OUT', unit: 'm', qty: 40, sku: '', fabric: 'Cotton 60', colour: 'Red', date: '2026-12-20', remark: 'Fabric issue', by: 'old@x.com', at: '2026-12-20T05:00:00.000Z',
  orderNo: 'AMZ-1', forSku: 'A1', article: 'Cover', issuedTo: 'Sita' };
const START = () => ({
  'pt_masterDB/a': { sku: 'A1', color: 'Blue' }, 'pt_masterDB/b': { sku: ' b1 ' },
  [L + 'st_o']: { id: 'st_o', kind: 'OPENING', unit: 'm', qty: 100, sku: '', fabric: 'Cotton 60', colour: 'Red', date: '2026-12-19', remark: '', by: 'old@x.com', at: '2026-12-19T05:00:00.000Z' },
  [L + 'st_i']: { ...ISSUE },
  [L + 'st_r']: { id: 'st_r', kind: 'RETURN', unit: 'm', qty: 5, fabric: 'Cotton 60', colour: 'Red', ref: 'flow/C-1/r1/k', printer: 'Alpha', reason: 'bad', by: 'old@x.com', at: '2026-12-21T05:00:00.000Z' },
  'pt_storeAccept/flow_C-1_r1_k': { key: 'flow/C-1/r1/k', kind: 'print', unit: 'm', item: 'Cotton 60 · Red', from: 'Printer · Alpha', ref: 'C-1', orderNo: 'AMZ-1', accepted: 30, recorded: 32 },
  'pt_storeAccept/flow_C-2_r1_k': { key: 'flow/C-2/r1/k', kind: 'print', unit: 'pcs', item: 'A1', from: 'Printer · Alpha', ref: 'C-2', orderNo: 'AMZ-2', accepted: 10 },
  'pt_storeAccept/cut-1': { key: 'cut-1', kind: 'cut', unit: 'pcs', item: 'A1', from: 'Cutting', accepted: 10 },
});
const deps = (db: any, perms: any) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const run = (db: any, op: string, o: any = {}, perms: any = { admin: true }, id = 'req-12345678') => storeBook(ME, { requestId: id, op: op as any, ...o }, deps(db, perms));
const IN = { kind: 'IN', unit: 'm', qty: 12.5, fabric: ' Voil ', colour: 'Blue', date: '2026-12-22', remark: ' new ' };
const refused = async (op: string, o: any, re: RegExp, perms?: any) => { const db = fakeTxDb(START()); await assert.rejects(run(db, op, o, perms), re); assert.equal(db.writes(), 0, JSON.stringify([op, o])); };
const newRows = (db: any) => Object.keys(db.store).filter(k => k.startsWith(L) && !['st_o', 'st_i', 'st_r'].includes(k.slice(L.length))).map(k => db.store[k]);

test('the question is checked in plain words', () => {
  const bad = (x: any, re: RegExp) => assert.match(checkStoreBook(x && { requestId: 'req-12345678', ...x }), re, JSON.stringify(x));
  bad(null, /Nothing was sent/); bad({ requestId: 'short', op: 'add' }, /no id/); bad({ op: 'zap' }, /Say what to do/); bad({ op: 'edit', entry: {} }, /Which store entry/);
  bad({ op: 'delete', id: '../pt_x' }, /Which store entry/); bad({ op: 'add' }, /entry was not sent/); bad({ op: 'add', entry: { remark: {} } }, /must be text/); bad({ op: 'add', entry: { fabric: 'x'.repeat(301) } }, /too long/);
  bad({ op: 'sheet', rows: [] }, /Nothing to write/); bad({ op: 'sheet', rows: new Array(STB_MAX_SHEET + 1).fill({}) }, /at most/); bad({ op: 'return' }, /Which receipt/); bad({ op: 'cut-done', id: 'st_i' }, /What was cut/);
  assert.equal(checkStoreBook({ requestId: 'req-12345678', op: 'add', entry: IN }), '');
});

test('rights: admin or prodEdit; the cutting of an issue also by who may add cutting; never a vendor', async () => {
  for (const p of [null, {}, { tabs: ['pcut'] }, { vendor: true, admin: true }, { vendor: true, prodEdit: true }]) await refused('add', { entry: IN }, new RegExp(STB_NO_EDIT.slice(0, 30)), p);
  assert.equal((await run(fakeTxDb(START()), 'add', { entry: IN }, { prodEdit: true })).ok, true);
  const info = { cutPcs: 9, cutUsed: 36, wasteM: 4, wasteSend: true };
  assert.equal((await run(fakeTxDb(START()), 'cut-done', { id: 'st_i', info }, { tabs: ['pcut'], replTabs: [] })).ok, true);
  await refused('cut-done', { id: 'st_i', info }, /permission/, { tabs: ['pcut'], vendor: true });
  await refused('delete', { id: 'st_o' }, /permission/, { tabs: ['pcut'], replTabs: [] });
});

test('add: one row, tidied; a repeat writes nothing; a piece takes the colour of the master', async () => {
  const db = fakeTxDb(START()), r = await run(db, 'add', { entry: IN });
  assert.deepEqual(db.store[L + r.id], { id: r.id, kind: 'IN', unit: 'm', qty: 12.5, sku: '', fabric: 'Voil', colour: 'Blue', date: '2026-12-22', remark: 'new', by: ME, at: new Date(NOW).toISOString() });
  const w = db.writes(), again = await run(db, 'add', { entry: IN }); assert.equal(again.repeat, true); assert.equal(again.id, r.id); assert.equal(db.writes(), w);
  await run(db, 'add', { entry: { kind: 'OPENING', unit: 'pcs', qty: 3, sku: ' a1', fabric: 'x', colour: 'typed' } }, undefined, 'req-22222222');
  await run(db, 'add', { entry: { kind: 'ADJUST', unit: 'pcs', qty: -2, sku: 'B1', colour: 'typed' } }, undefined, 'req-33333333');
  const rows = newRows(db); assert.equal(rows.length, 3);
  assert.deepEqual([rows[1].sku, rows[1].colour, rows[1].fabric, rows[1].date], ['A1', 'Blue', '', '2026-12-22']); assert.deepEqual([rows[2].qty, rows[2].colour], [-2, 'typed']);
  await run(db, 'add', { entry: { ...IN, kind: 'OUT', orderNo: ' AMZ-9 ', forSku: 'a1', article: 'Cover', issuedTo: 'Sita' } }, undefined, 'req-44444444');
  const f = newRows(db)[3]; assert.deepEqual([f.orderNo, f.forSku, f.article, f.issuedTo], ['AMZ-9', 'A1', 'Cover', 'Sita']);
});

test('add: what is wrong is refused, in the page\'s words', async () => {
  const no = (e: any, re: RegExp) => refused('add', { entry: { ...IN, ...e } }, re), pcs = { unit: 'pcs', sku: 'A1', qty: 3 };
  await no({ kind: 'RETURN' }, /Pick what this entry is/); await no({ qty: 0 }, /How many metres/); await no({ qty: '' }, /How many metres/); await no({ qty: 'x' }, /How many metres/); await no({ ...pcs, qty: -1 }, /How many pieces/);
  await no({ kind: 'ADJUST', qty: 0 }, /correction of nothing/); await no({ fabric: ' ' }, /Which fabric/); await no({ ...pcs, sku: '' }, /Which SKU/); await no({ ...pcs, sku: 'ZZ' }, /SKU ZZ is not in the master database/);
  await no({ ...pcs, qty: 1.5 }, /whole number/); await no({ date: '2026-02-31' }, /not a date/); await no({ orderNo: 'AMZ-1' }, /Only cloth going out/);
});

test('edit: in place, who typed it stays; the same again writes nothing; a Fabric issue keeps its order and its cutting', async () => {
  const db = fakeTxDb(START()), e = { kind: 'OPENING', unit: 'm', qty: 90, fabric: 'Cotton 60', colour: 'Red', date: '2026-12-19', remark: '' };
  assert.equal((await run(db, 'edit', { id: 'st_o', entry: e })).repeat, false);
  const o = db.store[L + 'st_o']; assert.deepEqual([o.qty, o.by, o.at, o.editedBy, o.editedAt], [90, 'old@x.com', '2026-12-19T05:00:00.000Z', ME, new Date(NOW).toISOString()]);
  const w = db.writes(); assert.equal((await run(db, 'edit', { id: 'st_o', entry: e })).repeat, true); assert.equal(db.writes(), w);
  await run(db, 'cut-done', { id: 'st_i', info: { cutPcs: 9, cutUsed: 36, wasteM: 4, wasteSend: true } });
  await run(db, 'edit', { id: 'st_i', entry: { ...ISSUE, qty: 42 } });
  const i = db.store[L + 'st_i']; assert.deepEqual([i.qty, i.orderNo, i.forSku, i.issuedTo, i.cutDone, i.cutPcs, i.wasteM], [42, 'AMZ-1', 'A1', 'Sita', true, 9, 4]);
  await run(db, 'edit', { id: 'st_i', entry: { ...e, kind: 'IN' } }); assert.equal('orderNo' in db.store[L + 'st_i'], false);     // no longer cloth going out: no order's any more
  await refused('edit', { id: 'st_x', entry: e }, /gone already/); await refused('edit', { id: 'st_r', entry: e }, /return to a printer is not edited/);
  await refused('edit', { id: 'st_o', entry: e, was: { ...e, qty: 80 } }, /Somebody else changed this entry/);
  const c = fakeTxDb(START(), { casChanged: true } as any); await assert.rejects(run(c, 'edit', { id: 'st_o', entry: e }), /same moment/); assert.equal(c.store[L + 'st_o'].qty, 100);
});

test('sheet: all or nothing, the colour as typed, a repeat writes nothing', async () => {
  const rows = [{ line: 2, unit: 'pcs', sku: 'a1', colour: 'as typed', qty: 4, remark: '' }, { line: 3, unit: 'm', fabric: 'Voil', colour: '', qty: 7.5, remark: 'rack 2' }];
  const db = fakeTxDb(START()), r = await run(db, 'sheet', { rows, date: '2026-12-22' }); assert.equal(r.count, 2); assert.equal(db.commits(), 1);
  const [a, b] = newRows(db); assert.deepEqual([a.kind, a.sku, a.colour, a.remark, a.qty], ['OPENING', 'A1', 'as typed', 'Opening stock', 4]); assert.deepEqual([b.fabric, b.remark, b.sku], ['Voil', 'rack 2', '']);
  const w = db.writes(); assert.equal((await run(db, 'sheet', { rows, date: '2026-12-22' })).repeat, true); assert.equal(db.writes(), w);
  const no = fakeTxDb(START()), err: any = await run(no, 'sheet', { rows: [...rows, { line: 4, unit: 'pcs', sku: 'ZZ', qty: 1 }, { line: 5, unit: 'm', qty: 1 }, null], date: '2026-12-22' }).catch(e => e);
  assert.match(err.message, /3 line\(s\) refused, nothing saved: line 4: SKU ZZ .* line 5: Which fabric/); assert.equal(err.bad.length, 3); assert.equal(no.writes(), 0);
});

test('return: never more than was accepted and is not back yet; printer, challan and order come from the acceptance', async () => {
  const back = { ref: 'flow/C-1/r1/k', qty: 25, fabric: 'Cotton 60', colour: 'Red', reason: 'wrong colour', date: '2026-12-22', printerCode: 'V1' };
  const db = fakeTxDb(START()), r = await run(db, 'return', back), row = db.store[L + r.id];
  assert.equal(r.left, 0); assert.deepEqual([row.kind, row.qty, row.printer, row.printerCode, row.challan, row.orderNo, row.ref, row.by], ['RETURN', 25, 'Alpha', 'V1', 'C-1', 'AMZ-1', back.ref, ME]);
  const w = db.writes(); assert.equal((await run(db, 'return', back)).repeat, true); assert.equal(db.writes(), w);
  await assert.rejects(run(db, 'return', { ...back, qty: 1 }, undefined, 'req-22222222'), /Only 0 m of this receipt/);
  await refused('return', { ...back, qty: 25.01 }, /Only 25 m/); await refused('return', { ...back, reason: ' ' }, /Say why/); await refused('return', { ...back, qty: '' }, /How many metres/);
  await refused('return', { ...back, colour: 'Blue' }, /That receipt is for Cotton 60 · Red/); await refused('return', { ...back, ref: 'flow/C-9/r1/k' }, /has not accepted/); await refused('return', { ...back, ref: 'cut-1' }, /has not accepted/);
  await refused('return', { ref: 'flow/C-2/r1/k', qty: 1.5, sku: 'A1', reason: 'x' }, /whole number/); await refused('return', { ref: 'flow/C-2/r1/k', qty: 1, reason: 'x' }, /Which SKU/);
});

test('delete: the row goes, a copy goes to the bin; a second press is no error', async () => {
  const db = fakeTxDb(START()); assert.equal((await run(db, 'delete', { id: 'st_o' })).removed, 1); assert.equal(L + 'st_o' in db.store, false);
  const bin = Object.keys(db.store).filter(k => k.startsWith('pt_trash/')); assert.equal(bin.length, 1); assert.match(JSON.stringify(db.store[bin[0]!]), /Cotton 60/);
  const w = db.writes(); const again = await run(db, 'delete', { id: 'st_o' }, undefined, 'req-22222222'); assert.equal(again.removed, 0); assert.equal(db.writes(), w);
});

test('cut-done: once, on an issue only; the same again is a repeat', async () => {
  const info = { cutPcs: 9, cutUsed: 36, wasteM: 4, wasteSend: true }, db = fakeTxDb(START()); await run(db, 'cut-done', { id: 'st_i', info });
  assert.deepEqual(db.store[L + 'st_i'], { ...ISSUE, cutDone: true, cutAt: new Date(NOW).toISOString(), cutBy: ME, ...info });
  const w = db.writes(); assert.equal((await run(db, 'cut-done', { id: 'st_i', info })).repeat, true); assert.equal(db.writes(), w);
  await assert.rejects(run(db, 'cut-done', { id: 'st_i', info: { ...info, cutPcs: 8 } }), /entered already/); assert.equal(db.writes(), w);
  await refused('cut-done', { id: 'st_o', info }, /Only cloth issued/); await refused('cut-done', { id: 'st_i', info: { ...info, cutPcs: 0 } }, /how many pieces/); await refused('cut-done', { id: 'st_i', info: { ...info, wasteM: -1 } }, /0 or more/);
  await refused('cut-done', { id: 'st_x', info }, /gone already/);
});

test('every op can be tried without saving', async () => {
  const start = START(), tried = async (op: string, o: any) => { const db = fakeTxDb(start), dry = new DryRun((work, email) => db.tx(async sql => work({ query: async (t: string, a: any[]) => (/statement_timeout/.test(t) ? [{}] : sql.query(t, a)) } as any), email)); await storeBook(ME, { requestId: 'req-12345678', op: op as any, ...o }, { tx: dry.tx, perms: async () => ({ admin: true } as any), now: () => NOW }); assert.equal(db.writes(), 0); return dry.changes.length; };
  assert.equal(await tried('add', { entry: IN }), 1); assert.equal(await tried('edit', { id: 'st_o', entry: { ...IN } }), 1); assert.equal(await tried('sheet', { rows: [{ unit: 'm', fabric: 'A', qty: 1 }] }), 1);
  assert.equal(await tried('return', { ref: 'flow/C-1/r1/k', qty: 2, fabric: 'Cotton 60', colour: 'Red', reason: 'x' }), 1); assert.equal(await tried('delete', { id: 'st_o' }), 2); assert.equal(await tried('cut-done', { id: 'st_i', info: { cutPcs: 1, cutUsed: 1, wasteM: 0, wasteSend: false } }), 1);
});
