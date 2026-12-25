# Sunset Live on Cloudflare

The app is still the single file `Sunset-Live-v4.html`. A Cloudflare Worker serves it and stores songs and lyrics in D1.
Shows never depend on the cloud: every device saves locally first and syncs in the background.

## One-time setup

1. `npm install`
2. `npx wrangler login`
3. `npx wrangler d1 create sunset-live --location apac` and paste the printed `database_id` into `wrangler.jsonc`.
4. `npm run deploy` prints the site URL, for example `https://sunset-live.<account>.workers.dev`.
5. Optional: set `CLOUD_API` in `Sunset-Live-v4.html` to that URL, so the file opened straight from disk syncs too.
   Copies saved with 保存 HTML from the website already carry the URL.
6. GitHub → Settings → Secrets and variables → Actions: add `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers", plus D1 edit) and `CLOUDFLARE_ACCOUNT_ID`.
   From then on every push to `main` runs the tests, backs up D1, applies migrations and deploys.
7. Point an uptime monitor (UptimeRobot, Better Stack) at `https://<site>/api/health` every 5 minutes.

## How sharing works

- The first time a browser opens the site (or a file with `CLOUD_API` set), it creates a library automatically.
- **保存 HTML** embeds that library's key. Whoever opens the saved file joins the same library and syncs its lyrics.
  The `●` on 保存 HTML means the file on disk does not have the current data or library key yet.
- Anyone with the file can edit the library. To cut off a leaked file, the library needs a new key (not automated yet).

## Sync status (top bar, next to 本机已保存)

| Text | Meaning |
|---|---|
| 云端已同步 | Everything on this device is in the cloud |
| 云端同步中 | Sending or receiving changes |
| 离线 · N 项待同步 | No connection; N changes queued, sent automatically later |
| 云端离线 | No connection, nothing queued |
| 云端密钥无效 | The library key in this file was rejected |
| · N 首未同步 | N songs the server refused (for example lyrics over 50,000 characters) |

## Conflicts

- Two devices edit the same song: both versions survive; the later one is saved as `歌名（副本）`.
- One device deletes a song another edited: the edit wins and the song comes back.
- Two devices add songs offline with the same number: one is renumbered and both devices update.

## Local development

- `npm run dev` serves the app and API at http://localhost:8787 with a local D1.
- `npm test` runs the API tests and a two-device sync simulation against a local Worker.

## Restore

- D1 Time Travel (7 days on the free plan): `npx wrangler d1 time-travel restore sunset-live --timestamp <ISO time>`
- Every deploy and every night, a SQL dump is stored as a GitHub Actions artifact for 30 days. Keep the repo private: artifacts contain all lyrics and library key hashes.
- Before any request that deletes 10 or more songs (for example 导入 JSON), the server stores a snapshot of the library in the `snapshots` table.
