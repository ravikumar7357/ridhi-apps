/* ACTION · ASK FOR A CHANGE OF PRINTER, OR REFUSE ONE (25 Dec). The page: flow-challan.js, flowShAsk and flowPrnRefuse, on the Send to
 * printer card. The request lies on the line, pt_flowDemand/<line>/printerMove. The printer it is with now and its fabric come from the plan as
 * it is now, not from the card. As on the card (flowShStuck), a line that is not printed, is in Cut to size, or has cloth with its present
 * printer cannot be asked for. STILL ONLY ON THE PAGE: that the new printer is in the vendor list.
 *
 * APPROVING IS NOT HERE: it moves the plan, its print order and the printer's Vendor Order (flowChangePrinterSave), which no server action does.
 * Rights: asking = Demand (fldem), as the card itself needs; refusing = "Approve a change of printer" (flprn). */

import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import { may } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';
import { movedOf, sentOf } from './receive-challan.ts';
import { KEY_OK, STALE_MS, badRequest, inCutToSize, isPrinted, lineKey, text } from './challan-kit.ts';

export type PrinterMoveInput = { requestId: string; key: string } & (
  | { op: 'ask'; orderNo: string; sku: string; to: { code: string; name?: string }; pcs: number; metres: number; printerOnly?: boolean }
  | { op: 'refuse'; why?: string });

export function checkPrinterMove(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (x.op !== 'ask' && x.op !== 'refuse') return 'Ask for a change of printer, or refuse one?';
  if (typeof x.key !== 'string' || !KEY_OK.test(x.key)) return 'Which order line?';
  if (x.op === 'refuse') return text(x.why).length > 5000 ? 'The reason is too long.' : '';
  if (!text(x.orderNo) || !text(x.sku) || lineKey(x.orderNo, x.sku) !== x.key) return 'Which order line? Refresh the page and try again.';
  if (!x.to || !text(x.to.code)) return 'Which printer should it go to?';
  if ([x.pcs, x.metres].some((v: unknown) => !(typeof v === 'number' && Number.isFinite(v) && v >= 0))) return 'Pieces and metres must be numbers, 0 or more.';
  return x.pcs > 0 || x.metres > 0 ? '' : 'Nothing is asked for (0 pieces and 0 metres).';
}

export async function printerMove(email: string, x: PrinterMoveInput, d: GdDeps): Promise<{ ok: true; key: string; status: string; repeat?: boolean }> {
  const bad = checkPrinterMove(x); if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (x.op === 'ask' && !may(p, 'fldem')) throw new Error('Asking for a change of printer is for those who have Demand. Ask an admin to switch it on for your account.');
  if (x.op === 'refuse' && !may(p, 'flprn')) throw new Error('Only Ravi, or someone with the right "Approve a change of printer", can refuse this.');
  const path = `pt_flowDemand/${x.key}/printerMove`, key = requestKey(email, 'challan-printer-move', x.requestId);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('printer-move|' + x.key);
    const req = await t.get(path), nowMs = d.now(), nowIso = new Date(nowMs).toISOString();
    if (req && (req.requestKey === key || req.askedKey === key)) return { ok: true as const, key: x.key, status: String(req.status), repeat: true };
    // somebody pressed Approve a moment ago; left like that for ten minutes, it waits again
    const deciding = !!req && req.status === 'approving' && !(nowMs - Date.parse(req.claimAt || 0) > STALE_MS);
    let next: object;
    if (x.op === 'ask') {
      if (req && req.status === 'waiting') throw new Error(`${x.sku} already waits for approval.`);
      if (deciding) throw new Error(`${x.sku}: a change of its printer is being approved right now.`);
      const plan = await t.get('pt_ppc/' + x.key);
      if (!plan || typeof plan !== 'object') throw new Error('This line is not planned any more — press Refresh.');
      const from = { code: String(plan.printer?.code || ''), name: plan.printer?.name || '' }, to = { code: text(x.to.code), name: text(x.to.name) || text(x.to.code) };
      if (from.code === to.code) throw new Error(`${x.sku} is already with ${to.name}.`);
      if (!isPrinted(plan)) throw new Error('This line is not printed — it has no printer to change.');
      if (await inCutToSize(t, x.key)) throw new Error('This line is in Cut to size — finish it there or take it back first.');
      const out = valuesOf(await t.get('pt_flowChallans')).find(c => !c.cancelled && valuesOf(c.lines).some(l => l.key === x.key && !l.ruffleOnly && !movedOf(c, l) && sentOf(l) > 0));
      if (out) throw new Error(`Part of its cloth already went to ${out.vendor?.name || from.name || 'its printer'} (${out.no}) — change the printer from PPC.`);
      next = { status: 'waiting', to, from, fabric: plan.fabric?.name || '', pcs: x.pcs, metres: x.metres, orderNo: x.orderNo, sku: text(x.sku).toUpperCase(), by: email, at: nowIso,
        ...(x.printerOnly ? { printerOnly: true } : {}), requestKey: key };
    } else {
      if (!req || deciding || (req.status !== 'waiting' && req.status !== 'approving')) throw new Error('That request is not waiting any more — press Refresh.');
      next = { ...req, status: 'refused', decidedBy: email, decidedAt: nowIso, why: text(x.why), requestKey: key,
        ...(req.requestKey ? { askedKey: req.requestKey } : {}) };   // the asking request, sent again late, must not ask anew
    }
    if (await t.cas(path, req, next) === CHANGED) throw new Error('Somebody else has just decided this — press Refresh.');
    return { ok: true as const, key: x.key, status: x.op === 'ask' ? 'waiting' : 'refused' };
  }, email);
}
