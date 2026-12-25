/* ACTION · RECEIVE ON A CHALLAN — printed fabric (or pieces) back from the printer against one RFD challan (28 Nov).
 *
 * Today (Replenish-App/src/app/flow/flow-receive.js, flowReceiveOpen → "Received") the page checks "never more than
 * was given" against ITS OWN COPY of the challan, which can be minutes old, and two people receiving on one challan at
 * the same moment can both pass the check.
 *
 * Here, in ONE database transaction as the signed-in person (24 Dec; until then it was two calls outside a transaction, so it could
 * not be tried without saving), the server reads the challan FRESH, checks against what is really there, and writes with
 * compare-and-set (core.rt_cas): the challan is written only if nobody changed it since it was read. If somebody did, it reads
 * again and checks again (up to 3 times). The receipt and the "closed" mark go in that one write.
 *
 * Same rules as the page: pieces are whole and never come over; cloth may come up to 10% over what was given;
 * a moved line takes nothing; when every line is back the challan closes ("all received"). A receipt typed for any day but today is
 * saved on TODAY and carries the typed day as a request for accounts (dateAsk, 23 Nov); never after today, never before the challan. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, CHANGED } from './tx-kit.ts';

export interface ReceiveInput {
  requestId: string;
  no: string;                         // the challan number, e.g. RFD-202611-007
  date: string;                       // the day the person typed, YYYY-MM-DD
  items: Record<string, number>;      // line key → metres (cloth) or pieces received now
  notCame?: string[];                 // lines crossed "not received this time"
  note?: string;
}

const CLOTH_OVER = 0.1;               // Ravi, 21 Nov: cloth may come 10% over
const r2 = (n: number) => Math.round((+n || 0) * 100) / 100;
const NO_OK = /^T?RFD-\d{6}-\d{3,}$/;

export const unitOf = (l: any): 'pcs' | 'm' => (l && l.print && l.print.kind === 'sku' ? 'pcs' : 'm');
export const sentOf = (l: any) => (unitOf(l) === 'pcs' ? (+l.pcs || 0) : (+l.metres || 0));
export const movedOf = (c: any, l: any) => !!(c && l && !l.ruffleOnly && c.moved && c.moved[l.key]);
export function receivedSoFar(c: any): Record<string, number> {
  const out: Record<string, number> = {};
  for (const rc of Object.values(c?.receipts || {}) as any[]) {
    for (const [k, m] of Object.entries(rc?.items || {})) out[k] = r2((out[k] || 0) + (+(m as number) || 0));
  }
  return out;
}

/** Plain-words reason the input cannot be used, or ''. */
export function checkReceiveInput(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!NO_OK.test(String(x.no || ''))) return 'Which challan? The number looks wrong.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date || ''))) return 'The date must look like 2026-11-28.';
  if (!x.items || typeof x.items !== 'object' || Array.isArray(x.items)) return 'Type what came back for at least one line.';
  if (Object.values(x.items).some(v => !Number.isFinite(Number(v)) || Number(v) < 0)) return 'Quantities must be numbers, 0 or more.';
  if (!Object.values(x.items).some(v => Number(v) > 0)) return 'Type what came back for at least one line.';
  if (String(x.note ?? '').length > 5000) return 'The note is too long.';
  if (x.notCame !== undefined && (!Array.isArray(x.notCame) || x.notCame.some((k: unknown) => typeof k !== 'string'))) return 'The "not received" list is wrong.';
  return '';
}

/** The challan after this receipt, or a plain reason it cannot be received. Pure: works on the challan as read.
 *  `today` = today in India; left out, the typed day is taken as today. */
export function applyReceipt(c: any, x: ReceiveInput, by: string, nowIso: string, receiptId: string, today: string = x.date): { next: any; closed: boolean } | { error: string } {
  if (!c || typeof c !== 'object') return { error: `Challan ${x.no} was not found — press Refresh.` };
  if (c.cancelled) return { error: `Challan ${x.no} was cancelled.` };
  if (c.closed) return { error: `Challan ${x.no} is already closed — everything on it is in.` };
  // the page's flowRecvDateErr, same words
  if (x.date > today) return { error: `The goods cannot have come after today (${today}). Put the day they came.` };
  if (c.date && x.date < String(c.date)) return { error: `The goods cannot have come before ${c.date}, the day they were given. Put the day they came.` };
  const lines: any[] = (Array.isArray(c.lines) ? c.lines : []).filter(Boolean);
  // a body line and a ruffle line may carry the same key: every line of the key is checked, as the page checks every line
  const byKey = new Map<string, any[]>();
  for (const l of lines) { const had = byKey.get(l.key); if (had) had.push(l); else byKey.set(l.key, [l]); }
  const recv = receivedSoFar(c);
  const items: Record<string, number> = {}, frac: string[] = [], over: string[] = [], strange: string[] = [], moved: string[] = [];
  for (const [k, raw] of Object.entries(x.items)) {
    const q = r2(Number(raw));
    if (!(q > 0)) continue;
    const ls = byKey.get(k), sku = (ls && ls[0].sku) || k;
    if (!ls) { strange.push(k); continue; }
    const open = ls.filter(l => !movedOf(c, l));
    if (!open.length) { moved.push(sku); continue; }
    if (open.some(l => unitOf(l) === 'pcs') && q !== Math.round(q)) frac.push(sku);
    if (ls.some(l => (recv[k] || 0) + q > sentOf(l) * (unitOf(l) === 'pcs' ? 1 : 1 + CLOTH_OVER) + 1e-9)) over.push(sku);
    items[k] = q;
  }
  if (strange.length) return { error: `Not on challan ${x.no}: ${strange.join(', ')}.` };
  if (moved.length) return { error: `Moved to another printer, nothing to receive here: ${moved.join(', ')}.` };
  if (frac.length) return { error: `Pieces are whole: ${frac.join(', ')}.` };
  if (over.length) return { error: `More came back than was given for ${over.join(', ')} — check the figure.` };
  if (!Object.keys(items).length) return { error: 'Type what came back for at least one line.' };

  const rc: any = { date: today, items, note: String(x.note || '').trim(), at: nowIso, by };
  // a changed day waits for accounts; the receipt counts today meanwhile
  if (x.date !== today) rc.dateAsk = { at: nowIso, by, date: x.date, status: 'waiting' };
  const notCame = (x.notCame || []).filter(k => byKey.has(k));
  if (notCame.length) rc.notCame = notCame;
  const allBack = lines.every(l => movedOf(c, l) || (recv[l.key] || 0) + (items[l.key] || 0) >= sentOf(l) - 0.01);
  const next = { ...c, receipts: { ...(c.receipts || {}), [receiptId]: rc } };
  if (allBack) next.closed = { at: nowIso, by, why: 'all received' };
  return { next, closed: allBack };
}

export interface ReceiveDeps {
  /** one transaction as the signed-in person (PgDb.tx with asEmail); a server without the direct link has none, and then it is off */
  tx?: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  now: () => number;
  /** "today" in India, YYYY-MM-DD */
  today?: () => string;
  newId?: () => string;
  /** the rules look at the write just before it is made (never throws) */
  beforeSave?: (changes: { k: 'put'; p: string; v: unknown; t: string }[]) => Promise<void>;
}

const indiaToday = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function receiveOnChallan(email: string, x: ReceiveInput, d: ReceiveDeps): Promise<{ ok: true; no: string; receipt: string; closed: boolean; repeat?: boolean }> {
  const bad = checkReceiveInput(x);
  if (bad) throw new Error(bad);
  if (!d.tx) throw new Error('"receive-challan" is not switched on on this server.');
  const path = 'pt_flowChallans/' + x.no;
  const nowIso = new Date(d.now()).toISOString(), today = d.today ? d.today() : indiaToday(d.now());
  // the receipt's id comes from the request (3 Dec): a repeat — even after a restart — finds it and writes nothing again
  const key = requestKey(email, 'receive-challan', x.requestId), id = d.newId ? d.newId() : 'r' + key;
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('receive-challan|' + key);                     // the same request twice at once: one waits for the other
    for (let attempt = 0; attempt < 3; attempt++) {
      const c: any = await t.get(path);
      if (c && c.receipts && c.receipts[id]) return { ok: true as const, no: x.no, receipt: id, closed: !!c.closed, repeat: true };
      const r = applyReceipt(c, x, email, nowIso, id, today);
      if ('error' in r) throw new Error(r.error);
      if (d.beforeSave) await d.beforeSave([{ k: 'put', p: path, v: r.next, t: nowIso }]);
      if (await t.cas(path, c, r.next) !== CHANGED) return { ok: true as const, no: x.no, receipt: id, closed: r.closed };
      // somebody received on this challan in between: read it again and check again
    }
    throw new Error(`Challan ${x.no} is being changed by someone else right now — nothing was saved. Try again in a moment.`);
  }, email);
}
