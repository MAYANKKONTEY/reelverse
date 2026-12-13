'use client';
import { useEffect, useState } from 'react';
import { Poster, Match, Confidence, metaLine, fmtRuntime, safeHref } from './ui';
import WhereToWatch from './WhereToWatch';

// A title, big: why it was picked, what we expect you'd rate it, where it streams.
// Also the "Surprise me" view (onNext shuffles to another pick).
export default function Detail({ pick, saved, signal, region, call, onSave, onFeedback, onWatched, onNext, onClose }) {
  const [bdBroken, setBdBroken] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (onNext && e.key === 'ArrowRight') { e.preventDefault(); onNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onNext]);
  useEffect(() => setBdBroken(false), [pick.item_key]);

  const reasons = pick.reasons?.length ? pick.reasons : pick.reason ? [pick.reason] : [];
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal detail" role="dialog" aria-modal="true" aria-label={pick.title}>
        <div className="detail-top">
          {pick.backdrop && !bdBroken ? <img className="bd" src={pick.backdrop} alt="" onError={() => setBdBroken(true)} /> : <div className="bd-ph" />}
          <button className="btn btn-icon x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="detail-body">
          <Poster item={pick} />
          <div className="detail-info">
            {onNext && <div className="eyebrow">Tonight, try</div>}
            <h2>{pick.title}</h2>
            <div className="hero-meta">
              <Match value={pick.match} big />
              <Confidence level={pick.confidence} />
              {pick.ai && <span className="tag" title="Refined by your connected AI">AI</span>}
            </div>
            <div className="card-meta">{[metaLine(pick, { genres: 3 }), fmtRuntime(pick.runtime)].filter(Boolean).join(' · ')}</div>
            {reasons.length > 0 && <ul className="why">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            {pick.predicted && <div className="predicted">We expect you'd rate it about <b>{pick.predicted} / 5</b>, from your ratings of similar titles.</div>}
            {pick.overview && <p className="overview">{pick.overview}</p>}
            <WhereToWatch key={`${pick.item_key}|${region}`} item={pick} region={region} call={call} />
            <div className="detail-actions">
              <button className={`btn ${saved ? 'on' : 'btn-primary'}`} onClick={() => onSave(pick, !saved)}>{saved ? '★ On your watchlist' : '☆ Add to watchlist'}</button>
              {onWatched && <button className="btn" onClick={() => onWatched(pick)} title="Mark as watched (completed)">✓ Watched it</button>}
              <button className={`btn ${signal === 1 ? 'on' : ''}`} aria-pressed={signal === 1} onClick={() => onFeedback(pick, signal === 1 ? 0 : 1)}>👍 More like this</button>
              <button className="btn" onClick={() => onFeedback(pick, -1)}>👎 Not for me</button>
              {onNext && <button className="btn" onClick={onNext}>🎲 Another one</button>}
              {safeHref(pick.url) && <a className="btn btn-ghost" href={pick.url} target="_blank" rel="noreferrer">Details ↗</a>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
