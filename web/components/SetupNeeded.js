import { Logo } from '@/components/Logo';

// Shown when the site is deployed before its Supabase keys are set.
export default function SetupNeeded() {
  return (
    <main className="wrap">
      <nav className="nav"><Logo /></nav>
      <div className="glass setup">
        <div className="eyebrow">// almost there</div>
        <h2>This site isn't connected to a database yet</h2>
        <p className="muted">
          Add <span className="mono">NEXT_PUBLIC_SUPABASE_URL</span>, <span className="mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</span>,{' '}
          <span className="mono">SUPABASE_SERVICE_ROLE_KEY</span> and <span className="mono">TMDB_API_KEY</span> to the
          environment (on Vercel: Settings → Environment Variables), then redeploy. The README has the full steps.
        </p>
        <a className="btn btn-primary" href="/demo">Try the demo meanwhile →</a>
      </div>
    </main>
  );
}
