/* ACTION · DUE RECEIVE — printed goods back from ONE printer, over SEVERAL of its RFD challans at once (30 Nov, Phase D).
 *
 * Today (Replenish-App/src/app/flow/flow-receive.js, flowDueRecvSave) the page splits what came back over the printer's open
 * challans (oldest first), then saves: a receipt on each challan, and — for cloth that never went on a challan — a new
 * "no RFD challan" record under a fresh number. Those are separate saves: a failure half-way leaves some challans received
 * and others not, and two people receiving at once can both pass the page's check on its own (minutes old) copy.
 *
 * Here, in ONE database transaction, as the signed-in person (their rights, their name on every save):
 *   1. every challan is read FRESH and checked: there, not cancelled, not closed, the line on it and not moved to another
 *      printer, pieces whole, never more than was given. More than ONE challan gave is judged over all challans of that line
 *      (25 Dec, overOf below): the page allows what the ORDER still owes, and what is beyond the open challans goes on the last one
 *   2. each receipt is written with compare-and-set (core.rt_cas): if anybody changed that challan since it was read, the
 *      whole action is undone and the person is told to try again
 *   3. the "no RFD challan" record, if any, takes its number from the counter (core.next_no) and is written only where no
 *      challan of that number exists
 *   4. a changed receive date is saved as TODAY with the typed day as a request for accounts (dateAsk), exactly as the page
 * Any failure anywhere: nothing at all is saved. A repeat of the same request (requestId) writes nothing twice (door.ts). */

import type { Sql } from '../../lib/pg.ts';
import { requestKey } from './tx-kit.ts';

export interface DueReceiveInput {
  requestId: string;
  typedDate: string;                                   // the day the person typed (YYYY-MM-DD)
  note?: string;
  receipts: { no: string; items: Record<string, number> }[];
  record?: {                                           // cloth received with no RFD challan behind it
    test?: boolean;
    orders: string[];
    vendor: { code: string; name: string };
    deduct?: boolean;
    lines: { key: string; sku?: string; orderNo?: string; pcs?: number; metres?: number; [k: string]: unknown }[];
    items: Record<string, number>;
  };
  /** received without the printer's own entry (24 Dec, orders/board-receive-bypass.js): why. Every receipt says who did it and why. */
  noPrinterEntry?: { why: string };
}

const NO_OK = /^T?RFD-\d{6}-\d{3,}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KEY_OK = /^[^/\s][^/]{0,199}$/;
const r2 = (n: number) => Math.round((+n || 0) * 100) / 100;
const unitOf = (l: any): 'pcs' | 'm' => (l && l.print && l.print.kind === 'sku' ? 'pcs' : 'm');
const sentOf = (l: any) => (unitOf(l) === 'pcs' ? (+l.pcs || 0) : (+l.metres || 0));
const movedOf = (c: any, l: any) => !!(c && l && !l.ruffleOnly && c.moved && c.moved[l.key]);
const recvOf = (c: any) => {
  const out: Record<string, number> = {};
  for (const rc of Object.values(c?.receipts || {}) as any[]) for (const [k, m] of Object.entries(rc?.items || {})) out[k] = r2((out[k] || 0) + (+(m as number) || 0));
  return out;
};
const numsOk = (o: unknown) => !!o && typeof o === 'object' && !Array.isArray(o)
  && Object.entries(o as object).every(([k, v]) => KEY_OK.test(k) && Number.isFinite(Number(v)) && Number(v) >= 0);

/** Plain-words reason the input cannot be used, or ''. */
export function checkDueInput(x: any, today: string): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!DAY.test(String(x.typedDate || ''))) return 'The date must look like 2026-11-30.';
  if (x.typedDate > today) return `The goods cannot have come after today (${today}). Put the day they came.`;
  if (String(x.note ?? '').length > 5000) return 'The note is too long.';   // refused, not cut: the page keeps all of it
  if (x.noPrinterEntry !== undefined) {
    const why = x.noPrinterEntry && x.noPrinterEntry.why;
    if (typeof why !== 'string' || !why.trim()) return 'Say why it is received without the printer\'s entry.';
    if (why.length > 5000) return 'The reason is too long.';
  }
  if (!Array.isArray(x.receipts) || x.receipts.length > 100) return 'The receipts list is wrong.';
  const seen = new Set<string>();
  for (const r of x.receipts) {
    if (!r || !NO_OK.test(String(r.no || ''))) return 'A challan number looks wrong.';
    if (seen.has(r.no)) return `Challan ${r.no} is on the list twice.`;
    seen.add(r.no);
    if (!numsOk(r.items) || !Object.values(r.items).some(v => Number(v) > 0)) return `Challan ${r.no}: nothing to receive.`;
  }
  if (x.record !== undefined) {
    const rec = x.record;
    if (!rec || !Array.isArray(rec.orders) || !rec.orders.length) return 'The no-challan record has no order.';
    if (!rec.vendor || !String(rec.vendor.code || '').trim()) return 'The no-challan record has no printer.';
    if (!Array.isArray(rec.lines) || !rec.lines.length || rec.lines.length > 200 || rec.lines.some((l: any) => !l || !KEY_OK.test(String(l.key || '')))) return 'The no-challan record\'s lines are wrong.';
    if (!numsOk(rec.items) || !Object.values(rec.items).some(v => Number(v) > 0)) return 'The no-challan record has nothing received.';
  }
  if (!x.receipts.length && !x.record) return 'Type what came back for at least one line.';
  return '';
}

const CLOTH_OVER = 0.1;   // cloth may come 10% over the order (the page's FLOW_CLOTH_OVER)
const bodyLine = (c: any, k: string) => (Array.isArray(c?.lines) ? c.lines : []).find((l: any) => l && l.key === k && !l.ruffleOnly);
/** The lines that come to more than ONE of their challans gave, and may: the total stays within the order. Pure. all = every challan.
 *  The order's need is not sent. But the page puts cloth beyond the open challans on a no-challan record first, up to all that was never
 *  sent, so when a challan goes over, given (or back, if more) + the record of this request IS the need. */
export function overOf(all: any[], receipts: DueReceiveInput['receipts'], record?: { items: Record<string, number> }): Set<string> {
  const ok = new Set<string>();
  for (const k of new Set(receipts.flatMap(r => Object.keys(r.items)))) {
    let given = 0, back = 0, unit = '';
    for (const c of all) {
      if (!c || typeof c !== 'object' || c.cancelled) continue;
      const l = bodyLine(c, k); if (!l || movedOf(c, l)) continue;
      given += sentOf(l); back += recvOf(c)[k] || 0; unit = unitOf(l);
    }
    const rec = r2(Number(record?.items?.[k] || 0)), now = receipts.reduce((a, r) => a + r2(Number(r.items[k] || 0)), 0);
    const need = Math.max(given, back) + rec;
    if (back + rec + now <= need * (unit === 'pcs' ? 1 : 1 + CLOTH_OVER) + 0.02) ok.add(k);
  }
  return ok;
}

/** One challan after this receipt, or the plain reason it cannot take it. Pure. over: the lines that may go over this challan (overOf). */
export function addReceipt(c: any, no: string, items: Record<string, number>, rc: object, id: string, by: string, nowIso: string, over: Set<string> = new Set()): { next: any } | { error: string } {
  if (!c || typeof c !== 'object') return { error: `Challan ${no} was not found — press Refresh.` };
  if (c.cancelled) return { error: `Challan ${no} was cancelled.` };
  if (c.closed) return { error: `Challan ${no} is already closed — everything on it is in.` };
  const lines: any[] = Array.isArray(c.lines) ? c.lines : [];
  const byKey = new Map(lines.filter(l => l && !l.ruffleOnly).map(l => [l.key, l]));
  const recv = recvOf(c), clean: Record<string, number> = {};
  for (const [k, raw] of Object.entries(items)) {
    const q = r2(Number(raw)); if (!(q > 0)) continue;
    const l = byKey.get(k);
    if (!l) return { error: `${k} is not on challan ${no}.` };
    if (movedOf(c, l)) return { error: `${l.sku || k} on ${no} was moved to another printer — nothing to receive there.` };
    const u = unitOf(l), sent = sentOf(l);
    if (u === 'pcs' && q !== Math.round(q)) return { error: `${l.sku || k}: pieces are whole.` };
    if ((recv[k] || 0) + q > sent + 1e-9 && !over.has(k)) return { error: u === 'pcs' ? `${l.sku || k} on ${no}: more pieces than were given.`
      : `${l.sku || k} on ${no}: ${q} m is more than the order still owes, even with 10% over — check the figure.` };
    clean[k] = q;
  }
  if (!Object.keys(clean).length) return { error: `Challan ${no}: nothing to receive.` };
  const allBack = lines.every(l => movedOf(c, l) || (recv[l.key] || 0) + (clean[l.key] || 0) >= sentOf(l) - 0.01);
  const next = { ...c, receipts: { ...(c.receipts || {}), [id]: { ...rc, items: clean } } };
  if (allBack) next.closed = { at: nowIso, by, why: 'all received' };
  return { next };
}

export interface DueDeps {
  /** one transaction as the signed-in person (PgDb.tx with asEmail) */
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  now: () => number;
  /** "today" in India, YYYY-MM-DD */
  today?: () => string;
  newId?: () => string;
}

const indiaToday = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function dueReceive(email: string, x: DueReceiveInput, d: DueDeps): Promise<{ ok: true; received: string[]; record: string | null; closed: string[] }> {
  const today = d.today ? d.today() : indiaToday(d.now());
  const bad = checkDueInput(x, today);
  if (bad) throw new Error(bad);
  const nowIso = new Date(d.now()).toISOString();
  // ids come from the request (3 Dec): a repeat — even after a restart — finds what the first one wrote and writes nothing
  const key = requestKey(email, 'due-receive', x.requestId);
  const receiptId = d.newId ? d.newId() : 'r' + key;
  const dateAsk = x.typedDate !== today ? { at: nowIso, by: email, date: x.typedDate, status: 'waiting' } : null;
  const note = String(x.note || '').trim();
  const noEntry = x.noPrinterEntry ? { noPrinterEntry: { at: nowIso, by: email, why: x.noPrinterEntry.why.trim() } } : {};

  return d.tx(async sql => {
    const get = async (p: string) => (await sql.query('select core.rt_get($1, null, null, null) as v', [p]))[0]?.v ?? null;
    const cas = async (p: string, expect: unknown, next: unknown) =>
      String((await sql.query('select core.rt_cas($1, $2::jsonb, $3::jsonb) as r', [p, JSON.stringify(expect), JSON.stringify(next)]))[0]?.r ?? '');
    const received: string[] = [], closed: string[] = [];
    await sql.query('select pg_advisory_xact_lock(hashtext($1))', ['due-receive|' + key]);   // the same request twice at once: one waits

    // a repeat: the no-challan record of this request is already there, so everything of it was saved together — answer as then
    const done = x.record ? Object.values((await sql.query('select core.rt_get($1, $2, $3::jsonb, null) as v', ['pt_flowChallans', 'requestKey', JSON.stringify(key)]))[0]?.v || {})[0] as any : null;

    // every read before the first write. All challans are read only when a line goes over one of them, which is rare
    const read = new Map<string, any>();
    for (const r of x.receipts) read.set(r.no, await get('pt_flowChallans/' + r.no));
    const beyond = x.receipts.some(r => { const c = read.get(r.no); if (!c || c.receipts?.[receiptId]) return false;
      const recv = recvOf(c); return Object.entries(r.items).some(([k, q]) => { const l = bodyLine(c, k); return !!l && (recv[k] || 0) + r2(Number(q)) > sentOf(l) + 1e-9; }); });
    const over = beyond ? overOf(Object.values((await get('pt_flowChallans')) || {}), x.receipts, x.record) : new Set<string>();

    for (const r of x.receipts) {
      const path = 'pt_flowChallans/' + r.no;
      const c = read.get(r.no);
      if (c && typeof c === 'object' && c.no && !NO_OK.test(String(c.no))) throw new Error(`Challan ${r.no} does not look like an RFD challan.`);
      if (c && c.receipts && c.receipts[receiptId]) { received.push(r.no); if (c.closed) closed.push(r.no); continue; }   // this request's receipt is already on it
      const rc: any = { date: today, note, at: nowIso, by: email, via: 'printed fabric in', ...noEntry };
      if (dateAsk) rc.dateAsk = dateAsk;
      const out = addReceipt(c, r.no, r.items, rc, receiptId, email, nowIso, over);
      if ('error' in out) throw new Error(out.error);
      if (await cas(path, c, out.next) === 'changed') throw new Error(`Challan ${r.no} was changed by someone else just now — nothing was saved. Press Refresh and try again.`);
      received.push(r.no); if (out.next.closed) closed.push(r.no);
    }

    let recordNo: string | null = done ? String(done.no) : null;
    if (x.record && !done) {
      const rec = x.record, period = today.slice(0, 7).replace('-', '');
      for (let tries = 0; tries < 5 && !recordNo; tries++) {
        const n = Number((await sql.query('select core.next_no($1, $2, 0) as n', [rec.test ? 'TRFD' : 'RFD', period]))[0]?.n);
        if (!(n >= 1)) throw new Error('Could not get a challan number. Try again.');
        const cand = (rec.test ? 'TRFD' : 'RFD') + '-' + period + '-' + String(n).padStart(3, '0');
        if (await get('pt_flowChallans/' + cand) == null) recordNo = cand;
      }
      if (!recordNo) throw new Error('Could not get a free challan number. Try again.');
      const items = Object.fromEntries(Object.entries(rec.items).map(([k, v]) => [k, r2(Number(v))]).filter(([, v]) => (v as number) > 0));
      const ch = {
        no: recordNo, date: today, orderNo: rec.orders.join(', '), orders: rec.orders, vendor: { code: rec.vendor.code, name: rec.vendor.name || rec.vendor.code },
        at: nowIso, by: email, recordOnly: true, noChallan: true, deduct: rec.deduct !== false, requestKey: key,
        note: 'Printed goods received with no RFD challan — the cloth went without one' + (note ? ' · ' + note : ''),
        lines: rec.lines,
        receipts: { r0: { date: today, at: nowIso, by: email, items, note, via: 'printed fabric in', ...(dateAsk ? { dateAsk } : {}), ...noEntry } },
        closed: { at: nowIso, by: email, why: 'received with no RFD challan — record' },
      };
      if (await cas('pt_flowChallans/' + recordNo, null, ch) === 'changed') throw new Error('The new challan number was taken just now — nothing was saved. Try again.');
    }
    return { ok: true as const, received, record: recordNo, closed };
  }, email);
}
