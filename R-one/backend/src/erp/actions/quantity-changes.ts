/* ACTION · A QUANTITY CHANGE ON AN APPROVED SALES ORDER: asked, approved or turned down (25 Dec, lane orders).
 *
 * Pages: ERP/frontend/app/src/app/orders/quantity-sheet.js (soQtyBulkRun), raise-sales-order.js (soQtyPlan, soQtyRun),
 *        quantity-changes.js (ordQtyApprove, ordQtyReject), quantity-trim-papers.js (ordQtyTrimPatch).
 *   op 'ask'      items [{ orderNo, sku, to, why }] → one waiting request per line on the sales order (qtyAdjustments). Nothing else moves.
 *                 Needs "Can approve sales orders".
 *   op 'approve'  orderNo, logId → the plan is worked out AGAIN from what is true now; the order's lines, the order book and the request move
 *                 together. Going down, the printers' papers follow: the PPC plan, the print orders and the vendor orders. Needs the Order Console.
 *   op 'reject'   orderNo, logId, why → the request is turned down with the reason.
 * A quantity never goes below what was already cut, received or pressed; one request at a time waits on a line; extra goes onto the line with the
 * latest delivery date, a cut comes off the latest first.
 *
 * Here: ONE transaction, read fresh, all or nothing (a sheet with one bad line saves nothing; the page saves the lines its plan took, 100 at a
 * time, and sends only those), with the lock the sales-order approval takes. The ids come from the request: a repeat writes nothing.
 * What was made is read once per request, whole (madeReader). `lineOf` (the server's order lines, at most 30 s old) gives the received pieces of
 * completed Job Work; without it the finished days, the biggest register, are read as well. NOT here: giving back a B2B order's stock (b2bpsReleaseOnChange), which the page
 * saves by itself afterwards. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, type Tx } from './tx-kit.ts';
import { mergeBase } from './report-reads.ts';
import { nf } from './challan-kit.ts';

export const QTY_NO_ASK = 'Approving a sales order needs permission. Ask an admin to switch on "Can approve sales orders" for your account.';
export const QTY_NO_APPROVE = 'Approving a quantity change needs the Order Console.';
export const QTY_NO_ANSWER = 'Answering a quantity change needs the Order Console.';
export const QTY_MAX = 300;

export interface QtyPerms { admin?: boolean; vendor?: boolean; soApprove?: boolean; tabs?: string[]; replTabs?: string[] }
export interface QtyDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<QtyPerms | null>;
  now: () => number;
  /** the order line as ordLines() has it (the server's order-lines service); only its received pieces are used */
  lineOf?: (orderNo: string, sku: string) => Promise<{ received?: number } | null>;
}
export interface QtyInput { requestId: string; op: 'ask' | 'approve' | 'reject'; items?: { orderNo: string; sku: string; to: number | string; why: string }[]; via?: string; orderNo?: string; logId?: string; why?: string }

const s = (v: unknown) => String(v == null ? '' : v).trim();
const uc = (v: unknown) => s(v).toUpperCase();
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const int = (v: unknown) => parseInt(String(v), 10) || 0;
const round2 = (v: number) => Math.round(v * 100) / 100;
const valsOf = (v: any): any[] => Object.values(v && typeof v === 'object' ? v : {}).filter((r: any) => r && typeof r === 'object');
const KEY_OK = /^[^.#$[\]/]{1,200}$/;
/** page: soQtyStage — a record without a stage applied on the spot, before requests existed */
const stageOf = (a: any) => String((a && a.stage) || 'applied');
/** page: soBookId */
const bookId = (no: unknown, sku: unknown) => 'ob_so_' + uc(no) + '_' + uc(sku);

export function checkQty(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op === 'ask') {
    if (!Array.isArray(x.items) || !x.items.length) return 'There is nothing to write.';
    if (x.items.length > QTY_MAX) return `Ask for at most ${QTY_MAX} changes at a time.`;
    if (x.via !== undefined && x.via !== 'sheet') return 'Where the change was asked is not known.';
    const seen = new Set<string>();
    for (const it of x.items) {
      if (!it || typeof it !== 'object' || !KEY_OK.test(s(it.orderNo)) || !s(it.sku) || s(it.sku).length > 120) return 'A line on the list has no order or SKU.';
      const k = uc(it.orderNo) + '|' + uc(it.sku);
      if (seen.has(k)) return `${uc(it.orderNo)} ${uc(it.sku)} is on the list twice.`;
      seen.add(k);
      if (!s(it.why)) return 'Say why it is changing — it goes on the order beside the figure.';
      if (s(it.why).length > 1000) return 'The reason is too long.';
    }
    return '';
  }
  if (x.op !== 'approve' && x.op !== 'reject') return 'Say what to do: ask, approve or reject.';
  if (!KEY_OK.test(s(x.orderNo))) return 'Which order?';
  if (!KEY_OK.test(s(x.logId))) return 'Which request?';
  if (x.op === 'reject' && !s(x.why)) return 'Say why it is being turned down — the sales team reads it on the order.';
  if (s(x.why).length > 1000) return 'The reason is too long.';
  return '';
}

interface Line { key: string; i: number; l: any }
interface Plan { err: string; sku: string; from: number; to: number; moves: { key: string; from: number; to: number }[] }

/** Pieces of each register, added up by ORDER|SKU. */
type Made = { cut: Map<string, number>; got: Map<string, number>; press: Map<string, number>; qc: Map<string, number> };
type MadeOf = () => Promise<Made>;
/** The registers of what was made, read ONCE for the whole request, on the first need: a sheet has up to 300 lines. Read whole and compared as the
 *  page does (trimmed, capitals): the database's own filter is exact and would miss an order typed as "amz-1". It reads the whole register to
 *  filter it as well, so nothing is lost by asking for all of it. */
function madeReader(t: Tx, d: QtyDeps): MadeOf {
  const sum = (reg: any, f: (r: any) => number) => {
    const by = new Map<string, number>();
    for (const r of valsOf(reg)) { const k = uc(r.orderNo) + '|' + uc(r.sku); by.set(k, (by.get(k) || 0) + f(r)); }
    return by;
  };
  let all: Promise<Made> | null = null;
  return () => all || (all = (async () => {
    const cut = sum(await t.get('pt_cuttingData'), r => int(r.pieces) - (r.rejected === true ? int(r.rejPieces) : 0));
    const open = await t.get('pt_baseData');
    const got = sum(d.lineOf ? open : mergeBase(open, await t.get('pt_baseDone')), r => n(r.receivedPieces));
    return { cut, got, press: sum(await t.get('pt_pressInventory'), r => int(r.pieces)), qc: sum(await t.get('pt_qcChecks'), r => n(r.ok)) };
  })());
}
/** What was already made on this line (page: soDoneOn): cut net of rejected pieces, received back, pressed or passed at QC. */
async function doneOn(madeOf: MadeOf, d: QtyDeps, no: string, sku: string) {
  const m = await madeOf(), k = uc(no) + '|' + uc(sku), of = (by: Map<string, number>) => by.get(k) || 0;
  const live = d.lineOf ? await d.lineOf(uc(no), uc(sku)) : null;
  const cut = Math.max(0, of(m.cut)), made = Math.max(of(m.got), n(live && live.received)), pressed = Math.max(of(m.press), of(m.qc));
  return { cut, made, pressed, floor: Math.max(cut, made, pressed) };
}

/** page: soQtyPlan. `except` = the request being answered. */
async function planOf(madeOf: MadeOf, d: QtyDeps, no: string, o: any, sku: string, want: unknown, except?: string): Promise<Plan> {
  const no_ = (err: string): Plan => ({ err, sku: uc(sku), from: 0, to: 0, moves: [] });
  if (!o || typeof o !== 'object') return no_('That order is gone.');
  if (s(o.status || 'draft') !== 'approved') return no_('Only an approved order has anything in the order book to change. Edit a draft on the order itself.');
  /* the key a line is stored under, not its place among the lines that are left: the same thing unless the list has holes */
  const mine: Line[] = Object.entries<any>(o.lines || {}).filter(([, l]) => l).map(([key, l], i) => ({ key, i, l })).filter(x => uc(x.l.sku) === uc(sku));
  if (!mine.length) return no_('That SKU is not on this order.');
  const now = mine.reduce((a, x) => a + (parseFloat(x.l.qty) || 0), 0), to = parseFloat(String(want));
  if (!isFinite(to) || to < 0) return no_('What should the new quantity be?');
  if (Math.round(to) !== to) return no_('Pieces have to be a whole number.');
  if (to === now) return no_('That is what it already says.');
  const waiting = valsOf(o.qtyAdjustments).find(a => a.id !== except && uc(a.sku) === uc(sku) && stageOf(a) === 'pending');
  if (waiting) return no_(`A change to ${nf(waiting.to)} is already waiting for production to approve. They have to answer that one first.`);
  const done = await doneOn(madeOf, d, no, sku);           // asked going up as well: more may have been made than even the higher figure
  if (to < done.floor) return no_(floorSay(done));
  const order = mine.slice().sort((a, b) => s(a.l.deliveryDate).localeCompare(s(b.l.deliveryDate)) || a.i - b.i), moves: Plan['moves'] = [];
  if (to > now) {
    const last = order[order.length - 1], q = parseFloat(last.l.qty) || 0;
    moves.push({ key: last.key, from: q, to: q + (to - now) });
  } else {
    let cut = now - to;
    for (let j = order.length - 1; j >= 0 && cut > 0; j--) {
      const q = parseFloat(order[j].l.qty) || 0, take = Math.min(q, cut);
      if (!take) continue;
      cut -= take;
      moves.push({ key: order[j].key, from: q, to: q - take });
    }
  }
  return { err: '', sku: uc(sku), from: now, to, moves };
}
function floorSay(done: { cut: number; made: number; pressed: number; floor: number }) {
  const which = [done.cut === done.floor && 'cut', done.made === done.floor && 'received', done.pressed === done.floor && 'pressed'].filter(Boolean).join(' / ');
  return `${nf(done.floor)} piece(s) have already been ${which} against this order, so it cannot go below ${nf(done.floor)}. Set it to ${nf(done.floor)} to close it at what was made.`;
}

/** The printers' papers of a line that went down (page: ordQtyTrimPatch): path → value, and what was done. */
async function trimOf(t: Tx, orderNo: string, sku: string, to: number, email: string, now: string) {
  const patch: Record<string, unknown> = {}, said: string[] = [], key = orderNo + '__' + sku;
  if (!KEY_OK.test(key)) return { patch, said };
  const ppc: Record<string, any> = {};
  const plan: any = ppc[key] = await t.get('pt_ppc/' + key);
  if (!plan || !(+plan.qty > to)) return { patch, said };
  Object.assign(patch, { [`pt_ppc/${key}/qty`]: to, [`pt_ppc/${key}/editedAt`]: now, [`pt_ppc/${key}/editedBy`]: email, [`pt_ppc/${key}/editedWhy`]: 'Order quantity cut to ' + to });
  /* cloth already on a challan keeps its metres (page: flowChIndex — not a cancelled challan, not embroidery, not a line moved to another one) */
  const onChallan = valsOf(await t.get('pt_flowChallans')).some(c => !c.cancelled && c.kind !== 'emb'
    && (Array.isArray(c.lines) ? c.lines : Object.values(c.lines || {})).some((l: any) => l && !l.ruffleOnly && l.key === key && !(c.moved && c.moved[key])));
  if (!onChallan && plan.fabric && +plan.fabric.perPc > 0) patch[`pt_ppc/${key}/fabric/metres`] = round2(to * +plan.fabric.perPc);
  said.push(`PPC plan ${n(plan.qty)} → ${to}` + (onChallan ? ' (cloth is on a challan, its metres stay)' : ''));
  for (const [no, p] of Object.entries<any>((await t.get('pt_flowPrintOrders')) || {})) {
    const it = p && !p.test && p.items && p.items[key];
    if (it && +it.pcs > to) { patch[`pt_flowPrintOrders/${no}/items/${key}/pcs`] = to; said.push(`${no} ${it.pcs} → ${to}`); }
  }
  for (const [code, list] of Object.entries<any>((await t.get('pt_vendorOrders')) || {})) for (const [stored, o] of Object.entries<any>(list && typeof list === 'object' ? list : {})) {
    if (!o || typeof o !== 'object' || o.status === 'Cancelled' || !o.lines) continue;
    const prog = (o.flowProg && o.flowProg.items) || {};
    for (const [i, l] of Object.entries<any>(o.lines)) {
      if (!l) continue;
      const parts = String(l.flowPart || l.flowKey || '').split('+').map(p => p.split('|')[0]).filter(Boolean);
      if (!parts.includes(key)) continue;
      if ((l.deliveries || []).length || +l.dispatchedQty > 0) { said.push(`${o.orderNo} has deliveries — change it on Vendor Orders`); continue; }
      const at = `pt_vendorOrders/${o.vendorCode || code}/${o.id || stored}/lines/${i}/`;
      const forOrders = (q: number) => (Array.isArray(l.forOrders) ? l.forOrders : []).map((f: any) => (f && f.orderNo === orderNo ? { ...f, qty: q } : f));
      if (l.kind === 'running' || +l.meters > 0) {
        for (const k of parts) if (!(k in ppc)) ppc[k] = KEY_OK.test(k) ? await t.get('pt_ppc/' + k) : null;
        const oldT = parts.reduce((a, k) => a + (+((ppc[k] || {}).qty) || 0), 0), newT = parts.reduce((a, k) => a + (k === key ? to : +((ppc[k] || {}).qty) || 0), 0);
        if (!(oldT > 0) || !(newT < oldT)) continue;
        const given = parts.reduce((a, k) => a + (+(prog[k] || {}).given || 0), 0), nm = Math.max(round2((+l.meters || 0) * newT / oldT), given);
        if (nm >= +l.meters) continue;
        patch[at + 'meters'] = nm; patch[at + 'forOrders'] = forOrders(newT);
        said.push(`${o.orderNo} ${l.meters} m → ${nm} m`);
      } else if (+l.qty > to) {
        const sent = valsOf(o.vSent).filter(v => v.lineId === l.lineId).reduce((a, v) => a + (+v.qty || 0), 0), it = prog[key] || {};
        const nq = Math.max(to, sent, +it.given || 0, +it.back || 0);
        if (nq >= +l.qty) continue;
        patch[at + 'qty'] = nq; patch[at + 'forOrders'] = forOrders(nq);
        said.push(`${o.orderNo} ${l.qty} → ${nq}` + (nq > to ? ` (the printer has already worked on ${nq})` : ''));
      }
    }
  }
  return { patch, said };
}

export async function quantityChanges(email: string, x: QtyInput, d: QtyDeps): Promise<any> {
  const p = await d.perms(email), tabs = ([] as string[]).concat((p && p.tabs) || [], (p && p.replTabs) || []);
  const admin = !!p && !p.vendor && p.admin === true;
  if (x && x.op === 'ask') { if (!admin && !(p && !p.vendor && p.soApprove === true)) throw new Error(QTY_NO_ASK); }
  else if (!admin && !(p && !p.vendor && tabs.includes('ord'))) throw new Error(x && x.op === 'approve' ? QTY_NO_APPROVE : QTY_NO_ANSWER);
  const bad = checkQty(x);
  if (bad) throw new Error(bad);
  const now = new Date(d.now()).toISOString(), rk = requestKey(email, 'quantity-changes', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql), changes: object[] = [], put = (path: string, v: unknown) => changes.push({ k: 'put', p: path, v, t: now }), madeOf = madeReader(t, d);
    if (x.op === 'ask') {
      const items = x.items!.map((it, i) => ({ no: s(it.orderNo), sku: uc(it.sku), to: it.to, why: s(it.why), id: `adj_${d.now()}_${String(i).padStart(4, '0')}_${rk}` }));
      const orders = [...new Set(items.map(it => it.no))].sort(), held = new Map<string, any>(), skipped: string[] = [];
      for (const no of orders) await t.lock('approve-sales-order|' + no);
      for (const no of orders) held.set(no, await t.get('pt_salesOrders/' + no));
      let repeated = 0;
      for (const it of items) {
        const o = held.get(it.no);
        if (valsOf(o && o.qtyAdjustments).some(a => a.requestKey === rk && uc(a.sku) === it.sku)) { repeated++; continue; }
        const plan = await planOf(madeOf, d, it.no, o, it.sku, it.to);
        if (plan.err) { skipped.push(items.length > 1 ? `${it.no} ${it.sku}: ${plan.err}` : plan.err); continue; }
        put(`pt_salesOrders/${it.no}/qtyAdjustments/${it.id}`, { id: it.id, sku: plan.sku, from: plan.from, to: plan.to, why: it.why, by: email, at: now, ...(x.via ? { via: x.via } : {}), stage: 'pending', requestKey: rk });
      }
      if (skipped.length) throw new Error((items.length > 1 ? 'Nothing was asked: ' : '') + skipped.slice(0, 6).join(' · ') + (skipped.length > 6 ? ` …and ${skipped.length - 6} more` : ''));
      const asked = changes.length;
      if (asked) for (const no of orders) if (changes.some((c: any) => c.p.startsWith(`pt_salesOrders/${no}/`))) put(`pt_salesOrders/${no}/updatedAt`, now);
      await t.save(changes, 'server · ask for a quantity change');
      return { ok: true, op: x.op, repeat: !asked && repeated > 0, asked };
    }

    const no = s(x.orderNo), id = s(x.logId), base = `pt_salesOrders/${no}/`, log = `${base}qtyAdjustments/${id}/`;
    await t.lock('approve-sales-order|' + no);
    const o: any = await t.get('pt_salesOrders/' + no);
    if (!o) throw new Error('That order is gone.');
    const a = (o.qtyAdjustments || {})[id];
    if (!a) throw new Error('That request is gone.');
    /* the answer has its own key (answerKey): requestKey stays the ask's, or the same ask sent again after an answer would be filed twice */
    if (a.answerKey === rk) return { ok: true, op: x.op, repeat: true };   // this very answer, already saved
    if (stageOf(a) !== 'pending') throw new Error('That one has already been answered.');
    if (x.op === 'reject') {
      put(log + 'stage', 'rejected'); put(log + 'decidedBy', email); put(log + 'decidedAt', now); put(log + 'decidedWhy', s(x.why)); put(log + 'answerKey', rk);
      await t.save(changes, 'server · turn down a quantity change');
      return { ok: true, op: x.op, repeat: false };
    }
    const plan = await planOf(madeOf, d, no, o, a.sku, a.to, id);
    if (plan.err) throw new Error(`${a.sku}: ${plan.err}`);
    const bid = bookId(no, a.sku), book: any = KEY_OK.test(bid) ? await t.get('pt_orderBook/' + bid) : null;
    const trim = plan.to < plan.from ? await trimOf(t, no, uc(a.sku), plan.to, email, now) : { patch: {}, said: [] };
    for (const m of plan.moves) { put(`${base}lines/${m.key}/qty`, m.to); put(`${base}lines/${m.key}/previousQty`, m.from); }
    put(log + 'stage', 'applied'); put(log + 'decidedBy', email); put(log + 'decidedAt', now); put(log + 'appliedFrom', plan.from); put(log + 'answerKey', rk);
    put(base + 'updatedAt', now);
    if (book) put(`pt_orderBook/${bid}/qty`, plan.to);
    Object.entries(trim.patch).forEach(([path, v]) => put(path, v));
    await t.save(changes, 'server · approve a quantity change');
    return { ok: true, op: x.op, repeat: false, sku: plan.sku, from: plan.from, to: plan.to, orderBook: !!book, papers: trim.said };
  }, email);
}
