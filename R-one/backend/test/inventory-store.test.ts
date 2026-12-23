process.env.TZ = 'Asia/Kolkata';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SupabaseInventoryStore, afterKey, type OrderRow } from '../src/lib/inventory-store.ts';
import { MemInventoryStore } from './support-inventory.ts';

const ord = (id: string, sku: string, date: string): OrderRow => ({ order_id: id, sku, asin: null, purchased_at: null, order_date: date, units: 1, revenue: 10, status: 'Shipped', channel: 'Amazon.com', mcf: false });

function fakeDb(o: { select?: (t: string, q: string) => any[]; rpc?: (fn: string, a: any) => any } = {}) {
  const calls: { op: string; a: any[] }[] = [];
  return { calls,
    async upsert(t: string, rows: object[], on: string) { calls.push({ op: 'upsert', a: [t, rows, on] }); return rows.length; },
    async select(t: string, q: string) { calls.push({ op: 'select', a: [t, q] }); return o.select ? o.select(t, q) : []; },
    async rpc(fn: string, a: any) { calls.push({ op: 'rpc', a: [fn, a] }); return o.rpc ? o.rpc(fn, a) : 1; },
    async logRun() {} } as any;
}

test('store: refuses a bad brand, a bad date, an empty list or a row with no key before sending anything', async () => {
  const db = fakeDb(), s = new SupabaseInventoryStore(db);
  await assert.rejects(s.replaceOrders('XX' as any, '2026-12-01', [ord('1', 'a', '2026-12-02')]), /unknown brand/);
  await assert.rejects(s.replaceOrders('SP', '12/01/2026', [ord('1', 'a', '2026-12-02')]), /date/);
  await assert.rejects(s.replaceOrders('SP', '2026-12-01', []), /empty/);
  await assert.rejects(s.upsertOrders('SP', [ord('', 'a', '2026-12-02')]), /no Order ID/);
  await assert.rejects(s.upsertOrders('SP', [ord('1', 'a', 'yesterday')]), /date/);
  await assert.rejects(s.upsertShipments('SP', [{ fba_id: '', sku: 'a' } as any]), /no FBA ID/);
  await assert.rejects(s.upsertCatalog('SP', [{ sku: '' } as any]), /no SKU/);
  await assert.rejects(s.setStock('SP', [], '2026-12-12T00:00:00Z'), /empty/);
  await assert.rejects(s.setStock('SP', [{ SKU: 'a' }], 'never'), /not a time/);
  await assert.rejects(s.getMeta('bad key!'), /not valid/);
  assert.equal(db.calls.length, 0);
});

test('store: writes call the database functions / tables as sql/inventory_*.sql define them; a short answer is a failure', async () => {
  const db = fakeDb(), s = new SupabaseInventoryStore(db);
  assert.equal(await s.replaceOrders('SP', '2026-12-01', [ord('1', 'a', '2026-12-02')]), 1);
  assert.deepEqual(db.calls[0].a[0], 'replace_orders');
  assert.deepEqual(Object.keys(db.calls[0].a[1]), ['p_brand', 'p_from', 'p_rows']);
  await s.setStock('CPC', [{ SKU: 'a' }], '2026-12-12T00:00:00Z');
  assert.deepEqual(db.calls[1].a[0], 'set_stock');
  await s.upsertOrders('SP', [ord('1', 'a', '2026-12-02')]);
  assert.equal(db.calls[2].a[0], 'orders'); assert.equal(db.calls[2].a[2], 'brand,order_id,sku'); assert.equal(db.calls[2].a[1][0].brand, 'SP');
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ rpc: () => 0 })).replaceOrders('SP', '2026-12-01', [ord('1', 'a', '2026-12-02')]), /took 0/);
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ rpc: () => null })).setStock('SP', [{ SKU: 'a' }], '2026-12-12T00:00:00Z'), /took/);
  assert.equal(await s.upsertCatalog('SP', []), 0);
});

test('store: catalogue and shipment rows of different shapes go in separate bulk writes (PostgREST: "All object keys must match"), and first_seen_at is never filled in', async () => {
  const cat = (sku: string, extra: object = {}) => ({ sku, asin: null, fnsku: null, parent_asin: null, title: 't', brand_name: null, image_url: null, color: null, size: null, sub_category: null, listing_type: null, parent_title: null, ...extra });
  const db = fakeDb(), s = new SupabaseInventoryStore(db);
  // a changed row passes its first_seen_at on, a new one carries none, one has it undefined (JSON drops it)
  const n = await s.upsertCatalog('SP', [cat('A', { first_seen_at: '2026-11-01T00:00:00Z' }), cat('B'), cat('C', { first_seen_at: '2026-11-02T00:00:00Z' }), cat('D', { first_seen_at: undefined })]);
  assert.equal(n, 4);
  const ups = db.calls.filter((c: any) => c.op === 'upsert');
  assert.equal(ups.length, 2);
  for (const u of ups) {
    const shapes = new Set((u.a[1] as object[]).map(r => Object.keys(r).filter(k => (r as any)[k] !== undefined).sort().join(',')));
    assert.equal(shapes.size, 1, 'one shape per write');
  }
  const all = ups.flatMap((u: any) => u.a[1] as any[]);
  assert.deepEqual(all.filter(r => r.first_seen_at !== undefined).map(r => r.sku).sort(), ['A', 'C']);
  assert.ok(all.every(r => r.first_seen_at !== null), 'a missing first_seen_at is left out, never sent as null');
  // shipments too
  const db2 = fakeDb(), s2 = new SupabaseInventoryStore(db2);
  const sh = (id: string, extra: object = {}) => ({ fba_id: id, sku: 'x', ship_date: null, eta: null, selling_month: null, qty: 1, mode: null, status: null, transit_days: null, shipment_name: null, date_from: null, ...extra });
  assert.equal(await s2.upsertShipments('CPC', [sh('F1', { first_seen_at: '2026-11-01T00:00:00Z' }), sh('F2')]), 2);
  assert.equal(db2.calls.filter((c: any) => c.op === 'upsert').length, 2);
  // same shape: one write, as before
  const db3 = fakeDb(); await new SupabaseInventoryStore(db3).upsertCatalog('SP', [cat('A'), cat('B')]);
  assert.equal(db3.calls.filter((c: any) => c.op === 'upsert').length, 1);
});

/* A small PostgREST: it reads the query as the real one does (URL-decoded, a plain filter value taken as it stands, values inside and=( ) / or=( )
 * only accepted in double quotes with \ escapes), sorts by `order` with the text order it is given, and answers one page. */
type Cmp = (a: string, b: string) => number;
const byCode: Cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** a database whose text order is not JavaScript's: letters before their capitals, signs sorted elsewhere */
const collator = new Intl.Collator('en');
const byCollation: Cmp = (a, b) => collator.compare(a, b) || byCode(a, b);
const opOf = (op: string, a: string, b: string, cmp: Cmp) => (op === 'eq' ? a === b : op === 'gt' ? cmp(a, b) > 0 : op === 'gte' ? cmp(a, b) >= 0 : cmp(a, b) <= 0);
function treeOf(s: string, cmp: Cmp): (r: any) => boolean {
  let i = 0;
  const node = (): ((r: any) => boolean) => {
    const g = /^(and|or)\(/.exec(s.slice(i));
    if (g) {
      i += g[0].length;
      const kids = [node()];
      while (s[i] === ',') { i++; kids.push(node()); }
      assert.equal(s[i++], ')', 'the filter is not closed: ' + s);
      return g[1] === 'and' ? r => kids.every(k => k(r)) : r => kids.some(k => k(r));
    }
    const m = /^([a-z_]+)\.(eq|gt|gte|lte)\."((?:[^"\\]|\\.)*)"/s.exec(s.slice(i));
    if (!m) throw new Error('not a quoted filter: ' + s.slice(i));
    i += m[0].length;
    const val = m[3].replace(/\\(.)/gs, '$1');
    return r => opOf(m[2], r[m[1]], val, cmp);
  };
  const t = node();
  assert.equal(i, s.length, 'text left over: ' + s.slice(i));
  return t;
}
function pgrest(rows: any[], cmp: Cmp = byCode) {
  return (_t: string, q: string): any[] => {
    const p = new URLSearchParams(q), names = [...p.keys()];
    assert.equal(p.get('offset'), null, 'no offset paging');
    assert.equal(names.filter(n => n === 'and' || n === 'or').length <= 1, true);
    let out = rows;
    for (const [k, v] of p) {
      if (k === 'select' || k === 'order' || k === 'limit') continue;
      if (k === 'and' || k === 'or') { const t = treeOf(k + v, cmp); out = out.filter(t); continue; }
      const m = /^(eq|gte|lte)\.(.*)$/s.exec(v)!;
      out = out.filter(r => opOf(m[1], String(r[k]), m[2], byCode));
    }
    return sortedBy(out, p.get('order')!.split(',').map(x => { assert.match(x, /\.asc$/); return x.slice(0, -4); }), cmp).slice(0, Number(p.get('limit')));
  };
}
const sortedBy = (rows: any[], keys: string[], cmp: Cmp) => [...rows].sort((a, b) => { for (const k of keys) { const c = cmp(a[k], b[k]); if (c) return c; } return 0; });
const ODD = ['a', 'A', 'a,b', 'a"b', 'a(b)', '(', ')', 'a\\b', 'a\\', '\\"', '"', '"a"', 'a b', ' a', 'a+b', 'a&b=c', 'a%22b', 'a#b', "a'b", 'a.b', 'a:b', 'a*b', 'and(x', 'Ü', '10', '9'];

test('store: reads are paged in key order, each page after the last key, and never cut; a set past the limit is refused', async () => {
  const rows = Array.from({ length: 2500 }, (_, i) => ({ brand: 'SP', sku: 's' + String(i).padStart(5, '0') }));
  const db = fakeDb({ select: pgrest(rows) });
  const got = await new SupabaseInventoryStore(db).getCatalog('SP');
  assert.deepEqual(got.map(r => r.sku), rows.map(r => r.sku));
  assert.equal(db.calls.length, 3);
  assert.ok(db.calls.every((c: any) => /order=sku\.asc&limit=1000$/.test(c.a[1]) && /brand=eq\.SP/.test(c.a[1])));
  assert.equal(new URLSearchParams(db.calls[1].a[1]).get('and'), '(sku.gt."s00999")');
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ select: pgrest(rows) }), { readLimit: 2000 }).getCatalog('SP'), /cut set/);
});

test('store: paging gives the same rows as one long sorted read, whatever is in the keys, at every page size and in a text order that is not JavaScript\'s', async () => {
  const pairs = ODD.flatMap(a => ODD.map(b => [a, b]));
  const orders = pairs.flatMap(([a, b]) => [{ brand: 'SP', order_id: a, sku: b, order_date: '2026-12-05' }]);
  const others = [{ brand: 'CPC', order_id: 'a', sku: 'zz', order_date: '2026-12-05' }, { brand: 'SP', order_id: 'a', sku: 'early', order_date: '2026-11-30' }, { brand: 'SP', order_id: 'a', sku: 'late', order_date: '2027-01-01' }];
  for (const cmp of [byCode, byCollation]) for (const pageSize of [1, 2, 7, 1000]) {
    const got = await new SupabaseInventoryStore(fakeDb({ select: pgrest([...orders, ...others], cmp) }), { pageSize }).getOrders('SP', '2026-12-01', '2026-12-31');
    assert.deepEqual(got, sortedBy(orders, ['order_id', 'sku'], cmp), `orders, ${pageSize} a page`);
  }
  // the other tables, each on its own key
  const at = '2026-12-12T00:00:00Z';
  const ships = pairs.map(([a, b]) => ({ brand: 'SP', fba_id: a, sku: b })), edits = pairs.map(([a, b]) => ({ brand: 'SP', sku: a, field: b }));
  const cat = ODD.map(sku => ({ brand: 'SP', sku })), stock = ODD.map(sku => ({ brand: 'SP', sku, data: { SKU: sku }, snapshot_at: at }));
  const s = new SupabaseInventoryStore(fakeDb({ select: (t, q) => pgrest(({ shipments: ships, catalog_edits: edits, catalog: cat, stock } as any)[t], byCollation)(t, q) }), { pageSize: 3 });
  assert.deepEqual(await s.getShipments('SP'), sortedBy(ships, ['fba_id', 'sku'], byCollation));
  assert.deepEqual(await s.getCatalogEdits('SP'), sortedBy(edits, ['sku', 'field'], byCollation));
  assert.deepEqual(await s.getCatalog('SP'), sortedBy(cat, ['sku'], byCollation));
  assert.deepEqual((await s.getStock('SP')).rows, sortedBy(cat, ['sku'], byCollation).map(r => ({ SKU: r.sku })));
});

test('store: the filter for the next page is one and=( ) with every value quoted, escaped and URL-encoded, beside the read\'s own filters', async () => {
  assert.equal(decodeURIComponent(afterKey(['order_id', 'sku'], ['O,1', 'a"\\b'])), 'and=(order_id.gte."O,1",or(order_id.gt."O,1",and(order_id.eq."O,1",sku.gt."a\\"\\\\b")))');
  assert.equal(afterKey(['sku'], ['a+b&c d']), 'and=(sku.gt.%22a%2Bb%26c%20d%22)');
  const db = fakeDb({ select: pgrest([1, 2, 3].map(i => ({ brand: 'SP', order_id: 'O' + i, sku: 'x', order_date: '2026-12-02' }))) });
  await new SupabaseInventoryStore(db, { pageSize: 1 }).getOrders('SP', '2026-12-01', '2026-12-31');
  assert.ok(db.calls.length > 1 && db.calls.every((c: any) => /brand=eq\.SP&order_date=gte\.2026-12-01&order_date=lte\.2026-12-31/.test(c.a[1])));
});

test('store: rows written while the pages are being read cannot make a row come back twice or go missing', async () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ brand: 'SP', sku: 'm' + i })), answer = pgrest(rows);
  let page = 0;
  const got = await new SupabaseInventoryStore(fakeDb({ select: (t, q) => { const r = answer(t, q); if (page++ === 0) rows.unshift({ brand: 'SP', sku: 'a0' }, { brand: 'SP', sku: 'a1' }); return r; } }), { pageSize: 4 }).getCatalog('SP');
  assert.deepEqual(got.map(r => r.sku), ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9']);
});

test('store: a page that does not move forward, a repeated row and a row without its key are refused', async () => {
  const same = [{ sku: 'a' }, { sku: 'b' }];
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ select: () => same }), { pageSize: 2 }).getCatalog('SP'), /did not move forward/);
  const pages = [[{ sku: 'a' }, { sku: 'b' }], [{ sku: 'a' }, { sku: 'c' }], []];
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ select: () => pages.shift()! }), { pageSize: 2 }).getCatalog('SP'), /came back twice/);
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ select: () => [{ asin: 'x' }] })).getCatalog('SP'), /without its sku/);
});

test('store: stock rows with different snapshot times (a new set written meanwhile) are refused', async () => {
  const select = () => [{ sku: 'a', data: { SKU: 'a' }, snapshot_at: '2026-12-12T00:00:00Z' }, { sku: 'b', data: { SKU: 'b' }, snapshot_at: '2026-12-12T03:00:00Z' }];
  await assert.rejects(new SupabaseInventoryStore(fakeDb({ select })).getStock('SP'), /SP stock was replaced while it was being read/);
  assert.deepEqual(await new SupabaseInventoryStore(fakeDb()).getStock('SP'), { rows: [], at: null });
});

test('store: stock comes back as the rows and the time of the snapshot; meta round-trips', async () => {
  const db = fakeDb({ select: (t) => (t === 'stock' ? [{ sku: 'a', data: { SKU: 'a' }, snapshot_at: '2026-12-12T00:00:00Z' }, { sku: 'b', data: { SKU: 'b' }, snapshot_at: '2026-12-12T00:00:00Z' }] : t === 'meta' ? [{ value: { x: 1 } }] : []) });
  const s = new SupabaseInventoryStore(db);
  assert.deepEqual(await s.getStock('SP'), { rows: [{ SKU: 'a' }, { SKU: 'b' }], at: '2026-12-12T00:00:00Z' });
  assert.deepEqual(await s.getStock('CPC').then(r => r.rows.length), 2);
  assert.deepEqual(await s.getMeta('status'), { x: 1 });
  await s.setMeta('status', { y: 2 });
  assert.equal(db.calls.at(-1).a[0], 'meta');
  assert.equal(await new SupabaseInventoryStore(fakeDb()).getMeta('none'), null);
  await assert.rejects(s.setMeta('k', undefined), /missing/);
});

test('memory store: the same rules as the database functions (replace window, last duplicate wins, empty refused)', async () => {
  const m = new MemInventoryStore();
  await m.upsertOrders('SP', [ord('1', 'a', '2026-11-01'), ord('2', 'a', '2026-12-02'), ord('3', 'a', '2026-12-03')]);
  await m.upsertOrders('CPC', [ord('9', 'z', '2026-12-02')]);
  assert.equal(await m.replaceOrders('SP', '2026-12-01', [{ ...ord('2', 'a', '2026-12-02'), units: 1 }, { ...ord('2', 'a', '2026-12-02'), units: 5 }, ord('4', 'b', '2026-12-04')]), 2);
  const sp = await m.getOrders('SP', '2026-01-01', '2026-12-31');
  assert.deepEqual(sp.map(r => r.order_id), ['1', '2', '4']);            // 3 was in the window and is gone; 1 is before it and stays
  assert.equal(sp[1].units, 5);                                           // the last duplicate won
  assert.equal((await m.getOrders('CPC', '2026-01-01', '2026-12-31')).length, 1);   // the other brand is untouched
  await assert.rejects(m.replaceOrders('SP', '2026-12-01', []), /empty/);
  await assert.rejects(m.replaceOrders('SP', '2026-12-01', [ord('5', 'a', '2026-11-30')]), /older/);
  assert.equal((await m.getOrders('SP', '2026-01-01', '2026-12-31')).length, 3);     // a refused replace changed nothing
  await assert.rejects(m.setStock('SP', [], '2026-12-12T00:00:00Z'), /empty/);
});
