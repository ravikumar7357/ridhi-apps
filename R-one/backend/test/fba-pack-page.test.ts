import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fbaPlan, boxesChanged } from '../src/erp/fba-pack-page.ts';
import { FBL_PATH } from '../src/erp/actions/fba-lists.ts';
import { JobWorkPage } from '../src/erp/job-work-page.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const LIST = { id: 'L1', account: 'Ridhi FBA', status: 'open', lines: { A: { sku: 'SKU-A', qty: 10, packed: 0 }, B: { sku: 'SKU-B', qty: 4, packed: 0 } } };
const run = <T>(db: any, f: (sql: any) => Promise<T>) => db.tx(f, 'x@x.com') as Promise<T>;

test('fbaPlan: the open list\'s account and lines; null when it is not open, missing, or the id is not valid', async () => {
  const db = fakeTxDb({ [FBL_PATH + '/L1']: LIST, [FBL_PATH + '/L2']: { ...LIST, id: 'L2', status: 'shipped' } });
  await run(db, async sql => {
    assert.deepEqual(await fbaPlan(sql, 'L1'), { account: 'Ridhi FBA', lines: [{ sku: 'SKU-A', qty: 10 }, { sku: 'SKU-B', qty: 4 }] });
    assert.equal(await fbaPlan(sql, 'L2'), null);
    assert.equal(await fbaPlan(sql, 'NOPE'), null);
    assert.equal(await fbaPlan(sql, 'a/b'), null);
  });
  assert.equal(db.writes(), 0);
});

const PACKED = { ...LIST, status: 'packed', lines: { A: { sku: 'SKU-A', qty: 10, packed: 6 }, B: { sku: 'SKU-B', qty: 4, packed: 4 } } };
test('boxesChanged: a finished list whose boxes no longer hold what it says is packed goes back to open, with nothing packed', async () => {
  for (const totals of [{ 'SKU-A': 5, 'SKU-B': 4 }, {}, { 'SKU-A': 6, 'SKU-B': 4, 'SKU-Z': 1 }] as Record<string, number>[]) {
    const db = fakeTxDb({ [FBL_PATH + '/L1']: PACKED });
    await run(db, sql => boxesChanged(sql, 'L1', totals));
    const l = db.store[FBL_PATH + '/L1'];
    assert.deepEqual([l.status, l.lines.A.packed, l.lines.B.packed, l.lines.A.qty, l.account], ['open', 0, 0, 10, 'Ridhi FBA']);
  }
});

test('boxesChanged leaves alone: an open list, one that is gone, and one the boxes still agree with', async () => {
  const db = fakeTxDb({ [FBL_PATH + '/L1']: LIST, [FBL_PATH + '/L2']: { ...PACKED, id: 'L2' } });
  await run(db, sql => boxesChanged(sql, 'L1', { 'SKU-A': 3 }));
  await run(db, sql => boxesChanged(sql, 'L2', { 'sku-a': 6, 'SKU-B': 4 }));
  await run(db, sql => boxesChanged(sql, 'L9', { 'SKU-A': 1 }));
  assert.equal(db.writes(), 0);
});

test('boxesChanged: a list being shipped this minute refuses; an old claim does not, and is dropped; a bad list number refuses', async () => {
  const claimed = (agoMs: number) => ({ ...PACKED, status: 'shipping', claimBy: 'asha@x.com', claimAt: new Date(Date.now() - agoMs).toISOString() });
  const db = fakeTxDb({ [FBL_PATH + '/L1']: claimed(60_000), [FBL_PATH + '/L2']: claimed(6 * 60_000) });
  await assert.rejects(run(db, sql => boxesChanged(sql, 'L1', {})), /asha is working on this list just now/);
  await assert.rejects(run(db, sql => boxesChanged(sql, '../x', {})), /not valid/);
  assert.equal(db.writes(), 0);
  await run(db, sql => boxesChanged(sql, 'L2', {}));
  const l = db.store[FBL_PATH + '/L2'];
  assert.deepEqual([l.status, 'claimBy' in l, 'claimAt' in l], ['open', false, false]);
});

const PAGE = resolve(import.meta.dirname, '../../../ERP/frontend/app/public/index.html');
const skip = existsSync(PAGE) ? false : 'the built page is not here';
const listings = (rows: string[]) => ({ at: '2026-12-09', list: rows.join('\n') });
const jw = (idx: unknown) => new JobWorkPage({
  cache: { refresh: async () => [] as string[], complete: true, data: {
    pt_orderBook: null, pt_masterDB: null, pt_masters: {}, pt_pressInventory: null, pt_cuttingFreezes: null, pt_shopProd: null, pt_qcChecks: null, pt_cuttingData: null,
    pt_baseData: null, pt_baseDone: null, pt_customSkus: null, pt_salesOrders: null, pt_ppc: null, pt_cutRequired: null, pt_storeAccept: {}, pt_amzListings: idx } as any },
  page: () => ({ path: PAGE }), now: () => Date.parse('2026-12-09T06:00:00Z') });

test('builtSkus: the page\'s fsBuiltSkus over the master database: cambric and sheeting SKUs of a known colour code; nothing for an empty master', { skip }, async () => {
  const row = (sku: string) => ({ sku, articleType: 'Bedsheet', subtype: 'Flat', color: 'Emerald Green', size: 'K' });
  const mk = (mdb: any) => new JobWorkPage({
    cache: { refresh: async () => [] as string[], complete: true, data: {
      pt_orderBook: null, pt_masterDB: mdb, pt_masters: {}, pt_pressInventory: null, pt_cuttingFreezes: null, pt_shopProd: null, pt_qcChecks: null, pt_cuttingData: null,
      pt_baseData: null, pt_baseDone: null, pt_customSkus: null, pt_salesOrders: null, pt_ppc: null, pt_cutRequired: null, pt_storeAccept: {}, pt_amzListings: null } as any },
    page: () => ({ path: PAGE }), now: () => Date.parse('2026-12-09T06:00:00Z') });
  const built = await mk({ a: row('RBP004-1'), b: row('CPC351-2') }).builtSkus();
  assert.ok(built.has('RBP004') && built.has('RBPSF004-V-62') && built.has('CPCF351') && built.has('CPCSF351-H-112'));
  assert.equal(built.has('RBP999'), false);
  assert.equal((await mk({}).builtSkus()).size, 0);
});

test('fbaHas: a SKU in the Amazon listings register (listed or inactive) is on FBA; others, and an unread register, are not', { skip }, async () => {
  const p = jw(listings(['SKU-A\tActive\tFBA\tB0AAA', 'SKU-B\tInactive\tFBA\tB0BBB'])), db = fakeTxDb({});
  await run(db, async sql => {
    assert.equal(await p.fbaHas(sql, 'sku-a'), true);
    assert.equal(await p.fbaHas(sql, 'SKU-B'), true);
    assert.equal(await p.fbaHas(sql, 'SKU-C'), false);
  });
  const none = jw(null);
  await run(db, async sql => { assert.equal(await none.fbaHas(sql, 'SKU-A'), false); });
});
