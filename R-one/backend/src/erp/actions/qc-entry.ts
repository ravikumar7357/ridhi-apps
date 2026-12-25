/* SHARED BY THE SAVES OF "WAITING FOR QC" AND "QC PASSED" (25 Dec): one entry, read fresh, as the page has it.
 * An entry is a Job Work row (pt_baseData, or pt_baseDone/<day> once it is complete) or a cutting entry marked qcDirect (fromCut).
 * qc-pass.ts has the same reading inside it; it is left as it is, because it is in use.
 *
 * Everything is read before anything is written (dry-run.ts refuses the other order). */

import type { Sql } from '../../lib/pg.ts';
import { txKit, type Tx } from './tx-kit.ts';
import { mergeBase } from '../order-alerts.ts';
import { trashId, trashLine } from './job-work-deps.ts';
import { dtMs, inboxEntries, QC_INBOX_FROM, type QcEntry, type QcPerms } from './qc-pass.ts';

export const s = (v: unknown) => String(v == null ? '' : v).trim();
export const norm = (v: unknown) => s(v).toUpperCase();                       // qcNorm / obUC
export const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };   // ptNum
export const nf = (n: number) => Number(n).toLocaleString('en-US');
export const NO_EDIT = 'Changing an entry needs permission. Ask an admin to switch on "Can edit production entries" for your account.';
/** ptCanEdit: admin, or "Can edit production entries"; never a vendor. */
export const mayEditQc = (p: QcPerms | null) => !!p && !p.vendor && !!(p.admin || p.prodEdit);

const KEY_OK = /^[^/\s.#$[\]][^/.#$[\]]{0,199}$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
export const QC_ID = /^qc_[a-z0-9_]{4,60}$/;
/** What every one of these saves is asked with: the request's id and the record it is about. '' or what is wrong. */
export function askErr(x: any, key: string): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!KEY_OK.test(String(x[key] || ''))) return 'Which entry is this? Press Refresh and try again.';
  if (x.fromCut !== undefined && typeof x.fromCut !== 'boolean') return 'Which entry is this? Press Refresh and try again.';
  if (x.doneDay !== undefined && x.doneDay !== '' && !DAY.test(String(x.doneDay))) return 'The day the entry was completed must look like 2026-12-03.';
  if (x.lineHold !== undefined && typeof x.lineHold !== 'boolean') return 'The lineHold switch is wrong.';
  for (const k of ['checkedBy', 'remarks', 'rejNote']) if (x[k] !== undefined && String(x[k]).length > 500) return 'A text box is too long (500 letters at most).';
  return '';
}

const isRow = (v: any) => !!v && typeof v === 'object';
/** rt_get's list, each record with its id. */
export const rowsOf = (v: any): any[] => (isRow(v) ? Object.entries<any>(v).filter(([, r]) => isRow(r)).map(([k, r]) => ({ ...r, id: r.id || k })) : []);

/** The recycle-bin copy of a record that is about to be removed, as the page's ptDelete ('delete') and ptPatch ('patch') keep one
 *  (core/history.js auditTrash). It goes into the SAME save as the removal: kept and removed, or neither. [] when there is nothing to keep. */
export function binCopy(path: string, value: any, nowMs: number, by: string, screen: string, why = 'delete'): object[] {
  const { _key, ...bare } = value || {}, at = new Date(nowMs).toISOString(), line = trashLine(path, bare, at, by, screen);
  return line ? [{ k: 'put', p: 'pt_trash/' + trashId(path, nowMs), v: { ...line, why }, t: at }] : [];
}

export interface EntryRead {
  t: Tx; sku: string;
  path: string;           // where the entry lives, for a write to it
  day: string;            // the completed day it lives under, '' for an open entry or a cutting entry
  row: any;               // the entry's own record
  checks: any[];          // the QC checks of its SKU and of the entry
  e: QcEntry | undefined; // what came back, what QC took, what waits (qcInboxEntries); undefined = not on the QC lists
}

/** The entry under the SKU's lock ('qc|<SKU>', the one lock of every QC save), with what the page works out about it; null when it is gone. */
export async function readEntry(sql: Sql, x: { baseId: string; fromCut?: boolean; doneDay?: string }, nowMs: number): Promise<EntryRead | null> {
  const t = txKit(sql), open = (x.fromCut ? 'pt_cuttingData/' : 'pt_baseData/') + x.baseId;
  let doneAll: any = null;
  const completed = async () => (doneAll = doneAll || await t.get('pt_baseDone') || {});
  /* where it is: open, else under the day the page named, else under any day */
  const find = async (): Promise<{ row: any; path: string; day: string } | null> => {
    const o = await t.get(open);
    if (x.fromCut) return isRow(o) ? { row: o, path: open, day: '' } : null;
    const kept = x.doneDay ? await t.get(`pt_baseDone/${x.doneDay}/${x.baseId}`) : null;
    if (isRow(o)) return { row: isRow(kept) ? { ...kept, ...o } : o, path: open, day: '' };       // in both places: the open part wins, as on the page
    if (isRow(kept)) return { row: kept, path: `pt_baseDone/${x.doneDay}/${x.baseId}`, day: x.doneDay! };
    const day = Object.keys(await completed()).find(d => DAY.test(d) && isRow(doneAll[d]?.[x.baseId]));
    return day ? { row: doneAll[day][x.baseId], path: `pt_baseDone/${day}/${x.baseId}`, day } : null;
  };
  let at = await find();
  if (!at) return null;
  const sku = norm(at.row.sku);
  if (!sku) return null;
  await t.lock('qc|' + sku);
  at = await find();                                                          // again under the lock: a second press waited for the first
  if (!at || norm(at.row.sku) !== sku) return null;

  const byId = new Map<string, any>();
  for (const c of [...rowsOf(await t.get('pt_qcChecks', 'sku', sku)).filter(c => norm(c.sku) === sku), ...rowsOf(await t.get('pt_qcChecks', 'baseId', x.baseId)).filter(c => c.baseId === x.baseId)]) byId.set(c.id, c);
  const checks = [...byId.values()];
  const base: Record<string, any> = {}, cut: Record<string, any> = {}, from = Date.parse(QC_INBOX_FROM + 'T00:00:00+05:30'), order = norm(at.row.orderNo);
  /* old-form checks (they name the order, not the entry) come off the order line's entries oldest first: then the others are needed too */
  if (checks.some(c => !c.baseId && c.orderNo && norm(c.orderNo) === order && dtMs(c.date) >= from)) {
    for (const k of new Set([sku, String(at.row.sku)])) {
      for (const r of rowsOf(await t.get('pt_baseData', 'sku', k))) base[r.id] = r;
      for (const r of rowsOf(await t.get('pt_cuttingData', 'sku', k))) cut[r.id] = r;
    }
    for (const [k, r] of Object.entries<any>(mergeBase(null, await completed()))) if (norm(r.sku) === sku) base[k] = { ...r, ...(base[k] || {}) };
  }
  (x.fromCut ? cut : base)[x.baseId] = at.row;
  const e = inboxEntries(base, cut, checks, nowMs).find(y => y.r.id === x.baseId && !!y.r.fromCut === !!x.fromCut);
  return { t, sku, ...at, checks, e };
}
