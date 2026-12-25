/* ACTION · DECIDE A CHANGED RECEIVE DATE on a challan's receipt (25 Dec). The page: flow-receive.js, flowDateDecide (also from the bell).
 *
 * A receipt typed for another day is saved on the day it was typed, with the asked day beside it (dateAsk). Accounts approve it (the receipt
 * moves to that day) or refuse it (it stays, and the reason is kept). The page writes the decision and the date one after the other, so a
 * failure between them leaves it approved on the old day; here both are written, or none.
 * Right: "Decide a changed receive date" (gdpoappr), as for a greige receipt (greige-store.ts). */

import { txKit, requestKey, CHANGED } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { NOT_DATE_APPROVER } from './greige-store.ts';
import { NO_OK, DAY, KEY_OK, badRequest, text } from './challan-kit.ts';

export interface DateDecideInput { requestId: string; no: string; id: string; approve: boolean; reason?: string }

export function checkDateDecide(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (!NO_OK.test(String(x.no || ''))) return 'Which challan? The number looks wrong.';
  if (typeof x.id !== 'string' || !KEY_OK.test(x.id)) return 'Which receipt?';
  if (typeof x.approve !== 'boolean') return 'Approve it or turn it down.';
  if (!x.approve && !text(x.reason)) return 'Type why the date is refused, so the store knows.';
  return text(x.reason).length > 5000 ? 'The reason is too long.' : '';
}

export async function decideReceiveDate(email: string, x: DateDecideInput, d: GdDeps): Promise<{ ok: true; no: string; id: string; status: string; repeat?: boolean }> {
  const bad = checkDateDecide(x); if (bad) throw new Error(bad);
  if (!may(await d.perms(email), 'gdpoappr')) throw new Error(NOT_DATE_APPROVER);
  const path = `pt_flowChallans/${x.no}/receipts/${x.id}`, key = requestKey(email, 'challan-date-decide', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('challan|' + x.no);
    const rc = await t.get(path), ask = rc && rc.dateAsk;
    if (ask && ask.requestKey === key) return { ok: true as const, no: x.no, id: x.id, status: String(ask.status), repeat: true };
    if (!ask || ask.status !== 'waiting') throw new Error('Already decided — this date is not waiting any more.');
    if (x.approve && !DAY.test(String(ask.date || ''))) throw new Error('The day asked for is not a date, so it cannot be approved.');
    const nowIso = new Date(d.now()).toISOString(), status = x.approve ? 'approved' : 'refused';
    const decided = { ...ask, status, decidedBy: email, decidedAt: nowIso, ...(x.approve ? {} : { why: text(x.reason) }), requestKey: key };
    if (await t.cas(path + '/dateAsk', ask, decided) === CHANGED) throw new Error('Already decided by someone else — nothing was saved. Press Refresh.');
    if (x.approve) await t.save([{ k: 'put', p: path + '/date', v: ask.date, t: nowIso }], 'server · receive date decided');
    return { ok: true as const, no: x.no, id: x.id, status };
  }, email);
}
