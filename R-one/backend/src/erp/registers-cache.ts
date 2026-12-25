/* THE REGISTERS, KEPT IN MEMORY AND TOPPED UP WITH WHAT CHANGED (30 Nov). The first read takes every list whole (~37 MB);
 * after that each run asks the database's own change feed (core.rt_changes, the same one ERP pages use) for the records saved
 * since the last read, and patches them in. A list the feed cannot describe (a whole-list save, or very many changes) is
 * read whole again. READ ONLY: this never writes. */

import type { ListsLink } from '../lib/lists-by-key.ts';   // PgDb, or the PC check's link without the database password

type Obj = Record<string, any>;

/** Put one changed record into a list: key "id" or "day/id" (null = gone). */
export function patchRecord(list: Obj, key: string, value: unknown): void {
  const parts = key.split('/').filter(Boolean);
  let n: Obj = list;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!n[parts[i]] || typeof n[parts[i]] !== 'object') n[parts[i]] = {};
    n = n[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (value == null) delete n[last]; else n[last] = value;
}

/** What one refresh did to one list. */
export interface RegStat { mode: 'full' | 'changes' | 'failed'; records: number; ms: number; error?: string }

const LIST_NAME = /^pt_[A-Za-z0-9_]{1,60}$/;
const STATEMENT_MS = 60_000;      // one list never holds a connection longer than this
const LIST_MS = 65_000;           // the same, watched from here too: a database that has gone silent never says "too long" itself
export const REFRESH_MS = 120_000;       // all the lists together. What was read by then is kept, so the next refresh goes on from there

const SETTLE_MS = 120_000;        // a save is finished within this time of getting its number
const BACK = 1_000;               // after a whole read: this many numbers back are asked for again (about half an hour of ordinary work)
const MIN_MS = 5_000;             // with less than this left of it a list is not asked any more: it would only be cut off

/** One list being read: `asked` once the database was asked for it, `over` once we stopped waiting, `stop` closes its connection. */
interface Watch { asked: boolean; over: boolean; stop: () => void }

export class RegistersCache {
  db: ListsLink;
  regs: string[];
  data: Record<string, Obj | null> = {};
  upto: Record<string, number> = {};
  /** what the last refresh did, per list */
  last: Record<string, RegStat> = {};
  /** when the last refresh that read every list BEGAN: every save finished before it is in `data`. 0 = cannot be said
   *  (nothing read yet, or a list still waits to be read whole again) */
  readFrom = 0;
  /** true once every list has been read whole at least once (a job must not work on half the registers) */
  get complete(): boolean { return this.regs.every(r => this.data[r] !== undefined); }

  /* A SAVE THAT WAS NOT FINISHED YET (24 Dec). The numbers of the saves are given out before the saves are finished, so a mark can pass one
   * that nobody sees yet; asked only for what came after the mark, it would never be heard of again. So each time the question starts from
   * an older mark, `safe`: the newest one that was already SETTLE_MS old when we last asked. Records come with their value of now, so
   * hearing of one twice does no harm. */
  private safe: Record<string, number> = {};
  private trail: Record<string, { at: number; upto: number }[]> = {};
  /* A save of the WHOLE list between `safe` and the mark: the feed can only say "read it whole". Mostly we have that save already, so we go on
   * from the mark; but it may be a late one that we do not have. So the list is noted here, and read whole ONCE when SETTLE_MS has passed. */
  private again: Record<string, { at: number; mark: number }> = {};
  private marked(r: string, upto: number): void {
    const now = Date.now(), t = this.trail[r] || (this.trail[r] = []);
    t.push({ at: now, upto });
    let old = -1;
    t.forEach((m, i) => { if (m.at <= now - this.limits.settleMs) old = i; });
    if (old >= 0) { this.safe[r] = t[old].upto; t.splice(0, old + 1); }
    this.upto[r] = upto;
  }
  private limits: { listMs: number; refreshMs: number; minMs: number; settleMs: number };

  constructor(db: ListsLink, regs: string[], limits: { listMs?: number; refreshMs?: number; minMs?: number; settleMs?: number } = {}) {
    const bad = regs.filter(r => !LIST_NAME.test(r));
    if (bad.length) throw new Error(`registers-cache: not list names: ${bad.join(', ')}`);
    this.db = db; this.regs = [...new Set(regs)];
    this.limits = { listMs: limits.listMs ?? LIST_MS, refreshMs: limits.refreshMs ?? REFRESH_MS, minMs: limits.minMs ?? MIN_MS, settleMs: limits.settleMs ?? SETTLE_MS };
  }

  /** One connection for one list, read only, told it is the server (service role) so the change feed answers it,
   *  with a statement time limit. `watch.stop` cuts the connection: a silent one would else stay lent, and the pool has few. */
  private async withConn<T>(watch: Watch, work: (q: (t: string, p?: unknown[]) => Promise<any[]>) => Promise<T>): Promise<T> {
    return this.db.withClient(async c => {   // a connection dropped meanwhile fails this list, never the server
      if (watch.over) throw new Error('given up on');
      watch.stop = () => { void Promise.resolve((c as any).end?.()).catch(() => {}); };   // pg: end() during a query closes the line at once
      try {
        await c.query('begin read only');
        await c.query(`select set_config('statement_timeout', $1, true)`, [String(STATEMENT_MS)]);
        await c.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
        const out = await work(async (t, p = []) => {
          watch.asked = true;
          const rows = (await c.query(t, p)).rows;
          if (watch.over) throw new Error('given up on');   // too late: a newer refresh may already have read this list
          return rows;
        });
        await c.query('commit');
        return out;
      } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
    });
  }

  /** Bring one list up to date: the changes since the last read when the feed can say them, else the whole list.
   *  Never throws, and never takes longer than `ms`: a list that cannot be read keeps its last copy and says why in `last`. */
  private async refreshOne(r: string, ms: number): Promise<RegStat> {
    const t0 = Date.now(), watch: Watch = { asked: false, over: false, stop: () => {} };
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_ok, no) => { timer = setTimeout(() => { watch.over = true; watch.stop(); no(new Error(`no answer in ${Math.round(ms / 1000)} s`)); }, ms); });
    try {
      return await Promise.race([late, this.withConn(watch, async q => {
        const ask = async (since: number): Promise<{ upto: number; ch: Obj } | null> => {
          const ans = (await q('select core.rt_changes($1, $2) as a', [r, since]))[0]?.a || {};
          if (ans.full || ans.upto == null || !Number.isFinite(Number(ans.upto))) return null;
          return { upto: Number(ans.upto), ch: ans.ch && typeof ans.ch === 'object' ? ans.ch : {} };
        };
        /* built by the database from its tables at this moment (it only reads) */
        const fresh = async (): Promise<{ list: Obj | null; upto: number }> => {
          const f = (await q('select core.rt_upto() as u, core.rt_build($1) as v', [r]))[0] || {};
          if (f.u == null || !Number.isFinite(Number(f.u))) throw new Error('the database gave no change mark');
          return { list: f.v ?? null, upto: Number(f.u) };
        };
        /* put the new list in place, all at once. All up to `safe` is known to be in it */
        const whole = (list: Obj | null, upto: number, safe: number) => {
          this.data[r] = list; this.trail[r] = []; this.safe[r] = Math.min(safe, upto); delete this.again[r]; this.marked(r, upto);
          return { mode: 'full' as const, records: count(list), ms: Date.now() - t0 };
        };
        const count = (v: unknown) => (v && typeof v === 'object' ? Object.keys(v).length : 0);
        const mark = this.upto[r], due = this.again[r];
        if (due && Date.now() - due.at >= this.limits.settleMs) {
          const f = await fresh();
          return whole(f.list, f.upto, due.mark);          // every save up to that mark is finished by now, so it is in the fresh list
        }
        if (mark != null && this.data[r] !== undefined) {
          const safe = Math.min(this.safe[r] ?? mark, mark);
          let c = await ask(safe);
          if (!c && safe < mark) {
            c = await ask(mark);
            if (c && !due) this.again[r] = { at: Date.now(), mark };
          }
          if (c) {
            const list = this.data[r] || (this.data[r] = {});
            for (const [k, v] of Object.entries(c.ch)) patchRecord(list, k, v);
            this.marked(r, c.upto);
            return { mode: 'changes' as const, records: count(c.ch), ms: Date.now() - t0 };
          }
        }
        /* THE MARK OF THE COPY, NOT OF NOW (24 Dec). rt_value hands over the ready-built copy, which can be minutes old. Marked with rt_upto()
         * alone, a record saved in those minutes was never asked for again. rt_list_upto is what the copy holds (as rt_get_v does for the
         * pages); what came after it is asked for at once. The list we hold is replaced only when the new one is whole. */
        const row = (await q('select core.rt_upto() as now, least(core.rt_upto(), core.rt_list_upto($1)) as u, core.rt_value($1) as v', [r]))[0] || {};
        if (row.u == null || !Number.isFinite(Number(row.u))) throw new Error('the database gave no change mark');
        let list: Obj | null = row.v ?? null, upto = Number(row.u);
        const now = Number(row.now), start = Math.max(0, upto - BACK);
        const c = now > upto ? await ask(start) : null;
        if (c) {
          for (const [k, v] of Object.entries(c.ch)) patchRecord(list || (list = {}), k, v);
          upto = c.upto;
        } else if (now > upto || (this.data[r] !== undefined && mark != null && now < mark)) {
          // the whole list was saved lately, or the numbers went back below our mark: the copy may be older than what we hold
          ({ list, upto } = await fresh());
        }
        return whole(list, upto, start);
      })]);
    } catch (e: any) {
      if (watch.asked) delete this.upto[r];   // next time this list is read whole. Never asked (no connection): its copy and mark are as good as before
      return { mode: 'failed', records: 0, ms: Date.now() - t0, error: String(e?.message || e).slice(0, 200) };
    } finally { clearTimeout(timer); }
  }

  private running: Promise<string[]> | null = null;

  /** Every list, one after another. Answers the lists that failed (empty = all fine). Callers at the same moment (the alert
   *  job and a screen's read) share one refresh, so two never patch the same list at once. */
  refresh(): Promise<string[]> {
    if (!this.running) {
      this.running = (async () => {
        const from = Date.now(), failed: string[] = [], until = from + this.limits.refreshMs;
        for (const r of this.regs) {
          const left = until - Date.now();
          // out of time: a list not asked keeps its copy AND its mark, so nothing is lost and nothing is read whole for it
          const s: RegStat = left >= Math.min(this.limits.minMs, this.limits.refreshMs) ? await this.refreshOne(r, Math.min(left, this.limits.listMs)) : { mode: 'failed', records: 0, ms: 0, error: 'not asked: the refresh took too long' };
          this.last[r] = s;
          if (s.mode === 'failed') failed.push(r);
        }
        if (!failed.length) this.readFrom = Object.keys(this.again).length ? 0 : from;
        return failed;
      })().finally(() => { this.running = null; });
    }
    return this.running;
  }
}
