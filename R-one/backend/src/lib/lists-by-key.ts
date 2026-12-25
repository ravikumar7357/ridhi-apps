/* THE ERP LISTS WITHOUT THE DATABASE PASSWORD (25 Dec), for the check on the owner's PC (tools/pc-check.mjs): the same reading functions
 * registers-cache.ts calls over the direct link, called over Supabase's web address with the server key.
 *
 * It knows exactly the three questions the cache asks. Any other text is refused, so nothing can be saved through it. Used only when
 * LISTS_BY_KEY=on and there is no DATABASE_URL; the live server has a direct link and never uses this. */

/** What registers-cache.ts needs of a database link (PgDb has it too). */
export interface ListsLink {
  withClient<T>(work: (c: ListsClient) => Promise<T>): Promise<T>;
}
export interface ListsClient {
  query(text: string, params?: any[]): Promise<{ rows: any[] }>;
}

const CALL_MS = 65_000;
/** the cache's own transaction lines: over the web each call is its own transaction, so there is nothing to do */
const NOTHING = /^(begin read only|commit|rollback|select set_config\('(statement_timeout|request\.jwt\.claims)', .+, true\))$/;
export const CHANGES = 'select core.rt_changes($1, $2) as a';
export const BUILD = 'select core.rt_upto() as u, core.rt_build($1) as v';
export const VALUE = 'select core.rt_upto() as now, least(core.rt_upto(), core.rt_list_upto($1)) as u, core.rt_value($1) as v';

export class ListsByKey implements ListsLink {
  private url: string;
  private key: string;
  private f: typeof fetch;
  constructor(url: string, key: string, f: typeof fetch = fetch) { this.url = url.replace(/\/+$/, ''); this.key = key.trim(); this.f = f; }

  private async rpc(fn: 'rt_upto' | 'rt_list_upto' | 'rt_value' | 'rt_build' | 'rt_changes', args: object, stop: AbortSignal): Promise<any> {
    const r = await this.f(`${this.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: this.key, ...(this.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + this.key } : {}), 'Content-Type': 'application/json',
        'Content-Profile': 'core', 'Accept-Profile': 'core' },
      body: JSON.stringify(args),
      signal: AbortSignal.any([stop, AbortSignal.timeout(CALL_MS)]),
    });
    const text = await r.text();
    if (!r.ok) {
      let why = '';
      try { why = String(JSON.parse(text).message || ''); } catch { /* a gateway's page: the number says enough */ }
      throw new Error(`${fn}: database ${r.status}${why ? ': ' + why.slice(0, 160) : ''}`);
    }
    return text ? JSON.parse(text) : null;   // cut short = not JSON = this list fails and keeps its last copy
  }

  async withClient<T>(work: (c: ListsClient) => Promise<T>): Promise<T> {
    const stop = new AbortController(), s = stop.signal;
    const mark = (v: any): number => {
      if (v == null || !Number.isFinite(Number(v))) throw new Error('the database gave no change mark');
      return Number(v);
    };
    const client = {
      query: async (text: string, params: any[] = []): Promise<{ rows: any[] }> => {
        if (NOTHING.test(text)) return { rows: [] };
        const p = params[0];
        if (text === CHANGES) return { rows: [{ a: await this.rpc('rt_changes', { p_reg: p, p_upto: params[1] }, s) }] };
        /* The marks are asked BEFORE the list. These are separate calls, not one moment: a list newer than its mark only means hearing of
         * a record twice; a mark newer than its list would lose one. */
        if (text === BUILD) {
          const u = mark(await this.rpc('rt_upto', {}, s));
          return { rows: [{ u, v: await this.rpc('rt_build', { p_path: p }, s) }] };
        }
        if (text === VALUE) {
          const held = mark(await this.rpc('rt_list_upto', { p_reg: p }, s)), now = mark(await this.rpc('rt_upto', {}, s));
          return { rows: [{ now, u: Math.min(now, held), v: await this.rpc('rt_value', { p_path: p }, s) }] };
        }
        throw new Error('lists-by-key: this link only reads the ERP lists');
      },
      end: async () => { stop.abort(); },   // the cache gave up on this list
    };
    return work(client);
  }

  /** For /health, as PgDb.ping. */
  async ping(): Promise<{ ok: boolean; ms: number; error?: string }> {
    const t0 = Date.now();
    try { await this.rpc('rt_upto', {}, AbortSignal.timeout(10_000)); return { ok: true, ms: Date.now() - t0 }; }
    catch (e: any) { return { ok: false, ms: Date.now() - t0, error: String(e?.message || e).slice(0, 120) }; }
  }
}
