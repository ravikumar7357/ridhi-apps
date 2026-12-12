/* Where a job puts documents that Apps Script used to put into Firestore and mirror into ERP data (SbMirror.gs).
 *
 *   DocSink    put(docs)      the writer a job is GIVEN (so tests and the "dry" mode need no database)
 *   DocSource  get(path)      the same documents read back, as ERP data holds them now (rpc fs_get, as erp/door.ts reads them)
 *
 * SupabaseDocSink is the one real writer. It calls the rpc exactly as SbMirror.gs sbmPost_ does:
 *     POST {project url}/rest/v1/rpc/fs_docs_put   (schema core)   body { p_project, p_docs: [ { k, p, v, t } … ] }
 * through a DbLike built for the "core" schema (new Db(SUPABASE_URL, key, 'core')), which already sends the key, the
 * core profile headers and a 20 s timeout per try.
 *
 * Same send rules as SbMirror.gs: at most 300 documents and about 3,000,000 bytes per call; only top-level documents
 * ("collection/id"); in the "config" collection any field whose name looks like a key / secret / token / password is
 * left out. Stricter than SbMirror.gs, on purpose: every document is checked BEFORE anything is sent (so a bad one
 * cannot leave the others half written), one document over the byte limit is refused, the number of documents the
 * database says it took must equal the number sent (SbMirror.gs only added it up), and the whole send has a time limit.
 * No key is ever put in an error message. */

import type { DbLike } from './db.ts';

export interface FsDoc { k: 'put' | 'delete'; p: string; v: Record<string, unknown> | null; t: string }
export interface DocSink { put(docs: FsDoc[]): Promise<void> }
export interface DocSource { get(path: string): Promise<Record<string, unknown> | null> }

/** SbMirror.gs SBM */
export const SEND_BYTES = 3_000_000;
export const MAX_DOCS = 300;
/** SbMirror.gs SBM_SECRET */
const SECRET = /key|secret|token|pass/i;
const PATH = /^[A-Za-z0-9_-]{1,100}\/[^/\s]{1,200}$/;
const PROJECT = /^[a-z0-9-]{3,40}$/;
/** the nodes where the Firestore project that ERP data mirrors is named */
export const DEFAULT_PROJECT = 'price-research-48ff3';

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Check the documents and drop secret-looking fields of config/*. Throws on the first bad document; sends nothing. */
export function cleanDocs(docs: unknown): FsDoc[] {
  if (!Array.isArray(docs)) throw new Error('docs must be a list');
  const out: FsDoc[] = [];
  const seen = new Set<string>();
  for (const d of docs) {
    if (!isPlain(d)) throw new Error('a document was not an object');
    const { k, p, v, t } = d as { k?: unknown; p?: unknown; v?: unknown; t?: unknown };
    if (k !== 'put' && k !== 'delete') throw new Error(`document "${String(p)}": k must be put or delete`);
    if (typeof p !== 'string' || !PATH.test(p)) throw new Error(`document path "${String(p).slice(0, 80)}" is not collection/id`);
    if (typeof t !== 'string' || !Number.isFinite(Date.parse(t))) throw new Error(`document "${p}": t must be a time`);
    if (seen.has(p)) throw new Error(`document "${p}" is in the list twice`);
    seen.add(p);
    if (k === 'delete') { out.push({ k, p, v: null, t }); continue; }
    if (!isPlain(v)) throw new Error(`document "${p}": v must be an object`);
    const o: Record<string, unknown> = {};
    for (const key of Object.keys(v)) if (!(p.split('/')[0] === 'config' && SECRET.test(key))) o[key] = v[key];
    const doc: FsDoc = { k, p, v: o, t };
    if (JSON.stringify(doc).length > SEND_BYTES) throw new Error(`document "${p}" is larger than ${SEND_BYTES} bytes`);
    out.push(doc);
  }
  return out;
}

/** The pieces a list is sent in: SbMirror.gs sbmPost_'s rule (flush before a document that would pass the limits). */
export function batches(docs: FsDoc[]): FsDoc[][] {
  const out: FsDoc[][] = [];
  let batch: FsDoc[] = [], size = 0;
  for (const c of docs) {
    const s = JSON.stringify(c).length;
    if (batch.length && (size + s > SEND_BYTES || batch.length >= MAX_DOCS)) { out.push(batch); batch = []; size = 0; }
    batch.push(c); size += s;
  }
  if (batch.length) out.push(batch);
  return out;
}

export interface SinkOpts {
  project?: string;
  now?: () => number;
  /** all the pieces together must be sent within this long (default 2 minutes) */
  limitMs?: number;
}

export class SupabaseDocSink implements DocSink {
  core: Pick<DbLike, 'rpc'>;
  project: string;
  now: () => number;
  limitMs: number;
  constructor(core: Pick<DbLike, 'rpc'>, o: SinkOpts = {}) {
    this.core = core;
    this.project = o.project ?? DEFAULT_PROJECT;
    if (!PROJECT.test(this.project)) throw new Error('the project name is not valid');
    this.now = o.now || Date.now;
    this.limitMs = o.limitMs ?? 120_000;
  }

  async put(docs: FsDoc[]): Promise<void> {
    const clean = cleanDocs(docs);
    const t0 = this.now();
    for (const batch of batches(clean)) {
      if (this.now() - t0 > this.limitMs) throw new Error('ERP data fs_docs_put: out of time before every document was sent');
      const taken = Number(await this.core.rpc('fs_docs_put', { p_project: this.project, p_docs: batch })) || 0;
      if (taken !== batch.length) throw new Error(`ERP data fs_docs_put took ${taken} of ${batch.length} documents`);
    }
  }
}

export class SupabaseDocSource implements DocSource {
  core: Pick<DbLike, 'rpc'>;
  constructor(core: Pick<DbLike, 'rpc'>) { this.core = core; }

  /** "collection/id" → the document, or null when there is none (or it is not an object). */
  async get(path: string): Promise<Record<string, unknown> | null> {
    if (!PATH.test(path)) throw new Error(`document path "${String(path).slice(0, 80)}" is not collection/id`);
    const i = path.indexOf('/');
    const r = await this.core.rpc('fs_get', { p_coll: path.slice(0, i), p_id: path.slice(i + 1) });
    return isPlain(r) ? r : null;
  }
}
