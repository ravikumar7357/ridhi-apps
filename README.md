# ridhi-apps — start here

This repository holds five products — **ERP, Sellora, Flowmerce, Setu, FlowDesk** — plus the R-one backend they share.
How each one goes live, and what a folder move must not break: [HOSTING.md](HOSTING.md).

## Map: product → folder

The folders still have their old names (a move to `ERP/`, `Sellora/`, … is planned, one product at a time, see HOSTING.md
section 5). Until then this table is the map.

| Product | Part | Folder today | Runs on | Goes live |
|---|---|---|---|---|
| **ERP** | frontend | `Replenish-App/` (pages, `src/`), `shared/` (joined into the page), `meera/` (Meera, the assistant) | Firebase: fabricrush-replenish.web.app · Droplet copy: erp.ridhiblockprint.info/ | 1:17 pm / 6:47 pm IST release, or "Put it live now" |
| | frontend | `Inventory-App/` (inventory admin console) | Firebase project `fabricrush-inventory` | by hand only |
| | backend | `Repl-API/`, `Repl-API-CPC/`, `Backup-Script/`, `Report-Mail/` | Google Apps Script | clasp from the office PC |
| | database | `ERP-DB/` (Supabase `core`, rights, sync, cron) | Supabase (ERP project) | SQL run by hand |
| | deploy | `ERP-Hosting/` (Droplet container + front door) | Droplet | by hand + approval |
| **Sellora** | frontend | `Pricing-App/` | Firebase: price-research-48ff3.web.app | **every push to main, about a minute** |
| | backend | `Pricing-API/` (Apps Script; shrinking as routes move to R-one) | Google Apps Script | clasp from the office PC |
| **Flowmerce** | frontend + backend | `flowmerce-main/Flowmerce/` (`frontend/` Next.js, `src/` Python) | Droplet: erp.ridhiblockprint.info/flowmerce | merge to main → build → approval |
| | backend | `Flowmerce-Sync/` (Shopify → Supabase `flowmerce`) | Firebase Functions | push to main |
| | deploy | `flowmerce-main/droplet/` | Droplet | copied by hand |
| **Setu** | one app | `Creator-Setu/` (Next.js: screens and server code together) | Netlify now; Droplet erp.ridhiblockprint.info/setu after Switch day | merge to main → build → approval |
| **FlowDesk** | frontend + database | `FlowDesk/` (one page + SQL) | Droplet: erp.ridhiblockprint.info/flowdesk/ | by hand + approval |
| **R-one** (shared) | backend | `Backend/` (Node + TS; Sellora routes, MIS jobs, ERP reads) | Droplet: erp.ridhiblockprint.info/backend/ | by hand + approval |

Repository tools: `.github/workflows/` (one workflow per app, see HOSTING.md), `tools/`, `RELEASE.md` (how the ERP and
Sellora are released).

---

The rest of this page is about the two single-page apps, **ERP** (`Replenish-App/`) and **Sellora** (`Pricing-App/`).
Flowmerce, Setu, FlowDesk and R-one each have their own README in their folder.

## The one thing to know first

**Do not read `public/index.html` or `dist/index.html` to understand the code.** They are *generated* files of
15,000–56,000 lines: every source file joined into one page, because the app runs as one script. The real code is
in each app's **`src/`** folder, split into small files and filed by group. Each `src/` has a README with the map.

The generated `public/index.html` says this in a banner at the top. Inside it, every source file begins with a
`FILE: src/app/...` comment and every group with a `GROUP:` heading. `dist/index.html` is the same page with the
comments stripped, and it is what is deployed.

## Where to read the source

| Folder | What it is | Source to read |
|---|---|---|
| `Replenish-App/` | **ERP**: FBA replenishment, Shopify orders, sales orders, production, vendors, inventory, masters, pay, reports | `src/` (about 210 files), see `src/README.md`; order in `src/app/ORDER` |
| `Pricing-App/` | **Sellora**: research, sales, listing health, Image Manager, advertising, MIS | `src/` (49 files in 7 groups), see `src/README.md` |
| `shared/` | Code joined into the ERP page (adjustments, courier templates, imported orders), and `erp-data/` — the Firebase/Supabase switch Sellora's release reads | the files themselves |
| `meera/` | Meera, the ERP's assistant; her files are joined into the ERP page | `meera/README.md` |
| `Pricing-API/` | Apps Script backend for Sellora and for Shopify/MCF. Amazon SP-API, Ads API, Shopify | about 47 `.gs` files by topic. Start at `Code.gs`: the routes (`doGet` / `doPost`) |
| `Repl-API/`, `Repl-API-CPC/` | Apps Script backends for the ERP, one per brand (Ridhi, CPC) | `Code.js` |
| `Backup-Script/` | Nightly backup of the database to Google Drive | `Code.gs` |

**Where the data lives:** Firestore (Sellora's caches and settings, `perms/{email}` access rights) and the
Realtime Database (`pt_*` nodes: production, orders, inventory). Both are in the Firebase project
`price-research-48ff3`. Access rules are in `firestore.rules` and in the Replenish app's database rules tool.

## How a change is made

1. Edit the files in `src/` (never `public/` or `dist/`; the tools refuse to build from a hand-edited copy).
2. Join them into the page:
   - Replenishment: `node Replenish-App/tests/assemble.js`
   - Sellora: `node Replenish-App/tests/assemble.js --root Pricing-App`
3. Test (Replenishment): `node Replenish-App/tests/prod-test.js`, plus `shop-test`, `tabs-test`, `load-test`,
   `appv-test` and `fba-test` in the same folder.
4. Deploy: GitHub does it from `main` (see [HOSTING.md](HOSTING.md) and `RELEASE.md`). Nobody runs `firebase deploy`
   by hand any more.
   - ERP: merged to `main`, it goes live at the next 1:17 pm or 6:47 pm IST release.
   - Sellora: merged to `main`, it goes live in about a minute.
   - Apps Script (not deployed by GitHub): `clasp push -f`, then `clasp create-deployment -i <the existing deployment
     id>`. Reuse the same id, or the apps keep calling the old code.

## Why the code is one script, joined from files

Both apps began as a single HTML file with one `<script type="module">`, so every function shares one scope. In
October 2026 that script was cut into files without changing a line, and `tests/assemble.js` joins them back in the
order listed in `src/app/ORDER`. That keeps the shared scope exactly as it was. The cost is that a function in one
file can call a function in any other. To see who calls whom, run `node Replenish-App/tests/deps-report.js`. It
writes `src/deps.json`, which is generated and kept out of git.
