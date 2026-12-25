import { test } from 'node:test';
import assert from 'node:assert/strict';
import { masterImport, checkMim } from '../src/erp/actions/master-import.ts';
import { MDB_NO_EDIT } from '../src/erp/actions/master-database.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z');
const START = () => ({
  'pt_masterDB/mdb_1': { sku: 'RTC-6060', articleType: 'Tablecloth', subtype: 'Square', color: 'Blue', size: '60x60', fabric: 'Old Cloth', consumption: 2.1, extra: 'keep me',
    imageUrl: 'http://img/1.jpg', isZip: 'no', cuttingRequired: 'yes', isCustom: false },
  'pt_masterDB/mdb_2': { sku: 'DUP-1', articleType: 'T', subtype: 'S', color: 'C', size: '1x1' },
  'pt_masterDB/mdb_3': { sku: 'DUP-1', articleType: 'T', subtype: 'S', color: 'C', size: '1x1' },
  'pt_masters/recipe/tablecloth|square|60x60': { articleType: 'Tablecloth', subtype: 'Square', size: '60 X 60', fabric: 'Sheeting 82', consumption: '2.456', isZip: 'no', cuttingRequired: 'yes', packType: 'box' },
});
const deps = (db: any, perms: any = { mdbEdit: true }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const HEAD = ['SKU', 'Article', 'Subtype', 'Colour', 'Size'];
const X = (rows: any[][], o: any = {}) => ({ requestId: 'req-12345678', rows, fileName: 'skus.csv', ...o });
const GOOD = ['rtc-9090', 'Tablecloth', 'Square', 'Green', '60 × 60'];

test('input words, header and rights', async () => {
  assert.match(checkMim({ requestId: 'short', rows: [] }), /no id/);
  assert.match(checkMim({ requestId: 'req-12345678' }), /rows are missing/);
  assert.match(checkMim(X([HEAD])), /no rows under the header/);
  assert.match(checkMim(X([HEAD, 'oops'] as any)), /not a row of cells/);
  assert.match(checkMim(X([HEAD, ['a', 'x'.repeat(501)]])), /too long/);
  assert.match(checkMim(X([HEAD].concat(Array.from({ length: 1501 }, (_, i) => ['S' + i])))), /at most 1,500/);
  const db = fakeTxDb(START());
  for (const p of [null, {}, { vendor: true, admin: true }, { prodEdit: true }]) await assert.rejects(masterImport('m@x.com', X([HEAD, GOOD]), deps(db, p)), new RegExp(MDB_NO_EDIT.slice(0, 30)));
  await assert.rejects(masterImport('m@x.com', X([['Code', 'Size'], ['A', '1']]), deps(db)), /No SKU column in that file \(its first row reads: Code \| Size\)/);
  assert.equal(db.writes(), 0);
  // admin is allowed without mdbEdit
  await masterImport('m@x.com', X([HEAD, GOOD]), deps(db, { admin: true }));
});

test('a new SKU takes its recipe (size spelt another way), an existing SKU is updated and keeps what the file does not say', async () => {
  const db = fakeTxDb(START());
  const r = await masterImport('m@x.com', X([HEAD.concat(['Brand']), GOOD.concat(['Ridhi']), ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60', '']]), deps(db));
  assert.equal(r.added, 1); assert.equal(r.updated, 1); assert.equal(r.repeat, false); assert.deepEqual(r.noRecipe, []);
  const created = Object.entries(db.store).find(([k, v]: any) => k.startsWith('pt_masterDB/mdb_') && v.sku === 'RTC-9090') as any;
  assert.ok(created);
  assert.equal(created[1].fabric, 'Sheeting 82'); assert.equal(created[1].consumption, 2.456); assert.equal(created[1].packType, 'Box'); assert.equal(created[1].brand, 'Ridhi');
  const upd = db.store['pt_masterDB/mdb_1'];
  assert.equal(upd.color, 'Navy'); assert.equal(upd.fabric, 'Old Cloth'); assert.equal(upd.consumption, 2.1);   // no Fabric / Consumption column: left as it was
  assert.equal(upd.extra, 'keep me'); assert.equal(upd.imageUrl, 'http://img/1.jpg');
  assert.equal(upd.isZip, false); assert.equal(upd.cuttingRequired, true);   // text yes/no read as the page reads them
});

test('the Printing and Embroidery thread number columns; a new SKU says when it was added; a box the old row never had is not a change', async () => {
  const db = fakeTxDb(START()), H = HEAD.concat(['Printing', 'Embroidery thread number']);
  const r = await masterImport('m@x.com', X([H, GOOD.concat(['Cut Piece', 'T-12']), ['RTC-6060', 'Tablecloth', 'Square', 'Blue', '60x60', 'running', '']]), deps(db));
  assert.equal(r.added, 1); assert.equal(r.updated, 1);
  const created: any = Object.values(db.store).find((v: any) => v && v.sku === 'RTC-9090');
  assert.equal(created.printMode, 'cutpiece'); assert.equal(created.embThreadNo, 'T-12'); assert.equal(created.addedAt, new Date(NOW).toISOString());
  assert.equal(db.store['pt_masterDB/mdb_1'].printMode, 'running');
  // a file without those columns keeps what the row says
  await masterImport('m@x.com', X([HEAD, ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60']], { requestId: 'req-55555555' }), deps(db));
  assert.equal(db.store['pt_masterDB/mdb_1'].printMode, 'running');
  // a full row from before the boxes existed, imported as it stands: nothing to write
  const { printMode: _p, embThreadNo: _e, ...old } = db.store['pt_masterDB/mdb_1'];
  const db2 = fakeTxDb({ 'pt_masterDB/mdb_1': { ...old, isZip: 'no' } });
  const q = await masterImport('m@x.com', X([HEAD, ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60']]), deps(db2));
  assert.equal(q.unchanged, 1); assert.equal(q.updated, 0);
});

test('a new SKU with no recipe is said so;the file wins over the recipe', async () => {
  const db = fakeTxDb(START());
  const r = await masterImport('m@x.com', X([HEAD.concat(['Fabric']), ['NEW-1', 'Cushion', 'Sq', 'Red', '16x16', ''], ['NEW-2', 'Tablecloth', 'Square', 'Red', '60x60', 'Typed']]), deps(db));
  assert.deepEqual(r.noRecipe, ['Cushion · Sq · 16x16']); assert.equal(r.noCloth, 1);
  const rec = (sku: string) => Object.values(db.store).find((v: any) => v && v.sku === sku) as any;
  assert.equal(rec('NEW-2').fabric, 'Typed'); assert.equal(rec('NEW-2').consumption, 2.456); assert.equal(rec('NEW-1').fabric, '');
});

test('the same request again writes nothing twice', async () => {
  const db = fakeTxDb(START());
  const rows = [HEAD, GOOD, ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60']];
  await masterImport('m@x.com', X(rows), deps(db));
  const w = db.writes(), n = Object.keys(db.store).length;
  const again = await masterImport('m@x.com', X(rows), deps(db));
  assert.equal(again.repeat, true); assert.equal(db.writes(), w); assert.equal(Object.keys(db.store).length, n);
  // a different request for the same new SKU is an update of the row that is now there, not a second row
  const other = await masterImport('m@x.com', X([HEAD, GOOD], { requestId: 'req-87654321' }), deps(db));
  assert.equal(other.added, 0); assert.equal(Object.keys(db.store).length, n);
});

test('bad rows: refused by sheet row number, nothing saved; skipBad writes the rest; preview writes nothing', async () => {
  const rows = [HEAD, GOOD, ['', 'Tablecloth', 'Square', 'Red', '1x1'], ['NEW-3', 'Tablecloth', 'Square', '', '1x1'], ['RTC-9090', 'A', 'B', 'C', 'D'], ['  ', '', '', '', ''],
    ['NEW-4', 'Tablecloth', 'Square', 'Red', '1x1', ]];
  const db = fakeTxDb(START());
  const w0 = db.writes();
  await assert.rejects(masterImport('m@x.com', X(rows), deps(db)), (e: any) =>
    /nothing was saved — 3 row\(s\) refused/.test(e.message) && /row 3: no SKU/.test(e.message) && /row 4 \(NEW-3\): Colour is required\./.test(e.message)
    && /row 5: RTC-9090 appears more than once in this file/.test(e.message));
  assert.equal(db.writes(), w0);
  const pv = await masterImport('m@x.com', X(rows, { preview: true }), deps(db));
  assert.equal(pv.preview, true); assert.equal(pv.added, 2); assert.equal(pv.refusedCount, 3); assert.equal(db.writes(), w0);
  const go = await masterImport('m@x.com', X(rows, { skipBad: true }), deps(db));
  assert.equal(go.added, 2); assert.equal(go.refusedCount, 3);
  assert.ok(Object.values(db.store).some((v: any) => v && v.sku === 'NEW-4'));
});

test('the form checks apply to the row as it would be written (file over the stored row)', async () => {
  const db = fakeTxDb(START());
  await assert.rejects(masterImport('m@x.com', X([['SKU', 'Zip'], ['RTC-6060', 'yes']]), deps(db)), /row 2 \(RTC-6060\): Zip size \(chain length\) is required when zip is Yes\./);
  await assert.rejects(masterImport('m@x.com', X([['SKU', 'ASIN'], ['RTC-6060', 'abc']]), deps(db)), /row 2 \(RTC-6060\): ASIN "abc" is not an ASIN/);
  await assert.rejects(masterImport('m@x.com', X([HEAD.concat(['Valuation price']), GOOD.concat(['-5'])]), deps(db)), /not negative/);
  await assert.rejects(masterImport('m@x.com', X([['SKU', 'Packing type'], ['RTC-6060', 'sack']]), deps(db)), /Polythene or Box/);
  // a column that is there and valid on an existing SKU is written
  await masterImport('m@x.com', X([['SKU', 'Zip', 'Zip size'], ['RTC-6060', 'yes', '18']]), deps(db));
  assert.equal(db.store['pt_masterDB/mdb_1'].isZip, true); assert.equal(db.store['pt_masterDB/mdb_1'].chainLength, 18); assert.equal(db.store['pt_masterDB/mdb_1'].zipQty, 1);
  assert.equal(db.store['pt_masterDB/mdb_1'].extra, 'keep me');
});

test('a SKU twice in the master is refused, not guessed', async () => {
  const db = fakeTxDb(START());
  await assert.rejects(masterImport('m@x.com', X([['SKU', 'Colour'], ['dup-1', 'Red']]), deps(db)), /row 2 \(DUP-1\): DUP-1 is in the master database 2 times/);
  assert.equal(db.writes(), 0);
});

test('all or nothing: a row changed by someone else stops the whole import', async () => {
  const db = fakeTxDb(START(), { casChanged: true });
  const before = JSON.stringify(db.store);
  await assert.rejects(masterImport('m@x.com', X([HEAD, GOOD, ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60']]), deps(db)), /was changed by someone else just now — nothing was saved/);
  assert.equal(JSON.stringify(db.store), before); assert.equal(db.commits(), 0);
});

test('a new SKU somebody else added while this waited for the lock is not added twice', async () => {
  const db = fakeTxDb(START()); let done = false;
  const late = { ...db, tx: (work: any, e: string) => db.tx((sql: any) => work({ query: async (t: string, p: any[]) => {
    if (!done && t.includes('advisory')) { done = true; db.store['pt_masterDB/mdb_other'] = { sku: 'RTC-9090', color: 'Theirs' }; } return sql.query(t, p); } }), e) };
  await assert.rejects(masterImport('m@x.com', X([HEAD, GOOD, ['RTC-6060', 'Tablecloth', 'Square', 'Navy', '60x60']]), deps(late)), /Row 2 \(RTC-9090\) was added by someone else just now — nothing was saved/);
  assert.equal(db.writes(), 0); assert.equal(db.store['pt_masterDB/mdb_1'].color, 'Blue');
  assert.equal(Object.values(db.store).filter((v: any) => v && v.sku === 'RTC-9090').length, 1);
});

test('a row that already says exactly this is not written', async () => {
  const db = fakeTxDb(START());
  const first = await masterImport('m@x.com', X([['SKU', 'Colour'], ['RTC-6060', 'Navy']]), deps(db));
  assert.equal(first.updated, 1);
  const w = db.writes();
  const second = await masterImport('m@x.com', X([['SKU', 'Colour'], ['RTC-6060', 'Navy']], { requestId: 'req-99999999' }), deps(db));
  assert.equal(second.updated, 0); assert.equal(second.unchanged, 1); assert.equal(db.writes(), w);
});
