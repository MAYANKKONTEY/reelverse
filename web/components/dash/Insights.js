'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { platformName } from '@/lib/platforms';
import { fmtDuration, fmtHours, Poster } from './ui';

const KINDS = [
  { kind: 'movie', label: 'Movies' },
  { kind: 'series', label: 'Series' },
  { kind: 'anime', label: 'Anime' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Fixed buckets read better than quantiles: "45–90 min" means the same thing for everyone.
const LEVELS = [
  { max: 0, label: 'None' },
  { max: 15 * 60, label: 'Under 15m' },
  { max: 45 * 60, label: '15–45m' },
  { max: 90 * 60, label: '45–90m' },
  { max: Infinity, label: '90m+' },
];
const level = (s) => LEVELS.findIndex((l) => s <= l.max);
const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
const dateLabel = (key, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en', { ...opts, timeZone: 'UTC' });
const niceMax = (v) => {
  const h = v / 3600;
  const steps = [0.5, 1, 2, 3, 5, 10, 15, 20, 30, 50, 100, 200, 500];
  return (steps.find((s) => s >= h) || Math.ceil(h / 100) * 100) * 3600;
};

// Charts are laid out in real pixels (not a scaled viewBox) so text stays readable on phones.
const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useIso(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/* ---------- tooltip shared by every chart in a card ---------- */

function useTip() {
  const [tip, setTip] = useState(null);
  const show = (e, text) => {
    const host = e.currentTarget.closest('.viz-card');
    if (!host) return;
    const r = e.currentTarget.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    setTip({ x: r.left + r.width / 2 - h.left, y: r.top - h.top, text });
  };
  return [tip, show, () => setTip(null)];
}
const Tip = ({ tip }) => (tip ? <div className="viz-tip" style={{ left: tip.x, top: tip.y }} role="status">{tip.text}</div> : null);

function TableView({ caption, head, rows }) {
  return (
    <details className="viz-table">
      <summary>Table view</summary>
      <table>
        <caption>{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>))}</tr>)}</tbody>
      </table>
    </details>
  );
}

/* ---------- stat tiles ---------- */

function Tiles({ d }) {
  const delta = d.prev30 ? Math.round(((d.last30 - d.prev30) / d.prev30) * 100) : null;
  return (
    <div className="viz-tiles">
      <div className="glass viz-tile viz-hero">
        <div className="k">Last 30 days</div>
        <div className="v">{fmtHours(d.last30)}<span className="u">h</span></div>
        <div className="d">
          {delta === null ? 'Nothing tracked the 30 days before' : `${delta > 0 ? '↑' : delta < 0 ? '↓' : '→'} ${Math.abs(delta)}% vs the 30 days before`}
        </div>
      </div>
      <div className="glass viz-tile">
        <div className="k">Current streak</div>
        <div className="v">{d.streak.current}<span className="u">{d.streak.current === 1 ? 'day' : 'days'}</span></div>
        <div className="d">Longest: {d.streak.longest} {d.streak.longest === 1 ? 'day' : 'days'}</div>
      </div>
      <div className="glass viz-tile">
        <div className="k">Watch days</div>
        <div className="v">{d.active_days}<span className="u">of {d.span}</span></div>
        <div className="d">{d.active_days ? `About ${fmtDuration(d.avg_active_day)} on a watch day` : 'No tracked days yet'}</div>
      </div>
      <div className="glass viz-tile">
        <div className="k">All time</div>
        <div className="v">{fmtHours(d.total_seconds)}<span className="u">h</span></div>
        <div className="d">{d.titles} {d.titles === 1 ? 'title' : 'titles'} in your history</div>
      </div>
    </div>
  );
}

/* ---------- calendar heatmap ---------- */

function Calendar({ weeks }) {
  const [tip, show, hide] = useTip();
  const [box, avail] = useWidth();
  const LEFT = 30;
  const TOP = 18;
  const RIGHT = 18; // room for the last month label
  // Cells grow to fill the card, between 11px and 20px; narrower than that, it scrolls.
  const STEP = Math.max(14, Math.min(23, Math.floor((avail - LEFT - RIGHT) / weeks.length) || 15));
  const CELL = STEP - 3;
  const width = LEFT + weeks.length * STEP + RIGHT;
  const height = TOP + 7 * STEP;
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [box, width]); // newest weeks first

  const months = [];
  weeks.forEach((w, i) => {
    const first = w.find(Boolean);
    if (!first) return;
    const day = Number(first.date.slice(8, 10));
    if (i === 0 || day <= 7) months.push({ i, label: MONTHS[Number(first.date.slice(5, 7)) - 1] });
  });
  const weekly = weeks.map((w) => {
    const days = w.filter(Boolean);
    return [days[0] ? `Week of ${dateLabel(days[0].date, { month: 'short', day: 'numeric' })}` : '', fmtDuration(days.reduce((n, c) => n + c.seconds, 0))];
  }).filter((r) => r[0]).reverse();

  return (
    <div className="glass viz-card">
      <div className="viz-head">
        <h3>Every day you watched</h3>
        <div className="viz-sub">Last 26 weeks, by minutes of real playback</div>
      </div>
      <div className="cal-scroll" ref={box}>
        <svg className="cal" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Calendar of daily watch time for the last 26 weeks. The table view lists weekly totals.">
          {months.filter((m, k) => k === 0 || m.i - months[k - 1].i > 2).map((m) => (
            <text key={m.i} x={LEFT + m.i * STEP} y={11} className="axis-t">{m.label}</text>
          ))}
          {[0, 2, 4].map((r) => <text key={r} x={0} y={TOP + r * STEP + 10} className="axis-t">{WEEKDAYS[r].slice(0, 3)}</text>)}
          {weeks.map((w, i) => w.map((c, r) => (c ? (
            <rect key={c.date} x={LEFT + i * STEP} y={TOP + r * STEP} width={CELL} height={CELL} rx={2.5}
              className={`lv lv${level(c.seconds)}`}
              onMouseEnter={(e) => show(e, `${dateLabel(c.date)} · ${c.seconds ? fmtDuration(c.seconds) : 'nothing tracked'}`)}
              onMouseLeave={hide} />
          ) : null)))}
        </svg>
      </div>
      <div className="cal-legend" aria-label="Legend">
        {LEVELS.map((l, i) => <span key={l.label}><i className={`lv${i}`} />{l.label}</span>)}
      </div>
      <TableView caption="Watch time per week" head={['Week', 'Watched']} rows={weekly} />
      <Tip tip={tip} />
    </div>
  );
}

/* ---------- hour of day ---------- */

function Hours({ hours, weekdays }) {
  const [tip, show, hide] = useTip();
  const total = hours.reduce((a, b) => a + b, 0);
  const [box, avail] = useWidth();
  const LEFT = 34;
  const TOP = 22;
  const PLOT = 110;
  const width = Math.max(avail, 300);
  const STEP = (width - LEFT) / 24;
  const BAR = Math.min(14, Math.max(6, STEP * 0.62));
  const height = TOP + PLOT + 22;
  const max = niceMax(Math.max(...hours, 1));
  const peak = hours.indexOf(Math.max(...hours));
  const busiest = weekdays.indexOf(Math.max(...weekdays));
  const night = hours.slice(18).reduce((a, b) => a + b, 0) + hours.slice(0, 2).reduce((a, b) => a + b, 0);

  const colPath = (x, h) => {
    if (h <= 0) return '';
    const r = Math.min(4, h, BAR / 2);
    const y0 = TOP + PLOT;
    const y1 = y0 - h;
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + BAR - r} Q${x + BAR},${y1} ${x + BAR},${y1 + r} V${y0} Z`;
  };

  return (
    <div className="glass viz-card">
      <div className="viz-head">
        <h3>When you watch</h3>
        <div className="viz-sub">
          {total
            ? `${Math.round((night / total) * 100)}% after 6 PM · busiest on ${WEEKDAYS[busiest]}s`
            : 'Fills in once the extension tracks something'}
        </div>
      </div>
      <div ref={box} className="hours-box">{total > 0 && avail > 0 && (
        <svg className="hours" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Watch time by hour of day. Peak at ${hourLabel(peak)}. The table view lists every hour.`}>
          <line x1={LEFT} x2={width} y1={TOP} y2={TOP} className="grid" />
          <line x1={LEFT} x2={width} y1={TOP + PLOT} y2={TOP + PLOT} className="base" />
          <text x={LEFT - 6} y={TOP + 4} className="axis-t" textAnchor="end">{fmtHours(max)}h</text>
          <text x={LEFT - 6} y={TOP + PLOT + 4} className="axis-t" textAnchor="end">0</text>
          {hours.map((s, h) => {
            const x = LEFT + h * STEP + (STEP - BAR) / 2;
            const bh = (s / max) * PLOT;
            return (
              <g key={h}>
                <path d={colPath(x, bh)} className="col" />
                {h % 6 === 0 && <text x={x + BAR / 2} y={TOP + PLOT + 16} className="axis-t" textAnchor="middle">{hourLabel(h).replace(' ', '')}</text>}
                {h === peak && s > 0 && <text x={x + BAR / 2} y={TOP + PLOT - bh - 6} className="peak-t" textAnchor="middle">{fmtDuration(s)}</text>}
                <rect x={LEFT + h * STEP} y={TOP} width={STEP} height={PLOT} className="hit"
                  onMouseEnter={(e) => show(e, `${hourLabel(h)}–${hourLabel((h + 1) % 24)} · ${s ? fmtDuration(s) : 'nothing'}`)}
                  onMouseLeave={hide} />
              </g>
            );
          })}
        </svg>
      )}</div>
      {total > 0 && <TableView caption="Watch time by hour of day" head={['Hour', 'Watched']} rows={hours.map((s, h) => [hourLabel(h), fmtDuration(s)])} />}
      <Tip tip={tip} />
    </div>
  );
}

/* ---------- part-to-whole: movies / series / anime ---------- */

function Kinds({ kinds }) {
  const [tip, show, hide] = useTip();
  const bySeconds = kinds.some((k) => k.seconds > 0);
  const value = (k) => (bySeconds ? k.seconds : k.titles);
  const total = kinds.reduce((n, k) => n + value(k), 0);
  const parts = KINDS.map((m) => ({ ...m, ...kinds.find((k) => k.kind === m.kind) })).filter((p) => value(p) > 0);

  return (
    <div className="glass viz-card">
      <div className="viz-head">
        <h3>What you watch</h3>
        <div className="viz-sub">{bySeconds ? 'Share of tracked watch time' : 'Share of titles in your history'}</div>
      </div>
      {total > 0 ? (
        <>
          <div className="seg" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((value(p) / total) * 100)}%`).join(', ')}>
            {parts.map((p) => {
              const pct = Math.round((value(p) / total) * 100);
              return (
                <div key={p.kind} className={`seg-part k-${p.kind}`} style={{ flexGrow: value(p) }}
                  onMouseEnter={(e) => show(e, `${p.label} · ${pct}% · ${fmtDuration(p.seconds)} · ${p.titles} titles`)} onMouseLeave={hide}>
                  {pct >= 12 && <span>{pct}%</span>}
                </div>
              );
            })}
          </div>
          <div className="seg-legend">
            {parts.map((p) => (
              <span key={p.kind}><i className={`k-${p.kind}`} />{p.label} <b>{bySeconds ? `${fmtHours(p.seconds)}h` : ''}</b> <em>{p.titles} {p.titles === 1 ? 'title' : 'titles'}</em></span>
            ))}
          </div>
        </>
      ) : <div className="muted small">Nothing here yet.</div>}
      <Tip tip={tip} />
    </div>
  );
}

/* ---------- ranked bars ---------- */

function Ranked({ title, sub, rows, name = (n) => n }) {
  const max = Math.max(...rows.map((r) => r.seconds), 1);
  return (
    <div className="glass viz-card">
      <div className="viz-head"><h3>{title}</h3><div className="viz-sub">{sub}</div></div>
      {rows.length ? (
        <div className="ranked">
          {rows.map((r) => (
            <div key={r.name} className="ranked-row">
              <span className="ranked-name cap">{name(r.name)}</span>
              <span className="ranked-track"><span className="ranked-bar" style={{ width: `${Math.max(2, (r.seconds / max) * 100)}%` }} /></span>
              <span className="ranked-val">{fmtHours(r.seconds)}h</span>
            </div>
          ))}
        </div>
      ) : <div className="muted small">Fills in once the extension tracks something.</div>}
    </div>
  );
}

function TopTitles({ rows }) {
  return (
    <div className="glass viz-card">
      <div className="viz-head"><h3>Most watched</h3><div className="viz-sub">All time, by hours tracked</div></div>
      {rows.length ? (
        <ol className="top-titles">
          {rows.map((r, i) => (
            <li key={r.item.item_key || r.item.title}>
              <span className="n">{i + 1}</span>
              <Poster item={r.item} small />
              <span className="t">{r.item.title}</span>
              <span className="ranked-val">{fmtHours(r.seconds)}h</span>
            </li>
          ))}
        </ol>
      ) : <div className="muted small">Nothing tracked yet.</div>}
    </div>
  );
}

export default function Insights({ data, error, demo, onRetry }) {
  if (error) return <div className="glass empty">{error} <button className="link" onClick={onRetry}>Try again</button></div>;
  if (!data) return <div className="viz-grid">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton viz-skel" />)}</div>;
  return (
    <div className="insights">
      {demo && <div className="muted small viz-note">Sample data for the demo viewer.</div>}
      <Tiles d={data} />
      <div className="viz-grid">
        <Calendar weeks={data.weeks} />
        <Hours hours={data.hours} weekdays={data.weekdays} />
      </div>
      <div className="viz-grid">
        <Kinds kinds={data.kinds} />
        <Ranked title="Platforms" sub="Where the hours went" rows={data.platforms} name={platformName} />
      </div>
      <div className="viz-grid">
        <Ranked title="Top genres" sub="By hours watched" rows={data.genres} />
        <TopTitles rows={data.top_titles} />
      </div>
    </div>
  );
}
