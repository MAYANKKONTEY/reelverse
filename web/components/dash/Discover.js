'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GENRES, MOODS, LANGUAGES, languageName } from '@/lib/engine/vocab';
import PickCard from './PickCard';

const KINDS = [['movie', 'Movies'], ['series', 'Series'], ['anime', 'Anime']];
const EXAMPLES = [
  'Korean thriller under 2 hours',
  'like Dark but lighter',
  'feel-good anime',
  'mind-bending sci-fi from the 2010s',
  'Hindi crime series',
  'something like Spirited Away',
];
const TOP_LANGS = ['en', 'hi', 'ja', 'ko', 'es', 'ta', 'te', 'ml', 'fr', 'de'];
const EMPTY = { kinds: [], genres: [], languages: [], moods: [] };

function Understood({ f, by }) {
  const bits = [
    ...f.kinds.map((k) => k),
    ...f.moods.map((m) => MOODS.find((x) => x.id === m)?.label || m),
    ...f.genres,
    ...f.exclude.map((g) => `not ${g}`),
    ...f.languages.map(languageName),
    ...f.similar.map((t) => `like ${t}`),
    ...f.themes,
    f.yearFrom && f.yearTo ? `${f.yearFrom}–${f.yearTo}` : f.yearFrom ? `from ${f.yearFrom}` : f.yearTo ? `until ${f.yearTo}` : null,
    f.maxRuntime ? `under ${f.maxRuntime} min` : null,
    f.minRating ? `rated ${f.minRating}+` : null,
  ].filter(Boolean);
  if (!bits.length) return null;
  return (
    <div className="understood">
      <span>{by === 'ai' ? 'Read by your AI as' : 'Understood as'}</span>
      {bits.map((b) => <span key={b} className="chip">{b}</span>)}
    </div>
  );
}

export default function Discover({ call, signals, savedKeys, offersFor, mineFor, onOpen, onFeedback, onSave, hidden }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(EMPTY);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const run = useCallback(async (text, filters) => {
    const params = new URLSearchParams();
    if (text.trim()) params.set('q', text.trim());
    for (const [k, v] of Object.entries(filters)) if (v.length) params.set(k, v.join(','));
    if (![...params.keys()].length) { setRes(null); return; }
    const id = ++seq.current;
    setBusy(true);
    setError('');
    try {
      const d = await call(`/api/discover?${params}`);
      if (id === seq.current) setRes(d);
    } catch (e) { if (id === seq.current) setError(e.message); }
    if (id === seq.current) setBusy(false);
  }, [call]);

  // Chips search right away; typed requests search on Enter.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    run(q, sel);
  }, [sel]);

  const toggle = (key, v) => setSel((s) => ({ ...s, [key]: s[key].includes(v) ? s[key].filter((x) => x !== v) : [...s[key], v] }));
  const ask = (text) => { setQ(text); run(text, sel); };
  const reset = () => { setQ(''); setSel(EMPTY); setRes(null); };
  const results = (res?.results || []).filter((p) => !hidden.has(p.item_key));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Discover</div>
          <h1>Ask for anything</h1>
          <p>Type it the way you'd say it, or tap filters. Results are ranked by your taste profile, so two people asking the same thing get different answers.</p>
        </div>
      </div>

      <form className="glass ask" onSubmit={(e) => { e.preventDefault(); run(q, sel); }}>
        <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Japanese mystery anime with a twist" aria-label="What do you feel like watching?" maxLength={300} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Searching…' : 'Find'}</button>
      </form>
      <div className="examples">
        {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}
      </div>

      <div className="glass filters">
        <div className="filter-row">
          <span className="px">Type</span>
          <div className="pills">{KINDS.map(([id, label]) => <button key={id} className={`pill ${sel.kinds.includes(id) ? 'on' : ''}`} aria-pressed={sel.kinds.includes(id)} onClick={() => toggle('kinds', id)}>{label}</button>)}</div>
        </div>
        <div className="filter-row">
          <span className="px">Mood</span>
          <div className="pills">{MOODS.map((m) => <button key={m.id} className={`pill ${sel.moods.includes(m.id) ? 'on' : ''}`} aria-pressed={sel.moods.includes(m.id)} onClick={() => toggle('moods', m.id)}>{m.label}</button>)}</div>
        </div>
        <div className="filter-row">
          <span className="px">Genre</span>
          <div className="pills">{GENRES.map((g) => <button key={g} className={`pill ${sel.genres.includes(g) ? 'on' : ''}`} aria-pressed={sel.genres.includes(g)} onClick={() => toggle('genres', g)}>{g}</button>)}</div>
        </div>
        <div className="filter-row">
          <span className="px">Language</span>
          <div className="pills">
            {TOP_LANGS.map((c) => <button key={c} className={`pill ${sel.languages.includes(c) ? 'on' : ''}`} aria-pressed={sel.languages.includes(c)} onClick={() => toggle('languages', c)}>{languageName(c)}</button>)}
            <select className="select" value="" aria-label="More languages" onChange={(e) => e.target.value && toggle('languages', e.target.value)}>
              <option value="">More…</option>
              {LANGUAGES.filter(([c]) => !TOP_LANGS.includes(c)).map(([c, n]) => <option key={c} value={c}>{sel.languages.includes(c) ? '✓ ' : ''}{n}</option>)}
            </select>
          </div>
        </div>
        {(q || Object.values(sel).some((v) => v.length)) && <div><button className="btn btn-ghost btn-sm" onClick={reset}>Clear all</button></div>}
      </div>

      {error && <div className="notice err gap-top">{error}</div>}
      {res?.filters && <Understood f={res.filters} by={res.parsed_by} />}
      {busy && !res && <div className="grid gap-top">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" />)}</div>}
      {res && (
        results.length ? (
          <div className="grid gap-top">
            {results.map((p) => (
              <PickCard key={p.item_key} pick={p} signal={signals[p.item_key]} saved={savedKeys.has(p.item_key)}
                offers={offersFor(p.item_key)} mine={mineFor(p.item_key)} onOpen={onOpen} onFeedback={onFeedback} onSave={onSave} />
            ))}
          </div>
        ) : !busy && <div className="glass empty spaced">Nothing matched all of that. Loosen a filter or try different words.</div>
      )}
    </>
  );
}
