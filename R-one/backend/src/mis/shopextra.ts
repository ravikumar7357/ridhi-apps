/* Shopify beyond sales, for the MIS page (Umesh, 30 Nov 2026): new vs returning customers, refunds by product, orders
 * waiting to ship, abandoned checkouts, and sessions / conversion. Figures and product names only — no customer names,
 * emails or addresses are kept. */

import { call, callJson } from './http.ts';
import { storeHost, SHOP_API_VERSION } from './shopify.ts';

const r2 = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
const num = (v: unknown) => Number(v) || 0;

const ORDER_PAGES = 200, CHECKOUT_PAGES = 50, THROTTLE_TRIES = 6;

/** How long until the bucket holds enough for this query again (Shopify says so in `cost`); 2.5 s when it does not say. */
function throttleWaitMs(cost: any): number {
  const need = num(cost?.requestedQueryCost) - num(cost?.throttleStatus?.currentlyAvailable), rate = num(cost?.throttleStatus?.restoreRate);
  return rate > 0 && need > 0 ? Math.min(20_000, Math.max(100, Math.ceil(need / rate * 1000))) : 2500;
}

/** One GraphQL answer as Shopify gave it. "Too fast" comes as a 200 with a THROTTLED error, which http.ts cannot see: waited for here. */
async function gqlAnswer(store: string, token: string, query: string, variables: Record<string, unknown> = {}, version = SHOP_API_VERSION): Promise<{ data: any; errors: any[] }> {
  for (let attempt = 1; ; attempt++) {
    const j = await callJson<any>('Shopify GraphQL', `https://${storeHost(store)}/admin/api/${version}/graphql.json`, {
      method: 'POST', headers: { 'X-Shopify-Access-Token': token.trim(), 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }),
    }, 5, 2500);
    const errors: any[] = Array.isArray(j?.errors) ? j.errors : j?.errors ? [j.errors] : [];
    if (attempt < THROTTLE_TRIES && errors.some(e => e?.extensions?.code === 'THROTTLED')) {
      await new Promise(r => setTimeout(r, throttleWaitMs(j.extensions?.cost)));
      continue;
    }
    return { data: j?.data ?? null, errors };
  }
}
const gqlError = (errors: any[]) => new Error('Shopify GraphQL: ' + (errors.length ? JSON.stringify(errors).slice(0, 300) : 'the answer had no data'));

/** An answer with any error in it is refused: Shopify puts null in the refused field, which reads like a real "none". */
async function gql(store: string, token: string, query: string, variables: Record<string, unknown> = {}, version = SHOP_API_VERSION): Promise<any> {
  const { data, errors } = await gqlAnswer(store, token, query, variables, version);
  if (errors.length || !data) throw gqlError(errors);
  return data;
}

/** Only the customer of an order was refused (a token without the customer permission): the rest of the order is good. */
const onlyCustomer = (e: any) => (Array.isArray(e?.path) && e.path.includes('customer')) || /access denied for customer field/i.test(String(e?.message || ''));
/** With this many orders and not one customer among them, the customer is hidden, not missing. */
const GUESTS_ONLY = 20;

/** Orders created since `fromIso`, with what the customer / refund / fulfilment cards need (all pages).
 * `noCustomers`: '' or why the customers cannot be read. Then every order would count as a guest (23 Dec: 1,537 of 1,537 CPC
 * orders did), so the caller must not write new / returning figures from them. */
export async function recentOrders(store: string, token: string, fromIso: string): Promise<{ orders: any[]; noCustomers: string }> {
  const q = `query($q:String!,$after:String){orders(first:100,after:$after,query:$q,sortKey:CREATED_AT){pageInfo{hasNextPage endCursor}
    nodes{createdAt cancelledAt closedAt test displayFulfillmentStatus displayFinancialStatus fulfillments(first:10){createdAt}
      totalPriceSet{shopMoney{amount}}
      customer{createdAt numberOfOrders}
      refunds{createdAt note refundLineItems(first:50){nodes{quantity subtotalSet{shopMoney{amount}} lineItem{title sku}}}}}}}`;
  const out: any[] = [];
  let after: string | null = null, noCustomers = '';
  for (let page = 0; page < ORDER_PAGES; page++) {
    const { data, errors }: { data: any; errors: any[] } = await gqlAnswer(store, token, q, { q: `created_at:>='${fromIso}'`, after });
    if (!Array.isArray(data?.orders?.nodes) || !data.orders.pageInfo || !errors.every(onlyCustomer)) throw gqlError(errors);
    if (errors.length && !noCustomers) noCustomers = gqlError(errors).message;
    out.push(...data.orders.nodes);
    if (!data.orders.pageInfo.hasNextPage) {
      const orders = out.filter(o => !o.test);
      if (!noCustomers && orders.length >= GUESTS_ONLY && !orders.some(o => o.customer)) noCustomers = `none of ${orders.length} orders shows its customer: the token probably lacks read_customers`;
      return { orders, noCustomers };
    }
    after = data.orders.pageInfo.endCursor;
  }
  throw new Error(`Shopify recent orders: more than ${ORDER_PAGES} pages — refusing a partial list`);
}

/** New vs returning per day. An order is from a NEW customer when the customer record was made within a day before it
 * (their first order makes the record) or they have only one order; otherwise RETURNING. Guest orders count apart. */
export function foldCustomers(orders: any[], dayOf: (ms: number) => string) {
  const out = new Map<string, { orders: number; newC: number; returning: number; guest: number; newSales: number; returningSales: number }>();
  for (const o of orders) {
    if (o.cancelledAt) continue;
    const d = dayOf(Date.parse(o.createdAt)), x = out.get(d) || { orders: 0, newC: 0, returning: 0, guest: 0, newSales: 0, returningSales: 0 };
    const amt = num(o.totalPriceSet && o.totalPriceSet.shopMoney && o.totalPriceSet.shopMoney.amount);
    x.orders++;
    if (!o.customer) x.guest++;
    else {
      const made = Date.parse(o.customer.createdAt), at = Date.parse(o.createdAt);
      const isNew = num(o.customer.numberOfOrders) <= 1 || (made <= at && at - made < 86400000);
      if (isNew) { x.newC++; x.newSales += amt; } else { x.returning++; x.returningSales += amt; }
    }
    out.set(d, x);
  }
  for (const x of out.values()) { x.newSales = r2(x.newSales); x.returningSales = r2(x.returningSales); }
  return out;
}

/** Refunds of these orders by product (count, units, amount) and by reason note. */
export function foldRefunds(orders: any[]) {
  const prod: Record<string, { units: number; amount: number }> = {}, notes: Record<string, number> = {};
  let refunds = 0, amount = 0;
  for (const o of orders) for (const rf of o.refunds || []) {
    refunds++;
    const note = String(rf.note || '').trim().slice(0, 60) || 'no reason given';
    notes[note] = (notes[note] || 0) + 1;
    for (const li of (rf.refundLineItems && rf.refundLineItems.nodes) || []) {
      const k = String((li.lineItem && (li.lineItem.title || li.lineItem.sku)) || 'unknown').slice(0, 80), a = num(li.subtotalSet && li.subtotalSet.shopMoney && li.subtotalSet.shopMoney.amount);
      const p = prod[k] || (prod[k] = { units: 0, amount: 0 });
      p.units += num(li.quantity); p.amount = r2(p.amount + a); amount += a;
    }
  }
  const orderCount = orders.filter(o => !o.cancelledAt).length;
  return { orders: orderCount, refunds, amount: r2(amount), rate: orderCount ? r2(refunds / orderCount * 100) : 0,
    products: Object.entries(prod).sort((a, b) => b[1].amount - a[1].amount).slice(0, 20).map(([name, v]) => ({ name, ...v })),
    reasons: Object.entries(notes).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([note, n]) => ({ note, n })) };
}

/** Orders still to ship (placed in the window read), by age, and what was shipped in the last 24 hours.
 * 1 Dec: the first version counted 760 Ridhi orders "waiting" — it also counted orders refunded / voided / closed without
 * shipping (Shopify leaves those UNFULFILLED for ever), and "shipped in 24h" counted orders PLACED in the last 24 h that
 * were already shipped. Now: refunded / voided / closed orders are left out, shipped = fulfilments CREATED in the last
 * 24 h, and the wait is split by age so a made-to-order week reads differently from a stuck month. */
export function foldFulfilment(orders: any[], nowMs: number, lateDays = 2) {
  const DAY = 86400000;
  const isOpen = (o: any) => !o.cancelledAt && !o.closedAt && !/^(REFUNDED|VOIDED)$/.test(String(o.displayFinancialStatus || ''))
    && /UNFULFILLED|PARTIALLY_FULFILLED|IN_PROGRESS|ON_HOLD|SCHEDULED|PENDING_FULFILLMENT|OPEN/.test(String(o.displayFulfillmentStatus || ''));
  const open = orders.filter(isOpen);
  const age = (o: any) => (nowMs - Date.parse(o.createdAt)) / DAY;
  const ages = { d0_2: 0, d3_7: 0, d8_14: 0, d15: 0 };
  const byStatus: Record<string, number> = {}, byPay: Record<string, number> = {};
  for (const o of open) {
    const a = age(o);
    if (a <= 2) ages.d0_2++; else if (a <= 7) ages.d3_7++; else if (a <= 14) ages.d8_14++; else ages.d15++;
    const s = String(o.displayFulfillmentStatus || '?'), p = String(o.displayFinancialStatus || '?');
    byStatus[s] = (byStatus[s] || 0) + 1; byPay[p] = (byPay[p] || 0) + 1;
  }
  const oldest = open.reduce((m, o) => Math.min(m, Date.parse(o.createdAt)), Infinity);
  let shipped24 = 0;
  for (const o of orders) for (const f of o.fulfillments || []) if (f && f.createdAt && nowMs - Date.parse(f.createdAt) <= DAY) shipped24++;
  const left = orders.filter(o => !o.cancelledAt && /UNFULFILLED/.test(String(o.displayFulfillmentStatus || '')) && !isOpen(o)).length;
  return { waiting: open.length, late: open.filter(o => age(o) > lateDays).length, oldestHours: isFinite(oldest) ? Math.round((nowMs - oldest) / 3600000) : 0,
    fulfilledLast24h: shipped24, ages, byStatus, byPay, leftOut: left, windowDays: 30 };
}

/** Abandoned checkouts created since `fromIso`, per day: how many and the value left in them. */
export async function abandonedCheckouts(store: string, token: string, fromIso: string, dayOf: (ms: number) => string) {
  const out = new Map<string, { count: number; value: number }>();
  let url = `https://${storeHost(store)}/admin/api/${SHOP_API_VERSION}/checkouts.json?limit=250&created_at_min=${encodeURIComponent(fromIso)}`;
  for (let page = 0; page < CHECKOUT_PAGES && url; page++) {
    const r = await call('Shopify abandoned checkouts', url, { headers: { 'X-Shopify-Access-Token': token.trim() } }, 4, 2500);
    const j = await r.json() as { checkouts?: any[] };
    for (const c of j.checkouts || []) {
      if (c.completed_at) continue;
      const d = dayOf(Date.parse(c.created_at)), x = out.get(d) || { count: 0, value: 0 };
      x.count++; x.value = r2(x.value + num(c.total_price)); out.set(d, x);
    }
    const m = String(r.headers.get('link') || '').match(/<([^>]+)>;\s*rel="next"/);
    url = m ? m[1] : '';
  }
  if (url) throw new Error(`Shopify abandoned checkouts: more than ${CHECKOUT_PAGES} pages — refusing a partial list`);
  return out;
}

/** Sessions and conversion per day through ShopifyQL (needs the read_reports scope; fails clearly without it).
 * ShopifyQL came back in Admin API 2025-10 with a new shape (tableData.rows, parseErrors as strings); 2024-10's old
 * TableResponse fragment is refused (1 Dec), so this one call uses 2025-10. Rows may be objects or arrays: read both. */
export const SHOPIFYQL_VERSION = '2025-10';
export async function sessionsByDay(store: string, token: string, days = 30) {
  const q = `{shopifyqlQuery(query:"FROM sessions SHOW sessions, conversion_rate TIMESERIES day SINCE -${days}d UNTIL today"){
    tableData{columns{name} rows} parseErrors}}`;
  const d: any = await gql(store, token, q, {}, SHOPIFYQL_VERSION);
  const r = d && d.shopifyqlQuery;
  if (!r) throw new Error('ShopifyQL: no answer');
  if (r.parseErrors && r.parseErrors.length) throw new Error('ShopifyQL: ' + r.parseErrors.map((e: any) => typeof e === 'string' ? e : e.message).join('; '));
  const td = r.tableData || {};
  const cols = (td.columns || []).map((c: any) => String(c.name));
  let rows: any = td.rows ?? td.rowData ?? [];
  if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
  const out = new Map<string, { sessions: number; conversion: number }>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const o: Record<string, any> = Array.isArray(row) ? {} : { ...row };
    if (Array.isArray(row)) cols.forEach((c: string, i: number) => { o[c] = row[i]; });
    const day = String(o.day || o.date || '').slice(0, 10);
    if (day) out.set(day, { sessions: num(o.sessions), conversion: r2(num(o.conversion_rate) * (num(o.conversion_rate) <= 1 ? 100 : 1)) });
  }
  return out;
}
