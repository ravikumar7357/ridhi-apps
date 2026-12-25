/* ACTION · FINISHED GOODS, PHOTOSHOOT (25 Dec): the four photoshoot saves that need nothing but the records themselves. Door name: 'fg-shoot'.
 *
 * Page: ERP/frontend/app/src/app/inventory/fg-shoot-demand.js (shdAddSave, shdClose) and fg-shoot-requests.js (shrReject, shrReceiveBack).
 * Ops, each ONE transaction, read fresh inside it:
 *   demand-add    sku, pcs, needBy, why: a demand of the sales team at pt_fgiSettings/_shootDemand/<id>. The id comes from the request, so a repeat
 *                 writes nothing.
 *   demand-close  id, status done | cancelled: only an open demand; the record is written again whole, so the order it was sent on stays.
 *   reject        id, why: only a waiting request at pt_fgiSettings/_shootReqs/<id>, with the reason the asker will see.
 *   receive-back  id (the shoot issue): every piece comes back as ONE receive row RCP-<issue id>, so twice is once.
 * Rights as on the page: demand-add = admin or the section 'fgshootdemand'; demand-close = whoever added it, or who may enter stock; reject and
 * receive-back = "Can add stock entries", "Can edit finished goods" or admin. Never a vendor.
 *
 * NOT HERE: asking for pieces (the cap of the Photoshoot list), approving (the cap, the stock shared between Custom, FBA and Excess, and the issue
 * guard) and sending a demand to production (the pieces still to make and the order number). They hang on rules that only the page has today. */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';

export const DEMAND_PATH = 'pt_fgiSettings/_shootDemand/', REQUEST_PATH = 'pt_fgiSettings/_shootReqs/';
export const SHOOT_NO_ADD = 'Only the sales team can add photoshoot demand. Ask an admin to tick "Finished Goods — add photoshoot demand" on the Access page.';
export const SHOOT_NO_CLOSE = 'Only the person who added it, the store team or an admin can close a demand.';
export const SHOOT_NO_ENTRY = 'Only somebody with "Can add stock entries" or "Can edit finished goods" (or an admin) can enter stock. Ask an admin to tick it in Sellora → Settings → Access.';
export interface ShootPerms { admin?: boolean; vendor?: boolean; fgiEdit?: boolean; fgiEntry?: boolean; tabs?: string[]; replTabs?: string[] }
export interface ShootDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<ShootPerms | null>;
  now: () => number;
}
export interface ShootInput { requestId: string; op: 'demand-add' | 'demand-close' | 'reject' | 'receive-back'; id?: string; sku?: string; pcs?: number | string; needBy?: string; why?: string; status?: string }

const OPS = ['demand-add', 'demand-close', 'reject', 'receive-back'];
const s = (v: unknown) => String(v == null ? '' : v).trim();
const uc = (v: unknown) => s(v).toUpperCase();
const num = (v: unknown) => { const n = parseFloat(String(v)); return Number.isFinite(n) ? n : 0; };       // page: fgiNum
const isDay = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(Date.parse(t + 'T00:00:00Z')) && new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) === t;

export function checkFgShoot(x: any): string {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!OPS.includes(x.op)) return 'Say what to do: demand-add, demand-close, reject or receive-back.';
  for (const k of ['sku', 'why', 'needBy', 'id']) if (x[k] != null && typeof x[k] !== 'string') return `"${k}" must be text.`;
  if (s(x.why).length > 500) return 'The reason is too long.';
  if (x.op === 'demand-add') {
    const sku = uc(x.sku), n = Number(s(x.pcs));
    if (!sku) return 'Say which SKU you need.';
    if (sku.length > 80) return 'That SKU is too long.';
    if (!s(x.pcs) || !Number.isInteger(n) || n < 1) return `${sku}: pieces must be a whole number, 1 or more.`;
    if (n > 1_000_000) return 'That is too many pieces.';
    if (s(x.needBy) && !isDay(s(x.needBy))) return `"${s(x.needBy)}" is not a date.`;
    return '';
  }
  if (!/^[^/.#$[\]\s]{1,120}$/.test(s(x.id))) return x.op === 'demand-close' ? 'Which demand? (id)' : x.op === 'reject' ? 'Which request? (id)' : 'Which shoot issue? (id)';
  if (x.op === 'demand-close' && !['done', 'cancelled'].includes(x.status)) return 'Say whether the demand is done or cancelled.';
  if (x.op === 'reject' && !s(x.why)) return 'Say why the request is rejected — the person who asked will see it.';
  return '';
}

export async function fgShoot(email: string, x: ShootInput, d: ShootDeps): Promise<any> {
  const bad = checkFgShoot(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  const may = !!p && !p.vendor, store = may && (p!.admin === true || p!.fgiEdit === true || p!.fgiEntry === true);
  if (x.op === 'demand-add' && !(may && (p!.admin === true || ([] as string[]).concat(p!.tabs || [], p!.replTabs || []).includes('fgshootdemand')))) throw new Error(SHOOT_NO_ADD);
  if (x.op === 'demand-close' && !may) throw new Error(SHOOT_NO_CLOSE);
  if ((x.op === 'reject' || x.op === 'receive-back') && !store) throw new Error(SHOOT_NO_ENTRY);
  const nowIso = new Date(d.now()).toISOString(), id = s(x.id);

  return d.tx(async sql => {
    const t = txKit(sql);
    if (x.op === 'demand-add') {
      const made = 'SHD-' + requestKey(email, 'fg-shoot', x.requestId), sku = uc(x.sku), path = DEMAND_PATH + made;
      if (await t.get(path)) return { ok: true, repeat: true, id: made };
      if (!valuesOf(await t.get('pt_masterDB', 'sku', sku)).some(r => uc(r.sku) === sku)) throw new Error(`${sku} is not in the Master Database.`);
      const rec = { id: made, sku, pcs: Number(s(x.pcs)), needBy: s(x.needBy), why: s(x.why), by: email, at: nowIso, status: 'open' };
      if ((await t.cas(path, null, rec)) === CHANGED) throw new Error('This demand is being saved already. Refresh the screen.');
      return { ok: true, repeat: false, id: made };
    }
    if (x.op === 'demand-close') {
      const q: any = await t.get(DEMAND_PATH + id);
      if (!q || !q.sku) throw new Error('That demand is not on the list any more. Refresh the screen.');
      if (!(store || (s(q.by) && s(q.by).toLowerCase() === s(email).toLowerCase()))) throw new Error(SHOOT_NO_CLOSE);
      if (q.status !== 'open') {
        if (q.status === x.status && q.closedBy === email) return { ok: true, repeat: true, id };
        throw new Error('That demand was already closed. Refresh the screen to see it.');
      }
      if ((await t.cas(DEMAND_PATH + id, q, { ...q, status: x.status, closedBy: email, closedAt: nowIso })) === CHANGED) throw new Error('Somebody else changed this demand at the same moment. Refresh the screen.');
      return { ok: true, repeat: false, id };
    }
    if (x.op === 'reject') {
      const q: any = await t.get(REQUEST_PATH + id);
      if (!q || q.status !== 'pending') {
        if (q && q.status === 'rejected' && q.decidedBy === email && q.rejectWhy === s(x.why)) return { ok: true, repeat: true, id };
        throw new Error('This request has already been decided. Refresh the screen to see it.');
      }
      if ((await t.cas(REQUEST_PATH + id, q, { ...q, status: 'rejected', decidedBy: email, decidedAt: nowIso, rejectWhy: s(x.why) })) === CHANGED) throw new Error('Somebody else decided this request first. Refresh the screen to see what they did.');
      return { ok: true, repeat: false, id };
    }
    // receive-back
    const gone = 'These pieces are already back in the store, or the issue was removed. Refresh the screen to see it.', made = 'RCP-' + id;
    await t.lock('fg-shoot-back|' + id);
    const issue: any = await t.get('pt_fgiLedger/' + id);
    if (!issue || issue.txnType !== 'ISSUE' || issue.forShoot !== true) throw new Error(gone);
    const back = valuesOf(await t.get('pt_fgiLedger', 'shootReturnOf', id)).find(r => r.txnType === 'RECEIVE' && r.shootReturnOf === id);
    if (back) { if (back.createdBy === email) return { ok: true, repeat: true, id: made }; throw new Error(gone); }
    const day = new Date(d.now() + 330 * 60000).toISOString().slice(0, 10).split('-').reverse().join('/');       // the day in India
    const rec = { _id: made, txnType: 'RECEIVE', sku: uc(issue.sku), qty: num(issue.qty), date: day, receivedFrom: 'Photo shoot', shootReturnOf: id, remarks: 'Back from the photo shoot', createdAt: nowIso, createdBy: email };
    if (!(rec.qty > 0)) throw new Error('That issue has no pieces on it.');
    if ((await t.cas('pt_fgiLedger/' + made, null, rec)) === CHANGED) throw new Error(gone);
    return { ok: true, repeat: false, id: made, pieces: rec.qty };
  }, email);
}
