'use client';
import { Poster, Match, Availability, metaLine } from './ui';

// One recommendation: poster with its match score, why it was picked, quick actions.
export default function PickCard({ pick, signal, saved, offers, mine, onOpen, onFeedback, onSave }) {
  const ribbon = mine?.length ? <div className="ribbon">On your {mine.map((s) => s.name).join(' + ')}</div> : null;
  return (
    <article className="card">
      <Poster item={pick} onOpen={() => onOpen(pick)} badge={<>{ribbon}<Match value={pick.match} big /></>} />
      <div className="card-title">{pick.title}</div>
      <div className="card-meta">{metaLine(pick)}</div>
      {pick.reason && <div className="card-reason">{pick.reason}</div>}
      {!mine?.length && <Availability offers={offers} />}
      <div className="card-actions">
        <button className={`btn ${signal === 1 ? 'on' : ''}`} title="More like this" aria-label={`More like ${pick.title}`} aria-pressed={signal === 1} onClick={() => onFeedback(pick, signal === 1 ? 0 : 1)}>👍</button>
        <button className="btn" title="Not for me (hides it)" aria-label={`Not for me: ${pick.title}`} onClick={() => onFeedback(pick, -1)}>👎</button>
        <button className={`btn ${saved ? 'on' : ''}`} title={saved ? 'On your watchlist' : 'Add to watchlist'} aria-label={saved ? `Remove ${pick.title} from watchlist` : `Add ${pick.title} to watchlist`} aria-pressed={saved} onClick={() => onSave(pick, !saved)}>{saved ? '★' : '☆'}</button>
      </div>
    </article>
  );
}

export function Rail({ title, sub, picks, render }) {
  if (!picks.length) return null;
  return (
    <section className="sec">
      <div className="sec-head"><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div></div>
      <div className="ruler" aria-hidden="true" />
      <div className="rail">{picks.map(render)}</div>
    </section>
  );
}
