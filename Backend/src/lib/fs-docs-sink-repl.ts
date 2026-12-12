/* DOC SINK (ReplSnap's own copy): documents into ERP data's live copy of Firestore (core.fs_docs), the way Pricing-API/SbMirror.gs
 * sends them: rpc `fs_docs_put` { p_project, p_docs: [{ k:'put'|'delete', p:'<coll>/<id>', v, t }] }, in pieces of at most
 * 3,000,000 characters / 300 documents; and, for replshop / replshoprows of the Replenish project, the same documents to rpc
 * `mirror` { p_changes: [{ k, p:'fs/<coll>/<id>', v, t }], p_screen:'pricing api double write' } (the engine's inbox).
 *
 * Rules: only the collections it was given (default: the six the snapshot uses) and only top-level `<coll>/<id>` paths; a put needs
 * a plain object; every request has a timeout; a 5xx / 429 / network failure is tried again (twice; an upsert is safe to repeat),
 * any other answer is refused at once; the secret key is sent only in the two headers and never appears in an error or a log.
 * A piece that fails stops the run: nothing after it is sent (so the caller can leave the header unwritten). Pieces already
 * sent stay — that is why ReplSnap writes the rows first and the header last. */

export interface SinkDoc { k: 'put' | 'delete'; p: string; v: unknown; t: string }
export interface DocSink { put(docs: SinkDoc[]): Promise<void> }

export interface SupabaseDocSinkOptions {
  url: string;
  /** the ERP data secret key (SUPABASE_SERVICE_KEY); read by the caller from the environment, never written down */
  key: string;
  project?: string;
  allowedCollections?: readonly string[];
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  retries?: number;
  sendBytes?: number;
  maxDocs?: number;
  /** send replshop / replshoprows to the `mirror` rpc as well (as SbMirror.gs does); default true */
  mirrorShop?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

export const REPL_PROJECT = 'price-research-48ff3';
export const REPL_COLLECTIONS = ['repl', 'replrows', 'replslim', 'replslimrows', 'replshop', 'replshoprows'] as const;
const PATH = /^([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_.-]{1,200})$/;

export class SupabaseDocSink implements DocSink {
  /** how many documents were sent / acknowledged by the database, and requests made (for the run's report) */
  stats = { sent: 0, taken: 0, requests: 0 };
  private readonly o: Required<Omit<SupabaseDocSinkOptions, 'fetchFn' | 'sleep'>> & { fetchFn: typeof fetch; sleep: (ms: number) => Promise<void> };

  constructor(opt: SupabaseDocSinkOptions) {
    if (!opt || typeof opt.key !== 'string' || opt.key.length < 20) throw new Error('The ERP data key is missing, so nothing can be written.');
    let u: URL;
    try { u = new URL(opt.url); } catch { throw new Error('The ERP data address is not a web address.'); }
    if (u.protocol !== 'https:') throw new Error('The ERP data address must be https.');
    this.o = {
      url: u.origin, key: opt.key, project: opt.project ?? REPL_PROJECT, allowedCollections: opt.allowedCollections ?? REPL_COLLECTIONS,
      fetchFn: opt.fetchFn ?? fetch, timeoutMs: opt.timeoutMs ?? 30_000, retries: Math.max(0, opt.retries ?? 2),
      sendBytes: opt.sendBytes ?? 3_000_000, maxDocs: opt.maxDocs ?? 300, mirrorShop: opt.mirrorShop ?? true,
      sleep: opt.sleep ?? (ms => new Promise(r => setTimeout(r, ms))),
    };
  }

  /** Check every document first: one bad document refuses the whole call, before anything is sent. */
  private check(docs: SinkDoc[]): void {
    if (!Array.isArray(docs)) throw new Error('The documents are not a list.');
    for (const d of docs) {
      const m = d && typeof d.p === 'string' ? PATH.exec(d.p) : null;
      if (!m) throw new Error(`"${String(d?.p).slice(0, 80)}" is not a top-level document path.`);
      if (!this.o.allowedCollections.includes(m[1])) throw new Error(`The collection "${m[1]}" is not one this writer may touch.`);
      if (d.k !== 'put' && d.k !== 'delete') throw new Error(`${d.p}: the action must be put or delete.`);
      if (d.k === 'put' && (!d.v || typeof d.v !== 'object' || Array.isArray(d.v))) throw new Error(`${d.p}: a document must be a plain object.`);
      if (typeof d.t !== 'string' || Number.isNaN(Date.parse(d.t))) throw new Error(`${d.p}: the time is not a date.`);
    }
  }

  private redact(s: string): string { return s.split(this.o.key).join('***'); }

  /** One rpc call, tried again on a wait/failure answer. Returns the number the database answers (documents taken). */
  private async rpc(fn: string, body: unknown): Promise<number> {
    const payload = JSON.stringify(body);
    let last = '';
    for (let a = 0; a <= this.o.retries; a++) {
      if (a) await this.o.sleep(1000 * a);
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), this.o.timeoutMs);
      this.stats.requests++;
      try {
        const r = await this.o.fetchFn(`${this.o.url}/rest/v1/rpc/${fn}`, {
          method: 'POST', signal: ctl.signal, body: payload,
          headers: { 'content-type': 'application/json', apikey: this.o.key, authorization: 'Bearer ' + this.o.key, 'content-profile': 'core', 'accept-profile': 'core' },
        });
        const text = await r.text();
        if (r.status >= 200 && r.status < 300) return Number(text) || 0;
        last = `ERP data ${fn} ${r.status}: ${this.redact(text).slice(0, 200)}`;
        if (r.status < 500 && r.status !== 429) throw new Error(last);               // a refusal is final
      } catch (e) {
        const msg = this.redact(String((e as Error)?.message || e));
        if (/^ERP data /.test(msg)) throw new Error(msg);
        last = ctl.signal.aborted ? `ERP data ${fn} did not answer within ${Math.round(this.o.timeoutMs / 1000)} seconds.` : `ERP data ${fn} could not be reached: ${msg.slice(0, 150)}`;
      } finally { clearTimeout(timer); }
    }
    throw new Error(last);
  }

  /** The documents in pieces that fit (bytes and count), in the order given. */
  private pieces(docs: SinkDoc[]): SinkDoc[][] {
    const out: SinkDoc[][] = []; let cur: SinkDoc[] = [], size = 0;
    for (const d of docs) {
      const s = JSON.stringify(d).length;
      if (cur.length && (size + s > this.o.sendBytes || cur.length >= this.o.maxDocs)) { out.push(cur); cur = []; size = 0; }
      cur.push(d); size += s;
    }
    if (cur.length) out.push(cur);
    return out;
  }

  async put(docs: SinkDoc[]): Promise<void> {
    this.check(docs);
    if (!docs.length) return;
    for (const piece of this.pieces(docs)) {
      const taken = await this.rpc('fs_docs_put', { p_project: this.o.project, p_docs: piece.map(d => ({ k: d.k, p: d.p, v: d.k === 'delete' ? null : d.v, t: d.t })) });
      this.stats.sent += piece.length; this.stats.taken += taken;
    }
    if (this.o.mirrorShop && this.o.project === REPL_PROJECT) {
      const shop = docs.filter(d => /^replshop(rows)?\//.test(d.p));
      for (const piece of this.pieces(shop)) {
        await this.rpc('mirror', { p_changes: piece.map(d => ({ k: d.k, p: 'fs/' + d.p, v: d.k === 'delete' ? null : d.v, t: d.t })), p_screen: 'pricing api double write' });
      }
    }
  }
}
