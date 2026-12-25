/* WHICH ORDER SCRAPPED PIECES GO ON (25 Dec), for qc-alteration and qc-dept-back: the server runs the page's own qcScrapOrderOf
 * (job-work-page.ts). The other QC tests give the actions a fixed order; here the real choice is made over several orders. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { JobWorkPage } from '../src/erp/job-work-page.ts';
import { qcAlteration } from '../src/erp/actions/qc-alteration.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const PAGE = resolve(import.meta.dirname, '../../../ERP/frontend/app/public/index.html'), NOW = Date.parse('2026-12-09T06:00:00Z');
const skip = existsSync(PAGE) ? false : 'the built page is not here';
const SKU = 'TESTSKU1', order = (orderNo: string, orderDate: string) => ({ orderNo, sku: SKU, qty: 10, orderDate });
const press = (orderNo: string, pieces: number) => ({ id: 'pp_' + orderNo, sku: SKU, orderNo, pieces, entryDate: '05/12/2026, 10:00' });
/** the orders of one SKU; `made`: { order: pieces pressed } */
const page = (made: Record<string, number>) => new JobWorkPage({ page: () => ({ path: PAGE }), now: () => NOW, cache: { refresh: async () => [] as string[], complete: true, data: {
  pt_orderBook: { a: order('ORD-OLD', '2026-11-01'), c: order('ORD-NEW', '2026-12-03'), b: order('ORD-MID', '2026-11-20') },
  pt_masterDB: { m: { sku: SKU, articleType: 'Quilt', subtype: 'AC', color: 'Red', size: 'Queen', cuttingRequired: true } },
  pt_pressInventory: Object.fromEntries(Object.entries(made).map(([no, n]) => ['pp_' + no, press(no, n)])),
  pt_masters: {}, pt_cuttingFreezes: null, pt_shopProd: null, pt_qcChecks: null, pt_cuttingData: null, pt_baseData: null, pt_baseDone: null, pt_customSkus: null, pt_salesOrders: null, pt_ppc: null,
  pt_cutRequired: null, pt_storeAccept: {} } } as any });

test('the oldest order still owing pieces; a finished one is passed over; none when all are made', { skip }, async () => {
  const sql: any = null;
  assert.equal(await page({}).scrapOrderOf(sql, SKU), 'ORD-OLD');
  assert.equal(await page({ 'ORD-OLD': 9 }).scrapOrderOf(sql, SKU), 'ORD-OLD');
  assert.equal(await page({ 'ORD-OLD': 10 }).scrapOrderOf(sql, SKU), 'ORD-MID');
  assert.equal(await page({ 'ORD-OLD': 10, 'ORD-MID': 10, 'ORD-NEW': 10 }).scrapOrderOf(sql, SKU), '');
});

test('pieces still wrong after alteration are scrapped on that order', { skip }, async () => {
  const db = fakeTxDb({ 'pt_qcIssuance/qci_1': { id: 'qci_1', sku: SKU, employee: 'Asha Rao', pieces: 3 } });
  const r = await qcAlteration('lead@x.com', { requestId: 'req-12345678', op: 'receive', issuanceId: 'qci_1', receivedBy: 'Binu', received: 1, reworkedOk: 0, stillRejected: 1, rejWhy: 'Stain' },
    { tx: db.tx as any, perms: async () => ({ prodEdit: true }), now: () => NOW, scrapOrderOf: page({ 'ORD-OLD': 10 }).scrapOrderOf });
  assert.equal(r.scrappedOn, 'ORD-MID'); assert.equal(db.store['pt_qcChecks/qc_' + r.id].orderNo, 'ORD-MID');
});
