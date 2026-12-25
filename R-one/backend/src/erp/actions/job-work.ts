/* ACTIONS · JOB WORK — issue to a karigar, receive / reject, edit, delete (9 Dec). The register that pay is counted from.
 *
 * Today (Replenish-App/src/app/production/job-work-entry.js bwSave, whatsapp.js bdApplyRecv / bdApplyRej, job-work-corrections.js
 * the Edit box and Delete button) the page builds the row in its own copy and writes pt_baseData/<id> with ptPut, then posts
 * the zipper / ruffle ledger lines in separate writes. Every guard lives in the browser.
 *
 * Here, as the signed-in person, in ONE database transaction:
 *   receive  admin or the Job Work screen — add pieces that came back (one receipt, dated, repeat-safe) or set the rejected
 *            count (a reason is always asked for newly rejected pieces: lineHold is ALWAYS ON on the server)
 *   edit     admin or "Can edit production entries" (prodEdit) — the Edit box, checked by the same plan the correction
 *            requests use (planJwc); the SKU and the two dates are an admin's; QC's pieces stay on their entry
 *   delete   admin only — QC's pieces block it; a recycle-bin copy is kept; the zipper and ruffle lines it posted go with it
 *   issue    admin or the Job Work screen — checks the page makes from data (employee on the list, whole pieces, date window,
 *            an order for every item, twin issue) plus the three page lookups below.
 *
 * LOOKUPS (deps; the action refuses in plain words when one is not given, never guesses):
 *   skuOf        the master row of a SKU (cutSkuOf)                           — issue, and an edit that changes the SKU
 *   orderCapErr  bdGuard: ordered cap, printed-back, cut, store acceptance    — issue, and an edit that raises issued
 *   materials    zipper / ruffle stock check + the ledger lines to post       — issue of a zip or ruffle SKU
 * They are answered by the page's own code run on the server (erp/job-work-page.ts), given to the door as `jobWorkPage`.
 * Custom-order issues (a minted SKU) are in job-work-custom.ts.
 * EDIT and DELETE also take a completed entry (24 Dec), as the page does: the page sends the day it lives under (doneDay, see
 * job-work-correction.ts); without it such an entry is "not open any more". RECEIVE finds an entry the same way, but one that is
 * already complete takes nothing more, and its rejected count is put right in the Edit box.
 * AS THE PAGE'S FORMS SEND IT (25 Dec): receive takes the pieces back and the new rejected count together (op 'both'), on the day the
 * goods came in; an issue takes the page's own draft id (Save pressed twice is one entry) and, from the Order Console (src 'SHP', the
 * right to edit entries), a reason for more than was ordered. */

import type { Sql } from '../../lib/pg.ts';
import { requestKey } from './tx-kit.ts';
import { accCode } from './accessories.ts';
import { ptNow, ptStampFrom, planJwc, jwcNeeds, rejWhyOf, rejLogFor, REJ_REASONS, PT_NO_EDIT, ptNum, obUC, whereErr, entryAt, dayMoved, type SkuMaster } from './job-work-correction.ts';

export const NO_SCREEN = 'This screen is not open to your account.';
export const NO_DELETE = 'Deleting an entry is an admin\'s only.';
const CHANGED_MSG = 'was changed by someone else just now — nothing was saved. Press Refresh and try again.';
const ID_OK = /^[A-Za-z0-9_-]{1,100}$/;
const nf = (n: number) => Number(n).toLocaleString('en-IN');
const ist = (ms: number) => new Date(ms + 5.5 * 3600_000);

export interface Perms { admin?: boolean; vendor?: boolean; prodEdit?: boolean; tabs?: string[]; replTabs?: string[] }
export interface Materials { error?: string; note?: string; writes: { p: string; v: unknown }[] }
export interface JwDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<Perms | null>;
  now: () => number;
  skuOf?: (sql: Sql, sku: string) => Promise<(SkuMaster & { isZip?: boolean; isRuffle?: boolean; cuttingRequired?: boolean }) | null>;
  orderCapErr?: (sql: Sql, orderNo: string, sku: string, issued: number, rowId: string) => Promise<string>;
  materials?: (sql: Sql, entry: any, master: any) => Promise<Materials>;
  /** the same limits as orderCapErr for a new issue, with "extra, reason given" past the ordered pieces; and the order line itself (Order Console) */
  issueGuard?: (sql: Sql, orderNo: string, sku: string, pieces: number, extra: boolean) => Promise<string>;
  orderLine?: (orderNo: string, sku: string) => Promise<any>;
  qcTook?: (sql: Sql, rowId: string) => Promise<number>;
  recycle?: (sql: Sql, path: string, row: unknown) => Promise<void>;
}

export const reqErr = (x: any) => (!x || typeof x !== 'object' ? 'Nothing was sent.'
  : typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100 ? 'The request has no id (requestId). Refresh the page and try again.' : '');
const hasTab = (p: Perms, t: string) => ([] as string[]).concat(p.tabs || [], p.replTabs || []).includes(t);
export const mayUse = (p: Perms | null) => !!p && !p.vendor && (p.admin === true || hasTab(p, 'pbase'));
const mayEdit = (p: Perms | null) => !!p && !p.vendor && (p.admin === true || p.prodEdit === true);
const strip = (v: any) => { if (v && typeof v === 'object' && !Array.isArray(v)) { const o = { ...v }; delete o._key; return o; } return v; };

/** Reads and compare-and-set in the action's own transaction. cas expects EXACTLY what was read (raw, with any _key). */
export function rw(sql: Sql) {
  const raw = new Map<string, unknown>();
  return {
    get: async (path: string) => { const v = (await sql.query('select core.rt_get($1, null, null, null) as v', [path]))[0]?.v ?? null; raw.set(path, v); return strip(v); },
    list: async (path: string) => { const v = (await sql.query('select core.rt_get($1, null, null, null) as v', [path]))[0]?.v ?? null; return v && typeof v === 'object' ? (Array.isArray(v) ? v : Object.values(v)).filter(Boolean).map(strip) : []; },
    cas: async (path: string, next: unknown) =>
      String((await sql.query('select core.rt_cas($1, $2::jsonb, $3::jsonb) as r', [path, JSON.stringify(raw.has(path) ? raw.get(path) : null), JSON.stringify(next ?? null)]))[0]?.r ?? ''),
    lock: async (key: string) => { await sql.query('select pg_advisory_xact_lock(hashtext($1))', [key]); },
  };
}
/** A zip SKU's zippers: the shelf is read, checked and spent under the lock every accessory movement takes (accessories.ts), or two issues at
 *  once would both see the same zippers. Taken last, after the issue's own lock. */
export const lockZips = async (t: ReturnType<typeof rw>, m: any) => { if (m?.isZip === true && String(m.chainLength ?? '').trim()) await t.lock('acc-item:' + accCode(m.chainLength)); };
/** The same person, whatever spaces the employee list has around the name. */
export const sameName = (a: unknown, b: unknown) => String(a ?? '').trim() === String(b ?? '').trim();
const KEEP_LOCK = (o: string, s: string) => 'jw-line:' + obUC(o) + '|' + obUC(s);

/* ===================== THE DAY, THE TIME AND THE ID A FORM SENDS ===================== */
export const PT_DATE_BACK_DAYS = 60;
/** ONE DATE RULE: a real calendar day, today or up to 60 days back, never ahead. Older is an admin's to enter. '' when it is fine. */
export function dayErr(day: string, today: string, label: string, admin: boolean): string {
  const dd = new Date(day + 'T00:00:00Z'), said = day.split('-').reverse().join('-');
  if (isNaN(dd.getTime()) || dd.toISOString().slice(0, 10) !== day) return `${label}: "${day}" is not a date.`;
  if (day > today) return `${label} ${said} is in the future — pick today or an earlier day.`;
  if (!admin && (Date.parse(today) - Date.parse(day)) / 86_400_000 > PT_DATE_BACK_DAYS) return `${label} ${said} is more than ${PT_DATE_BACK_DAYS} days back — ask an admin to enter it.`;
  return '';
}
/** The looks of the page's date (YYYY-MM-DD), time (HH:MM) and draft id (bd_<time>_<letters>); all three may be left out. */
export function formErr(x: any, label: string): string {
  if (x.date != null && x.date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(x.date).trim())) return `${label}: "${x.date}" is not a date.`;
  if (x.time != null && x.time !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time))) return `The time "${x.time}" must look like 14:05.`;
  return '';
}
export const draftErr = (x: any) => (x.id != null && x.id !== '' && !/^bd_\d{13}_[a-z0-9]{1,8}$/.test(String(x.id)) ? 'The entry\'s id looks wrong. Refresh the page and try again.' : '');
/** 'DD/MM/YYYY, HH:MM' for that day, at the page's time of day when it sent one, else the time now in India. */
export const stampOf = (day: string, time: unknown, nowMs: number) => ptStampFrom(time ? '01/01/2000, ' + time : undefined, day, nowMs);

/* ===================== RECEIVE / REJECT ===================== */
export interface ReceiveInput {
  requestId: string; id: string; op: 'receive' | 'reject' | 'both';
  pieces?: number | string;     // receive, both: came back now (added); reject: the new rejected count
  rejected?: number | string;   // both: the new rejected count, left out when it does not change
  rejWhy?: string; rejNote?: string; rejId?: string; doneDay?: string;
  date?: string; time?: string; // the day the goods came in, and the time of day to write
}

const wholeErr = (v: unknown) => { const t = String(v).trim(), n = Number(t); return !Number.isFinite(n) || !Number.isInteger(n) ? `Pieces must be whole pieces — you typed ${t}.` : n > 1_000_000 ? 'That is too many pieces.' : ''; };
const none = (v: unknown) => v == null || String(v).trim() === '';
export function checkReceiveInput(x: any): string {
  const r = reqErr(x); if (r) return r;
  if (!ID_OK.test(String(x.id || ''))) return 'Which entry?';
  if (x.op !== 'receive' && x.op !== 'reject' && x.op !== 'both') return 'Say whether pieces came back or were rejected.';
  const w = whereErr(x) || formErr(x, 'Receiving date'); if (w) return w;
  if (String(x.rejNote || '').length > 200 || String(x.rejWhy || '').length > 60) return 'The reason is too long.';
  if (x.op === 'both') {
    if (none(x.pieces) && none(x.rejected)) return 'Type the pieces that came back, or change the rejects.';
    const bad = (none(x.pieces) ? '' : wholeErr(x.pieces)) || (none(x.rejected) ? '' : wholeErr(x.rejected)); if (bad) return bad;
    if (Number(x.pieces || 0) < 0) return 'Enter how many pieces came back.';
    return Number(x.rejected || 0) < 0 ? 'Rejection cannot be negative.' : '';
  }
  const t = String(x.pieces == null ? '' : x.pieces).trim(), n = Number(t);
  if (!t) return x.op === 'receive' ? 'Enter how many pieces came back.' : 'Enter the rejected pieces.';
  if (!Number.isFinite(n) || !Number.isInteger(n)) return `Pieces must be whole pieces — you typed ${t}.`;
  if (x.op === 'receive' && n <= 0) return 'Enter how many pieces came back.';
  if (x.op === 'reject' && n < 0) return 'Rejection cannot be negative.';
  if (n > 1_000_000) return 'That is too many pieces.';
  return '';
}

export async function receiveJobWork(email: string, x: ReceiveInput, d: JwDeps): Promise<{ ok: true; id: string; repeat: boolean; row: any }> {
  const bad = checkReceiveInput(x);
  if (bad) throw new Error(bad);
  // the Job Work screen, or the right to edit entries: the Order Console receives with that one alone (spReceiveReal)
  const p = await d.perms(email);
  if (!mayUse(p) && !mayEdit(p)) throw new Error(NO_SCREEN);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = ist(nowMs).toISOString().slice(0, 10), rk = requestKey(email, 'receive-job-work', x.requestId);
  const day = String(x.date || '').trim() || today, when = dayErr(day, today, 'Receiving date', p!.admin === true);
  if (when) throw new Error(when);
  const at = stampOf(day, x.time, nowMs);
  const add = x.op === 'reject' ? 0 : Number(x.pieces || 0), rejTo = x.op === 'receive' ? null : x.op === 'reject' ? Number(x.pieces) : none(x.rejected) ? null : Number(x.rejected);
  return d.tx(async sql => {
    const t = rw(sql);
    await t.lock('jw-row:' + x.id);
    const { path, row: r, day: doneDay } = await entryAt(t.get, x.id, x.doneDay);
    if (!r || typeof r !== 'object') throw new Error('That entry is not open any more — it may be completed or deleted. Press Refresh.');
    const issued = ptNum(r.issuePieces), rej = ptNum(r.rejectionPieces), recv = ptNum(r.receivedPieces) + add;
    const receipts = (Array.isArray(r.receipts) ? r.receipts : Object.values(r.receipts || {})).filter(Boolean);
    if (receipts.some((c: any) => c.rk === rk)) return { ok: true as const, id: x.id, repeat: true, row: r };   // this very request was already saved
    // the pieces back are checked with the rejects as they were, then the rejects with the pieces back: the order the page does it in
    if (add && recv + rej > issued) throw new Error(`Cannot add ${add} — received ${recv} plus rejected ${rej} would be more than the ${issued} issued.`);
    if (rejTo !== null && recv + rejTo > issued) throw new Error(`Received ${recv} plus rejected ${rejTo} would be more than the ${issued} issued.`);
    const newRej = rejTo !== null && rejTo !== rej;
    if (!add && !newRej) return { ok: true as const, id: x.id, repeat: true, row: r };
    if (r.frozen === true) throw new Error('That row is already complete.');
    let next: any = r;
    // EVERY RECEIPT KEEPS ITS OWN DATE; the receiving date is stamped once, when the row completes, and the first one stands
    if (add) next = { ...next, receivedPieces: recv, receipts: receipts.concat([{ at, qty: add, rk }]) };
    if (newRej) {
      const reason = Object.assign(rejWhyOf({ rejWhy: x.rejWhy, rejNote: x.rejNote }), { by: email });
      const more = rejTo! - rej;
      if (more > 0) {
        if (!REJ_REASONS.includes(reason.why)) throw new Error(`Pick why the ${nf(more)} piece(s) were rejected.`);
        if (reason.why === 'Other' && !reason.note) throw new Error('Type a short note saying why — "Other" needs one.');
      }
      next = { ...next, rejectionPieces: rejTo, ...rejLogFor(r, rejTo!, reason, true, nowIso, x.rejId || 'rej_' + rk) };
    }
    next.pendingPieces = issued - recv - (newRej ? rejTo! : rej);
    if (next.pendingPieces <= 0) { next.pendingPieces = 0; next.frozen = true; next.receivingDate = r.receivingDate || at; }
    next.updatedBy = email; next.updatedAt = nowIso;
    if (await t.cas(path, next) === CHANGED_FLAG) throw new Error('The entry ' + CHANGED_MSG);
    if (!await dayMoved(t.get, t.cas, doneDay, nowMs)) throw new Error('The completed day of this entry ' + CHANGED_MSG);
    return { ok: true as const, id: x.id, repeat: false, row: next };
  }, email);
}
const CHANGED_FLAG = 'changed';

/* ===================== EDIT (the Edit box) ===================== */
export interface EditInput { requestId: string; id: string; change: Record<string, unknown>; doneDay?: string; rejId?: string }
const EDIT_KEYS = ['empName', 'empType', 'issuePieces', 'receivedPieces', 'rejectionPieces', 'remarks', 'sku', 'issueDate', 'receivingDate', 'rejWhy', 'rejNote'];
const ADMIN_ONLY = ['sku', 'issueDate', 'receivingDate'];

export function checkEditInput(x: any): string {
  const r = reqErr(x); if (r) return r;
  if (!ID_OK.test(String(x.id || ''))) return 'Which entry?';
  const w = whereErr(x); if (w) return w;
  const c = x.change;
  if (!c || typeof c !== 'object' || Array.isArray(c) || !Object.keys(c).length) return 'Nothing to change.';
  for (const [k, v] of Object.entries(c)) {
    if (!EDIT_KEYS.includes(k)) return `"${k}" cannot be changed here.`;
    if (v !== null && v !== undefined && typeof v !== 'string' && typeof v !== 'number') return `${k}: the value sent is wrong.`;
    if (String(v ?? '').length > 500) return `${k}: too long.`;
  }
  return '';
}

export async function editJobWork(email: string, x: EditInput, d: JwDeps): Promise<{ ok: true; id: string; row: any }> {
  const bad = checkEditInput(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!mayEdit(p)) throw new Error(PT_NO_EDIT);
  if (p!.admin !== true && Object.keys(x.change).some(k => ADMIN_ONLY.includes(k))) throw new Error('The SKU and the dates can be changed by an admin only.');
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = ist(nowMs).toISOString().slice(0, 10), rk = requestKey(email, 'edit-job-work', x.requestId);
  return d.tx(async sql => {
    const t = rw(sql);
    await t.lock('jw-row:' + x.id);
    const { path, row: r, day } = await entryAt(t.get, x.id, x.doneDay);
    if (!r || typeof r !== 'object') throw new Error('That entry is not open any more — it may be completed or deleted. Press Refresh.');
    // a NEW karigar must be on the employee list under that type (the page picks from it). The one already on the entry stays valid:
    // somebody who has left, or whose type was changed on the list since, must not stop a remark or a figure being put right
    const c: any = { ...x.change };
    const name = String(c.empName !== undefined ? c.empName : r.empName || '').trim(), type = String(c.empType !== undefined ? c.empType : r.empType || '').trim();
    if (name !== String(r.empName || '').trim() || type !== String(r.empType || '').trim()) {
      const emp = (await t.list('pt_empList')).find((e: any) => Array.isArray(e) && String(e[1]).trim().toLowerCase() === name.toLowerCase() && String(e[0] || '').trim() === type);
      if (!emp) throw new Error(`"${name}" is not on the ${type || 'employee'} list.`);
      c.empName = String(emp[1]).trim();
    }
    const need = jwcNeeds(r, c);
    let skuMaster: SkuMaster | null | undefined, capErr: string | undefined;
    if (need.sku) { if (!d.skuOf) throw new Error('A changed SKU cannot be checked on this server yet — nothing was saved.'); skuMaster = await d.skuOf(sql, need.sku); }
    // LOWERING issued can never break the order's limits, so only a RAISE asks the cap (and is refused while it cannot be asked)
    if (need.cap && need.cap.issued < ptNum(r.issuePieces)) capErr = '';
    else if (need.cap) { if (!d.orderCapErr) throw new Error('The order\'s cap cannot be checked on this server yet, so the issued pieces cannot be raised here — nothing was saved.'); capErr = await d.orderCapErr(sql, need.cap.orderNo, need.cap.sku, need.cap.issued, String(r.id)); }
    const plan = planJwc(r, c, { by: email, lineHold: true, today, nowMs, nowIso, rejId: x.rejId || 'rej_' + rk, skuMaster, capErr });
    if ('err' in plan) throw new Error(plan.err);
    if (!d.qcTook) throw new Error('What QC has taken off this entry cannot be read on this server yet — nothing was saved.');
    const took = ptNum(await d.qcTook(sql, String(r.id ?? x.id)));
    // QC'S PIECES STAY ON THEIR ENTRY: received cannot drop below what QC has already taken off it
    if (ptNum(plan.next.receivedPieces) < took) throw new Error(`QC has already taken ${nf(took)} piece(s) of this entry — received cannot be less than that.`);
    const next: any = plan.next;
    if (c.empType !== undefined) next.empType = String(c.empType).trim();
    // MORE RECEIVED THROUGH EDIT IS A RECEIPT TOO, dated now
    const recvAdd = ptNum(next.receivedPieces) - ptNum(r.receivedPieces);
    if (recvAdd > 0) next.receipts = (Array.isArray(r.receipts) ? r.receipts : Object.values(r.receipts || {})).filter(Boolean).concat([{ at: ptNow(nowMs), qty: recvAdd, via: 'edit', rk }]);
    next.editedBy = email; next.editedAt = nowIso;
    if (await t.cas(path, next) === CHANGED_FLAG) throw new Error('The entry ' + CHANGED_MSG);
    if (!await dayMoved(t.get, t.cas, day, nowMs)) throw new Error('The completed day of this entry ' + CHANGED_MSG);
    return { ok: true as const, id: x.id, row: next };
  }, email);
}

/* ===================== DELETE ===================== */
export interface DeleteInput { requestId: string; id: string; doneDay?: string }

export async function deleteJobWork(email: string, x: DeleteInput, d: JwDeps): Promise<{ ok: true; id: string }> {
  const bad = reqErr(x) || (ID_OK.test(String(x?.id || '')) ? '' : 'Which entry?') || whereErr(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!p || p.vendor || p.admin !== true) throw new Error(NO_DELETE);
  if (!d.qcTook) throw new Error('What QC has taken off this entry cannot be read on this server yet — nothing was deleted.');
  if (!d.recycle) throw new Error('Deleting an entry is not switched on on this server yet — nothing was deleted.');
  return d.tx(async sql => {
    const t = rw(sql);
    await t.lock('jw-row:' + x.id);
    const { path, row: r, day } = await entryAt(t.get, x.id, x.doneDay);
    if (!r || typeof r !== 'object') throw new Error('That entry is not open any more — it may be completed or deleted. Press Refresh.');
    const took = ptNum(await d.qcTook!(sql, String(r.id ?? x.id)));
    if (took > 0) throw new Error(`QC has already taken ${nf(took)} piece(s) of this entry — it cannot be deleted. Correct its figures instead.`);
    await d.recycle!(sql, path, r);
    if (await t.cas(path, null) === CHANGED_FLAG) throw new Error('The entry ' + CHANGED_MSG);
    if (!await dayMoved(t.get, t.cas, day, d.now())) throw new Error('The completed day of this entry ' + CHANGED_MSG);
    // the zippers and ruffle cloth it spent go back to stock with it (a line that was never posted is simply nothing to delete)
    for (const lp of ['pt_accLedger/acc_auto_' + x.id, 'pt_fabInvLedger/fab_ruf_' + x.id]) {
      const v = await t.get(lp);
      if (v != null && await t.cas(lp, null) === CHANGED_FLAG) throw new Error('The stock ledger ' + CHANGED_MSG);
    }
    return { ok: true as const, id: x.id };
  }, email);
}

/* ===================== ISSUE ===================== */
export interface IssueInput {
  requestId: string; empType: string; empName: string; sku: string; orderNo: string; pieces: number | string; date?: string;
  remarks?: string; zipsIssued?: number | string; ruffleMetres?: number | string; ruffleFabricUsed?: string; again?: boolean;
  id?: string;            // the page's draft id, the same each time Save is pressed for the same figures
  time?: string;          // the time of day to write on the issue date
  src?: '' | 'SHP';       // 'SHP': issued from the Order Console
  extraReason?: string;   // SHP only: why more than was ordered goes out
}

export function checkIssueInput(x: any): string {
  const r = reqErr(x); if (r) return r;
  if (!String(x.empType || '').trim()) return 'Select the employment type.';
  if (!String(x.empName || '').trim()) return 'Enter the employee.';
  if (!String(x.sku || '').trim()) return 'No SKU — pick the item, or type the SKU directly.';
  if (!String(x.orderNo || '').trim()) return 'Select an Order ID — every issue is recorded against an order.';
  const t = String(x.pieces == null ? '' : x.pieces).trim(), n = Number(t);
  if (!t) return 'Pieces issued: type a number.';
  if (!Number.isFinite(n)) return `Pieces issued: "${t}" is not a number.`;
  if (n < 0) return `Pieces issued cannot be below 0 — you typed ${t}.`;
  if (!Number.isInteger(n)) return `Pieces issued must be whole pieces — you typed ${t}.`;
  if (n === 0) return 'Pieces issued must be more than 0.';
  if (n > 1_000_000) return 'That is too many pieces.';
  const f = formErr(x, 'Issue date') || draftErr(x); if (f) return f;
  if (x.src != null && x.src !== '' && x.src !== 'SHP') return 'Where the issue comes from is wrong.';
  if (String(x.extraReason || '').trim() && x.src !== 'SHP') return 'Extra pieces are issued from the Order Console only.';
  if (String(x.extraReason || '').length > 300) return 'The reason for the extra pieces is too long.';
  if (String(x.remarks || '').length > 500) return 'Remarks are too long.';
  for (const k of ['zipsIssued', 'ruffleMetres'] as const) if (x[k] != null && x[k] !== '' && !(Number(x[k]) >= 0)) return `${k === 'zipsIssued' ? 'Zippers' : 'Ruffle metres'} cannot be below 0.`;
  return '';
}

/** An entry already sits under this id: the same issue sent again is a repeat (nothing is written); anything else is not touched. */
export function sameIssue(have: any, want: { sku: string; orderNo: string; pcs: number; name: string }, id: string): { ok: true; id: string; repeat: boolean; row: any } {
  if (obUC(have.sku) !== obUC(want.sku) || obUC(have.orderNo) !== obUC(want.orderNo) || ptNum(have.issuePieces) !== want.pcs
    || String(have.empName || '').trim().toLowerCase() !== String(want.name).trim().toLowerCase()) throw new Error('Another entry is already saved under this id — nothing was saved. Refresh the page and enter it again.');
  return { ok: true, id, repeat: true, row: have };
}

export async function issueJobWork(email: string, x: IssueInput, d: JwDeps): Promise<{ ok: true; id: string; repeat: boolean; row: any; note?: string }> {
  const bad = checkIssueInput(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email), shp = x.src === 'SHP', extra = String(x.extraReason || '').trim();
  if (shp ? !mayEdit(p) : !mayUse(p)) throw new Error(shp ? PT_NO_EDIT : NO_SCREEN);
  // the lookups the page makes from its own memory: without them the issue is refused, never guessed
  if (!d.skuOf) throw new Error('The master database cannot be read on this server yet, so an issue cannot be made here — nothing was saved.');
  if (shp ? !d.issueGuard || !d.orderLine : !d.orderCapErr) throw new Error('The order\'s limits cannot be checked on this server yet, so an issue cannot be made here — nothing was saved.');
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = ist(nowMs).toISOString().slice(0, 10);
  const day = String(x.date || '').trim() || today, id = x.id || 'bd_' + requestKey(email, 'issue-job-work', x.requestId);
  const when = dayErr(day, today, 'Issue date', p!.admin === true);
  if (when) throw new Error(when);
  const pcs = Number(x.pieces), sku = obUC(x.sku), orderNo = shp ? obUC(x.orderNo) : String(x.orderNo).trim();

  return d.tx(async sql => {
    const t = rw(sql);
    // one screen at a time per order line (the page's line hold): the issues on it are read, checked and written together
    await t.lock(KEEP_LOCK(orderNo, sku));
    const have: any = await t.get('pt_baseData/' + id);
    // already saved. An id made from the request can only be this very request; the page's own id is compared with what is asked
    if (have && typeof have === 'object') return x.id ? sameIssue(have, { sku, orderNo, pcs, name: x.empName }, id) : { ok: true as const, id, repeat: true, row: have };
    const type = String(x.empType).trim(), name = String(x.empName).trim();
    const emp = (await t.list('pt_empList')).find((e: any) => Array.isArray(e) && String(e[1]).trim().toLowerCase() === name.toLowerCase() && String(e[0] || '').trim() === type);
    if (!emp) throw new Error(`"${name}" is not on the ${type} list.`);
    // the Order Console issues what is on the order line, whether or not the master knows the SKU; the form needs the master (or the Custom SKUs list)
    const line: any = shp ? await d.orderLine!(orderNo, sku) : null;
    if (shp && !line) throw new Error('That line is no longer on the order.');
    const m: any = await d.skuOf!(sql, sku);
    if (!m && !shp) throw new Error(`SKU ${sku} is not in the master database, nor on the Custom SKUs list.`);
    const capErr = shp ? await d.issueGuard!(sql, orderNo, sku, pcs, !!extra) : await d.orderCapErr!(sql, orderNo, sku, pcs, '');
    if (capErr) throw new Error('Not saved — ' + capErr);
    // what the line leaves empty is filled from the SKU's own record on the Custom SKUs list, never from a look-alike (it decides the pay rate)
    const own: any = shp && (!m || m._custom) ? (await t.list('pt_customSkus')).find((r: any) => r && obUC(r.sku) === sku) || {} : {};
    const item = shp ? { articleType: line.articleType || own.articleType || '', articleSubtype: line.articleSubtype || own.subtype || '', color: line.color || own.color || '', size: line.size || own.size || '' }
      : { articleType: m.articleType || '', articleSubtype: m.subtype || '', color: m.color || '', size: m.size || '' };
    // THE SAME ISSUE, AGAIN, INSIDE TWO MINUTES: a second one can be real, so it is asked about (again:true), not refused outright
    if (!x.again) {
      const twin = (await t.list('pt_baseData')).find((r: any) => r && sameName(r.empName, emp[1]) && obUC(r.sku) === sku && String(r.orderNo || '') === orderNo
        && ptNum(r.issuePieces) === pcs && nowMs - (Date.parse(r.addedAt || '') || 0) < 120_000);
      if (twin) throw new Error(`${nf(pcs)} piece(s) of ${sku} were issued to ${emp[1]} against ${orderNo} a moment ago. This would be a SECOND, identical issue — and a second payment. Send it again with "again" if it is real.`);
    }
    const entry: any = {
      id, empType: type, empName: String(emp[1]), sku, ...item,   // the name exactly as the list spells it, as the page writes it
      orderNo, issuePieces: pcs, issueDate: stampOf(day, x.time, nowMs),
      receivedPieces: 0, rejectionPieces: 0, receivingDate: '', pendingPieces: pcs,
      remarks: [extra ? 'Extra: ' + extra : '', String(x.remarks || '').trim()].filter(Boolean).join(' · '),
      ...(shp ? { extraPcs: extra ? pcs : 0, extraReason: extra, shopOrderNo: line.shopOrderNo || '', src: 'SHP' } : {}),
      ...(x.zipsIssued != null && x.zipsIssued !== '' ? { zipsIssued: Number(x.zipsIssued) } : {}),
      ...(x.ruffleMetres != null && x.ruffleMetres !== '' ? { ruffleMetres: Number(x.ruffleMetres) } : {}),
      ...(String(x.ruffleFabricUsed || '').trim() ? { ruffleFabricUsed: String(x.ruffleFabricUsed).trim() } : {}),
      frozen: false, ...(m && m._custom && !shp ? { isCustom: true } : {}), addedBy: email, addedAt: nowIso,
    };
    // a zip or ruffle SKU spends stock with the issue — in this same transaction, or the issue is refused
    const needsStock = !!m && (m.isZip === true || m.isRuffle === true || /ruffle/i.test(String(m.subtype || '')));
    const writes: { p: string; v: unknown }[] = [{ p: 'pt_baseData/' + id, v: entry }];
    let note = '';
    if (needsStock) {
      if (!d.materials) throw new Error('The zipper and ruffle stock cannot be checked on this server yet, so this item cannot be issued here — nothing was saved.');
      await lockZips(t, m);
      const mat = await d.materials(sql, entry, m);
      if (mat.error) throw new Error(mat.error);
      writes.push(...mat.writes);
      note = mat.note || '';
    }
    const changes = writes.map(w => ({ k: 'put', p: w.p, v: w.v, t: nowIso }));
    await sql.query('select core.rt_save($1::jsonb, $2)', [JSON.stringify(changes), 'server · issue-job-work']);
    return { ok: true as const, id, repeat: false, row: entry, ...(note ? { note } : {}) };
  }, email);
}
