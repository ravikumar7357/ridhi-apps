/* ACTION · PUT AN RFD CHALLAN RIGHT — edit it, cancel it, take back its newest receipt, open it again (25 Dec). The page: flow/flow-edit.js.
 *
 * The page works on its own copy of the challan, which can be minutes old. Here, in one transaction, the challan is read fresh, every rule is
 * checked on what is really there, and it is written only if nobody touched it since it was read. Its lines' "fabric ready" go with it.
 *   edit    vendor, date, note, metres and pieces, lines taken off. Only while nothing has come back and it is open; not a challan of fabric the
 *           printer already holds; a line only to the printer PPC planned for it.
 *   cancel  keeps its number. Not once something has come back. For fabric the printer holds, the printer's own copy is cancelled with it, and
 *           refuses when the printer has used the fabric already.
 *   undo    the newest receipt only (the one the page showed); a challan it had closed opens again.
 *   reopen  a challan closed short.
 * NOT CHECKED HERE: the most pieces an edited line may have. It is what the line still owes, which the page works out from the cutting, issue and
 * QC registers. Rights as on the page: any office account (these buttons have no right of their own there). */

import { txKit, requestKey, valuesOf, CHANGED } from './tx-kit.ts';
import type { Tx } from './tx-kit.ts';
import type { GdDeps } from './greige-po.ts';
import { NO_OK, DAY, KEY_OK, r2, badRequest, text, sameText } from './challan-kit.ts';

/** i = the line's place on the challan; pcs only where pieces are typed. */
export interface CorrectLine { i: number; key: string; metres: number; pcs?: number }
export interface CorrectInput {
  requestId: string; op: 'edit' | 'cancel' | 'undo' | 'reopen'; no: string;
  seen?: string;                                                   // edit: when the challan the page showed was made or last edited
  vendor?: { code: string; name: string }; date?: string; note?: string; lines?: CorrectLine[];   // edit
  why?: string;                                                    // cancel
  receipt?: string;                                                // undo: the receipt's id
}

export function checkCorrect(x: any): string {
  const bad = badRequest(x); if (bad) return bad;
  if (!['edit', 'cancel', 'undo', 'reopen'].includes(x.op)) return 'Unknown operation.';
  if (!NO_OK.test(String(x.no || ''))) return 'Which challan? The number looks wrong.';
  if (x.op === 'cancel') return !text(x.why) ? 'Say why it is cancelled.' : String(x.why).length > 5000 ? 'The reason is too long.' : '';
  if (x.op === 'undo') return KEY_OK.test(String(x.receipt || '')) ? '' : 'Which receipt? It was sent wrong — refresh the page.';
  if (x.op === 'reopen') return '';
  if (typeof x.seen !== 'string') return 'The page did not say which challan it showed — refresh the page.';
  if (!x.vendor || !text(x.vendor.code) || !text(x.vendor.name)) return 'Pick the vendor.';
  if (!DAY.test(String(x.date || ''))) return 'The date must look like 2026-12-25.';
  if (String(x.note ?? '').length > 5000) return 'The note is too long.';
  if (!Array.isArray(x.lines) || !x.lines.length) return 'Every line is unticked — use Cancel to cancel the whole challan.';
  const once = new Set<number>();
  for (const l of x.lines) {
    if (!l || !Number.isInteger(l.i) || l.i < 0 || once.has(l.i) || typeof l.key !== 'string') return 'A line was sent wrong — refresh the page.';
    once.add(l.i);
    if (typeof l.metres !== 'number' || !(l.metres > 0) || !Number.isFinite(l.metres)) return `How many metres for ${l.key}?`;
    if (l.pcs !== undefined && !(Number.isInteger(l.pcs) && l.pcs >= 1)) return `${l.key}: pieces are whole, at least 1.`;
  }
  return '';
}

/** Firebase keys may not hold . # $ [ ] / (the page's plKey). */
const plKey = (s: unknown) => String(s ?? '').replace(/[.#$[\]/]/g, '_');
/** The printer planned for a challan line: the plan's, or for a ruffle its own (the page's flowRufflePrinter). */
const printerFor = (plan: any, ruffle: boolean) => (!ruffle ? plan?.printer : plan?.rufflePrinter?.code && !(plan.printer && String(plan.rufflePrinter.code) === String(plan.printer.code)) ? plan.rufflePrinter : null);

export async function correctChallan(email: string, x: CorrectInput, d: GdDeps): Promise<{ ok: true; no: string; op: string; repeat?: boolean }> {
  const bad = checkCorrect(x); if (bad) throw new Error(bad);
  const pr = await d.perms(email);
  if (!pr || pr.vendor) throw new Error('Changing a challan is for the office only.');
  const no = x.no, path = 'pt_flowChallans/' + no, key = requestKey(email, 'plan-challan-correct', x.requestId), at = new Date(d.now()).toISOString();
  const done = { ok: true as const, no, op: x.op };
  return d.tx(async sql => {
    const t = txKit(sql);
    await t.lock('challan|' + no);
    const c = await t.get(path);
    if (!c || typeof c !== 'object') throw new Error(`Challan ${no} was not found — press Refresh.`);
    const cas = async (p: string, was: unknown, next: unknown) => { if (await t.cas(p, was ?? null, next) === CHANGED) throw new Error(`Challan ${no} was changed by someone else just now — nothing was saved. Press Refresh and try again.`); };
    if ((x.op === 'edit' && c.editKey === key) || (x.op === 'cancel' && c.cancelled?.requestKey === key)) return { ...done, repeat: true };
    if (c.cancelled) throw new Error(`Challan ${no} was cancelled.`);
    const receipts: Record<string, any> = c.receipts || {}, came = Object.keys(receipts).length > 0;

    if (x.op === 'reopen') {
      if (!c.closed) return { ...done, repeat: true };
      if (!c.closed.short) throw new Error(`Challan ${no} closed because everything on it is in — undo the last receipt instead.`);
      const next = { ...c }; delete next.closed;
      await cas(path, c, next);
      return done;
    }
    if (x.op === 'undo') {
      const id = String(x.receipt);
      if (!receipts[id]) return { ...done, repeat: true };                     // taken back already
      const newest = Object.entries(receipts).sort((a, b) => String(b[1]?.at).localeCompare(String(a[1]?.at)))[0][0];
      if (newest !== id) throw new Error(`Something else was received on ${no} since — press Refresh and look again.`);
      const left = { ...receipts }; delete left[id];
      const next: any = { ...c, receipts: left }; if (c.closed && !c.closed.short) delete next.closed;
      await cas(path, c, next);
      return done;
    }

    const lines = valuesOf(c.lines), marks = new Map<string, any>();            // the "fabric ready" of each line, as it must become
    if (came) throw new Error(`${no} has fabric received against it — undo the receipt first${x.op === 'cancel' ? ', or close it short' : ''}.`);
    if (c.closed) throw new Error(`Challan ${no} is closed — open it again first.`);
    if (x.op === 'cancel') {
      let copy: { p: string; was: any } | undefined;
      const stamp = { at, by: email, why: text(x.why) };
      if (c.fromPrinterStock && c.vendor?.code) {
        const p = `pt_vendorChallans/${plKey(c.vendor.code)}/${plKey(no)}`, was = await t.get(p);
        if (was && !was.cancelled) {
          if (was.received) throw new Error(`${no} cannot be cancelled: the printer has already used the fabric it tells it to use.`);
          copy = { p, was };
        }
      }
      for (const l of lines) if (!l.ruffleOnly && KEY_OK.test(String(l.key || ''))) marks.set(l.key, null);
      await writeMarks(t, marks, no, cas, async () => {
        if (copy) await cas(copy.p, copy.was, { ...copy.was, cancelled: stamp });   // what sets the fabric free again in the Printer ledger
        await cas(path, c, { ...c, cancelled: { ...stamp, requestKey: key } });
      });
      return done;
    }

    if (c.fromPrinterStock) throw new Error('A challan that uses fabric at the printer cannot be edited — cancel it and make it again.');
    if (String(c.editedAt || c.at || '') !== x.seen) throw new Error(`Challan ${no} was changed by someone else — nothing was saved. Press Refresh and try again.`);
    const vendor = { code: x.vendor!.code, name: text(x.vendor!.name) }, keep: any[] = [], other: string[] = [];
    for (const l of x.lines!.slice().sort((a, b) => a.i - b.i)) {
      const had = lines[l.i];
      if (!had || had.key !== l.key) throw new Error(`The lines of challan ${no} changed — press Refresh and try again.`);
      const pp = printerFor(await t.get('pt_ppc/' + l.key), !!had.ruffleOnly);
      if (pp && pp.code && !sameText(pp.code, vendor.code)) other.push(`${had.sku}${had.ruffleOnly ? '\'s ruffle' : ''} is planned for ${pp.name}`);
      keep.push({ ...had, metres: r2(l.metres), ...(l.pcs !== undefined ? { pcs: l.pcs } : {}) });
    }
    if (other.length) throw new Error(`${other.join(' · ')} — untick it, or change its printer with "edit plan" first.`);
    for (const l of keep) if (!l.ruffleOnly) marks.set(l.key, { at, by: email, what: l.fabric, metres: l.metres, note: `Challan ${no} to ${vendor.name}`, challan: no, vendor: vendor.name });
    const on = new Set(x.lines!.map(l => l.i));
    lines.forEach((l, i) => { if (!on.has(i) && !l.ruffleOnly) marks.set(l.key, null); });
    const next = { ...c, vendor, date: x.date, note: text(x.note), lines: keep, editedAt: at, editedBy: email, editKey: key };
    await writeMarks(t, marks, '', cas, () => cas(path, c, next));
    return done;
  }, email);
}

/** Reads the "fabric ready" of every line, writes the rest, then these. `only`: a mark is taken off only where it names this challan. */
async function writeMarks(t: Tx, marks: Map<string, any>, only: string, cas: (p: string, was: unknown, next: unknown) => Promise<void>, first: () => Promise<void>): Promise<void> {
  const at = (key: string) => `pt_flowDemand/${key}/fabricReady`, was = new Map<string, any>();
  for (const key of marks.keys()) was.set(key, await t.get(at(key)));
  await first();
  for (const [key, next] of marks) if (!only || was.get(key)?.challan === only) await cas(at(key), was.get(key), next);
}
