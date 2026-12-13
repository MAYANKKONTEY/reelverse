'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { platformName } from '@/lib/platforms';
import { servicesFor, includedOffers } from '@/lib/services';
import { Poster, Row, Availability, ago, fmtMinutes, safeHref } from '@/components/dash/ui';
import WhereToWatch from '@/components/dash/WhereToWatch';
import AddDialog from '@/components/dash/AddDialog';
import ConnectPanel from '@/components/dash/ConnectPanel';
import Insights from '@/components/dash/Insights';
import Settings, { REGIONS } from '@/components/dash/Settings';
import Spotlight from '@/components/dash/Spotlight';

const VIEWS = [
  { id: 'foryou', label: 'For you' },
  { id: 'list', label: 'Your list' },
  { id: 'history', label: 'History' },
  { id: 'insights', label: 'Insights' },
  { id: 'settings', label: 'Settings' },
];
const KINDS = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
];

function guessRegion() {
  for (const l of navigator.languages || [navigator.language || '']) {
    const r = l.split('-')[1]?.toUpperCase();
    if (r && /^[A-Z]{2}$/.test(r)) return r;
  }
  return 'US';
}
const readJSON = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/* ---------- pick card ---------- */

function PickCard({ pick, signal, saved, region, call, offers, mine, onFeedback, onSave }) {
  const [where, setWhere] = useState(false);
  const ribbon = mine.length ? <div className="ribbon">On your {mine.map((s) => s.name).join(' + ')}</div> : null;
  return (
    <article className="glass card">
      <Poster item={pick} badge={ribbon} />
      <div className="card-body">
        <div className="card-title">{pick.title}</div>
        <div className="card-meta">{[pick.year, pick.genres?.slice(0, 2).join(' · ')].filter(Boolean).join(' — ')}</div>
        <div className="reason">{pick.reason}</div>
        {!mine.length && <Availability offers={offers} />}
        {where && <WhereToWatch item={pick} region={region} call={call} onClose={() => setWhere(false)} />}
        <div className="actions">
          <button className={`btn btn-sm ${signal === 1 ? 'liked' : ''}`} title="More like this" aria-label="More like this" aria-pressed={signal === 1} onClick={() => onFeedback(pick, signal === 1 ? 0 : 1)}>👍</button>
          <button className="btn btn-sm" title="Not for me (hides it)" aria-label="Not for me" onClick={() => onFeedback(pick, -1)}>👎</button>
          <button className={`btn btn-sm ${saved ? 'saved' : ''}`} title={saved ? 'Saved to your list' : 'Save for later'} aria-label="Save for later" aria-pressed={saved} onClick={() => onSave(pick, !saved)}>{saved ? '★' : '☆'}</button>
          <button className={`btn btn-sm ${where ? 'on' : ''}`} title="Where to watch" aria-label="Where to watch" aria-expanded={where} onClick={() => setWhere((w) => !w)}>▶</button>
          {safeHref(pick.url) && <a className="btn btn-sm" href={pick.url} target="_blank" rel="noreferrer" title="Details" aria-label="Details">↗</a>}
        </div>
      </div>
    </article>
  );
}

function ContinueRow({ items }) {
  return (
    <>
      <h2 className="section-title">Continue watching <span className="mono">where you left off, on any platform</span></h2>
      <div className="cw-row">
        {items.map((c) => (
          <div key={c.item_key} className="glass cw">
            <Poster item={c.item} small />
            <div className="info">
              <div className="t">{c.item.title}</div>
              <div className="ep">{c.subtitle || (c.item.kind === 'anime' ? 'Anime' : 'Series')}</div>
              <div className="s">{platformName(c.platform)} · {ago(c.watched_at)}</div>
            </div>
            {safeHref(c.url) && <a className="btn btn-sm btn-primary" href={c.url} target="_blank" rel="noreferrer" aria-label={`Resume ${c.item.title}`}>▶ Resume</a>}
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- page ---------- */

export default function Dashboard({ call, user, demo = false, onSignOut }) {
  const [view, setView] = useState('foryou');
  const [lib, setLib] = useState(null);
  const [recs, setRecs] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [error, setError] = useState('');
  const [kind, setKind] = useState('all');
  const [signals, setSignals] = useState({});
  const [hidden, setHidden] = useState(new Set());
  const [tokenInfo, setTokenInfo] = useState(null);
  const [token, setToken] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'add' } | { type: 'fix', raw }
  const [added, setAdded] = useState({});
  const [region, setRegion] = useState('US');
  const [services, setServices] = useState([]);
  const [onlyMine, setOnlyMine] = useState(false);
  const [avail, setAvail] = useState({}); // `${region}|${item_key}` -> providers | null
  const [noLiveAvail, setNoLiveAvail] = useState(false);
  const [whereKey, setWhereKey] = useState(null);
  const [insights, setInsights] = useState(null);
  const [insightsError, setInsightsError] = useState('');
  const [spot, setSpot] = useState(null);
  const pending = useRef(new Set());
  const insightsStale = useRef(true);

  /* view routing via the URL hash (#insights), so back/forward and links work */
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setView(VIEWS.some((v) => v.id === h) ? h : 'foryou');
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const go = useCallback((v) => {
    window.history.pushState(null, '', v === 'foryou' ? window.location.pathname : `#${v}`);
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    setRegion(localStorage.getItem('kc_region') || guessRegion());
    setServices(readJSON('kc_services', []));
  }, []);
  const changeRegion = (r) => { setRegion(r); localStorage.setItem('kc_region', r); };
  const changeServices = (s) => {
    setServices(s);
    localStorage.setItem('kc_services', JSON.stringify(s));
    if (!s.length) setOnlyMine(false);
  };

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
      insightsStale.current = true;
    } catch (e) { setError(e.message); }
  }, [call]);

  useEffect(() => {
    loadLibrary();
    loadRecs();
    call('/api/token').then(setTokenInfo).catch(() => {});
  }, [call, loadLibrary, loadRecs]);

  /* insights load when you open the tab (and again after your history changes) */
  const loadInsights = useCallback(async () => {
    insightsStale.current = false;
    setInsightsError('');
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      setInsights(await call(`/api/insights?tz=${encodeURIComponent(tz)}`));
    } catch (e) { setInsightsError(e.message); }
  }, [call]);
  useEffect(() => {
    if (view === 'insights' && lib && insightsStale.current) loadInsights();
  }, [view, lib, loadInsights]);

  /* streaming availability for every pick and saved title, in one batch per region */
  useEffect(() => {
    if (noLiveAvail) return;
    const keys = [...new Set([...(recs?.picks || []), ...(lib?.watchlist || [])].map((p) => p.item_key))]
      .filter((k) => !(`${region}|${k}` in avail) && !pending.current.has(`${region}|${k}`))
      .slice(0, 40);
    if (!keys.length) return;
    keys.forEach((k) => pending.current.add(`${region}|${k}`));
    call(`/api/providers?keys=${encodeURIComponent(keys.join(','))}&region=${region}`)
      .then((d) => {
        if (d.demo) { setNoLiveAvail(true); return; }
        setAvail((a) => {
          const n = { ...a };
          for (const k of keys) n[`${region}|${k}`] = d.results?.[k] ?? null;
          return n;
        });
      })
      .catch(() => {})
      .finally(() => keys.forEach((k) => pending.current.delete(`${region}|${k}`)));
  }, [recs, lib, region, avail, call, noLiveAvail]);

  const availFor = useCallback((key) => avail[`${region}|${key}`], [avail, region]);

  /* "/" opens search */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !dialog && !spot && !typing(document.activeElement)) { e.preventDefault(); setDialog({ type: 'add' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, spot]);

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
    setLib((l) => ({ ...l, library: l.library.filter((x) => x.item_key !== itemKey), continue: (l.continue || []).filter((c) => c.item_key !== itemKey) }));
    insightsStale.current = true;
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

  async function accountDeleted() {
    try { await onSignOut?.(); } finally { window.location.href = '/'; }
  }

  const historyKeys = useMemo(() => new Set((lib?.library || []).map((l) => l.item_key)), [lib]);
  const savedKeys = useMemo(() => new Set((lib?.watchlist || []).map((w) => w.item_key)), [lib]);
  const visible = useMemo(() => (recs?.picks || []).filter((p) => !hidden.has(p.item_key)), [recs, hidden]);
  const isMine = useCallback((key) => servicesFor(availFor(key)?.offers, services).length > 0, [availFor, services]);
  const byKind = useCallback((k) => (k === 'all' ? visible : visible.filter((p) => p.kind === k)), [visible]);
  const counts = useMemo(() => Object.fromEntries(KINDS.map((k) => [k.id, byKind(k.id).filter((p) => !onlyMine || isMine(p.item_key)).length])), [byKind, onlyMine, isMine]);
  const shown = byKind(kind).filter((p) => !onlyMine || isMine(p.item_key));
  const availPending = onlyMine && byKind(kind).some((p) => availFor(p.item_key) === undefined);
  const isNew = lib && lib.library.length === 0;
  const engineLabel = { ai: 'ranked by claude', trending: 'trending, until we learn your taste', basic: 'from your watch history' }[recs?.engine] || 'loading your picks';

  const surprise = useCallback((current) => {
    const pool = shown.length ? shown : visible;
    if (!pool.length) return;
    const others = pool.filter((p) => p.item_key !== current?.item_key);
    const from = others.length ? others : pool;
    setSpot(from[Math.floor(Math.random() * from.length)]);
  }, [shown, visible]);

  const connect = <ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} demo={demo} />;
  const viewCount = { list: lib?.watchlist?.length, history: lib?.library?.length };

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
          <button className="btn btn-sm" onClick={() => setDialog({ type: 'add' })} title="Add titles (press /)">＋ Add titles</button>
          {onSignOut && <button className="btn btn-ghost btn-sm" onClick={onSignOut}>Sign out</button>}
        </div>
      </nav>

      <div className="views" role="tablist" aria-label="Dashboard sections">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={`view-tab ${view === v.id ? 'on' : ''}`} onClick={() => go(v.id)}>
            {v.label}
            {viewCount[v.id] ? <span className="c">{viewCount[v.id]}</span> : null}
            {v.id === 'history' && lib?.unmatched?.length > 0 && <span className="fix-dot" title={`${lib.unmatched.length} titles to fix`} />}
          </button>
        ))}
      </div>

      {error && <div className="notice err" style={{ margin: '16px 0' }}>{error} <button className="link" onClick={() => setError('')}>Dismiss</button></div>}

      {view === 'foryou' && (
        <section>
          <div className="dash-head">
            <div>
              <div className="eyebrow">// {engineLabel}</div>
              <h1>What to watch <span className="grad">next</span></h1>
            </div>
            <div className="head-actions">
              <button className="btn" onClick={() => surprise(null)} disabled={!visible.length}>🎲 Surprise me</button>
              <button className="btn" onClick={() => loadRecs(true)} disabled={recsLoading}>{recsLoading ? 'Thinking…' : '↻ Refresh'}</button>
            </div>
          </div>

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
              {connect}
            </div>
          )}

          {lib?.continue?.length > 0 && <ContinueRow items={lib.continue} />}

          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Filter by type">
              {KINDS.map((k) => (
                <button key={k.id} role="tab" aria-selected={kind === k.id} className={`tab ${kind === k.id ? 'on' : ''}`} onClick={() => setKind(k.id)}>
                  {k.label}<span className="c">{counts[k.id] ?? 0}</span>
                </button>
              ))}
            </div>
            <div className="toolbar-right">
              <button className={`btn btn-sm mine-toggle ${onlyMine ? 'on' : ''}`} aria-pressed={onlyMine}
                title={services.length ? 'Only picks you can stream on your services' : 'Pick your services in Settings first'}
                onClick={() => (services.length ? setOnlyMine((m) => !m) : go('settings'))}>
                {onlyMine ? '✓ ' : ''}On my services{services.length ? ` · ${services.length}` : ''}
              </button>
              <label className="region muted small" title="Country for streaming info">
                ▶ in
                <select value={region} onChange={(e) => changeRegion(e.target.value)} aria-label="Country for streaming info">
                  {[...new Set([region, ...REGIONS])].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              {recs?.generated_at && <span className="muted mono small hide-sm">updated {ago(recs.generated_at)}</span>}
            </div>
          </div>

          <div className="grid">
            {!recs && recsLoading && Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" />)}
            {shown.map((p) => {
              const a = availFor(p.item_key);
              return (
                <PickCard key={p.item_key} pick={p} signal={signals[p.item_key]} saved={savedKeys.has(p.item_key)}
                  region={region} call={call} offers={includedOffers(a?.offers)} mine={servicesFor(a?.offers, services)}
                  onFeedback={feedback} onSave={save} />
              );
            })}
          </div>
          {recs && !shown.length && (
            <div className="glass empty">
              {onlyMine && noLiveAvail ? 'Streaming info is live once you sign in, so this filter is empty in the demo.'
                : onlyMine && availPending ? 'Checking where these stream…'
                  : onlyMine ? 'None of these picks stream on your services right now. Turn the filter off or refresh for new picks.'
                    : `Nothing here yet. Add or watch some ${kind === 'all' ? 'titles' : kind}, then refresh.`}
            </div>
          )}
        </section>
      )}

      {view === 'list' && (
        <section>
          <h2 className="section-title first">Your list <span className="mono">{lib?.watchlist?.length ?? 0} saved for later</span></h2>
          {lib && !lib.watchlist.length && <div className="glass empty">Nothing saved yet. Tap ☆ on a pick to keep it here.</div>}
          <div className="trail">
            {lib?.watchlist.map((w) => {
              const a = availFor(w.item_key);
              const mine = servicesFor(a?.offers, services);
              return (
                <div key={w.item_key} className="trail-wrap">
                  <Row item={w.item} sub={<>{w.item.kind}{w.item.year ? ` · ${w.item.year}` : ''} · saved {ago(w.added_at)}{mine.length > 0 && <span className="on-mine"> · on your {mine[0].name}</span>}</>}>
                    <Availability offers={includedOffers(a?.offers, 2)} mine={mine.length > 0} />
                    <button className={`btn btn-ghost btn-sm ${whereKey === w.item_key ? 'on' : ''}`} title="Where to watch" aria-label="Where to watch"
                      onClick={() => setWhereKey((k) => (k === w.item_key ? null : w.item_key))}>▶</button>
                    <button className="btn btn-ghost btn-sm" title="Remove from your list" aria-label="Remove from your list" onClick={() => save(w.item, false)}>✕</button>
                  </Row>
                  {whereKey === w.item_key && <WhereToWatch item={w.item} region={region} call={call} onClose={() => setWhereKey(null)} />}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === 'history' && (
        <section>
          {lib?.unmatched?.length > 0 && (
            <>
              <h2 className="section-title first">Couldn't match <span className="mono">fix them so they count</span></h2>
              <div className="trail">
                {lib.unmatched.map((u) => (
                  <div key={u.platform + u.title} className="glass trail-item">
                    <div className="info">
                      <div className="t" title={u.title}>{u.title}</div>
                      <div className="s">{platformName(u.platform)} · {fmtMinutes(u.seconds)}</div>
                    </div>
                    <button className="btn btn-sm" onClick={() => setDialog({ type: 'fix', raw: u })}>Fix</button>
                    <button className="btn btn-ghost btn-sm" title="Not a movie or show. Skip it from now on." onClick={() => ignoreTitle(u)}>Ignore</button>
                  </div>
                ))}
              </div>
            </>
          )}
          <h2 className={`section-title ${lib?.unmatched?.length ? '' : 'first'}`}>Your watch trail <span className="mono">{lib?.library.length ?? 0} titles</span></h2>
          {lib && lib.library.length === 0 && <div className="glass empty">Nothing yet. Add a few titles or connect the extension and press play.</div>}
          <div className="trail">
            {lib?.library.map((l) => {
              const manual = !l.total_seconds && l.platforms.includes('manual');
              const platforms = l.platforms.filter((p) => p !== 'manual').map(platformName);
              const sub = manual
                ? `added by you · ${ago(l.last_watched)}`
                : `${fmtMinutes(l.total_seconds)} · ${platforms.join(', ')} · ${ago(l.last_watched)}`;
              return (
                <Row key={l.item_key} item={l.item} sub={<>{sub}{signals[l.item_key] === 1 && <span className="heart"> · ❤</span>}</>}>
                  <button className="btn btn-ghost btn-sm" title="Remove from history" aria-label={`Remove ${l.item.title} from history`} onClick={() => removeItem(l.item_key)}>✕</button>
                </Row>
              );
            })}
          </div>
        </section>
      )}

      {view === 'insights' && (
        <section>
          <h2 className="section-title first">Insights <span className="mono">your watching, in numbers</span></h2>
          <Insights data={insights} error={insightsError} demo={demo} onRetry={loadInsights} />
        </section>
      )}

      {view === 'settings' && (
        <section>
          <h2 className="section-title first">Settings</h2>
          <Settings services={services} onServices={changeServices} region={region} onRegion={changeRegion}
            demo={demo} call={call} onDeleted={accountDeleted} connect={connect} />
        </section>
      )}

      {dialog && <AddDialog mode={dialog} call={call} onClose={closeDialog} onAdd={addTitle} onFix={fixTitle} added={added} have={historyKeys} />}
      {spot && (
        <Spotlight pick={spot} count={(shown.length || visible.length)} saved={savedKeys.has(spot.item_key)} region={region} call={call}
          onSave={save} onNext={() => surprise(spot)} onClose={() => setSpot(null)} />
      )}

      <footer>
        Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB).
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
