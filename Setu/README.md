# Setu (Creator Setu)

The creator marketing portal.

| Folder | What it is |
|---|---|
| `app/` | The whole app: one Next.js program (TypeScript, Prisma). Its pages and its server code are built together, so it is not split into frontend/backend folders. Inside it the line is: `src/app/` + `src/components/` = screens; `src/lib/`, `src/app/api/`, `src/actions/`, `prisma/` = server side. |
| `app/droplet/` | The server files for the DigitalOcean Droplet (`/setu` on erp.ridhiblockprint.info). |
| `app/netlify/`, `app/netlify.toml` | The Netlify copy. Netlify builds from a different repository (khushijaiswal08/creator-growth-engine), not from this folder. |

Until 18 Dec 2026 this was `Creator-Setu/` at the top of the repository.

- Checks: `.github/workflows/setu-checks.yml` (every pull request that touches `Setu/app/`).
- Deploy: `.github/workflows/setu-droplet.yml` builds `ghcr.io/ravikumar7357/creator-setu` and waits for approval in `setu-production`.
- The app's own README is `app/README.md`.
