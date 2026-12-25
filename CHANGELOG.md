# Changelog

## Unreleased (2026-12-25) — Shared background images

Not committed yet. Goes live when merged into `main`; the deploy command applies the new database migration (`0003_images.sql`) by itself.

### Users can add background images, shared with everyone

**Before:** the 画面 tab had only the 10 built-in backgrounds, baked into the HTML.

**Now:**
- **New tile:** the gallery has a **＋ 添加背景图** tile. Pick one or more pictures (JPG, PNG, WebP).
- **Processing on the device,** in the background sync worker (off the thread that drives the LED):
  - resized to at most 1920 px;
  - compressed to WebP (JPEG on browsers that can't make WebP);
  - checked for brightness, so lyrics get the right shade on top.
  - A 1.33 MB, 4000×2250 photo became a 205 KB, 1920×1080 WebP.
- **Appears everywhere:** on this device at once, and on other open devices in about 1 second over the live connection.
  - Measured: 0.45 s in the automated test, 1.2 s between two real browsers, including compression and upload.
- **Ordering:** new pictures come after the built-in ten (11, 12, …). They work with ‹ ›, [ ], the gallery, and 逐首轮换.
- **Deleting:** the **✕** on a picture's tile deletes it on every device.
  - A device showing it on the LED keeps it until the next background change, so the screen never blanks mid-song.
  - If a device had it selected, it falls back to background 01.
- **Offline:** each device keeps every picture in its own storage (IndexedDB), so shows work offline. Pictures added offline upload later.
- **Limits:** up to 100 pictures, at most 1.4 MB each after compression. The same picture is stored once (identified by its SHA-256 hash).
- **Requests:** only when pictures change. Each device downloads each picture once.
- **Unchanged:**
  - The selected background stays per device, as before.
  - Style changes wait until no transition is running, like other remote changes.

**UI change (requested):** the ＋ tile, and ✕ on user-added tiles. Nothing else moved.

**Files:**
- `migrations/0003_images.sql`: `images` table (base64 data, under D1's 2 MB value limit) and `libraries.img_rev`.
- `worker/index.js`:
  - New endpoints `/api/image/add`, `/api/images`, `/api/image/get` and `/api/image/delete`.
  - Type check by file signature (WebP/JPEG/PNG only; SVG and mismatched types are refused), size and count limits.
  - Live notification after each change. `/api/sync` reports `img_rev`, so devices know when to refresh the list.
- `Sunset-Live-v4.html`:
  - The sync engine compresses, stores, uploads, downloads and deletes pictures.
  - The page adds user scenes to the gallery and LED through their own `<style id="usersc">`, cloned into the LED window.
  - Each scene's CSS class is tied to the picture (`su<hash>`), not its position.
- `test/sync.test.mjs`:
  - API test: add, dedupe, list, download, wrong type, oversize, wrong key, delete.
  - Two-device test: add and delete propagate.

**Checks:**
- `npm test`: all 8 tests pass.
- Real browser, two profiles:
  - Uploaded through the tile; it appeared on the second profile.
  - Selected it there and showed it on the LED window.
  - Deleted it from the first profile: it left the second profile's gallery while that LED kept showing it.
  - No page errors.

## 2026-12-25 — Shared song list, live updates, 保存 HTML removed (`66462af`, merged to `main` in `d97aaef`)

### 1. Live updates: edits reach other devices in about 1 second

**Before:** every open device asked the server for changes every 10 seconds, even when nothing had changed.
That was 360 requests and about 1,000 database row reads per device per hour. With about 28 devices open all day it would hit the free limit of 100,000 requests per day.

**Now:**
- Each open device keeps one live connection (WebSocket) to a small Cloudflare Durable Object for its song list.
- After a save, the server tells the other connected devices that something changed. Only then do they fetch the changed songs.
- **Delivery:** 0.4 s in the automated test, 0.7 s between two real browser windows.
- **Idle cost:** two idle open pages made 0 requests in 30 s; 10-second checking would have made about 6.
  - Each device still checks once every 30 minutes as a safety net, and sends a tiny "ping" every 45 s that the runtime answers without waking the Durable Object.
- **Background windows:** they now also get changes, because a notification arrives even when the window is in the background. Before, a hidden window didn't check.
- **Fallback:** if the live connection can't open or drops (for example a venue network that blocks WebSockets), the device goes back to checking every 10 s and keeps trying to reconnect. The automated test confirms a device without the live connection still gets edits within 15 s.

**Unchanged:**
- The database is written once per song save, as before.
- During a show, a change is applied right after the current transition ends. The LED keeps showing the current song as it was until the next GO.
- Buttons, layout and status text are the same.

**Files:**
- `worker/index.js`:
  - New `/api/live` endpoint (WebSocket) and a `LibraryHub` Durable Object using the hibernation API.
  - `/api/sync` notifies the hub after every write. The saving device is skipped, because it already has the change.
- `wrangler.jsonc`: Durable Object binding `HUB` and its migration (`new_sqlite_classes`, which the free plan requires).
- `Sunset-Live-v4.html`, inside the background sync worker only:
  - Opens the live connection and pulls only when told something changed.
  - Stops the 10 s checking while the connection is open, and reconnects with backoff when it drops.
- `test/sync.test.mjs`: new test covering delivery time, idle request count, and a device that can only check (no live connection).

### 2. One shared song list for everyone on the site

**Problem:** every browser that opened the site quietly created its own private cloud song list. Saves reached the cloud, but only that device's list, so nobody else saw them.

**Now:**
- The site has exactly one song list. The first device ever to open the site creates it, and every other device joins it.
- **Joining merges the device's songs instead of duplicating them.** This covers devices that had already synced to their own list. Matching is by content first, then by name.
  - Untouched songs take the shared list's version.
  - Songs edited only on this device keep the edit, and it is sent to everyone.
  - Songs edited both here and in the shared list: the shared version stays, and this device's version is saved as `歌名（副本）`.
  - Songs that exist only on this device are added for everyone.
  - Untouched songs that the shared list deleted are removed.
- **Faster upload after a save:** about 0.5 s, down from 1.4 s.

**Note:** anyone who can open the site URL can edit the shared list. To limit it to your team, see Cloudflare Access in `DEPLOY.md`.

**Files:**
- `migrations/0002_site.sql`: new `site` table holding which library is the shared one.
- `worker/index.js`: new `/api/site` endpoint that returns the shared library, or creates it once, safe if two devices try at the same moment.
- `Sunset-Live-v4.html`: the sync engine joins the site library and merges as above.
- `test/sync.test.mjs`: new test with three devices that join with their own copies of the same songs.

### 3. Removed 保存 HTML

Songs are saved in the database, not in HTML files.

**Removed:**
- The 保存 HTML button in the top bar and its dialog.
- The code that wrote songs into a downloaded or updated HTML file, and the `●` marker on the button.

**Kept:**
- Each device's own copy, so a show runs without internet. Changes made offline are sent when the connection returns.
- The songs built into the HTML, used only as the starting list for the very first device, or a device opened offline for the first time.
- HTML files saved earlier still open and join the shared list.

**Changed:**
- `CLOUD_API` is set to `https://sunset-live.sunset-live.workers.dev`, so the repo file opened from disk also saves to the database.
- The website always uses its own server, so testing on your PC never touches the live database.
- The top bar now shows only 转场 · 停用动画 · status · 打开 LED.

**Files:** `Sunset-Live-v4.html`, `DEPLOY.md`.

### Checks run

- `npm test`: all 6 tests pass.
- Real page in headless Edge, two separate browser profiles:
  - Both joined the same list of 38 songs, with no duplicates.
  - A lyrics edit typed in the editor reached the other profile in 0.7 s.
  - There were no page errors, and the 保存 HTML button is gone.

## 2026-12-25 — Cloudflare setup (merged to `main` in PR #1)

- `acb7ddd`: Cloudflare Worker and D1 database for songs and lyrics.
  - Offline-first sync in a background worker, with conflict handling (both versions kept), tombstones for deletes, and snapshots before bulk deletes.
  - Sync status is shown in the top bar.
- `d9cea94`: deploys moved to Cloudflare Workers Builds. GitHub Actions only runs the tests and the nightly backup.
- `9ea6f5a`: real D1 database id set.
- `c5a50c7`: tests read the database id from `wrangler.jsonc`.
- `14ce67c`: Wrangler builds `dist/` itself before every deploy and preview.
