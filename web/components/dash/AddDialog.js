'use client';
import { useEffect, useRef, useState } from 'react';
import { cleanTitle } from '@/lib/normalize';
import { Poster } from './ui';

export default function AddDialog({ mode, call, onClose, onAdd, onFix, added, have }) {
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
