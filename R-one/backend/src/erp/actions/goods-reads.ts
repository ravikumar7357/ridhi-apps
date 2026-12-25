/* SMALL READS SHARED BY THE FINISHED GOODS AND STORE ACTIONS (25 Dec).
 *
 * WHY: core.rt_get of a whole list ('pt_x') answers from a ready-built copy that can be some 15 seconds old, and its filter compares exactly
 * ("a1 " is not "A1"). A record read by its own path ('pt_x/<id>') is always fresh. So what a save is judged on is read by its own path wherever
 * the id is known. A list is still the only way to find records whose id is not known: that needs a fresh list in tx-kit.ts. */

import { valuesOf, type Tx } from './tx-kit.ts';

const s = (v: unknown) => String(v == null ? '' : v).trim();
const uc = (v: unknown) => s(v).toUpperCase();

/** The SKU's row of the master database, or null. The page looks a SKU up without capitals and spaces counting (mdbOf); the filter of the database
 *  does not, so a SKU it does not find is looked for once more in the whole list before anybody is told it does not exist. */
export async function masterRow(t: Pick<Tx, 'get'>, sku: string): Promise<any> {
  const k = uc(sku), own = (v: unknown) => valuesOf(v).find(r => uc(r.sku) === k) || null;
  return k ? own(await t.get('pt_masterDB', 'sku', k)) || own(await t.get('pt_masterDB')) : null;
}

/** Is this yyyy-mm-dd a day of the calendar? (31 February is not.) */
export const isRealDay = (t: string) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(t + 'T00:00:00Z') : null; return !!d && !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t; };
