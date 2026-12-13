'use client';
import { useState } from 'react';
import { Row, Stars, Availability, ago } from './ui';
import WhereToWatch from './WhereToWatch';

const TABS = [
  { id: 'want', label: 'Want to watch' },
  { id: 'priority', label: 'Priority' },
  { id: 'completed', label: 'Completed' },
  { id: 'dropped', label: 'Dropped' },
];

export default function Watchlist({ lib, region, call, offersFor, mineFor, onSave, onPriority, onStatus, onRate, onOpen }) {
  const [tab, setTab] = useState('want');
  const [whereKey, setWhereKey] = useState(null);
  const list = [...(lib?.watchlist || [])].sort((a, b) => Number(b.priority) - Number(a.priority));
  const lists = {
    want: list,
    priority: list.filter((w) => w.priority),
    completed: (lib?.library || []).filter((l) => l.status === 'completed'),
    dropped: (lib?.library || []).filter((l) => l.status === 'dropped'),
  };
  const rows = lists[tab];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Watchlist</div>
          <h1>Your list</h1>
          <p>Saving a title is a light “I'm interested” signal. Star the ones you want first; mark them watched when you're done and they move to Completed.</p>
        </div>
      </div>
      <div className="toolbar">
        <div className="pills" role="tablist" aria-label="Watchlist sections">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`pill ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              {t.label} <span className="px">{lists[t.id].length}</span>
            </button>
          ))}
        </div>
      </div>

      {lib && !rows.length && (
        <div className="glass empty">
          {tab === 'want' ? 'Nothing saved yet. Tap ☆ on any pick to keep it here.'
            : tab === 'priority' ? 'Star a saved title to mark it as one you want to watch first.'
              : tab === 'completed' ? 'Titles you mark Completed (here or in History) show up here.'
                : 'Titles you stop watching and mark Dropped show up here. They push your picks away from similar titles.'}
        </div>
      )}

      <div className="trail">
        {(tab === 'want' || tab === 'priority') && rows.map((w) => {
          const mine = mineFor(w.item_key);
          return (
            <div key={w.item_key} className="trail-wrap">
              <Row item={w.item} onOpen={() => onOpen(w.item)} sub={<>
                <span className={`chip ${w.item.kind}`}>{w.item.kind}</span>
                {w.priority && <span className="prio" title="Priority">★ priority</span>}
                <span>{w.item.year ? `${w.item.year} · ` : ''}saved {ago(w.added_at)}</span>
                {mine.length > 0 && <span className="on-mine">on your {mine[0].name}</span>}
              </>}>
                <Availability offers={offersFor(w.item_key, 2)} mine={mine.length > 0} />
                <button className={`btn btn-ghost btn-sm ${w.priority ? 'on' : ''}`} aria-pressed={Boolean(w.priority)} title={w.priority ? 'Remove priority' : 'Watch this first'} onClick={() => onPriority(w, !w.priority)}>{w.priority ? '★' : '☆'} Priority</button>
                <button className={`btn btn-ghost btn-sm ${whereKey === w.item_key ? 'on' : ''}`} aria-expanded={whereKey === w.item_key} onClick={() => setWhereKey((k) => (k === w.item_key ? null : w.item_key))}>▶ Where</button>
                <button className="btn btn-sm" title="Mark as watched" onClick={() => onStatus({ item_key: w.item_key, item: w.item }, 'completed')}>✓ Watched</button>
                <button className="btn btn-ghost btn-sm" title="Remove from your list" aria-label={`Remove ${w.item.title} from your list`} onClick={() => onSave(w.item, false)}>✕</button>
              </Row>
              {whereKey === w.item_key && <WhereToWatch item={w.item} region={region} call={call} onClose={() => setWhereKey(null)} />}
            </div>
          );
        })}
        {(tab === 'completed' || tab === 'dropped') && rows.map((l) => (
          <Row key={l.item_key} item={l.item} sub={<><span className={`chip ${l.item.kind}`}>{l.item.kind}</span><span>{l.item.year || ''} · updated {ago(l.updated_at || l.last_watched)}</span></>}>
            <Stars value={l.rating} onChange={(r) => onRate(l, r)} label={`Rate ${l.item.title}`} />
            <select className="status-select" value={l.status} onChange={(e) => onStatus(l, e.target.value || null)} aria-label={`Status of ${l.item.title}`}>
              <option value="">Auto</option>
              <option value="watching">Watching</option>
              <option value="completed">Completed</option>
              <option value="dropped">Dropped</option>
            </select>
          </Row>
        ))}
      </div>
      <p className="muted small gap-top">Custom collections aren't supported yet; use Priority to rank what's next.</p>
    </>
  );
}
