# Real-page checks in headless Chrome (Create Listing)

These scripts open the built Sellora page (`public/index.html`) in headless Chrome and click through it like a person.
A local mock backend answers every call. Firebase is replaced by `fb.js` (one test admin account, Firestore in memory).
Nothing is sent to Amazon, Firebase or the AI: every call is a read, and the drivers check that no create, patch or feed call was made.

They are **not part of the normal test suite**. No file here is named `*-test.js`, and nothing runs this folder by itself.
Run them by hand when you change Create Listing.

## Before you start

- Google Chrome installed. The default path is `C:/Program Files/Google/Chrome/Application/chrome.exe`; set `CHROME=<path>` for another.
- Node 22 or newer (the drivers use the built-in `WebSocket`).
- Build the page first, from the repo root: `node Replenish-App/tests/assemble.js --root Pricing-App`

## Run all of them

From the repo root:

    node Pricing-App/tests/chrome/run-all.js

It runs `make.js`, then each driver one after another, and prints a summary. The exit code is 1 if any driver fails.
Screenshots and each driver's output go to `<OS temp>/sellora-chrome-checks/` (each driver's folder is emptied first).
Options: `--out <dir>` for another folder; driver names to run only some, e.g. `run-all.js bk cf`.
A driver that does not finish in 6 minutes is stopped (`RUN_TIMEOUT=<ms>` to change).

## Run one

First `make.js`. It writes the files the drivers need next to itself: `index.html` (the built page, with Firebase swapped for `/fb.js`
and a `window.__H` hook), `tpl.xlsm` (the TABLECLOTH template fixture) and `fix.json` (the competitors from `tests/create-mix-test.js`).
Run it again after every build.

    node Pricing-App/tests/chrome/make.js Pricing-App

Then one driver: `node Pricing-App/tests/chrome/<driver> Pricing-App <out dir>`. Use an empty out dir: it gets the screenshots
and any download. Each driver starts its own server and Chrome and stops both at the end. Run them one at a time (they share ports).

| Driver | What it checks | Server | Ports |
| --- | --- | --- | --- |
| `drive.js` | New listing: fetch competitors, step 2 votes and comparison, ✨ Mix and its cost, step 3 (Fill for all rows dropdown, Starting SKU), then a backend before the paste (Prepare from our rules). Prints what it saw and takes screenshots; no PASS/FAIL count. | `serve.js` | 3123, Chrome 9333 |
| `drive-bk.js` | Colour + size blocks, one colour per block: switch, + Add block, size chips, ✕, step 3 rows and SKUs, Check rows, the built file; an existing family's pairs skipped. | `serve-bk.js` | 3123, Chrome 9334 |
| `drive-rx.js` | Blocks plus each row's own text: titles with the row's colour and size, Check rows "Text ✓", ✨ rewrite only on a click. | `serve-bk.js` | 3123, Chrome 9334 |
| `drive-fp.js` | Parent SKU box, the family's measurements by vote, the SKU dash rule, a new family's parent. | `serve-fp.js` | 3123, Chrome 9334 |
| `drive-type.js` | Real typing, key by key: focus stays, no jump, one redraw when typing stops. | `serve-fp.js` | 3123, Chrome 9334 |
| `drive-tw.js` | Copied values in the template's words, every red line's "Go to the box", the family's SKU running number. | `serve-tw.js` | 3124, Chrome 9335 |
| `drive-cf.js` | The model = the Copy-from SKU: SKUs built from it, its text copied with only our values, the Reference ASIN. | `serve-cf.js` | 3125, Chrome 9336 |
| `drive-sz.js` | The size in a new SKU written like the Copy-from SKU: RTCR296-60 → RTCR…-90 / -45 / -60, a model in our Round sizes codes keeps them, CPC bigger first (12060), the question asked once (90R clicked, remembered after a reload, Change, Other typed), the other brand asked for itself, the clash. A set is its own size: the family has Ivory Set of 2 → a new Ivory Set of 4 is made (blocks chips, Check rows), napkins 20x20 Set of 4 / Set of 6 with a price each. The sticky "Fill for all rows" folds when it sticks (Show, a click inside keeps it open, a click below folds it); every click is a real click that must land on its own element — none covered, no workaround. | `serve-sz.js` | 3126, Chrome 9337 |
| `drive-hand.js` | The download is never blocked: Check rows with errors → "Download anyway — N errors", the .xlsm and the .txt saved (real clicks). Hand edits always win: Special Features "Hand Block Print" / "Hand Block" typed + Enter (Enter never picks a value of the list, an orange "not in Amazon's list — kept as you typed" note), Country of Origin, a row's own title, step 2's Material over the copied one — in both files exactly as typed, kept after Prepare + Use all, Check rows and a reload ("Continue it"); "Undo my edit" puts each automatic value back. | `serve-sz.js` | 3126, Chrome 9338 |

Example:

    node Pricing-App/tests/chrome/drive-bk.js Pricing-App %TEMP%/out-bk

Each driver ends with `N passed, M failed` (except `drive.js`) and `PAGE ERRORS: …`. Its exit code is 1 on a failure.

## Files

- `make.js`: builds the page copy and the fixtures (see above).
- `fb.js`: the Firebase stub the page copy loads.
- `serve*.js`: the mock backend for one or more drivers. Each serves the page copy, `public/` assets and `/exec` answers from its own fixture data. `GET /__asked` lists every call.
- `drive*.js`: the drivers.
- `run-all.js`: runs all of them.

Generated files (`index.html`, `*.xlsm`, `fix.json`, `prof*/`, screenshots) are in `.gitignore` and never committed.
