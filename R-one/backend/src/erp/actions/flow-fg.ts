/* ACTION · FINISHED GOODS, "FROM QC — TO ACCEPT": accept, reject, or clear the list (25 Dec).
 *
 * The page (flow/flow-qcfg.js) writes in one patch:
 *   accept   a RECEIVE row in the India store (pt_fgiLedger) + a log line (pt_flowFgSend, 'accepted')
 *   reject   checks with minus figures on the Job Work entries QC passed, newest first, so the pieces wait for QC again + a log line
 *   clear    a 'cleared' log line for each line on the list; India stock is not touched
 * Two people are kept apart there by a counter for accept and reject (nothing for clear). Here a lock per SKU, with QC's checks, the store's
 * rows and the log of that SKU read FRESH in the same transaction, so nobody can take in more than QC passed.
 *
 * HOW MANY WAIT, the page's flowFgToAccept: made (the most of pressed and QC ok, never more than ordered) − in India stock − cleared.
 * The order line comes from deps.lineOf (Complete from stock uses the same); without it nothing is guessed, it is refused.
 * QC checks made before the form asked for an order name none; the page shares them out among the SKU's orders. That sharing needs every order
 * of the SKU, so here they only widen what is allowed: at least what the named checks say, at most with all of the unnamed ones. */

import { txKit, requestKey, valuesOf } from './tx-kit.ts';
import { ppcKey } from './ppc-plan.ts';
import { istStamp, skuPartsOf } from './qc-pass.ts';
import type { FlowDeps } from './flow-fabric-ready.ts';
import type { Sql } from '../../lib/pg.ts';

export const FG_MAX_LINES = 25;
export const NO_FG_RIGHT = 'This list is the Finished Goods team\'s — this account has no Finished Goods right.';
export interface FgLineIn { key: string; orderNo: string; sku: string; pcs: number }
export interface FlowFgInput { requestId: string; op: 'accept' | 'reject' | 'clear'; lines: FgLineIn[]; note?: string; why?: string }
export interface FgOrderLine { qty?: number; pressed?: number; handedAt?: string; shopDoneAt?: string }
export interface FlowFgDeps extends FlowDeps {
  lineOf?: (orderNo: string, sku: string) => Promise<FgOrderLine | null>;
  /** the page's own check of a receipt against its order (fg-entry-page.ts) */
  recvOrderCheck?: (skuRows: any[], v: any) => Promise<any>;
  skuOf?: (sql: Sql, sku: string) => Promise<any>;
}
const s = (v: unknown) => String(v ?? '').trim();
const UC = (v: unknown) => s(v).toUpperCase();
const n0 = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const nf = (n: number) => Number(n).toLocaleString('en-US');

export function checkFlowFg(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!['accept', 'reject', 'clear'].includes(x.op)) return 'Unknown operation.';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'Which line?';
  if (x.op !== 'clear' && x.lines.length !== 1) return 'One line at a time.';
  if (x.lines.length > FG_MAX_LINES) return `At most ${FG_MAX_LINES} lines at a time.`;
  const once = new Set<string>();
  for (const l of x.lines) {
    if (!l || !s(l.orderNo) || !s(l.sku) || l.key !== ppcKey(l.orderNo, l.sku)) return 'A line does not match its order — refresh the page.';
    if (once.has(l.key)) return 'A line is on the list twice.';
    once.add(l.key);
    if (!Number.isInteger(l.pcs) || !(l.pcs > 0)) return 'How many pieces?';
  }
  if (x.op !== 'accept' && !s(x.why)) return x.op === 'reject' ? 'Say why they are rejected.' : 'Say why the list is cleared.';
  if (s(x.why).length > 1000 || s(x.note).length > 1000) return 'That text is too long.';
  return '';
}

/** What waits of one line: [at least, at most] — the same number unless some of QC's checks of this SKU name no order. Pure. */
export function fgWaiting(line: FgOrderLine, orderNo: string, sku: string, qc: any[], fgi: any[], sent: any[]): [number, number] {
  const qty = n0(line.qty), cap = (n: number) => Math.max(0, Math.min(qty, n)), O = UC(orderNo), S = UC(sku);
  const of = (r: any) => !!r && UC(r.orderNo) === O && UC(r.sku) === S;
  const named = qc.filter(of).reduce((a, c) => a + n0(c.ok), 0);
  const loose = qc.filter(c => c && UC(c.sku) === S && !s(c.orderNo)).reduce((a, c) => a + n0(c.ok), 0);
  const inStore = fgi.filter(r => of(r) && (r.txnType === 'RECEIVE' || (r.txnType === 'TRANSFER_IN' && r.confirmed === true && r.reversed !== true))).reduce((a, r) => a + n0(r.qty), 0);
  const india = line.handedAt || line.shopDoneAt ? qty : cap(inStore);
  const cleared = sent.filter(h => of(h) && h.status === 'cleared').reduce((a, h) => a + n0(h.pcs), 0);
  const left = (ok: number) => Math.max(0, Math.max(cap(n0(line.pressed)), cap(ok)) - india - cleared);
  return [left(named), left(named + Math.max(0, loose))];
}

/** The Job Work entries a reject is taken back from: those with passes left, newest first, the rest on none. Pure (the page's flowFgReject). */
export function rejectParts(rows: any[], n: number): [string, number][] {
  const net = new Map<string, number>(), last = new Map<string, string>();
  for (const c of rows) { const b = s(c.baseId), at = String(c.addedAt || c.date || ''); net.set(b, (net.get(b) || 0) + n0(c.ok)); if (at > (last.get(b) || '')) last.set(b, at); }
  const order = [...net.keys()].filter(b => b && net.get(b)! > 0).sort((a, b) => String(last.get(b)).localeCompare(String(last.get(a))));
  const parts: [string, number][] = [];
  let left = n;
  for (const b of order) { if (left <= 0) break; const k = Math.min(left, net.get(b)!); parts.push([b, k]); left -= k; }
  if (left > 0) parts.push(['', left]);
  return parts;
}

export async function flowFinishedGoods(email: string, x: FlowFgInput, d: FlowFgDeps): Promise<{ ok: true; repeat: boolean; lines: number }> {
  const bad = checkFlowFg(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor || !(pr.admin || (pr.tabs || []).includes('fgi'))) throw new Error(NO_FG_RIGHT);
  if (!d.lineOf) throw new Error('The order lines are not on this server yet, so nothing can be accepted here — nothing was saved.');
  if (x.op === 'accept' && !d.recvOrderCheck) throw new Error('The order check for a receipt is not on this server yet, so stock cannot be received here — nothing was saved.');
  const now = d.now(), at = new Date(now).toISOString(), rq = requestKey(email, 'flow-fg', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql), out: { k: string; p: string; v: unknown; t: string }[] = [];
    const put = (p: string, v: unknown) => out.push({ k: 'put', p, v, t: at });
    // one at a time for a SKU, in a fixed order so two people clearing cannot wait for each other; the same lock as every stock entry
    for (const sku of [...new Set(x.lines.map(l => UC(l.sku)))].sort()) await t.lock('fg-sku:' + sku);
    if (await t.get('pt_flowFgSend/fgs_' + rq + '0')) return { ok: true as const, repeat: true, lines: x.lines.length };
    for (const [i, l] of x.lines.entries()) {
      const sku = UC(l.sku), what = `${l.orderNo} · ${sku}`;
      const plan = await t.get('pt_ppc/' + l.key);
      if (!plan || plan.route === 'outsource' || /^(SHP|ONL)-/.test(UC(l.orderNo))) throw new Error(`${what} is not on the "From QC — to accept" list any more — press Refresh.`);
      const line = await d.lineOf!(l.orderNo, sku);
      if (!line) throw new Error(`${what} is not on the order book any more — press Refresh.`);
      const list = async (path: string) => valuesOf(await t.get(path, 'sku', sku)).filter(r => UC(r.sku) === sku);
      const qc = await list('pt_qcChecks'), fgi = await list('pt_fgiLedger'), sent = await list('pt_flowFgSend');
      const [least, most] = fgWaiting(line, l.orderNo, sku, qc, fgi, sent);
      if (l.pcs > most) throw new Error(most > 0 ? `${what}: only ${nf(most)} passed QC and are not in India stock.` : `${what}: nothing is waiting any more — press Refresh.`);
      if (x.op === 'clear' && l.pcs < least) throw new Error(`${what}: ${nf(least)} are waiting now, not ${nf(l.pcs)} — press Refresh.`);
      const log = (rec: object) => put(`pt_flowFgSend/fgs_${rq}${i}`, { orderNo: l.orderNo, sku, at, by: email, ...rec });
      if (x.op === 'clear') { log({ pcs: l.pcs, status: 'cleared', why: s(x.why) }); continue; }
      if (x.op === 'accept') {
        const chk = (await d.recvOrderCheck!(fgi, { sku, qty: l.pcs, orderNo: l.orderNo, pick: 'console', flow: true })) || {};
        if (chk.err && !chk.needOver) throw new Error('Not accepted: ' + chk.err);
        const over = chk.needOver ? { overQty: chk.overQty, overReason: 'passed QC (Production flow)', overOrdered: chk.overOrdered, overStatus: 'open' } : {};
        const id = 'RCP-' + rq, note = s(x.note);
        put('pt_fgiLedger/' + id, { _id: id, txnType: 'RECEIVE', sku, qty: l.pcs, date: istStamp(now).slice(0, 10), reason: '', orderNo: l.orderNo, orderSource: 'console', ...over,
          receivedFrom: 'QC (Production flow)', remarks: 'Accepted from QC' + (note ? ' — ' + note : ''), createdAt: at, createdBy: email });
        log({ pcs: l.pcs, status: 'accepted', note, fgId: id });
        continue;
      }
      const p = await skuPartsOf(sql, sku, d.skuOf), mine = qc.filter(c => UC(c.orderNo) === UC(l.orderNo));
      rejectParts(mine, l.pcs).forEach(([b, k], j) => {
        const id = `qc_${rq}${j}`;
        put('pt_qcChecks/' + id, { id, date: istStamp(now), checkedBy: 'Finished Goods', brand: p.brand, articleType: p.at, subtype: p.sub, color: p.col, size: p.size,
          sku, checked: -k, ok: -k, forAlteration: 0, rejected: 0, fgReject: k, orderNo: l.orderNo, ...(b ? { baseId: b } : {}),
          remarks: 'Rejected by Finished Goods: ' + s(x.why), addedBy: email, addedAt: at });
      });
      log({ pcs: l.pcs, status: 'rejected', why: s(x.why) });
    }
    await t.save(out, 'server · finished goods from QC');
    return { ok: true as const, repeat: false, lines: x.lines.length };
  }, email);
}
