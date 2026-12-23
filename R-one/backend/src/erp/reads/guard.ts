/* WHO MAY ASK FOR A SCREEN READ (23 Dec). A read works its answer out of the server's own copy of the registers, so the database's row
 * rules never see the person. This asks the access rules first: the person must be allowed to read EVERY register the answer is made
 * from, else the read is refused in one plain sentence and nothing is worked out. "Could not tell" is a refusal too.
 *
 * It can refuse somebody whose page shows part of the data (the page leaves out what it may not read). That is the safe side: the page
 * then keeps its own way of reading, and the refusal is in the log. */

import { contextOf, type GateDeps } from '../access-gate.ts';
import { canRead } from '../rules-biz/access.ts';

type ReadOut = { ok: boolean; [k: string]: unknown };
type Service = { query(raw: unknown, who?: string): Promise<ReadOut> };

/** pt_vendorByEmail only turns vendor logins away; staff need not be allowed to read it. */
const NOT_ASKED = new Set(['pt_vendorByEmail']);

/** '' = this person may have an answer made from these registers, else the sentence to show. */
export async function readRefusal(who: string | undefined, paths: Iterable<string>, d: GateDeps, sentence: string): Promise<string> {
  const ctx = who ? await contextOf(who, d) : null;
  if (!ctx) return 'Your access could not be checked just now.';
  for (const p of paths) if (!NOT_ASKED.has(p) && !canRead(ctx, p).ok) return sentence;
  return '';
}

/** The same service, asked only after the access rules said yes. `book` (the Order Console's whole view) is guarded the same way. */
export function guardedRead<S extends Service & { book?(raw: unknown): Promise<ReadOut> }>(svc: S, paths: Iterable<string>, d: GateDeps, sentence: string): Service & { book?(raw: unknown, who?: string): Promise<ReadOut> } {
  const list = [...new Set(paths)];
  if (!list.length) throw new Error('guardedRead: a read with no registers cannot be guarded');   // a wiring mistake must stop the start, not open the read
  const ask = async (who: string | undefined, go: () => Promise<ReadOut>): Promise<ReadOut> => {
    const why = await readRefusal(who, list, d, sentence);
    return why ? { ok: false, code: 'not_allowed', error: why } : go();
  };
  return {
    query: (raw, who) => ask(who, () => svc.query(raw, who)),
    ...(svc.book ? { book: (raw: unknown, who?: string) => ask(who, () => svc.book!(raw)) } : {}),
  };
}
