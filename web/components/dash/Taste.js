'use client';
import { useMemo } from 'react';
import { STAGES } from '@/lib/engine/vocab';
import { Poster } from './ui';
import Insights, { TableView } from './Insights';

const KIND_WORD = { movie: 'Films', series: 'Series', anime: 'Anime' };

// The paper card: your top genre as one big word, like the colour-meaning slides.
function TasteCard({ taste, lib }) {
  const { stage } = taste;
  const word = taste.top_genre || taste.provisional_top;
  const confirmed = Boolean(taste.top_genre);
  const cutouts = useMemo(() => {
    const rows = (lib?.library || []).filter((l) => l.item?.poster);
    const score = (l) => (l.rating || 0) * 2 + (l.status === 'completed' ? 1 : 0) + Math.min(3, (l.total_seconds || 0) / 3600);
    const inTop = rows.filter((l) => word && l.item.genres?.includes(word)).sort((a, b) => score(b) - score(a));
    return [...inTop, ...rows.filter((l) => !inTop.includes(l))].slice(0, 3).map((l) => l.item);
  }, [lib, word]);
  const toNext = stage.next ? stage.next - stage.titles : 0;
  const nextLabel = STAGES.find((s) => s.min === stage.next)?.label;

  return (
    <section className="paper taste-card" aria-label="Your taste profile">
      <div className="label"><span>Taste profile · {stage.label}</span><span>{stage.titles} title{stage.titles === 1 ? '' : 's'}</span></div>
      <div className="cutouts" aria-hidden="true">{cutouts.map((it) => <Poster key={it.item_key} item={it} />)}</div>
      <div>
        <div className="eyebrow">{confirmed ? 'The genre you like most' : stage.titles ? 'Leaning towards' : 'Your top genre'}</div>
        <div className={`big-word ${confirmed ? '' : 'outline'}`}>{word || 'Soon'}</div>
        <p className="summary">{taste.summary || stage.note}</p>
        <div className="lvl" title={stage.note}>
          LVL {stage.level}
          <span className="boxes">{[1, 2, 3, 4].map((n) => <i key={n} className={stage.level >= n ? 'on' : ''} />)}</span>
          {toNext > 0 ? `${toNext} more to ${nextLabel}` : 'Max level'}
        </div>
      </div>
      {taste.descriptors.length > 0 && <ul className="descriptors">{taste.descriptors.map((d) => <li key={d}>{d}</li>)}</ul>}
    </section>
  );
}

function Bars({ rows, unit = '%' }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="affinity">
      {rows.map((r) => (
        <div key={r.name} className="aff-row" title={r.title}>
          <span className="aff-name cap">{r.name}{r.level && <span className="level">{r.level}</span>}</span>
          <span className="aff-track"><span className="aff-bar" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} /></span>
          <span className="aff-val">{r.value}{unit}{r.note ? ` · ${r.note}` : ''}</span>
        </div>
      ))}
    </div>
  );
}

function People({ title, rows }) {
  if (!rows.length) return null;
  return (
    <div>
      <div className="px small muted">{title}</div>
      <ul className="people gap-top-sm">{rows.map((p) => <li key={p.name}><span>{p.name}</span><span className="role">{p.titles} titles</span></li>)}</ul>
    </div>
  );
}

export default function Taste({ data, error, onRetry, lib, demo, go, onAdd }) {
  if (error) return <div className="glass empty">{error} <button className="link" onClick={onRetry}>Try again</button></div>;
  if (!data) return <div className="skeleton hero-skel" />;
  const { taste, behaviour, ai } = data;
  const empty = taste.stage.titles === 0;
  const kinds = taste.kinds.filter((k) => k.titles > 0);
  const facts = [
    kinds.length && { k: 'Mostly', v: KIND_WORD[[...kinds].sort((a, b) => b.share - a.share)[0].kind], d: kinds.map((k) => `${k.share}% ${k.kind}`).join(' · ') },
    taste.decades[0] && { k: 'Favourite era', v: taste.decades[0].name, d: `${taste.decades[0].share}% of what you like` },
    taste.duration.movie && { k: 'Film length', v: `${taste.duration.movie} min`, d: taste.duration.label },
    taste.duration.episode && { k: 'Episode length', v: `${taste.duration.episode} min`, d: 'Average of what you finish' },
    taste.languages[0] && { k: 'Main language', v: taste.languages[0].name, d: `${taste.languages.length} language${taste.languages.length > 1 ? 's' : ''} in your history` },
  ].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">My taste</div>
          <h1>What you like, and why</h1>
          <p>Built from what you finish, rate, like, rewatch and save, weighted towards recent watching. {taste.stage.note}</p>
        </div>
        {demo && <span className="muted small">Sample viewer for the demo.</span>}
      </div>

      <TasteCard taste={taste} lib={lib} />

      {empty ? (
        <div className="glass empty spaced">
          Add or watch 5 titles and your top genre appears here, with milestones at 10, 25 and 50 titles.
          <div className="gap-top"><button className="btn btn-primary" onClick={onAdd}>＋ Add titles</button></div>
        </div>
      ) : (
        <div className="taste-grid">
          <div className="taste-col">
            <div className="glass panel taste-charts">
              <div><h3>Genre affinity</h3><div className="sub">Share of your taste, from positive signals. Hover a bar for how many titles back it.</div></div>
              <Bars rows={taste.genres.slice(0, 10).map((g) => ({ name: g.name, value: g.share, level: g.level, title: `${g.titles} title${g.titles > 1 ? 's' : ''} · ${g.confidence} confidence` }))} />
              <TableView caption="Genre affinity" head={['Genre', 'Share', 'Titles', 'Level']} rows={taste.genres.map((g) => [g.name, `${g.share}%`, g.titles, g.level])} />
            </div>
            {taste.languages.length > 0 && (
              <div className="glass panel taste-charts">
                <div><h3>Languages</h3><div className="sub">What you watch in. Set the ones you want more of in Settings.</div></div>
                <Bars rows={taste.languages.map((l) => ({ name: l.name, value: l.share, title: `${l.titles} titles` }))} />
              </div>
            )}
            {taste.least.length > 0 && (
              <div className="glass panel">
                <div><h3>Least interested</h3><div className="sub">Picks with these get pushed down</div></div>
                <ul className="people">{taste.least.map((l) => <li key={l.name}><span>{l.name}</span><span className="role">{l.why}</span></li>)}</ul>
              </div>
            )}
          </div>

          <div className="taste-col">
            {facts.length > 0 && <div className="facts">{facts.map((f) => <div key={f.k} className="fact"><div className="k">{f.k}</div><div className="v">{f.v}</div>{f.d && <div className="d">{f.d}</div>}</div>)}</div>}
            {ai && (
              <div className="glass panel">
                <div><h3>AI notes</h3><div className="sub">From {ai.name}, on your last refresh</div></div>
                {ai.summary && <p className="muted ai-summary">{ai.summary}</p>}
                {ai.insights.length > 0 && <ul className="notes">{ai.insights.map((n) => <li key={n}>{n}</li>)}</ul>}
              </div>
            )}
            {taste.themes.length > 0 && (
              <div className="glass panel">
                <div><h3>Themes you return to</h3><div className="sub">Keywords shared by titles you liked</div></div>
                <div className="tags">{taste.themes.map((t) => <span key={t.name} title={`${t.titles} titles`}>{t.name}</span>)}</div>
              </div>
            )}
            {(taste.directors.length + taste.actors.length + taste.studios.length) > 0 && (
              <div className="glass panel">
                <div><h3>People</h3><div className="sub">Names behind two or more titles you liked</div></div>
                <People title="Directors & creators" rows={taste.directors} />
                <People title="Studios" rows={taste.studios} />
                <People title="Cast" rows={taste.actors} />
              </div>
            )}
            <div className="glass panel">
              <div><h3>How your taste is shifting</h3><div className="sub">Last 60 days compared with before</div></div>
              {taste.evolution.enough ? (
                taste.evolution.rising.length + taste.evolution.fading.length ? (
                  <div className="trend">
                    {taste.evolution.rising.map((g) => <div key={g.name} className="up">▲ More {g.name} (+{g.change} pts)</div>)}
                    {taste.evolution.fading.map((g) => <div key={g.name} className="down">▼ Less {g.name} (−{g.change} pts)</div>)}
                  </div>
                ) : <div className="muted small">Steady. Your recent watching matches your long-term taste.</div>
              ) : <div className="muted small">Needs a few titles in each period to compare.</div>}
            </div>
          </div>
        </div>
      )}

      <section className="sec">
        <div className="sec-head"><div><h2>Viewing behaviour</h2><div className="sub">When and where you watch, from the extension</div></div></div>
        <div className="ruler" aria-hidden="true" />
        <Insights data={behaviour} error="" onRetry={onRetry} />
      </section>
      {!empty && <div className="muted small gap-top">Want different picks? Rate titles in <button className="link" onClick={() => go('history')}>History</button>, or tune languages and exploration in <button className="link" onClick={() => go('settings')}>Settings</button>.</div>}
    </>
  );
}
