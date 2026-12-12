# Changelog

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
