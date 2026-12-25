/* ACTION · SETTLE CLOTH STANDING WITH A PRINTER (25 Dec). The page: flow-receive.js, flowStandBack and flowStandUse.
 *
 * Cloth given on a challan against a line that was then moved to another printer still lies with the first one. An admin settles it, all or
 * in parts: op "back" = it came back to the store (as RFD, or printed); op "use" = it is used for another order line of the same printer and
 * fabric, on a new challan, and nothing leaves the store.
 *
 * The page writes the new challan first and the settlement after it; a failure between the two leaves the cloth given twice. Here the
 * challan, the line's mark and the settlement are written together, and what still stands is worked out from the challan as it is now, one
 * settlement at a time.
 *
 * STILL ONLY ON THE PAGE, so "use" must not become the save before it is here: "at most what the line still needs" (flowFabOwed), which
 * needs the registers of that line. For pieces, the metres (its share of the line's cloth) come with the request for the same reason.
 * Right: admins only. */

import { txKit, requestKey, valuesOf } from './tx-kit.ts';
import type { GdDeps } from './greige-po.ts';
import { movedOf, sentOf, unitOf } from './receive-challan.ts';
import { NO_OK, KEY_OK, badRequest, badReserved, claimChallan, inCutToSize, indiaToday, isPrinted, lineKey, qtyText, r2, sameText, text } from './challan-kit.ts';

export type StandingInput = { requestId: string; no: string; key: string; qty: number; note?: string } & (
  | { op: 'back'; as: 'rfd' | 'printed' }
  | { op: 'use'; toKey: string; orderNo: string; sku: string; item?: string; print?: any;
      pcs?: number;               // the new line's pieces, when the cloth is counted in metres
      metres?: number;            // the cloth of those pieces, when it is counted in pieces
      reservedNo?: string });

export function checkStanding(x: any, today: string): string {
  const bad = badRequest(x); if (bad) return bad;
  if (x.op !== 'back' && x.op !== 'use') return 'Back to the store, or used for another order?';
  if (!NO_OK.test(String(x.no || ''))) return 'Which challan? The number looks wrong.';
  if (typeof x.key !== 'string' || !KEY_OK.test(x.key)) return 'Which line of the challan?';
  if (typeof x.qty !== 'number' || !Number.isFinite(x.qty) || !(r2(x.qty) > 0)) return 'Type how much.';
  if (text(x.note).length > 5000) return 'The note is too long.';
  if (x.op === 'back') return x.as === 'rfd' || x.as === 'printed' ? '' : 'Did it come back unprinted or printed?';
  if (typeof x.toKey !== 'string' || !KEY_OK.test(x.toKey) || !text(x.orderNo) || !text(x.sku) || lineKey(x.orderNo, x.sku) !== x.toKey) return 'Pick the order line it goes to.';
  if ([x.pcs, x.metres].some((v: unknown) => v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= 0))) return 'Pieces and metres must be numbers, 0 or more.';
  if (x.print != null && typeof x.print !== 'object') return 'How it is printed is wrong.';
  return badReserved(x.reservedNo, false, today) ? 'The challan number looks wrong.' : '';
}

/** What of a moved line still stands with its first printer (one row of the page's flowStanding), or null. Pure. */
export function standingOf(c: any, key: string): { line: any; moved: any; left: number; unit: 'pcs' | 'm'; clothPer: number; fabric: string } | null {
  if (!c || typeof c !== 'object' || c.cancelled || !c.moved) return null;
  const line = (Array.isArray(c.lines) ? c.lines : []).find((l: any) => l && l.key === key && movedOf(c, l));
  if (!line) return null;
  const moved = c.moved[key], total = +moved.metres || sentOf(line);
  const settled = r2(valuesOf(moved.settles).reduce((a: number, s: any) => a + (+s.qty || 0), 0)), left = r2(Math.max(0, total - settled));
  return left > 0 ? { line, moved, left, unit: moved.unit || unitOf(line), clothPer: total > 0 ? (+line.metres || 0) / total : 0, fabric: line.fabric || moved.fabric || '' } : null;
}

export async function settleStanding(email: string, x: StandingInput, d: GdDeps): Promise<{ ok: true; op: string; settle: string; challan: string | null; repeat?: boolean }> {
  const today = indiaToday(d.now()), bad = checkStanding(x, today); if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (!p || p.vendor || p.admin !== true) throw new Error('Only an admin can settle standing cloth.');
  const key = requestKey(email, 'challan-standing', x.requestId), id = 's' + key, path = `pt_flowChallans/${x.no}/moved/${x.key}/settles/${id}`;
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('challan|' + x.no);                             // two settlements at once: the second sees what the first left
    const c = await t.get('pt_flowChallans/' + x.no), had = c?.moved?.[x.key]?.settles?.[id];
    if (had) return { ok: true as const, op: x.op, settle: id, challan: had.toNo || null, repeat: true };
    const st = standingOf(c, x.key);
    if (!st) throw new Error('That standing cloth is not here any more — press Refresh.');
    const q = r2(x.qty), nowIso = new Date(d.now()).toISOString(), mark = { at: nowIso, by: email }, note = text(x.note);
    if (q > st.left + 1e-9) throw new Error(`Only ${qtyText(st.left, st.unit)} is still standing.`);
    if (st.unit === 'pcs' && q !== Math.round(q)) throw new Error('Pieces are whole.');
    if (x.op === 'back') {
      const metres = r2(st.unit === 'pcs' ? q * st.clothPer : q);
      await t.save([{ k: 'put', p: path, t: nowIso, v: { ...mark, how: 'store', as: x.as, qty: q, metres, note } }], 'server · standing cloth back to store');
      return { ok: true as const, op: x.op, settle: id, challan: null };
    }

    const plan = await t.get('pt_ppc/' + x.toKey), vendor = { code: c.vendor?.code || '', name: c.vendor?.name || '' };
    if (!plan || typeof plan !== 'object' || !isPrinted(plan)) throw new Error('Pick the order line it goes to: this one is not planned for printing.');
    if (String(plan.printer?.code || '') !== String(vendor.code)) throw new Error(`That line is not planned to ${vendor.name || vendor.code}.`);
    if (!sameText(plan.fabric?.name, st.fabric)) throw new Error(`That line is not for ${st.fabric}.`);
    if ((x.print?.kind === 'sku' ? 'pcs' : 'm') !== st.unit) throw new Error('That line counts its cloth in another unit.');
    if (st.unit === 'pcs' && x.metres === undefined) throw new Error('How many metres of cloth are these pieces? Refresh the page and try again.');   // never a silent 0 m
    if (await inCutToSize(t, x.toKey)) throw new Error('That line is in Cut to size — send it from there or take it back first.');
    const metres = r2(st.unit === 'pcs' ? x.metres : q), pcs = st.unit === 'pcs' ? q : x.pcs || 0;
    const from = `${x.no}, ${st.moved.orderNo || x.key.split('__')[0]} · ${st.line.sku}`, fabric = plan.fabric?.name || st.fabric;
    const no = await claimChallan(t, false, today, x.reservedNo, n => ({
      no: n, date: today, orderNo: x.orderNo, orders: [x.orderNo], vendor, ...mark, standing: { from: x.no, key: x.key, sku: st.line.sku },
      note: `From cloth standing with ${vendor.name} (${from})${note ? ' — ' + note : ''}`,
      lines: [{ key: x.toKey, sku: text(x.sku).toUpperCase(), item: x.item ?? '', print: x.print ?? null, extras: [], fabric, pcs, metres }], requestKey: key,
    }));
    await t.save([
      { k: 'patch', p: `pt_flowDemand/${x.toKey}/fabricReady`, t: nowIso, v: { ...mark, what: fabric, metres, note: `Challan ${no} — standing cloth with ${vendor.name}`, challan: no, vendor: vendor.name } },
      { k: 'put', p: path, t: nowIso, v: { ...mark, how: 'order', qty: q, metres, toNo: no, toKey: x.toKey, toOrder: x.orderNo, note } },
    ], 'server · standing cloth used for another order');
    return { ok: true as const, op: x.op, settle: id, challan: no };
  }, email);
}
