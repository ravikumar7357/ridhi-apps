/* ACTION · RESERVE / RELEASE THE ACCESSORIES OF A PLANNED LINE (25 Dec).
 *
 * The page (flow/flow-demand.js, flowReserve / flowUnreserve) writes pt_accReserve/<line> = { orderNo, sku, items: { CODE: qty }, at, by }, all of
 * the accessories the plan raised or none, and takes the record away to let go. Two reservations at once are kept apart there by a
 * counter (pt_flowRev/acc); here by a lock, with the plan, the shelf and the other reservations read FRESH in the same transaction.
 *   shelf   the movements added up (accBalance, the page's ptAccBalance)
 *   held    every reservation × the share of its line not yet issued, rounded up; a line that is gone, or is finished (handed
 *           over, or an own-stock line all in India stock) and dated more than a week ago, holds nothing — as on the page,
 *           which counts the lines it shows
 * The order line (qty, issued) comes from deps.lineOf, the same one Complete from stock uses. Without it a reservation is refused in
 * plain words: guessing what is held could promise the same zips twice. Letting go needs no figures. */

import { txKit, valuesOf, CHANGED } from './tx-kit.ts';
import { accBalance, accCode } from './accessories.ts';
import { ppcKey } from './ppc-plan.ts';
import { ptIsoDate } from '../rules-biz/fba-dispatch.ts';
import type { FlowDeps } from './flow-fabric-ready.ts';

export interface AccReserveInput { requestId: string; op: 'reserve' | 'release'; key: string; orderNo: string; sku: string; expectAt: string | null }
export interface AccLine { qty?: number; issued?: number; cut?: number; handedAt?: string; shopDoneAt?: string; orderDate?: string }
export interface AccReserveDeps extends FlowDeps { lineOf?: (orderNo: string, sku: string) => Promise<AccLine | null> }
export const NO_ACC_RIGHT = 'Reserving accessories needs the Demand (Accessories) section. Ask an admin to give your account access to it.';

const s = (v: unknown) => String(v ?? '').trim();
const UC = (v: unknown) => s(v).toUpperCase();
const CHANGED_SAY = 'The reservation of this line was changed by someone else — nothing was saved. Press Refresh and try again.';

export function checkAccReserve(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op !== 'reserve' && x.op !== 'release') return 'Unknown operation.';
  if (!s(x.orderNo) || !s(x.sku)) return 'Which line?';
  if (x.key !== ppcKey(x.orderNo, x.sku)) return 'The line does not match its order — refresh the page.';
  if (x.expectAt !== null && typeof x.expectAt !== 'string') return 'The page did not say what it showed — refresh the page.';
  return '';
}

/** The accessories a plan raises, added up by code (the page's flowReserve). */
export function planItems(plan: any): Record<string, number> {
  const items: Record<string, number> = {};
  for (const a of Array.isArray(plan?.acc) ? plan.acc : []) if (a && a.code && +a.qty > 0) items[accCode(a.code)] = (items[accCode(a.code)] || 0) + +a.qty;
  return items;
}
/** The share of a line not yet issued: 0 for a line with no quantity. */
export const leftShare = (l: AccLine | null): number => { const q = +(l?.qty ?? 0) || 0; return q > 0 ? Math.max(0, 1 - Math.max(0, Math.min(q, +(l?.issued ?? 0) || 0)) / q) : 0; };
/** An embroidery VENDOR's line has no karigar: what is cut is what is issued (the page's flowState). */
const byEmbVendor = (p: any) => !!(p && p.route === 'emb' && p.emb && p.emb.code && p.emb.code !== 'EMBDEPT');
const issuedOf = (l: AccLine | null, p: any): AccLine | null => (l && byEmbVendor(p) ? { ...l, issued: l.cut } : l);

export async function reserveAccessories(email: string, x: AccReserveInput, d: AccReserveDeps): Promise<{ ok: true; repeat: boolean; items?: Record<string, number> }> {
  const bad = checkAccReserve(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor || !(pr.admin || (pr.tabs || []).includes('flacc'))) throw new Error(NO_ACC_RIGHT);
  if (x.op === 'reserve' && !d.lineOf) throw new Error('The order lines are not on this server yet, so accessories cannot be reserved here — nothing was saved.');
  const now = d.now(), at = new Date(now).toISOString();
  return d.tx(async sql => {
    const t = txKit(sql), path = 'pt_accReserve/' + x.key;
    await t.lock('acc-reserve');                              // the shelf is shared: one reservation at a time
    if (x.op === 'release') {
      const cur = await t.get(path);
      if (!cur) return { ok: true as const, repeat: true };   // let go already
      if ((cur.at ?? null) !== x.expectAt) throw new Error(CHANGED_SAY);
      if (await t.cas(path, cur, null) === CHANGED) throw new Error(CHANGED_SAY);
      return { ok: true as const, repeat: false };
    }
    const all: Record<string, any> = (await t.get('pt_accReserve')) || {}, cur = all[x.key] || null;
    const plan = await t.get('pt_ppc/' + x.key), items = planItems(plan), codes = Object.keys(items);
    if (!plan) throw new Error('This line has no plan any more — press Refresh.');
    if (!codes.length) throw new Error('Nothing to reserve: the plan raised no accessory from the shelf.');
    if ((cur?.at ?? null) !== x.expectAt) {
      if (cur && s(cur.by).toLowerCase() === email.toLowerCase() && JSON.stringify(Object.entries(cur.items || {}).sort()) === JSON.stringify(Object.entries(items).sort())) return { ok: true as const, repeat: true, items };
      throw new Error(CHANGED_SAY);
    }
    const line = await d.lineOf!(UC(x.orderNo), UC(x.sku));
    if (!line) throw new Error('That order line is not on the order book any more — press Refresh.');
    const left = leftShare(issuedOf(line, plan));

    const held: Record<string, number> = {}, weekAgo = new Date(now - 7 * 864e5).toISOString().slice(0, 10);
    let plans: Record<string, any> | null = null;                // read once, and only if some line needs its route
    const stores = new Map<string, any[]>();                     // the India ledger of a SKU, read once, and only for an old line
    const inIndia = async (orderNo: unknown, sku: unknown) => {
      const S = UC(sku);
      if (!stores.has(S)) stores.set(S, valuesOf(await t.get('pt_fgiLedger', 'sku', S)).filter(f => UC(f.sku) === S));
      return stores.get(S)!.filter(f => UC(f.orderNo) === UC(orderNo) && (f.txnType === 'RECEIVE' || (f.txnType === 'TRANSFER_IN' && f.confirmed === true && f.reversed !== true)))
        .reduce((a, f) => a + (+f.qty || 0), 0);
    };
    for (const [key, r] of Object.entries(all)) {
      const mine = Object.entries((r && r.items) || {}).map(([c, n]) => [accCode(c), +(n as number) || 0] as const).filter(([c, n]) => n > 0 && codes.includes(c));
      if (!mine.length) continue;
      const l = await d.lineOf!(r.orderNo, r.sku);
      if (!l) continue;
      const old = !(ptIsoDate(l.orderDate) >= weekAgo);          // the order book's own text: it may be written day first
      if (old && (l.handedAt || l.shopDoneAt)) continue;
      let share = leftShare(l);
      if ((+(l.cut ?? 0) || 0) !== (+(l.issued ?? 0) || 0) && (share > 0 || leftShare({ ...l, issued: l.cut }) > 0)) {
        plans ??= ((await t.get('pt_ppc')) || {}) as Record<string, any>;
        share = leftShare(issuedOf(l, plans[key]));
      }
      if (!(share > 0)) continue;
      if (old && !/^(SHP|ONL)-/.test(UC(r.orderNo)) && (await inIndia(r.orderNo, r.sku)) >= (+(l.qty ?? 0) || 0)) continue;   // made to order waits for its hand-over
      for (const [c, n] of mine) held[c] = (held[c] || 0) + Math.ceil(n * share);
    }
    const ledger = valuesOf(await t.get('pt_accLedger'));
    const short = codes.map(c => ({ c, need: Math.ceil(items[c] * left), free: accBalance(ledger, c) - (held[c] || 0) })).filter(z => z.need > 0 && z.free < z.need);
    if (short.length) throw new Error('Short: ' + short.map(z => `${z.c} needs ${z.need}, ${Math.max(0, z.free)} free`).join(' · ') + ' — buy or free some first.');
    if (await t.cas(path, cur, { orderNo: x.orderNo, sku: UC(x.sku), items, at, by: email }) === CHANGED) throw new Error(CHANGED_SAY);
    return { ok: true as const, repeat: false, items };
  }, email);
}
