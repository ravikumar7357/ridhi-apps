/* ACTION · A VENDOR ORDER REQUEST (25 Dec) — raised, rejected or taken back. Approving one is approve-vendor-order.ts.
 *
 * Today (ERP/frontend/app/src/app/vendors/orders/vendor-order-requests.js vrqSubmit / vrqReject / vrqWithdraw) the page checks against its
 * own copy and writes the whole request: pressing twice raises two, and an answer can be written over somebody else's.
 *
 * Here, in ONE database transaction, as the signed-in person:
 *   submit     the vendor read FRESH from the master, the printer cap on fresh orders (cut, printing, not for a Shopify shop: as voPlace), then
 *              pt_vendorOrderReqs/<id> in the page's shape, written only where nothing is yet. The vendor sees nothing of it.
 *   reject     { id, reason }  an approver, with a reason, and only while it waits
 *   withdraw   { id }          whoever raised it, or an approver, only while it waits
 * Safe to repeat: the request carries the key of what made it (requestKey) and of what answered it (answerKey).
 *
 * Still on the page (it needs the whole order book): "this order is the Production flow's", and the question about a colour already given. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import { capProblems, demandOrders, checkPlaceInput, isPrinting, istDay } from './place-vendor-order.ts';

export const VRQ_VENDOR = 'A vendor cannot raise an order.';
export const VRQ_NO_RAISE = 'Raising a vendor order request needs the Vendor Order Requests section. Ask an admin to switch it on for your account.';
export const VRQ_NO_APPROVE = 'Approving a vendor order request needs permission. Ask an admin to switch on "Can approve vendor order requests" for your account.';
export const VRQ_NOT_YOURS = 'Only the person who raised it can withdraw it.';
export const VRQ_GONE = 'That request is gone — press Refresh.';

export interface VrqInput {
  requestId: string; op: 'submit' | 'reject' | 'withdraw';
  id?: string; reason?: string;                                                                                      // reject / withdraw
  vendorCode?: string; service?: string; kind?: 'running' | 'cut'; channel?: string; filler?: string; notes?: string; why?: string; lines?: any[];   // submit
}
export interface VrqDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<{ admin?: boolean; vreqApprove?: boolean; vendor?: boolean; [right: string]: unknown } | null>;
  now: () => number;
}
export interface VrqOut { ok: true; op: string; id: string; reqNo: string; repeat: boolean }

const KEY_OK = /^[^/\s.#$\[\]][^/.#$\[\]]{0,199}$/;

/** Plain-words reason the input cannot be used, or ''. */
export function checkVrq(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op === 'reject' || x.op === 'withdraw') {
    if (!KEY_OK.test(String(x.id || ''))) return 'Which request?';
    if (x.op === 'reject' && (typeof x.reason !== 'string' || !x.reason.trim())) return 'Say why it is rejected, so whoever raised it knows what to change.';
    return x.op === 'reject' && x.reason.length > 2000 ? 'The reason is too long.' : '';
  }
  if (x.op !== 'submit') return 'What should be done with the request?';
  for (const f of ['service', 'channel', 'filler', 'notes', 'why']) if (x[f] !== undefined && (typeof x[f] !== 'string' || x[f].length > 5000)) return `The ${f} must be text.`;
  /* The same checks an order goes through. The quick Give from the Demand totals names no channel and the page takes that, so a missing one
   * is not refused here: any allowed word stands in for it. */
  return checkPlaceInput({ ...x, channel: x.channel || 'B2B', fillService: /^\s*filling\s*$/i.test(x.service || '') });
}

const rowOf = (l: any) => { const { _key, ...rest } = l; return rest; };

export async function vendorOrderRequest(email: string, x: VrqInput, d: VrqDeps): Promise<VrqOut> {
  const wrong = checkVrq(x);
  if (wrong) throw new Error(wrong);
  const p = await d.perms(email), approver = !!p && !p.vendor && !!(p.admin || p.vreqApprove);
  const mayRaise = approver || (!!p && !p.vendor && Array.isArray(p.tabs) && p.tabs.includes('vreq'));
  if (x.op === 'reject' && !approver) throw new Error(VRQ_NO_APPROVE);
  if (!mayRaise) throw new Error(p?.vendor ? VRQ_VENDOR : VRQ_NO_RAISE);
  const now = d.now(), nowIso = new Date(now).toISOString(), key = requestKey(email, 'vendor-order-request', x.requestId);

  return d.tx(async sql => {
    const t = txKit(sql);
    if (x.op !== 'submit') {
      const path = 'pt_vendorOrderReqs/' + x.id, r = await t.get(path);
      if (!r || typeof r !== 'object') throw new Error(VRQ_GONE);
      const reqNo = String(r.reqNo || x.id), out = { ok: true as const, op: x.op, id: x.id!, reqNo };
      if (r.answerKey === key) return { ...out, repeat: true };
      if (r.status !== 'pending') throw new Error(x.op === 'reject' ? `${reqNo} is not waiting for approval any more (${r.status}).` : `${reqNo} has already been answered, so it cannot be withdrawn.`);
      if (x.op === 'withdraw' && !approver && String(r.requestedBy || '').toLowerCase() !== email.toLowerCase()) throw new Error(VRQ_NOT_YOURS);
      const why = String(x.reason || '').trim(), log = Array.isArray(r.log) ? r.log : [];
      const next = { ...r, answerKey: key, ...(x.op === 'reject'
        ? { status: 'rejected', rejectedBy: email, rejectedAt: nowIso, rejectReason: why, log: [...log, { at: nowIso, by: email, what: 'Rejected — ' + why }] }
        : { status: 'withdrawn', withdrawnBy: email, withdrawnAt: nowIso, log: [...log, { at: nowIso, by: email, what: 'Withdrawn' }] }) };
      if (await t.cas(path, r, next) === CHANGED) throw new Error(`${reqNo} was changed by somebody else a moment ago — press Refresh.`);
      return { ...out, repeat: false };
    }

    await t.lock('vendor-order-request|' + key);                  // the same request twice at once: the second sees what the first wrote
    const code = String(x.vendorCode).trim(), all = valuesOf(await t.get('pt_vendorOrderReqs'));
    const before = all.find(r => r.requestKey === key);
    if (before) return { ok: true as const, op: x.op, id: String(before.id), reqNo: String(before.reqNo), repeat: true };
    const vend = valuesOf(await t.get('pt_masters/vendor')).find(v => v.active !== false && String(v.code) === code);
    if (!vend) throw new Error('That vendor is not active in the vendor master any more.');
    const service = String(x.service || 'Block print'), channel = String(x.channel || '');

    if (x.kind === 'cut' && isPrinting(service) && !/Shopify/.test(channel)) {
      const vos: { code: string; name: string; o: any }[] = [];
      for (const [c, orders] of Object.entries((await t.get('pt_vendorOrders')) || {})) for (const o of valuesOf(orders)) vos.push({ code: c, name: String(o.vendorName || c), o });
      const over = capProblems(x.lines!, await demandOrders(await t.get('pt_salesOrders'), x.lines!.map(l => l.sku), no => t.get('pt_orderBook', 'orderNo', no)), vos);
      if (over.length) throw new Error('Over the cap: ' + over.slice(0, 3).join(' · ') + (over.length > 3 ? ` and ${over.length - 3} more` : ''));
    }

    /* The number's tail comes from the request, not from chance; one that is taken moves on along the key, so it is never used twice. */
    const taken = new Set(all.map(r => String(r.reqNo || '').trim().toUpperCase())), pfx = 'VRQ-' + istDay(now).yymmdd + '-';
    let reqNo = '';
    for (let i = 0; i < 50 && !reqNo; i++) { const n = pfx + requestKey(key, 'no', String(i)).padEnd(3, '0').slice(0, 3).toUpperCase(); if (!taken.has(n)) reqNo = n; }
    if (!reqNo) throw new Error('Could not get a free request number. Try again.');
    const id = 'vrq_' + now + '_' + key.slice(0, 5).padEnd(5, '0'), name = String(vend.desc || vend.name || code);
    const rec = {
      id, reqNo, status: 'pending', vendorCode: code, vendorName: name, category: String(vend.category || ''), service, orderType: x.kind,
      ...(channel ? { channel } : {}), ...(x.filler ? { filler: x.filler } : {}), notes: String(x.notes || ''), why: String(x.why || ''),
      lines: x.lines!.map(rowOf), requestedBy: email, requestedAt: nowIso, log: [{ at: nowIso, by: email, what: 'Raised for ' + name }], requestKey: key,
    };
    if (await t.cas('pt_vendorOrderReqs/' + id, null, rec) === CHANGED) throw new Error('This request could not be saved just now — nothing was saved. Try again.');
    return { ok: true as const, op: x.op, id, reqNo, repeat: false };
  }, email);
}
