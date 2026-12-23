/* WHEN THE INVENTORY JOBS THAT FOLLOW EACH OTHER RUN (23 Dec 2026), India time, every 3 hours from midnight: 0, 3, 6 … 21.
 *
 * Fixed times, not "every 3 hours": that is counted from the start of the server, so each deploy moved it. After the deploy of 23 Dec the
 * stock ran 52 minutes after Apps Script's, on every round, and a dry compare counts only under 20 minutes (repl-snap-job.ts, `comparable`).
 *
 * Apps Script (InvSync.gs, invSlots) starts up to 10 minutes past the same hours and wrote its snapshot 14 to 17 minutes past them (21 and
 * 23 Dec, three rounds seen). So:
 *   :10  shipments   about 4 minutes; the stock reads what they wrote
 *   :20  stock       about 4 minutes; after Apps Script's snapshot, so that new is compared with new
 *   :21  snapshot    waits for that stock run (dry-stock.ts); a minute later so that the stock run has always begun
 * A round that Apps Script skips or finishes much later (it loads orders first in some rounds) is simply not `comparable`. */

export const SHIPMENTS_SCHEDULE = '10 */3 * * *';
export const STOCK_SCHEDULE = '20 */3 * * *';
export const SNAPSHOT_SCHEDULE = '21 */3 * * *';
