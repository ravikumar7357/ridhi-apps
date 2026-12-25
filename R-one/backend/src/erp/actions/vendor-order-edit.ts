/* ACTION · CHANGE ONE VENDOR ORDER (25 Dec) — what the Vendor Orders screen and History do to an order that is already with the vendor.
 *
 * Today (ERP/frontend/app/src/app/vendors/orders/change-remove.js voCancelPicked / voSaveQty / voEditSave / voDeleteOne, and
 * accept-delivery.js vlNoWrite) the page rewrites the whole order from its own copy, minutes old: a delivery the printer recorded
 * meanwhile is undone without a word. The rights are checked in the browser only.
 *
 * Here, in ONE database transaction, as the signed-in person:
 *   cancel / restore   { lines: [{ i, id }] }              the ticked lines of a card; a line with goods delivered is not cancelled
 *   qty                { lines: [{ i, id, qty, was }] }    the quantities typed on a card; only those that changed are sent
 *   save               { cancelled: [i], lines: [{ i, id, qty }], notes, filler }   the dialog, whole
 *   never / arrived    { li, di, id, note, qty, date }     "Didn't arrive" on one delivery nobody has accepted, and taking it back
 *   delete             nothing more                        only while nothing has moved on the order; a copy goes to the recycle bin
 * i = the line's place among the order's lines, id = its lineId: when the two do not belong together the order was changed since it was
 * shown, and nothing is saved. The order is read FRESH and written only if it is still what was read.
 * Safe to repeat: the last requests stay on the order (editKeys), so the same request again writes nothing. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import { jobWorkDeps } from './job-work-deps.ts';
import { capProblems, demandOrders, isPrinting } from './place-vendor-order.ts';
import { vlQtyOf, isFlowOrder, VLOG_NO_ACCEPT, GONE } from './accept-printer-delivery.ts';

export const VOE_NO_CHANGE = 'Only an admin can change a vendor order.';
export const VOE_NO_DELETE = 'Only an admin can delete a vendor order.';
export const VOE_GONE = 'That order is gone — press Refresh.';
export const VOE_MOVED = 'This order was changed by someone else since it was shown — nothing was saved. Press Refresh and look again.';
export const VOE_FLOW = 'Not changed — a Production flow order is received on its RFD challan: PPC · Production flow → Demand → Printed fabric in.';

const OPS = ['cancel', 'restore', 'qty', 'save', 'never', 'arrived', 'delete'] as const;
export interface VoeInput {
  requestId: string; op: (typeof OPS)[number]; vendorCode: string; orderId: string;
  lines?: { i: number; id?: string; qty?: number; was?: number }[];
  cancelled?: number[]; notes?: string; filler?: string;      // save
  li?: number; di?: number; id?: string; note?: string; qty?: number; date?: string;   // never / arrived; qty, date = the delivery as it was shown
}
export interface VoeDeps {
  /** one transaction as the signed-in person (PgDb.tx with asEmail) */
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<{ admin?: boolean; vlogAccept?: boolean; vendor?: boolean } | null>;
  now: () => number;
}
export interface VoeOut { ok: true; op: string; orderNo: string; changed: number; repeat: boolean }

const KEY_OK = /^[^/\s.#$\[\]][^/.#$\[\]]{0,199}$/;
const isPlace = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 5000;
const KEEP_KEYS = 10;

/** Plain-words reason the input cannot be used, or ''. */
export function checkVoe(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!(OPS as readonly string[]).includes(x.op)) return 'What should be done with the order?';
  if (!KEY_OK.test(String(x.vendorCode || '')) || !KEY_OK.test(String(x.orderId || ''))) return 'Which order? (its vendor or its id is missing)';
  const text = (v: unknown, most: number) => v === undefined || (typeof v === 'string' && v.length <= most);
  if (x.op === 'never' || x.op === 'arrived') {
    if (!isPlace(x.li) || !isPlace(x.di)) return 'Which delivery?';
    if ((x.qty !== undefined && (typeof x.qty !== 'number' || !Number.isFinite(x.qty))) || !text(x.date, 40)) return 'The delivery\'s quantity or day is wrong.';
    return text(x.note, 2000) ? '' : 'The note is too long.';
  }
  if (x.op === 'delete') return '';
  if (!Array.isArray(x.lines) || (!x.lines.length && x.op !== 'save')) return 'Tick the line(s) first.';
  const seen = new Set<number>();
  for (const l of x.lines) {
    if (!l || !isPlace(l.i) || seen.has(l.i)) return 'A line on the list is wrong.';
    seen.add(l.i);
    if ((x.op === 'qty' || x.op === 'save') && (typeof l.qty !== 'number' || !Number.isFinite(l.qty) || l.qty < 0)) return `Line ${l.i + 1}: not a quantity.`;
    if (x.op === 'qty' && (typeof l.was !== 'number' || !Number.isFinite(l.was))) return `Line ${l.i + 1}: what was its quantity before?`;
  }
  if (x.op === 'save') {
    if (x.cancelled !== undefined && (!Array.isArray(x.cancelled) || !x.cancelled.every(isPlace))) return 'The list of cancelled lines is wrong.';
    if (!text(x.notes, 5000) || !text(x.filler, 200)) return 'The notes are too long.';
  }
  return '';
}

/* ── the page's helpers, ported exactly (vendor-orders.js) ── */
const linesOf = (o: any): any[] => valuesOf(o?.lines);
const delsOf = (l: any): any[] => valuesOf(l?.deliveries);
const isRunning = (o: any) => o.orderType === 'running';
const qtyOf = (o: any, l: any) => { const n = parseFloat(isRunning(o) ? l.meters : l.qty); return isFinite(n) ? n : 0; };
const doneOf = (l: any) => { const d = delsOf(l); return d.length ? d.reduce((s, x) => s + vlQtyOf(x), 0) : parseFloat(l.vendorQty != null ? l.vendorQty : l.dispatchedQty) || 0; };
const nameOf = (l: any, i: number) => String(l.sku || l.fabricType || 'line ' + (i + 1));

/* Is this a filling order, the only kind that carries a filler (people-pay/printer-rates.js voIsFilling)? By the order's own service; an
 * order with no known service goes by what its vendor is. */
const SERVICES = ['block print', 'digital print', 'screen print', 'marble print', 'embroidery', 'cutting', 'stitching', 'filling'];
const word = (s: unknown) => String(s ?? '').trim().toLowerCase();
export function isFilling(o: any, vendorKind: string): boolean {
  return SERVICES.includes(word(o.service)) ? word(o.service) === 'filling' : word(vendorKind) === 'filling';
}

/** One order after the change, or why not. `grew` = what each SKU gained, for the printer cap. Pure. */
export function planEdit(o: any, x: VoeInput, by: string, nowIso: string, filling: boolean): { next: any; changed: number; grew: { sku: string; qty: number }[] } | { error: string } {
  const lines = linesOf(o).map(l => ({ ...l })), run = isRunning(o), grew: { sku: string; qty: number }[] = [], bad: string[] = [];
  let changed = 0;
  const next: any = { ...o, lines, staffUpdatedAt: nowIso, staffUpdatedBy: by };
  delete next.vendorCode;
  const is = (l: any, id: unknown) => !!l && String(l.lineId ?? '') === String(id ?? '');

  if (x.op === 'never' || x.op === 'arrived') {
    const l = lines[x.li!], dels = l ? delsOf(l).map(d => ({ ...d })) : [], d = dels[x.di!];
    if (!l || !d) return { error: GONE };
    if (!is(l, x.id)) return { error: VOE_MOVED };
    /* The delivery itself has no id: its quantity and day say it is the one that was looked at. */
    if ((x.qty !== undefined && x.qty !== (parseFloat(d.qty) || 0)) || (x.date !== undefined && x.date !== String(d.date ?? ''))) return { error: VOE_MOVED };
    /* ACCEPTED ALREADY: the screen offers "Didn't arrive" only on a delivery nobody has accepted, so an acceptance found here was made since,
     * and it is somebody's count of real goods. It is never thrown away. */
    if (x.op === 'never' && d.ok && isFinite(parseFloat(d.ok.qty))) return { error: VOE_MOVED };
    if (x.op === 'arrived') delete d.no;
    else { d.no = { by, at: nowIso, ...(x.note ? { note: x.note.slice(0, 200) } : {}) }; delete d.ok; }   // an acceptance with no figure is none (vlOk): it goes, as on the page
    l.deliveries = dels;
    l.vendorQty = l.dispatchedQty = dels.reduce((s, y) => s + vlQtyOf(y), 0);
    return { next, changed: 1, grew };
  }

  if (o.status === 'Cancelled') return { error: `Order ${o.orderNo || o.id || ''} is cancelled, so its lines are not changed. Press Refresh.` };
  for (const w of x.lines || []) if (!is(lines[w.i], w.id)) return { error: VOE_MOVED };
  const stop = (l: any, i: number) => { const d = doneOf(l); return d > 0 ? `${nameOf(l, i)}: ${d} already delivered against it` : ''; };

  if (x.op === 'cancel' || x.op === 'restore') {
    const on = x.op === 'cancel';
    for (const { i } of x.lines!) {
      if (!!lines[i].cancelled === on) continue;
      const why = on ? stop(lines[i], i) : '';
      if (why) { bad.push(why); continue; }
      lines[i].cancelled = on; changed++;
    }
    if (bad.length) return { error: `${bad.length} line(s) cannot be cancelled — ${bad.slice(0, 2).join('; ')}${bad.length > 2 ? ` and ${bad.length - 2} more.` : '.'} Nothing was changed.` };
    if (!changed) return { error: on ? 'Those are already cancelled.' : 'Those are not cancelled.' };
    if (!lines.some(l => !l.cancelled)) return { error: 'That would cancel every line. Cancel the whole order instead.' };
    return { next, changed, grew };
  }

  if (x.op === 'save' && x.cancelled) {
    const want = new Set(x.cancelled);
    if (x.cancelled.some(i => !lines[i])) return { error: VOE_MOVED };
    lines.forEach((l, i) => {
      const why = want.has(i) && !l.cancelled ? stop(l, i) : '';
      if (why) { bad.push(why); return; }
      if (!!l.cancelled !== want.has(i)) changed++;
      l.cancelled = want.has(i);                                 // the dialog says it for every line, as the page does
    });
  }
  for (const w of x.lines || []) {
    const l = lines[w.i], was = qtyOf(o, l), v = w.qty!, done = doneOf(l);
    if (l.cancelled) { if (x.op === 'qty') return { error: VOE_MOVED }; continue; }
    if (x.op === 'qty' && was !== w.was) return { error: VOE_MOVED };
    if (v < done) { bad.push(`${nameOf(l, w.i)}: ${done} already delivered, cannot be set to ${v}`); continue; }
    if (v > was) grew.push({ sku: String(l.sku || ''), qty: v - was });
    if (v !== was) changed++;
    if (run) l.meters = v; else l.qty = v;
  }
  if (bad.length) return { error: bad.slice(0, 3).join(' · ') + (bad.length > 3 ? ` And ${bad.length - 3} more.` : '') + ' Nothing was changed.' };
  if (x.op === 'qty') return changed ? { next, changed, grew } : { error: 'Nothing changed.' };
  if (!lines.some(l => !l.cancelled)) return { error: 'Every line is cancelled. Cancel the whole order instead.' };
  next.notes = String(x.notes || '').trim();
  if (filling) { const f = String(x.filler || '').trim(); if (f) next.filler = f; else delete next.filler; }
  return { next, changed, grew };
}

/** The challan that took cloth for one of this order's lines, '' when none (voClothChallanOf + flowChIndex + flowVoLineKeys). Pure. */
export function clothChallanOf(o: any, challans: any): string {
  if (o.flowProg && +o.flowProg.given > 0) return String(((o.flowProg.challans || [])[0] || {}).no || 'an RFD challan');
  const RUF = '~ruffle', keyOf = (p: string) => { const [k, what] = p.split('|'); return what === 'ruffle' && !k!.endsWith(RUF) ? k + RUF : k!; };
  const keys = linesOf(o).flatMap(l => [...String(l.flowPart || '').split('+').filter(Boolean).map(keyOf), ...(l.flowKey ? [String(l.flowKey)] : [])]);
  if (!keys.length) return '';
  const took = new Map<string, string>();
  for (const c of valuesOf(challans)) {
    if (c.cancelled || c.kind === 'emb') continue;               // a cancelled challan gave nothing; embroidery challans are a list of their own
    for (const l of valuesOf(c.lines)) if (l.ruffleOnly || !(c.moved && c.moved[l.key])) took.set(l.ruffleOnly ? l.key + RUF : String(l.key), String(c.no || ''));
  }
  const hit = keys.find(k => took.has(k));
  return hit ? took.get(hit)! || 'an RFD challan' : '';
}

/** Why this order may not be deleted, '' when it may (voDeleteBlocker: nothing that has moved is deleted). Pure. */
export function deleteBlocker(o: any, challans: any): string {
  const dels = linesOf(o).reduce((n, l) => n + delsOf(l).length, 0);
  if (dels) return `${dels} delivery(ies) are recorded against it`;
  const no = clothChallanOf(o, challans);
  if (no) return `cloth has gone to the printer for it on challan ${no}`;
  if (valuesOf(o.vSent).some(s => !s.removed)) return 'the printer has recorded goods as sent on it';
  if (valuesOf(o.vRej).length) return 'goods from it have been rejected';
  return '';
}

export async function vendorOrderEdit(email: string, x: VoeInput, d: VoeDeps): Promise<VoeOut> {
  const wrong = checkVoe(x);
  if (wrong) throw new Error(wrong);
  const p = await d.perms(email), receipt = x.op === 'never' || x.op === 'arrived';
  if (receipt ? !p || p.vendor || !(p.admin || p.vlogAccept) : !p || p.vendor || !p.admin) throw new Error(receipt ? VLOG_NO_ACCEPT : x.op === 'delete' ? VOE_NO_DELETE : VOE_NO_CHANGE);
  if (receipt && isFlowOrder({ id: x.orderId })) throw new Error(VOE_FLOW);
  const now = d.now(), path = `pt_vendorOrders/${x.vendorCode}/${x.orderId}`, key = requestKey(email, 'vendor-order-edit', x.requestId);

  return d.tx(async sql => {
    const t = txKit(sql), o = await t.get(path);
    if (!o || typeof o !== 'object') throw new Error(VOE_GONE);
    const orderNo = String(o.orderNo || o.id || x.orderId), out = { ok: true as const, op: x.op, orderNo };
    const lost = () => new Error(`Order ${orderNo} was changed by someone else just now — nothing was saved. Press Refresh and try again.`);

    if (x.op === 'delete') {
      const why = deleteBlocker(o, await t.get('pt_flowChallans'));
      if (why) throw new Error(`${orderNo} cannot be deleted: ${why}. Cancel it instead — that stops it counting and keeps what moved.`);
      await jobWorkDeps(email, () => now, 'server · vendor orders').recycle(sql, path, o);   // the copy first, as auditTrash makes it
      if (await t.cas(path, o, null) === CHANGED) throw lost();
      return { ...out, changed: 1, repeat: false };
    }

    const keys: string[] = Array.isArray(o.editKeys) ? o.editKeys : [];
    if (keys.includes(key)) return { ...out, changed: 0, repeat: true };
    // the vendor's kind is only needed when the order does not say what it is for
    const kind = x.op === 'save' && !SERVICES.includes(word(o.service)) ? valuesOf(await t.get('pt_masters/vendor')).find(v => String(v.code) === x.vendorCode)?.category : '';
    const plan = planEdit(o, x, email, new Date(now).toISOString(), isFilling(o, kind));
    if ('error' in plan) throw new Error(plan.error);

    /* Raising a quantity answers to the printer cap, as placing one does. Only what is ADDED goes in: what the order holds already is counted
     * among the vendor orders. Every channel, as the page's own check here. */
    if (plan.grew.length && !isRunning(o) && isPrinting(o.service || 'Block print')) {
      const vos: { code: string; name: string; o: any }[] = [];
      for (const [code, orders] of Object.entries((await t.get('pt_vendorOrders')) || {})) for (const v of valuesOf(orders)) vos.push({ code, name: String(v.vendorName || code), o: v });
      const grew = plan.grew.filter(g => g.sku.trim());
      const over = capProblems(grew.map(g => ({ ...g, kind: 'cut' })), await demandOrders(await t.get('pt_salesOrders'), grew.map(g => g.sku), no => t.get('pt_orderBook', 'orderNo', no)), vos);
      if (over.length) throw new Error(`Over the cap: ${over.slice(0, 3).join(' · ')}${over.length > 3 ? ` and ${over.length - 3} more` : ''}. Nothing was changed.`);
    }
    plan.next.editKeys = [...keys, key].slice(-KEEP_KEYS);
    if (await t.cas(path, o, plan.next) === CHANGED) throw lost();
    return { ...out, changed: plan.changed, repeat: false };
  }, email);
}
