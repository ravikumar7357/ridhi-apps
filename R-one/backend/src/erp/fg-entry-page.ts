/* THE FINISHED GOODS ENTRY'S CHECKS, FROM THE PAGE'S OWN CODE (9 Dec). Not a copy of the rules: the page's own
 *   fgiRecvOrderCheck   which order a receipt is against, console or external, and whether more came than was ordered
 *   fgiOutOrderCheck    which orders an issue's pieces leave for (oldest first, Amazon first for FBA), or "not for an order"
 *   fgaIssueRefusal     the STORE SHARES: stock is shared between Custom orders, FBA (Replenishment's need and the FBA lists) and
 *                       Excess, and an issue may take only the order's own Custom pieces plus Excess
 * run over the Order Console's lines and the sales orders from the registers cache (at most 30 s old), THIS SKU's ledger rows read
 * fresh inside the action's transaction (the other SKUs' rows from the cache), and the settings document pt_fgiSettings read fresh
 * (the website-hold figures `_shopHold`, Replenishment's noted need `_fbaNeed`, the FBA lists `_fbaLists`). A rule changed in the ERP
 * changes here with the next page release. Shares the page and its registers with the Job Work checks (job-work-page.ts).
 *
 * WHAT THE SERVER CANNOT KNOW (said, not hidden): the page's switches live on each PC (localStorage) and, for everybody, in
 * config/flags.fgNewPage. The server runs the DEFAULT, which is ON: the shares are enforced. The figures the shares need are noted
 * by the page itself (Shopify Orders → Fetch orders; Replenishment). When they are missing the page's own words say so and an issue
 * can only take the pieces of the order it names — the same as on the page. */

import type { Sql } from '../lib/pg.ts';
import type { PageApp } from './page-code.ts';
import { txKit, valuesOf } from './actions/tx-kit.ts';

/** Pieces about to leave the store. `shoot`: they are for the photo shoot, which has pieces of its own (page: fgaIssueShortWhy). */
export interface ShareWant { sku: string; qty: number; orders: { orderNo: string; qty: number }[]; shoot?: boolean }
export interface FgEntryChecks {
  recvOrderCheck: (skuRows: any[], v: any) => Promise<any>;
  outOrderCheck: (skuRows: any[], v: any) => Promise<any>;
  shareRefusal: (sql: Sql, skuRows: any[], wants: ShareWant[]) => Promise<string>;
}

const uc = (v: unknown) => String(v == null ? '' : v).trim().toUpperCase();

/** The parts of pt_fgiSettings that fgaIssueRefusal reads (inventory/fg-shop-hold.js, fg-store-alloc.js, fba-lists.js, fg-photoshoot.js, fg-shoot-requests.js). */
export const SHARE_PARTS = ['_shopHold', '_fbaNeed', '_fbaLists', '_photoshoot', '_photoshootAllot', '_shootReqs'] as const;

export class FgEntryPage implements FgEntryChecks {
  private base: { ready(): Promise<PageApp> };
  private data: () => Record<string, any>;
  constructor(base: { ready(): Promise<PageApp> }, data: () => Record<string, any> = () => ({})) { this.base = base; this.data = data; }

  recvOrderCheck = async (skuRows: any[], v: any) => {
    const app = await this.base.ready();
    if (!app.has('fgiRecvOrderCheck')) throw new Error('this release of the page has no fgiRecvOrderCheck');
    app.set('FGI', { rows: skuRows });
    return app.call('fgiRecvOrderCheck', v);
  };

  outOrderCheck = async (skuRows: any[], v: any) => {
    const app = await this.base.ready();
    if (!app.has('fgiOutOrderCheck')) throw new Error('this release of the page has no fgiOutOrderCheck');
    app.set('FGI', { rows: skuRows });
    return app.call('fgiOutOrderCheck', v);
  };

  /** '' = the issue may go ahead, else the page's own sentence. Throws only when the figures could not be read. */
  shareRefusal = async (sql: Sql, skuRows: any[], wants: ShareWant[]) => {
    const app = await this.base.ready();
    if (!app.has('fgaIssueRefusal')) throw new Error('this release of the page has no fgaIssueRefusal');
    /* The whole settings document can be some seconds old; the parts the shares are worked out from are read by their own paths, which are always fresh:
     * the pieces kept for website orders and their releases, Replenishment's need, the FBA lists, and what is set aside for the photo shoot. */
    const t = txKit(sql), held = await t.get('pt_fgiSettings'), settings: Record<string, any> = held && typeof held === 'object' ? { ...held } : {};
    for (const k of SHARE_PARTS) { const v = await t.get('pt_fgiSettings/' + k); if (v == null) delete settings[k]; else settings[k] = v; }
    // every SKU's rows from the cache, except the SKUs of this issue, whose rows are the fresh ones
    const mine = new Set(wants.map(w => uc(w.sku)));
    const rest = valuesOf(this.data().pt_fgiLedger).filter(r => r && !mine.has(uc(r.sku)));
    app.set('FGI', { rows: rest.concat(skuRows), set: settings });
    app.set('FGA_SALES' as any, { rows: valuesOf(this.data().pt_salesOrders), err: '' });
    return String(app.call('fgaIssueRefusal', wants) || '');
  };
}
