/* ACTION · BACK TO THE SALES TEAM — send back, cancel, send to PPC again, and the maker's "Seen" (25 Dec).
 *
 * The page (flow/flow-back.js, flowBackWrite) writes the whole pt_orderBook/<row>/ppcBack of every order-book row of the lines
 * picked: { at, by, why, note, doneAt?, doneBy?, doneNote?, seenAt?, seenBy?, log: [the last 20] }. Here, in one transaction, all rows or none:
 *   1. every row is read FRESH by the key the page writes under; a row that is not there is refused (the page would write a new,
 *      nearly empty order-book record at that key)
 *   2. its ppcBack must still be the one the page showed (seen = its three times); the page writes over it
 *   3. back / cancel: only a line PPC has not planned — read fresh; the page looks at what it read earlier
 *   4. a repeat of the same request finds its own entry last in the log and writes nothing again */

import { txKit, CHANGED } from './tx-kit.ts';
import { ppcKey } from './ppc-plan.ts';
import type { FlowDeps } from './flow-fabric-ready.ts';

export const BACK_WHY = ['sku', 'master', 'qty', 'detail', 'customer', 'other'] as const;
export const BACK_MAX_ROWS = 40;
export interface BackRow { row: string; orderNo: string; sku: string; seen: string }
export interface SendBackInput { requestId: string; op: 'back' | 'cancel' | 'again' | 'seen'; rows: BackRow[]; why?: string; note?: string }

const s = (v: unknown) => String(v ?? '').trim();
const UC = (v: unknown) => s(v).toUpperCase();
const ROW_OK = /^[^/.#$[\]]{1,200}$/;
/** What the page saw of a row's ppcBack, in short: any act on it moves one of its times (the page's flowBackSeen). */
export const backSeen = (b: any): string => (b ? [b.at, b.doneAt, b.seenAt].map(v => s(v)).join('|') : '');

export function checkSendBack(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!['back', 'cancel', 'again', 'seen'].includes(x.op)) return 'Unknown operation.';
  if (!Array.isArray(x.rows) || !x.rows.length) return 'Tick at least one line.';
  if (x.rows.length > BACK_MAX_ROWS) return `At most ${BACK_MAX_ROWS} order-book rows at a time.`;
  const once = new Set<string>();
  for (const r of x.rows) {
    if (!r || typeof r !== 'object' || !ROW_OK.test(String(r.row || '')) || !s(r.orderNo) || !s(r.sku) || typeof r.seen !== 'string') return 'A line was sent wrong — refresh the page.';
    if (once.has(r.row)) return 'A line is on the list twice.';
    once.add(r.row);
  }
  if (x.op === 'seen') return '';
  const note = s(x.note);
  if (note.length > 5000) return 'The note is too long.';
  if (x.op === 'back') {
    if (!(BACK_WHY as readonly string[]).includes(x.why)) return 'What is wrong with it? Pick a reason.';
    if (x.why === 'other' && !note) return 'Write why it goes back.';
  }
  if (x.op === 'cancel' && !note) return 'Write why the order is cancelled.';
  if (x.op === 'again' && !note) return 'Say what was put right.';
  return '';
}

const RIGHTS = { back: ['flppc', 'flppcback'], cancel: ['flppccancel'], again: ['flppc', 'so', 'ord', 'shop'] };
const NO_RIGHT = {
  back: 'Sending a line back to the sales team needs the PPC section or the "Back to sales" right.',
  cancel: 'Cancelling an order from PPC needs the "Cancel order" right.',
  again: 'Sending a line to PPC again needs Sales Orders, the Order Console, Shopify Orders or PPC.',
};

export async function sendBack(email: string, x: SendBackInput, d: FlowDeps): Promise<{ ok: true; rows: number; same: number }> {
  const bad = checkSendBack(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor) throw new Error('This is for the office only.');
  if (x.op !== 'seen' && !(pr.admin || (pr.tabs || []).some(t => RIGHTS[x.op as 'back'].includes(t)))) throw new Error(NO_RIGHT[x.op as 'back']);
  const at = new Date(d.now()).toISOString(), me = email.toLowerCase(), note = s(x.note), why = x.op === 'cancel' ? 'cancelled' : s(x.why);
  const act = x.op === 'again' ? 'again' : 'back';
  return d.tx(async sql => {
    const t = txKit(sql), planned = new Set<string>();
    let same = 0;
    /* Seen: the page shows the notice for one own row of a line and then marks every row of that line, so one own row per line is enough. */
    const own = new Set<string>(), marked: BackRow[] = [];
    if (x.op === 'back' || x.op === 'cancel') {
      for (const key of new Set(x.rows.map(r => ppcKey(r.orderNo, r.sku)))) if (await t.get('pt_ppc/' + key)) planned.add(key);
    }
    for (const r of x.rows) {
      const rec = await t.get('pt_orderBook/' + r.row), what = `${UC(r.orderNo)} · ${UC(r.sku)}`;
      if (!rec || typeof rec !== 'object') throw new Error(`${what}: its order-book row is gone — press Refresh.`);
      if (UC(rec.orderNo) !== UC(r.orderNo)) throw new Error(`${what}: that order-book row is of another order now — press Refresh.`);
      if (UC(rec.sku) !== UC(r.sku)) throw new Error(`${what}: that order-book row is of another SKU now — press Refresh.`);   // the plan check below goes by this SKU
      const old = rec.ppcBack || null, log: any[] = old && Array.isArray(old.log) ? old.log : [], last = log[log.length - 1];
      if (backSeen(old) !== r.seen) {
        const mine = x.op === 'seen' ? !!(old && s(old.seenBy).toLowerCase() === me)
          : !!last && last.act === act && s(last.by).toLowerCase() === me && s(last.note) === note && s(last.why) === (x.op === 'again' ? '' : why);
        if (mine) { same++; continue; }
        throw new Error(`${what} was changed by someone else — nothing was saved. Press Refresh and try again.`);
      }
      let next: any;
      if (x.op === 'seen') {
        if (s(rec.addedBy).toLowerCase() === me && old && old.at) own.add(ppcKey(r.orderNo, r.sku));
        marked.push(r);
        next = { ...(old || {}), seenAt: at, seenBy: email };
      } else if (x.op === 'again') {
        next = { ...(old || {}), doneAt: at, doneBy: email, doneNote: note, log: log.slice(-19).concat([{ act: 'again', note, at, by: email }]) };
      } else {
        if (planned.has(ppcKey(r.orderNo, r.sku))) throw new Error(`${what} is planned already — undo its plan first (PPC completed), then send it back.`);
        next = { at, by: email, why, note, log: log.slice(-19).concat([{ act: 'back', why, note, at, by: email }]) };
      }
      if (await t.cas(`pt_orderBook/${r.row}/ppcBack`, old, next) === CHANGED) throw new Error(`${what} was changed by someone else — nothing was saved. Press Refresh and try again.`);
    }
    for (const r of marked) {   // a throw here undoes the whole transaction
      if (!own.has(ppcKey(r.orderNo, r.sku))) throw new Error(`${UC(r.orderNo)} · ${UC(r.sku)}: only who made the order can mark it as seen.`);
    }
    return { ok: true as const, rows: x.rows.length - same, same };
  }, email);
}
