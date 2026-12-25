/* ACTION · CLOSE OR REOPEN SHOPIFY / ONLINE PRODUCTION LINES (25 Dec, lane orders).
 *
 * Page: ERP/frontend/app/src/app/orders/close-lines.js (ordCloseRun, ordReopenRun; also the SHP board's "Ship by MCF" and the filled Excel).
 * A make-to-order line (SHP- / ONL-) ends when production hands it to shipping. This is the other way out: a person closes it, with a reason.
 *   op 'close'   items [{ orderNo, sku, why, note }]  → on every order-book row of the line: shopDoneAt / Why / By / Note / Handed and the log
 *   op 'reopen'  items [{ orderNo, sku }], note       → the same five fields emptied, the log kept and added to
 * Nothing booked against the line is touched. As the page: "shopify" stores what Shopify says (shopSays), "partial" needs something handed over,
 * "other" needs a note, a line production handed over is never reopened.
 *
 * DIFFERENT FROM THE PAGE: the page leaves out the lines it cannot close and closes the rest; here it is all or nothing, and every bad line is
 * named (the page sends only the lines it closes). Read fresh inside the transaction, with the lock the hand-over takes (shp-line), so a line
 * handed over or closed a moment ago is refused. The request's key is on the log entry: a repeat writes nothing. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey } from './tx-kit.ts';
import { s, uc, spKey, spKeySafe, masterOf, piecesOf, type Tx } from './shopify-production.ts';

export const ORD_CLOSE_NO = 'Closing lines needs the Order Console or the Shopify Orders tab.';
export const CLOSE_WHY = ['shopify', 'stock', 'mcf', 'partial', 'cancelled', 'refunded', 'outside', 'duplicate', 'other'];
export const CLOSE_MAX_LINES = 2000;
/** Above this many orders the hand-over records are read once, whole: a read per line would take too long. */
export const CLOSE_READ_WHOLE = 25;

export interface ClosePerms { admin?: boolean; vendor?: boolean; tabs?: string[]; replTabs?: string[] }
export interface CloseDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<ClosePerms | null>;
  now: () => number;
  /** the order line as the page's ordLines() has it (the server's order-lines service, at most 30 s old): only for the pieces of a pack nobody wrote down */
  lineOf?: (orderNo: string, sku: string) => Promise<any>;
}
export interface CloseInput { requestId: string; op: 'close' | 'reopen'; items: { orderNo: string; sku: string; why?: string; note?: string }[]; note?: string }

const isMto = (no: unknown) => /^(SHP|ONL)-/.test(uc(no));
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
/** The rows of a register with the key they are stored under. */
const rowsOf = (v: any): [string, any][] => Object.entries(v && typeof v === 'object' ? v : {}).filter(([, r]) => r && typeof r === 'object') as [string, any][];
const packOf = (m: any) => parseInt(String((m && m.packOf) || '').replace(/[^0-9]/g, ''), 10) || 0;

/** The pieces a line owes, as far as the cap on `handed` needs them. A row says its pieces, or its packs times the master's pieces per pack. Where
 *  neither says, the page reads the pack from the SKU itself (…-12) or its other colours: its own line has the total, believed only while it counts
 *  the same packs. Never a guess of 1 piece a pack: 5 handed over of a set of 12 would be written as 1. */
async function linePieces(t: Tx, d: CloseDeps, it: { no: string; sku: string }, rows: any[], handed: number): Promise<number> {
  const pack = packOf(await masterOf(t, it.sku)), total = rows.reduce((a, r) => a + piecesOf(r, pack), 0);
  /* piecesOf without a pack is the least the line can owe: with that covering what was handed over, the pack changes nothing */
  if (pack || total >= handed || !rows.some(r => piecesOf(r, 2) !== piecesOf(r, 1))) return total;
  const page = d.lineOf ? await d.lineOf(it.no, it.sku) : null;
  const packs = rows.reduce((a, r) => a + (parseInt(r.shopQty, 10) > 0 ? parseInt(r.shopQty, 10) : parseInt(r.qty, 10) || 0), 0);
  if (page && Number(page.packs) === packs && Number(page.qty) >= total) return Number(page.qty);
  throw new Error(`${it.sku} on ${it.no}: the pieces per pack are not known here yet. Try again in a minute.`);
}

export function checkClose(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op !== 'close' && x.op !== 'reopen') return 'Say what to do: close or reopen.';
  if (!Array.isArray(x.items) || !x.items.length) return 'Tick at least one line.';
  if (x.items.length > CLOSE_MAX_LINES) return `Close at most ${CLOSE_MAX_LINES} lines at a time.`;
  const seen = new Set<string>();
  for (const it of x.items) {
    if (!it || typeof it !== 'object' || !uc(it.orderNo) || !uc(it.sku) || s(it.orderNo).length > 120 || s(it.sku).length > 120) return 'A line on the list has no order or SKU.';
    const k = spKey(it.orderNo, it.sku);
    if (seen.has(k)) return `${uc(it.orderNo)} ${uc(it.sku)} is on the list twice.`;
    seen.add(k);
    if (s(it.note).length > 1000) return 'A note is too long.';
  }
  if (x.op === 'reopen' && !s(x.note)) return 'Say why it is reopened.';
  if (s(x.note).length > 1000) return 'The note is too long.';
  return '';
}

export async function closeLines(email: string, x: CloseInput, d: CloseDeps): Promise<any> {
  const bad = checkClose(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email), tabs = ([] as string[]).concat((p && p.tabs) || [], (p && p.replTabs) || []);
  if (!p || p.vendor || !(p.admin === true || tabs.includes('ord') || tabs.includes('shop'))) throw new Error(ORD_CLOSE_NO);
  const now = new Date(d.now()).toISOString(), rk = requestKey(email, 'close-lines', x.requestId), reopen = x.op === 'reopen';
  const items = x.items.map(it => ({ no: uc(it.orderNo), sku: uc(it.sku), why: s(it.why), note: s(it.note), key: spKey(it.orderNo, it.sku) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));                       // one order of locks for everybody
  return d.tx(async sql => {
    const t = txKit(sql);
    for (const it of items) await t.lock('shp-line:' + it.key);
    const orders = [...new Set(items.map(it => it.no))], whole = orders.length > CLOSE_READ_WHOLE;
    const book = new Map<string, [string, any][]>();                  // ORDER__SKU → its rows
    const add = (v: any) => rowsOf(v).forEach(([k, r]) => { const at = spKey(r.orderNo, r.sku); if (!book.has(at)) book.set(at, []); book.get(at)!.push([s(r.id) || k, r]); });
    /* always whole: the database's own filter is exact and would miss a row typed as "shp-1" (the page compares trimmed, in capitals), and it reads
     * the whole register to filter it anyway */
    add(await t.get('pt_orderBook'));
    const prodAll: any = whole ? (await t.get('pt_shopProd')) || {} : null;
    const changes: object[] = [], skipped: string[] = [];
    let lines = 0, repeated = 0;
    for (const it of items) {
      const who = `${it.no} ${it.sku}`, rows = book.get(it.key) || [];
      if (rows.some(([, r]) => arr(r.shopDoneLog).some(e => e && e.requestKey === rk))) { repeated++; continue; }   // this very request, already saved
      if (!reopen && !CLOSE_WHY.includes(it.why)) { skipped.push(`${who}: pick a reason`); continue; }
      if (!reopen && it.why === 'other' && !it.note) { skipped.push(`${who}: "Other" needs a note saying why`); continue; }
      if (!rows.length) { skipped.push(`${who}: not in the order book`); continue; }
      const shut = rows.some(([, r]) => r.shopDoneAt);
      const sp: any = !isMto(it.no) || !spKeySafe(it.key) ? null : whole ? prodAll[it.key] : await t.get('pt_shopProd/' + it.key);
      const handedOver = !!(sp && sp.handedAt);
      const put = (key: string, f: Record<string, unknown>) => Object.entries(f).forEach(([k, v]) => changes.push({ k: 'put', p: `pt_orderBook/${key}/${k}`, v, t: now }));
      if (reopen) {
        if (!shut) { skipped.push(`${who}: not closed by hand or by Shopify`); continue; }
        if (handedOver) { skipped.push(`${who}: production handed it over — that is not undone here`); continue; }
        for (const [key, r] of rows) put(key, { shopDoneAt: null, shopDoneWhy: null, shopDoneBy: null, shopDoneNote: null, shopDoneHanded: null,
          shopDoneLog: arr(r.shopDoneLog).slice(-19).concat([{ act: 'reopen', note: s(x.note), at: now, by: email, was: r.shopDoneWhy || '', requestKey: rk }]) });
        lines++; continue;
      }
      if (!isMto(it.no)) { skipped.push(`${who}: only Shopify and Online lines are closed here`); continue; }
      if (shut || handedOver) { skipped.push(`${who}: already closed`); continue; }
      const says = rows.reduce((a, [, r]) => (r.shopSays ? s(r.shopSays) : a), '');
      if (it.why === 'shopify' && !says) { skipped.push(`${who}: Shopify has not said it is done`); continue; }
      let handed = Number(sp && sp.handedQty) || 0;
      if (handed) handed = Math.min(await linePieces(t, d, it, rows.map(([, r]) => r), handed), handed);   // never more than the line's own pieces (the page: ordHandedOf)
      if (it.why === 'partial' && !handed) { skipped.push(`${who}: nothing handed over yet — pick another reason`); continue; }
      const why = it.why === 'shopify' ? says : it.why;
      for (const [key, r] of rows) put(key, { shopDoneAt: now, shopDoneWhy: why, shopDoneBy: email, shopDoneNote: it.note || null, shopDoneHanded: handed,
        shopDoneLog: arr(r.shopDoneLog).slice(-19).concat([{ act: 'close', why, note: it.note, at: now, by: email, handed, requestKey: rk }]) });
      lines++;
    }
    if (skipped.length) throw new Error(`Nothing was ${reopen ? 'reopened' : 'closed'}: ` + skipped.slice(0, 6).join(' · ') + (skipped.length > 6 ? ` …and ${skipped.length - 6} more` : ''));
    for (let i = 0; i < changes.length; i += 300) await t.save(changes.slice(i, i + 300), 'server · close lines (' + x.op + ')');
    return { ok: true, op: x.op, repeat: lines === 0 && repeated > 0, lines, rows: changes.length / 6 };
  }, email);
}
