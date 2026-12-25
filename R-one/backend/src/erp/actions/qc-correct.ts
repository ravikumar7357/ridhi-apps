/* ACTION · CORRECT A FINISHED QC PASS — the old checks of one entry go, the corrected split is written, all or none (25 Dec).
 *
 * Page: ERP/frontend/app/src/app/production/quality-control.js, qcInboxCorrect + qcCorrectable. What may be corrected is every check of the
 * entry except a send (partly) back from spotting or touching, which has a return hanging on it. Those, and pieces taken on the old
 * Checks form, stay as they are; the new split may be at most what came back less them. Pieces left out go back to waiting.
 *
 * Refused, in the page's words: a split below 0 or above the room; for-alteration below what is already issued for alteration; rejected
 * pieces with and without a reason in one entry; an old rejection (from before reasons were asked) raised or given a reason; a reason missing.
 * The day the pieces were first checked is kept; only an admin may pick another.
 *
 * Right: admin or "Can edit production entries"; never a vendor.
 * `replace` names the checks the person was looking at. When the entry holds others by now (somebody corrected or passed it meanwhile, or
 * this is a late repeat), nothing is written: a newer correction is never replaced without a word.
 *
 * Repeat: the new checks stand under the ids of the request (the page's own, or made from it): found = nothing is written again. A
 * correction to nothing at all writes no new check; repeated, it finds nothing left to replace. An id that belongs to anything else is
 * refused. The replaced checks go to the recycle bin in the same save, as the page's ptPatch keeps them. */

import type { Sql } from '../../lib/pg.ts';
import { requestKey, valuesOf } from './tx-kit.ts';
import { REJ_REASONS, dtMs, istStamp, planQcRecords, skuPartsOf, type QcPerms } from './qc-pass.ts';
import { dayOf, stampFrom } from './qc-alteration.ts';
import { askErr, binCopy, mayEditQc, nf, norm, num, QC_ID, readEntry, s } from './qc-entry.ts';

export const NO_CORRECT = 'Only an admin, or somebody with "Correct production entries", can correct a QC check that is already filled in.';
const SPLIT = ['passed', 'forAlteration', 'rejected', 'spotting', 'touching'] as const;
const NEW = ['check', 'spotting', 'touching'] as const;
const MOVED = 'Nothing was saved — the QC of this entry changed in the meantime. Press Refresh, look at it again and save once more.';
const IDS_WRONG = 'The ids of the new checks look wrong. Refresh the page and try again.';
export interface QcCorrectInput {
  requestId: string; baseId: string; fromCut?: boolean; doneDay?: string;
  replace: string[];                        // the ids of the checks this correction replaces, as the person saw them
  passed?: number | string; forAlteration?: number | string; rejected?: number | string; spotting?: number | string; touching?: number | string;
  checkedBy?: string; remarks?: string; date?: string;
  rejWhy?: string; rejNote?: string;        // not sent = the reason QC gave stays
  lineHold?: boolean;                       // the page's switch (reasons for rejected pieces); not sent = on
  ids?: { check?: string; spotting?: string; touching?: string };      // the ids the page gives the new checks
}
export interface QcCorrectDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<QcPerms | null>;
  now: () => number;
  skuOf?: (sql: Sql, sku: string) => Promise<any>;
}

export function checkQcCorrect(x: any): string {
  const bad = askErr(x, 'baseId');
  if (bad) return bad;
  for (const k of SPLIT) {
    const v = s(x[k]); if (!v) continue;
    if (!Number.isInteger(Number(v))) return 'Passed, alteration, rejected, spotting and touching must be whole numbers.';
    if (Number(v) < 0) return 'Passed, alteration, rejected, spotting and touching cannot be negative.';
  }
  if (s(x.date) && !/^\d{4}-\d{2}-\d{2}$/.test(s(x.date))) return 'The date must look like 2026-12-03.';
  if (!Array.isArray(x.replace) || x.replace.length > 200 || x.replace.some((v: unknown) => typeof v !== 'string' || !v || v.length > 200))
    return 'Which checks are being corrected? Press Refresh and try again.';
  if (x.ids !== undefined) {
    if (!x.ids || typeof x.ids !== 'object') return IDS_WRONG;
    const given = Object.entries(x.ids);
    if (given.some(([k, v]) => !NEW.includes(k as any) || !QC_ID.test(String(v))) || new Set(given.map(([, v]) => v)).size !== given.length) return IDS_WRONG;
  }
  return '';
}

export async function qcCorrect(email: string, x: QcCorrectInput, d: QcCorrectDeps): Promise<any> {
  const bad = checkQcCorrect(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!mayEditQc(p)) throw new Error(NO_CORRECT);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), hold = x.lineHold !== false;
  const key = 'qc_' + requestKey(email, 'qc-correct', x.requestId), ids = { check: key, spotting: key + 's', touching: key + 't', ...(x.ids || {}) };

  return d.tx(async sql => {
    const r = await readEntry(sql, x, nowMs);
    if (!r) throw new Error('That entry is no longer on the list — press Refresh.');
    const { t, checks, e } = r, had = NEW.map(k => ids[k]).filter(id => checks.some(c => c.id === id && c.baseId === x.baseId));
    if (had.length) return { ok: true, repeat: true, ids: had };
    if (!e) throw new Error('That entry is no longer on the list — press Refresh.');

    /* qcCorrectable: what is replaced, what stays fixed */
    const backFor = new Set(checks.filter(c => c.refId).map(c => c.refId)), old = checks.filter(c => c.baseId === x.baseId && !c.refId && !backFor.has(c.id));
    const sum = (list: any[], k: string) => list.reduce((a, c) => a + num(c[k]), 0), first = old.reduce((a: any, c) => (!a || dtMs(c.date) < dtMs(a.date) ? c : a), null);
    const rejects = old.filter(c => num(c.rejected) > 0), reasoned = rejects.filter(c => c.rejWhy), mixed = reasoned.length > 0 && reasoned.length < rejects.length;
    const room = e.since - (e.accepted - sum(old, 'checked'));
    const split = Object.fromEntries(SPLIT.map(k => [k, num(s(x[k]) || 0)])) as Record<typeof SPLIT[number], number>, total = SPLIT.reduce((a, k) => a + split[k], 0);
    if (!total && !old.length && x.replace.length) return { ok: true, repeat: true, ids: [] };       // a correction to nothing, asked again
    const seen = new Set(x.replace);
    if (old.length !== seen.size || old.some(c => !seen.has(c.id))) throw new Error(MOVED);
    if (hold && mixed) throw new Error('Some of this entry\'s rejected pieces were recorded before reasons were asked — it cannot be corrected as one check. Ask Ravi.');
    if (total > room) throw new Error(`Passed + alteration + rejected + spotting + touching is ${nf(total)} — only ${nf(room)} piece(s) can be set here.`);
    /* what already went to the tailors may not be left standing on nothing */
    const ofSku = (list: any[]) => list.filter(c => norm(c.sku) === r.sku), issued = sum(ofSku(valuesOf(await t.get('pt_qcIssuance', 'sku', r.sku))), 'pieces');
    if (sum(ofSku(checks), 'forAlteration') - sum(old, 'forAlteration') + split.forAlteration < issued)
      throw new Error(`${nf(issued)} piece(s) of ${r.sku} have already been issued for alteration — for-alteration cannot drop that far.`);
    /* the reason (rejOldErr, rejEditPcs, rejWhyErr of reject-reason.js) */
    const was = sum(old, 'rejected'), wasWhy = mixed ? '' : s(reasoned[0]?.rejWhy), why = x.rejWhy === undefined ? wasWhy : s(x.rejWhy);
    const note = x.rejNote === undefined ? (mixed ? '' : s(reasoned[0]?.rejNote)) : s(x.rejNote), rejected = split.rejected;
    if (hold && was > 0 && !wasWhy && (rejected > was || why))
      throw new Error(`These ${nf(was)} rejected pieces were recorded before a reason was asked and count as before — record any more rejected pieces as a new QC check, with their reason.`);
    if (hold && rejected > 0 && (rejected > was || wasWhy || why)) {
      if (!REJ_REASONS.includes(why)) throw new Error(`Pick why the ${nf(rejected)} piece(s) were rejected.`);
      if (why === 'Other' && !note) throw new Error('Type a short note saying why — "Other" needs one.');
    }
    const kept = first ? first.date : istStamp(nowMs), day = s(x.date);
    if (day && !p!.admin && day !== (dayOf(kept) || dayOf(istStamp(nowMs)))) throw new Error('Only an admin can change the date of an entry.');

    const recs = planQcRecords(e.r, { requestId: x.requestId, baseId: x.baseId, ...split, checkedBy: x.checkedBy, remarks: x.remarks, rejWhy: why, rejNote: note }, key,
      day ? stampFrom(kept, day, nowMs) : kept, email, nowIso, await skuPartsOf(sql, r.sku, d.skuOf))
      .map(c => ({ ...c, id: c.dept ? ids[c.dept as 'spotting' | 'touching'] : ids.check, editedBy: email, editedAt: nowIso }));
    /* what already stands under a new id belongs to something else (another SKU's check is not in `checks`): never written over */
    for (const c of recs) if (await t.get('pt_qcChecks/' + c.id) != null) throw new Error(IDS_WRONG);
    const screen = 'server · QC correction';
    await t.save([...old.flatMap(c => [...binCopy('pt_qcChecks/' + c.id, c, nowMs, email, screen, 'patch'), { k: 'put', p: 'pt_qcChecks/' + c.id, v: null, t: nowIso }]),
      ...recs.map(c => ({ k: 'put', p: 'pt_qcChecks/' + c.id, v: c, t: nowIso }))], screen);
    return { ok: true, repeat: false, ids: recs.map(c => c.id), replaced: old.map(c => c.id), left: room - total };
  }, email);
}
