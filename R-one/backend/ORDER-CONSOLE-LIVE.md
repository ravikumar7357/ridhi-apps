# Order Console on the server's rows: prepared, off

Written 25 Dec 2026. Nothing here is live. The rules are `SWITCH-ON.md` (when) and `GO-BACK.md` (the way back). The owner gives the yes.

## What is there

| Piece | State |
|---|---|
| `src/erp/order-lines.ts` (`POST /erp/read/order-lines`) | Works out the lines with the live page's own code. Read only. |
| `ERP/frontend/app/src/app/core/erp-live.js.off` | The page's part. Not in the build list, so no page loads it. It has two switches and two lists of people, one for the test site and one for the live one. Both switches are `false`, both lists are empty. |
| `ERP/frontend/app/tests/erp-live-test.js` | Its test. |
| Hook in the screen, way to ask, age of the answer | **Not there.** Listed under "Before it can be tried". |

The file ends in `.off` because `tests/assemble.js` refuses to build the page when a `.js` file under `src/app` is not in `ORDER`.

## What it does when it is on

1. The page draws its own rows at once, as today.
2. It asks the server. Within 1 second, all pages of the answer must be there, whole, newer than the page's data and of the right shape.
3. If a figure differs, the screen is drawn once more with the server's lines. If all are the same, it is not drawn again.
4. An answer in doubt is never shown. If the page's own rows are on the screen, they stay and nothing moves. After 3 failures in a row the server is left alone for 5 minutes; after `old_way` at once.
5. While the server's lines are on the screen, it asks again about every minute (up to 90 seconds), also when nobody touches the screen. Not when the browser tab is out of sight.
   - No new answer (too slow, busy, no connection, the server could not read its lists): the lines stay, because they are still newer than the page's own. After 3 minutes without a new good answer the page's own rows are drawn again. **Then figures can jump back to older ones.**
   - `old_way`, a refusal, a wrong shape or other lines: the page's own rows at once.
6. A redraw waits up to 15 seconds while the message line shows something else than the last draw wrote (an error of a save). This needs `calm` in the hook.
7. A page that knows it is an older version ("new version" bar) does not use the server's lines.

It covers the two book views (pending, complete and handed over), up to 1,800 lines. It never saves.

## What is really gained: almost nothing yet

- **No time.** The page still loads all its lists and works out every line before it asks. The server's answer comes on top.
- **More work, not less.** Each question makes the server bring its lists up to date when its copy is over 30 seconds old. An Order Console left open in sight asks about once a minute.
- **Only the figures of the line** (ordered, cut, issued, received, made, still to do, status) and the tiles made from them come from the server. QC, store, FBA,
  printing, quantity changes and the list of lines itself still come from the page's memory.
- **It will often not be used.** Right after the page has loaded, the server's copy is usually older than the page's data and is refused. When the server has to
  read its lists again first, 1 second is likely too short. Neither has been measured on the live server.
- **What it does give:** real use of the way there and the way back, with a few people, at low risk; and now and then a figure somebody else has just changed.

### Two risks no check here can stop

1. **A wrong figure of the right shape IS shown.** The page checks count, age and kind of the figures, not whether they are right: a newer right figure and a wrong one look the same. Only the two weeks without unexplained differences (condition 3) protect against this.
2. **The server and the page can run different versions of the page's code.** Then a figure can be worked out in another way on each side. A page that has noticed the new version stops by itself, but it looks only every 5 minutes, and it does not notice when the *server* is the older one. So on the day, and after every release: compare `release` in `localStorage.elvDiffs` with the released commit, and let the pilot people reload.

### What must follow before the gain is real

| # | Step | Why |
|---|---|---|
| 1 | The screen is drawn from the server's answer **before** the page's lists are there | Only then is it faster to open |
| 2 | The row, the dropdowns, the tiles and "rows with no order" are drawn from the answer (`cols`, `options`, `tiles`, `orphans` are already in it) | Today the row reads QC, store, FBA and printing from the page's lists |
| 3 | The Order Console no longer loads the big lists; its buttons fetch what they need | The download of about 11 MB (figure from `ROADMAP.md`) goes only then |
| 4 | The server keeps its lines ready, renewed in the background | So that a question does not wait for a refresh |
| 5 | A new way back is tested | From step 3 on the page has no own rows at hand: going back means loading the lists first, and takes that long |

Steps 1 to 3 are a new piece of work on the screen, with their own two weeks of comparing.

## `SWITCH-ON.md`: what is not met

| # | Condition | Today |
|---|---|---|
| 1 | Under 500 KB | About 41 KB on the test site, for one page of rows (`SWITCH-ON.md`). A list over 600 lines needs 2 or 3 pages. To measure on the office PC |
| 2 | Under 1 s | **Not measured.** And the page's own loading time does not change |
| 3 | 2 working weeks without an unexplained difference | **Not met.** One "the same" on the test site is noted (`ROADMAP.md`); no two-week record was found |
| 4 | No server errors in the same 2 weeks | **Not met.** On 24 Dec big reads left the live server without an answer and it restarted. The one-at-a-time line (`src/lib/read-lane.ts`) is the answer to that; it must first show two quiet weeks |
| 5 | Way back tried on the test site | **Not done** for this screen |
| 6 | One named person watches | **Not named** |
| 7 | Date | None |

Also open in `ROADMAP.md`: the server has not been tried under the load of the whole office.

## Before it can be tried, on the test site first

1. The server says how old its answer is (`readFrom` and `now` in the answer). **Without this every answer is refused**, on purpose: `at` is the moment the server finished working, so a save made while it was reading could be missing. While the server knows that a late save may be missing (up to 2 minutes after a save of a whole list), it must say so by giving 1970 as `readFrom`; the page then says `older`.
2. `core/erp-server.js` gets `srvLiveAsk`, and gives the server's `code` on, so `old_way` and `busy` are recognised.
3. `erp-live.js.off` becomes `erp-live.js`, goes into `ORDER`, and the screen gets its hook.
4. The test joins the list in `checks.yml`.
5. On the test site: the **test** switch and one person in the **test** list. Never the live ones: both sites are built from the same files. The comparing asks the same read at the same time and the two wait for each other, so switch "Order Console" off under Change history, "Server check" while speed is measured.
6. The drill: see the server's rows, set `old_way`, see the page's own rows, set it back, see the server's again. Write the date into `SWITCH-ON.md`.

The live server's address is not in the page. It is added last, in its own change, after the owner's yes. Until then a live page asks nobody, whatever the switches say: the module stays off unless the address the page would use is the live server's own. So a live sign-in cannot go to the test server from here.

## The day

| Step | Who |
|---|---|
| 1. All 7 lines of `SWITCH-ON.md` are filled in, and the owner says yes to this day and these people | Owner |
| 2. `/health` is good: `oldWay` off, `reads.noRoom` not rising, no restart in the last days (`startedAt`) | Person who watches |
| 3. Release with the address, the **live** switch on and **one or two** e-mails in the **live** list. Morning, not on a dispatch day | Lead |
| 4. Those people reload and work as usual. In the browser console `localStorage.elvCount` shows what happened, per day, and `localStorage.elvDiffs` which figures differed | Person who watches |
| 5. After 1 hour and at the end of the day: the counts, `/health`, the server log lines `"read":"order-lines"` | Person who watches |
| 6. One line a day is checked by hand: server's figure against the register | Pilot person |
| 7. More people only after two quiet weeks and a new yes | Owner |

**Stop at once when** a figure on the screen is wrong, the server restarts, `reads.noRoom` rises, or saving gets slower.

## How to go back

| How | Works for | How fast |
|---|---|---|
| `old_way` in the database (`GO-BACK.md`) | Everybody; also puts every job and save on the old way | New questions are refused within 5 seconds. Rows already on a screen go by themselves: about 90 seconds when the screen is in sight, about 3 to 4 minutes when the server does not answer or the browser tab is out of sight. **Quicker: every pilot person reloads the page** |
| `localStorage.setItem('erpLive', 'off')` in the console, then reload | One browser | At once (without the reload within about 30 seconds) |
| `ORDER_LINES` off on the server | This read only | After a restart of the server, and up to 4 minutes on open screens |
| Release with `ELV_ON.live = false` | Everybody | A release, then a reload |

Nothing has to be put right afterwards: this part saves nothing.

## Who watches what

| What | Where | Good |
|---|---|---|
| Used, refused and why | `localStorage.elvCount` in each pilot browser's console | `used_same` most. `used_other_figures` goes up with every answer, about once a minute, as long as one figure differs |
| Different figures | `localStorage.elvDiffs` in the same browser: order and SKU, field, the page's value, the server's, when, release | The register (Change history) shows a save in between that explains it. Anything else is a fault: go back |
| Too slow | `late`, `rested` | Rare. If not, the 1 second is not met: do not go on |
| Server | `/health` (`startedAt`, `reads`), log | No restart, `noRoom` stays the same |

`older` is normal right after loading or saving. The counts stay in that browser (20 days) and hold numbers only. `elvDiffs` stays there too: the last 100 differing figures, at most 20 from one answer, each once. It holds order numbers and SKUs, no person's name or e-mail; `printer` is the printer's code.
