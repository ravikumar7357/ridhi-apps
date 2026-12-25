/* THE PRINTER'S PAPERS OF A PLAN (25 Dec): its print orders (pt_flowPrintOrders) and, for a real order, the Vendor Orders the printer sees
 * (pt_vendorOrders). The page writes them in flow/flow-printorder.js (flowPoSync, flowVoSync) with every save that touches a plan; here they are
 * written the same way inside the transaction of the action that uses this: ppc-plan, plan-undo, plan-change-printer.
 *
 * WHAT THE PAGE WORKS OUT AND SENDS: which print orders change and their items, and the Vendor Order lines each of them stands for (they need
 * the master data, the printed-fabric catalogue, the pictures and the printer's hold). For each print order and kind (running cloth, cut pieces):
 *   lines   what the Vendor Order must hold now          []     nothing any more (an order there is cancelled)
 *   null    the page left that order alone, because the printer has started delivering on it
 * WHAT IS DONE HERE, ON FRESH DATA: numbers and ids; the lines must add up to the print order's own items; an order with deliveries is never
 * rewritten; an order already placed is changed field by field (lines, status, staffUpdatedAt), so what the printer wrote on it stays; a line
 * keeps its lineId, and its due date where the plan gives none.
 * Everything is read before the first write, and each place is written once, so an action using this can be tried without saving (dry-run.ts). */

import { stableId, valuesOf, CHANGED } from './tx-kit.ts';
import type { Tx } from './tx-kit.ts';
import { istDay } from './place-vendor-order.ts';

export interface PapersVo { channel?: string; running: any[] | null; cut: any[] | null }
/** reservedNo: the number the page worked out from the print orders there are. The page numbers print orders itself and never moves the database's
 *  counter, so the counter alone would hand out numbers taken long ago. Used as it is, or refused when somebody took it meanwhile. */
export interface PrintOrderNew { orderNo: string; reservedNo?: string; printer: { code: string; name: string }; items: Record<string, any>; vo?: PapersVo }
export interface PrintOrderEdit { no: string; put?: Record<string, any>; remove?: string[]; vo?: PapersVo }
export interface PapersIn { printNew?: PrintOrderNew[]; printEdit?: PrintOrderEdit[] }

const PRN_OK = /^T?PRN-\d{6}-\d{3,}$/;
const SEGMENT = /^[^/\s.#$[\]][^/.#$[\]]{0,199}$/;
const DAY = /^(\d{4}-\d{2}-\d{2})?$/;
const KINDS = ['running', 'cut'] as const;
type Kind = typeof KINDS[number];
const RUF = '~ruffle';
export const PAPERS_CHANGED = 'was changed by someone else — nothing was saved. Press Refresh and try again.';

function badVo(vo: any): string {
  if (vo === undefined) return '';
  if (!vo || typeof vo !== 'object') return 'The Vendor Order lines were sent wrong — refresh the page.';
  if (vo.channel !== undefined && (typeof vo.channel !== 'string' || vo.channel.length > 40)) return 'The Vendor Order\'s channel is wrong.';
  for (const kind of KINDS) {
    const list = vo[kind];
    if (list === null) continue;
    if (!Array.isArray(list)) return 'The Vendor Order lines were sent wrong — refresh the page.';
    if (list.length > 500) return 'Too many lines for one Vendor Order (500 at most).';
    for (const l of list) {
      if (!l || typeof l !== 'object' || l.kind !== kind) return 'One Vendor Order holds one kind only — running cloth or cut pieces, not both.';
      if (typeof l.lineId !== 'string' || !SEGMENT.test(l.lineId) || typeof l.flowPart !== 'string' || !l.flowPart) return 'A Vendor Order line does not say which order line it is for — refresh the page.';
      const q = kind === 'cut' ? l.qty : l.meters;
      if (typeof q !== 'number' || !Number.isFinite(q) || !(q > 0)) return `Vendor Order line ${l.sku || ''}: how much is to be printed?`;
      if (!DAY.test(String(l.deliveryDate ?? ''))) return `Vendor Order line ${l.sku || ''}: the due date must look like 2026-12-31.`;
    }
  }
  return '';
}

/** Plain-words reason the papers sent cannot be used, or ''. */
export function checkPapers(x: any): string {
  if ([x.printNew, x.printEdit].some(v => v !== undefined && (!Array.isArray(v) || v.length > 200))) return 'The print orders were sent wrong — refresh the page.';
  const drawn = new Set<string>();
  for (const o of x.printNew || []) {
    if (o && o.reservedNo !== undefined) {
      if (typeof o.reservedNo !== 'string' || !PRN_OK.test(o.reservedNo)) return 'A print order number looks wrong.';
      if (drawn.has(o.reservedNo)) return `Print order ${o.reservedNo} is on the list twice.`;
      drawn.add(o.reservedNo);
    }
    if (!o || !String(o.orderNo || '').trim() || !o.printer || !String(o.printer.code || '').trim()) return 'A new print order has no order or printer.';
    if (!SEGMENT.test(String(o.printer.code))) return 'The printer\'s code looks wrong.';                       // it is part of the Vendor Order's path
    if (!o.items || typeof o.items !== 'object' || !Object.keys(o.items).length) return 'A new print order has no lines.';
    if (Object.entries(o.items).some(([k, v]) => !SEGMENT.test(k) || !v || typeof v !== 'object')) return 'A line of the print order is wrong — refresh the page.';
    const bad = badVo(o.vo); if (bad) return bad;
  }
  const once = new Set<string>();
  for (const e of x.printEdit || []) {
    if (!e || !PRN_OK.test(String(e.no || ''))) return 'A print order number looks wrong.';
    if (once.has(e.no)) return `Print order ${e.no} is on the list twice.`;
    once.add(e.no);
    if (e.remove !== undefined && (!Array.isArray(e.remove) || e.remove.some((k: unknown) => typeof k !== 'string'))) return 'The lines taken off a print order are wrong.';
    if (Object.entries(e.put || {}).some(([k, v]) => !SEGMENT.test(k) || !v || typeof v !== 'object')) return 'A line of the print order is wrong — refresh the page.';
    const bad = badVo(e.vo); if (bad) return bad;
  }
  return '';
}

const linesOf = (o: any): any[] => valuesOf(o?.lines);
const started = (o: any) => linesOf(o).some(l => valuesOf(l.deliveries).length > 0 || +l.dispatchedQty > 0);

/** Do the Vendor Order lines stand for this print order's items: only its own lines, and the same metres and pieces in all? '' = yes. */
export function linesMatch(kind: Kind, lines: any[], items: Record<string, any>): string {
  let want = 0, n = 1;
  for (const it of Object.values(items)) {
    if (!it) continue;
    n++;
    const sku = !it.ruffle && it.print?.kind === 'sku';
    if (kind === 'cut') { if (sku) want += Math.max(0, +it.pcs || 0); continue; }
    if (!it.ruffle && !sku) want += Math.max(0, +it.metres || 0);
    for (const e of valuesOf(it.extras)) want += Math.max(0, +e.metres || 0);
  }
  for (const l of lines) for (const part of String(l.flowPart).split('+').filter(Boolean)) {
    const k = part.split('|')[0];
    if (!items[k] && !items[k + RUF]) return `The Vendor Order names a line (${k}) that is not on its print order — press Refresh and try again.`;
  }
  const got = lines.reduce((a, l) => a + (+(kind === 'cut' ? l.qty : l.meters) || 0), 0);
  // a cloth printed in two halves (front, back) is rounded per half
  return Math.abs(got - want) <= 0.02 * (n + lines.length) ? '' : `The Vendor Order says ${Math.round(got * 100) / 100} ${kind === 'cut' ? 'pcs' : 'm'}, its print order ${Math.round(want * 100) / 100}. Press Refresh and try again.`;
}

export interface PapersCtx {
  email: string;
  now: number;
  /** the request's key (tx-kit requestKey): a new print order carries one made from it, so a repeat finds it */
  rqKey: string;
  test?: boolean;
  /** false for an item whose line is a repeat of an earlier save: left as it is */
  keep?: (itemKey: string) => boolean;
}

export async function savePapers(t: Tx, x: PapersIn, c: PapersCtx): Promise<{ printOrders: string[]; vendorOrders: string[] }> {
  const nowIso = new Date(c.now).toISOString(), day = istDay(c.now), keep = c.keep || (() => true);
  const live = (items: Record<string, any>) => Object.fromEntries(Object.entries(items).filter(([k]) => keep(k)));
  const cas = async (p: string, was: unknown, next: unknown, what: string) => { if (await t.cas(p, was ?? null, next) === CHANGED) throw new Error(`${what} ${PAPERS_CHANGED}`); };

  const pre = c.test ? 'TPRN' : 'PRN', odd = (x.printNew || []).find(o => o.reservedNo && !o.reservedNo.startsWith(`${pre}-${day.yyyymm}-`));
  if (odd) throw new Error(`Print order number ${odd.reservedNo} does not fit this ${c.test ? 'test order' : 'order'} and month — press Refresh and try again.`);

  // ---- read everything first ----
  const fresh = (x.printNew || []).map((o, i) => ({ o, items: live(o.items), poKey: stableId(c.rqKey + '|po|' + i), had: null as any })).filter(n => Object.keys(n.items).length);
  for (const n of fresh) n.had = valuesOf(await t.get('pt_flowPrintOrders', 'requestKey', n.poKey))[0] || null;
  const edits: { no: string; was: any; next: any; vo?: PapersVo }[] = [];
  for (const e of x.printEdit || []) {
    const was = await t.get('pt_flowPrintOrders/' + e.no);
    if (!was || typeof was !== 'object') throw new Error(`Print order ${e.no} was not found — press Refresh.`);
    const put = live(e.put || {}), rm = (e.remove || []).filter(keep);
    if (!Object.keys(put).length && !rm.length) continue;
    if (was.cancelled && Object.keys(put).length) throw new Error(`Print order ${e.no} is cancelled — lines cannot be added to it. Press Refresh.`);
    const items = { ...(was.items || {}), ...put };
    for (const k of rm) delete items[k];
    const next: any = { ...was, items };
    if (!Object.keys(items).length && !was.cancelled) next.cancelled = { at: nowIso, by: c.email, why: 'no line left' };
    edits.push({ no: e.no, was, next, vo: e.vo });
  }

  // ---- the Vendor Orders each of them needs ----
  const later: ((no: string) => Promise<void>)[] = [], vendorOrders: string[] = [], drawn = new Set<string>();
  const newNo = async (code: string) => {
    for (let tries = 0; tries < 5; tries++) {
      const n = await t.nextNo('VPO', day.yyyymm);
      if (!(n >= 1)) throw new Error('Could not get an order number. Try again.');
      const cand = `VPO-${day.yymmdd}-${String(n).padStart(3, '0')}`;
      if (drawn.has(cand) || valuesOf(await t.get('pt_vendorOrders/' + code, 'orderNo', cand)).length) continue;   // one made the old way
      drawn.add(cand);
      return cand;
    }
    throw new Error('Could not get a free order number. Try again.');
  };
  /** The links to put on the print order; the writes themselves wait in `later` until its number is known. */
  const orders = async (po: any, vo: PapersVo | undefined, seed: string, mine: ((no: string) => Promise<void>)[]): Promise<any> => {
    if (!vo) throw new Error('The Vendor Order lines of this print order were not sent — refresh the page and try again.');
    const link: any = { ...(po.vo || {}) };
    for (const kind of KINDS) {
      const ref = link[kind], base = ref && ref.code && ref.id ? `pt_vendorOrders/${ref.code}/${ref.id}` : '', had = base ? await t.get(base) : null, want = vo[kind];
      if (had && started(had)) {
        if (want !== null) throw new Error(`The printer has started delivering on ${had.orderNo} — nothing was saved. Press Refresh; that order is changed on Vendor Orders.`);
        continue;
      }
      if (want === null) throw new Error(`The Vendor Order of print order ${po.no || ''} ${PAPERS_CHANGED}`);
      if (!want.length) {
        const w = linesMatch(kind, [], po.items); if (w) throw new Error(w);
        if (had && had.status !== 'Cancelled') { vendorOrders.push(String(had.orderNo)); mine.push(async () => {
          await cas(base + '/status', had.status, 'Cancelled', `Vendor Order ${had.orderNo}`); await cas(base + '/staffUpdatedAt', had.staffUpdatedAt, nowIso, `Vendor Order ${had.orderNo}`); }); }
        continue;
      }
      if (po.cancelled) throw new Error('A cancelled print order has no Vendor Order lines — press Refresh.');
      const w = linesMatch(kind, want, po.items); if (w) throw new Error(w);
      const prev: Record<string, any> = {}; for (const l of linesOf(had)) if (l.flowPart) prev[l.flowPart] = l;
      const lines = want.map(l => { const p = prev[l.flowPart] || {}; return { ...l, dispatchedQty: 0, lineId: p.lineId || l.lineId, ...(!l.deliveryDate && p.deliveryDate ? { deliveryDate: p.deliveryDate } : {}) }; });
      if (had) {
        link[kind] = { code: had.vendorCode || ref.code, id: had.id || ref.id, orderNo: had.orderNo };
        vendorOrders.push(String(had.orderNo));
        mine.push(async () => {
          await cas(base + '/lines', had.lines, lines, `Vendor Order ${had.orderNo}`);
          await cas(base + '/status', had.status, had.status === 'Cancelled' ? 'Placed' : had.status, `Vendor Order ${had.orderNo}`);
          await cas(base + '/staffUpdatedAt', had.staffUpdatedAt, nowIso, `Vendor Order ${had.orderNo}`); });
        continue;
      }
      const code = String(po.printer?.code || ''), id = `vpo_flow_${c.now}_${stableId(seed + '|' + kind)}`;
      if (!SEGMENT.test(code)) throw new Error('The printer\'s code looks wrong.');
      const orderNo = await newNo(code);
      link[kind] = { code, id, orderNo }; vendorOrders.push(orderNo);
      mine.push(async no => cas(`pt_vendorOrders/${code}/${id}`, null, { id, orderNo, vendorCode: code, vendorName: po.printer.name || code, service: 'Block print', ...(vo.channel ? { channel: vo.channel } : {}), orderType: kind,
        orderDate: day.dmy, status: 'Placed', notes: `From the PPC plan — ${po.orderNo} (${no})`,
        // the page wrote its own guess of the print order's number into the notes of the lines
        lines: lines.map(l => ({ ...l, notes: String(l.notes || '').replace(/\(PPC [^)]*\)/, `(PPC ${no})`) })),
        createdBy: c.email, createdAt: nowIso, demandSource: 'ppc', flowPrintOrder: no }, `Vendor Order ${orderNo}`));
    }
    return Object.keys(link).length ? { vo: link } : {};
  };
  for (const e of edits) {
    if (e.was.test) continue;                                   // a test order never makes a Vendor Order
    const mine: typeof later = [];
    Object.assign(e.next, await orders(e.next, e.vo, c.rqKey + '|' + e.no, mine));
    later.push(async () => { for (const f of mine) await f(e.no); });
  }
  const made: { n: typeof fresh[number]; link: any; mine: typeof later }[] = [];
  for (const n of fresh) {
    const mine: typeof later = [];
    made.push({ n, mine, link: n.had || c.test ? {} : await orders({ ...n.o, items: n.items }, n.o.vo, n.poKey, mine) });
  }

  // ---- and write: the print orders, then what the printer sees ----
  const printOrders: string[] = [], date = new Date(c.now + 5.5 * 3600_000).toISOString().slice(0, 10);
  for (const e of edits) { await cas('pt_flowPrintOrders/' + e.no, e.was, e.next, `Print order ${e.no}`); printOrders.push(e.no); }
  for (const { n, link, mine } of made) {
    if (n.had) { printOrders.push(String(n.had.no)); continue; }
    let no = '';
    for (let tries = 0; tries < 5 && !no; tries++) {
      let cand = n.o.reservedNo || '';
      if (!cand) {
        const k = await t.nextNo(pre, day.yyyymm);
        if (!(k >= 1)) throw new Error('Could not get a print order number. Try again.');
        cand = `${pre}-${day.yyyymm}-${String(k).padStart(3, '0')}`;
      }
      const rec = { no: cand, date, orderNo: n.o.orderNo, printer: { code: n.o.printer.code, name: n.o.printer.name || n.o.printer.code }, items: n.items, at: nowIso, by: c.email, test: !!c.test, requestKey: n.poKey, ...link };
      // create-only: a number that already exists (made the old way) is skipped, never written over
      if (await t.cas('pt_flowPrintOrders/' + cand, null, rec) !== CHANGED) no = cand;
      else if (n.o.reservedNo) throw new Error(`Print order ${cand} was raised by somebody else at the same moment — nothing was saved. Press the button again.`);
    }
    if (!no) throw new Error('Could not get a free print order number. Try again.');
    printOrders.push(no);
    later.push(async () => { for (const f of mine) await f(no); });
  }
  for (const f of later) await f('');
  return { printOrders, vendorOrders };
}
