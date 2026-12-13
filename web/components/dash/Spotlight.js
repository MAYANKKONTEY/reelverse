'use client';
import { useEffect } from 'react';
import { Poster, safeHref } from './ui';
import WhereToWatch from './WhereToWatch';

// "Surprise me": one pick, big, with the reason front and center.
export default function Spotlight({ pick, count, saved, region, call, onSave, onNext, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); onNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onNext]);

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal spotlight" role="dialog" aria-modal="true" aria-label={`Tonight: ${pick.title}`}>
        <Poster item={pick} />
        <div className="spot-body">
          <div className="eyebrow">// tonight, try</div>
          <h2>{pick.title}</h2>
          <div className="card-meta">{[pick.year, pick.genres?.slice(0, 3).join(' · ')].filter(Boolean).join(' — ')}</div>
          <p className="spot-reason">{pick.reason}</p>
          {pick.overview && <p className="muted small spot-overview">{pick.overview}</p>}
          <WhereToWatch key={pick.item_key} item={pick} region={region} call={call} />
          <div className="spot-actions">
            <button className={`btn ${saved ? 'saved' : ''}`} onClick={() => onSave(pick, !saved)}>{saved ? '★ Saved' : '☆ Save for later'}</button>
            {count > 1 && <button className="btn" onClick={onNext}>🎲 Another one</button>}
            {safeHref(pick.url) && <a className="btn btn-ghost" href={pick.url} target="_blank" rel="noreferrer">Details ↗</a>}
            <button className="btn btn-ghost" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
