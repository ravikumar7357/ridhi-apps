/* Lane orders: the shared fake database with core.rt_get's own filter on top. The real one keeps a row of a register only when the field is EXACTLY
 * the value asked for ('b2b-1' is not 'B2B-1'); the shared fake leaves the filter out, which hides a missed row. `reads` counts them by register. */
import { fakeTxDb } from './fake-tx-db.ts';

export function exactDb(start: Record<string, any>) {
  const db = fakeTxDb(start), reads: Record<string, number> = {};
  const tx = <T>(work: (sql: any) => Promise<T>, email: string) => db.tx(sql => work({ query: async (q: string, p: any[]) => {
    const out: any = await sql.query(q, p);
    if (!q.includes('rt_get')) return out;
    const reg = String(p[0]).split('/')[0]; reads[reg] = (reads[reg] || 0) + 1;
    if (p[1] == null || !out[0].v) return out;
    const want = JSON.stringify(JSON.parse(p[2]));
    return [{ v: Object.fromEntries(Object.entries<any>(out[0].v).filter(([, r]) => r && JSON.stringify(r[p[1]]) === want)) }];
  } }), email);
  return { ...db, tx, reads };
}
