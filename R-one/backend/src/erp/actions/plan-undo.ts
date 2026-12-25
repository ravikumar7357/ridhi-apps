/* ACTION · UNDO A PLAN, and CHANGE THE PRINTER OF A PLANNED LINE (25 Dec). The page: flow/flow-edit.js, flowUnplan and flowChangePrinterSave.
 *
 * Both move the printer's papers with the plan (plan-papers.ts: print orders, and the Vendor Orders of a real order). The page writes on its own
 * copy, which can be minutes old, in up to two steps. Here one transaction reads everything fresh and writes all of it or nothing:
 *   undo     the plan, its Demand marks and its accessory reservation go; its lines come off the print orders. Not while the line is in Cut to
 *            size, nor while its fabric is on a challan.
 *   printer  the line comes off every challan it is on ("moved": the cloth it took stands with the old printer), a challan with nothing else
 *            still to come closes, the plan gets the new printer, "fabric ready" goes when it came from a challan. Not when printed cloth has
 *            come back, nor on a challan of fabric the printer already holds.
 * Rights: undo is on the PPC form (flppc). Changing the printer has no right of its own on the page: any office account that sees the button. */

import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import type { Tx } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { KEY_OK, badRequest, text, sameText, lineKey, isPrinted, inCutToSize, indiaToday } from './challan-kit.ts';
import { unitOf, sentOf, movedOf, receivedSoFar } from './receive-challan.ts';
import { savePapers, checkPapers } from './plan-papers.ts';
import type { PapersIn } from './plan-papers.ts';

interface PlanLine extends PapersIn { requestId: string; key: string; expectAt: string | null; test?: boolean }
export type UndoPlanInput = PlanLine;
export interface ChangePrinterInput extends PlanLine { orderNo: string; sku: string; from: string; to: { code: string; name: string }; why?: string }

/** Only the line's own items (the line, and its ruffle) may be on the papers sent. */
function badLine(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (!KEY_OK.test(String(x.key || ''))) return 'Which line? It was sent wrong — refresh the page.';
  if (x.expectAt !== null && typeof x.expectAt !== 'string') return 'The page did not say which plan it showed — refresh the page.';
  const papers = checkPapers(x); if (papers) return papers;
  const keys = [...(x.printNew || []).flatMap((o: any) => Object.keys(o.items)), ...(x.printEdit || []).flatMap((e: any) => [...Object.keys(e.put || {}), ...(e.remove || [])])];
  return keys.some(k => k !== x.key && k !== x.key + '~ruffle') ? 'The print orders hold a line that is not being changed — refresh the page.' : '';
}
export function checkUndoPlan(x: any): string {
  const bad = badLine(x); if (bad) return bad;
  return (x.printNew || []).length || (x.printEdit || []).some((e: any) => Object.keys(e.put || {}).length) ? 'Undoing a plan only takes lines off a print order — refresh the page.' : '';
}
export function checkChangePrinter(x: any): string {
  const bad = badLine(x); if (bad) return bad;
  if (lineKey(x.orderNo, x.sku) !== x.key) return 'The line and its order do not fit — refresh the page.';
  if (!x.to || !KEY_OK.test(String(x.to.code || '')) || !text(x.to.name)) return 'Pick the new printer.';
  if (typeof x.from !== 'string') return 'The page did not say who has it now — refresh the page.';
  return String(x.why ?? '').length > 5000 ? 'The reason is too long.' : '';
}

const lost = (what: string) => new Error(`${what} was changed by someone else — nothing was saved. Press Refresh and try again.`);
const cas = async (t: Tx, p: string, was: unknown, next: unknown, what: string) => { if (await t.cas(p, was ?? null, next) === CHANGED) throw lost(what); };
const CUT = 'This line is in Cut to size — finish it there or take it back first.';
/** The RFD challans a line's cloth is on: not cancelled, not moved away, its ruffle not counted. Embroidery challans live beside them. */
const challansOf = async (t: Tx, key: string) => (valuesOf(await t.get('pt_flowChallans')) as any[])
  .filter(c => c.kind !== 'emb' && !c.cancelled && valuesOf(c.lines).some(l => l.key === key && !l.ruffleOnly && !movedOf(c, l)));

export async function undoPlan(email: string, x: UndoPlanInput, d: GdDeps): Promise<{ ok: true; key: string; repeat?: boolean; printOrders?: string[] }> {
  const bad = checkUndoPlan(x); if (bad) throw new Error(bad);
  if (!may(await d.perms(email), 'flppc')) throw new Error('Undoing a plan needs the PPC section. Ask an admin to switch it on for your account.');
  const rqKey = requestKey(email, 'plan-undo', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('plan|' + x.key);
    const plan = await t.get('pt_ppc/' + x.key);
    if (!plan) return { ok: true as const, key: x.key, repeat: true };          // gone already: this request sent again, or somebody undid it
    if ((plan.at ?? null) !== x.expectAt) throw lost('This plan');
    if (await inCutToSize(t, x.key)) throw new Error(CUT);
    // the mark is read BEFORE the challans: a challan made in between puts its own mark there, and the compare-and-set below then refuses
    const dem = await t.get('pt_flowDemand/' + x.key), res = await t.get('pt_accReserve/' + x.key);
    const on = await challansOf(t, x.key);
    if (on.length) throw new Error(`Its fabric is on challan ${on[on.length - 1].no} — cancel that challan first (Demand history).`);
    const { printOrders } = await savePapers(t, x, { email, now: d.now(), rqKey, test: x.test });
    await cas(t, 'pt_ppc/' + x.key, plan, null, 'This plan');
    await cas(t, 'pt_flowDemand/' + x.key, dem, null, 'This line');
    await cas(t, 'pt_accReserve/' + x.key, res, null, 'The accessory reservation');
    return { ok: true as const, key: x.key, printOrders };
  }, email);
}

export async function changePrinter(email: string, x: ChangePrinterInput, d: GdDeps): Promise<{ ok: true; key: string; moved: string[]; closed: string[]; printOrders: string[]; repeat?: boolean }> {
  const bad = checkChangePrinter(x); if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor) throw new Error('Changing a printer is for the office only.');
  const rqKey = requestKey(email, 'plan-change-printer', x.requestId), now = d.now(), at = new Date(now).toISOString(), sku = text(x.sku).toUpperCase(), why = text(x.why);
  const to = { code: String(x.to.code), name: text(x.to.name) };
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('plan|' + x.key);
    const plan = await t.get('pt_ppc/' + x.key);
    if (!plan) throw new Error('That line is not planned any more — press Refresh.');
    const old = plan.printer || {};
    if (old.requestKey === rqKey) return { ok: true as const, key: x.key, moved: [], closed: [], printOrders: [], repeat: true };
    if ((plan.at ?? null) !== x.expectAt || String(old.code || '') !== x.from) throw lost('This plan');
    if (sameText(old.code, to.code)) throw new Error(`${sku} is already with ${to.name}.`);
    if (!isPrinted(plan)) throw new Error('This line is not printed — it has no printer to change.');
    if (await inCutToSize(t, x.key)) throw new Error(CUT);
    const readyAt = `pt_flowDemand/${x.key}/fabricReady`, ready = await t.get(readyAt);   // before the challans, as in undoPlan
    const chs = await challansOf(t, x.key), held = chs.find(c => c.fromPrinterStock);
    if (held) throw new Error(`${sku} is on challan ${held.no}, which uses fabric the printer already holds — cancel that challan first, then change the printer.`);
    const back = chs.filter(c => (receivedSoFar(c)[x.key] || 0) > 0);
    if (back.length) throw new Error(`Printed cloth for ${sku} has come back on ${back.map(c => c.no).join(', ')} — close that challan short instead of changing the printer.`);
    // the line itself goes to the new printer; only a ruffle may be with another
    for (const o of x.printNew || []) if (o.items[x.key] && !sameText(o.printer.code, to.code)) throw new Error('The new print order is for another printer — refresh the page.');
    for (const e of x.printEdit || []) if ((e.put || {})[x.key]) {
      const po = await t.get('pt_flowPrintOrders/' + e.no);
      if (po && !sameText(po.printer?.code, to.code)) throw new Error(`Print order ${e.no} is for another printer — press Refresh.`);
    }
    const { printOrders } = await savePapers(t, x, { email, now, rqKey, test: x.test });
    const closed: string[] = [];
    for (const c of chs) {
      const lines = valuesOf(c.lines), l = lines.find(y => y.key === x.key && !y.ruffleOnly), recv = receivedSoFar(c);
      const next: any = { ...c, moved: { ...(c.moved || {}), [x.key]: { at, by: email, from: c.vendor || {}, to, metres: sentOf(l), unit: unitOf(l), fabric: l.fabric || '', sku, orderNo: x.orderNo, why: why || 'printer changed' } } };
      // nothing else left to come on the challan: it closes
      if (!c.closed && lines.filter(y => y !== l && !movedOf(c, y)).every(y => (recv[y.key] || 0) >= sentOf(y) - 0.01)) { next.closed = { at, by: email, why: 'all received or moved to another printer' }; closed.push(c.no); }
      // the whole challan, only if nobody touched it: a receipt made meanwhile is never lost
      await cas(t, 'pt_flowChallans/' + c.no, c, next, `Challan ${c.no}`);
    }
    await cas(t, `pt_ppc/${x.key}/printer`, plan.printer, { ...to, why: `changed from ${old.name || old.code || '—'} on ${indiaToday(now)}${why ? ' — ' + why : ''}`, requestKey: rqKey }, 'This plan');
    if (ready && ready.challan) await cas(t, readyAt, ready, null, 'This line');
    // nothing to clear: then look again, for the mark of a challan to the old printer made since the challans were read
    else if (((await t.get(readyAt))?.challan || '') !== '') throw lost('This line');
    return { ok: true as const, key: x.key, moved: chs.map(c => c.no), closed, printOrders };
  }, email);
}
