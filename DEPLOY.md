# Sunset Live on Cloudflare

The app is built from `app/` (Vite + TypeScript) into a small offline-capable website. A Cloudflare Worker serves it; songs and lyrics are saved in the D1 database, and background picture files in R2.
Each device also keeps a copy so a show keeps running without internet; changes made offline are sent when the connection returns.

Cloudflare deploys the site itself whenever `main` changes on GitHub (Workers Builds).
GitHub Actions only runs the tests and the optional nightly backup.
Setup takes about 20 minutes, almost all of it in the browser.

## Part A — Cloudflare account

1. **Sign up.** Go to https://dash.cloudflare.com/sign-up, create a free account and verify your email. No credit card is needed.
2. **Pick your workers.dev name.** In the dashboard, open **Compute (Workers) → Workers & Pages**.
   The first time, it asks you to choose a subdomain, for example `jarren`. The site will be at `https://sunset-live.jarren.workers.dev`.
   Pick carefully: changing it later changes the URL.

## Part B — Database and code

3. **Create the database.** In the dashboard, open **Storage & Databases → D1 → Create database**.
   - Name: `sunset-live`
   - Location: **Asia-Pacific**

   Copy the **Database ID** it shows. In `wrangler.jsonc`, replace `00000000-0000-0000-0000-000000000000` with it.

4. **Put the code on `main`.**
   1. Commit and push the database id.
   2. On GitHub, open a pull request to `main` and wait for the **Test / test** check to go green.
   3. Merge.

   Cloudflare builds only `main`. Until the code is merged there, builds fail with "Could not detect a directory containing static files".

## Part C — Connect Cloudflare to GitHub

5. **Connect the repo.** In **Workers & Pages**, choose **Create → Import a repository**.
   Authorize the Cloudflare GitHub app, then pick `jarren18/Sunset_live`.
   If the repo is already connected, open the worker's **Settings → Build** instead.

6. **Build settings:**

   | Field | Value |
   |---|---|
   | Project / worker name | `sunset-live` (must match `name` in `wrangler.jsonc`) |
   | Production branch | `main` |
   | Root directory | `/` |
   | Build command | leave empty |
   | Deploy command | `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy` |

   - **Build command:** not needed. `wrangler.jsonc` tells Wrangler to create the `dist/` folder itself before every deploy or preview.
   - **Deploy command:** it sets up or updates the tables, then deploys. Leave the non-production branch deploy command as Cloudflare set it.
   - **Dependencies:** Cloudflare installs them by itself, because the repo has `package-lock.json`.

7. **Deploy.** Click **Save and Deploy**, or **Retry build** on the latest build.
   The build log ends with the site URL, for example `https://sunset-live.jarren.workers.dev`.
   From then on, every push to `main` deploys automatically, and pull requests get a preview build.

   If the migrations step fails with "Authentication error", the build's API token can't reach D1.
   Edit the token under **Settings → Build → API token** and add **Account · D1 · Edit**.

8. **Check it's live:**
   - Open `https://<your-url>/api/health`. It should return a small JSON reply saying it's OK.
   - Open `https://<your-url>/`. Within a few seconds the top bar should read **本机已保存 · 云端已同步 · 仅预览**.
   - Edit a song's lyrics and save it.
   - In the dashboard, open **Storage & Databases → D1 → sunset-live → Console** and run:
     ```sql
     SELECT name, substr(lyrics,1,40) FROM songs WHERE deleted=0 LIMIT 5;
     ```
     Your edit should be there.

9. **Picture storage (R2).** Needed before the background-pictures feature goes live.
   1. In the dashboard, open **Storage & Databases → R2** and subscribe to R2.
      It asks for a card, but this use stays inside the free tier (10 GB of storage, 1 million uploads and 10 million downloads a month).
   2. Create a bucket named `sunset-live-images`, with location **Asia-Pacific**.
   `wrangler.jsonc` already points at that name, so nothing else needs changing.

## Part D — Nightly backups (optional, recommended)

Without this step, the only backup is D1 Time Travel, which covers 7 days.

10. **Make the repo private** if it isn't already: GitHub → **Settings → General → Danger Zone → Change visibility**.
    The backups are stored in the repo's Actions and contain every lyric and the library key hashes.

11. **Create an API token:**
    1. In the dashboard, go to the profile icon → **My Profile → API Tokens → Create Token → Create Custom Token**.
    2. Permissions: **Account · D1 · Edit**. Account Resources: Include → your account.
    3. Click **Continue to summary → Create Token**, then copy the token right away. It's shown only once.

12. **Add the two secrets:** in the repo, go to **Settings → Secrets and variables → Actions → New repository secret**:
    - `CLOUDFLARE_API_TOKEN` = the token from step 11
    - `CLOUDFLARE_ACCOUNT_ID` = your Account ID, shown on the right of the **Workers & Pages** overview page

    The backup runs every night at 03:00 Malaysia time. To run it now, open **Actions → Nightly D1 backup → Run workflow**.

## Part E — Uptime alerts

13. Sign up free at https://uptimerobot.com (or Better Stack), then **Add New Monitor**:
    - Type: **HTTP(s)**
    - URL: `https://<your-url>/api/health`
    - Interval: **5 minutes**
    - Alert contact: your email

## How sharing works

- **Everyone who uses the site shares one song list, saved in the database.** The first device that ever opens the site creates it; every other device joins it.
  The app no longer saves songs into HTML files (the 保存 HTML button is gone).
  Songs built into the HTML are only the starting list for the very first device, or for a device opened offline for the first time.
- **When a song is saved**, it is stored on that device at once and reaches the cloud within about half a second.
  Other open devices get it in about 1 second over a live connection (a Cloudflare Durable Object), even if their window is in the background.
  If a device's live connection drops (for example a venue network that blocks WebSockets), it checks every 10 seconds until it reconnects.
  During a show, a device applies it right after the current transition ends. The LED keeps showing the current song as it was until the next GO.
- **Cost while nobody edits:** almost nothing. Open devices send no requests and read nothing from the database; each one checks once every 30 minutes as a safety net.
- **Joining with songs already on the device** (for example a device that synced to its own list before this change):
  - Songs the list already has are merged, not duplicated. Matching is by content first, then by name.
  - Untouched songs take the list's version.
  - Songs edited only on this device keep the edit, and it is sent to everyone.
  - Songs edited both here and in the list: the list's version stays, and this device's version is saved as `歌名（副本）`.
  - Songs that exist only on this device are added to the list.
- **Anyone who can open the site URL can edit the list**, unless you turn on Cloudflare Access (see "Locking the site to your team" below).

## Offline

- The site works without internet on any device that has opened it once while online. A service worker (`scripts/sw.js`) keeps every built file: the page, scripts, styles and the 10 built-in backgrounds.
  Songs and user-added backgrounds are already stored on each device. Edits made offline are sent when the connection returns.
- While online, the page is always fetched fresh, so a new version reaches each device the next time it loads.
  If the network gives no answer within 4 seconds, the stored copy opens instead.
- **Before an event at a venue with poor Wi-Fi:** open the site once on every device that will be used, while still online.
- The control page is about 40 KB to download in total (compressed: page, scripts, styles and the sync worker). The backgrounds are separate, cached files.
- The LED is its own page (`/led`), also kept by the service worker, so it works offline too. It reads user pictures from the device's own database.

## Recently deleted

- Deleted songs and backgrounds can be restored for 30 days, from 曲库 → **最近删除** and 画面 → **最近删除的背景**. Restoring shows the item again on every device.
- A restored song gets its old number back, or the next free number if that number is in use now.
- Older deletions are erased for good. Before that, D1 Time Travel and the nightly backup can still bring them back (see Restore).

## Locking the site to your team (Cloudflare Access)

Optional. Without it, anyone who knows the URL can view and edit everything. With it, everyone signs in once with a code sent to their email.

1. In the Cloudflare dashboard, open **Zero Trust**. The first time, pick a team name and the **Free** plan (up to 50 people).
   It may ask for a payment method even on the free plan.
2. Open **Workers & Pages → sunset-live → Settings → Domains & Routes**. Next to **workers.dev**, choose **Enable Cloudflare Access**.
3. Open the Access application it created (**Zero Trust → Access → Applications**):
   - **Policy:** Include → **Emails**, and list your team's addresses (or **Emails ending in** your domain).
   - **Session duration:** **1 month**, so nobody is signed out in the middle of an event.
4. Keep the uptime monitor working: add a second Access application for the path `sunset-live.sunset-live.workers.dev/api/health` with a **Bypass → Everyone** policy.
5. Check it in a private browser window. You should see the Cloudflare sign-in page, and after the emailed code, the app.

What changes for users:
- Each device signs in once per month. The LED window and live updates keep working.
- If a sign-in runs out during a show, the app keeps working offline (the top bar shows 云端离线). Reload the page afterwards to sign in again; queued edits then upload.

## Background images (画面)

- **Adding:** in 画面, click **＋ 添加背景图** and pick one or more pictures (JPG, PNG, WebP; phone photos are fine).
  - Each picture is resized to at most 1920 px and compressed to WebP (usually 150–400 KB). This runs in the background, so the LED stays smooth.
  - It appears right away on this device and on every other open device in about 1 second.
- **Using:** new pictures come after the built-in ten (11, 12, …). They work with ‹ › and [ ], and with 逐首轮换.
  Lyrics get a lighter or darker shade automatically, depending on how dark the picture is.
- **Deleting:** click **✕** on a picture's tile; it is deleted on every device.
  A device that is showing it on the LED keeps showing it until the next background change, so the screen never goes blank mid-song.
- **Offline:** each device keeps its own copy of every picture, so shows work without internet. Pictures added offline upload when the connection returns.
- **Limits:** up to 100 pictures, each at most 1.4 MB after compression. The same picture added twice is stored once.
  The list of pictures is in D1; the files are in R2 (bucket `sunset-live-images`, about 25 MB for 100 pictures, out of 10 GB free).
  The nightly backup covers the list, not the files. Every device also keeps its own copy of each file.
- **Per device:** which background is selected stays per device, as before. Only the picture collection is shared.

## Sync status (top bar, next to 本机已保存)

| Text | Meaning |
|---|---|
| 云端已同步 | The song list is up to date and everything on this device is in the cloud. On a first visit, shared pictures and the offline copy may still be downloading |
| 云端同步中 | Sending or receiving changes |
| 离线 · N 项待同步 | No connection; N changes queued, sent automatically later |
| 云端离线 | No connection, nothing queued |
| 云端密钥无效 | The server rejected this device's library key |
| · N 首未同步 | N songs the server refused (for example lyrics over 50,000 characters) |

## Conflicts

- Two devices edit the same song: both versions survive; the later one is saved as `歌名（副本）`.
- One device deletes a song another edited: the edit wins and the song comes back.
- Two devices add songs offline with the same number: one is renumbered and both devices update.

## Troubleshooting

| Problem | Fix |
|---|---|
| Build says "Could not detect a directory containing static files" | `main` doesn't have the code yet (step 4) |
| Build says `database_id` is invalid | Step 3: the zeros in `wrangler.jsonc` weren't replaced |
| Build fails on the worker name | The worker name in the dashboard must be `sunset-live` |
| Build or backup says "Authentication error" | The token is missing **Account · D1 · Edit** (step 7 for builds, step 11 for backups) |
| Top bar shows **云端离线** | The network is down, or the site URL is wrong; check `/api/health` |
| Top bar shows **云端密钥无效** | The library no longer exists (for example, the database was recreated); reload the page so it joins the current one |
| The site doesn't open at a venue without internet | That device never opened the site while online; open it once with a connection first |
| A teammate sees an old version after a deploy | Reload once while online; the page is fetched fresh whenever there's a connection |
| Deploy says the R2 bucket doesn't exist | Step 9: create the bucket `sunset-live-images` (or `sunset-live-images-staging` for staging) |

## Staging site (try changes before they go live)

A second site with its own database and picture bucket, on the real Cloudflare limits. It is deployed from the `staging` branch.

1. **Database:** **Storage & Databases → D1 → Create database**, name `sunset-live-staging`, location Asia-Pacific.
   Put its Database ID in `wrangler.jsonc` under `env.staging` (replace the zeros).
2. **Bucket:** **Storage & Databases → R2 → Create bucket**, name `sunset-live-images-staging`.
3. **Worker:** **Workers & Pages → Create → Import a repository**, pick `jarren18/Sunset_live` again.
   | Field | Value |
   |---|---|
   | Worker name | `sunset-live-staging` |
   | Production branch | `staging` |
   | Deploy command | `npx wrangler d1 migrations apply DB --remote --env staging && npx wrangler deploy --env staging` |
4. To try a change: push it to the `staging` branch, wait for the build, then test on `https://sunset-live-staging.<your-subdomain>.workers.dev`.
   Merge into `main` only after it works there.
5. To run the browser tests against staging (each run uses a throwaway copy of the song list; the live site refuses them):
   `E2E_BASE_URL=https://sunset-live-staging.sunset-live.workers.dev npx playwright test --project app --no-deps`
   (PowerShell: `$env:E2E_BASE_URL='https://sunset-live-staging.sunset-live.workers.dev'; npx playwright test --project app --no-deps`).
   The screenshot tests are skipped there: the 设置 page shows the site's own address.

## Local development

1. Install Node.js 22 or newer from https://nodejs.org, then run `npm install`.
2. `npm run dev` builds the site and serves the app and API at http://localhost:8787 with a local database and bucket.
3. Checks:
   | Command | What it runs |
   |---|---|
   | `npm run check` | TypeScript type check, Svelte components included |
   | `npm test` | Unit tests (shared modules), the shared store (Svelte, in a browser-like page), API tests inside Cloudflare's runtime (local D1, R2, Durable Objects), and the multi-device sync simulation |
   | `npm run test:e2e` | Browser tests (Playwright): sync between devices, the editor, offline mode, the LED window, pictures, restore, every button, the layout, and a screenshot comparison of every screen |
   The browser tests use the installed Edge locally and Playwright's Chromium in CI. The screenshot comparison runs only locally (its baselines are Windows screenshots).
   After an intended visual change, update the baselines with `npx playwright test visual --update-snapshots` and check the new images before committing.
   The browser tests act through the page's buttons and keys, and read state from the shared store (`window.app`), so they keep working while Phase 3 moves the page to Svelte.
4. Project layout:
   ```
   app/index.html            control page markup
   app/led.html              LED page (/led), drawn by app/src/led/main.ts
   app/src/main.ts           entry: styles, shared store, shared modules, starts the page script
   app/src/state/            the control page's shared store (Svelte 5 runes), used by the page script and the Svelte parts
   app/src/ui/               the Svelte parts of the control page (so far: top bar, toast, song list, LED preview buttons, the 现场 tab)
   app/src/legacy/app.js     the control page script (being replaced by Svelte, one area at a time, in Phase 3)
   app/src/shared/           song fields, song hash, lyric pages, slide renderer, frame drawing and transitions (unit-tested)
   app/src/sync/             sync engine (runs in a Web Worker)
   app/src/assets/bg/        the 10 built-in backgrounds
   app/public/               files served as they are (favicon.svg, the tab icon)
   worker/index.js           API and the LibraryHub Durable Object
   migrations/               database schema
   scripts/                  postbuild (service worker list), sw.js template, e2e server
   tests/unit, tests/worker, tests/sync, tests/e2e
   archive/                  the old single-file app, for reference only
   ```
   The automated tests enable `ALLOW_TEST_LIBRARIES=1`, which turns on `/api/libraries` for separate test libraries; the live site has it off.

## Restore

- D1 Time Travel (7 days on the free plan). Run `npx wrangler login` once, then:
  `npx wrangler d1 time-travel restore sunset-live --timestamp 2026-12-25T10:00:00+08:00`
- With Part D set up, a SQL dump is stored every night as a GitHub Actions artifact for 30 days.
  Download it from **Actions → the run → Artifacts**.
- Before any request that deletes 10 or more songs (for example 导入 JSON), the server stores a snapshot of the library in the `snapshots` table.
