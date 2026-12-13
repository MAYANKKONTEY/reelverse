'use client';
import { useEffect, useState } from 'react';
import { initials, safeHref } from './ui';

const providerCache = new Map();

export default function WhereToWatch({ item, region, call, onClose }) {
  const cacheKey = `${item.item_key}|${region}`;
  const [data, setData] = useState(providerCache.get(cacheKey) || null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (providerCache.has(cacheKey)) { setData(providerCache.get(cacheKey)); return undefined; }
    let live = true;
    setData(null);
    setError('');
    call(`/api/providers?item_key=${encodeURIComponent(item.item_key)}&region=${region}`)
      .then((d) => { providerCache.set(cacheKey, d); if (live) setData(d); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [cacheKey, item.item_key, region, call]);

  return (
    <div className="where">
      <div className="where-head">
        <span>Where to watch{data?.region ? ` · ${data.region}` : ''}</span>
        {onClose && <button className="x" onClick={onClose} aria-label="Close">✕</button>}
      </div>
      {error && <div className="muted">{error}</div>}
      {!data && !error && <div className="muted">Looking…</div>}
      {data?.demo && <div className="muted">Live streaming info (from JustWatch) shows up once you sign in.</div>}
      {data && !data.demo && !data.offers.length && (
        <div className="muted">{data.source === 'mal' ? 'No official streams listed on MyAnimeList.' : `Not streaming in ${data.region} right now.`}</div>
      )}
      {data?.offers?.length > 0 && (
        <ul>
          {data.offers.map((o) => (
            <li key={o.name + o.type}>
              {o.logo ? <img src={o.logo} alt="" /> : <span className="plogo">{initials(o.name)}</span>}
              {safeHref(o.url) ? <a href={o.url} target="_blank" rel="noreferrer">{o.name}</a> : <span>{o.name}</span>}
              <span className="ptype">{o.type}</span>
            </li>
          ))}
        </ul>
      )}
      {safeHref(data?.link) && <a className="where-more" href={data.link} target="_blank" rel="noreferrer">All options ↗</a>}
    </div>
  );
}
