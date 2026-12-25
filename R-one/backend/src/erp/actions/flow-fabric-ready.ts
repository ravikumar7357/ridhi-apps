/* ACTION · FABRIC READY BY HAND — the store says the cloth of a planned line is ready, or takes that back (25 Dec).
 *
 * The page (flow/flow-demand.js, flowFabricOpen) writes pt_flowDemand/<line>/fabricReady = { at, by, what, metres, note }, or null
 * to take it back. "Ready" means all of the metres PPC raised. Here, in one transaction, as the signed-in person:
 *   1. the plan is read FRESH: fewer metres than it raised now are refused, in the page's words
 *   2. the mark must still be the one the page showed (expectAt = its "at"); the page has no such check, it writes over it
 *   3. a repeat of the same save (after a timeout) finds its own mark and writes nothing again */

import type { Sql } from '../../lib/pg.ts';
import { txKit, CHANGED } from './tx-kit.ts';
import { ppcKey } from './ppc-plan.ts';

export interface FabricReadyInput {
  requestId: string; key: string; orderNo: string; sku: string; undo?: boolean;
  what?: string; metres?: number; note?: string;
  expectAt: string | null;                     // pt_flowDemand/<key>/fabricReady.at the page saw, null = not ready then
}
export interface FlowDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<{ admin?: boolean; vendor?: boolean; tabs?: string[] } | null>;
  now: () => number;
}
export const NO_FABRIC_RIGHT = 'Marking fabric ready needs the Demand (RFD) section. Ask an admin to give your account access to it.';
const s = (v: unknown) => String(v ?? '').trim();
const nf = (n: number) => Number(n).toLocaleString('en-US');

export function checkFabricReady(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!s(x.orderNo) || !s(x.sku)) return 'Which line?';
  if (x.key !== ppcKey(x.orderNo, x.sku)) return 'The line does not match its order — refresh the page.';
  if (x.expectAt !== null && typeof x.expectAt !== 'string') return 'The page did not say what it showed — refresh the page.';
  if (x.undo) return '';
  if (typeof x.metres !== 'number' || !Number.isFinite(x.metres) || x.metres < 0) return 'The metres are wrong.';
  if (s(x.what).length > 300 || s(x.note).length > 5000) return 'The fabric name or the note is too long.';
  return '';
}

export async function markFabricReady(email: string, x: FabricReadyInput, d: FlowDeps): Promise<{ ok: true; repeat: boolean }> {
  const bad = checkFabricReady(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor || !(pr.admin || (pr.tabs || []).includes('fldem'))) throw new Error(NO_FABRIC_RIGHT);
  const at = new Date(d.now()).toISOString();
  return d.tx(async sql => {
    const t = txKit(sql), path = `pt_flowDemand/${x.key}/fabricReady`;
    const cur = await t.get(path);
    const next = x.undo ? null : { at, by: email, what: s(x.what), metres: x.metres as number, note: s(x.note) };
    if (((cur && cur.at) ?? null) !== x.expectAt) {
      const mine = x.undo ? !cur : !!cur && String(cur.by || '').toLowerCase() === email.toLowerCase() && cur.what === next!.what && cur.metres === next!.metres && cur.note === next!.note;
      if (mine) return { ok: true as const, repeat: true };
      throw new Error('Somebody changed this line meanwhile — nothing was saved. Press Refresh and look at it again.');
    }
    if (!x.undo) {
      const need = Number((await t.get('pt_ppc/' + x.key))?.fabric?.metres) || 0;
      if (need && (x.metres as number) < need) throw new Error(`PPC raised ${nf(need)} m; ${nf(x.metres as number)} m is not all of it. Ready means all of it.`);
    }
    if (await t.cas(path, cur, next) === CHANGED) throw new Error('Somebody changed this line meanwhile — nothing was saved. Press Refresh and look at it again.');
    return { ok: true as const, repeat: false };
  }, email);
}
