/* A SAVE TRIED WITHOUT SAVING (POST /erp/dry/<name>, 23 Dec). The action runs for real, as the signed-in person, with every one of its
 * own checks on data read fresh. What it wants to write is only WRITTEN DOWN here: no save statement is sent to the database at all. The
 * answer lists what it would have written. The ERP page asks this just before its own save and compares the two, so a save is switched to
 * the server only after they agree.
 *
 * Why it cannot save, twice over: core.rt_save and core.rt_cas are never sent, and the transaction is ended by an error in every case
 * (pg.ts rolls back on any error), so COMMIT is never sent either. Numbers from the counter (next_no) are ordinary table rows: they go back.
 *
 * Why the save statements are not sent and then undone: they take the one save slot of the whole factory (core.sync_run) and would hold it
 * until the trial ended, so other people's real saves would wait for a trial. The price: the database's own row rules are not tried here.
 * They are the same for the page's save and the server's (the same person, the same function), so they cannot make the two differ.
 *
 * It has its own address on purpose. A "dryRun" mark inside an ordinary save would be ignored by an older server, which would then
 * save for real; an older server answers this address with "Not found". */

import type { Sql } from '../lib/pg.ts';

type Tx = <T>(work: (sql: Sql) => Promise<T>, asEmail: string) => Promise<T>;

/** One thing the action would have written. `cas`: only if nobody changed it meanwhile (compare-and-set). */
export interface DryChange { k: 'put' | 'patch' | 'delete'; p: string; v: unknown; cas?: true }

/** Ends a transaction on purpose, so it is undone. Never shown to anybody. */
class UndoOnPurpose extends Error {
  constructor() { super('dry run: undone on purpose'); this.name = 'UndoOnPurpose'; }
}

const parse = (v: unknown): any => { if (typeof v !== 'string') return v ?? null; try { return JSON.parse(v); } catch { return null; } };
const kindOf = (k: unknown, v: unknown): DryChange['k'] => (v === null || v === undefined || k === 'delete' ? 'delete' : k === 'patch' ? 'patch' : 'put');
const pathOf = (p: unknown) => String(p ?? '').split('/').filter(Boolean).join('/');
/** The same value with its keys sorted, as the database compares two records. */
const canon = (v: any): string => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v ?? null));

/** Statements an action may send that write nothing we need to list: reads, locks, the counter. */
const QUIET = /^\s*select\s+(core\.(rt_get|rt_value|fs_get|next_no)\s*\(|pg_advisory_xact_lock\s*\()/i;
const READS = /^\s*select\s+core\.(rt_get|rt_value)\s*\(/i;
const SAVE = /^\s*select\s+core\.rt_save\s*\(/i;
const CAS = /^\s*select\s+core\.rt_cas\s*\(/i;
/** Two statements in one text could end the transaction in the middle ("…; commit"): never allowed. */
const TWO = /;\s*\S/;
/** A trial holds the action's own locks, so it is short: one statement, and all of it together. The page stops waiting at 5 s. */
const STATEMENT_MS = 3_000, WHOLE_MS = 4_000;
const TOO_LONG = 'dry run: timeout, the trial took too long';

export class DryRun {
  /** what would have been written, in order */
  changes: DryChange[] = [];
  /** the action's own answer from inside its transaction, once it wanted to write something */
  answer: unknown = null;
  /** true once a transaction that writes ran to its end (and was undone) */
  done = false;
  /** the time is up: nothing more may be sent, the connection may already be lent to somebody else */
  private over = false;
  private real: Tx;
  private now: () => number;
  private wholeMs: number;
  constructor(real: Tx, now: () => number = Date.now, wholeMs = WHOLE_MS) { this.real = real; this.now = now; this.wholeMs = wholeMs; }

  /** The trial's writes are not in the database, so reading one of them back would show the old record: refuse, never guess. */
  private notWritten(path: unknown): void {
    const p = pathOf(path);
    if (this.changes.some(c => c.p === p || c.p.startsWith(p + '/') || p.startsWith(c.p + '/')))
      throw new Error('This save reads back what it has just written, so it cannot be tried without saving.');
  }

  private watch(sql: Sql): Sql {
    const until = this.now() + this.wholeMs;
    let limited = false;
    return { query: async (text, params = []) => {
      const save = SAVE.test(text), cas = CAS.test(text);
      if (TWO.test(text) || (!save && !cas && !QUIET.test(text))) throw new Error('This save cannot be tried without saving.');   // an unknown statement: never guess
      if (this.over || this.now() > until) throw new Error(TOO_LONG);
      if (!limited) { limited = true; await sql.query(`select set_config('statement_timeout', $1, true)`, [String(STATEMENT_MS)]); if (this.over) throw new Error(TOO_LONG); }
      if (save) {
        const list = (parse(params[0]) || []) as any[];
        for (const c of list) this.changes.push({ k: kindOf(c?.k, c?.v), p: pathOf(c?.p), v: c?.v ?? null });
        return [{ rt_save: list.length }] as any;
      }
      if (cas) {   // the comparison is made here on a fresh read; a compare-and-set that lost ("changed") wrote nothing, so it is not listed
        this.notWritten(params[0]);
        const held = ((await sql.query('select core.rt_get($1, null, null, null) as v', [params[0]])) as any[])[0]?.v ?? null;
        if (canon(held) !== canon(parse(params[1]))) return [{ r: 'changed' }] as any;
        const v = parse(params[2]);
        this.changes.push({ k: kindOf('put', v), p: pathOf(params[0]), v, cas: true });
        return [{ r: '' }] as any;
      }
      if (READS.test(text)) this.notWritten(params[0]);
      return sql.query(text, params) as any;
    } };
  }

  /** Stands in for the door's transaction: runs the work, then always undoes it. */
  tx: Tx = async <T>(work: (sql: Sql) => Promise<T>, asEmail: string): Promise<T> => {
    const before = this.changes.length;
    let out: T | undefined, finished = false;
    try {
      await this.real(async sql => {
        // a timer too, not only a look before each statement: an action that waits for something else would keep its locks meanwhile
        let t: ReturnType<typeof setTimeout> | undefined;
        const late = new Promise<never>((_ok, no) => { t = setTimeout(() => { this.over = true; no(new Error(TOO_LONG)); }, this.wholeMs); });
        try { out = await Promise.race([work(this.watch(sql)), late]); } finally { clearTimeout(t); }
        finished = true; throw new UndoOnPurpose();
      }, asEmail);
    } catch (e) { if (!finished) { this.changes.length = before; throw e; } }   // the action's own refusal, or a database error
    if (this.changes.length === before) return out as T;                         // it only read: the action goes on as usual
    this.answer = out ?? null; this.done = true;
    return out as T;
  };
}
