/* ACTION · CUT PIECES ON THE GREIGE DESK (25 Dec) — the desk's stock side of the cutting list and of cut pieces going to a printer.
 *
 *   ISSUE    a cutting list was made (flow-cutpiece.js): its cloth leaves RFD on shelf at once, oldest lot first, one ledger row per line and lot
 *            (page: gdCutIssue). A line with no printing is marked "fabric ready" in the same write. Never more than the lots hold.
 *   RETURN   a line taken back before it was cut (or its test order deleted): its rows go, and `back.was` is the fabric-ready mark it had before
 *            (page: gdCutReturn).
 *   SENT     cut-to-size pieces went to a printer on a challan: one CUT_TO_PRINTER row per lot, oldest cut first (page: ctsSendWrite, after the
 *            challan is saved). It moves pieces only, never metres of cloth.
 *
 * WHAT IS ON THE SHELF, as the page counts it (invLotsLeft): each lot's RFD, less what left on the flow's RFD challans since the desk counted the
 * fabric. A challan names a fabric, not a lot, so its metres come off the oldest lots first.
 *
 * WHO: those with Demand → RFD (fldem), as every door of the page asks (flowShelfChallanOpen, flowCpPress, ctsSendBlocked), also when it opens
 * from the desk. A RETURN without a list number is a deleted test order: anybody with a screen of the production flow (flowTestDelete).
 * SAFE TO REPEAT: a cutting list's number (`no`) and a challan's number each take their cloth once. The same request again writes nothing,
 * and a RETURN come late leaves alone what the line was given since.
 *
 * WHAT STAYS WITH THE CALLER: the line's own record (pt_flowDemand/<line>/cutPc) is claimed before ISSUE and removed before RETURN, and the
 * challan is saved before SENT, each by its own write; without it each is refused. Metres per line come from the plan; the server checks
 * them only against the shelf. */

import { txKit, requestKey } from './tx-kit.ts';
import { s, num, r2, todayIndia, fabCounts, fabQty, fabLots, fabRfdOfGreige, ctsMetres } from '../greige-rules.ts';
import type { Row } from '../greige-rules.ts';
import { rfdChallanOut } from '../rules-biz/rfd-cover.ts';
import { GD_NODE, GD_NO_DESK, may, rowsOf, listOf } from './greige-po.ts';
import type { GdDeps } from './greige-po.ts';

const FLOW_DEMAND = 'pt_flowDemand', FLOW_CHALLANS = 'pt_flowChallans';
const FLOW_TABS = ['flppc', 'fldem', 'flacc', 'flchl', 'flcut', 'flraw', 'flwip'];      // the flow's screens (page: FLOW_BUCKETS)

export interface CutLineIn { key: string; orderNo?: string; sku?: string; pcs: number; metres: number; noPrint?: boolean }
export type CutPiecesInput =
  | { op: 'issue'; requestId: string; fabric: string; no: string; lines: CutLineIn[] }
  | { op: 'return'; requestId: string; no?: string; key: string; back?: { was?: unknown } | null }
  | { op: 'sent'; requestId: string; fabric: string; challan: string; w: number; l: number; pcs: number; party: string };

const keyOk = (v: unknown) => typeof v === 'string' && !!v && v.length <= 200 && !/[.#$\[\]\/]/.test(v);
const noOk = (v: unknown) => typeof v === 'string' && /^[\w.-]{2,100}$/.test(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const up = (v: unknown) => s(v).toUpperCase();
const ctsN = (n: number) => r2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const sizeKey = (z: any) => ctsN(num(z && z.w)) + '×' + ctsN(num(z && z.l));

export function checkCutPiecesInput(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (!['issue', 'return', 'sent'].includes(x.op)) return 'Pick what to do.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.op === 'return') {
    if (!keyOk(x.key)) return 'Which line?';
    if (s(x.no) && !noOk(x.no)) return 'Which cutting list?';
    if (x.back != null && (typeof x.back !== 'object' || (x.back.was != null && (typeof x.back.was !== 'object' || Array.isArray(x.back.was) || JSON.stringify(x.back.was).length > 5000)))) return 'The mark to put back is not valid.';
    return '';
  }
  if (!s(x.fabric) || s(x.fabric).length > 100) return 'Which fabric?';
  if (x.op === 'sent') {
    if (!s(x.challan) || s(x.challan).length > 80) return 'Which challan?';
    if (!s(x.party) || s(x.party).length > 200) return 'Which printer?';
    if (!isNum(x.w) || !isNum(x.l) || !(x.w > 0) || !(x.l > 0) || x.w > 1000 || x.l > 100000) return 'Which size?';
    return isNum(x.pcs) && x.pcs > 0 && x.pcs <= 1e7 && Number.isInteger(x.pcs) ? '' : 'Pieces are whole numbers, at least 1.';
  }
  if (!noOk(x.no)) return 'Which cutting list?';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'Tick at least one cut-pieces line.';
  if (x.lines.length > 300) return 'Too many products on one cutting list.';
  const seen = new Set<string>();
  for (const l of x.lines) {
    if (!l || !keyOk(l.key) || seen.has(l.key)) return 'A product line is not valid.';
    seen.add(l.key);
    if (!isNum(l.metres) || !(l.metres > 0) || l.metres > 9_999_999.99 || !isNum(l.pcs) || !(l.pcs > 0) || l.pcs > 1e7 || s(l.orderNo).length > 100 || s(l.sku).length > 100) return 'A product line is not valid.';
  }
  return '';
}

/** The day the desk counted an RFD fabric: the newest opening stock of it, ISO; '' = never counted (page: gdRfdOpened). */
export function rfdOpenedDay(fab: Row[], fabric: string): string {
  let d = '';
  for (const r of fab) {
    if (r.txnType !== 'OPENING_RFD' || up(r.fabricType) !== up(fabric)) continue;
    let x = String(r.date || ''); const m = x.match(/^(\d{2})-(\d{2})-(\d{4})/); if (m) x = `${m[3]}-${m[2]}-${m[1]}`;
    x = x.slice(0, 10); if (x > d) d = x;
  }
  return d;
}
/** The lots of one RFD fabric that still hold cloth, oldest on the shelf first, once `out` metres of challans came off the oldest (page: gdCutLots). */
export function shelfLots(fab: Row[], mst: Row[], fabric: string, out: number): { lot: string; left: number }[] {
  const F = up(fabric), left: Record<string, number> = {};
  let due = Math.max(0, out);
  fabLots(fab).filter(g => up(fabRfdOfGreige(mst, g.fabricType) || g.rfdFabric || g.fabricType) === F && g.rfdLeft > 0.05)
    .map(g => ({ g, d: String(fab.filter(r => r.lot === g.lot && r.txnType === 'RECEIVE_RFD').map(r => r.date).sort().pop() || g.date || '') }))
    .sort((a, b) => a.d.localeCompare(b.d) || a.g.lot.localeCompare(b.g.lot))
    .forEach(({ g }) => { const take = Math.min(due, g.rfdLeft); due -= take; left[g.lot] = r2(g.rfdLeft - take); });
  return Object.keys(left).filter(lot => left[lot]! > 0.005).map(lot => ({ lot, left: left[lot]! }));
}
/** The approved cuts of one size with pieces not yet sent, lot by lot, oldest cut first (page: ctsLotsLeft). */
export function cutLotsLeft(fab: Row[], mst: Row[], fabric: string, key: string): { lot: string; left: number }[] {
  const F = up(fabric), mine = (r: Row) => up(fabRfdOfGreige(mst, r.fabricType) || r.fabricType) === F && fabCounts(r) && sizeKey(r.size) === key;
  const left = new Map<string, number>();
  fab.filter(r => r.cutToSize === true && (r.txnType === 'ISSUE_TO_CUTTING' || r.txnType === 'OPENING_CUT') && mine(r))
    .sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(r => left.set(r.lot, (left.get(r.lot) || 0) + num(r.pcs)));
  fab.filter(r => r.txnType === 'CUT_TO_PRINTER' && mine(r) && left.has(r.lot)).forEach(r => left.set(r.lot, left.get(r.lot)! - num(r.pcs)));
  return [...left].map(([lot, n]) => ({ lot, left: n })).filter(x => x.left > 0);
}

export async function greigeCutPieces(email: string, x: CutPiecesInput, d: GdDeps): Promise<any> {
  const bad = checkCutPiecesInput(x);
  if (bad) throw new Error(bad);
  const p = await d.perms(email);
  if (x.op === 'return' && !s(x.no)) { if (!FLOW_TABS.some(k => may(p, k))) throw new Error('Deleting a test order is for those who have the production flow.'); }
  else if (!may(p, 'fldem')) throw new Error(x.op === 'sent' ? 'Making an RFD challan needs Demand → RFD access.' : 'Cut to size needs Demand → RFD access.');
  const nowMs = d.now(), nowIso = new Date(nowMs).toISOString(), today = todayIndia(nowMs);
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('greige-desk');
    const put = (path: string, v: unknown) => ({ k: 'put', p: path, v, t: nowIso });
    const co = await t.get(`${GD_NODE}/co`);
    if (!co || typeof co !== 'object') throw new Error(GD_NO_DESK);
    const fab = rowsOf(await t.get(`${GD_NODE}/fab`));

    // ---------- RETURN: the line's cloth back on the shelf ----------
    if (x.op === 'return') {
      const no = s(x.no), gone = fab.filter(r => r.cutNo && r.lineKey === x.key && (!no || r.cutNo === no));
      const got = await t.get(`${FLOW_DEMAND}/${x.key}`), dem = got && typeof got === 'object' ? got : {};
      /* the page takes the line off the list first: a line still on it may be cut already, and its cloth would be given out twice */
      if (dem.cutPc && (!no || dem.cutPc.no === no)) throw new Error('This line is still on its cutting list, so its cloth stays off the shelf. Press Refresh.');
      const changes: object[] = gone.map(r => put(`${GD_NODE}/fab/${r.id}`, null));
      if (x.back) {
        const mark = dem.fabricReady || null, held = !!mark && !!mark.cutEntry && !gone.some(r => r.id === mark.cutEntry) && fab.some(r => r.id === mark.cutEntry);
        /* a late repeat must not take the mark of cloth the line was given since: other cutting rows, … */
        if (held) throw new Error('This line was given cloth again since. Nothing was changed.');
        /* … an RFD challan or a mark by hand (no cutEntry) stay as they are. A cutEntry left here is of a row that goes now, or that is gone already */
        if (mark ? !!mark.cutEntry : gone.length > 0) changes.push(put(`${FLOW_DEMAND}/${x.key}/fabricReady`, x.back.was ?? null));
      }
      await t.save(changes, 'server · cut pieces taken back');
      return { ok: true, op: 'return', removed: gone.length, metres: r2(gone.reduce((a, r) => a + fabQty(r), 0)) };
    }

    const mst = listOf(await t.get(`${GD_NODE}/mst`)), key = requestKey(email, 'greige-cut-pieces-' + x.op, x.requestId);

    // ---------- SENT: cut pieces gone to a printer ----------
    if (x.op === 'sent') {
      const no = s(x.challan), done = fab.filter(r => r.txnType === 'CUT_TO_PRINTER' && s(r.bill) === no);
      if (done.length) {
        if (done.every(r => String(r.id).startsWith(key + '-'))) return { ok: true, op: 'sent', repeat: true, rows: done.length };
        throw new Error(`The pieces of challan ${no} were already taken off.`);
      }
      const ch = keyOk(no) ? await t.get(`${FLOW_CHALLANS}/${no}`) : null;      // the page saves the challan first
      if (!ch || typeof ch !== 'object' || ch.cancelled) throw new Error(`There is no challan ${no}, so no cut pieces were taken off.`);
      const z = { w: x.w, l: x.l };
      let need = x.pcs;
      const rows: Row[] = [];
      for (const L of cutLotsLeft(fab, mst, x.fabric, sizeKey(z))) {
        if (need <= 0) break;
        const n = Math.min(need, L.left); need -= n;
        rows.push({ id: `${key}-${rows.length + 1}`, date: today, lot: L.lot, fabricType: x.fabric, txnType: 'CUT_TO_PRINTER', qty: ctsMetres(n, z.l), size: z, pcs: n,
          party: s(x.party), bill: no, orderNo: '', done: false, at: nowIso, by: email });
      }
      if (need > 0) throw new Error(`Only ${x.pcs - need} cut piece(s) of ${sizeKey(z)} are left, less than the ${x.pcs} on the challan.`);
      await t.save(rows.map(r => put(`${GD_NODE}/fab/${r.id}`, r)), 'server · cut pieces sent to printer');
      return { ok: true, op: 'sent', rows: rows.length, pcs: x.pcs };
    }

    // ---------- ISSUE: the cloth of a cutting list ----------
    const held = fab.filter(r => r.cutNo === x.no);
    if (held.length) {
      if (held.every(r => String(r.id).startsWith(key + '-'))) return { ok: true, op: 'issue', repeat: true, no: x.no, rows: held.length };
      throw new Error('This cutting list already has its cloth.');
    }
    for (const l of x.lines) {
      const dem = await t.get(`${FLOW_DEMAND}/${l.key}`), rec = dem && typeof dem === 'object' ? dem : {}, name = s(l.sku) || l.key;
      if (!rec.cutPc || rec.cutPc.no !== x.no) throw new Error(`${name} is not on this cutting list any more. Press Refresh.`);
      if (l.noPrint && rec.fabricReady && (rec.fabricReady.challan || rec.fabricReady.cutEntry)) throw new Error(`${name} already has its cloth.`);
    }
    const opened = rfdOpenedDay(fab, x.fabric);
    const out = opened ? Math.max(0, rfdChallanOut(x.fabric, opened, await t.get(FLOW_CHALLANS))) : 0;   // never counted here: the flow counts it elsewhere, as on the page
    const lots = shelfLots(fab, mst, x.fabric, out), have = r2(lots.reduce((a, L) => a + L.left, 0)), want = x.lines.reduce((a, l) => a + l.metres, 0);
    if (want > have + 0.005) throw new Error(`The Greige Desk lots of ${x.fabric} hold ${ctsN(have)} m of RFD, less than the ${ctsN(want)} m ticked. Tick fewer products.`);
    const rows: Row[] = [], changes: object[] = [];
    for (const l of x.lines) {
      let need = l.metres, first: Row | null = null;
      for (const L of lots) {
        const take = r2(Math.min(need, L.left)); if (!(take > 0)) continue;
        need = r2(need - take); L.left = r2(L.left - take);
        const row: Row = { id: `${key}-${rows.length + 1}`, date: today, lot: L.lot, fabricType: x.fabric, txnType: 'ISSUE_TO_CUTTING', qty: take, party: 'Cutting', bill: '',
          orderNo: s(l.orderNo), done: false, by: email, cutNo: x.no, lineKey: l.key, remark: `Cut pieces ${s(l.sku)} · ${l.pcs} pcs` };
        rows.push(row); first = first || row;
      }
      if (l.noPrint && first) changes.push(put(`${FLOW_DEMAND}/${l.key}/fabricReady`,
        { at: nowIso, by: email, what: x.fabric, metres: l.metres, note: 'Sent to cutting · ' + first.lot, lot: first.lot, cutEntry: first.id }));
    }
    await t.save(rows.map(r => put(`${GD_NODE}/fab/${r.id}`, r) as object).concat(changes), 'server · cloth for a cutting list');
    return { ok: true, op: 'issue', no: x.no, rows: rows.length, metres: r2(rows.reduce((a, r) => a + r.qty, 0)) };
  }, email);
}
