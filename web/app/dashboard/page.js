'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, api } from '@/lib/client';

const TABS = [
  { id: 'all', label: 'For you' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
];

const fmtMinutes = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.max(1, Math.round(s / 60))}m`);
const ago = (d) => {
  const m = (Date.now() - new Date(d)) / 60000;
  if (m < 60) return `${Math.round(m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
const initials = (t = '') => t.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function Poster({ item }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="poster">
      {item.poster && !broken
        ? <img src={item.poster} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <div className="ph">{initials(item.title)}</div>}
      <div className="top">
        <span className={`chip ${item.kind}`}>{item.kind}</span>
        {item.rating ? <span className="chip">★ {item.rating}</span> : null}
      </div>
    </div>
  );
}

function PickCard({ pick, signal, onFeedback }) {
  return (
    <article className="glass card">
      <Poster item={pick} />
      <div className="card-body">
        <div className="card-title">{pick.title}</div>
        <div className="card-meta">{[pick.year, pick.genres?.slice(0, 2).join(' · ')].filter(Boolean).join(' — ')}</div>
        <div className="reason">{pick.reason}</div>
        <div className="actions">
          <button className={`btn btn-sm ${signal === 1 ? 'liked' : ''}`} title="More like this" onClick={() => onFeedback(pick, signal === 1 ? 0 : 1)}>👍</button>
          <button className="btn btn-sm" title="Not for me" onClick={() => onFeedback(pick, -1)}>👎</button>
          {pick.url && <a className="btn btn-sm" href={pick.url} target="_blank" rel="noreferrer" title="Details">↗</a>}
        </div>
      </div>
    </article>
  );
}

function ConnectPanel({ tokenInfo, onGenerate, token }) {
  const [copied, setCopied] = useState('');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const copy = (label, v) => navigator.clipboard.writeText(v).then(() => { setCopied(label); setTimeout(() => setCopied(''), 1500); });

  return (
    <div className="glass connect" id="connect">
      <div>
        <h3><span className={`dot ${tokenInfo?.connected ? 'on' : ''}`} /> &nbsp;Connect the extension</h3>
        <ol>
          <li>Open <span className="mono">chrome://extensions</span>, turn on Developer mode, then <b>Load unpacked</b> and pick the <span className="mono">extension/</span> folder.</li>
          <li>Click the Reelverse icon, then paste the <b>site URL</b> and your <b>token</b>.</li>
          <li>Play something for 2+ minutes. It shows up here.</li>
        </ol>
        {tokenInfo?.last_used_at && <div className="muted mono" style={{ fontSize: 12, marginTop: 12 }}>Last sync {ago(tokenInfo.last_used_at)}</div>}
      </div>
      <div className="kv">
        <div className="muted" style={{ fontSize: 13 }}>Site URL</div>
        <div className="copy-row"><code>{origin}</code><button className="btn btn-sm" onClick={() => copy('url', origin)}>{copied === 'url' ? 'Copied' : 'Copy'}</button></div>
        <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Extension token</div>
        {token
          ? <div className="copy-row"><code>{token}</code><button className="btn btn-sm" onClick={() => copy('token', token)}>{copied === 'token' ? 'Copied' : 'Copy'}</button></div>
          : <div className="muted" style={{ fontSize: 13 }}>{tokenInfo?.connected ? 'A token is active. Generating a new one revokes it.' : 'No token yet.'}</div>}
        <div><button className="btn btn-primary btn-sm" onClick={onGenerate}>{tokenInfo?.connected ? 'Generate new token' : 'Generate token'}</button></div>
        {token && <div className="muted" style={{ fontSize: 12 }}>Shown once. Paste it into the extension now.</div>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [lib, setLib] = useState(null);
  const [recs, setRecs] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [signals, setSignals] = useState({});
  const [hidden, setHidden] = useState(new Set());
  const [tokenInfo, setTokenInfo] = useState(null);
  const [token, setToken] = useState('');

  const loadRecs = useCallback(async (refresh = false) => {
    setRecsLoading(true);
    setError('');
    try {
      setRecs(await api(`/api/recommend${refresh ? '?refresh=1' : ''}`));
      setHidden(new Set());
    } catch (e) { setError(e.message); }
    setRecsLoading(false);
  }, []);

  const loadLibrary = useCallback(async () => {
    try {
      const data = await api('/api/library');
      setLib(data);
      setSignals(Object.fromEntries(data.feedback.map((f) => [f.item_key, f.signal])));
    } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) return router.replace('/');
      setUser(data.session.user);
      loadLibrary();
      loadRecs();
      api('/api/token').then(setTokenInfo).catch(() => {});
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => { if (!session) router.replace('/'); });
    return () => sub.subscription.unsubscribe();
  }, [router, loadLibrary, loadRecs]);

  async function feedback(pick, signal) {
    setSignals((s) => ({ ...s, [pick.item_key]: signal }));
    if (signal === -1) setHidden((h) => new Set(h).add(pick.item_key));
    try { await api('/api/library', { method: 'POST', body: { action: 'feedback', item: pick, signal } }); }
    catch (e) { setError(e.message); }
  }

  async function removeItem(itemKey) {
    setLib((l) => ({ ...l, library: l.library.filter((x) => x.item_key !== itemKey) }));
    try { await api('/api/library', { method: 'POST', body: { action: 'remove', item_key: itemKey } }); }
    catch (e) { setError(e.message); }
  }

  async function generateToken() {
    try {
      const { token: t } = await api('/api/token', { method: 'POST' });
      setToken(t);
      setTokenInfo({ connected: true, created_at: new Date().toISOString(), last_used_at: null });
    } catch (e) { setError(e.message); }
  }

  const visible = useMemo(() => (recs?.picks || []).filter((p) => !hidden.has(p.item_key)), [recs, hidden]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, t.id === 'all' ? visible.length : visible.filter((p) => p.kind === t.id).length])), [visible]);
  const shown = tab === 'all' ? visible : visible.filter((p) => p.kind === tab);
  const stats = lib?.stats;
  const isNew = lib && lib.library.length === 0;

  return (
    <main className="wrap">
      <nav className="nav">
        <span className="logo"><span className="logo-mark" />REELVERSE</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="muted mono" style={{ fontSize: 12 }}>{user?.email}</span>
          <a className="btn btn-ghost btn-sm" href="#connect">Extension</a>
          <button className="btn btn-ghost btn-sm" onClick={() => supabase().auth.signOut()}>Sign out</button>
        </div>
      </nav>

      <div className="dash-head">
        <div>
          <div className="eyebrow">// {recs?.engine === 'ai' ? 'ranked by claude' : recs?.engine === 'trending' ? 'trending, until we learn your taste' : 'from your watch history'}</div>
          <h1>What to watch <span className="grad">next</span></h1>
        </div>
        <button className="btn" onClick={() => loadRecs(true)} disabled={recsLoading}>{recsLoading ? 'Thinking…' : '↻ Refresh picks'}</button>
      </div>

      {error && <div className="notice err" style={{ marginBottom: 16 }}>{error}</div>}

      {stats && (
        <div className="stats">
          <div className="glass stat"><div className="k">Watched</div><div className="v mono">{stats.hours}h</div></div>
          <div className="glass stat"><div className="k">Titles</div><div className="v mono">{stats.titles}</div></div>
          <div className="glass stat"><div className="k">Top genre</div><div className="v">{stats.topGenres[0] || '—'}</div></div>
          <div className="glass stat"><div className="k">Main platform</div><div className="v" style={{ textTransform: 'capitalize' }}>{stats.platforms[0] || '—'}</div></div>
        </div>
      )}

      {recs?.taste_summary && (
        <div className="glass taste"><span className="label">Your taste</span><p>{recs.taste_summary}</p></div>
      )}

      {isNew && <div style={{ marginBottom: 22 }}><ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} /></div>}

      <div className="toolbar">
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}<span className="c">{counts[t.id] ?? 0}</span>
            </button>
          ))}
        </div>
        {recs?.generated_at && <span className="muted mono" style={{ fontSize: 12 }}>updated {ago(recs.generated_at)}</span>}
      </div>

      <div className="grid">
        {!recs && recsLoading && Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" />)}
        {shown.map((p) => <PickCard key={p.item_key} pick={p} signal={signals[p.item_key]} onFeedback={feedback} />)}
      </div>
      {recs && !shown.length && <div className="glass empty">Nothing in this tab yet. Watch some {tab === 'all' ? 'stuff' : tab} and hit refresh.</div>}

      <h2 className="section-title">Your watch trail <span className="mono">{lib?.library.length ?? 0} titles</span></h2>
      {lib && lib.library.length === 0 && <div className="glass empty">Nothing tracked yet. Connect the extension and press play.</div>}
      <div className="trail">
        {lib?.library.map((l) => (
          <div key={l.item_key} className="glass trail-item">
            {l.item.poster ? <img src={l.item.poster} alt="" loading="lazy" /> : <div className="mini" />}
            <div className="info">
              <div className="t">{l.item.title}</div>
              <div className="s">{fmtMinutes(l.total_seconds)} · {l.platforms.join(', ')} · {ago(l.last_watched)}</div>
            </div>
            <button className="btn btn-ghost btn-sm" title="Remove from history" onClick={() => removeItem(l.item_key)}>✕</button>
          </div>
        ))}
      </div>

      {lib?.unmatched?.length > 0 && (
        <>
          <h2 className="section-title">Couldn't match <span className="mono">not used for picks</span></h2>
          <div className="trail">
            {lib.unmatched.map((u) => (
              <div key={u.platform + u.title} className="glass trail-item">
                <div className="info"><div className="t">{u.title}</div><div className="s">{u.platform} · {fmtMinutes(u.seconds)}</div></div>
              </div>
            ))}
          </div>
        </>
      )}

      {lib && !isNew && (
        <>
          <h2 className="section-title">Extension</h2>
          <ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} />
        </>
      )}
      <footer>Metadata from TMDB and MyAnimeList (via Jikan). This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
    </main>
  );
}
