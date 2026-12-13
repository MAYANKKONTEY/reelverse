# Changelog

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
