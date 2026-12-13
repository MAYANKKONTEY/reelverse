// The numbers behind the Insights view. Pure functions: the API route, the
// demo and the tests all share them. Days are 'YYYY-MM-DD' in the viewer's timezone.

const DAY = 864e5;
export const SPAN_DAYS = 182; // 26 weeks for the calendar

const fmtCache = new Map();
function parts(date, tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}

export function validTimeZone(tz) {
  if (typeof tz !== 'string' || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz)) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

export const dayKey = (date, tz) => parts(date, tz).day;

export function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  return new Date(d.getTime() + n * DAY).toISOString().slice(0, 10);
}

// 0 = Monday … 6 = Sunday
export const weekday = (key) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;

/** Raw watch events → seconds per day and per hour of day, in timezone `tz`. */
export function aggregateEvents(events, tz) {
  const days = new Map();
  const hours = new Array(24).fill(0);
  for (const e of events) {
    const { day, hour } = parts(new Date(e.watched_at), tz);
    days.set(day, (days.get(day) || 0) + e.seconds);
    hours[hour] += e.seconds;
  }
  return { days: [...days.entries()].sort(), hours: hours.map((s, h) => [h, s]) };
}

function streaks(dayMap, today) {
  // Current streak may end today or yesterday (today isn't over yet).
  let cur = 0;
  let d = dayMap.get(today) ? today : addDays(today, -1);
  while (dayMap.get(d)) { cur += 1; d = addDays(d, -1); }

  let longest = 0;
  let run = 0;
  let prev = null;
  for (const [key, s] of [...dayMap.entries()].sort()) {
    if (!s) continue;
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = key;
  }
  return { current: cur, longest: Math.max(longest, cur) };
}

const sumRange = (dayMap, from, to) => {
  let s = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) s += dayMap.get(d) || 0;
  return s;
};

/**
 * days:    [['2026-12-01', 3600], …]  (seconds watched per day)
 * hours:   [[21, 5400], …]            (seconds per hour of day, 0–23)
 * library: rows with total_seconds, platforms and item { kind, genres, title, … }
 */
export function buildInsights({ days = [], hours = [], library = [], today, span = SPAN_DAYS }) {
  const dayMap = new Map(days.map(([d, s]) => [d, Number(s) || 0]));
  const first = addDays(today, -(span - 1));
  const start = addDays(first, -weekday(first)); // calendar columns start on Monday

  const weeks = [];
  for (let d = start; d <= today || weekday(d) !== 0; d = addDays(d, 1)) {
    if (weekday(d) === 0) weeks.push([]);
    weeks[weeks.length - 1].push(d > today || d < first ? null : { date: d, seconds: dayMap.get(d) || 0 });
  }

  const last30 = sumRange(dayMap, addDays(today, -29), today);
  const prev30 = sumRange(dayMap, addDays(today, -59), addDays(today, -30));
  const inSpan = [...dayMap.entries()].filter(([d, s]) => d >= first && d <= today && s > 0);
  const best = inSpan.reduce((b, [d, s]) => (!b || s > b.seconds ? { date: d, seconds: s } : b), null);

  const byHour = new Array(24).fill(0);
  for (const [h, s] of hours) if (h >= 0 && h < 24) byHour[h] += Number(s) || 0;
  const byWeekday = new Array(7).fill(0);
  for (const [d, s] of inSpan) byWeekday[weekday(d)] += s;

  const kinds = { movie: { seconds: 0, titles: 0 }, series: { seconds: 0, titles: 0 }, anime: { seconds: 0, titles: 0 } };
  const genres = {};
  const platforms = {};
  let total = 0;
  for (const l of library) {
    if (!l.item) continue;
    const s = l.total_seconds || 0;
    total += s;
    if (kinds[l.item.kind]) { kinds[l.item.kind].seconds += s; kinds[l.item.kind].titles += 1; }
    for (const g of l.item.genres || []) genres[g] = (genres[g] || 0) + s;
    const tracked = (l.platforms || []).filter((p) => p !== 'manual');
    for (const p of tracked) platforms[p] = (platforms[p] || 0) + s / tracked.length;
  }
  const ranked = (o, n) => Object.entries(o).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([name, seconds]) => ({ name, seconds: Math.round(seconds) }));

  return {
    today,
    span,
    total_seconds: total,
    titles: library.filter((l) => l.item).length,
    last30,
    prev30,
    active_days: inSpan.length,
    avg_active_day: inSpan.length ? Math.round(inSpan.reduce((n, [, s]) => n + s, 0) / inSpan.length) : 0,
    best_day: best,
    streak: streaks(dayMap, today),
    weeks,
    hours: byHour,
    weekdays: byWeekday,
    kinds: Object.entries(kinds).map(([kind, v]) => ({ kind, ...v })),
    genres: ranked(genres, 6),
    platforms: ranked(platforms, 6),
    top_titles: library.filter((l) => l.item && l.total_seconds > 0)
      .sort((a, b) => b.total_seconds - a.total_seconds).slice(0, 5)
      .map((l) => ({ item: l.item, seconds: l.total_seconds })),
  };
}

/**
 * "Continue watching": the latest episode you were on for each series/anime,
 * with a link straight back to it on the platform you used.
 * events: newest first, with item_key, subtitle, url, platform, watched_at.
 */
export function buildContinue(events, itemsByKey, { now = Date.now(), maxAgeDays = 60, limit = 8 } = {}) {
  const out = [];
  const seen = new Set();
  for (const e of events) {
    if (!e.item_key || seen.has(e.item_key)) continue;
    seen.add(e.item_key);
    const item = itemsByKey.get(e.item_key);
    if (!item || !['series', 'anime'].includes(item.kind)) continue;
    if (now - new Date(e.watched_at).getTime() > maxAgeDays * DAY) continue;
    const url = /^https:\/\//i.test(e.url || '') ? e.url : null;
    const subtitle = e.platform === 'youtube' ? null : (e.subtitle || '').trim().slice(0, 120) || null;
    out.push({ item_key: e.item_key, item, subtitle, url, platform: e.platform, watched_at: e.watched_at });
    if (out.length >= limit) break;
  }
  return out;
}
