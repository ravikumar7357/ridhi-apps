/* The hourly MIS run, with Amazon and Shopify faked: every parser, the report ask → collect cycle, pacing, privacy. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { FakeDb, fakeFetch, json, env } from './mis-fakes.ts';
import { runMis, misInventory, misReports, misFees, misShopify } from '../src/mis/feeds.ts';
import { ordersBetween } from '../src/mis/shopify.ts';
import { brandConfig } from '../src/mis/config.ts';
import * as sp from '../src/mis/spapi.ts';
import * as sx from '../src/mis/shopextra.ts';
import { ptDay, ptMidnight, daysBetween } from '../src/mis/time.ts';

const NOW = Date.parse('2026-11-30T18:00:00Z');

const TRAFFIC = { salesAndTrafficByDate: [{ date: '2026-11-29', salesByDate: { unitsOrdered: 30, orderedProductSales: { amount: 900 } }, trafficByDate: { sessions: 300, pageViews: 450, buyBoxPercentage: 97.5, unitSessionPercentage: 10 } }],
  salesAndTrafficByAsin: [
    { parentAsin: 'P1', childAsin: 'A1', salesByAsin: { unitsOrdered: 20, orderedProductSales: { amount: 600 } }, trafficByAsin: { sessions: 200, pageViews: 300, buyBoxPercentage: 99, unitSessionPercentage: 10 } },
    { parentAsin: 'P2', childAsin: 'A2', salesByAsin: { unitsOrdered: 10, orderedProductSales: { amount: 300 } }, trafficByAsin: { sessions: 100, pageViews: 150, buyBoxPercentage: 95, unitSessionPercentage: 10 } }] };
const RETURNS = 'return-date\torder-id\tsku\tasin\tfnsku\tproduct-name\tquantity\tfulfillment-center-id\tdetailed-disposition\treason\tstatus\tlicense-plate-number\tcustomer-comments\n' +
  '2026-11-28T10:00:00+00:00\t111-SECRET-ORDER\tSKU1\tA1\tX\tQueen sheet set\t2\tFC1\tSELLABLE\tNOT_AS_DESCRIBED\tUnit returned\tLPN\tI hated the colour, my name is Jane\n' +
  '2026-11-29T10:00:00+00:00\t112-SECRET-ORDER\tSKU2\tA2\tY\tPillow pair\t1\tFC1\tDAMAGED\tDEFECTIVE\tUnit returned\tLPN\t\n';
const HEALTH = { performanceMetrics: [{ accountHealthRating: { ahrScore: 230, ahrStatus: 'GOOD' }, orderDefectRate: { afn: { rate: 0.003 } }, lateShipmentRate: { rate: 0.011 },
  preFulfillmentCancellationRate: { rate: 0.004 }, listingPolicyViolations: { defectsCount: 2 } }] };
const AGED = 'sku\tasin\tproduct-name\tavailable\tinv-age-0-to-90-days\tinv-age-91-to-180-days\tinv-age-181-to-270-days\tinv-age-271-to-365-days\tinv-age-365-plus-days\testimated-storage-cost-next-month\tdays-of-supply\n' +
  'SKU1\tA1\tQueen sheet set\t100\t60\t20\t10\t5\t5\t12.5\t40\n';
const STRANDED = 'sku\tasin\tproduct-name\tstatus-primary\tfulfillable-qty\tunfulfillable-qty\tyour-price\nSKU9\tA9\tOld quilt\tNo listing\t4\t1\t20\n';

function routes(opts: { reportsReady?: boolean; noReadReports?: boolean } = {}) {
  return [
    (u: URL) => u.hostname === 'api.amazon.com' ? json({ access_token: 'tok', expires_in: 3600 }) : null,
    (u: URL) => u.pathname === '/fba/inventory/v1/summaries' ? json({ payload: { inventorySummaries: [
      { sellerSku: 'SKU1', asin: 'A1', productName: 'Queen sheet set', totalQuantity: 130, inventoryDetails: { fulfillableQuantity: 100, inboundWorkingQuantity: 10, inboundShippedQuantity: 5, inboundReceivingQuantity: 5, reservedQuantity: { totalReservedQuantity: 8 }, unfulfillableQuantity: { totalUnfulfillableQuantity: 2 } } }] } }) : null,
    (u: URL, i: RequestInit) => u.pathname === '/reports/2021-06-30/reports' && i.method === 'POST' ? json({ reportId: 'R-' + JSON.parse(String(i.body)).reportType }) : null,
    (u: URL) => u.pathname.startsWith('/reports/2021-06-30/reports/') ? json({ processingStatus: opts.reportsReady ? 'DONE' : 'IN_PROGRESS', reportDocumentId: 'D-' + u.pathname.split('/').pop() }) : null,
    (u: URL) => u.pathname.startsWith('/reports/2021-06-30/documents/') ? json({ url: 'https://dl.example/' + u.pathname.split('/').pop(), compressionAlgorithm: 'GZIP' }) : null,
    (u: URL) => {
      if (u.hostname !== 'dl.example') return null;
      const t = u.pathname.includes('SALES_AND_TRAFFIC') ? JSON.stringify(TRAFFIC) : u.pathname.includes('RETURNS') ? RETURNS : u.pathname.includes('PERFORMANCE') ? JSON.stringify(HEALTH)
        : u.pathname.includes('PLANNING') ? AGED : STRANDED;
      return new Response(gzipSync(Buffer.from(t)), { status: 200 });
    },
    (u: URL) => u.pathname === '/fba/inbound/v0/shipments' ? json({ payload: { ShipmentData: [{ ShipmentId: 'FBA1', ShipmentName: 'Nov restock', ShipmentStatus: 'IN_TRANSIT', DestinationFulfillmentCenterId: 'ONT8' }] } }) : null,
    (u: URL) => u.pathname === '/finances/v0/financialEvents' ? json({ payload: { FinancialEvents: {
      ShipmentEventList: [
        // one sale on the first day asked for, so the older 4-day chunks have something to keep
        { PostedDate: new Date(Date.parse(u.searchParams.get('PostedAfter') || '') + 12 * 3600000).toISOString(), ShipmentItemList: [{ ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: { CurrencyAmount: 10 } }] }] },
        { PostedDate: '2026-11-29T12:00:00Z', ShipmentItemList: [{ ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: { CurrencyAmount: 50 } }], ItemFeeList: [{ FeeType: 'FBAPerUnitFulfillmentFee', FeeAmount: { CurrencyAmount: -6.5 } }, { FeeType: 'Commission', FeeAmount: { CurrencyAmount: -7.5 } }] }] }],
      RefundEventList: [{ PostedDate: '2026-11-29T15:00:00Z', ShipmentItemAdjustmentList: [{ QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'Principal', ChargeAmount: { CurrencyAmount: -25 } }] }] }] } } }) : null,
    (u: URL) => u.pathname.startsWith('/catalog/2022-04-01/items/') ? json({ salesRanks: [{ classificationRanks: [{ rank: 1234, title: 'Sheet Sets' }] }], summaries: [{ itemName: 'Queen sheet set' }] }) : null,
    (u: URL, i: RequestInit) => {
      if (!u.pathname.endsWith('/graphql.json')) return null;
      const q = String(JSON.parse(String(i.body)).query);
      if (q.includes('shopifyqlQuery')) return opts.noReadReports ? json({ errors: [{ message: 'Access denied for shopifyqlQuery field. Required access: `read_reports`' }] })
        : json({ data: { shopifyqlQuery: { tableData: { columns: [{ name: 'day' }, { name: 'sessions' }, { name: 'conversion_rate' }], rows: [{ day: '2026-11-29', sessions: 500, conversion_rate: 0.032 }] }, parseErrors: [] } } });
      return json({ data: { orders: { pageInfo: { hasNextPage: false }, nodes: [
        { createdAt: '2026-11-29T18:00:00Z', test: false, displayFulfillmentStatus: 'FULFILLED', totalPriceSet: { shopMoney: { amount: '100' } }, customer: { createdAt: '2026-11-29T17:59:00Z', numberOfOrders: 1, email: 'never@kept.com' }, refunds: [] },
        { createdAt: '2026-11-29T19:00:00Z', test: false, displayFulfillmentStatus: 'UNFULFILLED', totalPriceSet: { shopMoney: { amount: '80' } }, customer: { createdAt: '2025-01-01T00:00:00Z', numberOfOrders: 5 },
          refunds: [{ createdAt: '2026-11-30T10:00:00Z', note: 'too small', refundLineItems: { nodes: [{ quantity: 1, subtotalSet: { shopMoney: { amount: '40' } }, lineItem: { title: 'Throw blanket', sku: 'T1' } }] } }] },
        { createdAt: '2026-11-25T10:00:00Z', test: false, displayFulfillmentStatus: 'UNFULFILLED', totalPriceSet: { shopMoney: { amount: '60' } }, customer: null, refunds: [] },
        { createdAt: '2026-11-29T10:00:00Z', test: true, displayFulfillmentStatus: 'UNFULFILLED', totalPriceSet: { shopMoney: { amount: '999' } }, customer: null, refunds: [] }] } } });
    },
    (u: URL) => u.pathname.endsWith('/checkouts.json') ? json({ checkouts: [{ created_at: '2026-11-29T20:00:00Z', total_price: '55.5', completed_at: null, email: 'never@kept.com' }, { created_at: '2026-11-29T21:00:00Z', total_price: '10', completed_at: '2026-11-29T21:05:00Z' }] }) : null,
  ];
}

test('first hour: inventory, inbound, fees and Shopify written; reports asked for, not yet collected', async () => {
  const db = new FakeDb(), f = fakeFetch(routes());
  try {
    const out = await runMis(db as any, env, NOW);
    const bad = out.filter(r => !r.ok);
    assert.deepEqual(bad.map(r => r.job + ':' + r.brand + ' ' + r.error), []);
    const inv = db.rows('mis_snapshot').find(r => r.kind === 'inventory' && r.brand === 'SP');
    assert.equal(inv.data.totals.fulfillable, 100);
    assert.equal(inv.data.totals.inbound, 20);
    const fees = db.rows('mis_snapshot').find(r => r.kind === 'fees' && r.day === '2026-11-29');
    assert.equal(fees.data.fees, 14);
    assert.equal(fees.data.refunds, 25);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'inbound').data.count, 1);
    // Shopify: test order left out, new vs returning, late order, refunds, checkouts, sessions
    const cust = db.rows('mis_snapshot').find(r => r.kind === 'shop_customers' && r.day === '2026-11-29');
    assert.deepEqual([cust.data.orders, cust.data.newC, cust.data.returning], [2, 1, 1]);
    const ful = db.rows('mis_snapshot').find(r => r.kind === 'shop_fulfil');
    assert.deepEqual([ful.data.waiting, ful.data.late], [2, 1]);
    const ref = db.rows('mis_snapshot').find(r => r.kind === 'shop_refunds');
    assert.equal(ref.data.products[0].name, 'Throw blanket');
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'shop_checkouts').data.count, 1);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'shop_sessions').data.conversion, 3.2);
    /* Reports: one ask per kind per brand, and the number is pinned deliberately. Amazon's createReport allows a
       burst of 15, so an added kind that quietly took this past six per brand would start losing reports in the
       worst hour — the failure would show up as a gap in a feed days later, not here. */
    assert.equal(f.calls.filter(c => c.url.endsWith('/reports/2021-06-30/reports') && c.method === 'POST').length, 12);
    assert.ok(12 / 2 <= 6, 'six report kinds per brand is the ceiling the burst limit allows');
    // nothing personal kept
    const all = JSON.stringify(db.rows('mis_snapshot'));
    assert.ok(!/never@kept|Jane|SECRET-ORDER/.test(all));
  } finally { f.restore(); }
});

test('next hour: reports collected and parsed; paced steps do not run again', async () => {
  const db = new FakeDb();
  let f = fakeFetch(routes());
  try { await runMis(db as any, env, NOW); } finally { f.restore(); }
  f = fakeFetch(routes({ reportsReady: true }));
  try {
    const out = await runMis(db as any, env, NOW + 3600000);
    assert.ok(out.every(r => r.ok), JSON.stringify(out.filter(r => !r.ok)));
    assert.ok(!out.some(r => r.job === 'mis_inbound'), 'six-hourly steps wait');
    assert.ok(out.some(r => r.job === 'mis_fees'), 'fees run hourly while the 31 days are still being filled in');
    assert.ok(db.rows('mis_snapshot').some(r => r.kind === 'fees' && r.day < '2026-11-20'), 'an older 4-day chunk of fees was read');
    const tr = db.rows('mis_snapshot').find(r => r.kind === 'traffic' && r.brand === 'SP');
    assert.equal(tr.day, '2026-11-27');                                       // 3 days back: Amazon's traffic is complete by then
    assert.deepEqual([tr.data.sessions, tr.data.buyBox, tr.data.conversion], [300, 97.5, 10]);
    const ret = db.rows('mis_snapshot').filter(r => r.kind === 'returns' && r.brand === 'SP');
    assert.equal(ret.length, 31);
    assert.equal(ret.find(r => r.day === '2026-11-28').data.reasons.NOT_AS_DESCRIBED, 2);
    const h = db.rows('mis_snapshot').find(r => r.kind === 'health');
    assert.deepEqual([h.data.ahrScore, h.data.orderDefectRate, h.data.policyIssues], [230, 0.003, 2]);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'aged').data.totals.a365, 5);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'stranded').data.units, 5);
    assert.deepEqual(db.state['mis_top_asins:SP'].top, ['A1', 'A2']);
    assert.ok(!/Jane|SECRET-ORDER/.test(JSON.stringify(db.rows('mis_snapshot'))));
  } finally { f.restore(); }
});

test('a Shopify token without read_reports: sessions say why, everything else still written', async () => {
  const db = new FakeDb(), f = fakeFetch(routes({ noReadReports: true }));
  try {
    const out = await runMis(db as any, env, NOW);
    const s = out.find(r => r.job === 'mis_shopify')!;
    assert.ok(s.ok);
    assert.match(String((s.details as any).sessions), /read_reports/);
    assert.ok(db.rows('mis_snapshot').some(r => r.kind === 'shop_customers'));
  } finally { f.restore(); }
});

test('Amazon refusing one report only fails that report', async () => {
  const db = new FakeDb(), base = routes();
  const f = fakeFetch([(u: URL, i: RequestInit) => u.pathname === '/reports/2021-06-30/reports' && i.method === 'POST' && String(i.body).includes('PERFORMANCE')
    ? json({ errors: [{ code: 'Unauthorized', message: 'Access to requested resource is denied.' }] }, 403) : null, ...base]);
  try {
    const out = await runMis(db as any, env, NOW);
    const r = out.find(x => x.job === 'mis_reports' && x.brand === 'SP')!;
    assert.ok(r.ok);
    assert.match(JSON.stringify(r.details), /health: .*403/);
  } finally { f.restore(); }
});

/* ---- which traffic day is asked for, and when it counts as done (NOW is 30 Nov: the window is 16 to 27 Nov) ---- */
const H = 3600000;
const SP = brandConfig(env, 'SP');

/** A db whose traffic days are all saved except these, and the fake that answers "which days are saved" from it. */
async function trafficDb(missing: string[]) {
  const db = new FakeDb();
  await db.upsert('mis_snapshot', daysBetween('2026-11-16', '2026-11-27').filter(d => !missing.includes(d))
    .map(day => ({ brand: 'SP', kind: 'traffic', day, data: {} })), 'brand,kind,day');
  const savedDays = (u: URL) => {
    if (u.pathname !== '/rest/v1/mis_snapshot') return null;
    const range = u.searchParams.getAll('day');
    const from = range.find(x => x.startsWith('gte.'))!.slice(4), to = range.find(x => x.startsWith('lte.'))!.slice(4);
    return json(db.rows('mis_snapshot').filter(r => 'eq.' + r.brand === u.searchParams.get('brand') && 'eq.' + r.kind === u.searchParams.get('kind')
      && r.day >= from && r.day <= to).map(r => ({ day: r.day })));
  };
  return { db, savedDays };
}
const isTrafficStatus = (u: URL) => u.pathname.startsWith('/reports/2021-06-30/reports/') && u.pathname.includes('SALES_AND_TRAFFIC');
const failTraffic = (u: URL) => isTrafficStatus(u) ? json({ processingStatus: 'FATAL' }) : null;
const isTrafficAsk = (c: { url: string; method: string; body?: string }) => c.method === 'POST' && c.url.endsWith('/reports/2021-06-30/reports') && !!c.body?.includes('SALES_AND_TRAFFIC');
const askedDays = (calls: { url: string; method: string; body?: string }[]) => calls.filter(isTrafficAsk).map(c => ptDay(Date.parse(JSON.parse(c.body!).dataStartTime)));

test('traffic: a report that failed leaves its day open; it is asked for again after 6 hours and done only once saved', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-27']);
  let f = fakeFetch([savedDays, failTraffic, ...routes()]);
  try {
    await misReports(db as any, SP, NOW);
    await misReports(db as any, SP, NOW + H);                                // collected: FATAL
    assert.ok(!db.state['mis_reports:SP'].traffic.doneFor, 'a failed day is not done');
    await misReports(db as any, SP, NOW + 2 * H);
    assert.deepEqual(askedDays(f.calls), ['2026-11-27'], 'not asked for every hour');
    await misReports(db as any, SP, NOW + 6 * H);
    assert.deepEqual(askedDays(f.calls), ['2026-11-27', '2026-11-27']);
  } finally { f.restore(); }
  f = fakeFetch([savedDays, ...routes({ reportsReady: true })]);
  try {
    await misReports(db as any, SP, NOW + 7 * H);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'traffic' && r.day === '2026-11-27').data.sessions, 300);
    assert.equal(db.state['mis_reports:SP'].traffic.doneFor, '2026-11-27');
    await misReports(db as any, SP, NOW + 8 * H);
    assert.deepEqual(askedDays(f.calls), [], 'every day saved: nothing to ask for');
  } finally { f.restore(); }
});

test('reports: one that could not be SAVED is kept, and the same report is saved the next hour', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-27']);
  const f = fakeFetch([savedDays, ...routes({ reportsReady: true })]);
  const asks = () => f.calls.filter(c => c.method === 'POST' && c.url.endsWith('/reports/2021-06-30/reports')).length;
  try {
    await misReports(db as any, SP, NOW);
    db.failUpsert = 'mis_snapshot';
    await misReports(db as any, SP, NOW + H).catch(() => 0);                 // every kind fails to save: the step says so
    db.failUpsert = null;
    assert.ok(!db.state['mis_reports:SP'].traffic.doneFor);
    assert.equal(asks(), 6);
    const x = await misReports(db as any, SP, NOW + 2 * H) as any;
    assert.equal(x.details.done.length, 6);
    assert.equal(asks(), 6, 'no new report was needed');
    assert.equal(db.state['mis_reports:SP'].traffic.doneFor, '2026-11-27');
  } finally { f.restore(); }
});

test('reports: one that cannot be collected for 3 hours is asked for again the next hour, not a day later', async () => {
  const db = new FakeDb();
  const down = (u: URL) => u.pathname.startsWith('/reports/2021-06-30/reports/') && u.pathname.includes('PERFORMANCE') ? json({ errors: [] }, 403) : null;
  const f = fakeFetch([down, ...routes({ reportsReady: true })]);
  const healthAsks = () => f.calls.filter(c => c.method === 'POST' && !!c.body?.includes('PERFORMANCE')).length;
  try {
    for (const [h, asks] of [[0, 1], [1, 1], [2, 1], [3, 1], [4, 2]]) { await misReports(db as any, SP, NOW + h * H); assert.equal(healthAsks(), asks, 'hour ' + h); }
  } finally { f.restore(); }
});

test('reports: a garbled answer while collecting keeps the report; an asking that failed is tried again after 6 hours', async () => {
  const db = new FakeDb();
  let garbled = false, refuse = true;
  const f = fakeFetch([(u: URL, i: RequestInit) => garbled && u.pathname.startsWith('/reports/2021-06-30/reports/') && u.pathname.includes('PERFORMANCE') ? new Response('<html>busy</html>', { status: 200 })
    : refuse && i.method === 'POST' && String(i.body).includes('PLANNING') ? json({ errors: [] }, 403) : null, ...routes({ reportsReady: true })]);
  const asks = (what: string) => f.calls.filter(c => c.method === 'POST' && !!c.body?.includes(what)).length;
  try {
    await misReports(db as any, SP, NOW);
    refuse = false; garbled = true;
    await misReports(db as any, SP, NOW + H);
    garbled = false;
    await misReports(db as any, SP, NOW + 2 * H);
    assert.ok(db.rows('mis_snapshot').some(r => r.kind === 'health')); assert.equal(asks('PERFORMANCE'), 1);
    for (const [h, n] of [[5, 1], [6, 2]]) { await misReports(db as any, SP, NOW + h * H); assert.equal(asks('PLANNING'), n, 'hour ' + h); }
  } finally { f.restore(); }
});

test('traffic: a day Amazon is only late with is never given up; after 5 reports it is asked for once a day', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-20']);
  const f = fakeFetch([savedDays, u => u.hostname === 'dl.example' && u.pathname.includes('SALES_AND_TRAFFIC') ? new Response(gzipSync(Buffer.from(JSON.stringify({ ...TRAFFIC, salesAndTrafficByAsin: [] })))) : null, ...routes({ reportsReady: true })]);
  const at: number[] = [];
  try {
    for (let h = 0; h < 78; h++) {
      const before = f.calls.length;
      const x = await misReports(db as any, SP, NOW + h * H) as any;
      if (askedDays(f.calls.slice(before)).includes('2026-11-20')) at.push(h);
      assert.equal(x.details.trafficGaveUp, undefined, 'hour ' + h);
    }
  } finally { f.restore(); }
  assert.equal(at.length, 7, at.join());
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= (i < 5 ? 6 : 24), at.join());
});

test('returns: a report collected days after it was asked for writes no zeros for the days it never read', async () => {
  const db = new FakeDb(), f = fakeFetch(routes({ reportsReady: true }));
  try {
    await misReports(db as any, SP, NOW);
    await misReports(db as any, SP, NOW + 48 * H);
    const days = db.rows('mis_snapshot').filter(r => r.kind === 'returns').map(r => r.day).sort();
    assert.deepEqual([days.length, days[0], days[30]], [31, '2026-10-31', '2026-11-30']);
  } finally { f.restore(); }
});

test('traffic: a day that always fails is given up after 5 reports and never holds back the other days', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-20', '2026-11-27']);
  const f = fakeFetch([savedDays, failTraffic, ...routes()]);
  const at: Record<string, number[]> = {};
  let last: any;
  try {
    for (let h = 0; h < 48; h++) {
      const before = f.calls.length;
      last = await misReports(db as any, SP, NOW + h * H);
      for (const d of askedDays(f.calls.slice(before))) (at[d] = at[d] || []).push(h);
    }
  } finally { f.restore(); }
  assert.equal(at['2026-11-20'][0], 0, 'the oldest missing day goes first');
  assert.equal(at['2026-11-27'][0], 2, 'the next one does not wait for it');
  assert.equal(at['2026-11-20'].length, 5);
  for (const hours of Object.values(at)) for (let i = 1; i < hours.length; i++) assert.ok(hours[i] - hours[i - 1] >= 6, hours.join());
  assert.ok(last.details.trafficGaveUp.includes('2026-11-20'), 'and the run says which day it gave up');
});

test('traffic: a report Amazon refuses to make waits its turn but uses up no try', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-27']);
  const f = fakeFetch([savedDays, (u: URL, i: RequestInit) => i.method === 'POST' && String(i.body).includes('SALES_AND_TRAFFIC') ? json({ errors: [] }, 403) : null, ...routes()]);
  try {
    await misReports(db as any, SP, NOW);
    await misReports(db as any, SP, NOW + H);
    assert.equal(askedDays(f.calls).length, 1);
    assert.equal(db.state['mis_reports:SP'].traffic.tries['2026-11-27'].n, 0);
  } finally { f.restore(); }
});

test('traffic: a report the OLD code asked for is still saved under the day it was asked for', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-26', '2026-11-27']);
  db.state['mis_reports:SP'] = { traffic: { pending: 'R-GET_SALES_AND_TRAFFIC_REPORT', askedMs: NOW - H, doneFor: '2026-11-26' } };
  const f = fakeFetch([savedDays, ...routes({ reportsReady: true })]);
  try {
    await misReports(db as any, SP, NOW);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'traffic' && r.day === '2026-11-26')?.data.sessions, 300);
    assert.ok(!db.rows('mis_snapshot').some(r => r.kind === 'traffic' && r.day >= '2026-11-27'));
    await misReports(db as any, SP, NOW + H);
    assert.deepEqual(askedDays(f.calls), ['2026-11-27'], 'saved days are not asked for again');
  } finally { f.restore(); }
});

test('traffic: an older day filled in late does not replace the current top ASINs', async () => {
  const { db, savedDays } = await trafficDb(['2026-11-20']);
  db.state['mis_reports:SP'] = { traffic: { doneFor: '2026-11-27' } };
  db.state['mis_top_asins:SP'] = { top: ['CURRENT'] };
  const f = fakeFetch([savedDays, ...routes({ reportsReady: true })]);
  try {
    await misReports(db as any, SP, NOW);
    await misReports(db as any, SP, NOW + H);
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'traffic' && r.day === '2026-11-20')?.data.sessions, 300);
    assert.deepEqual(db.state['mis_top_asins:SP'].top, ['CURRENT']);
    assert.equal(db.state['mis_reports:SP'].traffic.doneFor, '2026-11-27');
  } finally { f.restore(); }
});

/* ---- fees after an outage ---- */
const financeStarts = (calls: { url: string }[]) => calls.filter(c => c.url.includes('/finances/')).map(c => ptDay(Date.parse(new URL(c.url).searchParams.get('PostedAfter')!)));

test('fees: after an outage longer than 3 days the walk back starts again, 4 days a run, never past 31 days', async () => {
  const db = new FakeDb(), f = fakeFetch(routes());
  db.state['mis_fees_back:SP'] = { back: '2026-10-20' };                     // all filled in long ago
  db.state['mis_fees:SP:last'] = { last: NOW - 10 * 24 * H };                // last good run 20 Nov
  try {
    let runs = 0;
    do {
      const before = f.calls.length;
      await misFees(db as any, SP, NOW);
      db.state['mis_fees:SP:last'] = { last: NOW };                          // what runMis does after a good run
      assert.equal(financeStarts(f.calls.slice(before)).length, 2, 'the last 3 days and one older chunk');
      if (!runs) assert.equal(db.state['mis_fees_back:SP'].back, '2026-11-23');
    } while (db.state['mis_fees_back:SP'].back > '2026-10-30' && ++runs < 20);
    assert.ok(db.rows('mis_snapshot').some(r => r.kind === 'fees' && r.day === '2026-11-23'));
    assert.equal(financeStarts(f.calls).sort()[0], '2026-10-30');            // 31 days, no further
    const before = f.calls.length;
    await misFees(db as any, SP, NOW);
    assert.deepEqual(financeStarts(f.calls.slice(before)), ['2026-11-27'], 'filled in again: only the last 3 days');
  } finally { f.restore(); }
});

test('fees: a last good run inside the 3 days is no gap, and a chunk that could not be saved is not counted as read', async () => {
  const db = new FakeDb(), f = fakeFetch(routes());
  db.state['mis_fees_back:SP'] = { back: '2026-10-20' };
  db.state['mis_fees:SP:last'] = { last: ptMidnight('2026-11-27') + H };
  try {
    await misFees(db as any, SP, NOW);
    assert.deepEqual(financeStarts(f.calls), ['2026-11-27']);
    db.state['mis_fees_back:SP'] = { back: '2026-11-23' };
    db.failUpsert = 'mis_snapshot';
    await assert.rejects(() => misFees(db as any, SP, NOW), /boom/);
    assert.equal(db.state['mis_fees_back:SP'].back, '2026-11-23');
  } finally { f.restore(); }
});

/* ---- lists that come in pages: all of it, or an error and the old figures stay ---- */
const token = (u: URL) => u.hostname === 'api.amazon.com' ? json({ access_token: 'tok', expires_in: 3600 }) : null;
/** `pages` pages of `per` rows; the page token is the number of the next page. */
const paged = (path: string, key: string, pages: number, per: number, answer: (rows: any[], next: string | undefined) => object, row: (n: number) => object) => (u: URL) => {
  if (u.pathname !== path) return null;
  const p = Number(u.searchParams.get(key) || 1);
  return json(answer(Array.from({ length: per }, (_, i) => row((p - 1) * per + i)), p < pages ? String(p + 1) : undefined));
};
const stockPages = (pages: number) => paged('/fba/inventory/v1/summaries', 'nextToken', pages, 50, (rows, next) => ({ payload: { inventorySummaries: rows }, pagination: next ? { nextToken: next } : {} }),
  n => ({ sellerSku: 'S' + n, inventoryDetails: { fulfillableQuantity: 1 } }));

test('stock: every page is read (it was cut at 60 pages = 3,000 SKUs)', async () => {
  const db = new FakeDb(), f = fakeFetch([token, stockPages(67)]);
  try {
    await misInventory(db as any, SP, NOW);
    const d = db.rows('mis_snapshot')[0].data;
    assert.deepEqual([d.totals.skus, d.totals.fulfillable, d.skus.length], [3350, 3350, 3350]);
  } finally { f.restore(); }
});

test('stock: a list past the limit, a repeated page token or a page with no payload is refused, and the old figures stay', async () => {
  const path = '/fba/inventory/v1/summaries';
  const cases: [RegExp, (u: URL) => Response | null][] = [
    [/refusing a partial list/, stockPages(sp.MAX_INVENTORY_PAGES + 1)],
    [/looping list/, u => u.pathname === path ? json({ payload: { inventorySummaries: [] }, pagination: { nextToken: 'same' } }) : null],
    [/no payload/, u => u.pathname !== path ? null : u.searchParams.get('nextToken') ? json({}) : json({ payload: { inventorySummaries: [{ sellerSku: 'S1' }] }, pagination: { nextToken: '2' } })],
  ];
  for (const [why, route] of cases) {
    const db = new FakeDb(), f = fakeFetch([token, route]);
    await db.upsert('mis_snapshot', [{ brand: 'SP', kind: 'inventory', day: '2026-11-30', data: 'old' }], 'brand,kind,day');
    try { await assert.rejects(() => misInventory(db as any, SP, NOW), why); } finally { f.restore(); }
    assert.equal(db.rows('mis_snapshot')[0].data, 'old');
  }
});

test('inbound shipments: every page is read by its token (only the first 50 were counted), a repeated shipment once', async () => {
  const f = fakeFetch([token, paged('/fba/inbound/v0/shipments', 'NextToken', 4, 50, (rows, next) => ({ payload: { ShipmentData: rows, NextToken: next } }),
    n => ({ ShipmentId: 'FBA' + Math.min(n, 189), ShipmentStatus: n < 10 ? 'CHECKED_IN' : 'RECEIVING' }))]);
  try {
    const x = await sp.inboundShipments(SP.sales!);
    assert.deepEqual([x.count, x.shipments.length, x.byStatus], [190, 190, { CHECKED_IN: 10, RECEIVING: 180 }]);
    const types = f.calls.filter(c => c.url.includes('/inbound/')).map(c => new URL(c.url).searchParams.get('QueryType'));
    assert.deepEqual(types, ['SHIPMENT', 'NEXT_TOKEN', 'NEXT_TOKEN', 'NEXT_TOKEN']);
  } finally { f.restore(); }
});

test('fees: a busy week past 40 pages is read to its end; past the limit nothing is returned', async () => {
  const fin = (pages: number) => paged('/finances/v0/financialEvents', 'NextToken', pages, 1, (rows, next) => ({ payload: { FinancialEvents: { ShipmentEventList: rows }, NextToken: next } }), () => ({}));
  let f = fakeFetch([token, fin(55)]);
  try { assert.equal((await sp.financialEvents(SP.sales!, 'a', 'b')).length, 55); } finally { f.restore(); }
  f = fakeFetch([token, fin(sp.MAX_FINANCE_PAGES + 1)]);
  try { await assert.rejects(() => sp.financialEvents(SP.sales!, 'a', 'b'), /refusing a partial list/); } finally { f.restore(); }
});

test('Shopify: a field refused inside an answer says why; endless order and checkout lists are refused', async () => {
  const link = { link: '<https://x.myshopify.com/n?page_info=n>; rel="next"' };
  const f = fakeFetch([(u: URL, i: RequestInit) => !u.pathname.endsWith('/graphql.json') ? json({ checkouts: [], orders: [] }, 200, link)
    : String(i.body).includes('shopifyqlQuery') ? json({ data: { shopifyqlQuery: null }, errors: [{ message: 'Access denied: read_reports' }] })
      : json({ data: { orders: { pageInfo: { hasNextPage: true, endCursor: 'c' }, nodes: [] } } })]);
  try {
    await assert.rejects(() => sx.sessionsByDay('x', 't'), /read_reports/);
    await assert.rejects(() => sx.recentOrders('x', 't', iso0), /refusing a partial list/);
    await assert.rejects(() => sx.abandonedCheckouts('x', 't', iso0, ptDay), /refusing a partial list/);
    await assert.rejects(() => ordersBetween('x', 't', NOW - H, NOW), /refusing a partial list/);
  } finally { f.restore(); }
});
const iso0 = new Date(NOW).toISOString();

test('stock: a page token that ran out starts the list again once; a page without a list and an empty stock are refused', async () => {
  const path = '/fba/inventory/v1/summaries', good = stockPages(3);
  const expiring = (times: number) => (u: URL) => u.pathname === path && u.searchParams.get('nextToken') === '3' && times-- > 0 ? json({ errors: [{ message: 'token expired' }] }, 400) : null;
  let f = fakeFetch([token, expiring(1), good]);
  try { assert.equal((await sp.inventorySummaries(SP.sales!)).totals.skus, 150, 'and no SKU twice'); } finally { f.restore(); }
  f = fakeFetch([token, expiring(9), good]);
  try { await assert.rejects(() => sp.inventorySummaries(SP.sales!), /400/); } finally { f.restore(); }
  assert.equal(f.calls.filter(c => c.url.includes(path)).length, 6, 'once more, not for ever');
  for (const [payload, why] of [[{}, /no list of SKUs/], [{ inventorySummaries: [] }, /empty stock/]] as [object, RegExp][]) {
    f = fakeFetch([token, u => u.pathname === path ? json({ payload }) : null]);
    try { await assert.rejects(() => sp.inventorySummaries(SP.sales!), why); } finally { f.restore(); }
  }
});

test('fees: older days that cannot be read do not cost the last 3 days, and the gap is not forgotten', async () => {
  const db = new FakeDb();
  db.state['mis_fees_back:SP'] = { back: '2026-10-20' };
  db.state['mis_fees:SP:last'] = { last: NOW - 10 * 24 * H };
  const refuseOlder = (u: URL) => u.pathname.startsWith('/finances/') && u.searchParams.get('PostedAfter')! < '2026-11-27' ? json({ errors: [] }, 403) : null;
  let f = fakeFetch([refuseOlder, ...routes()]);
  try {
    const x = await misFees(db as any, SP, NOW);
    assert.match((x.details as any).olderError, /403/);
    assert.ok(db.rows('mis_snapshot').some(r => r.kind === 'fees' && r.day === '2026-11-29'));
    assert.equal(db.state['mis_fees_back:SP'].back, '2026-11-27');
    db.state['mis_fees:SP:last'] = { last: NOW };                            // the run was good for the last 3 days
  } finally { f.restore(); }
  f = fakeFetch(routes());
  try {
    await misFees(db as any, SP, NOW);
    assert.equal(db.state['mis_fees_back:SP'].back, '2026-11-23', 'the next run reads the days it could not');
  } finally { f.restore(); }
});

test('reports: a file that is not the report, or traffic without products, is not saved over good figures', async () => {
  const head = 'sku\tasin\n';
  for (const [kind, text] of [['returns', '<Error>expired</Error>'], ['returns', ''], ['aged', 'x\ty\n1\t2\n'], ['stranded', ' \n'], ['inactive', 'nothing'], ['health', '']] as [sp.ReportKind, string][])
    assert.throws(() => sp.checkReport(kind, text), /report (is empty|has no column)/, kind);
  for (const [kind, text] of [['returns', 'return-date\tsku\n'], ['aged', head], ['stranded', head], ['inactive', 'item-name\tseller-sku\n'], ['health', '{}']] as [sp.ReportKind, string][]) sp.checkReport(kind, text);

  const { db, savedDays } = await trafficDb(['2026-11-27']);
  await db.upsert('mis_snapshot', [{ brand: 'SP', kind: 'returns', day: '2026-11-28', data: { units: 7 } }], 'brand,kind,day');
  const f = fakeFetch([savedDays, u => u.hostname !== 'dl.example' ? null
    : u.pathname.includes('SALES_AND_TRAFFIC') ? new Response(gzipSync(Buffer.from(JSON.stringify({ ...TRAFFIC, salesAndTrafficByAsin: [] }))))
      : u.pathname.includes('RETURNS') ? new Response(gzipSync(Buffer.from('<Error/>'))) : null, ...routes({ reportsReady: true })]);
  try {
    await misReports(db as any, SP, NOW);
    const x = await misReports(db as any, SP, NOW + H) as any;
    assert.match(x.details.errors.join(' · '), /traffic: .*no products yet.*returns: .*no column return-date/);
    assert.ok(!db.rows('mis_snapshot').some(r => r.kind === 'traffic' && r.day === '2026-11-27'));
    assert.equal(db.rows('mis_snapshot').find(r => r.kind === 'returns' && r.day === '2026-11-28').data.units, 7);
    await misReports(db as any, SP, NOW + 7 * H);
    assert.deepEqual(askedDays(f.calls), ['2026-11-27', '2026-11-27'], 'the day is still open');
  } finally { f.restore(); }
});

/** Shopify's order list with these orders and errors; sessions and checkouts answer as usual. */
const shopOrders = (nodes: object[], errors?: object[]) => (u: URL, i: RequestInit) => u.pathname.endsWith('/graphql.json') && !String(i.body).includes('shopifyqlQuery')
  ? json({ data: { orders: { pageInfo: { hasNextPage: false }, nodes } }, ...(errors ? { errors } : {}) }) : null;
const guest = { createdAt: '2026-11-29T18:00:00Z', test: false, displayFulfillmentStatus: 'UNFULFILLED', totalPriceSet: { shopMoney: { amount: '100' } }, customer: null, refunds: [] };

test('Shopify: when only the customers are hidden, everything else is saved and no "all guests" figure is written', async () => {
  const refused = { message: 'Access denied for customer field. Required access: `read_customers` access scope.', path: ['orders', 'nodes', 0, 'customer'], extensions: { code: 'ACCESS_DENIED' } };
  for (const [route, why] of [[shopOrders([guest], [refused]), /read_customers/], [shopOrders(Array(20).fill(guest)), /none of 20 orders shows its customer/]] as const) {
    const db = new FakeDb(), f = fakeFetch([route, ...routes()]);
    try {
      const x = await misShopify(db as any, SP, NOW) as any;
      assert.match(x.details.customers, why);
      const kinds = db.rows('mis_snapshot').map(r => r.kind);
      assert.ok(!kinds.includes('shop_customers') && kinds.includes('shop_refunds') && kinds.includes('shop_fulfil') && kinds.includes('shop_checkouts'));
    } finally { f.restore(); }
  }
  // any other refused field would read as "none": nothing is saved
  const db = new FakeDb(), f = fakeFetch([shopOrders([guest], [{ message: 'boom', path: ['orders', 'nodes', 0, 'refunds'] }]), ...routes()]);
  try { await assert.rejects(() => misShopify(db as any, SP, NOW), /boom/); assert.equal(db.rows('mis_snapshot').length, 0); } finally { f.restore(); }
});

test('Shopify: "too fast" inside a 200 is waited for as long as Shopify says, then asked again', async () => {
  let slow = 2;
  const f = fakeFetch([(u, i) => u.pathname.endsWith('/graphql.json') && slow-- > 0
    ? json({ errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }], extensions: { cost: { requestedQueryCost: 100, throttleStatus: { currentlyAvailable: 90, restoreRate: 1000 } } } }) : null, ...routes()]);
  try {
    const x = await sx.recentOrders('x', 't', iso0);
    assert.deepEqual([x.orders.length, x.noCustomers, f.calls.length], [3, '', 3]);
  } finally { f.restore(); }
});

test('parsers on their own', () => {
  assert.equal(sp.parseTraffic(JSON.stringify(TRAFFIC)).asins[0].asin, 'A1');
  assert.equal(sp.foldInventory([]).totals.skus, 0);
  assert.equal(sx.foldFulfilment([], NOW).waiting, 0);
  assert.equal(ptDay(NOW), '2026-11-30');
});

test('traffic: every by-date row counts, and what the kept ASIN rows add up to is written down', () => {
  // one day: the totals are that day's, and the kept rows happen to agree with it
  const one = sp.parseTraffic(JSON.stringify(TRAFFIC));
  assert.deepEqual([one.units, one.sales, one.sessions, one.days], [30, 900, 300, 1]);
  assert.deepEqual(one.asinTotals, { units: 30, sales: 900, sessions: 300 });
  assert.equal(one.buyBox, 97.5);                      // Amazon's own figure is used when there is one day
  assert.equal(one.conversion, 10);

  /* Split across two rows: Amazon rounds the UTC range we send to whole marketplace days, so a one-day ask
     can come back as two. Taking the first row reported half a day as the whole of it. */
  const split = sp.parseTraffic(JSON.stringify({ ...TRAFFIC, salesAndTrafficByDate: [
    TRAFFIC.salesAndTrafficByDate[0],
    { date: '2026-11-30', salesByDate: { unitsOrdered: 12, orderedProductSales: { amount: 360 } }, trafficByDate: { sessions: 100, pageViews: 150 } }] }));
  assert.deepEqual([split.units, split.sales, split.sessions, split.days], [42, 1260, 400, 2]);
  assert.equal(split.conversion, 10.5);                // recomputed, not taken from one of the two rows

  /* The real account's shape: the kept rows add up to more than the whole day. Both are reported as they
     are — no scaling here, so whoever reads it can see the gap. */
  const gap = sp.parseTraffic(JSON.stringify({ ...TRAFFIC,
    salesAndTrafficByDate: [{ date: '2026-11-29', salesByDate: { unitsOrdered: 30, orderedProductSales: { amount: 900 } }, trafficByDate: { sessions: 300 } }],
    salesAndTrafficByAsin: [{ childAsin: 'A1', salesByAsin: { unitsOrdered: 50, orderedProductSales: { amount: 1500 } }, trafficByAsin: { sessions: 290 } }] }));
  assert.equal(gap.units, 30);                         // by-date wins: orderMetrics agrees with it
  assert.equal(gap.asinTotals.units, 50);              // and the gap is visible rather than folklore
});

test('inactive listings: Amazon’s own wording decides suppressed, and an unknown reason never invents one', () => {
  const head = 'item-name\tseller-sku\tasin1\tprice\tquantity\tstatus\n';
  const x = sp.parseInactive(head +
    'Queen sheet set\tSKU1\tA1\t39.99\t0\tInactive (Suppressed)\n' +
    'Pillow pair\tSKU2\tA2\t19.99\t4\tIncomplete listing\n' +
    'Throw\tSKU3\tA3\t24.99\t0\tInactive (Out of Stock)\n' +
    'Quilt\tSKU4\tA4\t59.99\t0\t\n' +
    '\t\t\t\t\t\n');                                   // a blank line is not a listing
  assert.equal(x.skus, 4);
  assert.equal(x.suppressed, 2);                        // "Suppressed" and "Incomplete", not the other two
  assert.deepEqual([x.rows[0].sku, x.rows[0].asin, x.rows[0].name], ['SKU1', 'A1', 'Queen sheet set']);
  assert.equal(x.rows[1].qty, 4);
  // an empty report is an empty answer, never a crash and never a zero that means "unknown"
  assert.deepEqual(sp.parseInactive('').skus, 0);
  assert.deepEqual(sp.parseInactive(head).suppressed, 0);
});

test('health: the count behind each rate is kept, so 0% clean and 0% not-applicable can be told apart', () => {
  const h = sp.parseHealth(JSON.stringify({ performanceMetrics: [{
    accountHealthRating: { ahrScore: 1000, ahrStatus: 'GREAT' },
    orderDefectRate: { afn: { rate: 0, defectsCount: 0, orderCount: 12431 } },   // real: clean over real orders
    lateShipmentRate: { rate: 0 },                                              // no orders behind it: FBA only
  }] }));
  assert.equal(h.orderDefectRate, 0);
  assert.deepEqual(h.counts.orderDefect, { defects: 0, orders: 12431 });
  assert.deepEqual(h.counts.lateShipment, { defects: null, orders: null });
  // a metric Amazon leaves out entirely stays null all the way down, never a zero
  assert.equal(h.validTrackingRate, null);
  assert.deepEqual(h.counts.validTracking, { defects: null, orders: null });
  assert.deepEqual(sp.parseHealth('{}').counts.orderDefect, { defects: null, orders: null });
});

test('orders to ship: refunded / voided / closed orders are not waiting; shipped = fulfilments made in the last 24 h; split by age', () => {
  const at = (days: number) => new Date(NOW - days * 86400000).toISOString();
  const o = (days: number, ful: string, pay = 'PAID', extra: object = {}) => ({ createdAt: at(days), displayFulfillmentStatus: ful, displayFinancialStatus: pay, fulfillments: [], ...extra });
  const x = sx.foldFulfilment([
    o(1, 'UNFULFILLED'), o(5, 'UNFULFILLED'), o(10, 'PARTIALLY_FULFILLED'), o(20, 'UNFULFILLED'),
    o(20, 'UNFULFILLED', 'REFUNDED'), o(9, 'UNFULFILLED', 'VOIDED'), o(12, 'UNFULFILLED', 'PAID', { closedAt: at(3) }), o(3, 'UNFULFILLED', 'PAID', { cancelledAt: at(2) }),
    o(6, 'FULFILLED', 'PAID', { fulfillments: [{ createdAt: at(0.5) }] }), o(8, 'FULFILLED', 'PAID', { fulfillments: [{ createdAt: at(3) }] }),
  ], NOW);
  assert.equal(x.waiting, 4);
  assert.deepEqual(x.ages, { d0_2: 1, d3_7: 1, d8_14: 1, d15: 1 });
  assert.equal(x.late, 3);
  assert.equal(x.fulfilledLast24h, 1);
  assert.equal(x.leftOut, 3);
});
