/* ACTION · WHO CHECKED THESE PIECES — the one thing Edit on "QC passed" changes (25 Dec).
 *
 * Page: ERP/frontend/app/src/app/production/quality-control.js, qcSetCheckedBy. The name goes on every QC check of the entry (not on
 * what came back from spotting or touching: a refId), with editedBy / editedAt. Pieces, dates and reasons stay as they are.
 *
 * Right: admin or "Can edit production entries" (qcPassedEdit); never a vendor.
 * Repeat: every check already carries this name, put there by the same person in the last 10 minutes: nothing is written again. */

import type { Sql } from '../../lib/pg.ts';
import { txKit } from './tx-kit.ts';
import type { QcPerms } from './qc-pass.ts';
import { askErr, mayEditQc, norm, NO_EDIT, rowsOf, s } from './qc-entry.ts';

const REPEAT_MS = 10 * 60 * 1000;
export interface QcCheckedByInput { requestId: string; baseId: string; checkedBy: string }
export interface QcCheckedByDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<QcPerms | null>;
  now: () => number;
}
export const checkQcCheckedBy = (x: any): string => askErr(x, 'baseId') || (s(x.checkedBy) ? '' : 'Pick who checked these pieces.');

export async function qcCheckedBy(email: string, x: QcCheckedByInput, d: QcCheckedByDeps): Promise<any> {
  const bad = checkQcCheckedBy(x);
  if (bad) throw new Error(bad);
  if (!mayEditQc(await d.perms(email))) throw new Error(NO_EDIT);
  const who = s(x.checkedBy), nowMs = d.now(), nowIso = new Date(nowMs).toISOString();
  return d.tx(async sql => {
    const t = txKit(sql);
    const own = async () => rowsOf(await t.get('pt_qcChecks', 'baseId', x.baseId)).filter(c => c.baseId === x.baseId && !c.refId);
    let mine = await own();
    if (mine.length) { for (const sku of [...new Set(mine.map(c => norm(c.sku)))].sort()) await t.lock('qc|' + sku); mine = await own(); }   // read again under the lock
    if (!mine.length) throw new Error('This entry has no QC check of its own to change.');
    const ids = mine.map(c => c.id as string);
    if (mine.every(c => c.checkedBy === who && c.editedBy === email && nowMs - Date.parse(c.editedAt || '') < REPEAT_MS)) return { ok: true, repeat: true, ids };
    await t.save(ids.flatMap(id => Object.entries({ checkedBy: who, editedBy: email, editedAt: nowIso }).map(([k, v]) => ({ k: 'put', p: `pt_qcChecks/${id}/${k}`, v, t: nowIso }))), 'server · QC checked by');
    return { ok: true, repeat: false, ids };
  }, email);
}
