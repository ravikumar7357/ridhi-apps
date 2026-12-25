/* ACTION · THE STORE BOOK (25 Dec): what is typed about the printed cloth and printed pieces in the store. Door name: 'store-book'.
 *
 * Page: ERP/frontend/app/src/app/inventory/store.js (stSave, stSheetRun, stReturnSave, stDelete, stIssueDone) and store-ops.js (the Fabric issue,
 * which writes through stSave). Today the browser writes pt_storeLedger/<id> with ptPut / ptPatch / ptDelete, checked against ITS copy of the book.
 * Register: pt_storeLedger/<st_...> { id, kind: OPENING | IN | OUT | ADJUST | RETURN, unit: m | pcs, qty, sku, fabric, colour, date, remark, by, at, ... }.
 *
 * Ops, each ONE transaction under one lock for the book, read fresh inside it:
 *   add       entry {kind, unit, qty, sku, fabric, colour, date, remark} (+ orderNo, forSku, article, issuedTo for a Fabric issue): one new row. The id
 *             comes from the request, so a repeat finds the row and writes nothing.
 *   edit      id + entry: the row is written again in place, who typed it and when stay, editedBy / editedAt say who changed it. What says it
 *             already writes nothing. `was` (optional: the row as the screen holds it) refuses when somebody changed it since.
 *   sheet     rows [{line, unit, sku, fabric, colour, qty, remark}] + date: opening stock from a sheet, ALL OR NOTHING with a list of the bad lines.
 *   return    ref (the receipt's key), qty, reason, date, fabric, colour, sku, printerCode: goods go back to the printer they came from. Checked against
 *             what the store ACCEPTED of that receipt (pt_storeAccept), less what went back already; printer, challan and order are taken from there.
 *   delete    id: the row goes, a copy goes to the recycle bin (pt_trash), as the page's ptDelete does.
 *   cut-done  id + info {cutPcs, cutUsed, wasteM, wasteSend}: the cutting of a Fabric issue has been entered. Only an OUT in metres, once.
 * Rights: admin or "Can edit production entries" (page: ptCanEdit). cut-done also for whoever may add a cutting entry (actions/cutting.ts mayAdd),
 * because the page closes the issue for the person who just entered the cutting. Never a vendor.
 *
 * NOT CHECKED HERE (said, not hidden): that an OUT does not take more than the shelf holds, and that a Fabric issue does not take more than its order
 * needs. The page checks both for a Fabric issue; the shelf is the book PLUS the production flow's own moves, the need comes from the order book and the
 * cloth per piece, and neither is worked out on the server yet. Until then this action must not replace the Fabric issue's save.
 * DIFFERENCES FROM THE PAGE, on purpose: editing a Fabric issue keeps its order, its article and what its cutting wrote on it (the page drops them, so
 * the order loses its cloth); a return of a receipt the store never accepted is refused (the page lets one from before the acceptance list pass). */

import type { Sql } from '../../lib/pg.ts';
import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import { trashId, trashLine } from './job-work-deps.ts';
import { mayAdd, mayEditCut, type CutPerms } from './cutting.ts';
import { masterRow, isRealDay as isDay } from './goods-reads.ts';

export const STB_NO_EDIT = 'Changing an entry needs permission. Ask an admin to switch on "Can edit production entries" for your account — you can still add new entries.';
export const STB_MAX_SHEET = 2000;
export interface StbDeps {
  tx: <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;
  perms: (email: string) => Promise<CutPerms | null>;
  now: () => number;
}
export interface StbEntry { kind?: unknown; unit?: unknown; qty?: unknown; sku?: unknown; fabric?: unknown; colour?: unknown; date?: unknown; remark?: unknown; orderNo?: unknown; forSku?: unknown; article?: unknown; issuedTo?: unknown }
export interface StbInput {
  requestId: string; op: 'add' | 'edit' | 'sheet' | 'return' | 'delete' | 'cut-done';
  id?: string; entry?: StbEntry; was?: any; rows?: any[]; date?: unknown;
  ref?: string; qty?: unknown; reason?: unknown; sku?: unknown; fabric?: unknown; colour?: unknown; printerCode?: unknown;
  info?: { cutPcs?: unknown; cutUsed?: unknown; wasteM?: unknown; wasteSend?: unknown };
}

const REG = 'pt_storeLedger/', OPS = ['add', 'edit', 'sheet', 'return', 'delete', 'cut-done'], KINDS = ['OPENING', 'IN', 'OUT', 'ADJUST'];
const ID_OK = /^[A-Za-z0-9_-]{1,80}$/;
const s = (v: unknown) => String(v == null ? '' : v).trim();
const uc = (v: unknown) => s(v).toUpperCase();
const nf = (n: number) => Number(n).toLocaleString('en-US');
const r2 = (n: number) => Math.round(n * 100) / 100;
const box = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
/** the page's stAccKey: the receipt's key as pt_storeAccept keeps it */
const accKey = (k: unknown) => s(k).replace(/[/.#$[\]\s]/g, '_');
/** A day that has been: '' or what is wrong with it. The page's one date rule (ptDateErr) also refuses more than 60 days back, but only on the PCs where its
 *  switch lineHold is on; the server cannot see that switch, so an older day is let through: elsewhere it is legitimate work. */
const dayErr = (t: string, today: string) => (!isDay(t) ? `"${t}" is not a date.` : t > today ? `Date ${t.split('-').reverse().join('-')} is in the future — pick today or an earlier day.` : '');
const TEXTS = ['sku', 'fabric', 'colour', 'remark', 'orderNo', 'forSku', 'article', 'issuedTo', 'reason', 'printerCode'];

export function checkStoreBook(x: any): string {
  if (!box(x)) return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (!OPS.includes(x.op)) return 'Say what to do with the store book: add, edit, sheet, return, delete or cut-done.';
  if (['edit', 'delete', 'cut-done'].includes(x.op) && !ID_OK.test(s(x.id))) return 'Which store entry? (id)';
  if (['add', 'edit'].includes(x.op) && !box(x.entry)) return 'The entry was not sent.';
  for (const o of [x, x.entry || {}]) for (const k of TEXTS) {
    if (o[k] != null && typeof o[k] !== 'string') return `"${k}" must be text.`;
    if (s(o[k]).length > (k === 'remark' ? 1000 : 300)) return `The ${k} is too long.`;
  }
  if (x.op === 'sheet') {
    if (!Array.isArray(x.rows) || !x.rows.length) return 'Nothing to write.';
    if (x.rows.length > STB_MAX_SHEET) return `That sheet has ${nf(x.rows.length)} lines - send at most ${nf(STB_MAX_SHEET)} at a time.`;
  }
  if (x.op === 'return' && (!s(x.ref) || s(x.ref).length > 300)) return 'Which receipt do the goods go back from?';
  if (x.op === 'cut-done' && !box(x.info)) return 'What was cut was not sent.';
  return '';
}

/** One entry as the page checks it (stSave), its words kept: { row } without id, by and at, or { err }. `master`: the SKU's own row, null = not there. */
function entryRow(e: StbEntry, today: string, master: (sku: string) => any): { row?: any; err?: string } {
  const kind = s(e.kind), unit = e.unit === 'm' ? 'm' : 'pcs', qty = Number(e.qty);
  if (!KINDS.includes(kind)) return { err: 'Pick what this entry is.' };
  if (s(e.qty) === '' || !Number.isFinite(qty) || (kind !== 'ADJUST' && qty <= 0)) return { err: unit === 'pcs' ? 'How many pieces?' : 'How many metres?' };
  if (qty === 0) return { err: 'A correction of nothing is not a correction.' };
  const date = s(e.date) || today, dErr = dayErr(date, today);
  if (dErr) return { err: dErr };
  const row: any = { kind, unit, qty, sku: '', fabric: '', colour: s(e.colour), date, remark: s(e.remark) };
  if (s(e.orderNo)) {
    if (kind !== 'OUT' || unit !== 'm') return { err: 'Only cloth going out is issued for an order.' };
    Object.assign(row, { orderNo: s(e.orderNo), forSku: uc(e.forSku), article: s(e.article), issuedTo: s(e.issuedTo) });
  }
  if (unit === 'pcs') {
    row.sku = uc(e.sku);
    if (!row.sku) return { err: 'Which SKU?' };
    const m = master(row.sku);
    if (!m) return { err: `SKU ${row.sku} is not in the master database.` };
    if (!Number.isInteger(qty)) return { err: 'Pieces have to be a whole number.' };
    row.colour = m.color || row.colour;
  } else {
    row.fabric = s(e.fabric);
    if (!row.fabric) return { err: 'Which fabric?' };
  }
  return { row };
}
const FACTS = ['kind', 'unit', 'qty', 'sku', 'fabric', 'colour', 'date', 'remark'] as const;
/** Do two rows say the same of the goods? Empty and missing are the same. */
const sameFacts = (a: any, b: any) => FACTS.every(k => (k === 'qty' ? Number(a?.qty) === Number(b?.qty) : s(a?.[k]) === s(b?.[k])));
const bare = (r: any) => { const o = { ...r }; delete o._key; return o; };

export async function storeBook(email: string, x: StbInput, d: StbDeps): Promise<any> {
  const bad = checkStoreBook(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!(mayEditCut(p) || (x.op === 'cut-done' && mayAdd(p)))) throw new Error(STB_NO_EDIT);
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = new Date(nowMs + 330 * 60000).toISOString().slice(0, 10);
  const key = requestKey(email, 'store-book', x.requestId), screen = 'server · store book ' + x.op;

  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('store-book');
    const put = (id: string, v: any) => ({ k: 'put', p: REG + id, v, t: nowIso });
    const masterOf = (sku: string) => masterRow(t, sku);

    if (x.op === 'add') {
      const id = 'st_' + key, had = await t.get(REG + id);
      if (had) return { ok: true, repeat: true, id };
      const m = x.entry!.unit === 'm' ? null : await masterOf(uc(x.entry!.sku));
      const { row, err } = entryRow(x.entry!, today, () => m);
      if (err) throw new Error(err);
      await t.save([put(id, { id, ...row, by: email, at: nowIso })], screen);
      return { ok: true, repeat: false, id };
    }

    if (x.op === 'sheet') {
      const id = (i: number) => 'st_' + key + '_' + String(i).padStart(4, '0'), rows = x.rows!, errors: { line: number; why: string }[] = [];
      if (await t.get(REG + id(0))) return { ok: true, repeat: true, count: rows.length };
      const pieces = rows.some(r => box(r) && r.unit !== 'm'), master = new Set(pieces ? valuesOf(await t.get('pt_masterDB')).map(r => uc(r.sku)).filter(Boolean) : []);
      const out = rows.map((r, i) => {
        const e = box(r) ? r : {}, line = Number(e.line) || i + 2;
        if (s(e.remark).length > 1000 || [e.sku, e.fabric, e.colour].some(v => s(v).length > 300)) { errors.push({ line, why: 'a box is too long' }); return null; }
        /* the colour of a piece stays as the sheet has it here, as on the page; only the typed entry takes the master's */
        const { row, err } = entryRow({ kind: 'OPENING', unit: e.unit, qty: e.qty, sku: e.sku, fabric: e.fabric, colour: e.colour, date: x.date, remark: s(e.remark) || 'Opening stock' }, today, k => (master.has(k) ? {} : null));
        if (err) { errors.push({ line, why: err }); return null; }
        return put(id(i), { id: id(i), ...row, by: email, at: nowIso });
      });
      if (errors.length) {
        const e: any = new Error(`${nf(errors.length)} line(s) refused, nothing saved: ` + errors.slice(0, 6).map(b => `line ${b.line}: ${b.why}`).join(' · ') + (errors.length > 6 ? ` and ${errors.length - 6} more` : ''));
        e.bad = errors.slice(0, 50); throw e;
      }
      await t.save(out as object[], screen);
      return { ok: true, repeat: false, count: rows.length };
    }

    if (x.op === 'return') {
      const id = 'st_' + key, ref = s(x.ref);
      if (await t.get(REG + id)) return { ok: true, repeat: true, id };
      const acc: any = await t.get('pt_storeAccept/' + accKey(ref));
      if (!acc || acc.kind !== 'print') throw new Error('The store has not accepted anything of that receipt, so nothing of it can go back.');
      const unit = acc.unit === 'pcs' ? 'pcs' : 'm', u = unit === 'pcs' ? 'pcs' : 'm', qty = Number(x.qty);
      if (s(x.qty) === '' || !Number.isFinite(qty) || qty <= 0) throw new Error(unit === 'pcs' ? 'How many pieces go back?' : 'How many metres go back?');
      if (unit === 'pcs' && !Number.isInteger(qty)) throw new Error('Pieces have to be a whole number.');
      const back = valuesOf(await t.get('pt_storeLedger', 'ref', ref)).filter(r => r.kind === 'RETURN' && r.ref === ref).reduce((n, r) => n + (Number(r.qty) || 0), 0);
      const left = r2(Math.max(0, (acc.accepted != null ? Number(acc.accepted) || 0 : Number(acc.counted) || 0) - back));
      if (qty > left + 1e-9) throw new Error(`Only ${nf(left)} ${u} of this receipt can still go back (the rest is returned already).`);
      const reason = s(x.reason), date = s(x.date) || today;
      if (!reason) throw new Error('Say why it goes back (rejected, wrong colour, damaged ...).');
      const dErr = dayErr(date, today); if (dErr) throw new Error(dErr);
      /* what the goods are: named by the screen, and for cloth it must be what the store accepted under this receipt */
      const goods = unit === 'pcs' ? { sku: s(x.sku), fabric: '', colour: s(x.colour) } : { sku: '', fabric: s(x.fabric), colour: s(x.colour) };
      if (unit === 'pcs' ? !goods.sku : !goods.fabric) throw new Error(unit === 'pcs' ? 'Which SKU goes back?' : 'Which fabric goes back?');
      if (unit === 'm' && s(acc.item) && uc([goods.fabric, goods.colour].filter(Boolean).join(' · ')) !== uc(acc.item)) throw new Error(`That receipt is for ${s(acc.item)}.`);
      await t.save([put(id, { id, kind: 'RETURN', unit, qty, ...goods, printer: s(acc.from).replace(/^Printer · ?/, ''), printerCode: s(x.printerCode), challan: s(acc.ref), orderNo: s(acc.orderNo),
        ref, reason, date, remark: '', by: email, at: nowIso })], screen);
      return { ok: true, repeat: false, id, left: r2(left - qty) };
    }

    const id = s(x.id), old: any = await t.get(REG + id);
    if (x.op === 'delete') {
      if (!old) return { ok: true, repeat: true, id, removed: 0 };            // gone already: a second press is not an error
      const bin = trashLine(REG + id, bare(old), nowIso, email, screen);
      await t.save([...(bin ? [{ k: 'put', p: 'pt_trash/' + trashId(REG + id, nowMs), v: bin, t: nowIso }] : []), put(id, null)], screen);
      return { ok: true, repeat: false, id, removed: 1 };
    }
    if (!old) throw new Error('That entry is gone already — press Refresh.');
    const write = async (next: any) => { if ((await t.cas(REG + id, old, next)) === CHANGED) throw new Error('Somebody else changed this store entry at the same moment. Press Save again.'); };

    if (x.op === 'cut-done') {
      const i = x.info!, n = (v: unknown) => (s(v) === '' ? 0 : Number(v)), pcs = n(i.cutPcs), used = n(i.cutUsed), waste = n(i.wasteM), send = i.wasteSend === true;
      if (old.kind !== 'OUT' || old.unit !== 'm') throw new Error('Only cloth issued from the store can be cut.');
      if (!Number.isInteger(pcs) || pcs < 1) throw new Error('Type how many pieces were cut.');
      if (![used, waste].every(v => Number.isFinite(v) && v >= 0)) throw new Error('The cloth used and the left over fabric have to be 0 or more.');
      if (old.cutDone) {
        if (Number(old.cutPcs) === pcs && Number(old.cutUsed) === used && Number(old.wasteM) === waste && !!old.wasteSend === send && old.cutBy === email) return { ok: true, repeat: true, id };
        throw new Error('The cutting of this issue is entered already.');
      }
      await write({ ...bare(old), cutDone: true, cutAt: nowIso, cutBy: email, cutPcs: pcs, cutUsed: used, wasteM: waste, wasteSend: send });
      return { ok: true, repeat: false, id };
    }

    // edit
    if (old.kind === 'RETURN') throw new Error('A return to a printer is not edited: take it back and enter it again.');
    if (x.was != null && !sameFacts(x.was, old)) throw new Error('Somebody else changed this entry meanwhile — press Refresh and look at it again.');
    const m = x.entry!.unit === 'm' ? null : await masterOf(uc(x.entry!.sku));
    const { row, err } = entryRow(x.entry!, today, () => m);
    if (err) throw new Error(err);
    if (sameFacts(row, old)) return { ok: true, repeat: true, id };           // says it already: nothing to write
    const keep: any = {};                                                       // a Fabric issue stays its order's while it stays cloth going out
    if (row.kind === 'OUT' && row.unit === 'm') for (const k of ['orderNo', 'forSku', 'article', 'issuedTo', 'cutDone', 'cutAt', 'cutBy', 'cutPcs', 'cutUsed', 'wasteM', 'wasteSend']) if (old[k] !== undefined) keep[k] = old[k];
    await write({ id: s(old.id) || id, ...keep, ...row, by: old.by ?? '', at: old.at ?? '', editedBy: email, editedAt: nowIso });
    return { ok: true, repeat: false, id };
  }, email);
}
