# Free check on this PC

This runs the new server on your own PC, only for the **Test page**. It costs nothing. It reads the real factory data and never saves. The live server and its jobs are not used.

The first time, check **screens only**, as below. Do it at a quiet hour: it reads all the lists once.

**Before the first time**

- Node.js 24 must be installed.
- The file `.env` must be in the folder of step 1, with `SUPABASE_SERVICE_KEY` filled in. The database password is **not** needed to check screens; `DATABASE_URL` is needed only for `--saves`. Never send that file to anyone.
- If the check says the server's packages are missing, type `npm.cmd ci` in the black window once. It downloads them.

**Steps**

1. Open the folder `R-one\backend` of the newest copy of the project in File Explorer. On Umesh's PC today that is `C:\Users\User\Downloads\erp-merge-wt\R-one\backend`. Click the address bar, type `powershell`, press Enter.
2. Type this and press Enter:
   `node tools/pc-check.mjs --first`
   This checks the six screens the published Test page can compare today: Order Console, Production flow, PPC, Quality control, Sales orders, Reserved stock. Later, without `--first`, it takes every screen and the live server's small memory; it will most likely run out of memory until that limit is raised.
3. Wait for **READY**. If it says **NOT STARTED**, it says what to correct. It never shows a value. Correct it and do step 2 again.
4. **Close every tab of the live ERP.** Then in Chrome open `https://ravikumar7357.github.io/ridhi-apps/replenish/` and sign in as admin. Look at the bar at the bottom:
   - It says **Test · live data · saving off**: right. The button beside it says "UAT mode on". Do **not** press it: it would turn UAT mode on.
   - It says **UAT mode · live data…**: press **UAT off** once.
   - There is no such bar: this is not the Test page. Close it and open the address above again.
5. Press F12, choose **Console**, type this line and press Enter (if Chrome refuses a pasted line, type `allow pasting` first):
   `localStorage.setItem('erpBackend', 'http://127.0.0.1:8080')`
   Reload the page. If Chrome asks to reach devices on your local network, press **Allow**.
6. Open the **Order Console** first and wait for its line in the black window. This first one can take 2 minutes. If it says "refused or failed", press Refresh on the screen and wait again. When it says "answered", reload the page. Then open the screens you want to check, one at a time, about a minute on each. **Do not press Save.** When finished, press **Ctrl+C** once in the black window and wait for the report.
7. In the black window type this and press Enter:
   `node tools/pc-check.mjs --page-log`
   Go to the page's **Console**, type this and press Enter. It copies the results:
   `copy(localStorage.getItem('srvLog') || '[]')`
   Copy nothing else. Go back to the black window and press Enter. The report comes again, now with *same* and *different*.
8. Type this in the page's Console, so the page uses the normal test server again:
   `localStorage.removeItem('erpBackend')`

**If no line appears in the black window**

1. Look at the bar at the bottom (step 4): UAT mode must be off.
2. Do step 5 again, with the reload. After three missed answers the page stops asking for 5 minutes; the reload ends that too.
3. If the page says *Not compared* for one screen, press Refresh on that screen once.

**Reading the report**

- *different*: the page and the server do not agree. The details are on the Test page: Change history, **Server check**.
- *not compared*: no usable answer, for example too slow. It is neither good nor bad.
- **RAN OUT OF MEMORY** or **OVER THE LIMIT**: the check has failed. Do not switch anything on.

The report is saved in `.erp-pages\pc-check-report.txt`. It has only names and numbers, so you may send it. The copied results are not kept in a file. Do not paste them anywhere: they can hold order details.

**Trying saves too (later, not the first time)**

`node tools/pc-check.mjs --saves` also tries each save and always undoes it. Until it is undone it can hold up a real save in the factory, in the worst case for a few seconds (about 7). So do it only when nobody is working in the ERP. Wait until the Order Console line says "answered" before the first save. Before **each** Save look at the bar: it must say **Test · live data · saving off**. If it does not, do not press Save: on the live ERP that would be a real save. On the Test page it then says "Saving is off"; that is correct. Some saves will show *not compared* because they take longer than the page waits.

**While it runs:** do not let the PC sleep, and stop it only with Ctrl+C, not by closing the window. Do not use `npm run local` for this check: without the right settings it can start real jobs that write.
