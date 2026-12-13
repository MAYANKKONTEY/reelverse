'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { servicesFor, includedOffers } from '@/lib/services';
import AddDialog from '@/components/dash/AddDialog';
import ConnectPanel from '@/components/dash/ConnectPanel';
import Detail from '@/components/dash/Detail';
import Home from '@/components/dash/Home';
import Discover from '@/components/dash/Discover';
import Taste from '@/components/dash/Taste';
import History from '@/components/dash/History';
import Watchlist from '@/components/dash/Watchlist';
import Ai from '@/components/dash/Ai';
import Settings from '@/components/dash/Settings';

const VIEWS = [
  { id: 'home', label: 'Home', n: '01' },
  { id: 'discover', label: 'Discover', n: '02' },
  { id: 'taste', label: 'My taste', n: '03' },
  { id: 'history', label: 'History', n: '04' },
  { id: 'watchlist', label: 'Watchlist', n: '05' },
  { id: 'ai', label: 'AI', n: '06' },
  { id: 'settings', label: 'Settings', n: '07' },
];
// Links from older versions keep working.
const ALIASES = { foryou: 'home', insights: 'taste', list: 'watchlist' };

function guessRegion() {
  for (const l of navigator.languages || [navigator.language || '']) {
    const r = l.split('-')[1]?.toUpperCase();
    if (r && /^[A-Z]{2}$/.test(r)) return r;
  }
  return 'US';
}
const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

export default function Dashboard({ call, user, demo = false, onSignOut }) {
  const [view, setView] = useState('home');
  const [lib, setLib] = useState(null);
  const [recs, setRecs] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [prefs, setPrefs] = useState(null);
  const [error, setError] = useState('');
  const [signals, setSignals] = useState({});
  const [hidden, setHidden] = useState(new Set());
  const [tokenInfo, setTokenInfo] = useState(null);
  const [token, setToken] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'add' } | { type: 'fix', raw }
  const [added, setAdded] = useState({});
  const [avail, setAvail] = useState({}); // `${region}|${item_key}` -> providers | null
  const [noLiveAvail, setNoLiveAvail] = useState(false);
  const [taste, setTaste] = useState(null);
  const [tasteError, setTasteError] = useState('');
  const [detail, setDetail] = useState(null); // { pick, surprise }
  const pending = useRef(new Set());
  const tasteStale = useRef(true);
  const recsStale = useRef(false);

  /* view routing via the URL hash, so back/forward and links work */
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      const v = ALIASES[h] || h;
      setView(VIEWS.some((x) => x.id === v) ? v : 'home');
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const go = useCallback((v) => {
    window.history.pushState(null, '', v === 'home' ? window.location.pathname : `#${v}`);
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);

  const loadRecs = useCallback(async (refresh = false) => {
    setRecsLoading(true);
    setError('');
    try {
      const r = await call(`/api/recommend${refresh ? '?refresh=1' : ''}`);
      setRecs(r);
      setHidden(new Set());
      if (r.availability) {
        setAvail((a) => {
          const n = { ...a };
          for (const [k, v] of Object.entries(r.availability)) n[`${r.region}|${k}`] = v;
          return n;
        });
      }
    } catch (e) { setError(e.message); }
    setRecsLoading(false);
  }, [call]);

  const loadLibrary = useCallback(async () => {
    try {
      const data = await call('/api/library');
      setLib(data);
      setSignals(Object.fromEntries(data.feedback.map((f) => [f.item_key, f.signal])));
      tasteStale.current = true;
    } catch (e) { setError(e.message); }
  }, [call]);

  /* Settings live on the account. Older versions kept region/services in this browser: move them once. */
  const loadPrefs = useCallback(async () => {
    try {
      let p = await call('/api/prefs');
      if (!p.saved && !demo) {
        let services = [];
        try { services = JSON.parse(localStorage.getItem('kc_services')) || []; } catch { /* ignore */ }
        const region = localStorage.getItem('kc_region') || guessRegion();
        p = await call('/api/prefs', { method: 'PUT', body: { region, services } });
        localStorage.removeItem('kc_region');
        localStorage.removeItem('kc_services');
      }
      setPrefs(p);
    } catch (e) {
      setError(e.message);
      setPrefs({ languages: [], services: [], region: 'US', exploration: 30, ai_provider: 'auto' });
    }
  }, [call, demo]);

  useEffect(() => {
    loadLibrary();
    call('/api/token').then(setTokenInfo).catch(() => {});
    loadPrefs().then(() => loadRecs());
  }, [call, loadLibrary, loadPrefs, loadRecs]);

  const savePrefs = useCallback(async (patch) => {
    try {
      const p = await call('/api/prefs', { method: 'PUT', body: patch });
      setPrefs(p);
      recsStale.current = true;
      return true;
    } catch (e) { setError(e.message); return false; }
  }, [call]);

  /* Coming back to Home after changing settings or AI: fresh picks. */
  useEffect(() => {
    if (view === 'home' && recsStale.current) { recsStale.current = false; loadRecs(); }
  }, [view, loadRecs]);

  const loadTaste = useCallback(async () => {
    tasteStale.current = false;
    setTasteError('');
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      setTaste(await call(`/api/taste?tz=${encodeURIComponent(tz)}`));
    } catch (e) { setTasteError(e.message); }
  }, [call]);
  useEffect(() => {
    if (view === 'taste' && lib && tasteStale.current) loadTaste();
  }, [view, lib, loadTaste]);

  /* streaming availability for picks and saved titles, in one batch per region */
  const region = prefs?.region || 'US';
  useEffect(() => {
    if (noLiveAvail || !prefs) return;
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
  }, [recs, lib, region, avail, call, noLiveAvail, prefs]);

  const services = useMemo(() => prefs?.services || [], [prefs]);
  const availFor = useCallback((key) => avail[`${region}|${key}`], [avail, region]);
  const offersFor = useCallback((key, n) => includedOffers(availFor(key)?.offers, n), [availFor]);
  const mineFor = useCallback((key) => servicesFor(availFor(key)?.offers, services), [availFor, services]);

  /* "/" opens search */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !dialog && !detail && !typing(document.activeElement)) { e.preventDefault(); setDialog({ type: 'add' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, detail]);

  const post = useCallback(async (body) => {
    try { return await call('/api/library', { method: 'POST', body }); }
    catch (e) { setError(e.message); return null; }
  }, [call]);

  const feedback = useCallback(async (pick, signal) => {
    setSignals((s) => ({ ...s, [pick.item_key]: signal }));
    if (signal === -1) {
      setHidden((h) => new Set(h).add(pick.item_key));
      setDetail((d) => (d?.pick.item_key === pick.item_key ? null : d));
    }
    if (signal !== 0) recsStale.current = true;
    await post({ action: 'feedback', item_key: pick.item_key, signal });
  }, [post]);

  const save = useCallback(async (pick, on) => {
    setLib((l) => ({
      ...l,
      watchlist: on
        ? [{ item_key: pick.item_key, added_at: new Date().toISOString(), priority: false, item: pick }, ...l.watchlist.filter((w) => w.item_key !== pick.item_key)]
        : l.watchlist.filter((w) => w.item_key !== pick.item_key),
    }));
    await post({ action: on ? 'save' : 'unsave', item_key: pick.item_key });
  }, [post]);

  async function setPriority(w, priority) {
    setLib((l) => ({ ...l, watchlist: l.watchlist.map((x) => (x.item_key === w.item_key ? { ...x, priority } : x)) }));
    await post({ action: 'priority', item_key: w.item_key, priority });
  }

  /* status / rating: optimistic, then reload so new rows (and the watchlist move) show up */
  async function setStatus(row, status) {
    setLib((l) => ({ ...l, library: l.library.map((x) => (x.item_key === row.item_key ? { ...x, status } : x)), watchlist: status ? l.watchlist.filter((w) => w.item_key !== row.item_key) : l.watchlist }));
    recsStale.current = true;
    if (await post({ action: 'status', item_key: row.item_key, status })) await loadLibrary();
  }
  async function rate(row, rating) {
    setLib((l) => ({ ...l, library: l.library.map((x) => (x.item_key === row.item_key ? { ...x, rating } : x)) }));
    recsStale.current = true;
    tasteStale.current = true;
    await post({ action: 'rate', item_key: row.item_key, rating });
  }
  async function watched(pick) {
    setDetail(null);
    setHidden((h) => new Set(h).add(pick.item_key));
    await setStatus({ item_key: pick.item_key, item: pick }, 'completed');
  }

  async function removeItem(itemKey) {
    setLib((l) => ({ ...l, library: l.library.filter((x) => x.item_key !== itemKey), continue: (l.continue || []).filter((c) => c.item_key !== itemKey) }));
    tasteStale.current = true;
    recsStale.current = true;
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

  const surprise = useCallback((current) => {
    const pool = visible.filter((p) => p.confidence !== 'low');
    const from = (pool.length > 1 ? pool : visible).filter((p) => p.item_key !== current?.item_key);
    if (from.length) setDetail({ pick: from[Math.floor(Math.random() * from.length)], surprise: true });
  }, [visible]);
  const open = useCallback((pick) => setDetail({ pick, surprise: false }), []);
  const openAdd = useCallback(() => setDialog({ type: 'add' }), []);

  const connect = <ConnectPanel tokenInfo={tokenInfo} token={token} onGenerate={generateToken} demo={demo} />;
  const counts = { history: lib?.library?.length, watchlist: lib?.watchlist?.length };
  const shared = { signals, savedKeys, hidden, offersFor, mineFor, onOpen: open, onFeedback: feedback, onSave: save };

  return (
    <main className="wrap">
      {demo && (
        <div className="demo-bar">
          <b>Demo</b> with a sample viewer and real titles, ranked by the real engine. Nothing you do here is saved. <a href="/">Sign in to use your own history →</a>
        </div>
      )}
      <nav className="nav">
        <Logo href={demo ? '/' : '/dashboard'} />
        <div className="nav-right">
          {user?.email && <span className="muted mono small hide-sm">{user.email}</span>}
          <button className="btn btn-sm" onClick={openAdd} title="Add titles (press /)">＋ Add titles</button>
          {onSignOut && <button className="btn btn-ghost btn-sm" onClick={onSignOut}>Sign out</button>}
        </div>
      </nav>

      <div className="views" role="tablist" aria-label="Dashboard sections">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={`view-tab ${view === v.id ? 'on' : ''}`} onClick={() => go(v.id)}>
            <span className="px">{v.n}</span>{v.label}
            {counts[v.id] ? <span className="c">{counts[v.id]}</span> : null}
            {v.id === 'history' && lib?.unmatched?.length > 0 && <span className="fix-dot" title={`${lib.unmatched.length} titles to fix`} />}
          </button>
        ))}
      </div>

      {error && <div className="notice err gap-top">{error} <button className="link" onClick={() => setError('')}>Dismiss</button></div>}

      {view === 'home' && (
        <Home recs={recs} recsLoading={recsLoading} lib={lib} services={services} availFor={availFor} {...shared}
          onSurprise={() => surprise(null)} onRefresh={() => loadRecs(true)} onAdd={openAdd} connect={connect} go={go} />
      )}
      {view === 'discover' && <Discover call={call} {...shared} />}
      {view === 'taste' && <Taste data={taste} error={tasteError} onRetry={loadTaste} lib={lib} demo={demo} go={go} onAdd={openAdd} />}
      {view === 'history' && (
        <History lib={lib} signals={signals} onFix={(raw) => setDialog({ type: 'fix', raw })} onIgnore={ignoreTitle}
          onRemove={removeItem} onStatus={setStatus} onRate={rate} onAdd={openAdd} />
      )}
      {view === 'watchlist' && (
        <Watchlist lib={lib} region={region} call={call} offersFor={offersFor} mineFor={mineFor} onSave={save}
          onPriority={setPriority} onStatus={setStatus} onRate={rate} onOpen={open} />
      )}
      {view === 'ai' && <Ai call={call} demo={demo} recs={recs} onChanged={() => { recsStale.current = true; }} />}
      {view === 'settings' && <Settings prefs={prefs} onPrefs={savePrefs} demo={demo} call={call} onDeleted={accountDeleted} connect={connect} />}

      {dialog && <AddDialog mode={dialog} call={call} onClose={closeDialog} onAdd={addTitle} onFix={fixTitle} added={added} have={historyKeys} />}
      {detail && (
        <Detail pick={detail.pick} saved={savedKeys.has(detail.pick.item_key)} signal={signals[detail.pick.item_key]} region={region} call={call}
          onSave={save} onFeedback={feedback} onWatched={historyKeys.has(detail.pick.item_key) ? null : watched}
          onNext={detail.surprise && visible.length > 1 ? () => surprise(detail.pick) : null} onClose={() => setDetail(null)} />
      )}

      <footer>
        Metadata from TMDB and MyAnimeList (via Jikan). Streaming availability from JustWatch (via TMDB), per country; we only show a service when it's listed there.
        <br />This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
