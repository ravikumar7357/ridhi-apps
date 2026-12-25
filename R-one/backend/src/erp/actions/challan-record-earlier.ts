/* ACTION · RECORD CLOTH GIVEN EARLIER, WITHOUT A CHALLAN (25 Dec). The page: flow-challan.js, flowRecordEarlier (Demand → RFD).
 *
 * The pieces are made, but no challan says their cloth went to the printer. A RECORD-ONLY challan says so: closed as it is made, with a
 * receipt for all of it. It takes nothing off the RFD stock unless asked (deduct). The printer, the fabric and the cloth per piece come from
 * the line's plan, read fresh; what the page works out from the product master (the item's words, how it is printed) comes with the request,
 * as for an RFD challan. The number is the page's own (reservedNo), or the next one from the counter.
 *
 * STILL ONLY ON THE PAGE, so this must not become the save before it is here: "at most the pieces made from cloth no challan records"
 * (flowEarlierOf), which needs the cutting, job work and quality control registers of the line.
 * Right: Demand (fldem). */

import { txKit, requestKey, valuesOf } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { DAY, KEY_OK, badRequest, badReserved, claimChallan, inCutToSize, indiaToday, isPrinted, lineKey, nf, r2, text } from './challan-kit.ts';

export interface RecordEarlierInput {
  requestId: string;
  test?: boolean;                 // a test order: a TRFD number
  key: string; orderNo: string; sku: string; item?: string; print?: any;
  pcs: number;                    // pieces made from that cloth
  metres?: number;                // as typed; 0 or left out: pieces × the plan's cloth per piece
  date: string;                   // the day it was given
  deduct?: boolean;               // also take it off the RFD stock now
  note?: string;
  reservedNo?: string;
}

export function checkRecordEarlier(x: any, today: string): string {
  const bad = badRequest(x); if (bad) return bad;
  if (typeof x.key !== 'string' || !KEY_OK.test(x.key) || !text(x.orderNo) || !text(x.sku) || lineKey(x.orderNo, x.sku) !== x.key) return 'Which order line? Refresh the page and try again.';
  if (!Number.isInteger(x.pcs) || x.pcs < 1) return 'Type the pieces made from that cloth, 1 or more.';
  if (x.metres !== undefined && !(typeof x.metres === 'number' && Number.isFinite(x.metres) && x.metres >= 0)) return 'Metres must be a number, 0 or more.';
  if (!DAY.test(String(x.date || ''))) return 'The date must look like 2026-11-28.';
  if (x.date > today) return `The cloth cannot have been given after today (${today}).`;
  if (text(x.note).length > 5000) return 'The note is too long.';
  if (x.print != null && typeof x.print !== 'object') return 'How it is printed is wrong.';
  return badReserved(x.reservedNo, x.test === true, today) ? 'The challan number looks wrong.' : '';
}

export async function recordEarlier(email: string, x: RecordEarlierInput, d: GdDeps): Promise<{ ok: true; no: string; repeat?: boolean }> {
  const today = indiaToday(d.now()), bad = checkRecordEarlier(x, today); if (bad) throw new Error(bad);
  if (!may(await d.perms(email), 'fldem')) throw new Error('Recording cloth given earlier is for those who have Demand. Ask an admin to switch it on for your account.');
  const key = requestKey(email, 'challan-record-earlier', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('rfd-line|' + x.key);
    const before = valuesOf(await t.get('pt_flowChallans', 'requestKey', key))[0];
    if (before) return { ok: true as const, no: String(before.no), repeat: true };
    const plan = await t.get('pt_ppc/' + x.key);
    if (!plan || typeof plan !== 'object' || !isPrinted(plan)) throw new Error('This line is not planned for printing — press Refresh.');
    const pr = plan.printer;
    if (!pr || !pr.code) throw new Error('This line has no printer planned — pick it with "edit plan" first.');
    if (await inCutToSize(t, x.key)) throw new Error('This line is in Cut to size — send it from there or take it back first.');
    const nowIso = new Date(d.now()).toISOString(), mark = { at: nowIso, by: email }, note = text(x.note);
    const metres = r2((x.metres || 0) > 0 ? x.metres : x.pcs * (Number(plan.fabric?.perPc) || 0)), qty = x.print?.kind === 'sku' ? x.pcs : metres;
    if (!(qty > 0)) throw new Error('Type the metres of cloth: the plan has no cloth per piece.');
    const no = await claimChallan(t, x.test === true, today, x.reservedNo, n => ({
      no: n, date: x.date, orderNo: x.orderNo, orders: [x.orderNo], vendor: { code: pr.code, name: pr.name }, ...mark, recordOnly: true, deduct: !!x.deduct,
      note: `Given earlier without a challan — record only. ${nf(x.pcs)} pcs made already${note ? ' · ' + note : ''}`,
      lines: [{ key: x.key, sku: text(x.sku).toUpperCase(), item: x.item ?? '', print: x.print ?? null, extras: [], fabric: plan.fabric?.name || '', pcs: x.pcs, metres }],
      receipts: { r0: { date: x.date, ...mark, items: { [x.key]: qty }, note: 'made already — the cloth was given earlier' } },
      closed: { ...mark, why: 'given earlier, already made — record only' }, requestKey: key,
    }));
    return { ok: true as const, no };
  }, email);
}
