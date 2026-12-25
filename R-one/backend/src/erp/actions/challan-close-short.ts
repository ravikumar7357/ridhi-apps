/* ACTION · CLOSE A CHALLAN SHORT — what has not come back will not come (25 Dec). The page: flow-receive.js, flowCloseShortOpen.
 *
 * The page writes the closing whatever the challan has become since it was read. Here it is read fresh: a challan that somebody has closed,
 * or cancelled, meanwhile is not closed again. Only the "closed" mark is written, so a receipt made at the same moment is never lost.
 * Right: "Printed fabric in" (flchl), the screen the button is on. */

import { txKit, requestKey, CHANGED } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { NO_OK, badRequest, text } from './challan-kit.ts';

export interface CloseShortInput { requestId: string; no: string; why: string }

export function checkCloseShort(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (!NO_OK.test(String(x.no || ''))) return 'Which challan? The number looks wrong.';
  if (typeof x.why !== 'string' || !text(x.why)) return 'Say why it is closed short.';
  return x.why.length > 5000 ? 'The reason is too long.' : '';
}

export async function closeShort(email: string, x: CloseShortInput, d: GdDeps): Promise<{ ok: true; no: string; repeat?: boolean }> {
  const bad = checkCloseShort(x); if (bad) throw new Error(bad);
  if (!may(await d.perms(email), 'flchl')) throw new Error('Closing a challan is for those who have "Printed fabric in". Ask an admin to switch it on for your account.');
  const path = 'pt_flowChallans/' + x.no, key = requestKey(email, 'challan-close-short', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('challan|' + x.no);
    const c = await t.get(path);
    if (!c || typeof c !== 'object') throw new Error(`Challan ${x.no} was not found — press Refresh.`);
    if (c.closed && c.closed.requestKey === key) return { ok: true as const, no: x.no, repeat: true };
    if (c.cancelled) throw new Error(`Challan ${x.no} was cancelled.`);
    if (c.closed) throw new Error(`Challan ${x.no} is already closed.`);
    const closed = { at: new Date(d.now()).toISOString(), by: email, why: text(x.why), short: true, requestKey: key };
    if (await t.cas(path + '/closed', null, closed) === CHANGED) throw new Error(`Challan ${x.no} was changed by someone else just now — nothing was saved. Press Refresh and try again.`);
    return { ok: true as const, no: x.no };
  }, email);
}
