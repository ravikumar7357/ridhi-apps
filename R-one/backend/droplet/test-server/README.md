# R-one TEST server (from `dev`) — setup on the Droplet

The backend built from `dev`, next to the live one, at **https://erp.ridhiblockprint.info/test-backend/**.
Cost: ₹0 (same Droplet). It never touches the live server: own folder, own `.env`, own container, own deploy user and key,
own image tags (`test-…`), and **no timed jobs** (`TIMERS=off`).

| | Live | Test |
|---|---|---|
| Built from | `main`, by hand, with approval | `dev`, on every push to `R-one/backend/`, or any branch by hand (`rone-backend-test.yml`) |
| Folder | `/opt/rone` | `/opt/rone-test` |
| Container | `rone-backend` (384 MB) | `rone-backend-test` (256 MB) |
| Deploy user | `deploy-rone` | `deploy-rone-test` |
| GitHub environment | `rone-production` | `rone-test` |
| Address | `/` | `/test-backend/` |
| Timed jobs | yes | **no** (`TIMERS=off`) |

**It reads the live ERP database and never saves to it.** With `TIMERS=off` the code itself switches ERP saves off, and the screen
reads and the trial address (`/erp/dry/<name>`, always undone) on: `src/lib/erp-defaults.ts`. Nothing has to be added to the `.env`,
and `deploy.sh` refuses to start if the `.env` switches saves on. The live server's defaults are unchanged.

The files in this folder are the master copies: `docker-compose.yml`, `deploy.sh` and `setup-deploy-user.sh`.

**Do not install `rone.conf` as it is.** It was made on 3 Dec, before the ERP pages and Flowmerce were put on this address: it would take
both off. Only its `/test-backend/` block is needed, above `location / {` in the front-door file that is on the Droplet now (the
same block is in `ERP/deploy/front-door.conf`).

The step-by-step setup is in the conversation with Umesh (3 Dec); it uses the Droplet's own safety scripts
(`/opt/rone/nginx/test-front-door.sh` before `install-front-door.sh`), so a front-door mistake is never put live.

**Never** run `docker compose up` by hand in `/opt/rone` (the live folder). In `/opt/rone-test` only through `deploy.sh`.
