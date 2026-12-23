/* THE ONE WAY a backend job reads and writes the inventory tables (schema `inventory`, sql/inventory_schema.sql and
 * sql/inventory_functions.sql). A job is GIVEN an InventoryStore, so tests (and "dry" mode) need no database:
 * test/support-inventory.ts has an in-memory one with the same rules.
 *
 * SupabaseInventoryStore is the real one, through a DbLike built for the schema: new Db(SUPABASE_URL, key, 'inventory').
 * Rules: brand is SP or CPC; every list is checked before anything is sent; reads are paged (PostgREST answers at most
 * 1000 rows) in key order, each page starting after the last key of the one before, and refuse a set that grows past a
 * limit instead of cutting it silently; writes go in pieces of 500 rows (Db.upsert); a set that must be all-or-nothing
 * goes through a database function. */

import type { DbLike } from './db.ts';

export type Brand = 'SP' | 'CPC';
const BRANDS = ['SP', 'CPC'];

export interface OrderRow {
  order_id: string; sku: string; asin: string | null; purchased_at: string | null; order_date: string;
  units: number; revenue: number; status: string | null; channel: string | null; mcf: boolean;
}
export interface ShipmentRow {
  fba_id: string; sku: string; ship_date: string | null; eta: string | null; selling_month: string | null; qty: number;
  mode: string | null; status: string | null; transit_days: number | null; shipment_name: string | null; date_from: string | null;
  first_seen_at?: string;
}
export interface CatalogRow {
  sku: string; asin: string | null; fnsku: string | null; parent_asin: string | null; title: string | null; brand_name: string | null;
  image_url: string | null; color: string | null; size: string | null; sub_category: string | null; listing_type: string | null;
  parent_title: string | null; first_seen_at?: string;
}
export interface CatalogEdit { sku: string; field: string; value: string | null; edited_by?: string | null }
export interface StockSet { rows: Record<string, unknown>[]; at: string | null }

export interface InventoryStore {
  /** Replace the brand's orders from `from` (YYYY-MM-DD) onward, all-or-nothing (rpc replace_orders). Refuses an empty list. */
  replaceOrders(brand: Brand, from: string, rows: OrderRow[]): Promise<number>;
  /** Insert or update orders by Order ID + SKU (history loads, one month at a time). */
  upsertOrders(brand: Brand, rows: OrderRow[]): Promise<number>;
  /** The brand's orders with order_date in [from, to] (YYYY-MM-DD, inclusive). */
  getOrders(brand: Brand, from: string, to: string): Promise<OrderRow[]>;
  upsertShipments(brand: Brand, rows: ShipmentRow[]): Promise<number>;
  getShipments(brand: Brand): Promise<ShipmentRow[]>;
  /** Delete shipment lines by FBA ID + SKU, all-or-nothing (rpc delete_shipments); answers how many rows were removed. */
  deleteShipments(brand: Brand, keys: { fba_id: string; sku: string }[]): Promise<number>;
  upsertCatalog(brand: Brand, rows: CatalogRow[]): Promise<number>;
  getCatalog(brand: Brand): Promise<CatalogRow[]>;
  getCatalogEdits(brand: Brand): Promise<CatalogEdit[]>;
  /** Replace the brand's stock snapshot, all-or-nothing (rpc set_stock). Refuses an empty set. */
  setStock(brand: Brand, rows: Record<string, unknown>[], at: string): Promise<number>;
  getStock(brand: Brand): Promise<StockSet>;
  getMeta(key: string): Promise<unknown | null>;
  setMeta(key: string, value: unknown): Promise<void>;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isBrand = (b: unknown): b is Brand => typeof b === 'string' && BRANDS.includes(b);
function brandOf(b: unknown): Brand { if (!isBrand(b)) throw new Error(`unknown brand "${String(b)}"`); return b; }
function dateOf(d: unknown, what: string): string {
  if (typeof d !== 'string' || !DATE.test(d) || Number.isNaN(Date.parse(d))) throw new Error(`${what} must be a date like 2026-12-12`);
  return d;
}
const listOf = <T>(rows: unknown, what: string): T[] => { if (!Array.isArray(rows)) throw new Error(`${what} must be a list`); return rows as T[]; };

/** PostgREST refuses one bulk insert whose objects do not all have the same keys ("All object keys must match", 21 Dec: a catalogue batch held changed
 *  rows that pass first_seen_at on and new rows that carry none). The rows are sent in groups of one shape each; a missing key is never filled with null,
 *  because on an update that would wipe the stored value (first_seen_at must stay what it was). A key whose value is undefined does not count: JSON drops it. */
export function byShape<T extends object>(rows: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const sig = Object.keys(r).filter(k => (r as Record<string, unknown>)[k] !== undefined).sort().join('\u0001');
    const g = groups.get(sig); if (g) g.push(r); else groups.set(sig, [r]);
  }
  return [...groups.values()];
}

/** Most rows one read may return before it is refused (orders for a very long window); raise it deliberately, never silently. */
export const READ_LIMIT = 400_000;
/** Rows of one page: PostgREST answers no more than this in one go. */
const PAGE = 1000;

/** The columns that make a row unique within its brand (the primary key without `brand`), in key order. */
type KeyCols = readonly [string] | readonly [string, string];

/** A text value inside a PostgREST and=( ) / or=( ) filter: in double quotes, with \ and " escaped, then URL-encoded. Only there: PostgREST does
 *  NOT take the quotes off in a plain `col=gt."x"`, so the page filter below keeps everything inside one and=( ). */
const quoted = (v: string): string => encodeURIComponent('"' + v.replace(/[\\"]/g, '\\$&') + '"');

/** The filter "after this key", in the database's own text order. The gte part says nothing new; it lets the primary key index start there. */
export function afterKey(cols: KeyCols, last: readonly string[]): string {
  const a = cols[0], x = quoted(last[0]);
  if (cols.length === 1) return `and=(${a}.gt.${x})`;
  return `and=(${a}.gte.${x},or(${a}.gt.${x},and(${a}.eq.${x},${cols[1]}.gt.${quoted(last[1])})))`;
}

export class SupabaseInventoryStore implements InventoryStore {
  db: DbLike;
  readLimit: number;
  pageSize: number;
  /** pageSize: for tests (small pages); never above the 1000 rows PostgREST answers, or a full page would look like the last one */
  constructor(db: DbLike, o: { readLimit?: number; pageSize?: number } = {}) { this.db = db; this.readLimit = o.readLimit ?? READ_LIMIT; this.pageSize = Math.max(1, Math.min(PAGE, o.pageSize ?? PAGE)); }

  /** Every row of a query, in pages, in key order. Each page asks for the rows AFTER the last key read, so its cost does not grow with the rows
   *  before it, and rows written meanwhile cannot shift a page. Throws instead of returning a cut set, a repeated row, or going round in circles.
   *  Keys are only compared for being equal: the database's text order is not JavaScript's. */
  private async all<T extends object>(table: string, filter: string, cols: KeyCols): Promise<T[]> {
    const names: readonly string[] = cols;
    const out: T[] = [], seen = new Set<string>(), order = names.map(c => c + '.asc').join(',');
    const keyOf = (r: T): string[] => names.map(c => {
      const v = (r as Record<string, unknown>)[c];
      if (typeof v !== 'string') throw new Error(`${table}: a row came back without its ${c}`);
      return v;
    });
    let last: string[] | null = null;
    for (;;) {
      const part: T[] = await this.db.select<T>(table, `${filter}${last ? '&' + afterKey(cols, last) : ''}&order=${order}&limit=${this.pageSize}`);
      const end: string[] | null = part.length ? keyOf(part[part.length - 1]) : null;
      if (last && end && JSON.stringify(end) === JSON.stringify(last)) throw new Error(`${table}: the next page did not move forward (after ${last.join(' / ')}); refusing the set`);
      for (const r of part) {
        const k = JSON.stringify(keyOf(r));
        if (seen.has(k)) throw new Error(`${table}: the row ${k} came back twice; refusing the set`);
        seen.add(k); out.push(r);
      }
      if (!end || part.length < this.pageSize) return out;
      if (out.length >= this.readLimit) throw new Error(`${table}: more than ${this.readLimit} rows; refusing to read a cut set`);
      last = end;
    }
  }

  async replaceOrders(brand: Brand, from: string, rows: OrderRow[]): Promise<number> {
    brandOf(brand); dateOf(from, 'the window start');
    const list = listOf<OrderRow>(rows, 'orders');
    if (!list.length) throw new Error('refusing to replace orders with an empty list');
    const n = Number(await this.db.rpc('replace_orders', { p_brand: brand, p_from: from, p_rows: list }));
    if (!Number.isFinite(n) || n < 1) throw new Error(`replace_orders took ${String(n)} rows`);
    return n;
  }
  async upsertOrders(brand: Brand, rows: OrderRow[]): Promise<number> {
    brandOf(brand);
    const list = listOf<OrderRow>(rows, 'orders');
    for (const r of list) { if (!r.order_id || !r.sku) throw new Error('an order row has no Order ID or SKU'); dateOf(r.order_date, `order ${r.order_id} date`); }
    return list.length ? this.db.upsert('orders', list.map(r => ({ ...r, brand, updated_at: new Date().toISOString() })), 'brand,order_id,sku') : 0;
  }
  getOrders(brand: Brand, from: string, to: string): Promise<OrderRow[]> {
    brandOf(brand); dateOf(from, 'from'); dateOf(to, 'to');
    return this.all<OrderRow>('orders', `brand=eq.${brand}&order_date=gte.${from}&order_date=lte.${to}&select=order_id,sku,asin,purchased_at,order_date,units,revenue,status,channel,mcf`, ['order_id', 'sku']);
  }

  async upsertShipments(brand: Brand, rows: ShipmentRow[]): Promise<number> {
    brandOf(brand);
    const list = listOf<ShipmentRow>(rows, 'shipments');
    for (const r of list) if (!r.fba_id || !r.sku) throw new Error('a shipment row has no FBA ID or SKU');
    // first_seen_at is only set when the row is new: it is left out of the update by never sending it for known rows
    const at = new Date().toISOString();
    let n = 0;
    for (const part of byShape(list.map(r => ({ ...r, brand, updated_at: at })))) n += await this.db.upsert('shipments', part, 'brand,fba_id,sku');
    return n;
  }
  getShipments(brand: Brand): Promise<ShipmentRow[]> {
    brandOf(brand);
    return this.all<ShipmentRow>('shipments', `brand=eq.${brand}&select=fba_id,sku,ship_date,eta,selling_month,qty,mode,status,transit_days,shipment_name,date_from,first_seen_at`, ['fba_id', 'sku']);
  }

  async deleteShipments(brand: Brand, keys: { fba_id: string; sku: string }[]): Promise<number> {
    brandOf(brand);
    const list = listOf<{ fba_id: string; sku: string }>(keys, 'shipment keys');
    if (!list.length) return 0;
    for (const k of list) if (!k || !k.fba_id || !k.sku) throw new Error('a shipment key has no FBA ID or SKU');
    if (list.length > 5000) throw new Error('refusing to delete more than 5000 shipment lines at once');
    const n = Number(await this.db.rpc('delete_shipments', { p_brand: brand, p_keys: list.map(k => ({ fba_id: k.fba_id, sku: k.sku })) }));
    if (!Number.isFinite(n) || n !== list.length) throw new Error(`delete_shipments removed ${String(n)} of ${list.length} rows`);
    return n;
  }

  async upsertCatalog(brand: Brand, rows: CatalogRow[]): Promise<number> {
    brandOf(brand);
    const list = listOf<CatalogRow>(rows, 'catalog');
    for (const r of list) if (!r.sku) throw new Error('a catalog row has no SKU');
    const at = new Date().toISOString();
    let n = 0;
    for (const part of byShape(list.map(r => ({ ...r, brand, updated_at: at })))) n += await this.db.upsert('catalog', part, 'brand,sku');
    return n;
  }
  getCatalog(brand: Brand): Promise<CatalogRow[]> {
    brandOf(brand);
    return this.all<CatalogRow>('catalog', `brand=eq.${brand}&select=sku,asin,fnsku,parent_asin,title,brand_name,image_url,color,size,sub_category,listing_type,parent_title,first_seen_at`, ['sku']);
  }
  getCatalogEdits(brand: Brand): Promise<CatalogEdit[]> {
    brandOf(brand);
    return this.all<CatalogEdit>('catalog_edits', `brand=eq.${brand}&select=sku,field,value,edited_by`, ['sku', 'field']);
  }

  async setStock(brand: Brand, rows: Record<string, unknown>[], at: string): Promise<number> {
    brandOf(brand);
    const list = listOf<Record<string, unknown>>(rows, 'stock');
    if (!list.length) throw new Error('refusing an empty stock set');
    if (Number.isNaN(Date.parse(at))) throw new Error('the snapshot time is not a time');
    const n = Number(await this.db.rpc('set_stock', { p_brand: brand, p_rows: list, p_at: at }));
    if (!Number.isFinite(n) || n < 1) throw new Error(`set_stock took ${String(n)} rows`);
    return n;
  }
  async getStock(brand: Brand): Promise<StockSet> {
    brandOf(brand);
    const rows = await this.all<{ sku: string; data: Record<string, unknown>; snapshot_at: string }>('stock', `brand=eq.${brand}&select=sku,data,snapshot_at`, ['sku']);
    const at = rows.length ? rows[0].snapshot_at : null;
    // set_stock gives a whole set one time: two times mean a new set was written while this one was being read
    if (rows.some(r => r.snapshot_at !== at)) throw new Error(`the ${brand} stock was replaced while it was being read (rows with different snapshot times); refusing a mixed set`);
    return { rows: rows.map(r => r.data), at };
  }

  async getMeta(key: string): Promise<unknown | null> {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(key)) throw new Error('the meta key is not valid');
    const r = await this.db.select<{ value: unknown }>('meta', `key=eq.${encodeURIComponent(key)}&select=value&limit=1`);
    return r.length ? r[0].value : null;
  }
  async setMeta(key: string, value: unknown): Promise<void> {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(key)) throw new Error('the meta key is not valid');
    if (value === undefined) throw new Error('the meta value is missing');
    await this.db.upsert('meta', [{ key, value, updated_at: new Date().toISOString() }], 'key');
  }
}
