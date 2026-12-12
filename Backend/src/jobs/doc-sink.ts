/* The ONE way the Shopify jobs put documents into ERP data, and the one way they read them back.
 *
 * Apps Script wrote Firestore documents and then mirrored them with Pricing-API/SbMirror.gs (sbMirror_ → sbmPost_) into
 * ERP data's live copy: rpc core.fs_docs_put({ p_project, p_docs: [{ k: 'put' | 'delete', p: 'collection/id', v, t }] }).
 * The backend jobs do not know any of that. They are given a `DocSink` (and a `DocSource`), so a test can pass a fake and
 * no job can reach ERP data any other way. `makeSupabaseDocSink` is the real one, sending exactly what SbMirror.gs sent:
 *
 *   - project 'price-research-48ff3', top-level documents only ("collection/id"),
 *   - the document's fields as plain JSON: for the Shopify copies { json: '<the whole document as text>', at: <ms> },
 *   - in pieces of at most 300 documents / 3,000,000 characters, as sbmPost_ cut them,
 *   - `t` = the time of the send; a delete is { k: 'delete', p, v: null, t }.
 *
 * Differences from the mirror, on purpose: the mirror swallowed every error (Firebase was the real copy). Here ERP data IS
 * the copy, so a refusal or a short count THROWS and the job stops before it moves any cursor. Only the collections the
 * caller names are allowed through (a typo in a path cannot create a stray collection). */

import type { DbLike } from '../lib/db.ts';

export const ERP_PROJECT = 'price-research-48ff3';
export const SEND_LIMITS = { sendChars: 3_000_000, maxDocs: 300 };

/** A document as the Shopify copies hold it: the whole thing as JSON text, and when it was written (ms). */
export interface DocValue { json: string; at: number }
export type SinkDoc = { k: 'put'; p: string; v: DocValue } | { k: 'delete'; p: string };

export interface DocSink {
  /** Put (or delete) these documents. Resolves when ERP data has taken them all; throws when it has not. */
  put(docs: SinkDoc[]): Promise<void>;
}
export interface DocSource {
  /** The document's value, or null when there is no such document. Throws when ERP data cannot be asked. */
  get(coll: string, id: string): Promise<unknown>;
}

const PATH = /^([A-Za-z][A-Za-z0-9_]{0,63})\/([A-Za-z0-9][A-Za-z0-9_.-]{0,120})$/;

export interface SupabaseSinkOptions {
  /** The collections these documents may go to. */
  allowed: readonly string[];
  project?: string;
  now?: () => number;
  limits?: { sendChars: number; maxDocs: number };
}

/** Check one document before it is sent; the payload element exactly as sbMirror_ built it. */
export function mirrorDoc(d: SinkDoc, allowed: readonly string[], t: string): { k: 'put' | 'delete'; p: string; v: DocValue | null; t: string } {
  const m = typeof d?.p === 'string' ? PATH.exec(d.p) : null;
  if (!m) throw new Error(`Document path "${String((d as any)?.p).slice(0, 80)}" is not "collection/id".`);
  if (!allowed.includes(m[1])) throw new Error(`Collection "${m[1]}" is not one this job may write.`);
  if (d.k === 'delete') return { k: 'delete', p: d.p, v: null, t };
  if (d.k !== 'put') throw new Error('A document must be a put or a delete.');
  if (!d.v || typeof d.v.json !== 'string' || !Number.isFinite(d.v.at)) throw new Error(`Document ${d.p} has no json text or time.`);
  return { k: 'put', p: d.p, v: { json: d.v.json, at: d.v.at }, t };
}

/** Cut a list into sends, as sbmPost_ did: a send is closed when the next document would take it past the limits. */
export function cutBatches<T>(list: T[], limits = SEND_LIMITS): T[][] {
  const out: T[][] = [];
  let batch: T[] = [], size = 0;
  for (const c of list) {
    const s = JSON.stringify(c).length;
    if (batch.length && (size + s > limits.sendChars || batch.length >= limits.maxDocs)) { out.push(batch); batch = []; size = 0; }
    batch.push(c); size += s;
  }
  if (batch.length) out.push(batch);
  return out;
}

/** The real sink: rpc core.fs_docs_put as the server (service key). `core` is a Db built for the "core" schema. */
export function makeSupabaseDocSink(core: Pick<DbLike, 'rpc'>, o: SupabaseSinkOptions): DocSink {
  const now = o.now || Date.now, project = o.project || ERP_PROJECT, limits = o.limits || SEND_LIMITS;
  return {
    async put(docs) {
      if (!Array.isArray(docs)) throw new Error('put needs a list of documents.');
      if (!docs.length) return;
      const t = new Date(now()).toISOString();
      const payload = docs.map(d => mirrorDoc(d, o.allowed, t));      // all checked before anything is sent
      for (const batch of cutBatches(payload, limits)) {
        const taken = Number(await core.rpc('fs_docs_put', { p_project: project, p_docs: batch }));
        const puts = batch.filter(d => d.k === 'put').length;
        if (!Number.isFinite(taken) || taken < puts) throw new Error(`ERP data took ${String(taken)} of ${puts} documents in one send.`);
      }
    },
  };
}

function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`${what}: ERP data did not answer within ${Math.round(ms / 1000)} s.`)), ms); })])
    .finally(() => clearTimeout(timer));
}

/** The real reader: rpc core.fs_get as the server. null = the document does not exist. */
export function makeSupabaseDocSource(core: Pick<DbLike, 'rpc'>, timeoutMs = 20_000): DocSource {
  return {
    async get(coll, id) {
      if (!PATH.test(`${coll}/${id}`)) throw new Error(`Document path "${String(coll).slice(0, 40)}/${String(id).slice(0, 40)}" is not allowed.`);
      const v = await within(core.rpc('fs_get', { p_coll: coll, p_id: id }), timeoutMs, `${coll}/${id}`);
      return v === undefined ? null : v;
    },
  };
}
