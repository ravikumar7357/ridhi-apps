/* A made-up database for the plan actions' tests: one tree, as the ERP's paths are, so a record and a field inside it are the same thing read twice.
 * A transaction that throws leaves nothing behind. `during` runs once, just before the first write: what somebody else saved at that moment. */
import { DryRun } from '../src/erp/dry-run.ts';

const copy = (v: any) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const canon = (v: any): string => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v ?? null));

export const NOW = Date.UTC(2026, 9, 13, 6, 0, 0);
/** `after`: [path, what somebody else saved] runs once, just after that path was read. */
export function planDb(start: any, o: { perms?: any; during?: (tree: any) => void; after?: [string, (tree: any) => void] } = {}) {
  let tree = copy(start), wrote = 0, during = o.during, after = o.after;
  const counters: Record<string, number> = {};
  const at = (t: any, p: string) => p.split('/').filter(Boolean).reduce((x, k) => (x == null ? undefined : x[k]), t);
  const put = (t: any, p: string, v: any) => { const ks = p.split('/').filter(Boolean), last = ks.pop()!; const box = ks.reduce((x, k) => (x[k] = x[k] && typeof x[k] === 'object' ? x[k] : {}), t); if (v == null) delete box[last]; else box[last] = copy(v); };
  const tx = async <T>(work: (sql: any) => Promise<T>, _email: string): Promise<T> => {
    const mine = copy(tree); let n = 0;
    const out = await work({ query: async (q: string, a: any[] = []) => {
      if (/rt_get/.test(q)) { const v = copy(at(mine, a[0])); if (after && after[0] === a[0]) { const f = after[1]; after = undefined; f(mine); } return [{ v: copy(a[1] && v ? Object.fromEntries(Object.entries(v).filter(([, r]: any) => r && r[a[1]] === JSON.parse(a[2]))) : v ?? null) }]; }
      if (/rt_cas/.test(q)) {
        if (during) { const f = during; during = undefined; f(mine); }
        if (canon(at(mine, a[0])) !== canon(JSON.parse(a[1]))) return [{ r: 'changed' }];
        put(mine, a[0], JSON.parse(a[2])); n++; return [{ r: '' }];
      }
      if (/next_no/.test(q)) return [{ n: (counters[a[0]] = (counters[a[0]] || 0) + 1) }];
      if (/advisory|set_config/.test(q)) return [{}];
      throw new Error('unexpected ' + q);
    } });
    tree = mine; wrote += n;
    return out;
  };
  const perms = async () => (o.perms === undefined ? { admin: true } : o.perms);
  return { deps: { tx, perms, now: () => NOW } as any, at: (p: string) => copy(at(tree, p)) ?? null, tree: () => copy(tree), writes: () => wrote,
    /** The same action through dry-run.ts: what it would have written, nothing being written. */
    dry: async (run: (d: any) => Promise<any>) => { const d = new DryRun(tx as any, () => NOW); await run({ tx: d.tx, perms, now: () => NOW }); return d.changes; } };
}

/* ---- made-up work ---- */
export const WHO = 'asha@example.test', KEY = 'AMZ-1__SKU-A', KEY2 = 'AMZ-1__SKU-B', NO = 'RFD-202610-001', PRN = 'PRN-202610-004';
export const P1 = { code: 'P1', name: 'Block Company' }, P2 = { code: 'P2', name: 'Second Prints' };
export const plan = (x: any = {}) => ({ orderNo: 'AMZ-1', sku: 'SKU-A', qty: 10, route: 'inhouse', printer: P1, print: { need: true }, at: '2026-10-12T05:00:00.000Z', ...x });
export const item = (metres: number, x: any = {}) => ({ sku: 'SKU-A', unit: 'm', pcs: 0, metres, print: { kind: 'fabric' }, extras: [], ...x });
export const vline = (keys: string[], meters: number, x: any = {}) => ({ kind: 'running', lineId: 'ln_new', flowPart: keys.map(k => k + '|body').join('+'), sku: 'FAB-1', meters, deliveryDate: '', notes: `AMZ-1 · SKU-A (PPC ${PRN})`, ...x });
export const work = () => ({
  pt_ppc: { [KEY]: plan(), [KEY2]: plan({ sku: 'SKU-B' }) },
  pt_flowDemand: { [KEY]: { fabricReady: { challan: NO } }, [KEY2]: { fabricReady: { challan: 'RFD-202610-009' } } },
  pt_accReserve: { [KEY]: { items: { Z: 1 } } } as any,
  pt_flowChallans: {} as any,
  pt_vendorChallans: {} as any,
  pt_flowPrintOrders: { [PRN]: { no: PRN, orderNo: 'AMZ-1', printer: P1, items: { [KEY]: item(5), [KEY2]: item(7, { sku: 'SKU-B' }) }, vo: { running: { code: 'P1', id: 'vpo_1', orderNo: 'VPO-261012-001' } } } } as any,
  pt_vendorOrders: { P1: { vpo_1: { id: 'vpo_1', orderNo: 'VPO-261012-001', vendorCode: 'P1', status: 'Placed', printerNote: 'kept', lines: [vline([KEY, KEY2], 12, { lineId: 'ln_old', deliveryDate: '2026-10-20' })] } } } as any,
});
export const challan = (x: any = {}) => ({ no: NO, date: '2026-10-12', orderNo: 'AMZ-1', vendor: P1, note: '', at: '2026-10-12T07:00:00.000Z',
  lines: [{ key: KEY, sku: 'SKU-A', print: { kind: 'fabric' }, fabric: 'Cotton', pcs: 0, metres: 5 }, { key: KEY2, sku: 'SKU-B', print: { kind: 'fabric' }, fabric: 'Cotton', pcs: 0, metres: 7 }], ...x });
