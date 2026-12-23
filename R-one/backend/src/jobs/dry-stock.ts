/* THE DRY STOCK HANDOVER (23 Dec 2026). While Apps Script owns `fba-inventory`, the stock table is frozen at the backend's last write
 * (21 Dec), so a dry repl-snap built from it can never match the live snapshot. A dry inv-stock run therefore leaves its freshly computed
 * rows HERE, in this process's memory, and the dry repl-snap builds from them. Nothing is stored: a restart forgets it.
 *
 *   inv-stock (dry)   begin() -> put(brand, rows, at) for each brand that passed every check -> end()
 *   repl-snap (dry)   settle(brand): waits for a run that is still going, up to a limit; then the store given by overlay() answers getStock
 *                     with these rows, while they are fresh. No fresh rows = the table, and the report says so (`stockFrom`).
 *
 * Both jobs in 'write': the same object is only a SIGNAL. inv-stock calls begin() / done() / end() and never put(); repl-snap calls settle()
 * and then reads the table, never the overlay. So the snapshot of a tick waits for the stock of that tick. The signal is a help, not the
 * guard: repl-snap also refuses to write from stock older than an hour (a stock run that failed, or that has not started yet).
 *
 * standalone.ts builds it only when both jobs are in the SAME mode, 'dry' or 'write'. */

import type { Brand, InventoryStore, StockSet } from '../lib/inventory-store.ts';

export interface StockOrigin { source: 'dry-run' | 'table'; at: string | null }

export interface DryStockOpts {
  now?: () => number;
  /** rows older than this are not used (the snapshot runs on the same 3-hour tick as the stock) */
  maxAgeMs?: number;
  /** the longest settle() waits for a stock run that is still going */
  waitMs?: number;
}

export class DryStock {
  private held = new Map<Brand, { rows: Record<string, unknown>[]; at: string }>();
  private pending = new Set<Brand>();
  private waiters = new Set<() => void>();
  private now: () => number;
  private maxAgeMs: number;
  private waitMs: number;

  constructor(o: DryStockOpts = {}) {
    this.now = o.now ?? Date.now;
    this.maxAgeMs = o.maxAgeMs ?? 60 * 60_000;
    this.waitMs = o.waitMs ?? 4 * 60_000;
  }

  /** A stock run starts for these brands: what was held for them is dropped, so a failed run can never pass old rows off as new. */
  begin(brands: readonly Brand[]): void { for (const b of brands) { this.held.delete(b); this.pending.add(b); } }
  /** Dry runs only: the rows of a run that wrote are in the table. */
  put(brand: Brand, rows: Record<string, unknown>[], at: string): void { this.held.set(brand, { rows, at }); this.done(brand); }
  /** This brand is finished (written, failed or refused): whoever waits for it stops waiting. */
  done(brand: Brand): void { this.pending.delete(brand); this.wake(); }
  /** The run is over, however it ended. */
  end(): void { this.pending.clear(); this.wake(); }
  private wake(): void { for (const w of [...this.waiters]) w(); }

  private fresh(brand: Brand): { rows: Record<string, unknown>[]; at: string } | null {
    const h = this.held.get(brand);
    if (!h) return null;
    const age = this.now() - Date.parse(h.at);
    return age >= 0 && age <= this.maxAgeMs ? h : null;
  }

  /** Wait until the run that is going has an answer for this brand (or the limit passes). Never throws. */
  async settle(brand: Brand): Promise<void> {
    if (!this.pending.has(brand)) return;
    await new Promise<void>(resolve => {
      const finish = () => { clearTimeout(timer); this.waiters.delete(check); resolve(); };
      const check = () => { if (!this.pending.has(brand)) finish(); };
      const timer = setTimeout(finish, this.waitMs);
      this.waiters.add(check);
    });
  }

  /** The same store, except that getStock answers the fresh dry rows when there are any. `seen` is told where each answer came from. */
  overlay(store: InventoryStore, seen: (brand: Brand, from: StockOrigin) => void = () => {}): InventoryStore {
    const getStock = async (brand: Brand): Promise<StockSet> => {
      const h = this.fresh(brand);
      if (h) { seen(brand, { source: 'dry-run', at: h.at }); return { rows: h.rows, at: h.at }; }
      const s = await store.getStock(brand);
      seen(brand, { source: 'table', at: s?.at ?? null });
      return s;
    };
    return new Proxy(store, {
      get(target, key) {
        if (key === 'getStock') return getStock;
        const v = Reflect.get(target, key, target);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
  }
}
