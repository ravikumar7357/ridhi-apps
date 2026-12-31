# New printer, receiver and gate screens

Asked by Ravi, 31 Dec. Approved designs (made-up data): `C:\AMAZON\vendor-page-design\local\`.
Vendor page replaces the Vendor Portal. Receiver's page replaces the office's Printer's view. Gate is a new page.
Copy the designs as they are, on real data. Behind switches, default off. Dev site only; live untouched.

## Ravi's decisions (31 Dec)
1. A printer may not send more than the cloth they confirmed, for challans with a printer copy. Older orders keep today's limit.
2. Only the new Receiver's page asks for a GIE. Other receive buttons stay as they are. The guard can enter goods with no challan.
3. Keep "Change my PIN", "RFD fabric request" and the printer's own delivery dates as small links. No Undo: ask "Are you sure?" first. Extra quantity is approved by admins only.
4. The Gate page is for admins and whoever has the `flchl` right. No new right and no Sellora change.

Deliberately not carried over: "+ New order", the printer's Excel report, Edit order, goods outside orders, "move to rejected".

## Rules for the code
- Source paths are under `src/app/`. New files are listed in `src/app/ORDER`. Prefixes: `vpg*` vendor page, `rcv*` receiver, `gat*` gate. CSS and listeners stay inside each pane.
- Switches `vendorPageNew`, `receiverPageNew`, `gatePage`, copied from `masters/master-page.js:66-79`. Off = today's screen exactly.
- Keep the `vend` tab and draw inside it, so the delay-mail link `#vend?printer=…&late=1` (core/nav.js) and the reject bell (core/friendly.js) still work.
- Cancelled and held orders stay hidden: `vpVisible`, `vpPortalRows`, `flowVpHoldApply`.
- Do not touch permissions, printer sign-in, the live-copy cache or any banner comment.
- No Git commits, pushes, deploys or live reads.

## Saves to reuse
| Button | Save |
|---|---|
| Cloth received / use the fabric you hold | `pclReceive` (portal/printer-cloth.js), then `plCopyMark`, `plCopyMarkLines` |
| Send and make challan | One new `ptPatch` saving the challan and its sent batches together. Keep record shapes (vendor-portal.js ~1153, ~1213) and the extra-needs-approval split (`vpVsSplit`) |
| Cancel delivery | Strike off as `vpVsDel`, never delete; only if nothing received or approved |
| Receive | `flowDueRecvSave` then `flowVoProgSync`, as `vprReceiveLine`. No other receipt writer |
| Reject with reason | as `vprReject`, same reason list, any printer |
| Approve / refuse extra | `flowExtraAnswer`, admins |
| All printers' pending | `vprPendingAll`, `vprReceiveFor` |

## New stored data
`pt_gateEntries/<GIE no>`, `pt_vendorIssues/<code>/<id>`, `pt_vendorIssuePhotos/<code>/<id>`.
Needs `ERP-DB/changes/015_*.sql` (rights copied from 014's pattern, and register the lists in `core.sy_list`). Written here, run only by Ravi.
GIE number: `flowServerNo` with `flowClaim`. New receipts and rejects carry GIE and delivery number; old batches are grouped by printer and time, labelled "older".

## Money and stock safety
- A receipt can never exceed sent minus received minus rejected.
- "Receive all" saves line by line, stops at the first failure, says what went in, re-reads before a retry.
- A retry or double click never saves twice.
- Held challans stay visible; confirming them uses fabric in the Printer Ledger.
- In UAT mode only, an office admin may "act as this printer" so the buttons can be tried. Never outside UAT.

## Slices
1. Switches, empty panes, scoped CSS. Test `page-switches`.
2. Read-only `vendors/portal/vendor-lines.js`: real orders, challans, batches, receipts in the design's shape. Totals equal `vpRecvOf` and `vprPendingAll`.
3-5. Vendor page: looking, cloth received, send/cancel/print (`vendor-page`, `vendor-page-send`).
6. Gate page (`gate-page`).
7. SQL 015.
8-10. Receiver: looking, receive/reject against GIE, extra approvals, cloth issues (`receiver-page`, `receiver-page-save`).
11. UAT-mode walk-through, review.

Every new suite must fail on a deliberately broken copy. `prod-test` counts the menu links; adding Gate changes that number.

## Record shapes (all three screen builders use exactly these)
- `pt_gateEntries/<no>`: `{ no, kind: 'greige'|'printer'|'accessory', status: 'Open'|'GRN done', flag: '', at (UTC ISO), by, vendorCode ('' unless printer), sent ('challanNo,challanNo' or '' if written by hand), values: { printer, invoice, meters, mDesigns, pieces, pDesigns, ...fields of the design for that kind } }`
- Receipts and rejects made on the new receiver page also carry `gie: <no>` and `challan: <delivery challan no or ''>`.
- `pt_vendorIssues/<code>/<id>`: `{ id, at, by, about (challan or order id, or ''), recvDate, items: [{ fabric, type, note }], photos: [photoId], status: 'Open'|'Answered', reply, replyAt, replyBy }`
- `pt_vendorIssuePhotos/<code>/<id>`: `{ data }` (small compressed image, as the design does).

## Who owns which files
- Vendor page: `vendor-page*.js`, vendor-portal.js, daily-challan.js, printer-cloth.js, tests `vendor-page*`.
- Receiver page: `receiver-page*.js`, printer-receive.js, flow-receive.js, tests `receiver-page*`.
- Gate: `gate-page*.js`, `ERP-DB/changes/015_*`, tests `gate-page*`, the menu-link count in prod-test.
- `ORDER`, `index.html`, `styles.css`: shared; add only your own lines with small edits, re-reading first.
