'use client';
import { useMemo, useState } from 'react';
import { platformName } from '@/lib/platforms';
import { Row, Stars, ago, fmtMinutes } from './ui';

const KINDS = [['all', 'All'], ['movie', 'Movies'], ['series', 'Series'], ['anime', 'Anime']];
const SHOW = [['all', 'Any status'], ['watching', 'Watching'], ['completed', 'Completed'], ['dropped', 'Dropped'], ['rated', 'Rated'], ['unrated', 'Not rated']];

export default function History({ lib, signals, onFix, onIgnore, onRemove, onStatus, onRate, onAdd }) {
  const [kind, setKind] = useState('all');
  const [show, setShow] = useState('all');
  const rows = useMemo(() => (lib?.library || []).filter((l) => (kind === 'all' || l.item.kind === kind) && (
    show === 'all' || (show === 'rated' ? l.rating : show === 'unrated' ? !l.rating : l.status === show))), [lib, kind, show]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Watch history</div>
          <h1>Everything you've watched</h1>
          <p>Ratings and status teach your profile the most: 4–5 stars and Completed pull picks towards a title, Dropped and 1–2 stars push away from it.</p>
        </div>
        <div className="head-actions"><button className="btn" onClick={onAdd}>＋ Add titles</button></div>
      </div>

      {lib?.unmatched?.length > 0 && (
        <section className="sec">
          <div className="sec-head"><div><h2>Couldn't match</h2><div className="sub">Fix these so they count towards your taste</div></div></div>
          <div className="trail">
            {lib.unmatched.map((u) => (
              <div key={u.platform + u.title} className="glass trail-item">
                <div className="info">
                  <div className="t" title={u.title}>{u.title}</div>
                  <div className="s">{platformName(u.platform)} · {fmtMinutes(u.seconds)}</div>
                </div>
                <div className="tools">
                  <button className="btn btn-sm" onClick={() => onFix(u)}>Fix</button>
                  <button className="btn btn-ghost btn-sm" title="Not a movie or show. Skip it from now on." onClick={() => onIgnore(u)}>Ignore</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="sec">
        <div className="toolbar">
          <div className="pills" role="group" aria-label="Filter by type">
            {KINDS.map(([id, label]) => <button key={id} className={`pill ${kind === id ? 'on' : ''}`} aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}
          </div>
          <select className="select" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Filter by status">
            {SHOW.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        {lib && lib.library.length === 0 && <div className="glass empty">Nothing yet. Add a few titles or connect the extension and press play.</div>}
        {lib && lib.library.length > 0 && !rows.length && <div className="glass empty">Nothing matches these filters.</div>}
        <div className="trail">
          {rows.map((l) => {
            const manual = !l.total_seconds && l.platforms.includes('manual');
            const platforms = l.platforms.filter((p) => p !== 'manual').map(platformName);
            return (
              <Row key={l.item_key} item={l.item} sub={<>
                <span className={`chip ${l.item.kind}`}>{l.item.kind}</span>
                {l.status && <span className={`status ${l.status}`}>{l.status}</span>}
                <span>{manual ? 'added by you' : `${fmtMinutes(l.total_seconds)} on ${platforms.join(', ')}`} · {ago(l.last_watched)}</span>
                {signals[l.item_key] === 1 && <span className="heart" title="You liked this">❤</span>}
              </>}>
                <Stars value={l.rating} onChange={(r) => onRate(l, r)} label={`Rate ${l.item.title}`} />
                <select className="status-select" value={l.status || ''} onChange={(e) => onStatus(l, e.target.value || null)} aria-label={`Status of ${l.item.title}`}>
                  <option value="">Auto</option>
                  <option value="watching">Watching</option>
                  <option value="completed">Completed</option>
                  <option value="dropped">Dropped</option>
                </select>
                <button className="btn btn-ghost btn-sm" title="Remove from history" aria-label={`Remove ${l.item.title} from history`} onClick={() => onRemove(l.item_key)}>✕</button>
              </Row>
            );
          })}
        </div>
      </section>
    </>
  );
}
