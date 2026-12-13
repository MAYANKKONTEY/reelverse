'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Logo, CatMark } from '@/components/Logo';
import { supabase, isConfigured, EXTENSION_URL } from '@/lib/client';

const FEATURES = [
  ['Every platform, one profile', 'Netflix, Prime Video, YouTube and Crunchyroll out of the box, and “Track this site” for any other. Continue watching picks up the episode you were on, wherever it was.'],
  ['Only real watching counts', 'A title counts after 2 minutes of actual playback (5 on YouTube), so trailers and previews don’t pollute your taste. The toolbar cat shows ✓ when it does.'],
  ['A real recommendation engine', 'Five signals: your taste profile, titles similar to ones you loved, what viewers like you finished, quality, and context like mood, language and your services. Varied rows, a few exploration picks, a reason for every one.'],
  ['Your taste, in plain words', 'Your top genre after 5 titles, sharper at 10, 25 and 50. Genres you avoid, languages, directors and studios, recurring themes, and how your taste is shifting.'],
  ['Ask for anything', '“Korean thriller under 2 hours”, “like Dark but lighter”. Discover turns plain language into filters and ranks the results for you, not for everyone.'],
  ['Bring your own AI, optional', 'Connect a free Gemini, Groq, OpenRouter or Mistral key, or Claude. It re-ranks your top picks and writes the reasons. Keys are encrypted on the server, and everything works without one.'],
  ['Ratings, status, watchlist', 'Rate 1–5 stars, mark Completed or Dropped, put saved titles in priority order. Every signal tunes the next batch.'],
  ['Honest streaming info', 'Where a title streams in your country, from JustWatch. A title is only shown on Netflix (or anywhere) when it’s listed there.'],
  ['You stay in control', 'Add titles by hand, fix wrong matches, pause tracking, download all your data or delete your account.'],
];

const SLIDES = [
  { word: 'Taste', tone: 'paper', list: ['genres', 'themes', 'directors', 'languages'], text: 'After 5 titles you get your top genre. Every finish, rating and skip sharpens it.' },
  { word: 'Next', tone: 'dark', list: ['match score', 'confidence', 'the reason', 'where to stream'], text: 'One best pick, then rows: because you watched, hidden gems, something new.' },
  { word: 'Ask', tone: 'paper outline', list: ['korean thriller', 'like Dark, lighter', 'feel-good anime', 'under 2 hours'], text: 'Type what you feel like. Results are ranked by your profile.' },
];

export default function Landing() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ status: 'idle', msg: '' });

  useEffect(() => {
    if (!isConfigured) return;
    supabase().auth.getSession().then(({ data }) => {
      if (data.session) router.replace('/dashboard');
    });
  }, [router]);

  async function signIn(e) {
    e.preventDefault();
    setState({ status: 'sending', msg: '' });
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    setState(error
      ? { status: 'error', msg: error.message }
      : { status: 'sent', msg: `Check ${email}. The sign-in link opens your dashboard.` });
  }

  return (
    <main className="wrap">
      <nav className="nav">
        <Logo />
        <div className="nav-right">
          <a className="btn btn-ghost btn-sm" href="#how">How it works</a>
          <a className="btn btn-sm" href="/demo">Live demo</a>
        </div>
      </nav>

      <section className="landing-hero">
        <div>
          <div className="eyebrow">One taste profile · every platform</div>
          <h1>Watch anywhere.<br /><span className="outline">Know what’s next.</span></h1>
          <p>
            The KONTEYcaty extension notes what you actually watch on Netflix, Prime Video, YouTube and
            Crunchyroll. Open the dashboard and get movies, series and anime picked from your real history,
            with your taste in plain words, a reason for every pick and where to stream it.
          </p>
          <div className="platforms">
            {['Netflix', 'Prime Video', 'Crunchyroll', 'YouTube', '+ any site you add'].map((p) => (
              <span key={p} className="chip">{p}</span>
            ))}
          </div>
        </div>

        <div className="glass login">
          <CatMark size={44} />
          <h3>Sign in</h3>
          {isConfigured ? (
            <>
              <div className="muted small">No password. We email you a magic link.</div>
              <form onSubmit={signIn}>
                <input className="field" type="email" required placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                <button className="btn btn-primary" disabled={state.status === 'sending'}>
                  {state.status === 'sending' ? 'Sending…' : 'Send magic link →'}
                </button>
                {state.msg && <div className={`notice ${state.status === 'error' ? 'err' : ''}`}>{state.msg}</div>}
              </form>
            </>
          ) : (
            <div className="notice err">Sign-in isn’t set up on this deployment yet (Supabase keys are missing). The demo works.</div>
          )}
          <a className="btn btn-ghost demo-link" href="/demo">Or try the demo, no sign-up →</a>
        </div>
      </section>

      <figure className="preview glass">
        <img src="/preview.jpg" width="1700" height="1063" alt="The KONTEYcaty dashboard: the next best pick with its match score, reasons and predicted rating, then your taste in one line" />
      </figure>

      <section className="slides" aria-label="What you get">
        {SLIDES.map((x) => (
          <div key={x.word} className={`slide ${x.tone === 'dark' ? 'dark' : 'paper'}`}>
            <ul>{x.list.map((l) => <li key={l}>{l}</li>)}</ul>
            <div className={`big-word ${x.tone.includes('outline') ? 'outline' : ''}`}>{x.word}</div>
            <p>{x.text}</p>
          </div>
        ))}
      </section>

      <section id="how" className="steps">
        {[
          ['01', 'Install the extension', <>Get the <a href={EXTENSION_URL} target="_blank" rel="noreferrer">extension zip</a>, load it in Chrome, and paste your personal token from the dashboard. About a minute.</>],
          ['02', 'Watch like normal', 'After 2 minutes of real playback (5 on YouTube), the title is matched to TMDB or MyAnimeList and added to your history. Watched something on TV? Add it by hand.'],
          ['03', 'Come back for picks', 'Your history builds a taste profile and the engine ranks picks from it, each with a reason. Ratings, 👍 and 👎 tune the next batch, and ▶ shows where to stream it.'],
        ].map(([n, h, p]) => (
          <div key={n} className="glass step">
            <div className="n">{n}</div>
            <h4>{h}</h4>
            <p>{p}</p>
          </div>
        ))}
      </section>

      <section className="features">
        {FEATURES.map(([h, p]) => (
          <div key={h} className="feature">
            <h4>{h}</h4>
            <p>{p}</p>
          </div>
        ))}
      </section>

      <footer>
        Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB).
        <br />This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
