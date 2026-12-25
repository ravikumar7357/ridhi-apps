/* ACTION · PPC PLAN — save the production plan for PO lines: printer / fabric / route / dates (3 Dec).
 *
 * Today (Replenish-App/src/app/flow/flow-ppc.js, flowPpcOpen -> onSave) the page saves in up to THREE separate writes:
 *   1. each NEW print order number is claimed one by one (pt_flowPrintOrders/<PRN-...>, compare-and-set on null)
 *   2. one multi-path patch: pt_ppc/<line>, accessory reservations, re-plan side clears, print-order items
 *   3. the master BOM (only blank fields), as a second patch
 * If 2 fails after 1, the claimed print orders are left behind with no plan. The plan itself has no compare-and-set: the
 * last person to press Save wins, even over a plan somebody else raised a minute ago.
 *
 * Here, in ONE database transaction, as the signed-in person:
 *   1. every line's plan is read FRESH; if it is not the one the page showed (expectAt = the plan's "at" the page saw),
 *      nothing is saved and the person is told somebody else changed it
 *   2. the page's checks are run again in the same order with the same plain words (planPpcLine, pure)
 *   3. the plan record is built in EXACTLY the shape the page writes (fabric.metres, how, fromPrinted, changes, lotAt ...)
 *   4. re-plan side (old reservation / fabric-ready cleared when the plan changed under them) is worked out from FRESH data
 *   5. accessory reservations go in only where none exists now (compare-and-set on null — no more 'acc' rev counter)
 *   6. print orders: new ones take the number the page worked out (reservedNo), or without one the counter's (core.next_no PRN /
 *      TPRN); existing ones are read fresh
 *   7. master BOM blank fields, if the person has the Master Database right, in the same transaction
 * Every write is compare-and-set; any 'changed' or any refusal undoes everything. A repeat of the same request writes
 * nothing twice: door.ts remembers the requestId, and a line whose saved plan already equals this one, and is not the one the
 * page showed, is skipped.
 *
 * 24 Dec, beside the page (it is right, the factory runs it): saving a plan again unchanged saves it again with a new time; the
 * page's own "ruffle not printed" mark is taken; master data is matched as the page does (0.005 m, a master row with no cloth
 * per piece, an outsourced line); a plan from before routes counts as Cutting when it was not printed; a reservation that is let
 * go and made anew is one write.
 *
 * Still on the page (it needs the whole order book, the vendor list, printed-stock coverage and the shelf): the
 * suggestion, which lines print (prints.body / prints.ruffle, from flowPrintWhat + cover), needDir, whether the fabric
 * or ruffle is on a challan (locked / ruffleLocked), the shelf check for reservations, the print-order items, and the
 * lines of the Vendor Orders (they need the master data, the catalogue and the printer's hold). Since 25 Dec the Vendor Orders are
 * placed and changed here too, from those lines, on fresh data (plan-papers.ts); a real print order sent without them is refused. */

import { txKit, requestKey, CHANGED } from './tx-kit.ts';
import { savePapers, checkPapers } from './plan-papers.ts';
import type { PrintOrderNew, PrintOrderEdit } from './plan-papers.ts';

export interface PpcCover { fab?: number; unit?: 'm' | 'pcs'; extra?: Record<string, number> }
export interface PpcLineIn {
  key: string;
  orderNo: string;
  sku: string;
  qty: number;
  plan: any;                                   // the plan p as the page built it (step 4 normalised)
  expectAt: string | null;                     // pt_ppc/<key>.at the page saw (null = no plan yet)
  cover?: PpcCover;
  prints?: { body?: boolean; ruffle?: boolean };
  needDir?: boolean;
  masterFabric?: { name: string; perPc: number } | null;
  locked?: boolean;                            // fabric of this line is on a challan
  ruffleLocked?: boolean;                      // <key>~ruffle is on a challan
  reserve?: Record<string, number>;            // accessory reservation the page found room for on the shelf
  bigOk?: boolean;                             // the person said Yes to "that is a lot of fabric"
}
export type PpcPrintOrderNew = PrintOrderNew;
export type PpcPrintOrderEdit = PrintOrderEdit;
export interface PpcMasterIn { path: string; fields: Record<string, unknown> }
export interface PpcPlanInput {
  requestId: string;
  test?: boolean;
  voNeeded?: boolean;
  lines: PpcLineIn[];
  printNew?: PpcPrintOrderNew[];
  printEdit?: PpcPrintOrderEdit[];
  master?: PpcMasterIn[];
}

const KEY_OK = /^[^/\s.#$[\]][^/.#$[\]]{0,199}$/;
const MASTER_OK = /^pt_(masterDB|customSkus)\/[^/.#$[\]]{1,200}$/;
const FIELD_OK = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ROUTES = new Set(['inhouse', 'emb', 'stitch', 'jobwork', 'outsource']);
const r2 = (n: number) => Math.round((+n || 0) * 100) / 100;
const UC = (s: unknown) => String(s ?? '').trim().toUpperCase();
/** The way a plan goes (the page's flowRouteOf): one from before routes was only printed or not. */
const routeOf = (r: any): string => r?.route || (r?.print?.need === false ? 'stitch' : 'inhouse');
const copy = <T>(v: T): T => (v == null ? v : JSON.parse(JSON.stringify(v)));
export const NO_PPC_RIGHT = 'Saving a PPC plan needs the Flow / PPC page. Ask an admin to give your account access to it.';

/** The line key exactly as the page makes it (flowKey). */
export function ppcKey(orderNo: string, sku: string): string {
  return (UC(orderNo) + '__' + UC(sku)).replace(/[.#$[\]/]/g, '_');
}

/** Plain-words reason the input cannot be used, or ''. */
export function checkPpcInput(x: any): string {
  if (!x || typeof x !== 'object') return 'Nothing was sent.';
  if (typeof x.requestId !== 'string' || x.requestId.length < 8 || x.requestId.length > 100) return 'The request has no id (requestId). Refresh the page and try again.';
  if (x.voNeeded) return 'This page does not send its Vendor Order lines yet — refresh the page, then save again.';   // a page from before 25 Dec
  if (!Array.isArray(x.lines) || x.lines.length > 200) return 'The lines sent are wrong.';
  if (!x.lines.length) return 'Tick at least one line to raise — or press Save as draft.';
  const seen = new Set<string>();
  for (const l of x.lines) {
    if (!l || typeof l !== 'object' || !l.plan || typeof l.plan !== 'object') return 'A line was sent with no plan.';
    if (!String(l.orderNo || '').trim() || !String(l.sku || '').trim()) return 'A line has no order number or SKU.';
    if (l.key !== ppcKey(l.orderNo, l.sku)) return `Line ${l.sku} does not match its order — refresh the page.`;
    if (seen.has(l.key)) return `${l.sku} is on the list twice.`;
    seen.add(l.key);
    if (!(Number(l.qty) > 0)) return `${l.sku}: the quantity is wrong.`;
    if (String(l.plan.note ?? '').length > 5000) return `${l.sku}: the note is too long.`;
    if (l.expectAt !== null && typeof l.expectAt !== 'string') return 'The page did not say which plan it showed — refresh the page.';
    if (l.reserve !== undefined && (!l.reserve || typeof l.reserve !== 'object' || Object.entries(l.reserve).some(([k, v]) => !KEY_OK.test(k) || !(Number(v) > 0)))) return `${l.sku}: the accessory reservation is wrong.`;
  }
  const papers = checkPapers(x); if (papers) return papers;
  for (const m of x.master || []) {
    if (!m || !MASTER_OK.test(String(m.path || '')) || !m.fields || typeof m.fields !== 'object') return 'The master data change is wrong.';
    if (Object.keys(m.fields).some(f => !FIELD_OK.test(f))) return 'The master data change has a wrong field name.';
  }
  return '';
}

/** ptNumErr (helpers.js:63), same words; the number has already been through (+v || 0) on the page. */
const numErr = (v: unknown, label: string, allowZero: boolean) => {
  const t = String(v ?? '').trim();
  if (!t) return allowZero ? '' : `${label}: type a number.`;
  const n = Number(t);
  if (!Number.isFinite(n)) return `${label}: "${t}" is not a number.`;
  if (n < 0) return `${label} cannot be below 0 — you typed ${t}.`;
  if (n === 0 && !allowZero) return `${label} must be more than 0.`;
  return '';
};
const BIG_M = 3000;   // PT_NUM_BIG.m (helpers.js:62)
const realDay = (t: string) => DAY.test(t) && new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) === t;

/** One line's plan record, or the plain reason it cannot be raised. Pure: works on what was read. */
export function planPpcLine(l: PpcLineIn, old: any, by: string, nowIso: string): { rec: any } | { error: string } {
  const p: any = copy(l.plan), sku = UC(l.sku);
  p.orderNo = l.orderNo; p.sku = sku; p.qty = +l.qty;
  p.route = String(p.route || 'inhouse');
  if (!ROUTES.has(p.route)) return { error: `${sku}: the route "${p.route}" is not known.` };
  p.fabric = p.fabric && typeof p.fabric === 'object' ? p.fabric : {};
  p.print = p.print && typeof p.print === 'object' ? p.print : {};
  p.dates = p.dates && typeof p.dates === 'object' ? p.dates : {};
  p.acc = Array.isArray(p.acc) ? p.acc : [];
  p.extra = Array.isArray(p.extra) ? p.extra : [];
  p.outVendor = String(p.outVendor || '').trim();
  p.note = String(p.note || '').trim();
  if (p.route !== 'emb') p.emb = null;
  const printed = !!p.print.need;
  p.printer = printed && p.printer && String(p.printer.code || '').trim()
    ? { code: String(p.printer.code), name: String(p.printer.name || p.printer.code), why: String(p.printer.why || '') } : null;
  // the page turns the choice "no printing" into the mark and empties the ruffle printer before it saves
  p.ruffleNoPrint = printed && (p.rufflePrinter?.code === 'NOPRINT' || (p.ruffleNoPrint === true && !p.rufflePrinter?.code));
  p.rufflePrinter = printed && !p.ruffleNoPrint && p.rufflePrinter && String(p.rufflePrinter.code || '').trim() && p.rufflePrinter.code !== p.printer?.code
    ? { code: String(p.rufflePrinter.code), name: String(p.rufflePrinter.name || p.rufflePrinter.code) } : null;

  // the page's number checks (lineHoldOn)
  const noCloth = p.route === 'outsource' || p.route === 'jobwork' || ((p.route === 'emb' || p.route === 'stitch') && !!p.fabric.noRfd);
  const e1 = numErr(p.fabric.perPc ?? 0, `${sku} · Metres / piece`, noCloth);
  if (e1) return { error: e1 };
  for (const a of p.acc) { const e = numErr(a?.qty ?? 0, `${sku} · accessory quantity`, true); if (e) return { error: e }; }

  // the page's checks, same order, same words
  const inHand = (p.route === 'emb' || p.route === 'stitch') && !!p.fabric.noRfd;
  const body = !!l.prints?.body, ruffle = !!l.prints?.ruffle;
  if (!inHand && body && l.needDir && !p.print.dir) return { error: `Which way is it printed? Pick the print direction for ${sku}.` };
  if (!inHand && (body || ruffle) && !p.printer?.code && !(!body && ruffle && p.rufflePrinter)) return { error: `Which printer? The print order goes to them now — pick it for ${sku}.` };
  if (p.route === 'outsource' && !p.outVendor) return { error: `Who makes it? Type the outsource vendor for ${sku}.` };
  if (p.route !== 'outsource' && !String(p.fabric.name || '').trim()) return { error: `Which fabric? Type it for ${sku} before raising the plan.` };
  if (!p.dates.ready) return { error: `When is it ready? Pick the Ready date for ${sku}.` };
  const label: Record<string, string> = { cut: 'Cut', qc: 'QC', ready: 'Ready' };
  for (const k of ['cut', 'qc', 'ready']) {
    const t = String(p.dates[k] ?? '').trim().slice(0, 10);
    if (t && !realDay(t)) return { error: `${sku} · ${label[k]} date: "${t}" is not a date.` };
  }
  // ptDateOrderErr (helpers.js:39): blank dates are skipped, the later step may not come before the earlier one
  const steps = [['Cut', p.dates.cut], ['QC', p.dates.qc], ['Ready', p.dates.ready]].filter(([, v]) => String(v || '').trim()) as [string, string][];
  for (let i = 1; i < steps.length; i++)
    if (steps[i][1] < steps[i - 1][1]) return { error: `${sku} · ${steps[i][0]} date ${steps[i][1]} is before the ${steps[i - 1][0]} date ${steps[i - 1][1]}.` };
  const metres = r2((+p.fabric.perPc || 0) * p.qty);
  if (!noCloth && metres > BIG_M && !l.bigOk) return { error: 'Not raised — change the metres a piece, then raise the plan.' };

  // the record, exactly as the page builds it
  const cover = l.cover || {};
  p.fabric.perPc = +p.fabric.perPc || 0;
  p.fabric.metres = metres;
  delete p.fabric.was;
  if (l.masterFabric && l.masterFabric.name) {
    // flowMasterDiff: an outsourced line is not compared, and a master row with no cloth per piece says nothing about it
    const mc = +l.masterFabric.perPc || 0;
    const differs = p.route !== 'outsource' && (UC(p.fabric.name) !== UC(l.masterFabric.name) || (mc > 0 && Math.abs(p.fabric.perPc - mc) > 0.005));
    p.fabric.how = differs ? 'typed by PPC' : 'master data';
  }
  p.fabric.fromPrinted = r2(cover.fab || 0);
  p.fabric.printedUnit = cover.unit === 'pcs' ? 'pcs' : 'm';
  p.extra = p.extra.map((e: any, j: number) => ({ ...e, fromPrinted: r2(cover.extra?.[j] || 0) }));
  if (p.route === 'outsource') { p.acc = []; p.fabric.metres = 0; }
  if (p.route === 'jobwork') { p.fabric.metres = 0; p.fabric.fromPrinted = 0; }
  if (p.route !== 'stitch' && p.route !== 'emb') delete p.fabric.noRfd;
  else if (p.fabric.noRfd) { p.fabric.fromPrinted = 0; p.fabric.noRfd = true; }
  if (p.route === 'emb' && p.fabric.noRfd) { p.printer = null; p.rufflePrinter = null; }

  const rec: any = { ...p, firstAt: old?.firstAt || old?.at || nowIso, at: nowIso, by, lotAt: old?.lotAt || old?.at || nowIso };
  delete rec.gaps;
  delete rec.changes;
  // the page works out "what changed" from p BEFORE the locked parts are copied back (flow-ppc.js:570 then :583)
  if (old) {
    const ch: Record<string, unknown> = {};
    const pair = (f: string, a: unknown, b: unknown) => { if (String(a || '') !== String(b || '')) ch[f] = [a || '', b || '']; };
    const pn = (x: any) => (x && typeof x === 'object' ? (x.name || x.code || '') : String(x || '')).trim();
    pair('ready', old.dates?.ready, p.dates?.ready);
    pair('route', routeOf(old), routeOf(p));
    pair('printer', pn(old.printer), pn(p.printer));
    pair('fabric', old.fabric?.name, p.fabric?.name);
    const was: any[] = Array.isArray(old.changes) ? old.changes : [];
    const all: any[] = Object.keys(ch).length ? was.concat([{ at: nowIso, by, ...ch }]).slice(-20) : was;
    if (all.length) rec.changes = all;
  }
  if (old && l.locked) {
    for (const k of ['fabric', 'route', 'printer', 'print']) rec[k] = copy(old[k]);
    rec.ruffleNoPrint = !!old.ruffleNoPrint;
    if (l.ruffleLocked) rec.rufflePrinter = copy(old.rufflePrinter || null);
  }
  return { rec };
}

const sameBody = (a: any, b: any) => {
  const strip = (r: any) => { const o = { ...(r || {}) }; delete o.at; delete o.firstAt; delete o.lotAt; delete o.changes; delete o.by; return JSON.stringify(o); };
  return strip(a) === strip(b);
};
// flowReplanSide (flow-edit.js:22): codes with qty > 0, sorted; outsource is not special there
const accSig = (r: any) => JSON.stringify((Array.isArray(r?.acc) ? r.acc : []).filter((a: any) => a && a.code && +a.qty > 0).map((a: any) => [UC(a.code), +a.qty]).sort());
const fabSig = (r: any) => JSON.stringify([UC(r?.fabric?.name), r2(r?.fabric?.metres || 0), routeOf(r)]);

export interface PpcDeps {
  /** one transaction as the signed-in person (PgDb.tx with asEmail) */
  tx: <T>(work: (sql: any) => Promise<T>, asEmail: string) => Promise<T>;
  /** The names are the page's own (core/auth.js, access-design.js): the PPC SECTION 'flppc' in tabs, and the RIGHT mdbEdit.
   *  (Until 5 Dec this read "ppc" and "masterDb", which are in nobody's record: any staff could plan, and no one but an admin
   *  could ever write the master fields.) */
  perms: (email: string) => Promise<{ admin?: boolean; vendor?: boolean; tabs?: string[]; mdbEdit?: boolean } | null>;
  now: () => number;
}

export async function savePpcPlan(email: string, x: PpcPlanInput, d: PpcDeps)
  : Promise<{ ok: true; saved: string[]; same: string[]; printOrders: string[]; vendorOrders: string[]; reserved: string[]; master: 'saved' | 'none' | 'no right' }> {
  const bad = checkPpcInput(x);
  if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor || !(pr.admin || (Array.isArray(pr.tabs) && pr.tabs.includes('flppc')))) throw new Error(NO_PPC_RIGHT);
  const now = d.now(), nowIso = new Date(now).toISOString();

  const rqKey = requestKey(email, 'ppc-plan', x.requestId);

  return d.tx(async sql => {
    const t = txKit(sql);
    const get = (p: string) => t.get(p);
    const cas = async (p: string, expect: unknown, next: unknown, what: string) => {
      if (await t.cas(p, expect ?? null, next) === CHANGED) throw new Error(`${what} was changed by someone else — nothing was saved. Press Refresh and try again.`);
    };
    await t.lock('ppc-plan|' + rqKey);                          // the same request twice at once: one waits for the other
    const saved: string[] = [], same: string[] = [], reserved: string[] = [], skip = new Set<string>();

    for (const l of x.lines) {
      const path = 'pt_ppc/' + l.key, old = await get(path);
      const out = planPpcLine(l, old, email, nowIso);
      if ('error' in out) throw new Error(out.error);
      // a repeat: my own plan, the same, and not the one the page showed. Shown and saved again unchanged, it is a new save, as on the page
      if (old && old.by === email && (old.at ?? null) !== l.expectAt && sameBody(old, out.rec)) { same.push(l.key); skip.add(l.key); continue; }
      if ((old?.at ?? null) !== l.expectAt) throw new Error(`The plan for ${UC(l.sku)} was changed by someone else — nothing was saved. Press Refresh and try again.`);
      await cas(path, old, out.rec, `The plan for ${UC(l.sku)}`);
      saved.push(l.key);

      // re-plan side, from fresh data
      const resPath = 'pt_accReserve/' + l.key;
      const res = await get(resPath), letGo = !!(old && res && accSig(old) !== accSig(out.rec));
      const hold = l.reserve && out.rec.route !== 'outsource' && (!res || letGo);
      if (hold || letGo) {                                     // one write: the old one let go and the new one made
        const items = Object.fromEntries(Object.entries(l.reserve || {}).map(([k, v]) => [k, +v]));
        await cas(resPath, res, hold ? { orderNo: l.orderNo, sku: UC(l.sku), items, at: nowIso, by: email, auto: true } : null, `The accessory reservation for ${UC(l.sku)}`);
        if (hold) reserved.push(l.key);
      }
      if (old) {
        const frPath = `pt_flowDemand/${l.key}/fabricReady`, fr = await get(frPath);
        if (fr && !fr.challan && fabSig(old) !== fabSig(out.rec)) await cas(frPath, fr, null, `Fabric-ready for ${UC(l.sku)}`);
      }
    }

    // the print orders, and for a real order the Vendor Orders the printer sees (plan-papers.ts). Durable repeat-safety (3 Dec review): each
    // new print order carries a key from the request, so a repeat finds it; the lines this request saved before are left out altogether
    const { printOrders, vendorOrders } = await savePapers(t, x, { email, now, rqKey, test: x.test, keep: k => !skip.has(k.split('~')[0]) });

    let master: 'saved' | 'none' | 'no right' = 'none';
    if (x.master && x.master.length) {
      if (!(pr.admin || pr.mdbEdit)) master = 'no right';
      else for (const m of x.master) {
        let wrote = false;
        for (const [f, v] of Object.entries(m.fields)) {
          const fp = `${m.path}/${f}`, cur = await get(fp);
          const blank = f === 'consumption' ? !(+cur > 0) : cur == null || String(cur).trim() === '';   // a cloth per piece of 0 is blank, as on the page
          if (!blank || v == null || v === '') continue;                                                // only blank fields
          await cas(fp, cur, v, 'The master data');
          wrote = true;
        }
        if (wrote) {
          const ua = await get(m.path + '/updatedAt'), ub = await get(m.path + '/updatedBy');
          await cas(m.path + '/updatedAt', ua, nowIso, 'The master data');
          await cas(m.path + '/updatedBy', ub, email + ' · PPC', 'The master data');
          master = 'saved';
        }
      }
    }
    return { ok: true as const, saved, same, printOrders, vendorOrders, reserved, master };
  }, email);
}
