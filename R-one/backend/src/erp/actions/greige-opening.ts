/* ACTION · OPENING CUT STOCK (25 Dec) — the cut pieces that were already on our shelf when counting began (page: gdOpeningCutSave).
 *
 * Admin only, once per fabric and size. The caller has read the store's sheet and checked it against Master data (inventory/opening-cut-stock.js);
 * here each line becomes one ledger row, already approved, dated the counting day, all in one lot. They count as cut pieces and take nothing off RFD
 * on the shelf: that cloth was cut before counting began. That is why the kind is OPENING_CUT and never ISSUE_TO_CUTTING.
 *
 * SAFE TO REPEAT: a line's id is made from its fabric and size, and a line the desk already has is left as it is, whoever wrote it. The 14 lines of
 * 3 Dec carry the inch mark in their id (…-62IN-…); such a line and the one without it are the same line. All new lines are written together or none. */

import { txKit } from './tx-kit.ts';
import { s, ctsMetres, r2 } from '../greige-rules.ts';
import { GD_NODE, GD_NO_DESK, rowsOf } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';

export const OPENING_ADMIN = 'Only an admin may load the opening cut stock.';
const OCS_LOT = 'OPENING-2026-12-03', OCS_DAY = '2026-12-03';

export interface OpeningLine { id: string; fabric: string; w: number; l: number; pcs: number }
export interface OpeningInput { requestId?: string; lines: OpeningLine[] }

const over0 = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max;
const baseId = (id: unknown) => String(id).replace(/(\d)IN(?=-)/g, '$1');
const ctsN = (n: number) => r2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function checkOpeningInput(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'There are no lines to load.';
  if (x.lines.length > 1000) return 'Too many lines at once.';
  const seen = new Set<string>();
  for (const l of x.lines) {
    if (!l || typeof l.id !== 'string' || !/^OPEN-CUT-[A-Za-z0-9-]{1,120}$/.test(l.id)) return 'A line has no valid id.';
    if (seen.has(baseId(l.id))) return `${l.id}: the same fabric and size appears twice.`;
    seen.add(baseId(l.id));
    if (!s(l.fabric) || s(l.fabric).length > 100 || !over0(l.w, 1000) || !over0(l.l, 100000) || !over0(l.pcs, 1e7) || !Number.isInteger(l.pcs)) return `${l.id}: the fabric, the size or the pieces are not valid.`;
  }
  return '';
}

export async function greigeOpening(email: string, x: OpeningInput, d: GdDeps): Promise<any> {
  const bad = checkOpeningInput(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!p || p.vendor || p.admin !== true) throw new Error(OPENING_ADMIN);
  const nowIso = new Date(d.now()).toISOString();
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('greige-desk');
    const co = await t.get(`${GD_NODE}/co`);
    if (!co || typeof co !== 'object') throw new Error(GD_NO_DESK);
    const held = new Set(rowsOf(await t.get(`${GD_NODE}/fab`)).map(r => baseId(r.id)));
    const fresh = x.lines.filter(l => !held.has(baseId(l.id)));
    await t.save(fresh.map(l => ({ k: 'put', p: `${GD_NODE}/fab/${l.id}`, t: nowIso, v: {
      id: l.id, date: OCS_DAY, lot: OCS_LOT, fabricType: l.fabric, txnType: 'OPENING_CUT', qty: ctsMetres(l.pcs, l.l), party: '', bill: '', orderNo: '',
      done: true, doneBy: email, doneAt: nowIso, by: email, size: { w: l.w, l: l.l }, pcs: l.pcs, cutToSize: true, remark: 'Opening cut stock',
      approval: { status: 'approved', ask: `Opening cut stock: ${l.pcs} pcs of ${ctsN(l.w)} × ${ctsN(l.l)}`, by: email, at: nowIso } } })), 'server · opening cut stock');
    return { ok: true, added: fresh.length, already: x.lines.length - fresh.length };
  }, email);
}
