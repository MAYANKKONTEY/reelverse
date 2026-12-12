'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Logo, CatMark } from '@/components/Logo';
import { supabase, isConfigured, EXTENSION_URL } from '@/lib/client';

const FEATURES = [
  ['Every platform, one profile', 'Netflix, Prime Video, YouTube and Crunchyroll out of the box. “Track this site” adds any other streaming site.'],
  ['Only real watching counts', 'A title counts after 2 minutes of actual playback (5 on YouTube), so trailers and previews don’t pollute your taste.'],
  ['Picks with a reason', 'Movies, series and anime from TMDB and MyAnimeList, ranked by Claude, each with one line on why it fits you.'],
  ['Where to watch', 'See which services stream a pick in your country (JustWatch data), or the official anime streams.'],
  ['Your list', 'Save picks for later. They wait on your dashboard with streaming info one click away.'],
  ['You stay in control', 'Add titles by hand, fix wrong matches, ignore vlogs, pause tracking, delete anything.'],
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

      <section className="hero">
        <div>
          <div className="eyebrow">// one taste profile, every platform</div>
          <h1>Watch anywhere.<br /><span className="grad">Know what’s next.</span></h1>
          <p>
            The KONTEYcaty extension notes what you actually watch on Netflix, Prime Video, YouTube and
            Crunchyroll. When you’re deciding what to watch, open this site and get movies, series and anime
            picked from your real history, each with a reason and where to stream it.
          </p>
          <div className="platforms">
            {['Netflix', 'Prime Video', 'Crunchyroll', 'YouTube', '+ any site you add'].map((p) => (
              <span key={p} className="chip">{p}</span>
            ))}
          </div>
        </div>

        <div className="glass login">
          <div className="login-mark"><CatMark size={44} /></div>
          <h3>Sign in</h3>
          {isConfigured ? (
            <>
              <div className="muted small">No password. We email you a magic link.</div>
              <form onSubmit={signIn}>
                <input className="field" type="email" required placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                <button className="btn btn-primary" disabled={state.status === 'sending'} style={{ justifyContent: 'center', padding: 13 }}>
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

      <section id="how" className="steps">
        {[
          ['01', 'Install the extension', <>Get the <a href={EXTENSION_URL} target="_blank" rel="noreferrer">extension zip</a>, load it in Chrome, and paste your personal token from the dashboard. About a minute.</>],
          ['02', 'Watch like normal', 'After 2 minutes of real playback (5 on YouTube), the title is matched to TMDB or MyAnimeList and added to your history. Watched something on TV? Add it by hand.'],
          ['03', 'Come back for picks', 'Your history seeds the recommendations. Claude ranks them and explains each one, 👍 and 👎 tune the next batch, and ▶ shows where to stream it.'],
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
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
