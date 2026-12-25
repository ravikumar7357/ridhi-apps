/* THE SHARED PARTS OF THE SMALLER CHALLAN ACTIONS (25 Dec): challan-record-earlier, challan-close-short, challan-date-decide,
 * challan-standing, challan-printer-move. Each of them does what one button of the page's flow screens does (flow-receive.js, flow-challan.js),
 * in one transaction, with the rights read fresh. Those buttons were single writes, or two writes with a gap between them, on the page's own
 * copy of the challan, which can be minutes old. */

import { challanNo } from './rfd-challan.ts';
import { CHANGED } from './tx-kit.ts';
import type { Tx } from './tx-kit.ts';

export const NO_OK = /^T?RFD-\d{6}-\d{3,}$/;
export const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const KEY_OK = /^[^/\s][^/]{0,199}$/;                       // one path segment: no slash, not empty
export const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
export const nf = (n: unknown) => Number(n).toLocaleString('en-US');   // the page's nf (core/setup.js)
export const text = (v: unknown) => String(v ?? '').trim();
export const qtyText = (q: unknown, u: string) => nf(r2(q)) + (u === 'pcs' ? ' pcs' : ' m');
export const indiaToday = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
const uc = (v: unknown) => text(v).toUpperCase();
export const sameText = (a: unknown, b: unknown) => uc(a) === uc(b);
/** A line's key from its order and SKU (the page's flowKey). */
export const lineKey = (orderNo: unknown, sku: unknown) => (uc(orderNo) + '__' + uc(sku)).replace(/[.#$[\]/]/g, '_');
/** A plan's route, and whether a printer prints for it (the page's flowRouteOf, flowPrinted). */
export const isPrinted = (plan: any): boolean => { const r = plan?.route || (plan?.print?.need === false ? 'stitch' : 'inhouse'); return r === 'inhouse' || r === 'emb'; };

export const badRequest = (x: any): string => (!x || typeof x !== 'object' ? 'Nothing was sent.'
  : typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100 ? 'The request has no id (requestId). Refresh the page and try again.' : '');
export const badReserved = (no: unknown, test: boolean, today: string): boolean =>
  no !== undefined && !(new RegExp(`^${test ? 'TRFD' : 'RFD'}-${today.slice(0, 7).replace('-', '')}-\\d{3,}$`)).test(String(no));

/** A change of printer left half-approved this long waits again (the page's FLOW_PRN_STALE_MS). */
export const STALE_MS = 600_000;

/** Is the line's cloth already off the shelf for Cut to size (the page's flowCpActive)? Then only its own Send to printer may send it.
 *  Not here: a line with no printing whose pieces are on Cutting Data. Such a line has no printer, so no challan is made for it anyway. */
export async function inCutToSize(t: Tx, key: string): Promise<boolean> {
  const rec = await t.get(`pt_flowDemand/${key}/cutPc`);
  if (!rec || typeof rec !== 'object' || (rec.noPrint && rec.status === 'cut')) return false;
  if (rec.status === 'sent') { const c = rec.challan ? await t.get('pt_flowChallans/' + rec.challan) : null; return !!(c && c.cancelled); }
  if (rec.status !== 'sending') return true;
  // being sent: gone from the list once its challan is there
  const all = Object.values((await t.get('pt_flowChallans')) || {}) as any[];
  return !all.some(c => c && !c.cancelled && (c.fromCut === rec.no || (c.fromCutNos || []).includes(rec.no)) && String(c.at || '') >= String(rec.sendingAt || '') && (c.lines || []).some((l: any) => l && l.key === key));
}

/** Writes a new challan only where no challan of its number is: under the page's own number (used as it is, or refused), else the next free
 *  one from the counter. Returns the number. Every read of the action comes before this. */
export async function claimChallan(t: Tx, test: boolean, today: string, reserved: string | undefined, make: (no: string) => object): Promise<string> {
  for (let tries = 0; tries < 5; tries++) {
    let no = reserved || '';
    if (!no) {
      const n = await t.nextNo(test ? 'TRFD' : 'RFD', today.slice(0, 7).replace('-', ''));
      if (!(n >= 1)) throw new Error('Could not get a challan number. Try again.');
      no = challanNo(test, today, n);
    }
    if (await t.cas('pt_flowChallans/' + no, null, make(no)) !== CHANGED) return no;
    if (reserved) throw new Error(`Challan number ${no} was taken at the same moment — press the button again.`);
  }
  throw new Error('Could not get a free challan number. Try again.');
}
