'use client';
import { useMemo, useState } from 'react';
import { platformName } from '@/lib/platforms';
import { Poster, Match, Confidence, metaLine, fmtRuntime, ago, safeHref } from './ui';
import PickCard, { Rail } from './PickCard';

const KINDS = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
];

function engineLabel(recs) {
  if (!recs) return 'Loading your picks';
  if (recs.engine === 'starter') return 'Popular right now, until we learn your taste';
  if (recs.engine === 'hybrid+ai') return `Your taste engine, refined by ${recs.ai?.name || 'AI'}`;
  return 'Picked by your taste engine';
}

function Hero({ pick, saved, onOpen, onSave, onFeedback, onSurprise, recs }) {
  const [broken, setBroken] = useState(false);
  const reasons = (pick.reasons?.length ? pick.reasons : [pick.reason]).filter(Boolean).slice(0, 3);
  return (
    <section className="hero-pick" aria-label="Your next best watch">
      <div className="backdrop" aria-hidden="true">{pick.backdrop && !broken && <img src={pick.backdrop} alt="" onError={() => setBroken(true)} />}</div>
      <div>
        <div className="eyebrow">Next best watch · {engineLabel(recs)}</div>
        <h2>{pick.title}</h2>
        <div className="hero-meta">
          <Match value={pick.match} big />
          <Confidence level={pick.confidence} />
          <span className={`chip ${pick.kind}`}>{pick.kind}</span>
          <span>{[metaLine(pick, { genres: 3 }), fmtRuntime(pick.runtime)].filter(Boolean).join(' · ')}</span>
        </div>
        {reasons.length > 0 && <ul className="hero-reasons">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        {pick.predicted && <div className="predicted hero-predicted">Predicted rating <b>{pick.predicted} / 5</b></div>}
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={() => onOpen(pick)}>▶ Where to watch</button>
          <button className={`btn ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={() => onSave(pick, !saved)}>{saved ? '★ On your watchlist' : '☆ Watchlist'}</button>
          <button className="btn" onClick={() => onFeedback(pick, -1)}>👎 Not for me</button>
          <button className="btn btn-ghost" onClick={onSurprise}>🎲 Surprise me</button>
        </div>
      </div>
      <div className="hero-poster hide-sm"><Poster item={pick} onOpen={() => onOpen(pick)} /></div>
    </section>
  );
}

function TasteLine({ recs, go }) {
  const stage = recs?.profile?.stage;
  if (!recs?.taste_summary && !stage) return null;
  const toNext = stage?.next ? stage.next - stage.titles : 0;
  return (
    <div className="glass taste-line">
      <span className="eyebrow">Your taste</span>
      <div className="body">
        <p>{recs.taste_summary || stage.note}</p>
        <div className="taste-meta">
          {stage && <span className="px lvl-note">LVL {stage.level} · {stage.label}{toNext > 0 ? ` · ${toNext} more title${toNext > 1 ? 's' : ''} to level up` : ''}</span>}
          {recs.ai?.status === 'used' && <span className="ai-chip used"><span className="dot" /> Refined by {recs.ai.name}</span>}
          {recs.ai?.status === 'error' && <span className="ai-chip error" title={recs.ai.error || ''}><span className="dot" /> AI unavailable, using the local engine</span>}
          {recs.ai?.status === 'cooldown' && <span className="ai-chip error" title={recs.ai.error || ''}><span className="dot" /> AI resting (free-tier limit), using the local engine</span>}
          <button className="link" onClick={() => go('taste')}>See your taste profile →</button>
        </div>
      </div>
    </div>
  );
}

export default function Home({
  recs, recsLoading, lib, services, signals, savedKeys, hidden, availFor, offersFor, mineFor,
  onOpen, onFeedback, onSave, onSurprise, onRefresh, onAdd, connect, go,
}) {
  const [kind, setKind] = useState('all');
  const [onlyMine, setOnlyMine] = useState(false);

  const byKey = useMemo(() => new Map((recs?.picks || []).map((p) => [p.item_key, p])), [recs]);
  const keep = (p) => p && !hidden.has(p.item_key) && (kind === 'all' || p.kind === kind) && (!onlyMine || mineFor(p.item_key).length > 0);
  const heroPick = useMemo(() => {
    const first = byKey.get(recs?.hero);
    if (first && !hidden.has(first.item_key)) return first;
    return (recs?.rows?.[0]?.keys || []).map((k) => byKey.get(k)).find((p) => p && !hidden.has(p.item_key)) || null;
  }, [byKey, recs, hidden]);
  const rows = (recs?.rows || []).map((r) => ({ ...r, picks: r.keys.map((k) => byKey.get(k)).filter(keep).filter((p) => r.type !== 'top' || p.item_key !== heroPick?.item_key) }));
  const anyShown = rows.some((r) => r.picks.length);
  const availPending = onlyMine && (recs?.picks || []).some((p) => availFor(p.item_key) === undefined);
  const isNew = lib && lib.library.length === 0;

  const card = (p) => (
    <PickCard key={p.item_key} pick={p} signal={signals[p.item_key]} saved={savedKeys.has(p.item_key)}
      offers={offersFor(p.item_key)} mine={mineFor(p.item_key)} onOpen={onOpen} onFeedback={onFeedback} onSave={onSave} />
  );

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Home</div>
          <h1>What to watch next</h1>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={onSurprise} disabled={!recs?.picks?.length}>🎲 Surprise me</button>
          <button className="btn" onClick={onRefresh} disabled={recsLoading}>{recsLoading ? 'Thinking…' : '↻ Refresh'}</button>
        </div>
      </div>

      {isNew && (
        <div className="onboard">
          <div className="glass onboard-card">
            <div className="eyebrow">Step 01</div>
            <h3>Add a few favourites</h3>
            <p className="muted">Pick 5 things you loved. At 5 titles you get a first taste profile and your top genre; it sharpens at 10, 25 and 50.</p>
            <div><button className="btn btn-primary" onClick={onAdd}>＋ Add titles</button></div>
          </div>
          {connect}
        </div>
      )}

      {!recs && recsLoading && <div className="skeleton hero-skel" />}
      {heroPick && <Hero pick={heroPick} saved={savedKeys.has(heroPick.item_key)} recs={recs} onOpen={onOpen} onSave={onSave} onFeedback={onFeedback} onSurprise={onSurprise} />}
      <TasteLine recs={recs} go={go} />

      {lib?.continue?.length > 0 && (
        <section className="sec">
          <div className="sec-head"><div><h2>Continue watching</h2><div className="sub">Where you left off, on any platform</div></div></div>
          <div className="ruler" aria-hidden="true" />
          <div className="cw-row">
            {lib.continue.map((c) => (
              <div key={c.item_key} className="glass cw">
                <Poster item={c.item} small />
                <div className="info">
                  <div className="t">{c.item.title}</div>
                  <div className="ep">{c.subtitle || (c.item.kind === 'anime' ? 'Anime' : 'Series')}</div>
                  <div className="s">{platformName(c.platform)} · {ago(c.watched_at)}</div>
                </div>
                {safeHref(c.url) && <a className="btn btn-sm btn-primary" href={c.url} target="_blank" rel="noreferrer" aria-label={`Resume ${c.item.title}`}>▶ Resume</a>}
              </div>
            ))}
          </div>
        </section>
      )}

      {recs?.picks?.length > 0 && (
        <div className="toolbar filters-bar">
          <div className="pills" role="group" aria-label="Filter by type">
            {KINDS.map((k) => <button key={k.id} className={`pill ${kind === k.id ? 'on' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</button>)}
          </div>
          <div className="pills">
            <button className={`pill ${onlyMine ? 'on' : ''}`} aria-pressed={onlyMine}
              title={services.length ? 'Only picks included on your services' : 'Pick your services in Settings first'}
              onClick={() => (services.length ? setOnlyMine((m) => !m) : go('settings'))}>
              {onlyMine ? '✓ ' : ''}On my services{services.length ? ` · ${services.length}` : ''}
            </button>
            {recs.generated_at && <span className="muted small hide-sm updated">updated {ago(recs.generated_at)}</span>}
          </div>
        </div>
      )}

      {rows.map((r) => (
        <Rail key={r.id} title={r.title} sub={r.type === 'explore' ? 'Outside your usual, chosen to stretch your taste a little' : r.type === 'gems' ? 'Highly rated, less known, close to your taste' : null} picks={r.picks} render={card} />
      ))}

      {recs && !anyShown && !isNew && (
        <div className="glass empty spaced">
          {onlyMine && availPending ? 'Checking where these stream…'
            : onlyMine ? 'None of these picks are included on your services right now. Turn the filter off or refresh.'
              : `Nothing here yet. Add or watch some ${kind === 'all' ? 'titles' : kind}, then refresh.`}
        </div>
      )}

      {lib?.library?.length > 0 && (
        <Rail title="Recently watched" sub="What your profile learned from last" picks={lib.library.slice(0, 14).map((l) => ({ ...l.item, _l: l }))}
          render={(it) => (
            <article key={it.item_key} className="card">
              <Poster item={it} />
              <div className="card-title">{it.title}</div>
              <div className="card-meta">{it._l.status ? `${it._l.status} · ` : ''}{ago(it._l.last_watched)}</div>
            </article>
          )} />
      )}
    </>
  );
}
