/* ACTION · CUT TO SIZE, "CUT DONE" — a piece on the cutting list is cut (25 Dec).
 *
 * The page (flow/flow-cutpiece.js, flowCpCutDone) reads pt_flowDemand/<line>/cutPc fresh and swaps it for the same record with
 * status 'cut' and cutAt { at, by }. The same here, in one transaction. A piece that is no longer waiting to be cut, or is on
 * another slip than the one the page showed, is refused; a repeat of the person's own press writes nothing again.
 * (Allotting, taking back and sending to the printer are several writes with the Greige Desk's own records; they stay on the page.) */

import { txKit, CHANGED } from './tx-kit.ts';
import type { FlowDeps } from './flow-fabric-ready.ts';

export interface CutDoneInput { requestId: string; key: string; no: string }
export const NO_CUT_RIGHT = 'Marking a piece as cut needs the Demand (RFD) section. Ask an admin to give your account access to it.';
const MOVED = 'This piece has moved on — press Refresh.';

export function checkCutDone(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!/^[^/.#$[\]]{1,200}$/.test(String(x.key || ''))) return 'Which line?';
  if (typeof x.no !== 'string' || x.no.length > 60) return 'Which cutting slip?';
  return '';
}

export async function cutPieceDone(email: string, x: CutDoneInput, d: FlowDeps): Promise<{ ok: true; repeat: boolean }> {
  const bad = checkCutDone(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor || !(pr.admin || (pr.tabs || []).includes('fldem'))) throw new Error(NO_CUT_RIGHT);
  return d.tx(async sql => {
    const t = txKit(sql), path = `pt_flowDemand/${x.key}/cutPc`, cur = await t.get(path);
    if (!cur || String(cur.no ?? '') !== x.no) throw new Error(MOVED);
    if (cur.status === 'cut' && String(cur.cutAt?.by || '').toLowerCase() === email.toLowerCase()) return { ok: true as const, repeat: true };
    if (cur.status !== 'wait' && cur.status !== 'ready') throw new Error(MOVED);   // 'ready' = a step removed on 27 Nov: still waiting
    if (await t.cas(path, cur, { ...cur, status: 'cut', cutAt: { at: new Date(d.now()).toISOString(), by: email } }) === CHANGED) throw new Error('Somebody changed this line meanwhile — press Refresh.');
    return { ok: true as const, repeat: false };
  }, email);
}
