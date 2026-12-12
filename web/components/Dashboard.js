'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { cleanTitle } from '@/lib/normalize';
import { EXTENSION_URL } from '@/lib/client';

const TABS = [
  { id: 'all', label: 'For you' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
];

const REGIONS = ['IN', 'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'JP', 'KR', 'BR', 'MX', 'SG', 'AE', 'ID', 'PH', 'ZA', 'SE'];

const fmtMinutes = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.max(1, Math.round(s / 60))}m`);
const ago = (d) => {
  const m = (Date.now() - new Date(d)) / 60000;
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
const initials = (t = '') => t.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function guessRegion() {
  for (const l of navigator.languages || [navigator.language || '']) {
    const r = l.split('-')[1]?.toUpperCase();
    if (r && /^[A-Z]{2}$/.test(r)) return r;
  }
  return 'US';
}

function Poster({ item, small }) {
  const [broken, setBroken] = useState(false);
  if (small) {
    return item.poster && !broken
      ? <img className="mini" src={item.poster} alt="" loading="lazy" onError={() => setBroken(true)} />
      : <div className="mini ph">{initials(item.title)}</div>;
  }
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

/* ---------- where to watch ---------- */

const providerCache = new Map();

function WhereToWatch({ item, region, call, onClose }) {
  const cacheKey = `${item.item_key}|${region}`;
  const [data, setData] = useState(providerCache.get(cacheKey) || null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (providerCache.has(cacheKey)) { setData(providerCache.get(cacheKey)); return; }
    let live = true;
    setData(null);
    setError('');
    call(`/api/providers?item_key=${encodeURIComponent(item.item_key)}&region=${region}`)
      .then((d) => { providerCache.set(cacheKey, d); if (live) setData(d); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [cacheKey, item.item_key, region, call]);

  return (
    <div className="where">
      <div className="where-head">
        <span>Where to watch{data?.region ? ` · ${data.region}` : ''}</span>
        <button className="x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {error && <div className="muted">{error}</div>}
      {!data && !error && <div className="muted">Looking…</div>}
      {data?.demo && <div className="muted">Live streaming info (from JustWatch) shows up once you sign in.</div>}
      {data && !data.demo && !data.offers.length && (
        <div className="muted">{data.source === 'mal' ? 'No official streams listed on MyAnimeList.' : `Not streaming in ${data.region} right now.`}</div>
      )}
      {data?.offers?.length > 0 && (
        <ul>
          {data.offers.map((o) => (
            <li key={o.name + o.type}>
              {o.logo ? <img src={o.logo} alt="" /> : <span className="plogo">{initials(o.name)}</span>}
              {o.url ? <a href={o.url} target="_blank" rel="noreferrer">{o.name}</a> : <span>{o.name}</span>}
              <span className="ptype">{o.type}</span>
            </li>
          ))}
        </ul>
      )}
      {data?.link && <a className="where-more" href={data.link} target="_blank" rel="noreferrer">All options ↗</a>}
    </div>
  );
}

/* ---------- cards ---------- */

function PickCard({ pick, signal, saved, region, call, onFeedback, onSave }) {
  const [where, setWhere] = useState(false);
  return (
    <article className="glass card">
      <Poster item={pick} />
      <div className="card-body">
        <div className="card-title">{pick.title}</div>
        <div className="card-meta">{[pick.year, pick.genres?.slice(0, 2).join(' · ')].filter(Boolean).join(' — ')}</div>
        <div className="reason">{pick.reason}</div>
        {where && <WhereToWatch item={pick} region={region} call={call} onClose={() => setWhere(false)} />}
        <div className="actions">
          <button className={`btn btn-sm ${signal === 1 ? 'liked' : ''}`} title="More like this" aria-label="More like this" onClick={() => onFeedback(pick, signal === 1 ? 0 : 1)}>👍</button>
          <button className="btn btn-sm" title="Not for me (hides it)" aria-label="Not for me" onClick={() => onFeedback(pick, -1)}>👎</button>
          <button className={`btn btn-sm ${saved ? 'saved' : ''}`} title={saved ? 'Saved to your list' : 'Save for later'} aria-label="Save for later" onClick={() => onSave(pick, !saved)}>{saved ? '★' : '☆'}</button>
          <button className={`btn btn-sm ${where ? 'on' : ''}`} title="Where to watch" aria-label="Where to watch" onClick={() => setWhere((w) => !w)}>▶</button>
          {pick.url && <a className="btn btn-sm" href={pick.url} target="_blank" rel="noreferrer" title="Details" aria-label="Details">↗</a>}
        </div>
      </div>
    </article>
  );
}

function Row({ item, sub, children }) {
  return (
    <div className="glass trail-item">
      <Poster item={item} small />
      <div className="info">
        <div className="t">{item.title}</div>
        <div className="s">{sub}</div>
      </div>
      {children}
    </div>
  );
}

/* ---------- add / fix dialog ---------- */

function AddDialog({ mode, call, onClose, onAdd, onFix, added, have }) {
  const fixing = mode?.type === 'fix';
  const [q, setQ] = useState(fixing ? cleanTitle(mode.raw.title) : '');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      setError('');
      try { const d = await call(`/api/search?q=${encodeURIComponent(term)}`); if (live) setResults(d.results); }
      catch (e) { if (live) setError(e.message); }
      if (live) setBusy(false);
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q, call]);

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal" role="dialog" aria-modal="true" aria-label={fixing ? 'Fix match' : 'Add what you watched'}>
        <div className="modal-head">
          <div>
            <h3>{fixing ? 'Which title was it?' : "Add what you've watched"}</h3>
            <div className="muted small">
              {fixing
                ? <>Page title: <span className="mono">{mode.raw.title}</span>. Your pick is remembered for next time.</>
                : 'Movies, series and anime you watched anywhere: on TV, at a friend’s, before you installed the extension.'}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <input ref={input} className="field" placeholder="Search a title…" value={q} onChange={(e) => setQ(e.target.value)} />
        {error && <div className="notice err">{error}</div>}
        <div className="results">
          {busy && !results.length && <div className="muted small">Searching…</div>}
          {!busy && q.trim().length >= 2 && !results.length && !error && <div className="muted small">No matches. Try the original or English title.</div>}
          {results.map((r) => {
            const state = added[r.item_key];
            return (
              <div key={r.item_key} className="result">
                <Poster item={r} small />
                <div className="info">
                  <div className="t">{r.title}</div>
                  <div className="s"><span className={`chip ${r.kind}`}>{r.kind}</span> {r.year || ''}</div>
                </div>
                {fixing ? (
                  <button className="btn btn-primary btn-sm" onClick={() => onFix(mode.raw, r)}>This one</button>
                ) : state ? (
                  <span className="added">✓ {state === 'loved' ? 'Loved' : 'Added'}</span>
                ) : have.has(r.item_key) ? (
                  <span className="added muted">✓ In your history</span>
                ) : (
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => onAdd(r, false)}>Watched</button>
                    <button className="btn btn-sm" onClick={() => onAdd(r, true)} title="Watched it and loved it">❤ Loved</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {!fixing && <div className="modal-foot"><button className="btn btn-primary" onClick={onClose}>Done</button></div>}
      </div>
    </div>
  );
}

/* ---------- extension panel ---------- */

function ConnectPanel({ tokenInfo, onGenerate, token, demo }) {
  const [copied, setCopied] = useState('');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const copy = (label, v) => navigator.clipboard.writeText(v).then(() => { setCopied(label); setTimeout(() => setCopied(''), 1500); });

  return (
    <div className="glass connect" id="connect">
      <div>
        <h3><span className={`dot ${tokenInfo?.connected ? 'on' : ''}`} /> &nbsp;Connect the extension</h3>
        <ol>
          <li><a href={EXTENSION_URL} target="_blank" rel="noreferrer">Download the extension zip</a> and unzip it.</li>
          <li>Open <span className="mono">chrome://extensions</span>, turn on Developer mode, click <b>Load unpacked</b> and pick the unzipped folder.</li>
          <li>Click the KONTEYcaty cat in your toolbar, paste the <b>site URL</b> and your <b>token</b>.</li>
          <li>Play something for 2+ minutes. It shows up here.</li>
        </ol>
        {tokenInfo?.last_used_at && <div className="muted mono small" style={{ marginTop: 12 }}>Last sync {ago(tokenInfo.last_used_at)}</div>}
      </div>
      <div className="kv">
        <div className="muted small">Site URL</div>
        <div className="copy-row"><code>{origin}</code><button className="btn btn-sm" onClick={() => copy('url', origin)}>{copied === 'url' ? 'Copied' : 'Copy'}</button></div>
        <div className="muted small" style={{ marginTop: 6 }}>Extension token</div>
        {token
          ? <div className="copy-row"><code>{token}</code><button className="btn btn-sm" onClick={() => copy('token', token)}>{copied === 'token' ? 'Copied' : 'Copy'}</button></div>
          : <div className="muted small">{tokenInfo?.connected ? 'A token is active. Generating a new one revokes it.' : 'No token yet.'}</div>}
        <div><button className="btn btn-primary btn-sm" onClick={onGenerate}>{tokenInfo?.connected ? 'Generate new token' : 'Generate token'}</button></div>
        {token && <div className="muted" style={{ fontSize: 12 }}>{demo ? 'Demo token: it does not connect to anything.' : 'Shown once. Paste it into the extension now.'}</div>}
      </div>
    </div>
  );
}

/* ---------- page ---------- */

export default function Dashboard({ call, user, demo = false, onSignOut }) {
  const [lib, setLib] = useState(null);
  const [recs, setRecs] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [signals, setSignals] = useState({});
  const [hidden, setHidden] = useState(new Set());
  const [tokenInfo, setTokenInfo] = useState(null);
  const [token, setToken] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'add' } | { type: 'fix', raw }
  const [added, setAdded] = useState({});
  const [region, setRegion] = useState('US');
  const [whereKey, setWhereKey] = useState(null);

  useEffect(() => { setRegion(localStorage.getItem('kc_region') || guessRegion()); }, []);
  const changeRegion = (r) => { setRegion(r); localStorage.setItem('kc_region', r); };

  const loadRecs = useCallback(async (refresh = false) => {
    setRecsLoading(true);
    setError('');
    try {
      setRecs(await call(`/api/recommend${refresh ? '?refresh=1' : ''}`));
      setHidden(new Set());
    } catch (e) { setError(e.message); }
    setRecsLoading(false);
  }, [call]);

  const loadLibrary = useCallback(async () => {
    try {
      const data = await call('/api/library');
      setLib(data);
      setSignals(Object.fromEntries(data.feedback.map((f) => [f.item_key, f.signal])));
    } catch (e) { setError(e.message); }
  }, [call]);

  useEffect(() => {
    loadLibrary();
    loadRecs();
    call('/api/token').then(setTokenInfo).catch(() => {});
  }, [call, loadLibrary, loadRecs]);

  const post = useCallback(async (body) => {
    try { return await call('/api/library', { method: 'POST', body }); }
    catch (e) { setError(e.message); return null; }
  }, [call]);

  async function feedback(pick, signal) {
    setSignals((s) => ({ ...s, [pick.item_key]: signal }));
    if (signal === -1) setHidden((h) => new Set(h).add(pick.item_key));
    await post({ action: 'feedback', item_key: pick.item_key, signal });
  }

  async function save(pick, on) {
    setLib((l) => ({
      ...l,
      watchlist: on
        ? [{ item_key: pick.item_key, added_at: new Date().toISOString(), item: pick }, ...l.watchlist.filter((w) => w.item_key !== pick.item_key)]
        : l.watchlist.filter((w) => w.item_key !== pick.item_key),
    }));
    await post({ action: on ? 'save' : 'unsave', item_key: pick.item_key });
  }

  async function removeItem(itemKey) {
    setLib((l) => ({ ...l, library: l.library.filter((x) => x.item_key !== itemKey) }));
    await post({ action: 'remove', item_key: itemKey });
  }

  async function addTitle(item, loved) {
    setAdded((a) => ({ ...a, [item.item_key]: loved ? 'loved' : 'added' }));
    const res = await post({ action: 'add', item_key: item.item_key, loved });
    if (!res) setAdded((a) => { const n = { ...a }; delete n[item.item_key]; return n; });
  }

  async function fixTitle(raw, item) {
    setDialog(null);
    setLib((l) => ({ ...l, unmatched: l.unmatched.filter((u) => !(u.title === raw.title && u.platform === raw.platform)) }));
    if (await post({ action: 'fix', raw_title: raw.title, platform: raw.platform, item_key: item.item_key })) await loadLibrary();
  }

  async function ignoreTitle(raw) {
    setLib((l) => ({ ...l, unmatched: l.unmatched.filter((u) => !(u.title === raw.title && u.platform === raw.platform)) }));
    await post({ action: 'ignore', raw_title: raw.title, platform: raw.platform });
  }

  const closeDialog = useCallback(async () => {
    const changed = dialog?.type === 'add' && Object.keys(added).length > 0;
    setDialog(null);
    if (changed) {
      setAdded({});
      await loadLibrary();
      await loadRecs(true);
    }
  }, [dialog, added, loadLibrary, loadRecs]);

  async function generateToken() {
    try {
      const { token: t } = await call('/api/token', { method: 'POST' });
      setToken(t);
      setTokenInfo({ connected: true, created_at: new Date().toISOString(), last_used_at: null });
    } catch (e) { setError(e.message); }
  }

  const historyKeys = useMemo(() => new Set((lib?.library || []).map((l) => l.item_key)), [lib]);
  const savedKeys = useMemo(() => new Set((lib?.watchlist || []).map((w) => w.item_key)), [lib]);
  const visible = useMemo(() => (recs?.picks || []).filter((p) => !hidden.has(p.item_key)), [recs, hidden]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, t.id === 'all' ? visible.length : visible.filter((p) => p.kind === t.id).length])), [visible]);
  const shown = tab === 'all' ? visible : visible.filter((p) => p.kind === tab);
  const stats = lib?.stats;
  const isNew = lib && lib.library.length === 0;
  const engineLabel = { ai: 'ranked by claude', trending: 'trending, until we learn your taste', basic: 'from your watch history' }[recs?.engine] || 'loading your picks';

  return (
    <main className="wrap">
      {demo && (
        <div className="demo-bar">
          <b>Demo</b> with a sample viewer and sample picks. Nothing you do here is saved. <a href="/">Sign in to use your own history →</a>
        </div>
      )}
      <nav className="nav">
        <Logo href={demo ? '/' : '/dashboard'} />
        <div className="nav-right">
          {user?.email && <span className="muted mono small hide-sm">{user.email}</span>}
          <button className="btn btn-sm" onClick={() => setDialog({ type: 'add' })}>＋ Add titles</button>
          <a className="btn btn-ghost btn-sm hide-sm" href="#connect">Extension</a>
          {onSignOut && <button className="btn btn-ghost btn-sm" onClick={onSignOut}>Sign out</button>}
        </div>
      </nav>

      <div className="dash-head">
        <div>
          <div className="eyebrow">// {engineLabel}</div>
          <h1>What to watch <span className="grad">next</span></h1>
        </div>
        <button className="btn" onClick={() => loadRecs(true)} disabled={recsLoading}>{recsLoading ? 'Thinking…' : '↻ Refresh picks'}</button>
      </div>

      {error && <div className="notice err" style={{ marginBottom: 16 }}>{error} <button className="link" onClick={() => setError('')}>Dismiss</button></div>}

      {stats && !isNew && (
        <div className="stats">
          <div className="glass stat"><div className="k">Watched</div><div className="v mono">{stats.hours}h</div></div>
          <div className="glass stat"><div className="k">Titles</div><div className="v mono">{stats.titles}</div></div>
          <div className="glass stat"><div className="k">Top genre</div><div className="v">{stats.topGenres[0] || '—'}</div></div>
          <div className="glass stat"><div className="k">Main platform</div><div className="v cap">{stats.platforms[0] || '—'}</div></div>
        </div>
      )}

      {recs?.taste_summary && (
        <div className="glass taste"><span className="label">Your taste</span><p>{recs.taste_summary}</p></div>
      )}

      {isNew && (
        <div className="onboard">
          <div className="glass onboard-card">
            <div className="n">01</div>
            <h3>Add a few favourites</h3>
            <p className="muted">Pick 3–5 things you loved. Your picks get personal right away, before the extension has tracked anything.</p>
            <button className="btn btn-primary" onClick={() => setDialog({ type: 'add' })}>＋ Add titles</button>
          </div>
          <ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} demo={demo} />
        </div>
      )}

      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}<span className="c">{counts[t.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <label className="region muted small" title="Country for “where to watch”">
            ▶ in
            <select value={region} onChange={(e) => changeRegion(e.target.value)}>
              {[...new Set([region, ...REGIONS])].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          {recs?.generated_at && <span className="muted mono small hide-sm">updated {ago(recs.generated_at)}</span>}
        </div>
      </div>

      <div className="grid">
        {!recs && recsLoading && Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" />)}
        {shown.map((p) => (
          <PickCard key={p.item_key} pick={p} signal={signals[p.item_key]} saved={savedKeys.has(p.item_key)}
            region={region} call={call} onFeedback={feedback} onSave={save} />
        ))}
      </div>
      {recs && !shown.length && <div className="glass empty">Nothing in this tab yet. Add or watch some {tab === 'all' ? 'titles' : tab}, then refresh.</div>}

      {lib?.watchlist?.length > 0 && (
        <>
          <h2 className="section-title">Your list <span className="mono">{lib.watchlist.length} saved</span></h2>
          <div className="trail">
            {lib.watchlist.map((w) => (
              <div key={w.item_key} className="trail-wrap">
                <Row item={w.item} sub={`${w.item.kind}${w.item.year ? ` · ${w.item.year}` : ''} · saved ${ago(w.added_at)}`}>
                  <button className={`btn btn-ghost btn-sm ${whereKey === w.item_key ? 'on' : ''}`} title="Where to watch" aria-label="Where to watch"
                    onClick={() => setWhereKey((k) => (k === w.item_key ? null : w.item_key))}>▶</button>
                  <button className="btn btn-ghost btn-sm" title="Remove from your list" aria-label="Remove from your list" onClick={() => save(w.item, false)}>✕</button>
                </Row>
                {whereKey === w.item_key && <WhereToWatch item={w.item} region={region} call={call} onClose={() => setWhereKey(null)} />}
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">Your watch trail <span className="mono">{lib?.library.length ?? 0} titles</span></h2>
      {lib && lib.library.length === 0 && <div className="glass empty">Nothing yet. Add a few titles or connect the extension and press play.</div>}
      <div className="trail">
        {lib?.library.map((l) => {
          const manual = !l.total_seconds && l.platforms.includes('manual');
          const platforms = l.platforms.filter((p) => p !== 'manual');
          const sub = manual
            ? `added by you · ${ago(l.last_watched)}`
            : `${fmtMinutes(l.total_seconds)} · ${platforms.join(', ')} · ${ago(l.last_watched)}`;
          return (
            <Row key={l.item_key} item={l.item} sub={<>{sub}{signals[l.item_key] === 1 && <span className="heart"> · ❤</span>}</>}>
              <button className="btn btn-ghost btn-sm" title="Remove from history" aria-label="Remove from history" onClick={() => removeItem(l.item_key)}>✕</button>
            </Row>
          );
        })}
      </div>

      {lib?.unmatched?.length > 0 && (
        <>
          <h2 className="section-title">Couldn't match <span className="mono">fix them so they count</span></h2>
          <div className="trail">
            {lib.unmatched.map((u) => (
              <div key={u.platform + u.title} className="glass trail-item">
                <div className="info">
                  <div className="t" title={u.title}>{u.title}</div>
                  <div className="s">{u.platform} · {fmtMinutes(u.seconds)}</div>
                </div>
                <button className="btn btn-sm" onClick={() => setDialog({ type: 'fix', raw: u })}>Fix</button>
                <button className="btn btn-ghost btn-sm" title="Not a movie or show. Skip it from now on." onClick={() => ignoreTitle(u)}>Ignore</button>
              </div>
            ))}
          </div>
        </>
      )}

      {lib && !isNew && (
        <>
          <h2 className="section-title">Extension</h2>
          <ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} demo={demo} />
        </>
      )}

      {dialog && <AddDialog mode={dialog} call={call} onClose={closeDialog} onAdd={addTitle} onFix={fixTitle} added={added} have={historyKeys} />}

      <footer>
        Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB).
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
