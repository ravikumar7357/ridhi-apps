/* ACTION · QC ACCEPT — "QC has received these pieces" (25 Dec).
 *
 * Page: ERP/frontend/app/src/app/production/quality-control.js, qcInboxReceive. Four fields on the entry itself (the Job Work entry, the
 * completed one under pt_baseDone/<day>, or a cutting entry sent straight to QC): qcReceivedAt, qcReceivedBy, qcReceivedOn, qcReceivedPcs.
 * It is not a QC check: nothing is counted as checked or passed. QC pass opens 30 seconds after it.
 *
 * Right: what shows the button — admin, "Can edit production entries", or the QC tab; never a vendor.
 * Pressed twice, or QC already took pieces of the entry: nothing is written, and the answer says so (repeat). That is also what makes a
 * repeated request safe: the first one left its stamp on the entry, read here under the SKU's lock. */

import type { Sql } from '../../lib/pg.ts';
import { istStamp, mayQc, type QcPerms } from './qc-pass.ts';
import { askErr, readEntry } from './qc-entry.ts';

export const NO_ACCEPT = 'QC Accept needs permission. Ask an admin to give you the QC tab or "Can edit production entries".';
export interface QcReceiveInput { requestId: string; baseId: string; fromCut?: boolean; doneDay?: string }
export interface QcReceiveDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<QcPerms | null>;
  now: () => number;
}
export const checkQcReceive = (x: any): string => askErr(x, 'baseId');

export async function qcReceive(email: string, x: QcReceiveInput, d: QcReceiveDeps): Promise<any> {
  const bad = checkQcReceive(x);
  if (bad) throw new Error(bad);
  if (!mayQc(await d.perms(email))) throw new Error(NO_ACCEPT);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString();
  return d.tx(async sql => {
    const r = await readEntry(sql, x, nowMs);
    if (!r) throw new Error('That entry is no longer waiting — press Refresh.');
    if (r.row.qcReceivedAt || r.checks.some(c => c.baseId === x.baseId && !c.refId) || (r.e && r.e.accepted > 0)) return { ok: true, repeat: true, baseId: x.baseId };
    if (!r.e || !(r.e.wait > 0)) throw new Error('That entry is no longer waiting — press Refresh.');
    const stamp = { qcReceivedAt: istStamp(nowMs), qcReceivedBy: email.split('@')[0], qcReceivedOn: nowIso, qcReceivedPcs: r.e.wait };
    const changes: object[] = Object.entries(stamp).map(([k, v]) => ({ k: 'put', p: `${r.path}/${k}`, v, t: nowIso }));
    if (r.day) changes.push({ k: 'put', p: 'pt_baseDone/_ver/' + r.day, v: nowMs, t: nowIso });      // every browser reads that completed day again
    await r.t.save(changes, 'server · QC accept');
    return { ok: true, repeat: false, baseId: x.baseId, sku: r.sku, pieces: r.e.wait };
  }, email);
}
