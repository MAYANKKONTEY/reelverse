<div align="center">
  <h1>REELVERSE</h1>
  <p><b>One taste profile for everything you watch. A Chrome extension tracks your movies, series and anime across platforms, and a web app turns them into AI picks.</b></p>

  ![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
  ![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
  ![Claude](https://img.shields.io/badge/Claude-ranking-D97757?logo=anthropic&logoColor=white)
  ![Last commit](https://img.shields.io/github/last-commit/MAYANKKONTEY/reelverse)

  <p><a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#how-it-works">How it works</a></p>
</div>

---

## Why

Your watch history is split across Netflix, Prime, YouTube and Crunchyroll, and each app only recommends from its own catalogue. Reelverse records what you actually watch on all of them and recommends from everywhere, with a reason for every pick.

## Features

- **Cross-platform tracking**: Netflix, Prime Video, YouTube and Crunchyroll out of the box, and **Track this site** adds any other streaming site.
- **Counts real watching only**: a title counts after 2 min of unmuted playback (5 min on YouTube), so trailers and hover previews don't.
- **Smart title matching**: messy page titles are cleaned and matched to TMDB (movies and series) or MyAnimeList (anime).
- **AI-ranked picks**: Claude re-ranks candidates and writes a one-line "why" tied to what you watched, plus a "your taste" summary.
- **Feedback loop**: 👍 adds more like it, 👎 hides a title for good and steers Claude away from it.
- **Offline-safe sync**: watch time is queued in the extension and retried until the server accepts it.
- **Dashboard**: For you / Movies / Series / Anime tabs, watch trail, stats, and a list of titles it couldn't match.

## Quick start

**1. Supabase:** create a project, open SQL Editor and run [`supabase/schema.sql`](./supabase/schema.sql). In Authentication → URL Configuration, add `http://localhost:3000/dashboard` as a redirect URL.

**2. Website**
```bash
git clone https://github.com/MAYANKKONTEY/reelverse.git
cd reelverse/web
cp .env.example .env.local   # Supabase URL + keys, TMDB key, optional Anthropic key
npm install
npm run dev                  # http://localhost:3000
```

**3. Extension**
- Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and select [`extension/`](./extension).
- Sign in on the site, then go to **Extension → Generate token**.
- Open the popup, paste the site URL and the token, then click **Save & test**.

**4. Deploy (optional):** import `web/` into Vercel (Root Directory = `web`), add the same env vars, then point the extension at the Vercel URL.

## How it works

```mermaid
flowchart LR
  subgraph EXT[Chrome extension]
    T[tracker.js<br/>title + playback per frame] --> B[background.js<br/>per-tab sessions · queue]
  end
  B -- "POST /api/track (rv_ token)" --> TR[Title resolver]
  TR --> TMDB[(TMDB)]
  TR --> MAL[(Jikan / MAL)]
  TR --> DB[(Supabase)]
  DB --> R["/api/recommend"]
  R --> TMDB
  R --> MAL
  R --> C[Claude rerank + reasons]
  C --> UI[Dashboard]
```

1. **Seeds:** each watched title gets a weight of `log(minutes) × recency`, plus a bonus if liked.
2. **Candidates:** the top seeds pull "similar titles" from TMDB and MAL, and titles several seeds point to score higher.
3. **Rerank:** Claude picks 18 from the top 40 and explains each pick. Without an API key, picks fall back to score order with the reason "Because you watched X".
4. **Cache:** results are cached until you watch something new or give feedback.

## Project structure

```
reelverse/
├── extension/              Chrome MV3 extension
│   ├── tracker.js          site adapters (title) + playback detection, all frames
│   ├── background.js       sessions, thresholds, sync queue, custom sites
│   └── popup.*             now watching, connect, recent, track this site
├── web/                    Next.js app
│   ├── app/api/track       extension ingest (token auth, CORS)
│   ├── app/api/recommend   recommendation engine endpoint
│   ├── app/api/library     history, stats, 👍/👎, remove
│   ├── app/api/token       generate / revoke extension token
│   ├── app/dashboard       main UI
│   ├── lib/normalize.js    title cleaning + fuzzy matching
│   ├── lib/resolve.js      title → TMDB / MAL item (cached)
│   ├── lib/rank.js         seeds → candidates → Claude rerank
│   └── tests/              node:test unit tests
└── supabase/schema.sql     tables, RLS, bump_library()
```

## Tech stack

Next.js 15 · React 19 · Supabase (Postgres + magic-link auth) · Chrome Extension MV3 · TMDB API · Jikan (MyAnimeList) · Claude API

<details>
<summary><b>Security notes</b></summary>

- Extension tokens are random 192-bit values, stored only as SHA-256 hashes. Generating a new one revokes the old one.
- RLS is on for every table with no policies, so the anon key can't read or write any data. All access goes through API routes that check the session or token.
- The extension only has host access to the listed platforms, plus sites you approve one by one.
- Item URLs and posters must be `https://`, which blocks `javascript:` injection through feedback.
</details>

<details>
<summary><b>Known limits</b></summary>

- Streaming sites change their markup. When one breaks, update its adapter in `extension/tracker.js`; it falls back to `mediaSession` and the page title.
- The audible-tab fallback (for players in cross-origin iframes) can count a few seconds of non-video audio.
- Jikan allows about 3 requests/s, so anime-heavy refreshes take a few seconds.
</details>

## Tests

```bash
cd web && npm test
```

## Roadmap

- [x] Extension + dashboard MVP
- [ ] Chrome Web Store release
- [ ] JioHotstar adapter
- [ ] "Where to watch" availability per pick

---

<div align="center">
  Built by <a href="https://www.linkedin.com/in/mayank-kontey-312770370/">Mayank Kontey</a><br/>
  <sub>Metadata from TMDB and MyAnimeList (via Jikan). This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>
</div>
