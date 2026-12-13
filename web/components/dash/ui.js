'use client';
import { useState } from 'react';

export const fmtMinutes = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.max(1, Math.round(s / 60))}m`);
export const fmtDuration = (s) => {
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
};
export const fmtHours = (s) => {
  const h = s / 3600;
  return h >= 100 ? String(Math.round(h)) : h >= 10 ? h.toFixed(0) : h.toFixed(1).replace(/\.0$/, '');
};
export const ago = (d) => {
  const m = (Date.now() - new Date(d)) / 60000;
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
export const initials = (t = '') => t.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const safeHref = (u) => (/^https:\/\//i.test(u || '') ? u : null);

export function Poster({ item, small, badge }) {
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
      {badge}
    </div>
  );
}

export function Row({ item, sub, children }) {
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

// Logos of the services that include a title (no renting/buying), from the batch lookup.
export function Availability({ offers, mine }) {
  if (!offers?.length) return null;
  return (
    <div className="avail" aria-label={`Streaming on ${offers.map((o) => o.name).join(', ')}`}>
      {offers.map((o) => (
        <span key={o.name} className={`avail-logo ${mine ? 'mine' : ''}`} title={`${o.name} · ${o.type}`}>
          {o.logo ? <img src={o.logo} alt="" /> : initials(o.name)}
        </span>
      ))}
    </div>
  );
}
