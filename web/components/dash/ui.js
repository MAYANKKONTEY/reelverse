'use client';
import { useState } from 'react';
import { languageName } from '@/lib/engine/vocab';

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
export const fmtRuntime = (min) => (min ? (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}m` : ''}`.trim() : `${min}m`) : null);
export const ago = (d) => {
  const m = (Date.now() - new Date(d)) / 60000;
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
export const initials = (t = '') => t.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const safeHref = (u) => (/^https:\/\//i.test(u || '') ? u : null);

/** "2019 · Sci-Fi · Mystery · German" */
export function metaLine(item, { genres = 2, language = true } = {}) {
  const lang = language && item.language && item.language !== 'en' ? languageName(item.language) : null;
  return [item.year, ...(item.genres || []).slice(0, genres), lang].filter(Boolean).join(' · ');
}

export function Poster({ item, small, badge, onOpen }) {
  const [broken, setBroken] = useState(false);
  if (small) {
    return item.poster && !broken
      ? <img className="mini" src={item.poster} alt="" loading="lazy" onError={() => setBroken(true)} />
      : <div className="mini ph">{initials(item.title)}</div>;
  }
  const body = (
    <>
      {item.poster && !broken
        ? <img src={item.poster} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <div className="ph">{initials(item.title)}</div>}
      <div className="top">
        <span className={`chip ${item.kind}`}>{item.kind}</span>
        {item.rating ? <span className="chip">★ {item.rating}</span> : null}
      </div>
      {badge}
    </>
  );
  return onOpen
    ? <div className="poster" role="button" tabIndex={0} aria-label={`Open ${item.title}`} onClick={onOpen} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}>{body}</div>
    : <div className="poster">{body}</div>;
}

// "MATCH 87": how well a title fits the taste profile (a relevance score, not a probability).
export function Match({ value, big }) {
  if (value == null) return null;
  const tone = value >= 75 ? '' : value >= 55 ? 'mid' : 'low';
  return <span className={`match ${tone}`} title="How well this fits your taste profile">{big ? 'MATCH ' : ''}<b>{value}</b></span>;
}

const CONF_LABEL = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };
export function Confidence({ level }) {
  if (!level) return null;
  return <span className={`conf ${level}`} title="How sure we are, from how much of your history backs this pick"><i><span /></i>{CONF_LABEL[level]}</span>;
}

export function Stars({ value, onChange, label }) {
  return (
    <span className="stars" role="radiogroup" aria-label={label || 'Your rating'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={value >= n ? 'on' : ''} onClick={() => onChange(value === n ? null : n)}>★</button>
      ))}
    </span>
  );
}

export function Row({ item, sub, children, onOpen }) {
  return (
    <div className="glass trail-item">
      <Poster item={item} small />
      <div className="info">
        <div className="t">{onOpen ? <button className="t-btn" onClick={onOpen}>{item.title}</button> : item.title}</div>
        <div className="s">{sub}</div>
      </div>
      {children && <div className="tools">{children}</div>}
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
