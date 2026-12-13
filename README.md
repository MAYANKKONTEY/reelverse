<div align="center">
  <img src="./assets/logo.svg" width="96" alt="KONTEYcaty logo: a cat with a play button for a face" />
  <h1>KONTEYcaty</h1>
  <p><b>Watch anywhere. Know what’s next.<br/>A Chrome extension tracks the movies, series and anime you watch on any platform, and a web app turns them into picks, each with a reason and where to stream it.</b></p>

  ![CI](https://github.com/MAYANKKONTEY/reelverse/actions/workflows/ci.yml/badge.svg)
  ![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
  ![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
  ![Claude](https://img.shields.io/badge/Claude-ranking-D97757?logo=anthropic&logoColor=white)

  <p><a href="#install-the-extension">Install</a> · <a href="#features">Features</a> · <a href="#quick-start-self-host">Self-host</a> · <a href="#how-it-works">How it works</a> · <a href="./CHANGELOG.md">Changelog</a></p>
</div>

<img src="./assets/screenshot-dashboard.jpg" width="100%" alt="KONTEYcaty dashboard: a taste summary, continue watching across Netflix and Crunchyroll, and recommended movies, series and anime with posters" />

<sub>Screenshots come from the built-in <code>/demo</code> page, which uses a sample viewer.</sub>

## Why

Your watch history is split across Netflix, Prime Video, YouTube and Crunchyroll, and each app only recommends from its own catalogue. KONTEYcaty records what you actually watch on all of them, then recommends from everywhere and tells you where each pick is streaming.

## Features

- **Cross-platform tracking:** Netflix, Prime Video, YouTube and Crunchyroll out of the box. **Track this site** in the popup adds any other streaming site.
- **Only real watching counts:** a title counts after 2 minutes of unmuted playback (5 on YouTube), so trailers and hover previews don't. The toolbar cat shows • while it's timing and ✓ once it counts.
- **Smart matching:** messy page titles are cleaned and matched to TMDB (movies, series) or MyAnimeList (anime).
- **Picks with a reason:** Claude re-ranks candidates and writes one line on why each fits, plus a "your taste" summary. Without an API key you still get "Because you watched X" picks.
- **Continue watching:** the episode you were on for every show, with **▶ Resume** that opens it on the platform you were using.
- **On my services:** tick the services you pay for. Picks you can stream on them get an "On your Netflix" badge, and one tap filters to just those.
- **Where to watch:** ▶ on any pick shows the services streaming it in your country (JustWatch data via TMDB), or the official anime streams from MyAnimeList.
- **Insights:** a calendar of every day you watched, your streak, this month against last, the hours you watch at, and your top genres, platforms and titles.
- **Surprise me:** can't decide? One random pick, big, with its reason and where to stream it.
- **Add, fix and ignore:** add things you watched on TV as *Watched* or *Loved*. Titles that couldn't be matched get a **Fix** button, and your choice is remembered. **Ignore** skips vlogs for good.
- **Your list and feedback:** ☆ saves a pick for later, 👍 adds more like it, 👎 hides it and steers future picks away from it.
- **Your data:** download everything as JSON, or delete your account and all its data, from Settings.
- **Offline-safe sync:** watch time is queued in the extension and retried until the server accepts it.

<table>
  <tr>
    <td colspan="2"><img src="./assets/screenshot-insights.jpg" alt="Insights: last 30 days, streak, a calendar of daily watch time, watch time by hour, share of movies, series and anime, platforms, top genres and most watched titles" /></td>
  </tr>
  <tr>
    <td width="62%"><img src="./assets/screenshot-surprise.jpg" alt="Surprise me: one pick shown large with its reason, where to watch, and buttons to save it or roll another" /></td>
    <td><img src="./assets/screenshot-popup.png" alt="Extension popup: now watching, connect to your dashboard, recently tracked" /></td>
  </tr>
  <tr>
    <td width="62%"><img src="./assets/screenshot-trail.jpg" alt="History: titles that couldn't be matched with Fix and Ignore buttons, and the watch trail with watch time per platform" /></td>
    <td><img src="./assets/screenshot-add.jpg" alt="Add what you've watched: search results with Watched and Loved buttons" /></td>
  </tr>
</table>

## Install the extension

1. Download `konteycaty-extension-v*.zip` from the [latest release](https://github.com/MAYANKKONTEY/reelverse/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the unzipped folder.
3. Sign in on your KONTEYcaty site, open **Settings** and click **Generate token**.
4. Click the cat icon in Chrome's toolbar, paste the site URL and the token, then click **Save & test**.

It works in Chrome, Edge, Brave and other Chromium browsers. To update, replace the folder's files with the new zip's and click ↻ on the extension's card.

## Quick start (self-host)

You need a free [Supabase](https://supabase.com) project, a free [TMDB API key](https://www.themoviedb.org/settings/api), and optionally a Claude API key.

**1. Database:** in Supabase, open **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql). It is safe to run again, and you should after each update (see the [changelog](./CHANGELOG.md)).

**2. Website**

```bash
git clone https://github.com/MAYANKKONTEY/reelverse.git konteycaty
```

```bash
cd konteycaty/web
cp .env.example .env.local
```

Fill in `.env.local` (Supabase URL and keys, TMDB key, optional Anthropic key), then:

```bash
npm install
npm run dev
```

Open http://localhost:3000. In Supabase → **Authentication → URL Configuration**, add `http://localhost:3000/dashboard` as a redirect URL so the magic link works.

**3. Deploy (optional):** import the repo into Vercel with **Root Directory** set to `web`, add the same environment variables, and deploy. Then, in Supabase → **Authentication → URL Configuration**, set **Site URL** to `https://<your-app>.vercel.app` and add `https://<your-app>.vercel.app/dashboard` to **Redirect URLs**. Point the extension at your Vercel URL.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FMAYANKKONTEY%2Freelverse&root-directory=web&project-name=konteycaty&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,TMDB_API_KEY&envDescription=Supabase%20URL%20and%20keys%2C%20plus%20a%20TMDB%20API%20key)

A deploy without the keys shows a setup screen and the `/demo` page instead of crashing.

## How it works

```mermaid
flowchart LR
  subgraph EXT[Chrome extension]
    T["tracker.js<br/>title + playback"] --> B["background.js<br/>sessions, offline queue"]
  end
  B -- "POST /api/track (kc_ token)" --> TR["Title matcher<br/>+ your fixes"]
  TR --> TMDB[(TMDB)]
  TR --> MAL[(MyAnimeList via Jikan)]
  TR --> DB[(Supabase)]
  U["You: add, fix, save, like"] --> DB
  DB --> R["/api/recommend"]
  R --> C["Claude rerank + reasons"]
  C --> UI[Dashboard]
  UI -. where to watch, my services .-> JW[(JustWatch via TMDB)]
  DB --> I["/api/insights<br/>calendar, streaks, hours"] --> UI
```

1. **Seeds:** each title in your history gets a weight of `log(minutes) × recency`, plus a bonus if you liked it. Hand-added titles count like a 45-minute sitting, and saved titles count a little.
2. **Candidates:** the top seeds pull "similar titles" from TMDB and MyAnimeList. Titles that several seeds point to score higher.
3. **Rerank:** Claude picks 18 from the top 40 and explains each pick.
4. **Cache:** results are cached until you watch, add, save or rate something.

## Project structure

```
konteycaty/
├── extension/                Chrome MV3 extension
│   ├── tracker.js            site adapters (title) + playback detection, all frames
│   ├── background.js         sessions, thresholds, toolbar badge, sync queue, custom sites
│   └── popup.*               now watching, connect, recent, track this site
├── web/                      Next.js app
│   ├── app/page.js           landing + magic-link sign in
│   ├── app/dashboard         your dashboard (signed in)
│   ├── app/demo              same dashboard with sample data
│   ├── app/api/track         extension ingest (token auth, CORS, your fixes)
│   ├── app/api/recommend     recommendation engine endpoint
│   ├── app/api/library       history, continue watching, add, fix, ignore, list, 👍/👎
│   ├── app/api/insights      calendar, streaks, hours, genres, platforms
│   ├── app/api/search        title search for add / fix
│   ├── app/api/providers     where to watch (one title, or a batch for badges)
│   ├── app/api/account       download your data, delete your account
│   ├── components/dash/      For you, list, history, Insights charts, Settings
│   ├── lib/                  matching, TMDB, Jikan, ranking, insights, services, demo
│   └── tests/                node:test unit tests
├── scripts/build-extension.mjs   packs extension/ into dist/*.zip (no dependencies)
├── tests/e2e-extension.cjs   end-to-end tracking test in real Chromium
└── supabase/schema.sql       tables, RLS, bump_library(), watch_insights()
```

## Development

```bash
npm test
```

```bash
npm run build:extension
```

```bash
cd web && npm test && npm run build
```

The end-to-end test loads the real extension in Chromium, plays a video on a fake Netflix page, and checks the event reaches a stand-in API after 2 minutes:

```bash
npm i --no-save playwright && npx playwright install chromium && node tests/e2e-extension.cjs
```

**Releases:** bump `version` in `extension/manifest.json`, add a section to [`CHANGELOG.md`](./CHANGELOG.md), then push a tag such as `v0.3.0`. GitHub Actions builds the zip and publishes the release.

## Tech stack

Next.js 15 · React 19 · Supabase (Postgres + magic-link auth) · Chrome Extension MV3 · TMDB API · Jikan (MyAnimeList) · JustWatch data via TMDB · Claude API

<details>
<summary><b>Privacy</b></summary>

- The extension only runs on the supported platforms and on sites you add yourself.
- For each title you watch, it sends the page title, episode subtitle, platform, page URL, seconds watched and time to **your own** KONTEYcaty server. Nothing else, and no analytics.
- **Pause tracking** in the popup stops it; ✕ on the dashboard deletes a title from your history.
- **Settings → Your data** downloads everything stored about you as JSON, or deletes your account and all of it.
- Your streaming services and country are saved in your browser, not on the server.
</details>

<details>
<summary><b>Security notes</b></summary>

- Extension tokens are random 192-bit values, stored only as SHA-256 hashes. Generating a new one revokes the old one.
- RLS is on for every table with no policies, so the anon key can't read or write any data. All access goes through API routes that check the session or token.
- The browser only ever sends an `item_key`. Titles, posters and genres are fetched server-side from TMDB or MyAnimeList, so nobody can plant fake metadata.
- The extension only has host access to the listed platforms, plus sites you approve one by one.
</details>

<details>
<summary><b>Known limits</b></summary>

- Streaming sites change their markup. When one breaks, update its adapter in `extension/tracker.js`; it falls back to `mediaSession` and the page title.
- The audible-tab fallback (for players in cross-origin iframes) can count a few seconds of non-video audio.
- Jikan allows about 3 requests/s, so anime-heavy refreshes take a few seconds.
- Where-to-watch data covers the countries JustWatch supports. Anime links come from MyAnimeList and aren't country-specific.
</details>

## Roadmap

- [x] Extension + dashboard MVP
- [x] Where to watch for each pick
- [x] Add, fix and ignore titles by hand
- [x] Continue watching, Insights, "On my services"
- [ ] Chrome Web Store release
- [ ] Sync streaming services across devices
- [ ] JioHotstar adapter

## License

No license has been chosen yet, so all rights are reserved by default.

---

<div align="center">
  Built by <a href="https://www.linkedin.com/in/mayank-kontey-312770370/">Mayank Kontey</a><br/>
  <sub>Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>
</div>
