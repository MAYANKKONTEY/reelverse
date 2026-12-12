import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmdbToItem, tmdbProviders, tmdbDetails } from '../lib/tmdb.js';
import { buildSeeds } from '../lib/rank.js';
import { parseItemKey } from '../lib/items.js';

process.env.TMDB_API_KEY = 'test-key';

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(u.pathname);
    const body = routes[u.pathname];
    if (!body) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return calls;
}

test('tmdbToItem reads genres from detail pages and search results alike', () => {
  const fromSearch = tmdbToItem({ id: 1, media_type: 'movie', title: 'A', genre_ids: [878, 18] });
  const fromDetails = tmdbToItem({ id: 1, title: 'A', genres: [{ id: 878, name: 'Science Fiction' }, { id: 18, name: 'Drama' }] }, 'movie');
  assert.deepEqual(fromSearch.genres, ['Sci-Fi', 'Drama']);
  assert.deepEqual(fromDetails.genres, ['Sci-Fi', 'Drama']);
  assert.equal(fromDetails.item_key, 'tmdb:movie:1');
});

test('tmdbToItem flags Japanese animation from detail pages', () => {
  const it = tmdbToItem({ id: 5, name: 'X', genres: [{ id: 16 }], original_language: 'ja' }, 'tv');
  assert.equal(it._anime, true);
  assert.equal(it.kind, 'series');
});

test('tmdbDetails builds an item from /movie/{id}', async () => {
  mockFetch({ '/3/movie/603': { id: 603, title: 'The Matrix', release_date: '1999-03-31', genres: [{ id: 28 }], poster_path: '/p.jpg' } });
  const it = await tmdbDetails('movie', '603');
  assert.equal(it.item_key, 'tmdb:movie:603');
  assert.equal(it.year, 1999);
  assert.equal(it.poster, 'https://image.tmdb.org/t/p/w342/p.jpg');
});

test('tmdbProviders lists streaming first, dedupes, and picks the region', async () => {
  mockFetch({
    '/3/tv/1396/watch/providers': {
      results: {
        IN: {
          link: 'https://www.themoviedb.org/tv/1396/watch?locale=IN',
          flatrate: [{ provider_name: 'Netflix', logo_path: '/n.jpg' }],
          buy: [{ provider_name: 'Apple TV', logo_path: '/a.jpg' }, { provider_name: 'Netflix', logo_path: '/n.jpg' }],
        },
      },
    },
  });
  const inIndia = await tmdbProviders('tv', '1396', 'IN');
  assert.deepEqual(inIndia.offers.map((o) => `${o.name}:${o.type}`), ['Netflix:Stream', 'Apple TV:Buy']);
  assert.equal(inIndia.offers[0].logo, 'https://image.tmdb.org/t/p/w92/n.jpg');
  const elsewhere = await tmdbProviders('tv', '1396', 'US');
  assert.deepEqual(elsewhere, { link: null, offers: [] });
});

test('parseItemKey accepts only known key shapes', () => {
  assert.deepEqual(parseItemKey('tmdb:movie:27205'), { source: 'tmdb', type: 'movie', id: '27205' });
  assert.deepEqual(parseItemKey('mal:52991'), { source: 'mal', id: '52991' });
  for (const bad of ['tmdb:person:1', 'mal:abc', 'tmdb:movie:1;drop', '', null]) assert.equal(parseItemKey(bad), null);
});

test('buildSeeds: hand-added titles count, liked ones rank higher, dislikes are skipped', () => {
  const now = new Date().toISOString();
  const item = (k) => ({ item_key: k, source: 'tmdb', title: k, genres: [] });
  const library = [
    { item_key: 'tmdb:movie:1', total_seconds: 0, platforms: ['manual'], last_watched: now, item: item('tmdb:movie:1') },
    { item_key: 'tmdb:movie:2', total_seconds: 0, platforms: ['manual'], last_watched: now, item: item('tmdb:movie:2') },
    { item_key: 'tmdb:movie:3', total_seconds: 7200, platforms: ['netflix'], last_watched: now, item: item('tmdb:movie:3') },
  ];
  const feedback = [{ item_key: 'tmdb:movie:2', signal: 1 }, { item_key: 'tmdb:movie:3', signal: -1 }];
  const seeds = buildSeeds(library, feedback);
  assert.deepEqual(seeds.map((s) => s.item.item_key), ['tmdb:movie:2', 'tmdb:movie:1']);
  assert.ok(seeds[1].weight > 3, 'a hand-added title is not ignored');
});

test('buildSeeds: watchlist adds weak seeds, never above real history', () => {
  const now = new Date().toISOString();
  const item = (k) => ({ item_key: k, source: 'tmdb', title: k, genres: [] });
  const seeds = buildSeeds(
    [{ item_key: 'tmdb:tv:1', total_seconds: 600, platforms: ['netflix'], last_watched: now, item: item('tmdb:tv:1') }],
    [],
    [{ item_key: 'tmdb:tv:9', added_at: now, item: item('tmdb:tv:9') }],
  );
  assert.deepEqual(seeds.map((s) => s.item.item_key), ['tmdb:tv:1', 'tmdb:tv:9']);
  assert.equal(seeds[1].saved, true);
});
