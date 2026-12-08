# Labour & making-time report — plan (7 Dec 2026)

Asked by Ravi: a new view in Reports & analysis showing, per article and per person,
how long each stage takes, how many pieces, and the quality, from data we already have.

## What the data says today (live ERP data, last 90 days, read only)

### Stitching (karigar Job Work) — `production.job_work` + `job_work_receipts`
Minutes per piece = 480 working minutes ÷ pieces one karigar handed in on a day
he worked on that one article only. "Ideal" = the top 25 % of karigar-days.

| Article | Karigars | Karigar-days | Pcs/day (median) | Pcs/day (top 25 %) | Min/pc (median) | Min/pc (ideal) | Reject % |
|---|---|---|---|---|---|---|---|
| Pillow Cover | 52 | 280 | 39 | 62 | 12.3 | 7.7 | 1.2 |
| Tablecloth | 48 | 252 | 18 | 33 | 26.7 | 14.4 | 0.4 |
| Quilt | 38 | 84 | 10 | 14 | 48.0 | 34.3 | 1.7 |
| Tissue Box Cover | 30 | 62 | 34 | 53 | 14.1 | 9.1 | 1.0 |
| Napkin | 33 | 62 | 30 | 86 | 16.0 | 5.6 | 0.4 |
| Placemat | 8 | 20 | 8 | 26 | 60.0 | 18.5 | 0.0 |
| Pillow Insert | 7 | 8 | 139 | 230 | 3.5 | 2.1 | 0.2 |
| Bag | 6 | 6 | 12 | 17 | 40.0 | 29.1 | 0.0 |
| Table Runner | 4 | 5 | 52 | 53 | 9.2 | 9.1 | 0.0 |

Issue → receive turnaround (all articles): median 0.2–0.3 day; Seat Pad 1.9, Oven Mitts 3.1.

### Stitching by colour (same rule, karigar-days on one article + one colour, ≥ 4 days)
⚠ = too few pieces a day to trust (part hand-ins), show as "not enough data".

| Article | Colour | Days | Min/pc (median) | Min/pc (ideal) |
|---|---|---|---|---|
| Pillow Cover | Olive Green | 4 | 7.9 | 6.7 |
| Pillow Cover | Peacock Blue | 6 | 8.6 | 6.2 |
| Pillow Cover | Light Steel Blue | 17 | 10.2 | 8.0 |
| Pillow Cover | Asparagus Green | 38 | 10.8 | 8.6 |
| Pillow Cover | Dark Salmon Pink | 23 | 12.0 | 9.7 |
| Pillow Cover | Coral Pink | 8 | 12.6 | 11.7 |
| Pillow Cover | Emerald Green | 28 | 16.0 | 16.0 |
| Pillow Cover | Basil Green | 7 | 16.0 | 10.9 |
| Pillow Cover | Mughal Buta Blue | 7 | 16.6 | 8.6 |
| Pillow Cover | Yellow Citrine ⚠ | 4 | 60.0 | 29.1 |
| Pillow Cover | Aquamarine Blue ⚠ | 4 | 120.0 | 33.1 |
| Tablecloth | Pink Sapphire | 4 | 19.6 | 13.5 |
| Tablecloth | Agate Green | 8 | 21.3 | 9.8 |
| Tablecloth | Apatite Blue | 12 | 24.0 | 22.6 |
| Tablecloth | Asparagus Green | 7 | 24.0 | 23.4 |
| Tablecloth | Indigo Blue | 8 | 25.3 | 20.6 |
| Tablecloth | Oak Brown | 10 | 36.9 | 24.3 |
| Tablecloth | Bubblegum Pink ⚠ | 5 | 120.0 | 48.0 |
| Tablecloth | Ruby Red Stripe ⚠ | 4 | 160.0 | 87.3 |
| Tablecloth | Basil Green ⚠ | 4 | 480.0 | 384.0 |
| Quilt | Mughal Buta Blue | 7 | 40.0 | 36.9 |
| Quilt | Dark Salmon Pink | 4 | 41.7 | 21.6 |
| Quilt | Basil Green | 4 | 41.7 | 34.3 |
| Quilt | Light Steel Blue | 13 | 48.0 | 30.0 |
| Quilt | Asparagus Green | 5 | 48.0 | 34.3 |
| Quilt | Columbia Blue | 5 | 48.0 | 43.6 |
| Quilt | Flamingo Pink | 5 | 48.0 | 34.3 |
| Quilt | Queen Blue | 4 | 73.8 | 40.0 |
| Tissue Box Cover | Basil Green | 8 | 6.2 | 2.9 |
| Tissue Box Cover | Taupe | 6 | 10.3 | 9.7 |
| Tissue Box Cover | Light Steel Blue | 12 | 14.3 | 14.1 |
| Tissue Box Cover | Pink Sapphire | 4 | 16.0 | 15.2 |
| Napkin | Agate Green | 6 | 8.6 | 6.3 |
| Napkin | Emerald Green | 5 | 10.0 | 10.0 |
| Napkin | Forest Green Stripe | 4 | 20.0 | 20.0 |
| Napkin | Oak Brown | 7 | 30.0 | 20.0 |
| Pillow Insert | White | 8 | 3.5 | 2.1 |

Reading: within one article colours differ up to 2×, most likely the design behind the colour
(stripes, borders, print direction), not the colour itself. Standard minutes stay at article level;
a colour figure is shown only with ≥ 8 karigar-days.

### Printing — `production.vendor_orders` + `vendor_sent`
Days from order date to goods sent: RBP-Bagru median 19 (best 25 %: 8), Choudhary Hand Block 26 (12),
A R Textile 27 (20). **To check:** whether `vendor_sent` is printer → us or us → printer.

### QC — `production.qc_checks`
7 regular checkers, 320–620 pieces per working day, rejects 0.0–1.1 %.

## Limits (be honest in the screen)
- Times are **calendar elapsed**, not hands-on minutes. A karigar on two articles in a day is left out
  of the per-minute figure; part-days and absence are not known (no attendance link yet).
- `article_type` has blanks and odd values ("Article", "Home and Kitchen"): shown as "Not set".
- Too few days (< 5) → show "not enough data", never a made-up standard.
- No standard minutes (SMV) exist anywhere in the app today.

## Three views (Ravi, 7 Dec)
1. **Printer view — built first** (`reports/labour-printers.js`, door `core.labour_printer_deliveries`):
   printer → running/cut → fabric → colour. Per level: deliveries, qty (pcs for cut, metres for running),
   days order → delivered (usual + ideal), late % against the line's due date, % taken in, days until our side
   took it in; plus "Taken in by" per receiver. Source: `vendor_order_lines.deliveries` (printer's portal entry)
   and its `ok` (our acceptance: at, by, qty). Fabric: line's own, else SKU master. QC rejects per printer: later
   (QC rows do not name the printer).
   First look (orders of last 90 days): RBP-Bagru cut 693 deliveries, 9 days usual / 3 ideal, 56 % late;
   Choudhary cut 14 / 9, 60 % late; A R Textile cut 10.5 / 7, 38 % late; most taken in within 0–1 day.
2. **Article view** — product type → colour → stage (below), plus how often each is ordered; embroidery and
   quilt filling still to be found.
3. **Person view** — karigar, QC checker, receiver, filler: pieces/day, time, reject %.

## Article view layout: Product type → Colour → Stage
Open a product type, it lists its colours; open a colour, it shows one row per stage:

| Stage | Pieces (90 d) | Median | Ideal (best 25 %) | Unit | Reject / waste % |
|---|---|---|---|---|---|
| Printing | sent back | days order → back | | days | — |
| Cutting | cut | pcs per cutting day | | pcs/day | fabric waste % |
| Stitching | received | min per piece | | min | karigar reject % |
| QC | checked | pcs per checker-day | | pcs/day | QC reject % |
| Packing / FBA | later | | | | |

Example, Pillow Cover → Emerald Green: Cutting 6,886 pcs, 269/day (ideal 498) · Stitching 16 min/pc
(ideal 16), reject 1.4 % · QC 50/checker-day (ideal 100), reject 2.3 %.

Gaps found while building it:
- Printing links to a colour for only a few lines (sent qty joined to the order line by line id); needs the
  colour/SKU on each printer receipt.
- Cutting has no cutter name (only who typed it), so it is pcs per day for the whole cutting table.
- QC "per checker-day" counts only that colour, so it is low when a checker mixed colours that day;
  the per-person screen uses all colours.

## How each figure is calculated (one rule per stage)

| Stage | Start | End | Pieces | Person | Quality |
|---|---|---|---|---|---|
| Printing | vendor order date | each `vendor_sent` / challan receive | qty | printer | QC rejects whose order came from that printer |
| Cutting | `cutting.cut_date` | — (one-day job) | pieces, fabric used/waste | `added_by` (needs a cutter field) | waste % |
| Stitching | `job_work.issue_date` | each receipt `at_time` | received_pieces | `emp_name` | rejection_pieces ÷ (received + rejected) |
| QC | — | `qc_checks.date` | checked | `checked_by` | rejected, spotting, alteration |
| Packing | scan session start | session end | pieces packed | packer | wrong-scan count |
| FBA | pack | `fbaAcceptedAt` | pieces | `fbaAcceptedBy` | returns |

Per person per day:
- **Output** = pieces finished that day.
- **Standard minutes earned** = Σ pieces × standard min/pc for that article and stage.
- **Efficiency %** = standard minutes earned ÷ 480 × 100 (480 until attendance is linked).
- **Quality %** = 100 − reject %.

**Standard minutes** start as the "ideal" (top 25 %) figure from the last 90 days, recalculated each
month, and can be overwritten by Ravi in one small master (article × stage → minutes).

## Steps
1. Reports & analysis → new view "Labour & making time" (read only): article table + karigar table + printer table, date filter, Excel.
2. Standard-minutes master (Ravi edits; defaults from data).
3. Efficiency per person per day.
4. Add a cutter name to cutting, packer to packing summary, attendance link (later).

Error handling: a read that fails shows "Could not load — try again" on the view; never a 0 that looks real.

## The Labour page (Ravi, 7 Dec: "mujhe ek complete page alag chahiye")
- **Where:** Reports & analysis → **Labour** (tab key `lbr`). Admin only: the three database doors (`core.labour_making_time`, `labour_printer_deliveries`, `labour_people`, each with Se–Tak dates, up to 366 days) refuse anyone who is not an admin; no role bundle hands the tab out.
- **Page:** summary cards on top (printers, deliveries, days to deliver, late %, people, pieces, reject %), tabs **Articles / Printers / People / Printer score**, one Se–Tak range for all, quick buttons (Is hafte, Pichle 30 din, Is mahine, Pichle mahine, Pichle 90 din), **Excel (CSV) download** of the open tab.
- **Printer score (out of 100):** speed 40 (fastest printer's usual days ÷ this printer's, same kind) + on time 30 (100 − late %) + quality 30. Quality is **pending**: QC does not yet note which printer a reject belongs to, so today the score is worked out on the 70 measurable points and shown out of 100. Cut and running are ranked separately. Under 5 deliveries = "data kam", no rank.
- **Next (agreed, not built):** QC reject-reason drop-down that links printing rejects to the printer (fills quality 30), fabric from the SKU master on cut lines, how often each article is ordered, embroidery / quilt filling, due-date rule for running lines.
- **Undo:** remove the `lbr` tab and `reports/labour-page.js`; the old `(int)` database doors can be dropped once the page is live.
- **Printer data source (found 8 Dec):** the lines' `deliveries` list stops on 15 Oct 2026; since then the printer's goods are `vendor_sent` rows. The printers door reads both (a line with a deliveries list is read from the list only, so nothing counts twice). For the newer rows our side's acceptance (date, person) is not kept, so "Taken in %" and "Days to take in" are empty for them until the receive step records it.
