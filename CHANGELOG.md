# Changelog

## Unreleased (2026-12-25)

These changes are on the `cloudflare-sync` branch and go live when merged into `main`.
The deploy command applies the new database table, and `wrangler deploy` creates the Durable Object automatically. Nothing needs to be set up by hand.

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
