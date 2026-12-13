# Changelog

## [0.4.0] - 2026-12-13

**Install the extension:** download `konteycaty-extension-v0.4.0.zip` below, unzip it, open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the unzipped folder. Updating? Replace the old folder's files and click ↻ on the extension card.

### New
- **Taste engine:** picks are scored on five signals: content fit (genres, themes, people, language, kind, era), titles similar to yours, what viewers who share titles with you watched (only from 3 or more of them), quality, and context (your languages, services and mood). Every pick has a match score, a confidence level, reasons and a predicted rating.
- **Home:** one next best watch up top, then Top picks, Because you watched X, Hidden gems and Something new.
- **The genre you like most:** named after 5 titles and sharper at 10, 25 and 50. **My taste** also shows genre affinity, genres you avoid, languages, themes, favourite directors and studios, film and episode length, how your taste is shifting, and your viewing behaviour.
- **Discover:** ask in plain words ("Korean thriller under 2 hours", "like Dark but lighter") or tap filters for type, mood, genre and language. It shows how it understood you.
- **Bring your own AI (optional):** connect a free Google Gemini, Groq, OpenRouter or Mistral key, or a Claude key. It re-ranks your top 30 picks (30% of the score), rewrites the reasons and adds notes on your taste. Keys are tested, encrypted on the server and never sent back to the browser. If the AI fails, the local engine carries on.
- **Ratings and status:** ★ 1 to 5, Watching, Completed or Dropped on every title in History.
- **Watchlist:** Want, Priority, Completed and Dropped.
- **Content languages:** pick the languages you want more of in Settings (28 to choose from).
- **Extension popup:** what you're watching now with its match score, ☆ save, 👍 and 👎, titles like it, your next picks, and the genre you like most. Its Settings can clear the recent list and explain exactly what is sent.
- **New look:** navy palette, cutting-mat grid, paper taste card and new fonts (Bricolage Grotesque, Geist, Silkscreen; all SIL Open Font License), on the site and in the popup.

### Changed
- Dashboard sections are now Home, Discover, My taste, History, Watchlist, AI and Settings. Old links (`#foryou`, `#insights`, `#list`) still work.
- Insights moved into My taste as "Viewing behaviour".
- Your languages, services and country are saved with your account instead of in the browser, so every device gets the same picks. Settings saved in the browser are moved over the first time you open the dashboard.
- "Surprise me" opens the new title view with reasons, predicted rating and where to watch.
- The extension's site adapters are one list in `tracker.js`, so adding a site is one entry.
- The built-in Claude model defaults to `claude-opus-5-5` (set `ANTHROPIC_MODEL=claude-haiku-5-5` for a much cheaper option).

### Removed
- The old ranking module, the Spotlight view and unused styles and helpers.

### Upgrading from 0.3.0
1. Run `supabase/schema.sql` again in the Supabase SQL Editor. It adds metadata columns, ratings and status, priority, `user_prefs`, `ai_connections`, `rec_seen` and two functions. Nothing is deleted.
2. Set `AI_KEYS_SECRET` (any long random string) before anyone connects an AI key. Without it, keys are encrypted with a key derived from the service role key.
3. Reload the extension.

## [0.3.0] - 2026-12-13

**Install the extension:** download `konteycaty-extension-v0.3.0.zip` below, unzip it, open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the unzipped folder. Updating? Replace the old folder's files and click ↻ on the extension card.

### New
- **Continue watching:** the episode you were on for every series and anime, with **▶ Resume** that opens it on the platform you used.
- **Insights:** a calendar of every day you watched (last 26 weeks), your streak, your watch time this month against last, the hours you watch at, and your top genres, platforms and titles. Every chart has a table view.
- **On my services:** tick the services you pay for in Settings. Picks you can stream on them get an "On your Netflix" badge, the others show which services include them, and one tap filters to just yours.
- **Surprise me:** one random pick, big, with its reason and where to stream it. "Another one" rolls again.
- **Dashboard sections:** For you, Your list, History, Insights and Settings, each with its own link (for example `/dashboard#insights`).
- **Your data:** download everything as JSON, or delete your account and all of its data, from Settings.
- **Toolbar badge:** the cat icon shows • while a title is being timed, ✓ once it counts and II when tracking is paused.
- **Installable site:** web app manifest, app icons and a share image for links.
- **Keyboard:** press `/` anywhere on the dashboard to add a title.

### Changed
- Platforms show their real names (Prime Video, not "prime").
- On sites you added yourself, a page title that is just the site's name (for example "HIDIVE") is skipped in favour of the player's own title.

### Upgrading from 0.2.0
Run `supabase/schema.sql` again in the Supabase SQL Editor. It adds the `watch_insights` function, which makes Insights fast. Insights still work without it, just slower.

## [0.2.0] - 2026-12-12

The first public release, under the new name **KONTEYcaty**.

**Install the extension:** download `konteycaty-extension-v0.2.0.zip` below, unzip it, open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the unzipped folder.

### New
- **New name and logo:** Reelverse is now KONTEYcaty, with a cat-with-a-play-button logo on the site, in the popup and as the toolbar icon.
- **Add titles by hand:** search TMDB and MyAnimeList and mark titles as *Watched* or *Loved*. New accounts get personal picks right away, and anything watched on TV still counts.
- **Fix wrong matches:** every title the extension couldn't match has a **Fix** button. Your choice is remembered, so the next episode matches automatically. **Ignore** skips non-shows such as vlogs from then on.
- **Your list:** save picks for later with ☆. Saved titles nudge future picks and are never recommended twice.
- **Where to watch:** ▶ on any pick shows the services streaming it in your country (JustWatch data via TMDB), or the official streams for anime (from MyAnimeList).
- **Live demo:** `/demo` shows the full dashboard with a sample viewer, so you can try it without signing up.
- **Setup screen:** a fresh deploy without database keys shows the next steps instead of crashing.
- **Builds:** `npm run build:extension` packs the extension into a zip. CI builds and tests everything, and tags publish a GitHub release.

### Fixed
- Popup sections that should be hidden (for example "Open recommendations" before you connect) were always visible.
- The server no longer trusts titles or posters sent by the browser: it fetches them from TMDB or MyAnimeList itself.

### Changed
- Extension tokens now start with `kc_`. Older `rv_` tokens keep working.

### Upgrading from 0.1.0
Run `supabase/schema.sql` again in the Supabase SQL Editor. It only adds the new `title_overrides` and `watchlist` tables.

## [0.1.0] - 2026-12-11

First working version: Chrome extension for Netflix, Prime Video, YouTube and Crunchyroll, title matching against TMDB and MyAnimeList, Claude-ranked recommendations and the dashboard.
