# Listing word rules — sizes, search terms, suggestions

The one place these rules live in code is `src/app/listing/listing-rules.js` (the suggestion-words rule `lrSuggestWords`, the title fix
`lrTitleFix`, the detectors). Every screen that suggests or checks text uses it: Listing Health, Listing Errors, Listing Workspace, Fix all
titles, Fix all search terms, the Title optimiser, the Season planner, Create Listing and every ✨ AI suggestion (`listing-ai.js`).
Sellora only suggests: nothing is sent to Amazon until a person checks it (Check with Amazon → approve).

## Sizes are accepted as written (manager, 2 Dec 2026)

The size ORDER and size FORMAT rule is removed. A size is never checked, flagged or rewritten for how it is written:
**120x80 and 80x120, "×" and "x", `60" x 60"` (Square), `72x140Inch`** — all accepted, and kept exactly as the source has them (our
listing, a sibling, the stock file, what was typed).

- **The one size issue left: Size missing** — a field that should name a size names none (a title with no size at all): "Size missing", or in
  a family whose children name sizes "Size missing — no size in the title; N sibling(s) name theirs". Its fix puts in the listing's own size
  exactly as the catalogue / Amazon writes it ("Inch" added only when it names no unit).
- A **new** listing (Create Listing): its size is what was typed — "60x90" stays 60x90; the copied text's old size becomes the typed one, and the
  same size written the other way round in the copied text is written in the typed order, each text keeping its own "x" / "×" / spaces / unit.
- **Removed:** "Size formatting inconsistent", "Size order" (was "Dimension order inconsistent"), "Variation naming inconsistent" (siblings
  writing their size differently), "Missing "Inch" after the size"; the size short forms of a 74–75 title ("54x54" without spaces, "In" / `"`
  for "Inch"); the Workspace sheet "Sizes written smaller-first"; Create Listing's "Size order — … should be …" suggestions and every
  "Fixed: 70x108 → 108x70" line; Follow the family's "the family writes 70×108 … house style says 108x70" warning and its size fix of the whole
  family (its only fix — the button is gone); the AI prompts' "bigger number first" (they now say: keep every size exactly as given).
- A saved rule list that still names a retired rule drops it on load (`LR_SIZE_RETIRED`) — it can neither run nor be saved back.
- **Unchanged:** SKU patterns — `{L}{B}` are still length × breadth, bigger first (`lrDimPair`, only for SKUs and the flat file's "Longer /
  Shorter Edge" columns, never a text); seating by size works with either order (60x90 = 90x60); the shape the size says (Square for 54x54).
- Tests: `tests/size-as-written-test.js` (80x120 not flagged anywhere, 108×70 kept as written, "Size missing"), `tests/rule-pin-test.js`
  (re-pinned: only the size numbers moved, every other rule as before).

## Search terms

- Our brands (Ridhi, Whimsical Corner, CPC, Cotton Print Club) and the important words (print, block print, hand block print, blockprint,
  hand, handmade, hand printed) are kept once each — they may repeat the title. For a ✨ AI suggestion "already in the title" is never an issue.
- Phrases stay together: hand block print, block print, hand printed, colour phrases (natural spring, navy blue).
- Always out: repeats, other brands' names, another colour / size, a shape the size does not say (54x54 is Square: no "rectangular"), low-value
  words, leftovers.
- **Fragments** (30 Nov 2026): a word that means nothing alone — `seater` without its number — goes (`6 seater` stays) and is never added.
- **Seasons — one rule** (30 Nov 2026): a season word (christmas, xmas, halloween, thanksgiving, easter, valentine, hanukkah, diwali, eid,
  ramadan, passover, fall, autumn, spring, summer, winter, holiday, patrick, independence, mothers, fathers, newyear) stays **only when the
  listing itself says that season** (its title); otherwise it goes — every season word alike ("fall" is never kept while "holiday" goes).
  The Season planner adds the seasons in their window.
- At most 249 bytes (spaces and ; , . do not count).
- ✨ AI = correct, not rewrite: the AI gets the current search terms and changes as few words as it can; the card shows
  **Kept N · Removed N · Added N** (three short lines, the whole lists under *Show details*).

## Create Listing — likely typos (30 Nov 2026)

Before Check with Amazon, a suggestion only (one click to take it, never blocking): a percent typed as a 5 (`1005 cotton` → **100% Cotton**),
and a colour, fabric or material 1–2 letters off one the family already writes (`Nature Spring` → **Natural Spring**).

## Long titles: the shape is never dropped (manager, 2 Dec 2026)

- Rectangle / Square / Round / Oval is an **identity word**: no title suggestion ever drops it to fit the length (and the safety check
  `lrTitleMissing` blocks any suggestion without it).
- To fit, in this order (`lrShortenTitle`): **(a) low-value words** — gift, Indian, decorative, vintage (Vintage, Vintage Style, Retro),
  the uses (for Kitchen, Party, Dinner, Reusable…), whole phrases, the last one first; **(b) a word said a second time** (its second time —
  never inside a longer product phrase such as "Napkins Set"); **(c) the material** ("100% Cotton"); **(d) the non-size 74–75 short forms**.
  Only when that order cannot fit the length rule's minimum is the material tried first.
- Still too long with only important words left (brand, colour, print, shape, product, size): **held** — "Only important words left — edit by
  hand (N characters, over 75)", no suggestion (Fix all titles, Listing Errors, the Workspace, the Optimiser, ✨ AI titles).
- Tests: `tests/title-shape-test.js` (77-character titles), `title-product-test.js`, `title-fix-test.js`, `fix-all-test.js`.
