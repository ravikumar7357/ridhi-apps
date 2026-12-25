/* ACTION · THE OFFICE TURNS PRINTED GOODS AWAY (25 Dec) — the three saves of the page's vendors/portal/printer-receive.js. Office only.
 *
 *   reject     before it is taken in: a record on the printer's own order (pt_vendorOrders/<code>/<id>/vRej/<rj>) and a notice for the admins'
 *              bell (pt_recvRejects/<rj>)
 *   received   found damaged after it was received (admin): the same two, and the metres / pieces come off that receipt of the challan, which
 *              opens again when it was closed as complete
 *   seen       an admin has seen the notice
 *
 * All or nothing, with the order and the challan read FRESH. The page's own limit for a reject also takes off what was received already, worked
 * out from the whole flow; here it is checked against what the printer sent and we have not rejected (batches waiting for approval do not
 * count), so this check can be the wider one, never the narrower. A repeat of the same request finds its own notice and writes nothing. */

import { txKit, requestKey, CHANGED } from './tx-kit.ts';
import type { FlowDeps } from './flow-fabric-ready.ts';

export const REJECT_REASONS = ['Print fault', 'Colour wrong', 'Damaged / stain', 'Short length', 'Other'];
export interface PrinterRejectInput {
  requestId: string; op: 'reject' | 'received' | 'seen';
  code?: string; printer?: string; voId?: string; lineId?: string; line?: number; sku?: string;   // which line of which printer order
  qty?: number; reason?: string; note?: string; fabric?: string;
  no?: string; receipt?: string; key?: string;                                                    // received: which line of which receipt
  id?: string;                                                                                    // seen: which notice
}
const s = (v: unknown) => String(v ?? '').trim();
const UC = (v: unknown) => s(v).toUpperCase();
const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
const nf = (n: number) => Number(n).toLocaleString('en-US');
const qtyTxt = (q: number, unit: string) => nf(r2(q)) + (unit === 'pcs' ? ' pcs' : ' m');
const PART = /^[^/.#$[\]]{1,200}$/;
const listOf = (v: any): any[] => (Array.isArray(v) ? v : Object.values(v || {})).filter(Boolean);

export function checkPrinterReject(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op === 'seen') return PART.test(String(x.id || '')) ? '' : 'Which notice?';
  if (x.op !== 'reject' && x.op !== 'received') return 'Unknown operation.';
  if (!PART.test(String(x.code || '')) || !PART.test(String(x.voId || ''))) return 'Which printer order?';
  if (!Number.isInteger(x.line) || x.line < 0) return 'Which line?';
  if (x.op === 'received' && ![x.no, x.receipt, x.key].every(v => PART.test(String(v || '')))) return 'Which receipt?';
  if (typeof x.qty !== 'number' || !Number.isFinite(x.qty) || !(x.qty > 0)) return 'Type how much is rejected.';
  if (!REJECT_REASONS.includes(x.reason)) return 'Pick a reason.';
  if (x.reason === 'Other' && !s(x.note)) return 'Write what is wrong in the note.';
  if (s(x.note).length > 1000 || s(x.fabric).length > 300 || s(x.printer).length > 200) return 'That text is too long.';
  return '';
}

/** What the printer sent of a line that still counts: its batches (an extra only once approved), less what we rejected. Pure (vpSentKept). */
export function sentKept(o: any, l: any): number {
  const run = o.orderType === 'running', ids = new Set(listOf(o.lines).map(x => x.lineId).filter(Boolean));
  const same = (a: any) => (run ? [UC(a.sku), UC(a.fabricType), String(a.printDirection || '').toLowerCase(), UC(a.color)].join('|') : UC(a.sku));
  const sent = listOf(o.vSent).filter(b => +b.qty > 0 && ((b.lineId && b.lineId === l.lineId) || (!ids.has(b.lineId) && same(b) === same(l))))
    .filter(b => !b.removed && !b.rejected && (!b.ask || !!b.approved)).reduce((a, b) => a + +b.qty, 0);
  const back = listOf(o.vRej).filter(r => +r.qty > 0 && (r.lineId ? r.lineId === l.lineId : UC(r.sku) === UC(l.sku))).reduce((a, r) => a + +r.qty, 0);
  return r2(Math.max(0, r2(sent) - r2(back)));
}
/** The flow lines a printer's line is for (vprKeys). */
const keysOf = (l: any): string[] => {
  const parts = Array.isArray(l.parts) ? l.parts : s(l.flowPart).split('+').filter(Boolean);
  return (parts.length ? parts : l.flowKey ? [l.flowKey] : []).map((p: unknown) => String(p).split('|')).filter((p: string[]) => p[1] !== 'ruffle').map((p: string[]) => p[0]);
};

export async function printerReject(email: string, x: PrinterRejectInput, d: FlowDeps): Promise<{ ok: true; repeat: boolean; id: string }> {
  const bad = checkPrinterReject(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor) throw new Error('Only the office can reject printed goods.');
  if (x.op !== 'reject' && !pr.admin) throw new Error(x.op === 'seen' ? 'Only an admin can mark this as seen.' : 'Only an admin can change a receipt.');
  if (!pr.admin && !(pr.tabs || []).includes('flchl')) throw new Error('Rejecting printed goods needs the Challans section. Ask an admin to give your account access to it.');
  const at = new Date(d.now()).toISOString(), id = x.op === 'seen' ? String(x.id) : 'rj_' + requestKey(email, 'printer-reject', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql), notice = await t.get('pt_recvRejects/' + id);
    const put = (p: string, v: unknown) => ({ k: 'put', p, v, t: at });
    if (x.op === 'seen') {
      if (!notice) throw new Error('That notice is not there any more — press Refresh.');
      if (notice.status !== 'pending') return { ok: true as const, repeat: true, id };
      const p = 'pt_recvRejects/' + id;
      await t.save([put(p + '/status', 'seen'), put(p + '/seenBy', email), put(p + '/seenAt', at)], 'server · reject seen');
      return { ok: true as const, repeat: false, id };
    }
    if (notice) return { ok: true as const, repeat: true, id };
    const root = `pt_vendorOrders/${x.code}/${x.voId}`;
    await t.lock('printer-reject|' + root);                    // two rejects of one order at once must not both take the same pieces
    const o = await t.get(root), l = o && listOf(o.lines)[x.line!];
    if (!l || s(l.lineId) !== s(x.lineId) || UC(l.sku) !== UC(x.sku)) throw new Error('That line is not on the printer\'s order any more — press Refresh.');
    const note = s(x.note), reason = String(x.reason);
    const base = { status: 'pending', code: x.code, printer: s(x.printer) || x.code, orderNo: o.orderNo || x.voId, voId: x.voId };
    if (x.op === 'reject') {
      const unit = o.orderType === 'running' ? 'm' : 'pcs', q = r2(x.qty), what = `${o.orderNo || x.voId} ${s(l.sku)}`.trim();
      if (unit === 'pcs' && q !== Math.round(q)) throw new Error(`${what}: pieces are whole.`);
      const most = sentKept(o, l);
      if (q > most + 1e-9) throw new Error(`${what}: ${qtyTxt(q, unit)} is more than the ${qtyTxt(most, unit)} the printer entered.`);
      const rec = { lineId: l.lineId || '', sku: l.sku || '', qty: q, unit, reason, note, at, by: email };
      const fabric = (unit === 'm' && s(l.fabricType)) || s(x.fabric);
      const item = unit === 'm' ? [l.fabricType, l.printDirection].filter(Boolean).join(' · ') : (l.articleSubtype || l.articleType || '');
      await t.save([put(`${root}/vRej/${id}`, rec), put('pt_recvRejects/' + id, { ...base, fabric, item, ...rec })], 'server · printed goods rejected');
      return { ok: true as const, repeat: false, id };
    }
    // found damaged after it was received: off that receipt, onto the printer's order
    const cp = 'pt_flowChallans/' + x.no, c = await t.get(cp), key = String(x.key), rc = c?.receipts?.[x.receipt!], cl = listOf(c?.lines).find(y => y.key === key);
    const cur = rc?.items?.[key], had = Number(cur) || 0;
    if (!cl || !(had > 0)) throw new Error('That receipt is not there any more — close History and press Refresh.');
    if (!keysOf(l).includes(key)) throw new Error('That line of the printer\'s order is not for this challan line — press Refresh.');
    const unit = cl.print && cl.print.kind === 'sku' ? 'pcs' : 'm', q = r2(x.qty), what = `${cl.orderNo || c.orderNo} ${s(cl.sku)}`.trim();
    if (unit === 'pcs' && q !== Math.round(q)) throw new Error(`${what}: pieces are whole.`);
    if (q > had + 1e-9) throw new Error(`${what}: only ${qtyTxt(had, unit)} was received on this receipt.`);
    const left = r2(had - q), from = `${x.no}/${x.receipt}`, rec = { lineId: l.lineId || '', sku: l.sku || '', qty: q, unit, reason, note, at, by: email, fromReceipt: from };
    const moved = `The receipt on ${x.no} was changed by someone else — nothing was saved. Press Refresh and try again.`;
    if (await t.cas(`${cp}/receipts/${x.receipt}/items/${key}`, cur, left > 0 ? left : null) === CHANGED) throw new Error(moved);
    if (c.closed && !c.closed.short && await t.cas(cp + '/closed', c.closed, null) === CHANGED) throw new Error(moved);
    await t.save([put(`${cp}/receipts/${x.receipt}/rejectedLater/${id}`, { key, qty: q, reason, note, at, by: email }), put(`${root}/vRej/${id}`, rec),
      put('pt_recvRejects/' + id, { ...base, fabric: cl.fabric || '', item: cl.item || '', later: true, ...rec })], 'server · received goods rejected');
    return { ok: true as const, repeat: false, id };
  }, email);
}
