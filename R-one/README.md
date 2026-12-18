# R-one

The company's own backend, used by the ERP, Sellora and MIS. It replaces the Apps Script backends one route at a time.

| Folder | What it is |
|---|---|
| `backend/` | The Node + TypeScript service (`src/`, `test/`, `tools/`), its SQL (`sql/`) and its Droplet server files (`droplet/`). |

Until 18 Dec 2026 this was `Backend/` at the top of the repository.

- Runs on the DigitalOcean Droplet at `https://erp.ridhiblockprint.info/backend/`.
- Tests and deploy: `.github/workflows/rone-backend.yml`. Every push or pull request touching `R-one/backend/` runs the tests;
  the deploy is started by hand on main and waits for approval in `rone-production`. The image is `ghcr.io/ravikumar7357/rone`.
- Its tests read the ERP page (`Replenish-App/`) and the Sellora Apps Script (`Sellora/backend/`) to check the backend gives the
  same answers, so the whole repository must be checked out to run them.
- The service's own README is `backend/README.md`.
