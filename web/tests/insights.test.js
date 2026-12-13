import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInsights, aggregateEvents, buildContinue, addDays, weekday, validTimeZone, dayKey } from '../lib/insights.js';
import { servicesFor, includedOffers } from '../lib/services.js';
import { platformName } from '../lib/platforms.js';

test('day helpers', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(weekday('2026-12-14'), 0); // a Monday
  assert.equal(weekday('2026-12-13'), 6); // a Sunday
  assert.equal(dayKey(new Date('2026-12-13T20:00:00Z'), 'Asia/Kolkata'), '2026-12-14');
  assert.ok(validTimeZone('Asia/Kolkata'));
  assert.ok(validTimeZone('America/Argentina/Buenos_Aires'));
  assert.ok(!validTimeZone('Not/AZone'));
  assert.ok(!validTimeZone("UTC'; drop table x"));
});

test('aggregateEvents buckets by local day and hour', () => {
  const agg = aggregateEvents([
    { watched_at: '2026-12-13T20:00:00Z', seconds: 60 }, // 01:30 next day in India
    { watched_at: '2026-12-13T10:00:00Z', seconds: 120 },
  ], 'Asia/Kolkata');
  assert.deepEqual(agg.days, [['2026-12-13', 120], ['2026-12-14', 60]]);
  assert.equal(agg.hours[1][1], 60);
  assert.equal(agg.hours[15][1], 120);
});

test('buildInsights: streaks, 30-day totals, calendar shape', () => {
  const today = '2026-12-13';
  const days = [
    [addDays(today, -40), 600],
    [addDays(today, -3), 3600], [addDays(today, -2), 1800], [addDays(today, -1), 900], // streak of 3 ending yesterday
    [addDays(today, -10), 300], [addDays(today, -11), 300], [addDays(today, -12), 300], [addDays(today, -13), 300], // 4
  ];
  const ins = buildInsights({ days, hours: [[21, 5000], [9, 100]], library: [], today });
  assert.equal(ins.streak.current, 3);
  assert.equal(ins.streak.longest, 4);
  assert.equal(ins.last30, 3600 + 1800 + 900 + 1200);
  assert.equal(ins.prev30, 600);
  assert.equal(ins.active_days, 8);
  assert.deepEqual(ins.best_day, { date: addDays(today, -3), seconds: 3600 });
  assert.equal(ins.hours[21], 5000);
  assert.ok(ins.weeks.every((w) => w.length === 7));
  assert.equal(weekday(ins.weeks[0].find(Boolean).date) >= 0, true);
  const cells = ins.weeks.flat().filter(Boolean);
  assert.equal(cells.length, 182);
  assert.equal(cells.at(-1).date, today);
});

test('buildInsights: kinds, genres and platforms from the library', () => {
  const lib = [
    { total_seconds: 7200, platforms: ['netflix'], item: { kind: 'series', genres: ['Drama', 'Crime'], title: 'A' } },
    { total_seconds: 3600, platforms: ['netflix', 'prime'], item: { kind: 'movie', genres: ['Drama'], title: 'B' } },
    { total_seconds: 0, platforms: ['manual'], item: { kind: 'anime', genres: ['Action'], title: 'C' } },
  ];
  const ins = buildInsights({ library: lib, today: '2026-12-13' });
  assert.deepEqual(ins.kinds.find((k) => k.kind === 'anime'), { kind: 'anime', seconds: 0, titles: 1 });
  assert.deepEqual(ins.genres, [{ name: 'Drama', seconds: 10800 }, { name: 'Crime', seconds: 7200 }]);
  assert.deepEqual(ins.platforms, [{ name: 'netflix', seconds: 9000 }, { name: 'prime', seconds: 1800 }]);
  assert.deepEqual(ins.top_titles.map((t) => t.item.title), ['A', 'B']);
  assert.equal(ins.streak.current, 0);
});

test('buildContinue: latest episode per show, https links only, no movies', () => {
  const items = new Map([
    ['tmdb:tv:1', { kind: 'series', title: 'Dark' }],
    ['mal:2', { kind: 'anime', title: 'Frieren' }],
    ['tmdb:movie:3', { kind: 'movie', title: 'Dune' }],
  ]);
  const now = Date.parse('2026-12-13T12:00:00Z');
  const out = buildContinue([
    { item_key: 'tmdb:tv:1', subtitle: 'S2:E5 Lost and Found', url: 'https://www.netflix.com/watch/1', platform: 'netflix', watched_at: '2026-12-12T20:00:00Z' },
    { item_key: 'tmdb:tv:1', subtitle: 'S2:E4', url: 'https://www.netflix.com/watch/0', platform: 'netflix', watched_at: '2026-12-11T20:00:00Z' },
    { item_key: 'tmdb:movie:3', subtitle: '', url: 'https://x', platform: 'prime', watched_at: '2026-12-12T20:00:00Z' },
    { item_key: 'mal:2', subtitle: 'E9', url: 'javascript:alert(1)', platform: 'crunchyroll', watched_at: '2026-12-10T20:00:00Z' },
  ], items, { now });
  assert.equal(out.length, 2);
  assert.equal(out[0].subtitle, 'S2:E5 Lost and Found');
  assert.equal(out[0].url, 'https://www.netflix.com/watch/1');
  assert.equal(out[1].url, null);
  const old = buildContinue([{ item_key: 'tmdb:tv:1', watched_at: '2026-08-01T00:00:00Z', platform: 'netflix' }], items, { now });
  assert.equal(old.length, 0);
});

test('services: only included offers count, rent/buy does not', () => {
  const offers = [
    { name: 'Netflix', type: 'Stream' },
    { name: 'Amazon Prime Video with Ads', type: 'Free with ads' },
    { name: 'Apple TV', type: 'Rent' },
    { name: 'Crunchyroll Amazon Channel', type: 'Stream' },
  ];
  assert.deepEqual(servicesFor(offers, ['netflix', 'apple']).map((s) => s.id), ['netflix']);
  assert.deepEqual(servicesFor(offers, ['prime', 'crunchyroll']).map((s) => s.id), ['prime', 'crunchyroll']);
  assert.deepEqual(servicesFor(offers, []), []);
  assert.equal(includedOffers(offers).length, 3);
  assert.equal(platformName('prime'), 'Prime Video');
  assert.equal(platformName('hidive.com'), 'hidive.com');
});
