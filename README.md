<div align="center">
  <img src="./assets/logo.svg" width="96" alt="KONTEYcaty logo: a cat with a play button for a face" />
  <h1>KONTEYcaty</h1>
  <p><b>Watch anywhere. Know what’s next.<br/>A Chrome extension tracks the movies, series and anime you watch on any platform. A web app learns your taste from it, names the genre you like most, and picks what to watch next, each with a reason and where to stream it.</b></p>

  ![CI](https://github.com/MAYANKKONTEY/reelverse/actions/workflows/ci.yml/badge.svg)
  ![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
  ![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
  ![AI](https://img.shields.io/badge/AI-bring%20your%20own%20key-0466C8)

  <p><a href="#install-the-extension">Install</a> · <a href="#features">Features</a> · <a href="#quick-start-self-host">Self-host</a> · <a href="#how-it-works">How it works</a> · <a href="./CHANGELOG.md">Changelog</a></p>
</div>

<img src="./assets/screenshot-dashboard.jpg" width="100%" alt="KONTEYcaty Home: the next best pick, Sacred Games, with a 96 match, medium confidence, three reasons and a predicted rating of 4.5 out of 5, then your taste in one line" />

<sub>Screenshots come from the built-in <code>/demo</code> page, which uses a sample viewer.</sub>

## Why

Your watch history is split across Netflix, Prime Video, YouTube and Crunchyroll, and each app only recommends from its own catalogue. KONTEYcaty records what you actually watch on all of them, then recommends from everywhere and tells you where each pick is streaming.

## Features

**Two parts that work together.** The extension sees what you watch, on any site. The dashboard turns that into a taste profile and picks.

### Recommendations
- **Hybrid engine:** every pick is scored on five signals: how it fits your genres, themes, people, language and era; how many of your titles list it as similar; what viewers who share titles with you went on to watch (only from 3 or more of them); its rating; and your languages, services and mood. Missing signals are left out, never guessed.
- **Next best watch:** one pick up top with its match score, a confidence level, the reasons, and the rating you'd probably give it. Below it: Top picks, Because you watched X, Hidden gems and Something new.
- **Discover:** type what you feel like: "Korean thriller under 2 hours", "like Dark but lighter", "Hindi crime series". It shows how it understood you and ranks the results for you.
- **Feedback that sticks:** 👍 more like this, 👎 not for me, ★ ratings, Watched, Dropped. Every signal reshapes the next batch.

### Your taste
- **The genre you like most**, after 5 titles. It gets sharper at 10, 25 and 50 (levels 1 to 4), and the page says how sure it is.
- Genre affinity, the genres you avoid, languages, themes you come back to, favourite directors and studios, film and episode length, and how your taste is shifting over the last 60 days.
- Viewing behaviour: movies vs series vs anime, platforms and your most watched titles.

### Bring your own AI (optional)
- Connect a free **Google Gemini**, **Groq**, **OpenRouter** or **Mistral** key, or a paid Claude key. The AI re-reads your top 30 picks against your profile, re-ranks them (30% of the score), rewrites the reasons and adds notes on your taste.
- Keys are tested before they're saved, encrypted on the server (AES-256-GCM) and never sent back to the browser or the extension. When a provider fails or hits its limit, the local engine carries on alone.

### The extension
- **Tracks** Netflix, Prime Video, YouTube and Crunchyroll out of the box, and any other site you add with **Track this site**.
- **Only real watching counts:** a title counts after 2 minutes of unmuted playback (5 on YouTube). The toolbar cat shows • while timing and ✓ once it counts.
- **Popup companion:** what you're watching with its match score, ☆ save, 👍 and 👎 in one tap, titles like the one on screen, your next picks, and the genre you like most.
- **Offline-safe sync:** watch time is queued and retried until your server accepts it.

### Everything else
- **Continue watching** with ▶ Resume on the platform you were using.
- **Watchlist** with Want, Priority, Completed and Dropped.
- **Where to watch** in your country (JustWatch data via TMDB). A title only shows as on Netflix when it is listed there. "On my services" filters to what you pay for.
- **Content languages:** tell it which languages you want more of (English, Hindi, Japanese, Korean, Spanish, Tamil, Telugu and 21 more) and picks lean towards them.
- **Add, fix and ignore** titles by hand. **Your data:** download everything as JSON or delete your account.

<table>
  <tr>
    <td colspan="2"><img src="./assets/screenshot-taste.jpg" alt="My taste: a paper card naming Drama as the genre you like most, level 1 of 4, with genre affinity, languages, themes and viewing facts below" /></td>
  </tr>
  <tr>
    <td width="62%"><img src="./assets/screenshot-detail.jpg" alt="A pick up close: Inception with an 86 match, the reasons, a predicted rating, where to watch, and buttons to save it, mark it watched, like it or pass" /></td>
    <td rowspan="2"><img src="./assets/screenshot-popup.png" alt="Extension popup: Stranger Things now playing with a 94 match and save, like and dislike buttons, titles like it, up next for you, and Drama as the genre you like most" /></td>
  </tr>
  <tr>
    <td><img src="./assets/screenshot-discover.jpg" alt="Discover: the request 'like Dark but lighter' understood as similar to Dark with a light mood, and ranked results" /></td>
  </tr>
  <tr>
    <td width="62%"><img src="./assets/screenshot-ai.jpg" alt="Bring your own AI: status, and free providers Google Gemini, Groq and OpenRouter with Connect buttons" /></td>
    <td><img src="./assets/screenshot-add.jpg" alt="Add what you've watched: search results with Watched and Loved buttons" /></td>
  </tr>
</table>

## Install the extension

1. Download the extension zip from your KONTEYcaty site (the link is on the home page and in **Settings**, served from `/konteycaty-extension.zip`) and unzip it. Working from this repo, you can also load the `extension/` folder directly.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the unzipped folder.
3. Sign in on your KONTEYcaty site, open **Settings** and click **Generate token**.
4. Click the cat icon in Chrome's toolbar, paste the site URL and the token, then click **Save & test**.

It works in Chrome, Edge, Brave and other Chromium browsers. To update, replace the folder's files with the new zip's and click ↻ on the extension's card.

## Quick start (self-host)

You need a free [Supabase](https://supabase.com) project and a free [TMDB API key](https://www.themoviedb.org/settings/api). AI is optional: each user can connect their own free key on the AI page, or you can set a Claude key for everyone.

**1. Database:** in Supabase, open **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql). It is safe to run again, and you should after each update (see the [changelog](./CHANGELOG.md)).

**2. Website**

```bash
git clone https://github.com/MAYANKKONTEY/reelverse.git konteycaty
```

```bash
cd konteycaty/web
cp .env.example .env.local
```

Fill in `.env.local` (Supabase URL and keys, TMDB key, and `AI_KEYS_SECRET` if people will connect AI keys), then:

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
    T["tracker.js<br/>site adapters + playback"] --> B["background.js<br/>sessions, offline queue"]
    P["popup<br/>now watching, picks, taste"]
  end
  B -- "POST /api/track (kc_ token)" --> TR["Title matcher<br/>+ your fixes"]
  TR --> TMDB[(TMDB)]
  TR --> MAL[(MyAnimeList via Jikan)]
  TR --> DB[(Supabase)]
  P <-- "/api/ext" --> E
  U["You: rate, like, save, add"] --> DB
  DB --> E["Taste engine<br/>profile → candidates → 5 signals"]
  E -. optional .-> AI["Your AI key<br/>re-rank + reasons"]
  E --> UI[Dashboard]
  UI -. where to watch .-> JW[(JustWatch via TMDB)]
```

1. **Profile:** every title in your history counts by how much of it you watched, how recently, your rating, your status (finished counts more than dropped), 👍/👎, rewatches and saves. That gives weights for genres, themes, people, languages, kinds and decades.
2. **Candidates:** "similar titles" from TMDB and MyAnimeList for your strongest titles, what viewers who share titles with you watched (aggregated from 3 or more), well-rated titles in your top genres and languages, well-rated titles in genres you haven't tried (to keep things varied), and this week's trending titles.
3. **Score:** content fit 38%, similar to your titles 24%, viewers like you 12%, quality 12%, context (languages, services, mood) 14%. Each pick gets a match score, a confidence level, reasons and a predicted rating.
4. **AI (optional):** your connected model re-ranks the top 30 and its view is 30% of the final score. If it fails, nothing changes.
5. **Rows and cache:** picks are grouped into rows, kept varied, and cached until you watch, rate, save or change a setting.

## Project structure

```
konteycaty/
├── extension/                Chrome MV3 extension
│   ├── tracker.js            site adapters (one entry per site) + playback detection, all frames
│   ├── background.js         sessions, thresholds, toolbar badge, sync queue, popup data, custom sites
│   └── popup.*               now watching with match, save/like/dislike, similar, next picks, taste
├── web/                      Next.js app
│   ├── app/page.js           landing + magic-link sign in
│   ├── app/dashboard         your dashboard (signed in)
│   ├── app/demo              same dashboard with a sample viewer and the real engine
│   ├── app/api/track         extension ingest (token auth, CORS, your fixes)
│   ├── app/api/ext           extension popup: now watching, similar, next, taste
│   ├── app/api/recommend     Home rows
│   ├── app/api/discover      natural-language search ranked for you
│   ├── app/api/taste         taste report and viewing behaviour
│   ├── app/api/ai            connect, test and remove AI keys
│   ├── app/api/prefs         languages, services, region, exploration
│   ├── app/api/library       history, status, ratings, watchlist, 👍/👎, add, fix, ignore
│   ├── app/api/search        title search for add / fix
│   ├── app/api/providers     where to watch
│   ├── app/api/account       download your data, delete your account
│   ├── components/dash/      Home, Discover, My taste, History, Watchlist, AI, Settings
│   ├── lib/engine/           profile, candidates, scoring, query parsing (pure, tested)
│   ├── lib/ai/               providers (Gemini, Groq, OpenRouter, Mistral, Claude) and tasks
│   └── tests/                node:test unit tests
├── scripts/build-extension.mjs   packs extension/ into dist/*.zip (no dependencies)
├── tests/e2e-extension.cjs   end-to-end tracking + popup data test in real Chromium
└── supabase/schema.sql       tables, RLS and SQL functions (safe to re-run)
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

The end-to-end test loads the real extension in Chromium, plays a video on a fake Netflix page, and checks the popup's data and the watch event reach a stand-in API:

```bash
npm i --no-save playwright && npx playwright install chromium && node tests/e2e-extension.cjs
```

**Releases:** bump `version` in `extension/manifest.json`, add a section to [`CHANGELOG.md`](./CHANGELOG.md), then push a tag such as `v0.4.0`. GitHub Actions builds the zip and publishes the release.

## Tech stack

Next.js 15 · React 19 · Supabase (Postgres + magic-link auth) · Chrome Extension MV3 · TMDB API · Jikan (MyAnimeList) · JustWatch data via TMDB · Gemini, Groq, OpenRouter, Mistral or Claude (optional)

<details>
<summary><b>Privacy</b></summary>

- The extension only runs on the supported platforms and on sites you add yourself.
- For each title you watch, it sends the page title, episode subtitle, platform, page URL, seconds watched and time to **your own** KONTEYcaty server. Nothing else, and no analytics.
- **Pause tracking** in the popup stops it; ✕ on the dashboard deletes a title from your history. The popup's Settings can also clear its recent list.
- **Settings → Your data** downloads everything stored about you as JSON, or deletes your account and all of it.
- Your languages, streaming services and country are saved with your account so every device gets the same picks.
- With AI connected, the provider you chose receives your taste summary (genres, languages, themes, people), your 14 most recent titles with ratings and status, the titles you marked "not for me", and the 30 candidate titles. Never your email, watch times or platform accounts.
- "Viewers like you" only uses titles shared by 3 or more other people, never one person's history.
</details>

<details>
<summary><b>Security notes</b></summary>

- Extension tokens are random 192-bit values, stored only as SHA-256 hashes. Generating a new one revokes the old one.
- AI keys are encrypted with AES-256-GCM using `AI_KEYS_SECRET` (or, if unset, a key derived from the service role key) and only decrypted on the server to call the provider. The browser sees the last 4 characters.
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
- The taste profile needs 5 titles for a first read, and "viewers like you" needs at least 3 other people who share titles with you, so it is quiet on a new install.
- Netflix ratings, thumbs and Netflix's own list aren't read: the extension only sees what plays. Use ★ and 👍 on the dashboard instead.
- Watchlist collections are fixed (Want, Priority, Completed, Dropped); custom collections aren't supported yet.
- Rate limits for the API and AI calls are kept in memory per server instance.
</details>

## Roadmap

- [x] Extension + dashboard MVP
- [x] Where to watch for each pick
- [x] Add, fix and ignore titles by hand
- [x] Continue watching, Insights, "On my services"
- [x] Taste engine, Discover, bring-your-own AI, popup companion
- [ ] Chrome Web Store release
- [ ] Hindi interface (content languages are already supported)
- [ ] Custom watchlist collections
- [ ] JioHotstar adapter

## License

No license has been chosen yet, so all rights are reserved by default.

---

<div align="center">
  Built by <a href="https://www.linkedin.com/in/mayank-kontey-312770370/">Mayank Kontey</a><br/>
  <sub>Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>
</div>
