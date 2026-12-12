# Create Listing — "Flat File Pro" (manager's spec, 30 Nov 2026)

Create Listing's start has two cards:

- **A · From our SKU (existing)**: the clone, a new colour or size in one of our families (`create-listing.js`, unchanged).
- **B · New — from competitors**: a product we do not sell yet (`create-new.js`, every name `cn` / `CN`).

Nothing in either is sent to Amazon by Sellora except through **Check with Amazon → approve** (the one send path); the test site
never sends.

## Phase 1 — B · New, from competitors

1. **B1 · Competitors** — paste up to 5 ASINs or Amazon links (`/dp/`, `/gp/product/`, `/gp/aw/d/`, `?asin=`); anything else is named
   as not an ASIN (`cnParse`).
2. **B2 · What they write** — **Fetch** reads them, READ-ONLY:
   - `?lfix=comp` (Pricing-API `ListingCreate.gs lcreateComp_`): Catalog Items attributes, summaries, sales ranks, product types,
     classifications, and the buy-box price. **Not deployed yet.**
   - Until then: the live `?lfix=cat` — title, bullets and attributes; rank, price and product type are said to be missing.
   - Five small cards side by side, and **Common words** (used by at least half of them, at least 2; never a brand name).
   - Their A+ and Amazon's "Top highlights" are in no API — never read; we write our own.
3. **B3 · Our listing** — brand (the screen's), product type (the competitors' most common one, editable), product word, colour, size
   (exactly as typed — 2 Dec 2026: no size order rule), material, design / pattern, print words (Hand Block Print), price.
4. **B4 · Write it** — **✨ Generate**: the AI page task `new_listing` (`ListingAI.gs`, not deployed yet). Without the AI, our rules
   prepare the options from the typed facts only.
   - 3 titles (pick 1), in our order: Brand · Colour · Hand Block Print · Shape · Product · Size Inch.
   - 7 bullets: tick up to the product type's maximum (Amazon's schema, `bullet_point maxItems`, default 5; "5 of 5 allowed"),
     drag or ↑ ↓ to reorder.
   - Item Highlights (`title_differentiation`, 125), a description, search terms.
   - Every option is fixed and checked by the same rules as the rest of Sellora (`aiTitleAutoFix`, `lrSizeBigFirst`, `aiTextSwap`,
     `aiKwClean`, `aiCheck`).
   - **Copied-phrase guard** (`cnCopied`): any run of 8+ words a competitor's title, bullets or description also has is flagged
     🟠 Important ("copies 12 words from B0…: “…”"). The AI is told to use the competitors as inspiration only.
   - Picking is never blocked.
5. **Use selected** fills the normal form:
   - The text: title, the ticked bullets in their order, description, search terms (then the box's own word rule), Item Highlights.
   - The basics: product type, colour, size, price, material, and the item type keyword our own listings of that product type use.
   - The new family: the theme our listings of that product type use; the parent SKU box.
   - The required fields are read from the schema.
   - The rest of Create Listing then works as for a clone.

## Phase 2 — Bulk variations + flat file

A card under Create Listing's content (`flat-file.js`, every name `ff` / `FF`), for either start, once there is a product type.

1. **Amazon's template**, once per product type: Seller Central → Add Products via Upload (.xlsm / .xlsx).
   - Sellora reads the **Template** sheet:
     - the attribute-name row (`item_sku`… or `contribution_sku#1.value`…);
     - required columns (the *Data Definitions* "Required?" column, or a Required / Optional row);
     - valid values (the sheet's dropdown lists: named ranges, sheet ranges, inline lists; an `INDIRECT` list is a dependent one and is
       not checked).
   - Kept **shared** per product type: `history/fftpl_<PT>_<n>`, the file in base64 chunks; chunk 0 holds who and when.
   - Shown as "template from <date>" with **Replace**. The test site keeps it in the browser only.
2. **Colours × sizes** → every child row plus the **parent row**.
   - The parent row carries parentage Parent and a variation theme from the template's values (SizeColor / Color / Size by what varies).
   - `Natural Sage = 305` gives a colour its own design code.
   - Sizes are kept exactly as typed (2 Dec 2026 — the size order / format rule is removed; SKU tokens {L}{B} unchanged).
   - Each row has a shape from its size, a price per size, a quantity, and a UPC or GTIN-exempt. Required columns the family has no value
     for become table columns (fill all, or per row).
3. **SKU generator**: `{PREFIX}{DESIGN}-{L}{B}` → RTC305-12080. Tokens: `{SIZE}`, `{COLOR_CODE}`, `{COLOR}`, `{N}`.
   - Each SKU is checked against every SKU Sellora holds (both brands) and the rest of the file. A duplicate is red and blocks the
     download.
4. **Each row's text** = the chosen title, bullets, description, keywords and Item Highlights, with the row's colour, size and shape swapped
   in by the clone's rules (`aiTitleFacts` → `aiTitleAutoFix` / `aiTextSwap`).
   - The parent's title has no colour, size or shape.
   - Click a row (or press Enter) to change its text or cells; the change is kept as an override. ↑ ↓ move between rows.
   - The table draws only the rows in view.
5. **Check rows**:
   - Errors (they block the download): SKUs, price, the 200-character title limit, the template's required columns, and its values
     exactly as listed ("blue" → did you mean "Blue"?).
   - Warnings (allowed): our house-style title checks. Each row is judged as a new listing.
   - The list is grouped by problem.
6. **Download flat file**: the uploaded template's own Template sheet, filled from its first data row.
   - Exact columns; price and quantity are written as numbers.
   - Every other sheet and the dropdowns are kept.
   - An .xlsm's macros and calculation chain are left out, so the file opens as an .xlsx.
   - Or a tab-delimited **.txt** (the header rows, then the rows).
   - Named `<product type>-<design>-<date>.xlsx`.
   - Sellora sends nothing: the person uploads the file in Seller Central.
7. **The draft** is kept with Create Listing's draft in the browser, and shared per person (`history/ffdraft_<person>`) so it can be
   continued on any computer.

Tests: `tests/create-new-test.js` (phase 1) and `tests/flat-file-test.js` (phase 2, a sample tablecloth .xlsm built in the test).

## The 3-step wizard (redesign, 30 Nov 2026)

`create-wizard.js` (every name `cw` / `CW`) draws the screen; everything above works the same underneath.

- **Top:** the "Amazon data: … · next refresh ~…" line (Create Listing is one of `LM_PANES`).
- **The switch** is Listing Optimiser's own component (`.seg.sp-switch` / `.segbtn` with a `<small>` line):
  - **Existing listing** — New colour/size in our family (the clone);
  - **New listing** — Learn from competitors.
  - The last tab is remembered per person.
- **The steps** use the Season planner's `.sp-how` / `.sp-step`. One step is open at a time, with Back / Next, and a status line:
  "Step 1 ✓ · Step 2 ✓ · Step 3 — 2 errors".
  1. **Upload template**:
     - a drop zone, and the saved templates as cards (`history/fftpl_index`);
     - a template is kept under the product type it names; when it names none, the person types one;
     - the Existing tab picks the saved template of the copied SKU's product type by itself;
     - Next is disabled until a template is chosen.
  2. **What to write**:
     - Existing: our SKU. New: up to 5 competitor ASINs, shown as small chips (brand · title · size) with "Show details".
     - **Our basics:** Brand (Ridhi / Whimsical Corner / CPC), Product name, Material, Colour(s), Size(s), Pack / count, Price.
       - They are **empty** by default, with placeholders only. Missing facts show a red "fill this".
       - The competitors' real facts are offered as "From competitors: 10.5 oz (2 of 3) — use".
     - Then Generate (New) or Prepare (Existing). The step is done only when the text is **used**.
  3. **Rows & download**: prices and stock, SKUs, rows, Check rows, Download. Colours and sizes come from step 2.
- **"Single SKU, no flat file"** opens the old one-SKU form.
- **Old values never travel:**
  - an old draft is only offered ("You have a draft — Continue it / Start fresh");
  - changing tab clears every value (the template stays);
  - another product type (a template, or a copied SKU) clears colour, size, shape, pattern, material and all the text;
  - Clear draft clears everything.
- **House style only where it fits** (`create-new.js` `cnTextile`):
  - "Hand Block Print", the shape from the size, "Inch" and pattern names are used only for our textile product types (tablecloth,
    runner, napkin, placemat, cushion / pillow cover, quilt, bedding, bag…) or when typed.
  - Any other product gets the order Brand · key facts · Product · Size in its own unit, Pack (e.g. "Ridhi Activated Charcoal Moisture
    Absorber 10.5 oz, Pack of 10").
  - A textile word in its text is removed from the title or flagged (`cnLeaks`).
  - Our textile keyword rule ("needs Block Print") is not applied to it.
  - One size with no colour makes one row with no parent.
- **Plain words:** Must fix / Should fix / Optional, and "variation type: Size & colour".
- **Tests:** `tests/create-wizard-test.js` (the moisture absorbers, tab clearing, Next without a template, the same switch component).

## Amazon's real template layout (TABLECLOTH_2.xlsm, 1 Dec 2026)

- **Row 1** = `settings=feedType=256&…&labelRow=4&attributeRow=5&dataRow=7…` plus settings2…N (base64). The label, attribute and data rows
  are read from there, never assumed. Row 1 is kept byte for byte.
- Row 3 holds groups, row 4 labels, row 5 field codes. Row 6 is **Amazon's example** (ABC123 / Adidas Blue Sneakers); it is never ours and
  is blanked in the .txt. Our rows start at row 7.
- **Product type**, first found wins: AttributePTDMAP B1 → row 1's settings → a one-value product type list → the file name, when written
  as Amazon names its files (TABLECLOTH_2 → TABLECLOTH) → typed by the person.
- **Columns** are mapped by their row-5 code. The `[marketplace_id=…]` / `[language_tag=…]` / `[audience=…]` selectors are ignored. A value
  column only: `color…#1.standardized_values#1` (Color Map) is not the colour.
- **Allowed values**, first found wins: the sheet's dropdown validations → "Dropdown Lists" (a column headed by the code or label) →
  "Valid Values" (a row naming the label, "Color Map - [ tablecloth ]", with its values beside it). Required columns come from Data
  Definitions (by code, else by label).
- **The download** keeps every other part byte for byte: the other 9 sheets, the macros, the workbook, the shared strings. An **.xlsm
  stays an .xlsm**. Only the Template sheet's data rows are written. The calculation chain loses only cells we replaced.
- **Listing Action** uses the template's own wording ("Create or Replace (Full Update)").
- Tests: `tests/flat-file-real-test.js` (that exact structure, 345 columns, 2 colours × 2 sizes downloaded and re-opened).

## Step 3 never empty + the real template's columns (1 Dec 2026)

- **Cause of the empty step 3:** the card's own redraw (`ffRedraw` — a price typed, Check rows, a template or draft read finishing) called
  `ffHtml()` without `{ wizard: true }`, which draws nothing while the 3 steps are on. So the first redraw replaced the rows with nothing.
  It now redraws as the wizard's card; anything it cannot draw redraws the whole screen.
- **Step 3 says what is missing** with a button back: "Choose Amazon's TABLECLOTH template in Step 1", "Add at least one size in Step 2",
  "Add at least one colour in Step 2", "Put the text in the listing in Step 2". A drawing error is shown in the step and logged, never hidden.
- **Sizes** in the Size column and the table, our textiles: house style — `60x90` → `90x60 Inch`, `90 Round` → `90 Inch Round` (one number,
  never `90x90` or `×`), shape Round. Titles follow the one house title rule (`… Round Tablecloth 90 Inch`). The SKU never changes.
- **Real template columns** (seen in TABLECLOTH_2.xlsm):
  - the price only in "Your Price USD (Sell on Amazon, US)" — never min / max allowed price, sale price, Amazon Business (B2B), Brazil or Mexico;
  - columns of another marketplace or the B2B audience are never filled;
  - one value per attribute: Material / Fabric Type #1 only (#2…#5 empty); Data Definitions' "Required" counts for #1 only;
  - Fabric Type = the material (our textiles); Product Id Type / Product Id = `amzn1.volt.ca.product_id_type / _value` ("GTIN Exempt"
    when ticked); the brand as the template lists it (CPC → "CPC COTTON PRINT CLUB", Whimsical Corner → "THE WHIMSICAL CORNER"; a brand
    it does not list → "this template was downloaded from another account"); list values written as a path ("… > Tablecloths
    (tablecloths)") matched by the code in brackets; Rectangle ↔ Rectangular;
  - a number in a price column whose list is only Amazon's "Delete Offer" command is fine;
  - the variation theme: the family's own when the family exists, else the exact pair (COLOR/SIZE, SIZE, COLOR) — never
    COLOR/ITEM_LENGTH/SIZE.
- Tests: `tests/create-step3-test.js` (a stub page where #ffBox really sits in the pane, so a redraw replaces it as a browser does; both tabs,
  Round sizes, 1 × 1). `tests/tablecloth2-fixture.js` rebuilds Amazon's real template from `tests/fixtures/tablecloth-2-structure.json`
  (its structure only: sheets, groups / labels / field codes, the example row, Data Definitions, every list — it parses identically).

## Import from stock file (1 Dec 2026)

`src/app/listing/stock-import.js` (names `sf…`). Step 2, both tabs: **Import from stock file**.

- **The file:** the manager's Stock Required .xlsx (sheet `replenishment-YYYY-MM-DD`; columns SKU, Brand, ASIN, Parent ASIN, Color, Size,
  Sub-Category, Status, …). Columns are found by their heading. Only **Status = "Need Listing"** rows are offered (the 30 Nov file: 4,462
  rows, 76 Need Listing — CPC 52, Ridhi 24 — in 20 families).
- **Families** = Brand + Color + Sub-Category ("CPC · Autumn Vine · Round Tablecloth · 6 sizes"), sizes bigger first; filter by brand and
  sub-category; tick one or more. One brand and one product type (one template) per file — a mixed pick is refused in plain words.
- **Use** fills our basics (brand, colours, sizes, product name from the sub-category) and makes step 3's rows from the file's rows:
  the file's **exact SKUs** (the SKU generator never runs for them; the SKU box is read-only), each with its ASIN and Parent ASIN. No parent
  row is made: the parent SKU is Amazon's (the listing cache — this SKU's, else a sibling's with the same Parent ASIN), else typed under
  "SKUs". The variation theme is the family's on Amazon (this SKU's, the parent's or a sibling's), never guessed from what varies.
- **Sizes** in house style (60x90 → "90x60 Inch", "90 Round" → "90 Inch Round"); the SKU never changes.
- **Template by sub-category:** the product type our listings of that sub-category have in the cache (the picked SKUs, else the file's
  other rows of the same sub-category), else Tablecloth → TABLECLOTH, else a saved template whose name has the sub-category's word. Its saved
  template is chosen; none saved → "No saved TABLE_NAPKIN template yet — upload Amazon's TABLE_NAPKIN template in Step 1".
- **Flags, never fixed:** a size that does not fit the sub-category ("RTC-612-72140: 72x140 is not a square size (it looks Rectangular), but
  the file says "Square Tablecloth" — check the size or the sub-category" — a warning), a SKU twice in the file (an error; download
  blocked), no colour / no size, a brand we do not sell under.
- **A row with an ASIN is an UPDATE.** Listing Action **"Edit (Partial Update)"** (the template's words): only filled columns change. Filled:
  SKU, product type, the action, Product Id Type "ASIN" + the ASIN, the text the person chose (or Amazon has none of), attributes the cache
  shows empty (colour, size, shape, material), a price / quantity typed, the parent link when Amazon has another, values typed in "fill all".
  Everything else is left empty so Amazon keeps it. With no cache record for the SKU, our values are written. Only SKU / product type / action
  are "required" for a Partial Update.
- **Full Update per row** (the row's select, or the radios in the open row) only on purpose: Check rows warns "Full Update on B0…: it REPLACES
  the whole listing on Amazon …", the row says so in red, and Amazon's own title, bullets, description, search terms, Item Highlights and
  pictures (main + other image URLs from the cache) are written back where ours is not chosen.
- **What Amazon has now** (open a row): status, price, bullets, pictures, description; per text field **Keep Amazon's / Use the new** —
  Amazon's title is kept until the person picks the new one, seeing old and new side by side.
- **Check rows:** "No price — Amazon has none for this SKU: type one" (a price Amazon has is kept), "No title — Amazon has none …", the file's
  flags, the parent SKU not known (a warning).
- A row with **no ASIN** is a new listing (Create or Replace (Full Update)) with its file SKU.
- Tests: `tests/stock-import-test.js` (a stock file of that structure: Need Listing families, a 72x140 under Square, a SKU twice, no colour,
  a napkin, no ASIN, Listed siblings; one SKU in the cache with title / bullets / attributes / pictures / price).

## The real template, checked end to end (1 Dec 2026)

- Confirmed on the user's own `TABLECLOTH.xlsm` (Seller Central, 30 Nov) in real Chrome, and in `tests/flat-file-fullrun-test.js` on its
  rebuilt structure: product type from **AttributePTDMAP B1**; label / field-code / data rows from **row 1's settings** (4 / 5 / 7); row 6 =
  Amazon's example (ABC123), never ours; the download keeps **every other part byte for byte** (44 of 44 parts; only the Template sheet
  changes), rows 1–6 identical, our rows **7–12**, nothing after; it re-opens as the same template. An .xlsm stays an .xlsm. Note: the real
  TABLECLOTH.xlsm has **no macros** (no vbaProject.bin) — it is macro-enabled by type only; a template with macros keeps them (tested).
- **Valid Values for every column of a field:** a "Valid Values" row names a field by its label ("Dangerous Goods Regulations - [ TABLECLOTH ]")
  and the sheet has five columns of it; the list now goes to each of them that has none (before: only the last — #5, a dependent list — so #1
  had none). The real file: 71 → 105 lists (Dangerous Goods, Material, Seasons, Care Instructions …).
- **The template's own words:** Material by whole words ("100% Cotton" → "Cotton", never "Cotton Blend"; Fabric Type keeps "100% Cotton");
  the family's other values in its spelling (Dangerous Goods "not_applicable" → "Not Applicable") and in the first column only (it went into
  #1…#5).
- The "Step 1 ✓ · Step 2 ✓ · Step 3 …" line follows Check rows (it sits outside the redrawn card).

## Every Required + Conditionally Required column; our defaults (1 Dec 2026)

- **What each row must fill** comes from the template's "Data Definitions": every **Required** column (first value only, #1), and every
  **Conditionally Required** column whose condition holds for that row — the family link (Parent SKU, theme, parentage), the product id (no
  exemption, no ASIN), colour / size, shape and material (our textiles), the condition (when the row has a price), batteries required /
  included and the weave (our textiles). Lithium, pesticide, FCC, hazmat … columns are only asked when their condition holds — never of us.
- **Per row** in step 3: a "Required" column "10/10 · 10/10 ✓" (the words in its title), and in the open row "Required 10/10 ·
  Conditionally required 10/10 ✓" or what is missing ("— missing: Conditionally required: Material"). Check rows reports the same:
  "Required: …" / "Conditionally required: …". A Partial Update row says "Partial" (Amazon keeps the rest).
- **Our defaults**, shown in step 3 as "Our defaults (our textiles) — change any that is not true": Country of Origin **India** (every
  product); for our textiles Are batteries required? **No**, Are batteries included? **No**, Dangerous Goods **Not Applicable**, Compliance
  Weave Type **Woven**, Compliance - Is Handmade **Yes**, Compliance - Printing method **Other Hand Printed** (the closest to hand block —
  Amazon's only other hand-printed value is Batik), Safety Attestation **Yes**; Fabric Type from our basics. Each is written only when the
  template has the column, only as a value EXACTLY in its list, only in #1; a value typed wins; a Partial Update of a listing Amazon has
  never gets them.

## Every field by the template's OWN rules, for any product type (1 Dec 2026)

- **The rule book is in the file.** Amazon's newer templates name one Excel formula per field code: `form_rgPTList0<code>` (the column does
  NOT apply to this row when it is true), `nreq_rowPTList0<code>` (not required in this row when true) and `CONDITION_LIST_n` (the values they
  count in, the "Conditions List" sheet). The real TABLECLOTH template: 204 rules, 28 lists. `ffEval` reads them per row (AND OR NOT IF
  COUNTIF LEN, `Template!$XX1` cells, text, numbers, = <> < > <= >=); anything else is not guessed (Sellora's own rule decides that column).
- **When a column is asked:** Required — unless its rule says it does not apply (a parent has no product id). Conditionally Required — when
  its rule is **triggered** by a value of the row: "Are batteries included?" Yes → Battery Cell Composition; a lithium cell → the lithium
  fields; Dangerous Goods GHS → GHS Class + Safety Data Sheet URL, Transportation → Hazmat; FBA / FBM → package dimensions and weight (+ FBM:
  Quantity, Shipping Template US); a Prop 65 / FCC / pesticide group only once one of it is filled. A rule about the family alone (it marks
  Manufacturer, Model Number, Part Number on every child) leaves Sellora's own list in charge; Amazon's check has the last word. First value
  only (#1, at every level); never Brazil / Mexico / Amazon Business.
- **Fill order:** typed (for the row, then for the file) → step 2 (our basics; for any non-textile "Batteries?" and "Dangerous goods?") → the
  stock file row → our SKU's own value on Amazon, when the template's list has it → our default → "fill this" in red. Never invented: the
  package's numbers stay empty until typed; their units default to Inches / Pounds.
- **Fulfilment** (step 3): FBA / FBM; not chosen → "Fulfilment: choose FBA or FBM" and a one-click "Apply default: FBA (most of our CPC
  listings)" from Listing Health's channels (never put in by itself).
- **Exact values:** a value not in the list → "… the closest allowed value is "India"" with a one-click "Use "India"" — never changed by
  itself. The parent row gets the Required columns the template asks of a parent (its text, Country of Origin, DG).
- **Per row:** "Required 10/10 · Conditionally required 17/17 ✓" (TABLECLOTH, FBA); the open row folds out "What Amazon asks of this row" —
  every asked column, its value and where it came from (step 2, the stock file, Amazon, our default …), a missing one in red.
- **Listing Rules** on new text: 5+ bullets, a description of 200+ characters (warnings), search terms ≤ 250 bytes (error). A new listing
  without a main picture: "Main image needed" in red + Image Manager (not blocking).
- **"Already correct":** a row with an ASIN — Amazon's title is judged by our house style and its bullets counted; "✓ already correct — kept"
  or "⚠ — house style: …"; Amazon's pictures shown.
- Tests: `tests/create-rules-test.js` (the fixture now carries the real rule book; a second product type, DEHUMIDIFIER, from the same builder).

## Send to Amazon as JSON (1 Dec 2026)

`src/app/listing/listing-feed.js` (`jf…`) + `Pricing-API/ListingFeed.gs` (NOT deployed — Umesh). Step 3, after Check rows: **Check with Amazon**
→ **Send N rows to Amazon** → "Yes — send" (rows, brand, Partial vs Full); the download stays as the backup.
- **The JSON** comes from the very cells of the file: each row-5 field code is the attribute's path; the product id pair becomes
  `merchant_suggested_asin` / `supplier_declared_has_product_identifier_exemption` / `externally_assigned_product_identifier`; the offer
  gets its currency, the stock its channel, a child its `child_relationship_type: variation`.
- **The backend converts every value with Amazon's Product Type Definitions schema** (US, LISTING, en_US): an allowed value by its name
  ("Not Applicable" → not_applicable, "India" → IN, "… (tablecloths)" → tablecloths), Yes / No → true / false (batteries, the GTIN
  exemption, the safety attestation), numbers as numbers. A value the schema does not allow stops that row — Amazon never gets label text.
- **Always Amazon's check first** (VALIDATION_PREVIEW); sent only when every row has 0 errors (all or nothing). ≤ 20 rows → the Listings
  Items API one row at a time; > 20 → one JSON_LISTINGS_FEED (document → upload → createFeed; "Check status" reads the processing report,
  each issue on its row's SKU). A row with an ASIN on Partial Update → PATCH (only the filled attributes; pictures never emptied); a new SKU
  or a Full Update chosen on purpose → PUT (a PUT over an existing SKU is refused otherwise). **Parents first.**
- **The 6-minute limit:** a check stops at ~4.5 minutes and answers `{ resume: n }` — Sellora asks again from row n; a send checks everything
  again and sends nothing if time runs out. At most 150 rows at once.
- **Fix and resend:** rows Amazon did not accept → "Fix and resend the N rows" (only those, checked again); "All rows again".
- **Log:** every check-and-send and feed report is a row of the "Sent" sheet (Script Property `LFEED_LOG_ID`, made the first time); step 3's
  "Sent listings" reads it (`GET ?lfeed=log`): when, who, brand, product type, rows (Partial / Full), the result, each row.
- **Test site / localhost:** "Would send N rows (test site)" and the JSON of one row — never a POST.
- Code.gs: three single lines — `doPost`: `if (p.lfeed === 'send') return json_(lfeedSend_(p));` · `doGet`: `if (p.lfeed === 'status') return
  json_(lfeedStatus_(p));` · `doGet`: `if (p.lfeed === 'log') return json_(lfeedLogRead_(p));`.
- Tests: `tests/listing-feed-test.js` (36), `tests/listing-feed-gs-test.js` (36, the .gs in a sandbox).

## Templates per brand, one SKU, How it works (1 Dec 2026)

- **A template per product type AND account:** a template serves the brands its own Brand list names (the CPC account's TABLECLOTH lists CPC
  COTTON PRINT CLUB, THE WHIMSICAL CORNER; Ridhi's lists Ridhi). Kept as `history/fftpl_<PT>_<CPC|SP>_<n>` (an older one without an account
  serves any brand); the listing's brand picks its own (`ffTplSync`). Only another account's saved → step 1 / 3: "Download TABLECLOTH from
  Ridhi's Seller Central and upload it here"; copying a Ridhi SKU says the same. Step 1's cards say whose template each is.
- **Any category** (napkin, runner, placemat, pillow / cushion cover, a non-textile) works from its own template: the same columns, rules,
  defaults and send.
- **Just one SKU?** — the same three steps, checks and Send: the first colour and the first size only (one row, no parent). The old one-SKU
  form is no longer opened from the wizard.
- **How it works** (three lines) at the top of every step; Partial vs Full explained wherever it is chosen (a tooltip on the row's select and
  the open row).
- Pictures: a row with an ASIN shows Amazon's current pictures; a new SKU says "Main image needed" with the Image Manager button.

## Next says why; rules-mode text; Send only signed in (1 Dec 2026)

- **Next disabled always says why** — under it ("Next needs: …") and on hover, each reason with its button: "No TABLECLOTH template for Ridhi
  — upload Ridhi's in Step 1 (the saved one is CPC's)" (← Step 1), "Choose the brand", "Add at least one size / colour" (to the box), "Pick a
  title — prepare the text first" (Prepare the text) / "… put the text in the listing" (Use selected / Use all), "Copy one of our SKUs".
  Cause of the silent case: since templates are per brand, a Ridhi listing with only CPC's TABLECLOTH saved has no template in use, so step 2
  could show "✓ In the listing" with Next disabled.
- **Rules-mode text (no AI):** the description is built from the facts we have to 200+ characters — colour, pattern, print, size and shape,
  material, the category's use (for the dining table … — what a tablecloth is for, not a claim about this piece), care only when known, a
  brand line; nothing invented. Pattern names in title case ("MariGold" → "Marigold"). Search words: use / occasion / style words first
  (table cover, dining, kitchen, party, farmhouse …), then what most competitors write; never a care-label or filler word (bleach, care, dry,
  low, machine, wash, iron, 100%, a number alone) or a word the title has; our word rules (brands once, no other brand, the byte limit) after.
- **Send to Amazon only signed in:** `lfeedSend_(p, who)` — doPost's `who = writerOf_(p.idToken)` is passed in; no confirmed person → "Sign in
  again — the backend could not confirm who you are (…)", nothing read or sent (also before REQUIRE_SIGNIN); the log records that confirmed
  e-mail, never the browser's `by`. Code.gs: `if (p.lfeed === 'send') return json_(lfeedSend_(p, who));`
- Tests: `tests/create-fixes-test.js` (18), `tests/listing-feed-gs-test.js` (40).

## Red columns + the always-visible "Fill for all rows" panel (1 Dec 2026)

- **What Excel shows red, per row:** the template's own conditional formatting (Template sheet, every column's rules in priority order, each
  stop-if-true, each with its style — red = the red border) and the named formulas they use (`PTList…`, `req…`, `req_tog…`, `nreq_row…`,
  `only_enf…`, `for_min…`, `for_maxf…`, `CONDITION_LIST_n`). The first rule that is true decides (`ffRedCells`). Every red cell is required;
  the parent row too. Check rows counts them ("· N red cells in Excel") and blocks the download until 0. After the download the file itself is
  read again the same way: "The file: 0 red cells (read like Excel)" (`ffRedCellsOfFile`).
- **Another marketplace (BR / MX):** Excel also turns Shipping Template (BR) / (MX) red on FBM rows. We sell in the US only: never filled,
  never blocking — one warning and a line in the panel ("N red cells in BR / MX columns stay empty"). Columns named "(US, BR, MX)"
  (Quantity, Inventory Always Available) are ours.
- **Smart defaults (our textiles, every child, each changeable in the panel):** Model Number = SKU, Part Number = SKU, Model Name = "<Colour>
  <Pattern> <Product>", Manufacturer = the brand's full name (Cotton Print Club / Ridhi), Number of Items = 1, Unit Count = 1 + Unit Count Type
  = Count, Included Components = "1 <Product>", Item Condition = New, Package Contains SKU Quantity = 1, List Price = the price, Item Length
  Longer Edge / Width Shorter Edge and Item Length / Item Width from the size (120x80 → 120 / 80; Round → the diameter both ways), in Inches.
- **Suggested, never put in by themselves:** Style, Pattern, Occasion, Theme — a value of the template's own list ("Use “Floral”?": a flower
  name → Floral; our words → Party, Farmhouse …).
- **Asked, never guessed:** Item Package Length / Width / Height, Package Weight, Item Weight — one line per size, applied to every colour of
  that size; Shipping Template (US) on FBM; the stock (Quantity) on FBM.
- **The panel** sits at the top of step 3 and stays there (sticky; it never goes away after typing): every column the template asks of these
  rows with its value now, a red dot on the empty ones, "X red cells left" / "✓ 0 red cells". A value there goes to every row; a row's own
  value: open the row ("this row only"); when rows differ the panel says "mixed".
- Real TABLECLOTH template, a new CPC family (2 colours × 132 Round / 90x60, FBA): 28 red cells after our defaults (Style, Occasion, Pattern,
  the package ×4 per size) → after "Use" on the three suggestions and the package per size: Check rows 0 errors, 0 red cells; the downloaded
  .xlsm 0 red cells. Tests: `tests/create-red-test.js` (59) on `tests/tablecloth2-fixture.js` (now with the real file's conditional
  formatting, red style and named formulas).

## Follow the family — one format for every child (2 Dec 2026)

`src/app/listing/family-format.js` (fy*). A new child is written in its family's format: the same bullet headings (exact text, capitals,
punctuation, emoji), their order, the same sentences and description paragraphs — only its own colour, size, shape (and pattern / pack
when different) change.

- **Learn (Existing listing):** the copied SKU's siblings — the listing cache (parent SKU), Listing Health's parent ASIN, and up to 8 read
  from Amazon (`?lfix=get`, read-only) when the cache lacks them. The **majority** form per field ("6 of 7 children use these headings",
  title / description counts); siblings that disagree are shown side by side — "Use RTC308-12080 as the model". The skeleton in plain words
  with the changing parts marked: `Bullet 1  SIZE: {size} {shape} — fits …`. A copied SKU that writes differently is said; the model is the
  majority's (or the one picked). (2 Dec 2026: no size flag — a size is accepted as written.)
- **Write (✨ Prepare):** from the model sibling's text — its colour / size / shape swapped for the new child's by the same rules as every
  row (aiTitleAutoFix / aiTextSwap), the headings put back exactly; another child's colour or size left anywhere is flagged on that field.
  "Change family format" (tick) = the old free Prepare.
- **AI:** when the backend's status lists `follow_family` (ListingAI.gs — Umesh), ✨ asks it with the headings, the model's text, this
  child's facts and the model's (was); an answer with another heading / order, or the model's colour / size left in, is **rejected** →
  our rules' text (said). Until it is deployed: the usual four AI questions; bullets with other headings → the family's (our rules).
  Item Highlights: the model's, swapped, put in by Use all when the box is empty.
- **New listing tab:** the first child's chosen text (Use) is the format; every colour × size row is written from it. Changing a row's
  bullet heading asks "Apply this heading to all rows?" — Yes: every row; No: only this row, flagged as different.
- **Step 3:** "All 4 rows follow the same format ✓" / "⚠ 1 of 4 rows differs …"; per row ⧉✓ / ⧉⚠ in its Check cell; the open row
  "Family format ✓" or "⚠ differs: bullet 3 heading 'Includes:' vs family 'INCLUDES:'", and "Compare with siblings" (the row next to the
  model and one more sibling, headings aligned, facts marked). Check rows warns (never blocks): another heading / order / count, a
  missing heading, another child's colour or size in the row.
- **The switch "Follow the family format"** (step 2, the family card): ON by default only when the parent has live children (buyable,
  stock > 0); OFF = exactly the old behaviour — the copied SKU's own text, no family checks or seating changes in step 3.
- **Seating (tablecloths):** a sentence that names seating ("six to eight people", "seats 6-8", "a 6-seater") gets the number for the new
  size from the seating table, in the text's own style; no rule for the size → kept and flagged "Check seating line". The table is in the
  card (Sizes · Seats, Add a row, Save, Back to the default), shared at history/fyseats. Default: 60x60 / 54x54 → 2–4 · 70x52 / 90x60 → 4–6
  · 102–108 → 6–8 · 120x60 / 120x80 → 8–10 · 132+ → 10–12 · 90 Round → 4–6 · 120 Round → 8–10.
- **Fix the whole family:** removed 2 Dec 2026 — its only fix was the size order, and sizes are now accepted as written (no flag, no button).
- **Wrong product:** before a child is used as the model, its title / bullets / description / search terms are read for another product
  type's words — pillow, cushion, zipper, pillow insert, duvet, curtain … in a table-linen family; tablecloth, napkin, placemat … in a pillow /
  bedding family (a family's own companions never count: a tablecloth may name napkins or a runner). The default model is the majority
  group's child without any. Flagged on the family card ("Bullet 3 talks about pillow covers — wrong product", each child, its sentence)
  and in the new child, with "Replace this sentence": our rules' sentence for this product (an Includes line → "1 Tablecloth 90x60 Inch.";
  else what the product is for — nothing invented), heading kept. Step 3: per row, in the open row (Replace there too) and in Check rows (a warning).
- **Only real wrong product (less noise):** a sentence counts only when it describes THIS item as another product ("these throw pillow
  covers are soft", "zipper closure for pillow insertion"). A cross-sell mention — the other product named after "pairs (beautifully) with",
  "coordinating", "matching", "goes with", "complements", "also see", "collection", "shop / explore our", "sold separately" — is a
  companion, never flagged ("this tablecloth pairs beautifully with coordinating Cotton Print Club napkins, table runners … quilts"). The card
  groups them: per product the children first with a count ("3 children describe a pillow cover: CPC002-5270, …"), then each sentence once
  ("Bullet 3 — same sentence in 310 children", show children).
- Tests: `tests/family-format-test.js` (98); `listing-ai-newlisting-test.js` sets the follow_family blocks aside when it compares
  ListingAI.gs with its baseline.

## Step 3 layout, SKUs that make sense, the competitor mix (9 Dec 2026)

**Step 3 layout** (`flat-file.js`)
- **Fill for all rows:** a value that must come from Amazon's list is a searchable dropdown (`ffCombo*`) of the template's allowed values.
  Typing filters the list (starts-with first, then contains; any capitals); ↑ ↓ Enter or a click picks. A typed value that is in the list
  is saved in the list's spelling. One that is not stays as typed, and the note goes UNDER the box ("“Indiaa” is not in Amazon's list —
  choose one") with the closest allowed value one click away ("Use “India”"). The note no longer sits in the label line.
- **Change SKUs (advanced):** every SKU box has its label above it (`.ff-skf`), nothing floats. In the rows table the SKU and its "auto" tag
  share one cell (`.ff-skuc`), so "auto" never spills into the Colour column.

**SKUs** (`flat-file.js`, `ffSeq*`)
- **Round sizes** box only when a row has a round size (tablecloth / table cover).
- **Starting SKU + Apply:** CPCDH-003 → the child rows, in their order, get 003, 004, 005 … The number keeps its width (099 → 100); the
  last run of digits counts (CPC043-5R → CPC043-6R). The SKUs go into "Your own SKUs", so every existing check still runs.
- **After a SKU typed by hand** in a row that ends in a number: "Continue this sequence for the N rows below" (or No thanks).
- **Clashes before anything changes:** the preview line under Starting SKU and under the offer names each clash — "CPC043-6R is already a
  listing of ours" (both brands, the listing cache) or "already in the file". Check rows keeps its errors, and the download stays blocked.

**The competitor mix** (`create-new.js` section 3b, `create-wizard.js`, `listing-ai.js`)
- **Fetch up to 5 ASINs** (amazon.com, our account ATVPDKIKX0DER), read-only: `?lfix=comp`, else `?lfix=cat`. If the batch read fails, each
  ASIN is read on its own (700 ms apart). Each ASIN shows how it went (read / not found on amazon.com / Amazon busy / error), with Retry for
  the failed ones; one read competitor is enough to go on. Every attribute is kept, plus the number of pictures.
- **Product type:** the one most of them use (shown "n of N"); in the wizard it loads that template when none is chosen, else offers "Use X".
- **Attributes:** where most agree the value is taken (shown "from competitors (n of N)"); where they differ, the person picks or leaves it
  empty. Never taken: brand, maker, model name/number (shown only — our Model Name is the SKU), codes, colour, size, shape, weights and
  dimensions, counts, batteries, warranty, compliance. Care / pattern only when picked. Material: the majority fills an EMPTY box.
- **Their brands and trademarks** (brand, maker, ™/® names, the IP Guard's list) are taken out of everything written, and each removal is
  marked ("Removed “Bedsure” (B0…'s brand)"). Our own brands are never removed.
- **No sentence like theirs:** each sentence is checked against every competitor's (the same sentence, 6+ words in a row, or 60 %+ of the
  wording). A close one is rewritten by the AI (`mix_rewrite`, the fast model) and checked again. Otherwise it falls back to our rules: the
  rules' bullet, the sentence taken out, or the bullet unticked. Each change is marked.
- **Keywords:** ours first, then the words most of the competitors use in their titles, bullets and descriptions, through our word rules and
  the byte limit. The screen says so (Amazon never shows a competitor's own search terms).
- **On screen:** a folded side-by-side comparison (title, highlights, bullets, description, pictures, price, rank, product type, attributes)
  with the points most of them make; "Points from …" under each text; every text editable before "Use selected".
- **Cost:** "✨ Mix — about $0.06 · this month $M of $L" before the click (the backend's prices, never below the last real cost); over the
  monthly limit the button is off and says why. AI off: "Prepare from our rules" only.
- **Until the backend is pasted** (`docs/apps-script-paste-2026-12-09.md`): the Mix button says "AI mix needs the backend update", and
  "Prepare from our rules" works. Reads fall back to `?lfix=cat`, which reads the same competitors but without sales rank, price or product type.

**Backend (paste by hand in the Apps Script editor — never clasp push):** ListingCreate.gs `lcreateComp_` also reads images + dimensions
(`imgN`, `dims`); ListingAI.gs gets the `mix_rewrite` task, the mix block in `new_listing`'s facts and prompt, and `price` in the status
reply. Test functions after pasting: `lcreateCompTest()`, `aiMixTest()`.

**Port list for the new Sellora listing module**
- Routes (GET, read-only): `?lfix=comp` (Catalog Items 2022-04-01: attributes, summaries, salesRanks, productTypes, classifications, images, dimensions —
  up to 5 ASINs, amazon.com) and `?lfix=cat` (fallback). `?ai=ask` tasks `new_listing` (facts.mix) and `mix_rewrite`, and `status` with
  `price` and `tasks`. No Amazon write anywhere in this work.
- Front end: `create-new.js` (cn*, section 3b THE MIX), `create-wizard.js` (cwCompHtml), `flat-file.js` (ffSeq*, ffCombo*, ffOtherVal),
  `listing-ai.js` (AI.price, AI_TASKS mix_rewrite), styles `.cn-*` and `.ff-skf / .ff-skuc / .ff-combo / .ff-sq-*`.
- Tests to port with it: `create-mix-test.js`, `create-sku-seq-test.js`.

- Tests: `tests/create-mix-test.js` (86), `tests/create-sku-seq-test.js` (51); the earlier step 3 tests updated for the dropdown.

## What's true for OUR product — a type we don't sell yet (9 Dec 2026, later)
New listing from competitors for a type without our writer (shoes): the checks threw away what the AI wrote, because our facts were only
fabric, colour and size (Quality 35, title 36 characters, a bullet left as "SIZE & FIT:").
- **What's true for OUR product?** (step 2, after Fetch): the points the competitors make, as tick boxes, most shared first ("3 of 3") —
  their bullet headings, phrases 2+ of them use, their sole / closure / material attributes. Ticked = our facts (sent to the AI as
  `ours.features`, used by every rule); not ticked = never claimed (`mix.notOurs`, `cpyNotTicked`). "Add our own" for what they don't say.
  `cnTruthOffer / cnTruth / cnTruthNow / cnTruthAdd / cnTruthHtml`, state `s.truth`.
- **Facts only, sentence by sentence** (`cnTrueOnly`): a sentence that says something not ticked or typed is rewritten by the AI
  (`mix_rewrite` with `drop`) or taken out — never the whole bullet thrown away. A type we already write keeps its old option-by-option check.
- **Words of the type**: no word list yet → the competitors' own words (their brands out) are the type's vocabulary (`cpyVocFor` + comps).
- **Never a bare heading**: a bullet that is only "SIZE & FIT:" fails `cpyCheck`; the quality gate fills it from the true sentences
  (`cpyTruthSentences`, nearest to the heading); nothing true left → the bullet is unticked and says why.
- **Lengths**: title filled to 60–75 from the ticked points + the words most of their titles share (`cnTitleFill`); Item Highlights
  100–125 with no title word (`cnHlFix`, again when another title is picked); description 800+ from the ticked points (`cpyTruthDesc`).
  "Prepare from our rules" with points ticked writes from them (`cpyTruthBullets`, `cpyTruthDesc`).
- **Why it changed**: a fold under the result — the AI's answer, then what each check left (lengths per field) and every cut with its
  reason. Console: `cnWhyReport()`.
- Every earlier check kept: no sentence close to a competitor's, no brand names, word rules.
- **Another type — a moisture absorber (DEHUMIDIFIER)**: a point only one of them makes is offered too ("lavender scent 1 of 3",
  "refillable 1 of 3": their heading, what a bullet opens with, their scent); a place ("closet rod") or another name of the product
  ("damp remover") is no point. A word of a point not ticked says it ("a light lavender fragrance", "refill the bag"), never after "no".
- **Claims we never make**: Amazon's pesticide claims added (kills / prevents mould, mildew, germs; antimicrobial; disinfects) — a
  sentence with one is rewritten or taken out like an unticked claim.
- **Good English from the points**: "they need no electricity", "the hanging bags are", "a fragrance free design"; only sentences that
  name their point fill a bullet or the description; a description sentence never repeats a bullet word for word; the brand once.
- **Search terms**: no occasion / decor words of our textiles (birthday, farmhouse, boho) for a product that is no textile with points
  ticked — the competitors' words instead; the product's other number from its last word only (absorbers, never "moistures").
- Results (real page in Chrome, 3 competitors, 5 ticked): shoes ✨ Mix 100 / rules only 87 (Item Highlights 74 — too few true words
  that aren't in the title); moisture absorber (CPC's real DEHUMIDIFIER template) ✨ Mix 100 / rules only 100.

**Backend (paste by hand — Part 2 of `docs/apps-script-paste-2026-12-09.md`):** ListingAI.gs prompt "WHAT IS TRUE", `ours.features`,
`mix.notOurs`, `mix_rewrite` items with `drop`; test `aiTruthTest()`. Before the paste the page still sends the ticked points as the mix
points and the unticked ones in `avoid`; a rewrite that still says a dropped claim is checked again and the sentence taken out.

- Tests: `tests/create-shoes-test.js` (83 — section 10 is the moisture absorber).

## Colour + size blocks (11 Dec 2026, `src/app/listing/colour-blocks.js`)

Step 2, under Colour(s) / Size(s), the card **Colour + size** asks "does every colour come in every size?":

- **All combinations** (the default, as before): every colour × every size.
- **Pick sizes per colour**: blocks, ONE colour per block (11 Dec 2026, 2nd). Block N = the Nth colour typed at the top, shown as a label.
  Every block shows ALL sizes as chips, none ticked (only the one size when one is typed); a click changes only its own block. **+ Add
  block** adds the next colour that has no block; when every colour has one it is greyed: "Every colour has a block". A colour typed at
  the top later gets its own block (open); one taken out at the top leaves its block — an empty block goes, with the note "Blue was taken
  out at the top — its block was removed"; a colour renamed (or typed letter by letter) keeps its block and ticks. "+ share these sizes
  with another colour" adds a colour that has no block of its own (its own ✕). A size typed in a block joins Size(s) and that block.
  Optional price and qty per block (a row's own price wins, then the block's, then the size's, then the basics'). ↑ ↓ reorder, ✕ removes.
  One block open at a time, the others one line ("White · 60x60 Inch · 1 row"). Under each block its rows at once: colour · size → SKU,
  with clashes in red (our SKUs of both brands, another block's SKU, no colour code).
- The same colour + size in two blocks (an older draft) = one row (the first block's) and a warning; a block with no colour or no size is not counted.
- Step 3's rows = the blocks' rows in block order; "Prices and stock" asks only the sizes used; the variation theme follows what the rows
  vary in (Color/Size, Color or Size). Starting SKU + Apply, "continue this sequence", Check rows, the download work as before; a SKU
  typed for a row stays with its colour + size when blocks change or the switch is flipped.
- **Existing listing / add children**: the family's children Sellora holds (listing cache under the parent SKU, Listing Health under the
  parent ASIN, the copied SKU) are listed read only; a colour + size the family already has is never a row — in blocks and in All
  combinations — greyed "already in the family" in step 2 and step 3.
- Nothing is sent to Amazon; no backend change. Test: `tests/create-colour-blocks-test.js` (77).

## Each row's own text (11 Dec 2026, 2nd, `src/app/listing/row-text.js`)

The writing is not changed: ✨ Mix, Prepare from our rules, Follow the family, the Reference ASIN's format, the heading style and the
prompts write the text once (for the first colour and size). Each row's version is that text with ITS colour, size and shape, by our
rules (`ffContent`, no AI call per row — step 2 says "no extra AI cost per row"). Added at the end of each row's version (`rxGuard`):

- **Only what we sell.** "Sold" = the rows + (Existing listing) the family's children, per colour. A sentence listing sizes keeps its
  words, with the sizes its colour comes in ("Choose from 60x90 Inch and 70 Inch Round sizes."). A sentence naming another colour, or a
  size this row is not, is taken out and refilled from our own sentences (turned to the row first). The parent names no single colour or
  size: such sentences (and one size's seating) go, and "Available in Green: 60x60, 60x90 and 60x120 Inch; Blue: 60x90 Inch and 70 Inch
  Round; Red: 90 Inch Round." takes their place in the bullets and the description.
- **Checks per row.** Check rows runs every row's own text through the checks of step 2 (New listing: `cnJudge` — house style,
  competitor sentences, brand names; Existing: `aiCheck` on the set + the highlights check), ticks / true facts, claims we never make,
  word rules, the lengths its own colour / size changed, and any colour / size we do not sell — warnings in the column "Text" (the family
  check's same line is not said twice). Each row: "Text ✓" or "Text ⚠ N" in the Check column.
- **✨ Rewrite the failing sentences** under the check summary: only on a click, its cost first ("1 sentence in 1 row — under $0.01, one
  small question per row"); greyed with the reason when the AI or `mix_rewrite` is missing. One `mix_rewrite` question per failing row
  (the sentence, what to leave out, the row's colour and size); an answer that still fails a check is not used; asked again, it is a new
  question. A text edited by hand in a row is checked, never rewritten by itself.
- Test: `tests/create-row-text-test.js` (39). No backend change; nothing is sent to Amazon.

## The Parent SKU box, the family's measurements, the SKU rule (11–12 Dec 2026, `src/app/listing/family-parent.js`)

**1. Parent SKU (Existing listing)** — a box beside "Copy from this SKU".
- Only the parent's SKU is taken from it. The text, the attributes and everything else still come from the SKU in "Copy from".
- Prefilled with the copied SKU's own parent; changeable. Checked against our listings, both brands (the listing cache, Listing Health):
  "✓ RTC-148-P — a parent in our Ridhi listings · variation type Size & colour · 14 children"; another brand's parent, a child SKU, or a
  SKU we don't have are said in words. RTC148-P finds RTC-148-P.
- An existing parent: every new row goes under it — Parent SKU column, Child, Variation, the parent's variation type — and **no parent
  row** is made (it is on Amazon). Step 3 shows it read only. A colour + size the family already has is skipped (as before).
- No parent, or a new one (not in our listings): step 3 makes the parent row. An empty box is never filled by itself: step 3 offers
  "Use RTCMARIGOLD-P?" (prefix + design + -P); with no design "Use RTCP?" and "type a design name for a clearer parent SKU
  (e.g. RTCMARIGOLD-P)".

**2. The family's measurements, by majority vote.**
- When step 3 opens under an existing parent, its children of the sizes being made (and those whose size Sellora doesn't know) are read
  with `?lfix=get` — the read-only route Sellora already uses; one at a time, at most 30 per parent, with the line "Reading the family's
  measurements 7/14 (read only)…". A child read before is kept in this browser for a week (`sellora.fp.kids`). No new backend read.
- Per size (60x90 = 90x60) and per measurement — item length / width / height / weight, package length / width / height / weight — the
  value most children of that size have, number and unit voted together. Under each size's box in Fill for all rows: "from the family:
  7 of 10 (60x60)".
- A tie, or no child of that size: nothing is guessed (not from the size, not package weight = item weight) — the box is asked, with the
  family's values: "the family is split — type it: 25 Pounds (2) · 26 Pounds (2) of 4 (60x90)" / "no 60x150 Inch child in the family —
  the family has: 20 Pounds (60x60) · …".
- Units only as the template's own words ("pounds" → Pounds); a unit the template doesn't list, or a number in a unit, is never used
  (that child's value doesn't decide). A value typed in this draft (the size's box, Fill for all rows, the row's cell) always wins.

**3. The SKU rule — every product, category and brand: no "-" right after the prefix.**
- RTC-148-6090 → RTC148-6090 · RTC-305-6R → RTC305-6R · CPC-1691 → CPC1691 · CPC-909-17295 → CPC909-17295. The prefix: RTC, CPC, the one
  in Prefix, or (another prefix) the letters before a number (RCTB-507-1516 → RCTB507-1516). Letters that run on past our prefix
  already follow the rule and keep their dash: RTCDH-052, a parent named by its design (RTCMARIGOLD-P).
- Every SKU Sellora makes: automatic, blocks, all combinations, Starting SKU + Apply, Continue this sequence, the one-SKU suggestion.
- A SKU typed by hand the old way is kept as typed and offered "Use RTC148-6090?" (rows list, Starting SKU, Parent SKU, Check rows) —
  never changed by itself. SKUs on Amazon, a family's children and the stock file's keep theirs.
- Every clash check treats RTC-148-6090 and RTC148-6090 as the SAME SKU, both brands (`ffSkuKey`).
- Tests: `tests/create-family-parent-test.js` (52); old-form expectations updated in the blocks, flat-file, category and quality tests.
  Nothing is sent to Amazon; no backend change.

## Typing never interrupted + every child's text a ditto copy of a good model + the Category profile follows the brand (12 Dec 2026)

**Typing (`type-guard.js`, `tg*`).** The cause: step 3 was drawn again 400 ms after every key (`ffChanged` → `ffRedraw` replaces
`#ffBox`), and reads finishing (the family's measurements, the category profile, the draft) drew the page while a box was typed in. A
box that became complete moved into the closed "Filled automatically" fold: the focus fell to the page, the next keys were lost, the
page jumped. Now, for every Create Listing box (price, measurements, "Fill for all rows", a row's own boxes, a block's price / qty, the
wizard's boxes):
- nothing is drawn while a key was pressed in the last 600 ms; every draw asked for (`clDraw`, `cwDraw`, `ffRedraw`, the family read's
  progress) waits and runs once when typing stops, the box is left (after the click), or Enter;
- every draw gives the box back its focus, cursor and place on the screen (the page scrolls by what moved above it);
- the entry being typed in stays in its part of the panel ("needs you" / "Filled automatically") and in its order until it is left;
- "12." / ".5" are allowed while typing and tidied when the box is left (12, 0.5).

**The model (`text-model.js`, `tm*`).** Every child's title, bullets, description, Item Highlights and search terms are the model's,
part for part, with only our values swapped in (the swap every row already had). The model is "Copy from this SKU" (Existing listing,
Follow the family) or the Reference ASIN (New listing). It is judged by our rules first (`tmBreaks`: `cqQuality` lengths and format,
the title rules of `aiCheck`, claims we never make, another brand, another product's sentence). If it breaks them, the sibling of its
family that follows them all is used ("Model: RTC501-6060 — RTC500-6060 broke 2 rules (…)", on the family card and above step 3's
rows); none does → the usual model, each child fixed by our rules. A model picked by hand stays.
- Item Highlights: the model's own first (its parts in its order, our values swapped). Its format decides two points of the Item
  Highlights house style — a size / number and the separators — when the model's own Item Highlights have them.
- Every child's lengths (`tmFitRow`, after its own values are swapped in): title 60–75 (`tmTitleFit`: a claim we never make goes; over
  75 the least important words go from the end, never the brand, product, colour, shape or size; under 60 how it is made, its material,
  its design after the colour), bullets 300–450, Item Highlights 100–125, description 800+ — only true sentences that pass every row
  check (print method, word rules, seating, wrong product, seasons, cross-sell). Check rows judges every child's own lengths.

**The Category profile follows the listing's brand (`cpfBrand`).** The Brand chosen in the steps (also right after a CPC SKU is copied);
else the account; none chosen: the template in use's account. The card says "Category profile · CPC · tablecloth — learned from N CPC
tablecloth listings", is read again for another brand, and Manufacturer comes from the brand (CPC → Cotton Print Club, Ridhi → Ridhi).

Tests: `tests/create-ditto-test.js` (45); real typing in headless Chrome (15 checks). Nothing is sent to Amazon; no backend change.

## The hard title rule + every child's text = the model's own (12 Dec 2026, 2nd, `src/app/listing/text-model.js`)

**The model** is the family's model sibling (Follow the family) or the copied SKU / ASIN. It is judged by our rules except lengths
(`tmHard`): a length is fitted in each child, so it is never a reason not to copy. A model with too little text (fewer than 3 bullets,
or bullets of a few words — `tmThin`) or another product type's word is not copied.

**Title parts follow the model only (`tmModel`, `tmParts`, `tmTitleParts`).** Shape only if the model's title has a shape, size only if
it has a size, colour only if it has a colour, in the model's order. A part the model's title does not have is never added (the shape
the size says is not put in — `cpyTitleShape(…, { add: false })`) and is taken out if something put it there.

**Never over 75 (`TM_MAX` = 74).**
- Over 75: cut to 74 or less. The least important words go first, from the end; a phrase ("Hand Block Print", "100% Cotton") goes whole.
  Never cut: the brand, the product, a "Set of N", or a part the model has (colour, shape, size, unit).
- Then shorter in the model's style: "Inch" → "In" only when the model writes "In".
- Still over 75: a red error in Check rows, "Title over 75 (N characters) — choose what to drop", with up to 4 one-click choices that
  each give 74 or less (`tmDropChoices`, e.g. "Drop “Rectangle” (→ 70)"; never the product). It blocks the download until chosen.
- Under 60: true words (how it is made, its material, its design) after the colour, up to 74. `cqShortenTitle`, `cpyTitleRowLong` and
  the Step 1 title also stop at 74.

**"Blocked by the safety check" always comes with a fix (`ffSafeAct`).**
- A row of another colour or size than Step 1 no longer "would lose" Step 1's colour, size or shape words: those are swapped, not lost.
- What is left gets [Put “X” back] (where the old title had it, when it fits in 74 and is not a part the model lacks — `ffPutBack`)
  and [Leave it out] (the words OK'd for this listing, `ffS().ttlOk`).

**Bullets, description, Item Highlights and search terms = the model's own text.**
- Prepare copies them (`clAiWrite({ ditto })`, `fyPrepare`, `tmDittoSrc`) with only our values swapped (colour, size, shape, pack): the
  same words, order, headings and paragraphs. A field the model has none of is written by our rules.
- With a model to copy, Prepare does not ask the AI. "✨ Ask the AI" still asks it on its own button.
- The cards say "Copied from the model RTC…'s own text — only our colour, size and shape swapped".
- A size is found however the text spaces it, and is written the model's way ("15.7 x 11.8 x 5.9" → "19.7 x 14.6 x 6.7").
- A decimal point is not a sentence end (`fySentences`), so "19.7 x 14.6" is never split.
- The model's search terms get no shape words added where they name none.
- Sentences are added only where the model's own text is under our lengths (bullets 300, description 800, Item Highlights 100). Each
  one added is listed on the row: "Fixed for this row: description: 166 → 834 characters with true sentences — added: “…” “…”"
  (`base.added`).

Tests: `tests/create-ditto-test.js` section 7 (79 checks in all):
- tablecloth, rug, cushion: word for word;
- basket: "Strawberry Pink" 19.7x14.6x6.7, 82 → 73;
- a model without shape;
- 82 → 74 and 52 → 60–74;
- a short description, with its added sentences listed;
- "Inch" → "In" only after a model with "In";
- the over-75 choices;
- the safety check with its fixes.

`tests/create-prepare-test.js`: Prepare copies the model; the AI questions are asked with the ✨ button.

## Copied values in the template's words + every red error has a box + the family's SKU pattern (12 Dec 2026, 3rd, `src/app/listing/template-words.js`, `src/app/listing/sku-pattern.js`)

**Copied values are written in the template's own words (`tpwWord`, `tpwOwn`).** An Existing listing copied with "Read every
attribute" holds Amazon's internal form (`CL.attrs`). Every copied column now goes through one converter before it reaches a cell:
- true / false → the template's own Yes / No words (Skip Offer `false` → No; Batteries required, gift message / wrap the same);
- an enum → the template's label (ffPick: label, or the code in brackets);
- a unit → the template's unit word ("pounds" → Pounds);
- a country code → its name (IN → India);
- anything else that is in the template's list, or a column without a list, is kept as it is.

**Amazon's internal ids are never copied (`tpwIsId`).** Shipping Template (merchant_shipping_group) and the other shipping-group columns:
a UUID, a long hex string or a value like "legacy-template-id" is Amazon's own id, never one of the template's values.
- The family's value is used when most of the family (at least 2, strictly ahead) has one of the template's values:
  "from the family: 4 of 6" (`tpwFamily`; family-parent.js keeps those words per child, `tpwKeep`).
- Else the choice made last time for this brand and product type: "as chosen last time" (`tpwPickOf`). It can be changed; the new
  choice is remembered (`tpwChosen`). Kept in localStorage `sellora.tpw.picks` and the shared document `history/tplwords`
  (`{ kind, picks, by, at }`; not written by the test site).
- Else it is asked in "Fill for all rows" with the template's list: "The copied listing has “legacy-template-id” — Amazon's own id,
  not one of these: choose one (remembered for Ridhi tote bags)".

**A copied value not in the template's list** goes to "Fill for all rows" with the list and a "Use “closest”" button
("Copied “X” is not in Amazon's list — choose one"). Until chosen, Check rows has a red error: "Shipping Template (US): the copied
listing's "legacy-template-id" is Amazon's own id, not one of the template's values — choose one in "Fill for all rows"".

**Every red error has a box to fix it (`ffBoxOf`, `ffGoBox`, `ffNoBox`).** Each red error in Check rows says where its box is and has a
"Go to the box" button: the box in "Fill for all rows" (opened from "Filled automatically" when it is there), the row, the SKUs, prices,
UPCs, the parent, Step 2, the pictures or the table. Skip Offer and Shipping Template now have a box when they are red or copied wrongly
(`ffOddVal`; older templates get the column too, `ffExtraCols`). `ffNoBox()` lists any red error without a box: the tests check it is
empty.

**New SKUs continue the family's own pattern (`skpDetect`, `skpPattern`).** Only for an Existing listing in an existing family. The
pattern is read from the children's SKUs (the live family and the colour/size blocks):
- a running number ("R-TBG-508": the same stem, numbers ≥ 60% of the children) → the highest + 1, same width, in row order, skipping
  every number already used by either brand (`skpRunner`, `ffTaken`);
- prefix + colour code + size ("RTC-148-6060": ≥ 60% end in their own size code) → the family's form, its dashes kept (`skpCsSku`);
- no clear pattern → our automatic SKUs, and the line says so.

It is shown above the SKUs: "Family pattern: R-TBG-### (last R-TBG-508; 6 of 6 children) → new: R-TBG-509, R-TBG-511 … R-TBG-515".
A typed SKU or a Starting SKU still wins. In an existing family the family's form is kept (R-TBG-509 keeps its dash; no "Use …?"
offer). The "no “-” after the prefix" rule is for new families and new listings only. Step 2's SKU suggestion follows the same
pattern.

No backend change; nothing is sent to Amazon.

Tests:
- `tests/create-template-words-test.js` (79 checks):
  - Skip Offer false → No; legacy-template-id → the family's value, the remembered choice, or asked;
  - five more boolean / enum / unit / country columns;
  - every red error has a box, and the negative check;
  - R-TBG-508 → R-TBG-509 …, with a gap (numbers used by CPC and Ridhi skipped);
  - a colour-size family (CPC tablecloth), a rug with no pattern, both brands;
  - a new listing: no pattern.
- `tests/create-family-parent-test.js` section 3: an existing family keeps its own form (RTC-148-6060); the new-form checks run for a
  new family.

## The model = the "Copy from this SKU" listing: SKUs, title, highlights, bullets (13 Dec 2026, `src/app/listing/sku-pattern.js`, `src/app/listing/text-model.js`)

This applies to every category and both brands. In an Existing listing the model is the SKU in "Copy from this SKU", read with "Read
every attribute". In a New listing the Reference ASIN plays the same part.

**The SKU is built from the Copy-from SKU (`skpParse`, `skpPattern`, `skpSku`).**
- The prefix is the letters before the first number: CPCRU-078-60120 → "CPCRU"; RTC-148-6090 → "RTC".
- The dash rule: a new child SKU is prefix + our colour code + "-" + our size code, with no "-" right after the prefix. The size is
  written the way the Copy-from SKU writes sizes; a round size follows the family's round sizes. Examples:
  - CPCRU-078-60120, colour 305, 60x90 → CPCRU305-6090;
  - RTC-148-6090, colour 101, 60x60 → RTC101-6060;
  - colour 305, 90 Round → RTC305-6R.
- A Copy-from SKU with a running number and no colour or size in it (R-TBG-508) → the family's numbers continue in the family's form:
  R-TBG-509, skipping every number used by either brand.
- A prefix typed in step 3 wins over a running number (`skpPfxTyped`): our rule with that prefix ("the prefix you typed wins").
- The line above the SKUs names the rule used, for example "Built like CPCRU-078-60120 — prefix CPCRU + our colour code + “-” + the size
  the way it writes its 60x120 → 60120 · the dash rule: no “-” after the prefix → new: CPCRU305-6090, …".
- Parent: under an existing parent (the Parent SKU box), that parent is used. A new family's parent is offered as prefix + design name +
  "-P" (CPCRUMARIGOLD-P), one click; it is never filled by itself.
- Clashes are checked against both brands and the file; RTC-148-6090 = RTC148-6090. A typed SKU or Starting SKU still wins, with
  "Use <dash-rule SKU>?" in one click. Existing SKUs on Amazon are never renamed.

This reverses the 12 Dec 2026 (3rd) rule above that an existing family keeps its own dashes (RTC-148-6060): the dash rule now applies
in existing families too, and the running-number form is kept only for families that number their children.

**The text is a ditto of the model (`tmSrc`, `tmOurs`, `tmFive`; create-listing.js `clAiWrite` ditto, create-new.js `cnDitto`).**
- Title: the model's title word for word, with only our values changed: colour, size, shape, pack ("Set of 6") and design name
  (`tmDesignIn` reads it from the parent SKU, e.g. CPCRULOTUS-P → "Lotus"). It is cut to 74 or less only when our values make it longer.
  A title under 60 is never made longer by itself: Check rows offers "Make it longer (true words)" (`ffTitleKept`).
- Parent row: the model's title without colour and size; its bullets, Item Highlights, description and search terms are the first child's.
- Item Highlights: the model's, the same for every row, with only our values changed.
- Bullets: exactly 5 for every category, linens too, in the model's headings and order.
  - More than 5 → its first 5 ("the model has 7 bullets — its first 5 kept; left out: …").
  - Fewer → its own bullets, plus ours written in its heading style for the topics it lacks, and the note says which ones were added.
- Description and search terms: copied, with only our values changed.
- "Prepare" (Existing) and "Prepare from <SKU>" (New) both do this. ✨ Ask the AI is a separate button. With Follow the family on,
  "✨ AI write" asks the AI in the family's format (`clPrepare({ ai: true })`).
- Print method: when step 2's "How is it made?" is answered, only the title's method words follow the answer (`clPmTitle`). Sentences
  that name another method are listed in Check rows with "Change to …".

**Checks stay; nothing is rewritten silently.** A sentence that fails a check is shown in Check rows with its fix:
- a claim we never make ("best") → "Take it out";
- another product → "Replace this sentence";
- an out-of-season word → "Fix".
Lengths are fitted only after their button (`ffS().fit`, `tmFitOk`):
- "Add true sentences": bullets under 300, a description under 800;
- "Shorten": bullets over 450;
- "Fit to 100–125": Item Highlights;
- "Make it longer": a title under 60.
Only colours and sizes we sell are named (row-text.js, as before).

**A better sibling is only an offer (`tmPick`, `tmRefPick`).** When the Copy-from SKU breaks one of our rules, it stays the model. A
sibling that follows every rule is offered with "Use <SKU> as the model?". If no sibling follows every rule, the one that breaks fewer
rules is offered, never one with thinner text. The click makes it the model ("picked by you").

No backend change; nothing is sent to Amazon.

Tests:
- `tests/create-copyfrom-test.js` (74 checks):
  - SKUs: CPCRU-078-60120 → CPCRU305-6090 for 3 colours × 2 sizes; RTC-148-6090 → RTC101-6060 and a round RTC305-6R; R-TBG-508 →
    R-TBG-509 / R-TBG-511; a typed prefix wins;
  - parents and clashes: the existing parent used; CPCRUMARIGOLD-P offered and taken in one click; the clash RTC-148-6090 = RTC148-6090
    and a clash across brands;
  - text: title ditto and parent title; Item Highlights identical except our values; 7 bullets → its first 5; 3 bullets → 5 (2 filled,
    listed); "best" shown with "Take it out";
  - every category: tablecloth, rug, cushion, tote bag, basket;
  - the New listing with a Reference ASIN; nothing sent.
- Updated to these rules: `create-ditto-test.js`, `family-format-test.js`, `create-row-text-test.js`, `create-family-parent-test.js`,
  `create-template-words-test.js`, `create-sku-seq-test.js` and the create-* tests that now expect 5 bullets.
- `tests/fixtures/tablecloth-writing-golden.json` is regenerated: its bullets are now 5; the titles, highlights, description and
  keywords are unchanged.
