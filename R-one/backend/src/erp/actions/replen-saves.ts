/* ACTIONS · THE REPLENISHMENT SCREEN'S SAVES, WHERE THE PAGE KEEPS THEM TODAY (25 Dec).
 *
 * repl-status, proj-overrides and purchase-orders write registers of their own (rp_…) that nothing has been copied to and no screen reads.
 * The page keeps the same things in Firestore documents, which ERP data holds under fs/<collection>/<document>/<field>/<key>. The three
 * actions here write exactly those places, so the page's save and the server's can be laid beside each other without moving any data:
 *
 *   replen-notes        status   { sku, value }   fs/repl/prodstatus/statusOverride/<SKU>      blank = back to Auto
 *                       hidden   { map }          fs/repl/prodstatus/hidden/<SKU>              1 = hidden, null = shown again
 *   replen-projection   cells    { map }          fs/repl/projoverride/map/<SKU>|<YYYY-MM>     typed cell, uploaded month or cleared month; null = calculated again
 *   replen-po           add      { po }           fs/po/<new id>                               a new purchase order ("Create PO from view")
 *
 * A month is cleared by naming its numbers (null each), never by "the month": the server would also remove what somebody typed after the
 * person's screen was read, and nobody was asked about that.
 * Rights are the database's own for these places (core.fs_can, rules-biz/access.ts), checked first so the answer is in plain words.
 * SAFE TO REPEAT: a new order's id comes from the request, so a repeat finds it and writes nothing. The other two leave their request's key in
 * the document's own `requestKey` list (the last RS_KEEP_KEYS), so a late repeat never lays an old value over a newer one. The page's check
 * does not compare that name. A place that already holds the value is written again, as the page does.
 * One value per place, so two people changing two SKUs never touch each other's. A SKU with "/" is refused: the "/" would cut its place in two. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey } from './tx-kit.ts';
import { poDateOrderErr } from './purchase-orders.ts';

export interface ReplenPerms { admin?: boolean; vendor?: boolean; repl?: boolean; replProj?: boolean; replTabs?: string[]; [k: string]: unknown }
export interface ReplenDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<ReplenPerms | null>;
  now: () => number;
}

export const RS_STATUSES = ['Listed', 'Need Listing', 'Discontinue', 'Use In Mix'];
export const RS_MAX_KEYS = 5000, RS_MAX_LINES = 5000, RS_KEEP_KEYS = 100;
/** core.rt_save takes at most 2,000 changes in one call; several calls in one transaction are still all or nothing. */
const AT_ONCE = 1000;
const NO_NOTES = 'Changing Replenishment notes needs access to Replenishment. Ask an admin.';
const NO_PROJ = 'You do not have permission to change projections. Ask an admin for "Edit projections".';
const NO_PO = 'Making a purchase order needs access to Replenishment. Ask an admin.';
/* the same lists as rules-biz/access.ts (and core.fs_can): a person with only the shop screens may not write here */
const FULL_TABS = ['repl', 'article', 'target', 'top', 'prod', 'follow', 'india'];
const SHOP_ONLY = ['shop', 'adj', 'shopify', 'shopprod', 'shopret', 'shopbkt'];

const s = (v: unknown) => String(v == null ? '' : v).trim();
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const skuOk = (k: string) => k.length > 0 && k.length <= 100 && !k.includes('/') && k === k.trim().toUpperCase();
const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const BAD_SKU = (k: string) => `"${k.slice(0, 40)}" is not a SKU that can be saved (capital letters, up to 100 characters, no "/").`;

function sent(x: any): asserts x is Record<string, any> {
  if (!isObj(x)) throw new Error('Nothing was sent.');
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) throw new Error('The request has no id (requestId). Refresh the page and try again.');
}
/** The keys of a map that was sent, never none and never too many. */
function keysOf(map: unknown): string[] {
  const keys = isObj(map) ? Object.keys(map) : [];
  if (!keys.length) throw new Error('There is nothing to save.');
  if (keys.length > RS_MAX_KEYS) throw new Error(`Too many in one go: ${RS_MAX_KEYS} at most.`);
  return keys;
}
const tabsOf = (p: ReplenPerms) => (Array.isArray(p.replTabs) ? p.replTabs : []);
/** One document as ERP data holds it now, read as the signed-in person. */
const fsDoc = async (sql: Sql, coll: string, id: string): Promise<any> => ((await sql.query('select core.fs_get($1, $2) as v', [coll, id])) as any[])[0]?.v ?? null;
const patch = (p: string, v: unknown) => ({ k: 'patch', p, v });
/** May this person read (and write) the whole Replenishment side: core.fs_can's rule for repl/projoverride and po. */
const fullRepl = (p: ReplenPerms) => p.admin === true || (p.repl === true && (!tabsOf(p).length || tabsOf(p).some(t => FULL_TABS.includes(t))));

/** Writes changes inside fs/repl/<id> once per request. False = this very request was saved before, nothing written.
 *  `mayRead` false: a person who may type projections but not read them has no lasting check, only the door's own (reading would refuse their save). */
async function saveOnce(sql: Sql, name: string, email: string, x: any, id: string, changes: object[], mayRead: boolean): Promise<boolean> {
  const t = txKit(sql), key = requestKey(email, name, x.requestId), all = [...changes];
  await t.lock('replen:' + id);
  if (mayRead) {
    const had = ((await sql.query(`select core.fs_get($1, $2) -> 'requestKey' as v`, ['repl', id])) as any[])[0]?.v, keys: unknown[] = Array.isArray(had) ? had : [];
    if (keys.includes(key)) return false;
    all.push(patch(`fs/repl/${id}/requestKey`, [...keys, key].slice(-RS_KEEP_KEYS)));
  }
  for (let i = 0; i < all.length; i += AT_ONCE) await t.save(all.slice(i, i + AT_ONCE), 'replenishment');
  return true;
}

/** The production status picked for a SKU, and the hidden list. */
export async function replenNotes(email: string, x: any, d: ReplenDeps): Promise<any> {
  sent(x);
  const changes: object[] = [];
  if (x.op === 'status') {
    if (typeof x.sku !== 'string' || !skuOk(x.sku)) throw new Error(BAD_SKU(s(x.sku)));
    const v = s(x.value);
    if (v && !RS_STATUSES.includes(v)) throw new Error(`"${v.slice(0, 40)}" is not a status: use ${RS_STATUSES.join(', ')}, or blank for Auto.`);
    changes.push(patch('fs/repl/prodstatus/statusOverride/' + x.sku, v || null));
  } else if (x.op === 'hidden') {
    for (const k of keysOf(x.map)) {
      if (!skuOk(k)) throw new Error(BAD_SKU(k));
      if (x.map[k] !== 1 && x.map[k] !== null) throw new Error('A SKU is either hidden (1) or shown again (null).');
      changes.push(patch('fs/repl/prodstatus/hidden/' + k, x.map[k]));
    }
  } else throw new Error('Say what to do: status or hidden.');
  const p = await d.perms(email), tabs = p ? tabsOf(p) : [];
  if (!p || p.vendor || !(p.admin === true || (p.repl === true && !(tabs.length && tabs.every(t => SHOP_ONLY.includes(t)))))) throw new Error(NO_NOTES);
  return d.tx(async sql => (await saveOnce(sql, 'replen-notes', email, x, 'prodstatus', changes, true)
    ? { ok: true, op: x.op, n: changes.length } : { ok: true, op: x.op, n: 0, repeat: true }), email);
}

/** Projections typed by hand: one cell, an uploaded month, or a month cleared (its numbers named, null each). */
export async function replenProjection(email: string, x: any, d: ReplenDeps): Promise<any> {
  sent(x);
  if (x.op !== 'cells') throw new Error('Only typed projections (cells) are saved here.');
  const keys = keysOf(x.map);
  for (const k of keys) {
    const i = k.lastIndexOf('|'), v = x.map[k];
    if (i < 0 || !skuOk(k.slice(0, i))) throw new Error(BAD_SKU(i < 0 ? k : k.slice(0, i)));
    if (!MONTH.test(k.slice(i + 1))) throw new Error(`"${k.slice(i + 1).slice(0, 20)}" is not a month (YYYY-MM).`);
    if (v !== null && !(Number.isSafeInteger(v) && v >= 0)) throw new Error(`${k.slice(0, i)}: a projection is a whole number, 0 or more.`);
  }
  const p = await d.perms(email);
  if (!p || p.vendor || !(p.admin === true || p.replProj === true)) throw new Error(NO_PROJ);
  const at = 'fs/repl/projoverride', changes = [...keys.map(k => patch(`${at}/map/${k}`, x.map[k])), patch(at + '/by', email), patch(at + '/at', new Date(d.now()).toISOString())];
  return d.tx(async sql => (await saveOnce(sql, 'replen-projection', email, x, 'projoverride', changes, fullRepl(p))
    ? { ok: true, op: x.op, n: keys.length } : { ok: true, op: x.op, n: 0, repeat: true }), email);
}

/** A quantity as the page reads it: blank or no number = 0. */
const num = (v: unknown) => Number(v) || 0;
const oneOf = (v: unknown, list: string[], what: string): string => { const t = s(v); if (!list.includes(t)) throw new Error(`Pick the ${what}.`); return t; };
function dayOf(v: unknown, what: string): string {
  const t = s(v);
  if (t && !(/^\d{4}-\d\d-\d\d$/.test(t) && !isNaN(Date.parse(t)) && new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) === t)) throw new Error(`The ${what} date is not a date.`);
  return t;
}
/** The record of a new purchase order, as purchase-orders.js pmSave writes it. Throws the reason it cannot be saved. */
export function replenPoRecord(po: any): Record<string, any> {
  if (!isObj(po)) throw new Error('Nothing was sent.');
  const supplier = s(po.supplier);
  if (!supplier) throw new Error('Enter a supplier.');
  if (supplier.length > 200) throw new Error('The supplier name is too long.');
  if (!Array.isArray(po.lines) || !po.lines.length) throw new Error('Add at least one line.');
  if (po.lines.length > RS_MAX_LINES) throw new Error(`A purchase order holds at most ${RS_MAX_LINES} lines: split it.`);
  const orderDate = dayOf(po.orderDate, 'order'), eta = dayOf(po.eta, 'delivery'), late = poDateOrderErr([['Order', orderDate], ['Delivery', eta]]);
  if (late) throw new Error(late);
  const lines = po.lines.map((l: any, i: number) => {
    if (!isObj(l) || !s(l.sku) || s(l.sku).length > 100) throw new Error(`Line ${i + 1}: put in the SKU.`);
    const airQty = num(l.airQty), seaQty = num(l.seaQty), qty = l.airQty != null || l.seaQty != null ? airQty + seaQty : num(l.qty);
    if (airQty < 0 || seaQty < 0 || !(qty > 0)) throw new Error(`${s(l.sku)}: put in an Air or Sea quantity above 0.`);
    if (![airQty, seaQty, qty].every(Number.isSafeInteger)) throw new Error(`${s(l.sku)}: quantities are whole pieces.`);
    return { sku: String(l.sku), subcat: String(l.subcat || '').slice(0, 40), color: String(l.color || '').slice(0, 40), size: String(l.size || '').slice(0, 30), airQty, seaQty, qty };
  });
  return { brand: oneOf(po.brand, ['SP', 'CPC'], 'brand'), supplier, mode: oneOf(po.mode, ['sea', 'air'], 'mode'), orderDate, eta,
    priority: oneOf(po.priority, ['high', 'medium', 'low'], 'priority'), status: oneOf(po.status, ['draft', 'ordered', 'transit', 'received', 'cancelled'], 'status'),
    note: s(po.note).slice(0, 500), lines, followups: [] };
}

/** A new purchase order. */
export async function replenPo(email: string, x: any, d: ReplenDeps): Promise<any> {
  sent(x);
  if (x.op !== 'add') throw new Error('Only a new purchase order is saved here.');
  const rec = replenPoRecord(x.po);
  const p = await d.perms(email);
  if (!p || p.vendor || !fullRepl(p)) throw new Error(NO_PO);
  const id = 'po' + requestKey(email, 'replen-po', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('replen:po:' + id);
    if (await fsDoc(sql, 'po', id) != null) return { ok: true, id, repeat: true };       // this very request was saved before
    await t.save([{ k: 'put', p: 'fs/po/' + id, v: { ...rec, by: email, at: new Date(d.now()).toISOString() } }], 'replenishment');
    return { ok: true, id };
  }, email);
}
