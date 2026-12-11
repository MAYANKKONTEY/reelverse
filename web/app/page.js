'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/client';

export default function Landing() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ status: 'idle', msg: '' });

  useEffect(() => {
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
        <span className="logo"><span className="logo-mark" />REELVERSE</span>
        <a className="btn btn-ghost" href="#how">How it works</a>
      </nav>

      <section className="hero">
        <div>
          <div className="eyebrow">// one taste profile, every platform</div>
          <h1>Watch anywhere.<br /><span className="grad">Get picks that fit.</span></h1>
          <p>
            The Reelverse extension notes what you actually watch on Netflix, Prime Video, YouTube and
            Crunchyroll. Open this site when you're deciding what's next, and get movies, series and anime
            chosen from your real history, each with a reason.
          </p>
          <div className="platforms">
            {['Netflix', 'Prime Video', 'Crunchyroll', 'YouTube', '+ any site you add'].map((p) => (
              <span key={p} className="chip">{p}</span>
            ))}
          </div>
        </div>

        <div className="glass login">
          <h3>Sign in</h3>
          <div className="muted" style={{ fontSize: 14 }}>No password. We email you a magic link.</div>
          <form onSubmit={signIn}>
            <input className="field" type="email" required placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn btn-primary" disabled={state.status === 'sending'} style={{ justifyContent: 'center', padding: 13 }}>
              {state.status === 'sending' ? 'Sending…' : 'Send magic link →'}
            </button>
            {state.msg && <div className={`notice ${state.status === 'error' ? 'err' : ''}`}>{state.msg}</div>}
          </form>
        </div>
      </section>

      <section id="how" className="steps">
        {[
          ['01', 'Install the extension', 'Load it in Chrome, then paste your personal token from the dashboard. Takes about 30 seconds.'],
          ['02', 'Watch like normal', 'After 2 minutes of real playback (5 on YouTube), the title is matched to TMDB or MyAnimeList and added to your history.'],
          ['03', 'Come back for picks', 'Your history seeds the recommendations, and Claude ranks them and explains each one. 👍 and 👎 tune the next batch.'],
        ].map(([n, h, p]) => (
          <div key={n} className="glass step">
            <div className="n">{n}</div>
            <h4>{h}</h4>
            <p>{p}</p>
          </div>
        ))}
      </section>
      <footer>Metadata from TMDB and MyAnimeList (via Jikan). This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
    </main>
  );
}
