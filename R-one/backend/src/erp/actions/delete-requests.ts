/* ACTION · ASKING SALES TO DELETE AN ORDER LINE, AND ANSWERING (25 Dec, lane orders).
 *
 * Page: ERP/frontend/app/src/app/orders/delete-requests.js (odrAskSave, odrDeleteRun → odrDeleteReqs, odrKeepRun).
 *   op 'ask'     lines [{ orderNo, sku }], why → pt_obDeleteReqs/odr_<ORDER_SKU>, status pending. One record per line; an earlier answer is kept on it.
 *   op 'delete'  ids → every order-book row of the line goes, its lines come off the sales order (and are logged there as removedLines), and the
 *                request is filed as deleted. Work already booked (cut, issued, received, pressed) stays.
 *   op 'keep'    ids, note → the request is answered "kept" with the note.
 * Asking needs the Order Console, answering needs Sales Orders; never a vendor.
 *
 * Here: ONE transaction, all or nothing (the page skips lines already asked for and sends only the ones it files). The requests, the order book and
 * the sales orders are read fresh, with the lock the sales-order approval takes. The request's key is on the record: a repeat writes nothing.
 * The line's own figures (quantity, cut, issued …) come from the server's order lines (`lineOf`, at most 30 s old), as the page reads its own list.
 * NOT here: giving back a B2B order's stock at the printer (b2bpsReleaseOnChange), which the page saves by itself afterwards, and the
 * "Sent back by PPC" card (flow/flow-back.js), which deletes a line without a request having been filed first. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey } from './tx-kit.ts';
import { s, uc } from './shopify-production.ts';

export const ODR_NO_ASK = 'Only somebody with the Order Console can ask for a line to be deleted.';
export const ODR_NO_DELETE_RIGHT = 'Only the sales team (the Sales Orders tab) can delete an order line.';
export const ODR_NO_ANSWER = 'Only the sales team (the Sales Orders tab) can answer a request.';
export const ODR_ANSWERED = 'Those requests are no longer waiting — somebody has answered them.';
export const ODR_MAX = 500;

export interface OdrPerms { admin?: boolean; vendor?: boolean; tabs?: string[]; replTabs?: string[] }
/** The order line as the page's ordLines() has it. */
export interface OdrLine { orderNo: string; sku: string; qty?: number; orderDate?: string; articleType?: string; articleSubtype?: string; color?: string; size?: string; src?: string;
  cut?: number; issued?: number; received?: number; pressed?: number }
export interface OdrDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<OdrPerms | null>;
  now: () => number;
  /** the order line as ordLines() has it now (the server's order-lines service); null = no such line */
  lineOf?: (orderNo: string, sku: string) => Promise<OdrLine | null>;
}
export interface OdrInput { requestId: string; op: 'ask' | 'delete' | 'keep'; lines?: { orderNo: string; sku: string }[]; why?: string; ids?: string[]; note?: string }

/** page: odrId */
export const odrId = (no: unknown, sku: unknown) => 'odr_' + (uc(no) + '_' + uc(sku)).replace(/[.#$[\]/\s]/g, '-');
const listOf = (v: any): any[] => (Array.isArray(v) ? v : Object.values(v && typeof v === 'object' ? v : {})).filter(Boolean);
const work = (l: any) => ({ cut: +l.cut || 0, issued: +l.issued || 0, received: +l.received || 0, pressed: +l.pressed || 0 });

export function checkOdr(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op === 'ask') {
    if (!s(x.why)) return 'Say why — the sales team has to decide from that.';
    if (s(x.why).length > 1000) return 'The reason is too long.';
    if (!Array.isArray(x.lines) || !x.lines.length) return 'Tick the line(s) first.';
    if (x.lines.length > ODR_MAX) return `Ask for at most ${ODR_MAX} lines at a time.`;
    const seen = new Set<string>();
    for (const l of x.lines) {
      if (!l || typeof l !== 'object' || !uc(l.orderNo) || !uc(l.sku) || s(l.orderNo).length > 120 || s(l.sku).length > 120) return 'A line on the list has no order or SKU.';
      if (seen.has(odrId(l.orderNo, l.sku))) return `${uc(l.orderNo)} ${uc(l.sku)} is on the list twice.`;
      seen.add(odrId(l.orderNo, l.sku));
    }
    return '';
  }
  if (x.op !== 'delete' && x.op !== 'keep') return 'Say what to do: ask, delete or keep.';
  if (!Array.isArray(x.ids) || !x.ids.length) return 'Tick at least one request.';
  if (x.ids.length > ODR_MAX) return `Answer at most ${ODR_MAX} requests at a time.`;
  if (!x.ids.every((i: any) => typeof i === 'string' && /^odr_[^/]{1,250}$/.test(i)) || new Set(x.ids).size !== x.ids.length) return 'Which requests?';
  if (x.op === 'keep' && !s(x.note)) return 'Say why these lines stay — production asked for a reason, and gets one back.';
  if (s(x.note).length > 1000) return 'The note is too long.';
  return '';
}

export async function deleteRequests(email: string, x: OdrInput, d: OdrDeps): Promise<any> {
  const p = await d.perms(email), tabs = ([] as string[]).concat((p && p.tabs) || [], (p && p.replTabs) || []);
  const may = (tab: string) => !!p && !p.vendor && (p.admin === true || tabs.includes(tab));
  if (x && x.op === 'ask' && !may('ord')) throw new Error(ODR_NO_ASK);
  if (x && x.op !== 'ask' && !may('so')) throw new Error(x.op === 'keep' ? ODR_NO_ANSWER : ODR_NO_DELETE_RIGHT);
  const bad = checkOdr(x);
  if (bad) throw new Error(bad);
  if (x.op === 'ask' && !d.lineOf) throw new Error('The order lines are not switched on on this server yet, so a request cannot be filed here — nothing was saved.');
  const now = new Date(d.now()).toISOString(), rk = requestKey(email, 'delete-requests', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql), changes: object[] = [], put = (path: string, v: unknown) => changes.push({ k: 'put', p: path, v, t: now });
    if (x.op === 'ask') {
      const lines = x.lines!.map(l => ({ no: uc(l.orderNo), sku: uc(l.sku), id: odrId(l.orderNo, l.sku) })).sort((a, b) => (a.id < b.id ? -1 : 1));
      for (const l of lines) await t.lock('odr:' + l.id);
      let repeated = 0;
      for (const l of lines) {
        const old: any = await t.get('pt_obDeleteReqs/' + l.id);
        if (old && old.requestKey === rk) { repeated++; continue; }
        if (old && old.status === 'pending') throw new Error(`${l.no} ${l.sku} has already been asked for — nothing was sent.`);
        const line = await d.lineOf!(l.no, l.sku);
        if (!line) throw new Error(`${l.no} ${l.sku} is not in the order book any more — nothing was sent.`);
        put('pt_obDeleteReqs/' + l.id, { id: l.id, status: 'pending', orderNo: l.no, sku: l.sku, qty: Number(line.qty) || 0, orderDate: line.orderDate || '',
          articleType: line.articleType || '', articleSubtype: line.articleSubtype || '', color: line.color || '', size: line.size || '', src: line.src || '',
          work: work(line), why: s(x.why), by: email, at: now, requestKey: rk,
          ...(old ? { previous: (Array.isArray(old.previous) ? old.previous : []).concat({ status: old.status, why: old.why || '', by: old.by || '', at: old.at || '',
            answeredBy: old.answeredBy || '', answeredAt: old.answeredAt || '', note: old.note || '' }) } : {}) });
      }
      await t.save(changes, 'server · ask to delete order lines');
      return { ok: true, op: x.op, repeat: !changes.length && repeated > 0, asked: changes.length };
    }

    const ids = x.ids!.slice().sort(), reqs: any[] = [];
    for (const id of ids) await t.lock('odr:' + id);
    let repeated = 0;
    for (const id of ids) {
      const r: any = await t.get('pt_obDeleteReqs/' + id);
      if (r && r.answerKey === rk) { repeated++; continue; }
      if (!r || r.status !== 'pending') throw new Error(ids.length > 1 ? `${ODR_ANSWERED} (${id.slice(4)}) Nothing was saved.` : ODR_ANSWERED);
      reqs.push({ ...r, id });
    }
    if (!reqs.length) return { ok: true, op: x.op, repeat: repeated > 0, answered: 0 };
    if (x.op === 'keep') {
      for (const r of reqs) put('pt_obDeleteReqs/' + r.id, { ...r, status: 'kept', answeredBy: email, answeredAt: now, note: s(x.note), answerKey: rk });
      await t.save(changes, 'server · keep order lines');
      return { ok: true, op: x.op, repeat: false, answered: reqs.length };
    }

    const orders = [...new Set(reqs.map(r => uc(r.orderNo)))].sort();
    for (const no of orders) await t.lock('approve-sales-order|' + no);          // the approval of this order writes the same lines
    const book = new Map<string, [string, any][]>(), so = new Map<string, { lines: any[]; removed: any[]; changed: boolean }>();
    /* the order book once, whole, compared as the page does (trimmed, capitals): the database's own filter is exact and would leave a row typed
     * as "b2b-1" behind; it reads the whole register to filter it anyway */
    for (const no of orders) book.set(no, []);
    for (const [key, r] of Object.entries<any>((await t.get('pt_orderBook')) || {})) { const rows = r && book.get(uc(r.orderNo)); if (rows) rows.push([key, r]); }
    for (const no of orders) {
      const o: any = no.includes('/') ? null : await t.get('pt_salesOrders/' + no);
      if (o && typeof o === 'object' && (o.lines || o.status)) so.set(no, { lines: listOf(o.lines), removed: Array.isArray(o.removedLines) ? o.removedLines.slice() : [], changed: false });
    }
    let rowsGone = 0, pieces = 0;
    const noOrder: string[] = [];
    for (const r of x.ids!.map(id => reqs.find(q => q.id === id)).filter(Boolean)) {   // in the order they were ticked: removedLines keeps it
      const no = uc(r.orderNo), sku = uc(r.sku), rows = book.get(no)!.filter(([, b]) => uc(b.sku) === sku);
      for (const [key] of rows) put('pt_orderBook/' + key, null);
      rowsGone += rows.length;
      const o = so.get(no); let q = 0;
      if (!o) noOrder.push(no);
      else {
        const hit = o.lines.filter(l => uc(l.sku) === sku);
        q = hit.reduce((a, l) => a + (parseFloat(l.qty) || 0), 0);
        if (hit.length) {
          o.lines = o.lines.filter(l => uc(l.sku) !== sku);
          o.removed.push({ sku, qty: q, at: now, by: email, reqId: r.id, why: r.why || '', askedBy: r.by || '' });
          o.changed = true; pieces += q;
        }
      }
      const live = d.lineOf ? await d.lineOf(no, sku) : null;
      put('pt_obDeleteReqs/' + r.id, { ...r, status: 'deleted', answeredBy: email, answeredAt: now, obRowsRemoved: rows.length, soQtyRemoved: q, workAtDelete: work(live || r.work || {}), answerKey: rk });
    }
    for (const [no, o] of so) if (o.changed) {
      put(`pt_salesOrders/${no}/lines`, o.lines); put(`pt_salesOrders/${no}/removedLines`, o.removed); put(`pt_salesOrders/${no}/updatedAt`, now);
    }
    await t.save(changes, 'server · delete order lines');
    return { ok: true, op: x.op, repeat: false, answered: reqs.length, rowsGone, pieces, notSalesOrders: [...new Set(noOrder)] };
  }, email);
}
