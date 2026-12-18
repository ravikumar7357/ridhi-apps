# How every app goes live — and what a folder move must not break

Written 18 Dec 2026 from the workflow files on `main` (commit d79d75f3). Read this before moving, renaming or deleting any
folder. The short version: **the servers never see our folder names — only GitHub's workflow files do.** So a move is safe
as long as the workflow files, `.gitignore` and the build scripts are changed in the same pull request.

---

## 1. The two places apps run

| App | Address | Runs on | Started by | Goes live |
|---|---|---|---|---|
| **ERP** (Replenish-App) | fabricrush-replenish.web.app | Firebase Hosting, project `price-research-48ff3`, site `fabricrush-replenish` | `replenish-hosting.yml` | push to main = tested only. **Live at 1:17 pm and 6:47 pm IST** if main changed (tag `live-site`), or by hand: Run workflow → "Put it live now" |
| ERP (second copy) | erp.ridhiblockprint.info/ | Droplet, container `erp-site` | `erp-droplet.yml` | by hand + approval (`erp-production`) |
| **Sellora** (Pricing-App) | price-research-48ff3.web.app | Firebase Hosting, same project, default site | `sellora-hosting.yml` | **every push to main that touches `Pricing-App/` or `shared/` is live in about a minute. No approval.** |
| Test ERP (both apps, saves off) | ravikumar7357.github.io/ridhi-apps | GitHub Pages | `test-erp.yml` | every push to `dev` |
| **Flowmerce** | erp.ridhiblockprint.info/flowmerce | Droplet, image `ghcr.io/ravikumar7357/flowmerce` | `flowmerce-droplet.yml` | merge to main touching `flowmerce-main/Flowmerce/` builds the image, then **waits for approval** (`flowmerce-production`) |
| **Setu** | erp.ridhiblockprint.info/setu (Netlify `creator-growth-engine.netlify.app` until Switch day) | Droplet, image `ghcr.io/ravikumar7357/creator-setu` | `setu-droplet.yml` | merge to main touching `Creator-Setu/` builds, then **waits for approval** (`setu-production`) |
| **FlowDesk** | erp.ridhiblockprint.info/flowdesk/ | Droplet, container `flowdesk-site` (nginx) | `flowdesk-droplet.yml` | **by hand only** + approval (`flowdesk-production`) |
| **R-one backend** | erp.ridhiblockprint.info/backend/ | Droplet, image `ghcr.io/ravikumar7357/rone` | `rone-backend.yml` | **by hand only** on main + approval (`rone-production`) |
| Flowmerce-Sync | Firebase Functions, codebase `flowmerce-sync` | Firebase | `flowmerce-sync.yml` | push to main touching `Flowmerce-Sync/` |
| Meera's router | meera-router.erp-9a0.workers.dev | Cloudflare Worker | `meera-router.yml` | by hand only |
| Inventory-App | Firebase (project `fabricrush-inventory`) | Firebase | **no workflow** | by hand from a computer |
| Apps Script (Pricing-API, Repl-API, Repl-API-CPC, Backup-Script, Report-Mail) | script.google.com | Google | **no workflow** | `clasp push` from the office PC, or pasted in the editor |

---

## 2. Firebase (ERP and Sellora): how a release works

```
push to main ──► GitHub workflow (working-directory: Replenish-App or Pricing-App)
                   1. assemble.js --check   public/index.html must equal what src/ makes
                   2. tests
                   3. ERP only: build-dist.js  → dist/  (comments stripped)
                   4. Sellora only: shared/erp-data/build.js switches its copy to Supabase data
                   5. FirebaseExtended/action-hosting-deploy  entryPoint: <app folder>
                        reads <app folder>/firebase.json → uploads "public" (Sellora) or "dist" (ERP)
```

What ties Firebase to our folder names (all must change together when a folder moves):

| Where | What it says today |
|---|---|
| `replenish-hosting.yml` | `paths: Replenish-App/**, shared/**, meera/**` · `working-directory: Replenish-App` · `entryPoint: Replenish-App` · `node ../meera/tools/autobank.cjs`, `../meera/tests/ci-gate.cjs` |
| `sellora-hosting.yml` | `paths: Pricing-App/**, shared/**` · `working-directory: Pricing-App` · `entryPoint: Pricing-App` · `node ../Replenish-App/tests/assemble.js --root .` · `node ../shared/erp-data/build.js` |
| `Pricing-App/firebase.json` | `predeploy: node ../Replenish-App/tests/assemble.js --root . --check` |
| `Replenish-App/tests/assemble.js` | `SHARED = ROOT/../shared`, `MEERA = ROOT/../meera/client` — the ERP page is joined from three sibling folders |
| `meera/client/build.cjs` | writes into `Replenish-App/public/meera/` |
| `checks.yml`, `test-erp.yml`, `erp-droplet.yml` | `Replenish-App/...` and `Pricing-App` paths |

**Note:** `shared/` is used by **both** apps: the ERP joins `shared/*.js` into its page, and Sellora's release runs
`shared/erp-data/build.js` with `shared/erp-data/mode.json` as its Firebase/Supabase switch. So `shared/` cannot simply
move under the ERP.

### Safety rules for Firebase moves
1. **Sellora deploys on every push to main.** A pull request that moves `Pricing-App/` goes live the moment it is merged.
   Merge it only when `assemble.js --check` and the Sellora tests are green on the pull request, and check the site after.
2. **The ERP waits for 1:17 / 6:47.** Merge an ERP move right after a release, so there are five hours to fix anything
   before the next one. Never use "Put it live now" for a move.
3. The page itself must come out **byte-for-byte the same** apart from the `FILE:` / `GROUP:` comments (`dist/` strips
   those). Compare `dist/index.html` before and after the move.
4. Try every move first on a `preview/<name>` branch: both workflows give it its own test link (ERP 30 days, Sellora 7
   days) and the live sites are not touched.

---

## 3. The Droplet (FlowDesk, Flowmerce, Setu, R-one, ERP copy): how a release works

```
merge to main / Run workflow
  └─ GitHub: checks ──► build image from <context folder> ──► push to ghcr.io/ravikumar7357/<name>:<commit>
       └─ waits for a person to approve in <app>-production
            └─ ssh deploy-<app>@Droplet "<commit>"      (that key can only run /opt/<app>/deploy-<app>.sh)
                 └─ the server pulls the image by commit, starts it, waits for healthy, goes back by itself if not

FlowDesk and the ERP copy have no image: GitHub sends a tar of the page files over the same ssh line.

https://erp.ridhiblockprint.info  ──► front door nginx (/opt/edge)
      /          → erp-site          /backend/  → rone-backend
      /flowmerce → flowmerce         /setu      → setu          /flowdesk/ → flowdesk-site
```

**The Droplet never reads our repository.** It only receives a commit tag (and pulls an image) or a tar of files. Its
own files (`/opt/<app>/docker-compose.yml`, `.env`, `deploy-*.sh`, the front-door rules) were copied there once by hand.
So moving a folder in the repository **cannot break a running Droplet app**. It can only stop the *next* deploy from
being built, if the workflow still points at the old folder.

What ties the Droplet deploys to our folder names:

| Workflow | Folder references |
|---|---|
| `flowmerce-droplet.yml` | `paths: flowmerce-main/Flowmerce/**` · `context: flowmerce-main/Flowmerce` |
| `flowmerce-checks.yml` | `working-directory: flowmerce-main/Flowmerce` and `.../frontend` |
| `setu-droplet.yml` | `paths: Creator-Setu/**` · `context: Creator-Setu` |
| `setu-checks.yml` | `Creator-Setu` |
| `flowdesk-droplet.yml` | `paths: FlowDesk/**` · `node FlowDesk/tests/check-page.js` · `cp FlowDesk/index.html FlowDesk/supabase-config.js` · `bash -n FlowDesk/droplet/*.sh` |
| `rone-backend.yml` | `paths: Backend/**` · `working-directory: Backend` · `context: Backend` |
| `erp-droplet.yml` | `Replenish-App/...` |

The `droplet/` folders in the repository (`ERP-Hosting/`, `flowmerce-main/droplet/`, `Creator-Setu/droplet/`,
`FlowDesk/droplet/`, `Backend/droplet/`) are the **master copies** of the server files. Changing them changes nothing on
the server until someone copies them there with sudo.

### Safety rules for Droplet moves
1. Move the folder **and** its workflow lines in one pull request. A merge then builds the new image from the new folder;
   approve it only after checking the image built (same Dockerfile, same result).
2. A move that changes only paths does not need a deploy at all: reject the approval if nothing in the app changed.
3. Never rename an image (`ghcr.io/.../flowmerce` etc.), an environment (`*-production`) or a deploy login — the server's
   `deploy-*.sh` and `.env` expect those names.

---

## 4. The trap that hides files: `.gitignore`

`.gitignore` **ignores every top-level folder** and lets the code folders back in one by one (`!/Replenish-App/`,
`!/Pricing-App/` …). A folder moved to a new top-level name that is not added there **disappears from git without any
error** — the next push would delete it from GitHub. Every move adds its new name to `.gitignore` in the same pull request,
and `git status` must show the moved files as renamed, not deleted.

---

## 5. Checklist for every move pull request

- [ ] `git mv` (keeps history), new folder name added to `.gitignore`
- [ ] every workflow `paths:`, `working-directory:`, `context:`, `entryPoint:` and script path updated
- [ ] `firebase.json` predeploy, `assemble.js` sibling paths, `meera/client/build.cjs` output path (ERP/Sellora only)
- [ ] the pull request's checks green (`checks`, the product's own check workflow)
- [ ] Firebase apps: tried on a `preview/<name>` branch first; `dist/index.html` the same apart from comments
- [ ] Droplet apps: image builds; no approval needed if the app did not change
- [ ] Apps Script folders: the office PC's clasp folders are separate copies, so moving them in the repository changes
      nothing live; tell the person who runs clasp the new path
- [ ] merged at a quiet time (ERP: right after a release; Sellora: not during work hours)
