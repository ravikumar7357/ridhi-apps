/* ACTION · MAKE RFD CHALLAN — the first ERP business action done by the server in ONE step (28 Nov).
 *
 * Today (Replenish-App/src/app/flow/flow-challan.js, "Make the challan") the page saves twice:
 *   1. the challan            pt_flowChallans/<no>
 *   2. the lines it covers    pt_flowDemand/<line>/fabricReady  (+ pt_ppc/<line>/printer for lines with no printer)
 * If 2 fails, the challan exists but its lines stay in Demand and can be sent twice.
 *
 * Here: the number comes from the database counter (next_no), and the challan, every line's mark and the printers are
 * written in ONE rt_save call — the database applies a call all or nothing. A repeated request (same requestId after a
 * timeout) gets the first answer back and writes nothing twice.
 *
 * The record shapes are exactly the ones the page writes today, so every screen reads them as before.
 *
 * 3 Dec (review): now ONE database transaction (it was one rt_save after a separate number check). The challan is written
 * create-only (a number made the old way is never written over), it carries the request's key so a repeat — even after a
 * restart — writes nothing again, and the date may not be after today in India.
 *
 * 24 Dec: what the page has come to write since 28 Nov is written here too (flow-challan.js flowChallanWrite):
 *   - the printer's own copy of the challan, pt_vendorChallans/<printer>/<no> (flowClothFor), not for a test order
 *   - the hold lifted from this printer's vendor order lines the cloth is for (flowVoRelease: …/lines/<i>/awaitRfd)
 *   - where the challan came from (from, fromCut, fromCutNos, fromPrinterStock) and a line's own order, size and "vo" mark;
 *     a line of a hand-placed vendor order (vo) marks no demand
 *   - reservedNo: a number the page already took from the counter. A held challan needs it: the fabric at the printer was set
 *     aside under that number before the challan. It is used as it is or the save is refused, never changed.
 * STILL ONLY ON THE PAGE, so this must not become the save before they are here: the cloth limit (flowClothOver), the check that
 * the line is not in Cut to size (flowCpActive), that it is on its sales order and the printer's list (flowChGuard), that a line already
 * planned is planned for THIS printer, at most the pieces still owed (flowFabOwed), and the person's right: the challan is made from Demand,
 * the Greige Desk and an approved change of printer, each under its own right, so which right it needs here is still to be decided.
 *
 * 25 Dec: a line without a printer (setPrinter) gets this one only while its plan still has none; planned for another meanwhile = refused. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';

export interface ChallanLine {
  key: string; ruffleOnly?: boolean; sku: string; item?: string; print?: unknown; extras?: unknown[];
  fabric?: string; pcs: number; metres: number;
  orderNo?: string;               // the order this line is for, on a challan over several
  vo?: boolean;                   // a line of a vendor order placed by hand: no order line behind it
  cutSize?: string;               // pieces cut to size on the Greige Desk
  sizeKey?: string;               // a held challan: which size the printer holds
}
export interface RfdChallanInput {
  requestId: string;
  test?: boolean;                 // a test order: TRFD-… numbers, never using up a real one
  date: string;                   // YYYY-MM-DD
  orderNo: string;
  orders?: string[];
  vendor: { code: string; name: string };
  note?: string;
  lines: ChallanLine[];
  setPrinter?: string[];          // line keys PPC left without a printer: the vendor becomes their printer
  reservedNo?: string;            // a number already taken from the counter: used as it is, or refused
  from?: string;                  // the screen it was made on, in words
  fromCut?: string;               // cut pieces: the cutting entry (and all of them) the pieces come from
  fromCutNos?: string[];
  fromPrinterStock?: boolean;     // a held challan: the printer uses fabric it already has, no cloth leaves our shelf
}
export interface Change { k: 'put' | 'patch'; p: string; v: unknown; t: string }

const KEY_OK = /^[^/\s][^/]{0,199}$/;   // one path segment: no slash, not empty
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Plain-words reason the input cannot be used, or '' when it is fine. */
export function checkInput(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date || ''))) return 'The date must look like 2026-11-28.';
  if (!x.orderNo || typeof x.orderNo !== 'string') return 'Which order is this challan for?';
  if (!x.vendor || !String(x.vendor.code || '').trim()) return 'Which vendor is the fabric going to? Pick one.';
  if (/[/.#$[\]]/.test(String(x.vendor.code))) return 'The vendor code looks wrong.';                  // it is part of the path of the printer's copy
  if (String(x.note ?? '').length > 5000) return 'The note is too long.';
  if (x.reservedNo !== undefined && !(new RegExp(`^${x.test ? 'TRFD' : 'RFD'}-${x.date.slice(0, 7).replace('-', '')}-\\d{3,}$`)).test(String(x.reservedNo))) return 'The challan number looks wrong.';
  if ([x.from, x.fromCut].some(v => v !== undefined && (typeof v !== 'string' || v.length > 200))
    || (x.fromCutNos !== undefined && (!Array.isArray(x.fromCutNos) || x.fromCutNos.some((v: unknown) => typeof v !== 'string')))) return 'Where the challan comes from is wrong.';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'Tick at least one line.';
  if (x.lines.length > 200) return 'At most 200 lines on one challan.';
  for (const l of x.lines) {
    if (!l || !KEY_OK.test(String(l.key || ''))) return 'A line has no proper key.';
    const pcs = Number(l.pcs), m = Number(l.metres);
    if (!Number.isFinite(pcs) || pcs < 0 || pcs !== Math.round(pcs)) return `${l.sku || l.key}: pieces must be a whole number, 0 or more.`;
    if (!Number.isFinite(m) || m < 0) return `${l.sku || l.key}: metres must be a number, 0 or more.`;
    if (l.ruffleOnly && !(m > 0)) return `${l.sku || l.key} (ruffle): how many metres?`;
    // a line whose body is all from printed stock may go for its ruffle cloth alone (extras)
    if (!(pcs > 0) && !(m > 0) && !(Array.isArray(l.extras) && l.extras.length)) return `${l.sku || l.key}: nothing to send (0 pieces and 0 metres).`;
  }
  const keys = x.lines.map((l: ChallanLine) => l.key + (l.ruffleOnly ? '~ruffle' : ''));
  if (new Set(keys).size !== keys.length) return 'The same line is on the challan twice.';
  if (x.setPrinter !== undefined) {
    if (!Array.isArray(x.setPrinter) || x.setPrinter.some((k: unknown) => !KEY_OK.test(String(k)))) return 'A printer change has no proper line key.';
    const onIt = new Set(x.lines.filter((l: ChallanLine) => !l.ruffleOnly).map((l: ChallanLine) => l.key));
    if (x.setPrinter.some((k: string) => !onIt.has(k))) return 'A printer can only be set for a line on this challan.';
  }
  return '';
}

/** The challan number from the counter's answer: RFD-202611-007 (TRFD- for test orders). */
export function challanNo(test: boolean | undefined, date: string, n: number): string {
  return (test ? 'TRFD' : 'RFD') + '-' + date.slice(0, 7).replace('-', '') + '-' + String(n).padStart(3, '0');
}

const RUF = '~ruffle';
const uc = (s: unknown) => String(s ?? '').trim().toUpperCase();
const flowKey = (orderNo: unknown, sku: unknown) => (uc(orderNo) + '__' + uc(sku)).replace(/[.#$[\]/]/g, '_');

/** The printer's own copy of the challan (the page's flowClothFor), or null when no cloth or held fabric is on it. */
export function clothCopy(ch: any, test: boolean | undefined): object | null {
  if (test) return null;
  const orders: string[] = ch.orders || [], held = !!ch.fromPrinterStock;
  const orderOf = (l: any) => orders.find(o => flowKey(o, l.sku) === l.key) || orders[0] || ch.orderNo || '';
  const lines = (ch.lines || []).filter((l: any) => +l.metres > 0 || +l.pcs > 0).map((l: any) => ({
    orderNo: l.vo ? l.orderNo : orderOf(l), sku: l.sku || '', fabric: l.fabric || '', pcs: +l.pcs || 0, metres: r2(+l.metres || 0),
    ...(held ? { sizeKey: l.sizeKey || '' } : { unit: l.print && l.print.kind === 'sku' ? 'pcs' : 'm' }) }));
  if (!lines.length) return null;
  return { kind: held ? 'held' : 'cloth', no: ch.no, date: ch.date, vendor: ch.vendor, lines, metres: r2(lines.reduce((a: number, l: any) => a + l.metres, 0)), at: ch.at, by: ch.by };
}

/** The printer's vendor order lines held until their cloth is on a challan, that this challan is for: [path of the mark, the mark].
 *  A cloth line stands for the same print on several sizes; one of them on a challan lifts it (the page's flowVoRelease). */
export function heldLines(x: RfdChallanInput, orders: any): [string, unknown][] {
  const just = new Set(x.lines.filter(l => !l.vo).map(l => (l.ruffleOnly ? l.key + RUF : l.key))), out: [string, unknown][] = [];
  const keyOf = (part: string) => { const [k, what] = part.split('|'); return what === 'ruffle' && !k.endsWith(RUF) ? k + RUF : k; };
  for (const [id, o] of Object.entries(orders && typeof orders === 'object' ? orders : {}) as [string, any][])
    for (const [i, l] of Object.entries((o && o.lines) || {}) as [string, any][])
      if (l && l.awaitRfd && String(l.flowPart || '').split('+').filter(Boolean).some(p => just.has(keyOf(p)))) out.push([`pt_vendorOrders/${x.vendor.code}/${id}/lines/${i}/awaitRfd`, l.awaitRfd]);
  return out;
}

/** Every change of the challan, in the shapes the page writes today, but the lifted holds (heldLines). */
export function challanChanges(x: RfdChallanInput, no: string, by: string, nowIso: string): { challan: object; changes: Change[] } {
  const vname = String(x.vendor.name || x.vendor.code);
  const challan = {
    no, date: x.date, orderNo: x.orderNo, orders: x.orders && x.orders.length ? x.orders : [x.orderNo],
    vendor: { code: x.vendor.code, name: vname }, note: String(x.note || '').trim(), at: nowIso, by,
    ...(x.from ? { from: x.from } : {}), ...(x.fromCut ? { fromCut: x.fromCut } : {}), ...(x.fromCutNos ? { fromCutNos: x.fromCutNos } : {}),
    ...(x.fromPrinterStock ? { fromPrinterStock: true } : {}),
    lines: x.lines.map(l => ({
      key: l.key, ...(l.ruffleOnly ? { ruffleOnly: true } : {}), ...(l.vo ? { vo: true } : {}), sku: l.sku, ...(l.orderNo ? { orderNo: l.orderNo } : {}),
      item: l.item ?? '', print: l.print ?? null, extras: l.extras ?? [], fabric: l.fabric ?? '', pcs: Number(l.pcs), metres: r2(Number(l.metres)),
      ...(l.cutSize ? { cutSize: l.cutSize } : {}), ...(l.sizeKey ? { sizeKey: l.sizeKey } : {}),
    })),
  };
  const changes: Change[] = [{ k: 'put', p: 'pt_flowChallans/' + no, v: challan, t: nowIso }];
  for (const k of x.setPrinter || []) {
    changes.push({ k: 'patch', p: `pt_ppc/${k}/printer`, v: { code: x.vendor.code, name: vname, why: 'set by challan ' + no }, t: nowIso });
  }
  for (const l of challan.lines) {
    if ((l as any).ruffleOnly || (l as any).vo) continue;
    changes.push({ k: 'patch', p: `pt_flowDemand/${l.key}/fabricReady`, t: nowIso,
      v: { at: nowIso, by, what: l.fabric, metres: l.metres, note: `Challan ${no} to ${vname}`, challan: no, vendor: vname } });
  }
  const copy = clothCopy(challan, x.test);
  if (copy) changes.push({ k: 'put', p: `pt_vendorChallans/${x.vendor.code}/${no}`, v: copy, t: nowIso });
  return { challan, changes };
}

/** Remembers answers by requestId for an hour, so a repeated request gets the first answer without a second trip.
 *  In this process only. Since 3 Dec it is NOT what stops a double save: each action finds what its request already wrote
 *  in the database (tx-kit.ts requestKey), so a repeat after a restart writes nothing either. */
export class RepeatGuard {
  seen = new Map<string, { at: number; answer: Promise<object> }>();
  keepMs: number;
  constructor(keepMs = 3_600_000) { this.keepMs = keepMs; }
  /** The first answer for this id (running or done), or null when the id is new. */
  get(id: string, now: number): Promise<object> | null {
    for (const [k, v] of this.seen) if (now - v.at > this.keepMs) this.seen.delete(k); else break;
    return this.seen.get(id)?.answer ?? null;
  }
  set(id: string, now: number, answer: Promise<object>): void { this.seen.set(id, { at: now, answer }); }
  forget(id: string): void { this.seen.delete(id); }
}

export interface ActionDeps {
  /** one database transaction as the signed-in person (PgDb.tx): everything is saved, or nothing */
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  now: () => number;
  /** runs just before the save, with every change (the rules look here; must never throw) */
  beforeSave?: (changes: Change[]) => Promise<void>;
}

const indiaToday = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

/** Run the action for one signed-in person, in ONE transaction. Throws with a plain message when it cannot be done.
 *  Safe to repeat for good (3 Dec): the challan carries the request's key; a repeat finds it and writes nothing. */
export async function makeRfdChallan(email: string, x: RfdChallanInput, d: ActionDeps): Promise<{ ok: true; no: string; lines: number; repeat: boolean; changes: Change[] }> {
  const bad = checkInput(x);
  if (bad) throw new Error(bad);
  const today = indiaToday(d.now());
  if (x.date > today) throw new Error(`The challan cannot be dated after today (${today}).`);
  const key = requestKey(email, 'rfd-challan', x.requestId);

  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('rfd-challan|' + key);                       // the same request twice at once: one waits for the other
    const before = valuesOf(await t.get('pt_flowChallans', 'requestKey', key))[0];
    if (before) return { ok: true as const, no: String(before.no), lines: (before.lines || []).length, repeat: true, changes: [] };

    const nowIso = new Date(d.now()).toISOString();
    // a test order is on no printer's list, and a hand-placed order's lines are never held
    const holds = x.test || x.lines.every(l => l.vo) ? [] : heldLines(x, await t.get('pt_vendorOrders/' + x.vendor.code));
    const printers = new Map<string, any>();                  // path → the plan's printer as it is now
    for (const k of new Set(x.setPrinter || [])) {
      const p = `pt_ppc/${k}/printer`, now = await t.get(p), code = String(now?.code || '');
      if (code && code !== String(x.vendor.code)) throw new Error(`${x.lines.find(l => l.key === k)?.sku || k} is planned for ${now.name || code} now — press Refresh.`);
      printers.set(p, now);
    }
    for (let tries = 0; tries < 5; tries++) {
      let no = x.reservedNo || '';
      if (!no) {
        const n = await t.nextNo(x.test ? 'TRFD' : 'RFD', x.date.slice(0, 7).replace('-', ''));
        if (!(n >= 1)) throw new Error('Could not get a challan number. Try again.');
        no = challanNo(x.test, x.date, n);
      }
      const { challan, changes } = challanChanges(x, no, email, nowIso);
      if (d.beforeSave) await d.beforeSave(changes.concat(holds.map(([p]) => ({ k: 'patch' as const, p, v: null, t: nowIso }))));   // the rules (notes only)
      // the challan is written ONLY where no challan of that number exists — a number made the old way is skipped
      if (await t.cas('pt_flowChallans/' + no, null, { ...challan, requestKey: key }) === CHANGED) {
        if (x.reservedNo) throw new Error(`Challan number ${no} was taken at the same moment — press the button again.`);
        continue;
      }
      for (const c of changes) if (printers.has(c.p) && await t.cas(c.p, printers.get(c.p), c.v) === CHANGED) throw new Error('A line was given a printer by someone else just now — nothing was saved. Press Refresh and try again.');
      await t.save(changes.slice(1).filter(c => !printers.has(c.p)), 'server · rfd challan');   // the line marks and the printer's copy, same transaction
      // a hold is lifted only where it still is: if the order was written again meanwhile that line stays held (as on the page when the
      // printer's orders cannot be read), and the challan stands
      for (const [p, was] of holds) await t.cas(p, was, null);
      return { ok: true as const, no, lines: x.lines.length, repeat: false, changes };
    }
    throw new Error('Could not get a free challan number. Try again.');
  }, email);
}
