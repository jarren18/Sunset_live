# Changelog

## 2026-12-27 — New look: glass panels on plain dark green

- **The control page** has glass panels on plain #25342A, orange for the main buttons and mint for what is chosen or on the LED. All of it is in `app/src/theme.css`, which the LED page does not load: the LED looks exactly as before.
- **The glass is easy to see:** panels are lighter at the top, with a lit edge and a shadow. The lyrics scroll under the button bar and the songs under 预备歌曲, which both blur what is behind them, so GO and the search are always in reach. The page being shown never ends up behind the bar. On phones nothing scrolls underneath, as before.
- **现场:** larger lyric cards that say 正在投放 and 下一页, the song's buttons beside its name, and the shortcuts in one row.
- **画面:** the fields are two by two, and 歌词字号 is a slider (still applied with 应用到 LED).
- The status above the preview is in Chinese (主背景, 歌词 …). The dot in the top bar is mint when 云端已同步, otherwise orange.

## 2026-12-27 — 预备歌曲 is one row, and the search understands more

- **预备歌曲:** the ready song, GO, 揭晓 and 编辑 are in one row, and 「选歌不改变投影」 is gone, so the song list is longer. When the column is narrow the button says only GO. Key, BPM, lead and note show when hovering over the song's name (and in 现场 after GO, as before).
- **Search:** several words can be typed (「01 找自己」, 「稻香 周杰伦」), and spaces inside names and full-width digits (０１) make no difference. Before, these found nothing.

## 2026-12-27 — The background and screen buttons moved to the right

- **One bar above the tab content:** ‹ 06 ›, 手动换景, 主背景 H, 纯背景, 撤回, 黑屏 and 结束画面 are in one row at the top of the right side, on every tab. It stays in place while the lyrics scroll.
- **结束画面** moved from 现场 into this bar, so it can be used from every tab.
- **The song list is longer:** it starts right under the LED preview.
- **On phones** the bar stays between the preview and the songs.

## 2026-12-27 — The main background's texts can be edited

- **画面 → 主背景大字:** the big text on the main background, 夕阳清唱 by default. Emptying the field brings the default back.
- **Both texts (主背景大字, and 主背景小字 · 活动名称) apply by themselves** one second after typing stops, or at once with Enter. They no longer need 应用到 LED, which now sets only the shape and the lyric size. Nothing is sent while a Chinese input method is still composing.
- **They show on every device's LED** in about two seconds if the main background is on it. During a song nothing changes; the new text shows at the next 主背景.
- **Database:** a new column, `libraries.title` (`migrations/0004_title.sql`), applied by the deploy. Devices still on the old version keep working and don't clear the title.
- **导入 JSON:** a file from before this change keeps the current title.
- **Fixed:** an edit made here in the moment changes from another device were being applied could wait for the next check instead of being sent at once.

## 2026-12-27 — Enter starts the chosen song

- **Click a song in the list, then press Enter:** the same as GO　开始演唱. Pressing Enter again during the song does nothing until a song is clicked again, so it cannot restart by accident.

## 2026-12-27 — Phase 3, step 3.7: the old page script is gone

Nothing changes on screen. This ends Phase 3: the control page is now Svelte components on one shared store, in typed modules.
- **`app/src/legacy/app.js` is deleted.** What was left in it is now `app/src/control/`: the library on this device (`library`), backgrounds (`scenes`), the LED link (`led`), the preview and transitions (`screen`), cloud sync (`cloud`), what goes on the LED (`show`), 互动 (`games`), changes to the song list (`songs`) and the shortcuts (`keys`).
- **No more global functions and variables.** The browser tests use one small object, `window.sunset`.
- **Checked against the old version side by side:** a 53-step show with the shortcuts, on the preview and the LED window, and about 30 steps through every tab, dialog and form. Both end with the same library. A device with unsent changes from the old version keeps them and sends them after the update.
- **Tests:** 22 new ones for the parts only the browser tests covered: changes from other devices, conflicts, GO, lyrics, 撤回, 互动 and the shortcuts.

## 2026-12-27 — Enter saves in the song editor

- **Enter in a text field of the song editor saves the song.** It used to act as 取消, because 取消 was the form's first button. In the lyrics box, Enter still starts a new line; Esc and 取消 still cancel.

## 2026-12-27 — Phase 3, steps 3.5 and 3.6: the other tabs, the song editor, 转场 and backup in Svelte

Everything on screen is now Svelte. An old and a new version were driven through the same 30 steps side by side: the screens look the same and the song library ends up the same.
- **互动, 曲库, 画面 and 设置** are components (`app/src/ui/InteractTab`, `LibraryTab`, `ScreenTab`, `SettingsTab`), and so are **最近删除** (`Trash`), the **song editor** (`Editor`) and the **转场 panel** (`FxPanel`).
- **Fixed: the category filter in 曲库** did nothing (choosing a category caused an error). It now shows only that category.
- **转场:** the highlighted preset updates as soon as a time or direction is changed, instead of at the next effect change.
- **导入 JSON** checks the file in its own module (`app/src/shared/backup.ts`) with its own tests.
- The old page script (`legacy/app.js`) has only the actions, keyboard shortcuts and sync messages left; step 3.7 moves those.
- **Tests:** 28 new unit and component tests, and a browser test for the filter, the editor, 转场 and the JSON backup.

## 2026-12-27 — Background number only; tests no longer touch staging's songs

- **LED 当前画面:** the button between ‹ and › shows only the background's number (03), without its name. The names are still in 画面.
- **Browser tests against staging use a throwaway copy of the song list.** They used to edit the real one: 38 of its 41 songs ended up switched off and five lost their lyrics. Both are repaired.
- **The tests refuse to run against the live site**, which cannot create test libraries.

## 2026-12-27 — Faster first sync on a slow connection

- **The song library syncs first.** On a new device, the downloads of all the backgrounds (for the preview and for offline use) now wait until the first sync has finished or failed, or 30 s at most.
- **云端已同步 no longer waits for shared pictures to download.** They appear as they arrive. Pictures still being uploaded or deleted show as 云端同步中, as before.
- **Before going offline on a new device**, give the pictures and backgrounds time to finish: 云端已同步 now means the songs are synced, not that every picture is stored on the device.
- **Tests:** a new browser test holds back every background and picture and checks that a new device still syncs, then that everything arrives.

## 2026-12-26 — Phase 3, step 3.4: the 现场 tab (lyric grid) in Svelte

Nothing changes on screen: the screenshots of every screen match.
- **The 现场 tab is a Svelte component** (`app/src/ui/LiveTab.svelte`): the live song, 结束画面, 歌名 T, 隐藏 / 恢复 L, ← 上页, 下一页 →, the page counter, and the lyric cards (current page active, next page marked). Before the first GO it shows how to start and how many songs still need lyrics.
- **It updates by itself** while the tab is open. Going to the next page no longer patches the cards by hand; the cards follow the page on the LED.
- The grid still scrolls so the current and next card stay in view: the cards are updated first, then the scroll is worked out, as before.
- The other tabs (互动, 曲库, 画面, 设置) are still drawn by the old page script.
- **Tests:** 6 new component tests (before GO, cards and their text, current and next card, 隐藏, buttons, a song without lyrics). 16 browser tests and 49 others pass.

## 2026-12-26 — Phase 3, step 3.3: LED 当前画面 in Svelte

Nothing changes on screen: the screenshots of every screen match.
- **LED 当前画面 is a Svelte component** (`app/src/ui/Stage.svelte`): the title and what is on the LED (HOME, LYRICS …), the background buttons ‹ › with the background's name, 逐首轮换 / 手动换景, and 主背景 H, 纯背景, 撤回, 黑屏.
- **The preview frame itself is still drawn by the same code as before**, which the LED page shares, so what the audience sees is drawn exactly as before. The component only owns the labels and buttons around it.
- The background names (built-in and added by users) are in the shared store, so a picture added or renamed on another device updates the button by itself.
- **Tests:** 5 new component tests and a new browser test that clicks every preview button and checks the LED window follows (backgrounds, 主背景, 黑屏, 纯背景, 撤回, 逐首轮换, opening 画面). 16 browser tests and 43 others pass.

## 2026-12-26 — Tab icon

- **The sunset icon** (`app/public/favicon.svg`, from `svg/gemini-svg.svg`) now shows in the browser tab of the control page and the LED page. It is part of the offline copy too. Nothing else changes on screen.

## 2026-12-26 — Phase 3, step 3.2: the song list in Svelte

Nothing changes on screen: the screenshots of every screen match.
- **预备歌曲 and the song list are a Svelte component** (`app/src/ui/Songs.svelte`): the ready song with GO, 揭晓 and 编辑, the search box, ＋ 加歌, and the songs switched on (number, name, 已唱, page count).
- **It updates by itself:** picking a song, typing a search, or a change from another device (a new name, new lyrics, a song switched off, a renumbered song) shows without the old page script redrawing the list.
- **No flash at start:** the list stays empty until the library has loaded, as before, instead of briefly showing the built-in songs.
- **Lyric pages are worked out in one place** (the shared store), for the list and the old page script alike.
- **Tests:** 6 new component tests for the song list. 14 browser tests and 38 others pass.

## 2026-12-26 — Phase 3, step 3.1: the top bar in Svelte

Nothing changes on screen: the screenshots of every screen match.
- **The top bar is a Svelte component** (`app/src/ui/TopBar.svelte`): the name, the tabs, 转场, 停用动画 / 恢复动画, the status text (本机已保存 · 云端已同步 · LED 已连接) and 打开 LED ↗. It follows the shared store, so the active tab, the status and the animation button update by themselves; the old page script no longer redraws them.
- **The toast message at the bottom is a Svelte component** (`app/src/ui/Toast.svelte`), shown for 2.4 s as before.
- The old page script lost the code that drew these (the tab buttons, the status text, the animation button, the toast timer).
- **Type check now covers Svelte files** (`npm run check`).
- **Size:** the control page's script is 28 KB compressed, up from 15 KB (the Svelte runtime). It is cached after the first visit and works offline as before.
- **Tests:** 6 new component tests (buttons and order, tabs, status text, the animation button, the toast timing) and a new browser test (停用动画 back and forth, a toast showing and hiding). 14 browser tests and 32 others pass.

## 2026-12-26 — Phase 3, step 3.0: shared store and tests for the Svelte move

Nothing changes on screen. This prepares the control page to be rebuilt in Svelte, one area at a time.
- **One shared store** (`app/src/state/app.svelte.ts`, Svelte 5) now holds what the whole screen uses: the library, the current tab, what is on the LED, the live song and page, the song in 预备歌曲, and the save, cloud and LED status. The old page script reads and writes it under the same names, so the Svelte parts that replace it will update by themselves when anything changes.
- **Copies before leaving the page:** the store's values are reactive proxies, so the library is copied to plain data before it goes to the sync worker or this device's database.
- **Browser tests use the real buttons and keys** (tabs, the song list search, GO, 编辑, 删除, 打开 LED, the lyric cards) and read state from the store, instead of calling the old script's functions. Three set-ups no user can make on demand (a race while editing, a picture only in memory, another device's pictures) still call page functions, and will move with their areas.
- **Tests:** 4 new store tests (old-script writes reach Svelte, deep changes too, stable song objects, copies can be sent). 13 browser tests (screenshots unchanged) and 26 others pass.

## 2026-12-26 — Phase 2: the LED is its own page

- **打开 LED opens `/led`, a page of its own** that runs on its own thread. Before, the control page drew into the pop-up on its own thread, so anything heavy on the control page (searching, a remote update, editing) could make the LED stutter.
  - Measured: with the control page blocked for 700 ms, the old pop-up froze for 683 ms; the new LED page's longest frame gap was 17 ms.
- **Small messages instead of drawing:** the control page sends each frame (its HTML, background and transition settings) over BroadcastChannel, and the LED page draws it with the same transitions. Both use one shared module (`app/src/shared/frame.ts`), so the preview and the LED stay identical; a screenshot test checks the LED against the old pop-up.
- **Heartbeat:** the LED page sends a heartbeat every second. 「LED 已连接」 now comes from it, and turns back to 「仅预览」 within a few seconds of the LED closing.
- **Survives reloads and crashes:**
  - If the control page reloads or crashes, the LED keeps the last frame on screen, then reconnects and follows again.
  - If the LED page reloads, the last frame comes back at once.
  - Pressing 打开 LED while the LED is open brings it to the front instead of opening a second one.
- **Pop-up blocked:** if no LED answers within 5 seconds, a message asks to allow pop-ups.
- **Pictures load on the LED itself:** built-in backgrounds from the offline cache, user pictures from this device's database (or, if a picture isn't saved there yet, from the control page). The in-memory background copies the control page used to hand the pop-up are gone.
- One LED per control tab, as before: a second control tab doesn't drive this LED.
- **Tests:** 2 new browser tests (frames, the frame-gap check, reloads, a second tab, closing, pictures the LED can't read itself) and a unit test for the transition settings. 13 browser tests and 22 others pass.

## 2026-12-26 — Lyric grid follows the current page

- On 现场, as you go through a song (space / → / ←, or clicking a card), the grid scrolls smoothly so the current page and the next one are always in view.
- It scrolls only when they get near the edge, so your own scrolling is left alone. Going back to page 1 scrolls to the top, showing the song name and buttons again.
- Phones keep the old behaviour (the whole page scrolls just enough to show the current card).

## 2026-12-26 — LED preview fixed at the top left

- **Left column (30%):** LED 当前画面 and its buttons stay fixed at the top. 预备歌曲 and the song list scroll under it.
- **Right column (70%):** the tab content (现场 / 互动 / 曲库 / 画面 / 设置) uses the full height and scrolls on its own.
- The page itself no longer scrolls on screens wider than 900 px. Phones keep one column: preview, songs, then tabs.
- No buttons or behaviour changed. The screenshot baselines were updated for the new layout.

## 2026-12-25 — Phase 0 and 1: pictures in R2, staging site, new project structure

Deployed 2026-12-26 (merge `b40d220`), after the browser tests and full-size picture uploads passed on the staging site under Cloudflare's real limits.

### Phase 0: pictures in R2, staging environment
- **Picture files move to R2** (key `<library>/<picture id>`); the list stays in D1.
  - Uploads and downloads stream straight through, with no conversion. Before, converting to text took 19–69 ms of CPU per upload, over the free plan's ~10 ms per request.
  - Deleted pictures keep their file for 30 days, then the file is removed from R2.
- **One migration:** `0003_images.sql` and `0004_trash.sql` were never deployed, so they are merged into one `0003_images.sql` (no file data in the database).
- **Staging:** `wrangler.jsonc` gets an `env.staging` with its own Worker name, D1 database and R2 bucket.

### Phase 1: new project structure (no visible change)
- **Built with Vite + TypeScript** from `app/` (layout in DEPLOY.md "Local development").
  - The old single file moved to `archive/` for reference.
  - The control page downloads about 40 KB compressed.
- **Shared modules in TypeScript, unit-tested:** song fields, song hash, lyric page splitting and the slide renderer.
  - They're checked against the old code's recorded output (`tests/unit/fixtures/legacy.json`).
  - Song hashes are identical, so no device sees its songs as changed.
- **Sync engine:** now a readable TypeScript module running as a real Web Worker file. Before, its source was turned into a worker at run time.
  - Timers and sockets are passed in, so tests run the real engine directly.
- **Page script:** moved unchanged to `app/src/legacy/app.js`, using the shared modules through `window.Sunset`. Phase 3 replaces it with Svelte.
- **LED offline fix:** the LED window is not covered by the service worker, so offline it could not load the built-in backgrounds.
  - The control page now hands it in-memory copies.
  - The old build only passed this check by luck: the pictures were still in the browser's memory cache. A stricter browser test found it.
- **Tests:**
  - `npm test`, 21 tests:
    - **unit:** 7 tests on the shared modules, checked against the legacy output;
    - **worker:** 9 tests on the API inside Cloudflare's runtime with local D1, R2 and Durable Objects (sync rules, pictures in R2, 30-day clean-up, restore, the site library, test-only endpoint, live notifications);
    - **sync:** 5 multi-device simulations.
  - `npm run test:e2e`, 10 Playwright tests:
    - two-device edit delivery (under 3 s);
    - the editor holding remote edits;
    - saving after a renumber;
    - offline (preview and LED backgrounds, edits sync after reconnecting);
    - no requests for local-only changes;
    - picture upload to another device and its LED;
    - restore from 最近删除;
    - every button and shortcut with no page errors;
    - the 30/70 layout and phone layout;
    - a screenshot comparison of every screen and the LED window against baselines taken before the move.
  - `npm run check`: the TypeScript type check.
  - **CI** (GitHub Actions) runs the type check, `npm test` and the browser tests on every push to `main` or `staging` and on pull requests.
- **Not changed:** buttons, layout, behaviour, the API and the database schema (besides the merged migration).

## 2026-12-25 — Review fixes: offline, sync bugs, recovery, cleanup, new layout

The deploy command applies the database migrations by itself; nothing to set up by hand.

### Works without internet
- **Service worker** (`scripts/sw.js`, generated by the build): keeps the page and the 10 built-in backgrounds on each device.
  - The page is fetched fresh while online, and comes from the device copy when offline or after 4 s with no answer.
  - Sync requests are never stored.
- **Checked:** loaded once, cut the network, reloaded.
  - The app opened with all songs, and backgrounds showed on both the preview and the LED window.
  - An edit made offline synced after reconnecting and reached a second device.

### Built-in backgrounds as separate files
- **Smaller page:** `scripts/build.mjs` writes the 10 embedded pictures to `dist/bg/sc<N>-<hash>.webp`. The website's page went from 3.1 MB to 75 KB (about 45 KB to download).
- **Repo file unchanged:** `Sunset-Live-v4.html` still embeds them, so it still works opened from disk.
- **LED window:** it gets a `<base>` link to the site, so it finds the files.

### Sync bugs fixed
- **Lost remote edits:** an edit from another device to the song open in the editor was lost after 取消. It is now held and applied when the editor closes. If the song was saved meanwhile, both versions are kept (`（副本）`).
- **Wrong-song saves:** the editor now follows the song by its permanent id, so saving can no longer land on another song after a renumber. If the song was deleted elsewhere, the edit is saved as a new song.
- **Needless requests:** GO, background changes and transition settings no longer send sync requests (10 background changes: 10 requests → 0).

### Text fixed
- **设置 tab:** describes the website (site URL, offline after one visit, check 「云端已同步」). The 保存 HTML instructions are removed.
- **现场 tab:** shows the real number of songs without lyrics, instead of a fixed "38".

### Protecting shared data
- **Recently deleted:** 30-day restore for deleted songs (曲库 → 最近删除) and backgrounds (画面 → 最近删除的背景).
  - A deleted background's file is now kept for 30 days instead of erased at once.
  - New endpoints: `/api/deleted`, `/api/song/restore`, `/api/image/restore`.
- **Unused endpoint off:** `/api/libraries` is switched off on the live site and only on in the automated tests (`ALLOW_TEST_LIBRARIES`).
- **Access steps:** Cloudflare Access setup is documented in `DEPLOY.md` (optional; done in the dashboard).

### Cleanup (no visible change)
- **Removed:**
  - unused styles: `art`, `veil`, `drift`, `sea`, `still`, `cap`, `big`, `sub`, `choices`, `green`, and animations that were always switched off;
  - unused code: `art()`, `history`;
  - the hidden background `<select>`.
- **Merged:** style rules that were defined two or three times.
- **Shared once:** one song field list (`SONG_FIELDS`) for the page and the sync engine, and one "is a transition running?" check (`still()`).
- **Fewer redraws:** no 1.5 s status timer (the LED window's closing is detected directly), and no double transition-button redraw.
- **Cached lyric pages:** pages are computed once per lyrics text.
- **Checked:**
  - stage styles had zero computed-style differences before vs. after, across 7 slide types (75 elements);
  - every screen was pixel-identical to before.
- **Not changed, on purpose:** the double local save (IndexedDB and localStorage). Measured at 0.3 ms, it protects the last edit if a tab is closed immediately.

### New layout
- **Sidebar, left 30%:** 预备歌曲, search and the song list, scrolling on its own.
- **Right 70%:** LED 当前画面 (preview at most 48% of the screen height), its controls on one row, then the tab content.
- **Phones:** one column (preview, sidebar, tabs).
- **Unchanged:** every button, label and shortcut. Checked by clicking 109 different buttons (637 clicks) and pressing all live and 互动 shortcuts, with no page errors.

### Tests
- `npm test`: 10 pass. New: no requests for local-only changes; recently deleted list and restore.
- Browser checks:
  - editor + remote edit;
  - renumber while editing;
  - offline reload and sync;
  - background upload and the LED;
  - delete and restore across two devices;
  - layout at 1440, 1920 and 390 px.

## 2026-12-25 — Shared background images (`bc01c19`)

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
