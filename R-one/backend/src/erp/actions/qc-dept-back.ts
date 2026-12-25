/* ACTION · BACK FROM SPOTTING OR TOUCHING — part or all of one send comes back, passed by QC or rejected (25 Dec).
 *
 * Page: ERP/frontend/app/src/app/production/quality-control.js, qcDeptBack. One new QC check that names the send (refId): the pieces
 * passed (ok) or rejected, checked 0, because they were counted when they were sent. Never more than is still there. Rejected pieces
 * need a reason and are scrapped on the send's own order; a send that names none, on the SKU's oldest unfinished order.
 *
 * Right: what shows the buttons — admin, "Can edit production entries", or the QC tab; never a vendor.
 * Repeat: the check stands under the page's id, or one made from the request: found = nothing is written again. */

import type { Sql } from '../../lib/pg.ts';
import { requestKey, txKit } from './tx-kit.ts';
import { NO_RIGHT, REJ_REASONS, istStamp, mayQc, type QcPerms } from './qc-pass.ts';
import { askErr, nf, norm, num, QC_ID, rowsOf, s } from './qc-entry.ts';

const GONE = 'That entry is not there any more — press Refresh.';
export interface QcDeptBackInput {
  requestId: string; sendId: string; qty: number | string; reject?: boolean; rejWhy?: string; rejNote?: string;
  id?: string;               // the page's id of the new check
  lineHold?: boolean;        // the page's switch (a reason, and the order of the scrap); not sent = on
}
export interface QcDeptBackDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<QcPerms | null>;
  now: () => number;
  /** the SKU's oldest unfinished order, '' when none (page: qcScrapOrderOf). Only for a send that names no order. */
  scrapOrderOf?: (sql: Sql, sku: string) => Promise<string>;
}

export function checkQcDeptBack(x: any): string {
  const bad = askErr(x, 'sendId');
  if (bad) return bad;
  if (x.reject !== undefined && typeof x.reject !== 'boolean') return 'Passed or rejected?';
  const n = Number(s(x.qty) || 0);
  if (!Number.isInteger(n)) return 'The pieces must be a whole number.';
  if (!(n > 0)) return x.reject ? 'Type how many pieces are rejected.' : 'Type how many pieces came back.';
  if (x.id !== undefined && !QC_ID.test(String(x.id))) return 'The check id looks wrong. Refresh the page and try again.';
  return '';
}

export async function qcDeptBack(email: string, x: QcDeptBackInput, d: QcDeptBackDeps): Promise<any> {
  const bad = checkQcDeptBack(x);
  if (bad) throw new Error(bad);
  if (!mayQc(await d.perms(email))) throw new Error(NO_RIGHT);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), q = Number(x.qty), hold = x.lineHold !== false;
  const id = x.id || 'qc_' + requestKey(email, 'qc-dept-back', x.requestId), path = 'pt_qcChecks/' + x.sendId;
  return d.tx(async sql => {
    const t = txKit(sql), seen: any = await t.get(path);
    if (!seen || !norm(seen.sku)) throw new Error(GONE);
    await t.lock('qc|' + norm(seen.sku));
    if (await t.get('pt_qcChecks/' + id) != null) return { ok: true, repeat: true, id };
    const c: any = await t.get(path), dept = c ? String(c.dept || '') : '';
    if (!c || !['spotting', 'touching'].includes(dept) || !(num(c[dept]) > 0)) throw new Error(GONE);
    const back = rowsOf(await t.get('pt_qcChecks', 'refId', x.sendId)).filter(b => b.refId === x.sendId).reduce((a, b) => a + num(b.ok) + num(b.rejected), 0);
    const left = num(c[dept]) - Math.min(num(c[dept]), back);
    if (q > left) throw new Error(`Only ${nf(left)} piece(s) of this are still in ${dept}.`);
    const rejected = x.reject ? q : 0, why = s(x.rejWhy), note = s(x.rejNote), scrap = hold && rejected > 0;
    if (scrap && !REJ_REASONS.includes(why)) throw new Error(`Pick why the ${nf(rejected)} piece(s) were rejected.`);
    if (scrap && why === 'Other' && !note) throw new Error('Type a short note saying why — "Other" needs one.');
    if (scrap && !c.orderNo && !d.scrapOrderOf) throw new Error('The order for scrapped pieces cannot be worked out on this server yet — nothing was saved.');
    const orderNo = c.orderNo || (scrap ? norm(await d.scrapOrderOf!(sql, norm(c.sku))) : '');
    const rec = { id, date: istStamp(nowMs), checkedBy: email.split('@')[0], brand: c.brand || '', articleType: c.articleType || '', subtype: c.subtype || '', color: c.color || '', size: c.size || '',
      sku: c.sku, checked: 0, ok: x.reject ? 0 : q, forAlteration: 0, rejected, ...(rejected > 0 && why ? { rejWhy: why, ...(note ? { rejNote: note } : {}) } : {}), ...(orderNo ? { orderNo } : {}),
      refId: x.sendId, dept, from: dept, baseId: c.baseId || '', karigar: c.karigar || '', ...(c.test ? { test: true } : {}),
      remarks: x.reject ? 'Rejected after ' + dept : 'Back from ' + dept + ' — passed by QC', addedBy: email, addedAt: nowIso };
    await t.save([{ k: 'put', p: 'pt_qcChecks/' + id, v: rec, t: nowIso }], 'server · QC back from ' + dept);
    return { ok: true, repeat: false, id, sku: norm(c.sku), left: left - q, scrappedOn: scrap ? orderNo : '' };
  }, email);
}
