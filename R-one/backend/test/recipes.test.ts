import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipes, checkRecipes } from '../src/erp/actions/recipes.ts';
import { MDB_NO_EDIT } from '../src/erp/actions/master-database.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z');
const TREC = 'pt_masters/recipe/tablecloth|square|60x60';
const START = () => ({
  'pt_masterDB/mdb_1': { sku: 'A-1', articleType: 'Tablecloth', subtype: 'Square', color: 'Blue', size: '60x60', fabric: '', consumption: null, isZip: false, cuttingRequired: true },
  'pt_masterDB/mdb_2': { sku: 'A-2', articleType: 'Tablecloth', subtype: 'Square', color: 'Red', size: '60 X 60', fabric: 'Old Cloth', consumption: 2.7, isZip: true, chainLength: 18, zipQty: 1, cuttingRequired: true },
  'pt_masterDB/mdb_3': { sku: 'B-1', articleType: 'Cushion', subtype: 'Sq', size: '16x16', consumption: 1.2, isZip: false },
  'pt_masterDB/mdb_4': { sku: 'B-2', articleType: 'Cushion', subtype: 'Sq', size: '16x16', consumption: 1.2, isZip: false },
  'pt_masterDB/mdb_5': { sku: 'C-1', articleType: 'Runner', subtype: 'Plain', size: '10x10', consumption: 1.0 },
  'pt_masterDB/mdb_6': { sku: 'C-2', articleType: 'Runner', subtype: 'Plain', size: '10x10', consumption: 2.0 },
  [TREC]: { articleType: 'Tablecloth', subtype: 'Square', size: '60 X 60', fabric: 'Sheeting 82', consumption: '2.8', isZip: 'no', cuttingRequired: 'yes' },
  'pt_masters/fabricType/f1': { desc: 'Sheeting 82', active: true },
  'pt_masters/fabricType/f2': { desc: 'Poplin' },
  'pt_masters/fabricType/f3': { desc: 'Old', active: false },
});
const deps = (db: any, perms: any = { mdbEdit: true }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const X = (op: string, o: any = {}) => ({ requestId: 'req-12345678', op: op as any, ...o });
const TREC_IN = (o: any = {}) => ({ articleType: 'Tablecloth', subtype: 'Square', size: '60x60', ...o });

/** Somebody else's save is committed while this one waits for its locks (the `nth` lock statement). */
const meanwhile = (db: any, nth: number, act: (store: any) => void) => { let n = 0; return { ...db, tx: (work: any, e: string) => db.tx((sql: any) => work({ query: async (t: string, p: any[]) => {
  if (t.includes('advisory') && ++n === nth) act(db.store); return sql.query(t, p); } }), e) }; };

test('a repeat after somebody else changed the recipe writes nothing: upload, save and seed', async () => {
  const db = fakeTxDb(START()), CUSH = { articleType: 'Cushion', subtype: 'Sq', size: '16x16' }, KEY = 'pt_masters/recipe/cushion|sq|16x16';
  const up = X('upload', { requestId: 'req-upload-1', entries: [{ ...CUSH, row: 2, vals: { fabric: 'Poplin' } }, { ...TREC_IN(), row: 3, vals: { fabric: 'Poplin' } }] });
  await recipes('m@x.com', up, deps(db));
  const one = X('save', { requestId: 'req-save-001', rec: { ...CUSH, fabric: 'Sheeting 82' } }), two = X('save', { requestId: 'req-save-002', rec: { ...CUSH, consumption: '3' } });
  await recipes('n@x.com', one, deps(db));
  assert.equal(db.store[KEY].fabric, 'Sheeting 82');
  let w = db.writes();
  assert.equal((await recipes('m@x.com', up, deps(db))).repeat, true); assert.equal(db.writes(), w); assert.equal(db.store[KEY].fabric, 'Sheeting 82');
  await recipes('m@x.com', two, deps(db)); w = db.writes();
  assert.equal((await recipes('n@x.com', one, deps(db))).repeat, true); assert.equal(db.writes(), w); assert.equal(db.store[KEY].consumption, '3');
  for (let i = 0; i < 20; i++) await recipes('m@x.com', X('save', { requestId: 'req-many-' + i, rec: { ...CUSH, consumption: '3' } }), deps(db));
  assert.equal(db.store[KEY].reqKey.split(',').length, 10);                  // the last ten, it does not grow for ever
  const sd = fakeTxDb(START()), seed = X('seed', { requestId: 'req-seed-001' });
  await recipes('m@x.com', seed, deps(sd)); delete sd.store[KEY].consumption; w = sd.writes();      // somebody emptied it on purpose
  assert.equal((await recipes('m@x.com', seed, deps(sd))).repeat, true); assert.equal(sd.writes(), w);
});

test('a value typed on the SKU while this waited is kept; a SKU that went meanwhile is not written', async () => {
  const rec = TREC_IN({ fabric: 'Poplin', isZip: 'no', cuttingRequired: 'yes' });
  const db = fakeTxDb(START());
  const r = await recipes('m@x.com', X('save', { rec }), deps(meanwhile(db, 2, st => { st['pt_masterDB/mdb_1'].fabric = 'Typed Cloth'; })));
  assert.equal(db.store['pt_masterDB/mdb_1/fabric'], undefined); assert.equal(db.store['pt_masterDB/mdb_1'].fabric, 'Typed Cloth'); assert.equal(r.filled.fields, 0);
  const gone = fakeTxDb(START());
  await recipes('m@x.com', X('save', { rec }), deps(meanwhile(gone, 2, st => { delete st['pt_masterDB/mdb_1']; })));
  assert.ok(!Object.keys(gone.store).some(k => k.startsWith('pt_masterDB/mdb_1')));
  const ap = fakeTxDb(START());
  await recipes('m@x.com', X('apply', { blanksOnly: true }), deps(meanwhile(ap, 2, st => { st['pt_masterDB/mdb_1'].fabric = 'Typed Cloth'; })));
  assert.equal(ap.store['pt_masterDB/mdb_1/fabric'], undefined); assert.equal(ap.store['pt_masterDB/mdb_1/consumption'], 2.8);
  // many SKUs are read again in one go, not one by one
  const many = fakeTxDb({ ...START(), ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['pt_masterDB/n' + i, { sku: 'N-' + i, articleType: 'Tablecloth', subtype: 'Square', size: '60x60', fabric: '' }])) });
  await recipes('m@x.com', X('apply', { blanksOnly: true }), deps(meanwhile(many, 2, st => { st['pt_masterDB/n7'].fabric = 'Typed Cloth'; })));
  assert.equal(many.store['pt_masterDB/n7/fabric'], undefined); assert.equal(many.store['pt_masterDB/n8/fabric'], 'Sheeting 82');
});

test('two fabrics that differ only in their spaces: the form keeps the one picked, a sheet takes the first of the sorted list, as the page', async () => {
  const db = fakeTxDb({ ...START(), 'pt_masters/fabricType/f4': { desc: 'RFD 40x40 62' }, 'pt_masters/fabricType/f5': { desc: 'RFD 40 X 40 62' } });
  await recipes('m@x.com', X('save', { rec: TREC_IN({ fabric: 'RFD 40 X 40 62' }) }), deps(db));
  assert.equal(db.store[TREC].fabric, 'RFD 40 X 40 62');
  await recipes('m@x.com', X('save', { requestId: 'req-22222222', rec: TREC_IN({ fabric: 'RFD 40x40 62' }) }), deps(db));
  assert.equal(db.store[TREC].fabric, 'RFD 40x40 62');
  await recipes('m@x.com', X('upload', { requestId: 'req-33333333', entries: [{ articleType: 'Cushion', subtype: 'Sq', size: '16x16', row: 2, vals: { fabric: 'RFD 40x40 62' } }] }), deps(db));
  const first = ['RFD 40x40 62', 'RFD 40 X 40 62'].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
  assert.equal(db.store['pt_masters/recipe/cushion|sq|16x16'].fabric, first);
});

test('input words and rights', async () => {
  assert.match(checkRecipes({ requestId: 'short', op: 'save' }), /no id/);
  assert.match(checkRecipes(X('zap')), /save a recipe, seed/);
  assert.match(checkRecipes(X('save')), /recipe is missing/);
  assert.match(checkRecipes(X('upload', { entries: [] })), /no rows/);
  const db = fakeTxDb(START());
  for (const p of [null, {}, { vendor: true, admin: true }, { prodEdit: true }]) await assert.rejects(recipes('m@x.com', X('seed'), deps(db, p)), new RegExp(MDB_NO_EDIT.slice(0, 30)));
  assert.equal(db.writes(), 0);
  await assert.rejects(recipes('m@x.com', X('save', { rec: { articleType: ' ', fabric: 'Poplin' } }), deps(db)), /needs an article, a subtype and a size/);
});

test('save, as the page saves it: a combination without a size is a combination; the recipe is written new; other numbers stay as typed', async () => {
  const db = fakeTxDb({ ...START(), 'pt_masterDB/mdb_7': { sku: 'D-1', articleType: 'Apron', subtype: '', size: '' },
    'pt_masters/recipe/apron||': { articleType: 'Apron', subtype: '', size: '', fabric: 'Odd  cloth', zipQty: '1', seededBy: 'old@x.com', seededAt: 'old', uploadedBy: 'old@x.com' } });
  const r = await recipes('m@x.com', X('save', { rec: { articleType: 'Apron', subtype: '', size: '', fabric: 'Odd  cloth', consumption: '1.005', chainLength: '20.50', isZip: 'YES' } }), deps(db));
  assert.equal(r.key, 'apron||');
  const rec = db.store['pt_masters/recipe/apron||'];
  assert.equal(rec.fabric, 'Odd  cloth');                       // the spelling it already had, though the master does not know it
  assert.equal(rec.chainLength, '20.50'); assert.equal(rec.isZip, 'yes');
  for (const f of ['zipQty', 'seededBy', 'seededAt', 'uploadedBy']) assert.ok(!(f in rec), f);
});

test('save: every box checked, metres to 2 places, blanks of the SKUs filled, a repeat writes nothing', async () => {
  const db = fakeTxDb(START());
  const bad = (o: any, re: RegExp) => assert.rejects(recipes('m@x.com', X('save', { rec: TREC_IN(o) }), deps(db)), re);
  await bad({ fabric: 'Nope' }, /not in the Fabric Type master/);
  await bad({ consumption: '-1' }, /must not be negative/);
  await bad({ consumption: 'lots' }, /must be a number/);
  await bad({ packType: 'sack' }, /Polythene or Box/);
  await bad({ isZip: 'maybe' }, /must be yes or no/);
  assert.equal(db.writes(), 0);
  const r = await recipes('m@x.com', X('save', { rec: TREC_IN({ fabric: 'poplin', consumption: '2.456', isZip: 'no', cuttingRequired: 'yes', packType: 'box', packOf: '' }) }), deps(db));
  assert.equal(r.key, 'tablecloth|square|60x60'); assert.deepEqual(r.filled, { skus: 2, fields: 4 });   // A-1 fabric + consumption + packType, A-2 packType
  const rec = db.store[TREC];                                   // the path it already had, not a second copy
  assert.equal(rec.fabric, 'Poplin'); assert.equal(rec.consumption, '2.46'); assert.equal(rec.packType, 'Box'); assert.equal(rec.editedBy, 'm@x.com'); assert.ok(!('packOf' in rec));
  assert.equal(db.store['pt_masterDB/mdb_1/fabric'], 'Poplin'); assert.equal(db.store['pt_masterDB/mdb_1/consumption'], 2.46);
  assert.equal(db.store['pt_masterDB/mdb_2/fabric'], undefined);   // a SKU that says something keeps it
  assert.equal(db.store['pt_masterDB/mdb_2/consumption'], undefined);
  const w = db.writes();
  assert.equal((await recipes('m@x.com', X('save', { rec: TREC_IN({ fabric: 'poplin' }) }), deps(db))).repeat, true); assert.equal(db.writes(), w);
});

test('seed: only where the SKUs agree, one write, a recipe that says something is kept, a repeat is fine', async () => {
  const db = fakeTxDb(START());
  const c0 = db.commits();
  const r = await recipes('m@x.com', X('seed'), deps(db));
  assert.equal(db.commits() - c0, 1); assert.ok(r.combos >= 3); assert.ok(r.skipped >= 1);
  const cush = db.store['pt_masters/recipe/cushion|sq|16x16'];
  assert.equal(cush.consumption, '1.2'); assert.equal(cush.isZip, 'no'); assert.equal(cush.seededBy, 'm@x.com');
  assert.ok(!('consumption' in db.store['pt_masters/recipe/runner|plain|10x10']));        // 1.0 against 2.0 is a question, not decided here
  assert.equal(db.store[TREC].fabric, 'Sheeting 82'); assert.equal(db.store[TREC].consumption, '2.8');
  const w = db.writes();
  assert.equal((await recipes('m@x.com', X('seed'), deps(db))).repeat, true); assert.equal(db.writes(), w);
  await assert.rejects(recipes('m@x.com', X('seed', { requestId: 'req-22222222' }), deps(db)), /nothing to seed/);
  const stale = fakeTxDb(START());
  await assert.rejects(recipes('m@x.com', X('seed', { expect: { combos: 99 } }), deps(stale)), /nothing was written/);
  assert.equal(stale.writes(), 0);
});

test('upload: plan worked out again, set and change apart, refused rows named, blanks filled after', async () => {
  const db = fakeTxDb(START());
  const entries = [
    { articleType: 'Cushion', subtype: 'Sq', size: '16 × 16', row: 2, vals: { consumption: '1.2345', fabric: 'poplin', isZip: 'maybe' } },
    { articleType: 'Tablecloth', subtype: 'Square', size: '60x60', row: 3, vals: { fabric: 'Poplin', consumption: '2.8', packType: 'Box', ruffleMeters: '' } },
    { articleType: 'Nothing', subtype: 'X', size: '1x1', row: 4, vals: { fabric: 'Poplin' } },
    { articleType: 'Cushion', subtype: 'Sq', size: '16x16', row: 5, vals: { fabric: 'Zzz' } },
  ];
  await assert.rejects(recipes('m@x.com', X('upload', { entries, expect: { set: 99 } }), deps(db)), /nothing was written/);
  assert.equal(db.writes(), 0);
  const r = await recipes('m@x.com', X('upload', { entries, expect: { set: 3, change: 1 } }), deps(db));
  assert.equal(r.set, 3); assert.equal(r.change, 1); assert.equal(r.combos, 2); assert.equal(r.skipped.length, 3);
  assert.match(r.skipped.map((x: any) => x.why).join('|'), /yes or no.*no SKU in the catalogue|no SKU in the catalogue.*yes or no/);
  const cush = db.store['pt_masters/recipe/cushion|sq|16x16'];
  assert.equal(cush.consumption, '1.2345'); assert.equal(cush.fabric, 'Poplin'); assert.equal(cush.uploadedBy, 'm@x.com'); assert.ok(!('isZip' in cush));
  assert.equal(db.store[TREC].fabric, 'Poplin'); assert.equal(db.store[TREC].packType, 'Box');
  assert.deepEqual(r.filled, { skus: 4, fields: 6 });
  assert.equal(db.store['pt_masterDB/mdb_3/fabric'], 'Poplin'); assert.equal(db.store['pt_masterDB/mdb_3/consumption'], undefined);   // 1.2 stays: Apply changes those
  assert.equal(db.store['pt_masterDB/mdb_2/packType'], 'Box');
  const w = db.writes();
  assert.equal((await recipes('m@x.com', X('upload', { entries }), deps(db))).repeat, true); assert.equal(db.writes(), w);
  const refused = fakeTxDb(START());
  await assert.rejects(recipes('m@x.com', X('upload', { entries: [entries[2]] }), deps(refused)), /Nothing written\. 1 row\(s\) refused: row 4/);
  assert.equal(refused.writes(), 0);
  const same = await recipes('m@x.com', X('upload', { requestId: 'req-33333333', entries: [{ articleType: 'Tablecloth', subtype: 'Square', size: '60x60', vals: { fabric: 'sheeting 82' } }] }), deps(fakeTxDb(START())));
  assert.equal(same.nothing, true);
});

test('upload: a number stays as typed, the SKU gets its metres at 2 places; "2.5 m" is 2.5, words and minus figures are refused', async () => {
  const db = fakeTxDb({ ...START(), 'pt_masterDB/mdb_8': { sku: 'E-1', articleType: 'Quilt', subtype: 'Q', size: '1x1', consumption: null } });
  const up = (id: string, vals: any) => recipes('m@x.com', X('upload', { requestId: id, entries: [{ articleType: 'Quilt', subtype: 'Q', size: '1x1', row: 2, vals }] }), deps(db));
  await assert.rejects(up('req-aaaaaaaa', { consumption: 'lots' }), /must be a number/);
  await assert.rejects(up('req-bbbbbbbb', { consumption: '-2' }), /must not be negative/);
  await up('req-cccccccc', { consumption: '2.456 m', standardFillingQty: '1.50' });
  const rec = db.store['pt_masters/recipe/quilt|q|1x1'];
  assert.equal(rec.consumption, '2.456 m'); assert.equal(rec.standardFillingQty, '1.50');
  assert.equal(db.store['pt_masterDB/mdb_8/consumption'], 2.46);
});

test('apply: a recipe that switches the zip on writes its size and count too; one that switches it off empties only what the plan names', async () => {
  const db = fakeTxDb({ 'pt_masterDB/a': { sku: 'Z-1', articleType: 'Case', subtype: 'S', size: '2x2', isZip: false, chainLength: null, zipQty: null, cuttingRequired: true },
    'pt_masterDB/b': { sku: 'Z-2', articleType: 'Case', subtype: 'S', size: '3x3', isZip: 'yes', chainLength: 18, zipQty: 1, cuttingRequired: true },
    'pt_masters/recipe/x': { articleType: 'Case', subtype: 'S', size: '2x2', isZip: 'yes', chainLength: '20', zipQty: '2' }, 'pt_masters/recipe/y': { articleType: 'Case', subtype: 'S', size: '3x3', isZip: 'no' } });
  await recipes('m@x.com', X('apply'), deps(db));
  assert.deepEqual(['isZip', 'chainLength', 'zipQty'].map(f => db.store['pt_masterDB/a/' + f]), ['yes', 20, 2]);
  assert.equal(db.store['pt_masterDB/b/isZip'], 'no'); assert.ok(!('pt_masterDB/b/chainLength' in db.store));
});

test('apply: blanks filled, values changed, yes/no stored as the page stores them, fill-only and expect, a repeat finds nothing', async () => {
  const db = fakeTxDb(START());
  const only = await recipes('m@x.com', X('apply', { blanksOnly: true, expect: { fill: 2 } }), deps(db));
  assert.deepEqual([only.fill, only.change], [2, 0]);
  assert.equal(db.store['pt_masterDB/mdb_1/fabric'], 'Sheeting 82'); assert.equal(db.store['pt_masterDB/mdb_1/consumption'], 2.8);
  assert.equal(db.store['pt_masterDB/mdb_2/fabric'], undefined);
  const w1 = db.writes();
  await assert.rejects(recipes('m@x.com', X('apply', { requestId: 'req-22222222', expect: { fill: 0, change: 1 } }), deps(db)), /nothing was written/);
  assert.equal(db.writes(), w1);
  const all = await recipes('m@x.com', X('apply', { requestId: 'req-33333333', expect: { fill: 0, change: 3 } }), deps(db));
  assert.deepEqual([all.fill, all.change, all.skus], [0, 3, 1]);
  assert.equal(db.store['pt_masterDB/mdb_2/fabric'], 'Sheeting 82'); assert.equal(db.store['pt_masterDB/mdb_2/consumption'], 2.8);
  assert.strictEqual(db.store['pt_masterDB/mdb_2/isZip'], 'no');            // the word, as the page writes it: read back as false (below: nothing left to do)
  assert.ok(db.writes() > w1);
  const w2 = db.writes();
  const again = await recipes('m@x.com', X('apply', { requestId: 'req-44444444' }), deps(db));
  assert.equal(again.nothing, true); assert.equal(db.writes(), w2);
  const keyed = fakeTxDb(START());
  const k = await recipes('m@x.com', X('apply', { keys: ['cushion|sq|16x16'] }), deps(keyed));
  assert.equal(k.nothing, true); assert.equal(keyed.writes(), 0);
});
