import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueCustomJobWork, checkCustomInput, custChannel, custPrefix } from '../src/erp/actions/job-work-custom.ts';
import { NO_SCREEN } from '../src/erp/actions/job-work.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-09T06:00:00Z');
const rid = 'req-12345678';
const base = (more: any = {}) => ({
  'pt_empList/e1': ['Karigar', 'Ramesh'],
  'pt_masterDB/m1': { sku: 'TC-A', articleType: 'Tablecloth', subtype: 'Round', color: 'Blue', size: '60 in' },
  ...more,
});
const deps = (db: any, perms: any = { tabs: ['pbase'] }, more: any = {}) => ({ tx: db.tx as any, perms: async () => perms, now: () => NOW, ...more });
const form = (o: any = {}) => ({ requestId: rid, empType: 'Karigar', empName: 'ramesh', custOrder: 'ETSY 1234', articleType: 'tablecloth', subtype: 'round', color: 'Green', size: '40*40 cm', pieces: 5, ...o });

test('input words', () => {
  assert.match(checkCustomInput(form({ custOrder: ' ' })), /Order ID/);
  assert.match(checkCustomInput(form({ color: '' })), /colour/);
  assert.match(checkCustomInput(form({ pieces: 2.5 })), /whole pieces/);
  assert.match(checkCustomInput(form({ pieces: 0 })), /more than 0/);
  assert.match(checkCustomInput(form({ date: '9-12-2026' })), /not a date/);
  assert.equal(checkCustomInput(form()), '');
  assert.equal(custChannel('etsy 99'), 'ETSY'); assert.equal(custChannel('SHP-12'), 'SHOPIFY'); assert.equal(custChannel('xyz'), '');
  assert.equal(custPrefix('Tablecloth'), 'TC'); assert.equal(custPrefix('Silk Scarf Big'), 'SSB');
});

test('who may issue', async () => {
  const db = fakeTxDb(base());
  for (const p of [null, {}, { tabs: ['hr'] }, { vendor: true, admin: true }]) await assert.rejects(issueCustomJobWork('e@x.com', form(), deps(db, p)), new RegExp(NO_SCREEN));
  await issueCustomJobWork('e@x.com', form(), deps(db, { admin: true }));
});

test('a new item: code minted, master spelling taken, issue and Custom SKUs record written together; a repeat is one entry', async () => {
  const db = fakeTxDb(base());
  const r = await issueCustomJobWork('e@x.com', form(), deps(db));
  assert.equal(r.sku, 'TC-CUST-261209-01'); assert.equal(r.newSku, true);
  const row = db.store['pt_baseData/' + r.id];
  assert.equal(row.articleType, 'Tablecloth'); assert.equal(row.articleSubtype, 'Round'); assert.equal(row.orderNo, ''); assert.equal(row.custOrder, 'ETSY 1234'); assert.equal(row.custChannel, 'ETSY');
  assert.equal(row.isCustom, true); assert.equal(row.pendingPieces, 5); assert.equal(row.empName, 'Ramesh'); assert.equal(row.addedBy, 'e@x.com');
  assert.equal(db.store['pt_customSkus/TC-CUST-261209-01'].source, 'Custom Order (Job Work)');
  const again = await issueCustomJobWork('e@x.com', form(), deps(db));
  assert.equal(again.repeat, true); assert.equal(db.writes(), 2);
});

test('the same item again reuses the code; a different item takes the next number', async () => {
  const db = fakeTxDb(base());
  const a = await issueCustomJobWork('e@x.com', form(), deps(db));
  const b = await issueCustomJobWork('e@x.com', form({ requestId: 'req-87654321', pieces: 9 }), deps(db));
  assert.equal(b.sku, a.sku); assert.equal(b.newSku, false);
  const c = await issueCustomJobWork('e@x.com', form({ requestId: 'req-11111111', color: 'Red' }), deps(db));
  assert.equal(c.sku, 'TC-CUST-261209-02');
  assert.ok(db.store['pt_customSkus/TC-CUST-261209-02']);
});

test('a master item is reused only with the lookups; a printer SKU is refused', async () => {
  const db = fakeTxDb(base());
  const f = form({ color: 'Blue', size: '60 in' });
  await assert.rejects(issueCustomJobWork('e@x.com', f, deps(db)), /master database cannot be read/);
  const skuOf = async () => ({ articleType: 'Tablecloth', subtype: 'Round', color: 'Blue', size: '60 in' });
  await assert.rejects(issueCustomJobWork('e@x.com', f, deps(db, undefined, { skuOf })), /printer check/);
  await assert.rejects(issueCustomJobWork('e@x.com', f, deps(db, undefined, { skuOf, printerSku: async () => true })), /comes from a printer/);
  const r = await issueCustomJobWork('e@x.com', f, deps(db, undefined, { skuOf, printerSku: async () => false }));
  assert.equal(r.sku, 'TC-A'); assert.equal(r.newSku, false); assert.equal(db.store['pt_customSkus/TC-A'], undefined);
});

test('employee on the list, date window, a big count, a twin within two minutes', async () => {
  const db = fakeTxDb(base());
  await assert.rejects(issueCustomJobWork('e@x.com', form({ empName: 'Nobody' }), deps(db)), /not on the Karigar list/);
  await assert.rejects(issueCustomJobWork('e@x.com', form({ date: '2026-12-10' }), deps(db)), /in the future/);
  await assert.rejects(issueCustomJobWork('e@x.com', form({ date: '2026-09-01' }), deps(db)), /60 days back/);
  await assert.rejects(issueCustomJobWork('e@x.com', form({ pieces: 2000 }), deps(db)), /bigOk/);
  assert.equal(db.writes(), 0);
  await issueCustomJobWork('e@x.com', form({ pieces: 2000, bigOk: true }), deps(db));
  const t = fakeTxDb(base());
  await issueCustomJobWork('e@x.com', form(), deps(t));
  await assert.rejects(issueCustomJobWork('e@x.com', form({ requestId: 'req-22222222' }), deps(t)), /SECOND, identical issue/);
  await issueCustomJobWork('e@x.com', form({ requestId: 'req-22222222', again: true }), deps(t));
});

const DRAFT = 'bd_1765260000000_ab12cd';
test('a code used by a completed entry is known: it is reused for the same item, and its number is not given out again', async () => {
  const done = { id: 'bd_old', sku: 'TC-CUST-261209-04', articleType: 'Tablecloth', articleSubtype: 'Round', color: 'Green', size: '40*40 cm' };
  const db = fakeTxDb(base({ 'pt_baseDone/2026-12-09/bd_old': done, 'pt_baseDone/_ver/2026-12-09': 5 }));
  const a = await issueCustomJobWork('e@x.com', form(), deps(db));
  assert.deepEqual([a.sku, a.newSku], ['TC-CUST-261209-04', false]);
  assert.ok(db.store['pt_customSkus/TC-CUST-261209-04']);          // the list lacked it, so it goes on the list, as the page does
  assert.equal((await issueCustomJobWork('e@x.com', form({ requestId: 'req-11111111', color: 'Red' }), deps(db))).sku, 'TC-CUST-261209-05');
});

test('the number is of the day it is entered; the issue keeps its own day and time, and an admin may go further back', async () => {
  const db = fakeTxDb(base()), r = await issueCustomJobWork('a@x.com', form({ date: '2026-09-01', time: '08:15', id: DRAFT }), deps(db, { admin: true }));
  assert.deepEqual([r.id, r.sku, r.row.issueDate], [DRAFT, 'TC-CUST-261209-01', '01/09/2026, 08:15']);
  assert.equal((await issueCustomJobWork('a@x.com', form({ requestId: 'req-99999999', id: DRAFT }), deps(db, { admin: true }))).repeat, true);
  await assert.rejects(issueCustomJobWork('a@x.com', form({ requestId: 'req-99999999', id: DRAFT, pieces: 7 }), deps(db, { admin: true })), /Another entry/);
  assert.equal(db.writes(), 2);
});

test('a SKU typed by hand is taken as it is; an unknown one goes on the list; cut or not by the page\'s rule', async () => {
  const db = fakeTxDb(base());
  const a = await issueCustomJobWork('e@x.com', form({ sku: 'my-one 1' }), deps(db));
  assert.deepEqual([a.sku, db.store['pt_customSkus/MY-ONE 1'].cuttingRequired], ['MY-ONE 1', false]);       // a plain tablecloth is printed as a cut piece
  await issueCustomJobWork('e@x.com', form({ requestId: 'req-11111111', sku: 'my-one 2', articleType: 'Quilt', subtype: 'Plain' }), deps(db));
  assert.equal(db.store['pt_customSkus/MY-ONE 2'].cuttingRequired, true);
  const n = Object.keys(db.store).filter(k => k.startsWith('pt_customSkus/')).length;
  await issueCustomJobWork('e@x.com', form({ requestId: 'req-22222222', sku: 'MY-ONE 1', pieces: 6 }), deps(db));
  assert.equal(Object.keys(db.store).filter(k => k.startsWith('pt_customSkus/')).length, n);
  await assert.rejects(issueCustomJobWork('e@x.com', form({ sku: 'a/b' }), deps(db)), /cannot be saved/);
  await assert.rejects(issueCustomJobWork('e@x.com', form({ requestId: 'req-33333333', sku: 'PRN-1' }), deps(db, undefined, { printerSku: async () => true })), /comes from a printer/);
});

test('the next number: codes left on a cutting or press entry alone are taken, as on the page', async () => {
  const db = fakeTxDb(base({ 'pt_cuttingData/c1': { sku: 'TC-CUST-261209-01' }, 'pt_pressInventory/p1': { sku: 'tc-cust-261209-03' }, 'pt_pressInventory/p2': { sku: 'QT-CUST-261209-09' } }));
  assert.equal((await issueCustomJobWork('e@x.com', form(), deps(db))).sku, 'TC-CUST-261209-04');
});

test('an item known only from the Custom SKUs list gets a new code, as on the page, but never a number the list has', async () => {
  const item = { articleType: 'Tablecloth', subtype: 'Round', color: 'Green', size: '40*40 cm' };
  const a = fakeTxDb(base({ 'pt_customSkus/B2B-7': { sku: 'B2B-7', ...item } })), r = await issueCustomJobWork('e@x.com', form(), deps(a));
  assert.deepEqual([r.sku, r.newSku, a.store['pt_customSkus/B2B-7'].sku], ['TC-CUST-261209-01', true, 'B2B-7']);
  const b = fakeTxDb(base({ 'pt_customSkus/TC-CUST-261209-01': { sku: 'TC-CUST-261209-01', ...item, color: 'Red' } }));
  assert.equal((await issueCustomJobWork('e@x.com', form(), deps(b))).sku, 'TC-CUST-261209-02');
  assert.equal(b.store['pt_customSkus/TC-CUST-261209-01'].color, 'Red');
});

test('a name with a space after it on the employee list: written as the list spells it, and a twin is still found', async () => {
  const db = fakeTxDb({ ...base(), 'pt_empList/e1': ['Karigar', 'Ramesh '] });
  assert.equal((await issueCustomJobWork('e@x.com', form(), deps(db))).row.empName, 'Ramesh ');
  const [k] = Object.keys(db.store).filter(x => x.startsWith('pt_baseData/')); db.store[k].empName = 'Ramesh';      // saved before the space came onto the list
  await assert.rejects(issueCustomJobWork('e@x.com', form({ requestId: 'req-22222222' }), deps(db)), /SECOND, identical issue/);
});

test('a zip item: the zipper\'s own lock is taken before its shelf is read', async () => {
  const db = fakeTxDb(base()), seen: string[] = [];
  const tx = (work: any, email: string) => db.tx((sql: any) => work({ query: async (t: string, p: any[]) => { if (t.includes('advisory')) seen.push(p[0]); return sql.query(t, p); } }), email);
  const skuOf = async () => ({ articleType: 'Tablecloth', subtype: 'Round', isZip: true, chainLength: ' z30 ' }), materials = async () => { seen.push('shelf'); return { writes: [] }; };
  await issueCustomJobWork('e@x.com', form({ sku: 'ZIP-1' }), deps(db, undefined, { tx, skuOf, materials }));
  assert.deepEqual(seen, ['jw-custom-sku', 'acc-item:Z30', 'shelf']);
});

test('a ruffle item needs the material check; with it the lines go in the same save', async () => {
  const db = fakeTxDb(base());
  const f = form({ subtype: 'Ruffle Round', articleType: 'Tablecloth' });
  await assert.rejects(issueCustomJobWork('e@x.com', f, deps(db)), /ruffle stock cannot be checked/);
  const materials = async () => ({ writes: [{ p: 'pt_ruffleLedger/x1', v: { m: 3 } }], note: 'ruffle posted' });
  const r = await issueCustomJobWork('e@x.com', f, deps(db, undefined, { materials }));
  assert.equal(r.note, 'ruffle posted'); assert.deepEqual(db.store['pt_ruffleLedger/x1'], { m: 3 });
  const bad = fakeTxDb(base());
  await assert.rejects(issueCustomJobWork('e@x.com', f, deps(bad, undefined, { materials: async () => ({ error: 'not enough ruffle fabric', writes: [] }) })), /not enough ruffle fabric/);
  assert.equal(bad.writes(), 0);
});
