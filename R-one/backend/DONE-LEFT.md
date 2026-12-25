# What is done and what is left (25 Dec 2026)

All backend code is meant to be in `main` (folder `R-one/backend`). The matching ERP page changes are only on branch `erp-screens-2`: on `main` the page
is published to staff by itself. Nothing here switches a save of the live ERP over to the server.

**Being in main is not being live.** Do not press "Run workflow" on the backend deploy before the memory is measured (below) and the owner says yes.

## What works now

- The server has its own version of most ERP saves and screens. On the **Test page** the ERP saves as before and, beside that, asks the
  server "what would you write / show?" and notes *same* or *differs* (Change history → Server check). The live page never asks.
- **Go-back switch**: one row in the database sends everything back to the old way. See `GO-BACK.md`.
- **Check on one PC** with real data, reading only: `tools/pc-check.mjs`, see `PC-CHECK.md`. First run 25 Dec, result below.
- **Order Console from the server**: prepared, switched off. See `ORDER-CONSOLE-LIVE.md`.

Type check and all backend tests pass. Of the 199 page test files 8 do not pass: `live-test`, `meera-circle-search`, `page-registers` and
`ppc-production-page` failed before this branch too; `prod-test`, `tabs-test`, `fabric-master-test` and `shop-test` need files or Python that
this PC does not have.

All tests use made-up data. No save of this branch has been tried on the real database.

### First check on real data (25 Dec, 16:18 to 16:34 IST, this branch's server on one PC, the published Test page of dev `60b71bd`)

| Screen | Rows | Last result |
|---|---|---|
| Order Console | 2,927 | same |
| Sales orders | 3,244 | same |
| PPC | 3,235 | same |
| Production flow | 903 | same |
| Quality control | 689 | same |
| Reserved stock | 126 | same |

- Flow, QC and PPC first showed differences (PPC three times, each time on other orders). People were working: the page still held lists from a few
  minutes before. After a reload with nothing saved in between, all were the same. Default filters only; one run.
- The first answer of a screen took 4 to 24 seconds, the next ones about 0.1 second.
- **Memory: up to 551 MB**, with more room allowed than the live server has (384 MB). Node uses more when it may, so this is not yet proof that it does
  not fit; it must be measured at the live limit before any of these screens is switched on there.
- This PC's connection to the database dropped a few times; those questions counted as "not compared".

## How much is connected

Counted on 25 Dec, by lines of page code that write (one line can serve several jobs, so this is not a percentage of the work).

| | Total | Connected (compare only) | Not connected |
|---|---|---|---|
| Lines that write to the database | 360 | 198 | 124 have no server action, 5 are partly connected, 5 have an action that is not asked yet, 28 are internal, vendor sign-in or untraced |
| Lines that write to Firestore | 62 | 7 | 39 (the rest are wrappers and automatic snapshots) |
| Screens that read | | 26 | 3 have a server read but no page side, 18 have no server read |

## Saves that still need a server action (largest first)

1. Sales order: save, place, send back, delete (`raise-sales-order.js`), and a line's size / colour / date (`sales-orders.js`).
2. Shopify production: the automatic sync, close shipped (`bucket-excel.js`), returns, the bucket itself.
3. Approve or reject extra pieces a printer entered (`flow-receive.js`).
4. Printers: approve a change of printer, capacity, "ask for now", order-driven RFD, daily challan.
5. Finished goods: store allocation, photoshoot, printer ledger, parts of FBA repeat and scanning.
6. Replenishment records that are still Firestore documents: packing lists, MSL, launches, follow-ups, article review.
7. Access rights, recycle-bin restore, listing alerts, "fill from look-alikes", pictures of B2B orders.

## To solve before any save goes live

- **Fresh lists.** An action that uses a whole list may work from a copy up to about 15 seconds old. Must be closed for Finished Goods first.
- `rfd-challan`, `receive-challan` and `due-receive` do not check a section right on the server; `rfd-challan` takes no plan lock.
- `shopify-production` is not told which lines the production flow owns.
- Memory: the test server's 256 MB cannot hold all the heavy screens. The five newest reads are therefore not switched on there by default
  (vendor pay, payouts, finished goods, store shelf, customer orders); `pc-check` does switch them on.

## What changes on the live system when this branch is deployed

1. The go-back switch is read at start-up and while running. If the database does not answer within 3 seconds, jobs and saves on the server wait.
2. The order job counts the hour of the clock change (1 Nov) correctly and logs lines it drops.
3. `shared/erp-data/layer.js`: when the server answers "old way" before it began to save, the page saves straight to the ERP data, as it always did.
4. `Sellora/backend/ReplSnap.gs`: one writer at a time. Deployed by hand from the office PC; look at the row `owner:fba-inventory` first.
5. An old account with full access and no list of screens is given more sections by the server (only names the page itself has).

## Faults found in the live page (not changed: each needs the owner's yes)

- The Receive box: a second Save can overwrite another person's receipt.
- A dialog closed by the end of another dialog's save. Repaired on the Test page only.
- Cut-to-size challan takes the metres twice; the fabric issue split window can issue twice.
- An alteration return can be stored with the date "NaN".
- Editing a fabric-issue row in the store drops its order and cutting fields.
- "Apply recipe" empties zip and ruffle figures.
- Vendor orders can be overwritten from an old copy of the screen; giving a line to the same printer again loses dispatched pieces.
- Uploading a projection of more than about 1,998 SKUs fails.

## Questions for the owner

- Does the replenishment data (and Shopify marks, minutes of meeting) move out of Firestore?
- Bulk entry: save the good lines, or nothing when one line is wrong? Only whole pieces in purchase orders?
- Do the removed Purchase Order and India Stock tabs come back?
- May somebody who is not an admin save pay rates and advances? The page says yes, the server says admin only.
- What do old accounts with "all screens" and no list keep?
- The old fabric ledger and the one-off cloth load of 17 Dec: keep or drop?
- Do access rights and restoring from the recycle bin ever move to the server?
- More memory for the live server: 512 MB instead of 384 MB costs ₹0 if the Droplet has 600 MB free.
