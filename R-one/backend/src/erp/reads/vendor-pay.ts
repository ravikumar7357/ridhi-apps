/* WHAT VENDORS CHARGE AND WHAT THEY ARE OWED, ANSWERED BY THE SERVER. Read only. Two views of Finance & HR:
 *
 *   prate  the Vendor rate list          (finance-hr.js renderHr view "prate", with printer-rates.js prUsage / prWhat / prStatus)
 *   vpay   the vendor payout of a month  (vendor-payout.js vpayRows / vpayLive / renderVpay, with printer-rates.js prRateRowFor / prRateWhy)
 *
 * EXACTLY THE PAGE'S (its rules, in its order):
 *  - a rate reaches an order line when the vendor, the work, the unit and the names agree (prLineMatches); only an APPROVED rate prices one; the
 *    narrowest colour range wins; no colour count on the design = only a rate for any number, or bands that all say one price; a rate told apart by
 *    a word ("Gadd") prices nothing; two fillers and no word on which = no rate
 *  - "on live orders" counts lines that are not cancelled on orders that are not cancelled; the search does not change it
 *  - the payout is what was KEPT of accepted deliveries, dated by the day the goods came, cancelled orders included (marked `gone`); a line with no
 *    rate is listed with the reason and adds nothing; a frozen half is given back as it was settled; the full month is the two halves, each frozen
 *    or live on its own, with the AMOUNTS added. Nothing is rounded.
 * The word rules (services, spellings, sizes, colour ranges) are the ones of actions/printer-rate-edit.ts: one copy for the check of a rate and
 * for its use.
 *
 * WRITTEN AGAIN, for speed only: the page tries every rate on every line. Here the rates and the lines are first put together by vendor, unit and
 * names, so each rate meets only the lines it could reach. The answer is the same (test/read-vendor-pay.test.ts runs the page's own code beside it).
 *
 * THE KEY OF A PAYOUT ROW HAS NO RATE IN IT. On the page it does, but a key is written to the check's log as it is, and pay figures never reach a
 * log. Rows for the same work at different prices are told apart by their place, cheapest first ("no rate" before all): `line`.
 *
 * Refused rather than guessed: a figure that is not a number, a frozen half that is not a list, registers that could not be read. */

import type { Obj } from '../rules-biz/vendor-orders.ts';
import { ptList, isObj, flattenVendorOrders, voRunning, voLines, voDels, vlOk, VendorNames, mustBeFinite } from '../rules-biz/vendor-orders.ts';
import { voDayOf, voDayKey, mdbIndex } from '../rules-biz/vendor-deliveries.ts';
import { PR_SERVICES, PR_SVC_AMBIGUOUS, prSvc, prSvcKey, prIsRunning, prIsFill, prNameKey, prSizeKey, prColSpec, prColLabel, prCols, prWhat, rowsOf, hrN } from '../actions/printer-rate-edit.ts';
import { prStatus } from '../actions/printer-rates.ts';
import { payFrozen, payFrozenRows, type PayRegs } from './payouts.ts';
import { FreshRegs, whole, textIn, deadline, type KitDeps } from './vendor-read-kit.ts';

export const vendorPayPaths: string[] = ['pt_printerRates', 'pt_vendorOrders', 'pt_vendorMap', 'pt_masters', 'pt_masterDB', 'pt_payoutFreezes'];

export const MAX_LIMIT = 2000;
const WORK_MS = 10_000;
const VPAY_TYPE = 'Vendor';                       // the type a vendor freeze is filed under in pt_payoutFreezes
const STATUSES = ['Approved', 'Pending', 'Refused'];

export interface VendorPayQuery { view: 'prate' | 'vpay'; status: string; month: string; period: 1 | 2 | 3; q: string; offset: number; limit: number }

/** The question as the screen asks it, or a plain reason it cannot be answered. */
export function checkVendorPayQuery(x: unknown): { q: VendorPayQuery } | { error: string } {
  if (!isObj(x)) return { error: 'The question must be an object with a view.' };
  const view = String(x.view ?? '').trim().toLowerCase();
  if (view !== 'prate' && view !== 'vpay') return { error: 'view must be "prate" (vendor rate list) or "vpay" (vendor payout).' };
  const status = String(x.status ?? '').trim(), month = String(x.month ?? '').trim();
  if (status && view !== 'prate') return { error: 'A status can be asked for on the vendor rate list only.' };
  if (status && !STATUSES.includes(status)) return { error: `status must be one of ${STATUSES.join(', ')} (or left out).` };
  let period = 3;
  if (view === 'prate') { if (month || x.period != null) return { error: 'The vendor rate list is not by month.' }; }
  else {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
    if (!m) return { error: 'month is needed and must look like 2026-11.' };
    if (Number(m[1]) < 2000 || Number(m[1]) > 2100) return { error: 'month must be a year from 2000 to 2100.' };
    period = x.period == null || x.period === '' ? 3 : Number(x.period);
    if (period !== 1 && period !== 2 && period !== 3) return { error: 'period must be 1 (1st to 15th), 2 (16th to the end) or 3 (full month).' };
  }
  const q = textIn(x.q, 'The search');
  if ('err' in q) return { error: q.err };
  const offset = whole(x.offset, 0, 0, 10_000_000, 'offset'), limit = whole(x.limit, MAX_LIMIT, 1, MAX_LIMIT, 'limit');
  if (typeof offset === 'string') return { error: offset };
  if (typeof limit === 'string') return { error: limit };
  return { q: { view, status, month, period: period as 1 | 2 | 3, q: q.v.toLowerCase(), offset, limit } };
}

/* ---- the rates and the order lines, put together by what they are for ---- */

/** One rate, with what decides whether it reaches a line. */
interface Rate { r: Obj; approved: boolean; service: string; fill: boolean; filler: string; label: boolean; at: string }
/** One order line, the same way. `at` = vendor, unit and names in one text: a rate and a line with another `at` never meet. */
interface Line { o: Obj; l: Obj; run: boolean; m: Obj | null; services: Set<string>; first: string; filler: string; at: string }

export interface VendorPayRegs { rates: Rate[]; byAt: Map<string, Rate[]>; lines: Line[]; used: Map<Rate, number>; names: VendorNames; mdbOf: (sku: unknown) => Obj | undefined; pay: PayRegs }

const atOf = (vendor: unknown, ...what: string[]) => JSON.stringify([String(vendor), ...what]);

/** What work an order line is (prLineServices): the order's own word, else what the firm's kind means; a kind that says nothing gates nothing. */
function servicesOf(names: VendorNames, o: Obj): string[] {
  const own = o.service ? prSvc(o.service) : null;
  if (own) return [own.key];
  const cat = names.category(o.vendorCode), amb = Object.hasOwn(PR_SVC_AMBIGUOUS, hrN(cat)) ? PR_SVC_AMBIGUOUS[hrN(cat)] : null;
  if (amb) return amb.slice();
  const one = prSvcKey(cat);
  return one ? [one] : PR_SERVICES.map(s => s.key);
}

export function buildVendorPayRegs(data: Record<string, any>): VendorPayRegs {
  const names = new VendorNames(data.pt_masters, data.pt_vendorMap), mdbOf = mdbIndex(data.pt_masterDB);
  const rates: Rate[] = rowsOf(data.pt_printerRates).map(r => ({ r, approved: prStatus(r) === 'Approved', service: hrN(r.service), fill: prIsFill(r), filler: prNameKey(r.filler),
    label: !!prColLabel(r.colours), at: prIsRunning(r) ? atOf(r.vendor, 'running', prNameKey(r.fabric), prNameKey(r.print))
      : atOf(r.vendor, 'cut', prNameKey(r.articleType), prNameKey(r.subtype), prSizeKey(r.size)) }));
  const byAt = new Map<string, Rate[]>();
  rates.forEach(x => { const l = byAt.get(x.at); if (l) l.push(x); else byAt.set(x.at, [x]); });      // in the list's own order, as the page filters it
  const lines: Line[] = [], used = new Map<Rate, number>();
  flattenVendorOrders(data.pt_vendorOrders).forEach(o => {
    const own = servicesOf(names, o), services = new Set(own.map(hrN));
    voLines(o).forEach((l: Obj) => {
      const run = voRunning(o) || l.kind === 'running', m = run ? null : mdbOf(l.sku) || null;
      const x: Line = { o, l, run, m, services, first: own[0] || '', filler: String(l.filler || o.filler || '').trim(),
        at: run ? atOf(o.vendorCode, 'running', prNameKey(l.fabricType || ''), prNameKey(l.printDirection || ''))
          : atOf(o.vendorCode, 'cut', prNameKey(l.articleType || (m && m.articleType) || ''), prNameKey(l.articleSubtype || (m && m.subtype) || ''), prSizeKey(l.size || (m && m.size) || '')) };
      lines.push(x);
      if (o.status !== 'Cancelled' && !l.cancelled) (byAt.get(x.at) || []).forEach(rt => { if (reaches(rt, x)) used.set(rt, (used.get(rt) || 0) + 1); });
    });
  });
  const pf = data.pt_payoutFreezes;
  return { rates, byAt, lines, used, names, mdbOf, pay: { base: [], rate: [], adv: [], jwAdj: [], freezes: isObj(pf) ? pf : {} } };
}

/** prLineMatches, for a rate and a line that already have the same `at`. A filling rate is for one filler: where the line says which, another one's
 *  rate is not this rate. */
const reaches = (x: Rate, ln: Line): boolean => ln.services.has(x.service) && !(x.fill && ln.filler && prNameKey(ln.filler) !== x.filler);

const money = (r: Obj): number => parseFloat(r.rate) || 0;
/** Does the rate's colour range cover a design of n colours? (prColCovers; labels are already out) */
const covers = (r: Obj, n: number): boolean => { const sp = prColSpec(r.colours); return !sp || (n >= sp.from && n <= sp.to); };
const width = (r: Obj): number => { const sp = prColSpec(r.colours); return !sp ? Infinity : sp.to === Infinity ? 1e6 : sp.to - sp.from + 1; };
/** The design's colour count: the line's own, else the master row's. */
const colourCount = (l: Obj, m: Obj | null | undefined): number => parseInt((l.colours != null && l.colours !== '' ? l.colours : m && m.printColours) as string, 10);

/** The rate that prices one line, the row itself, or null (prRateRowFor). */
function rateRowOf(v: VendorPayRegs, ln: Line): Obj | null {
  const n = colourCount(ln.l, ln.m), cols = Number.isFinite(n) && n > 0 ? n : 0;
  const cand = (v.byAt.get(ln.at) || []).filter(x => x.approved && reaches(x, ln) && !x.label);
  let hits = cand.filter(x => (cols ? covers(x.r, cols) : !prColSpec(x.r.colours))).sort((a, b) => width(a.r) - width(b.r));
  if (!hits.length && !cols && cand.length && new Set(cand.map(x => String(money(x.r)))).size === 1 && new Set(cand.map(x => x.filler)).size === 1)
    hits = [{ ...cand[0]!, r: { ...cand[0]!.r, colours: '', anyBand: true } }];
  if (hits.length > 1 && hits.some(x => x.fill) && new Set(hits.map(x => x.filler)).size > 1) return null;
  return hits[0] ? hits[0].r : null;
}

/** Why a line has no rate, in the page's words (prRateWhy). Asked only when rateRowOf gave none. */
function whyNoRate(v: VendorPayRegs, ln: Line): string {
  const all = (v.byAt.get(ln.at) || []).filter(x => reaches(x, ln));
  if (!all.length) return 'no rate in the Vendor rate list reaches this work';
  const ok = all.filter(x => x.approved);
  if (!ok.length) return all.length + ' rate(s) match but none is approved yet';
  const fillers = [...new Set(ok.filter(x => x.fill).map(x => String(x.r.filler || '').trim()).filter(Boolean))];
  if (fillers.length > 1) return 'two fillers are priced — ' + fillers.join(' and ') + ' — and neither the order nor the line says which one this is. Open the order in Vendor Orders '
    + 'and set its filler';
  const n = colourCount(ln.l, ln.l.kind !== 'running' ? v.mdbOf(ln.l.sku) : null);     // the page looks at the line's kind only here, not at the order's
  if (n > 0) return 'the design has ' + n + ' colours and no approved rate covers that count';
  const prices = [...new Set(ok.filter(x => !x.label).map(x => 'Rs.' + money(x.r)))];
  if (prices.length > 1) return 'the colour bands charge different prices (' + prices.join(', ') + ') and this design has no colour count written — put one on the SKU in the master database';
  return 'no approved rate covers a design with no colour count written';
}

/* ---- the vendor rate list ---- */

export interface VendorRateLine { key: string; vendorCode: string; vendor: string; known: boolean; service: string; what: string; rate: number; unit: string; status: string; used: number; notes: string }

export function buildVendorRates(v: VendorPayRegs, q: Pick<VendorPayQuery, 'status' | 'q'>) {
  const shown = v.rates.filter(({ r }) => !q.status || prStatus(r) === q.status)
    .filter(({ r }) => !q.q || [v.names.name(r.vendor), r.vendor, r.service, prWhat(r), r.notes].join(' ').toLowerCase().includes(q.q));
  const rows: VendorRateLine[] = shown.map(x => ({ key: String(x.r._key), vendorCode: String(x.r.vendor), vendor: String(v.names.name(x.r.vendor)), known: v.names.known(x.r.vendor),
    service: String(x.r.service || 'Block print'), what: prWhat(x.r), rate: money(x.r), unit: prIsRunning(x.r) ? 'per m' : 'per pc', status: prStatus(x.r), used: v.used.get(x) || 0, notes: String(x.r.notes ?? '') }));
  mustBeFinite('the vendor rate list', ...rows.map(r => r.rate));
  const paid = rows.filter(r => r.status === 'Approved').map(r => r.rate);
  return { all: v.rates.length, rows, summary: { rates: rows.length, vendors: new Set(shown.map(x => x.r.vendor)).size,
    lowest: paid.length ? paid.reduce((a, b) => Math.min(a, b)) : 0, highest: paid.length ? paid.reduce((a, b) => Math.max(a, b)) : 0,
    waiting: v.rates.filter(x => prStatus(x.r) === 'Pending').length, unreached: rows.filter(r => !r.used).length } };
}

/* ---- the vendor payout ---- */

const byVendorAndWhat = (a: Obj, b: Obj) => String(a.vendor).toLowerCase().localeCompare(String(b.vendor).toLowerCase()) || String(a.what).toLowerCase().localeCompare(String(b.what).toLowerCase());
/** What a rate row says about itself (vpayRateNote). */
const rateNote = (r: Obj | null): string => (r ? (r.service || 'Block print') + (r.anyBand ? ', every colour band charges this' : '')
  + (prCols(r) ? ', ' + prCols(r) + ' colours' : '') + (r.approvedBy ? ', approved by ' + r.approvedBy : '') : '');

/** One half worked out from the orders (vpayLive). */
function liveHalf(v: VendorPayRegs, yr: number, mo: number, half: number, check: () => void): Obj[] {
  const ym = String(yr) + String(mo).padStart(2, '0'), last = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const from = ym + (half === 1 ? '01' : '16'), to = ym + (half === 1 ? '15' : last);
  const g: Record<string, Obj> = {};
  for (const ln of v.lines) {
    const came = voDels(ln.l).map((d: Obj) => ({ d, ok: vlOk(d) as Obj | null, day: voDayKey(voDayOf(d.date)) }))
      .filter(x => x.ok && x.day && x.day >= from && x.day <= to && (parseFloat(x.ok.qty) || 0) > 0);      // not accepted yet = not owed yet
    if (!came.length) continue;
    check();
    const { o, l, m, run } = ln, row = rateRowOf(v, ln), rate = row ? money(row) : null;
    const what = (run ? [l.fabricType, l.color, l.printDirection] : [l.articleType || (m && m.articleType), l.articleSubtype || (m && m.subtype), l.size || (m && m.size)]).filter(Boolean).join(' · ');
    const key = [o.vendorCode, run ? 'running' : 'cut', what, rate == null ? 'no-rate' : rate].join('|');
    const t = g[key] ??= { key, vendorCode: o.vendorCode, vendor: v.names.name(o.vendorCode), run, unit: run ? 'm' : 'pcs', what, rate, rateNote: rateNote(row), why: row ? '' : whyNoRate(v, ln),
      service: row ? (row.service || '') : ln.first, qty: 0, over: 0, rej: 0, gone: 0, dels: [] };
    for (const { ok } of came) {
      const kept = parseFloat(ok!.qty) || 0;
      t.qty += kept; t.over += parseFloat(ok!.over) || 0; t.rej += parseFloat(ok!.rej) || 0;
      if (o.status === 'Cancelled' || l.cancelled) t.gone += kept;              // cancelling does not un-receive what came before
      t.dels.push(1);
    }
  }
  return Object.values(g).map(x => Object.assign(x, { amount: x.rate == null ? 0 : x.qty * x.rate })).sort(byVendorAndWhat);
}

/** The payout of a half, frozen or live, or of the month: the two halves put together (vpayRows). */
function payoutRows(v: VendorPayRegs, yr: number, mo: number, period: number, check: () => void): Obj[] {
  if (period === 3) {
    const m: Record<string, Obj> = {};
    [1, 2].forEach(p => payoutRows(v, yr, mo, p, check).forEach(x => {
      const t = m[x.key];
      if (!t) { m[x.key] = Object.assign({}, x, { dels: (x.dels || []).slice() }); return; }
      ['qty', 'over', 'rej', 'gone', 'amount'].forEach(f => { t[f] = (t[f] || 0) + (x[f] || 0); });     // AMOUNTS are added, never priced again
      t.dels = t.dels.concat(x.dels || []);
      t.frozen = t.frozen && x.frozen;
    }));
    return Object.values(m).sort(byVendorAndWhat);
  }
  const held = payFrozenRows(v.pay, VPAY_TYPE, yr, mo, period);
  if (!held) return liveHalf(v, yr, mo, period, check);
  if (!Array.isArray(held)) throw new Error('the frozen figures for this fortnight are not a list, so the vendor payout is not worked out');
  return held.map((x: Obj) => Object.assign({ over: 0, rej: 0, gone: 0, why: '', dels: [] }, x, { rate: x.rate == null ? null : x.rate, frozen: true }));
}

export interface VendorPayLine { line: string; vendorCode: string; vendor: string; service: string; what: string; unit: string; qty: number; rate: number | null; amount: number;
  over: number; rejected: number; cancelled: number; why: string; rateNote: string; frozen: boolean; deliveries: number }

export function buildVendorPayout(v: VendorPayRegs, q: Pick<VendorPayQuery, 'month' | 'period' | 'q'>, check: () => void = () => {}) {
  const [yr, mo] = q.month.split('-').map(Number) as [number, number];
  const all = payoutRows(v, yr, mo, q.period, check);
  /* the place of each row among those for the same work, before the search takes any away */
  const line = new Map<Obj, string>(), same = new Map<string, Obj[]>();
  all.forEach(r => { const k = [r.vendorCode, r.run ? 'running' : 'cut', r.what].join('|'), l = same.get(k); if (l) l.push(r); else same.set(k, [r]); });
  same.forEach((l, k) => l.sort((a, b) => (a.rate == null ? -1 : a.rate) - (b.rate == null ? -1 : b.rate)).forEach((r, i) => line.set(r, k + '|#' + (i + 1))));
  const num = (x: unknown) => (x == null ? 0 : x) as number, say = (x: unknown) => String(x ?? '');
  const rows: VendorPayLine[] = all.filter(r => !q.q || [r.vendor, r.vendorCode, r.service, r.what].join(' ').toLowerCase().includes(q.q))
    .map(r => ({ line: line.get(r)!, vendorCode: say(r.vendorCode), vendor: say(r.vendor), service: say(r.service), what: say(r.what), unit: r.run ? 'm' : 'pcs', qty: num(r.qty), rate: r.rate, amount: num(r.amount),
      over: num(r.over), rejected: num(r.rej), cancelled: num(r.gone), why: say(r.why), rateNote: say(r.rateNote), frozen: !!r.frozen, deliveries: ptList(r.dels).length }));
  for (const r of rows) mustBeFinite('a vendor payout line', r.qty, r.amount, r.over, r.rejected, r.cancelled, r.rate == null ? 0 : r.rate);
  const sum = (f: 'amount' | 'over' | 'rejected') => rows.reduce((t, r) => t + r[f], 0), none = rows.filter(r => r.rate == null);
  const summary = { vendors: new Set(rows.map(r => r.vendorCode)).size, lines: rows.length, payable: sum('amount'), noRate: none.length, noRateQty: none.reduce((t, r) => t + r.qty, 0),
    over: sum('over'), returned: sum('rejected') };
  mustBeFinite('the vendor payout total', ...Object.values(summary));
  return { all: all.length, frozen: payFrozen(v.pay, VPAY_TYPE, yr, mo, q.period), rows, summary };
}

export class VendorPayService {
  private regs: FreshRegs<VendorPayRegs>;
  constructor(d: KitDeps) { this.regs = new FreshRegs(d, buildVendorPayRegs); }

  /** The vendor rate list, or the vendor payout of a month. Never throws: a failure is { ok: false, error }. */
  async query(raw: unknown) {
    try {
      const chk = checkVendorPayQuery(raw);
      if ('error' in chk) return { ok: false as const, error: chk.error };
      const { q } = chk, cur = await this.regs.current(), at = new Date(cur.at).toISOString();
      const page = <T>(rows: T[]) => ({ total: rows.length, offset: q.offset, rows: rows.slice(q.offset, q.offset + q.limit) });
      if (q.view === 'prate') {
        const a = buildVendorRates(cur.value, q);
        return { ok: true as const, view: q.view, at, summary: a.summary, all: a.all, ...page(a.rows) };
      }
      const a = buildVendorPayout(cur.value, q, deadline(WORK_MS));
      return { ok: true as const, view: q.view, month: q.month, period: q.period, at, frozen: a.frozen, summary: a.summary, all: a.all, ...page(a.rows) };
    } catch (e: any) {
      return { ok: false as const, error: String(e?.message || e).slice(0, 300) };
    }
  }
}
