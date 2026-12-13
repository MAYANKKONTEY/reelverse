import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGenres, stageFor } from '../lib/engine/vocab.js';
import { signalWeight, buildProfile, tasteReport, itemFeatures } from '../lib/engine/profile.js';
import { scoreCandidates, composeHome, diversify, calibrate, predictRating, qualityScore } from '../lib/engine/score.js';
import { parseQuery, sanitizeFilters, queryFit } from '../lib/engine/query.js';

const DAY = 864e5;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const ago = (d) => new Date(NOW - d * DAY).toISOString();
let seq = 0;
const movie = (title, genres, extra = {}) => {
  seq += 1;
  return { item_key: `tmdb:movie:${seq}`, source: 'tmdb', source_id: String(seq), kind: 'movie', title, year: 2016, genres, language: 'en', runtime: 120, rating: 7.6, vote_count: 6000, ...extra };
};
const show = (title, genres, extra = {}) => ({ ...movie(title, genres, extra), item_key: `tmdb:tv:${seq}`, kind: 'series', runtime: 50, ...extra });
const anime = (title, genres, extra = {}) => {
  seq += 1;
  return { item_key: `mal:${seq}`, source: 'mal', source_id: String(seq), kind: 'anime', title, year: 2019, genres, language: 'ja', runtime: 24, rating: 8.2, vote_count: 150000, ...extra };
};
const watched = (item, { mins, days = 3, ...rest } = {}) => ({
  item_key: item.item_key, total_seconds: (mins ?? item.runtime ?? 45) * 60, platforms: ['netflix'],
  first_watched: ago(days + 1), last_watched: ago(days), item, ...rest,
});
const profileOf = (library, feedback = [], watchlist = []) => buildProfile({ library, feedback, watchlist, now: NOW });
const score = (profile, cands, ctx) => scoreCandidates(profile, cands.map((c) => ({ ...c })), ctx);

/* ---------- vocabulary ---------- */

test('normalizeGenres maps TMDB and MyAnimeList labels to one vocabulary', () => {
  assert.deepEqual(normalizeGenres(['Sci-Fi & Fantasy', 'Drama']).genres, ['Sci-Fi', 'Fantasy', 'Drama']);
  const anime = normalizeGenres(['Action', 'Isekai', 'Ecchi']);
  assert.deepEqual(anime.genres, ['Action']);
  assert.deepEqual(anime.themes, ['isekai'], 'unknown labels become themes; adult tags are dropped');
});

test('stageFor: 5 titles is preliminary, 50 is reliable', () => {
  assert.equal(stageFor(4).level, 0);
  assert.equal(stageFor(5).label, 'Preliminary');
  assert.equal(stageFor(10).level, 2);
  assert.equal(stageFor(25).level, 3);
  const done = stageFor(80);
  assert.equal(done.label, 'Reliable');
  assert.equal(done.next, null);
  assert.equal(done.progress, 1);
});

/* ---------- signals ---------- */

test('signalWeight: finishing, rewatching and rating up count more; dropping counts against', () => {
  const m = movie('Any', ['Drama'], { runtime: 100 });
  const w = (row) => signalWeight(row, { now: NOW }).w;
  const finished = w(watched(m, { mins: 100 }));
  const half = w(watched(m, { mins: 50 }));
  const rewatched = w(watched(m, { mins: 200 }));
  assert.ok(finished > half, 'completion matters');
  assert.ok(rewatched > finished, 'a rewatch is a strong signal');
  assert.ok(w(watched(m, { mins: 100, rating: 5 })) > w(watched(m, { mins: 100, rating: 1 })));
  assert.ok(w(watched(m, { mins: 10, days: 30 })) < 0, 'a title abandoned early is a negative signal');
  assert.ok(signalWeight(watched(m, { mins: 100 }), { now: NOW, liked: true }).w > finished);
  assert.ok(w(watched(m, { mins: 100, days: 400 })) > 0, 'old taste fades but never flips');
  assert.ok(w(watched(m, { mins: 100, days: 400 })) < finished);
  const manual = { ...watched(m), total_seconds: 0, platforms: ['manual'] };
  assert.ok(w(manual) > 0.5, 'a title added by hand counts');
});

/* ---------- profiles ---------- */

const ANIME_FAN = () => [
  anime('Attack on Titan', ['Action', 'Drama', 'Gore'], { people: ['s:Wit Studio'], keywords: ['Military', 'Survival'] }),
  anime('Demon Slayer', ['Action', 'Fantasy', 'Historical'], { people: ['s:ufotable'] }),
  anime('Jujutsu Kaisen', ['Action', 'Supernatural'], { people: ['s:MAPPA'], keywords: ['School'] }),
  anime('Vinland Saga', ['Action', 'Adventure', 'Drama'], { people: ['s:Wit Studio'], keywords: ['Historical'] }),
  anime('Chainsaw Man', ['Action', 'Fantasy'], { people: ['s:MAPPA'] }),
  anime('Mob Psycho 100', ['Action', 'Comedy', 'Supernatural'], { people: ['s:Bones'] }),
].map((a, i) => watched(a, { mins: 24 * 12, days: 2 + i * 4 }));

const SCIFI_BUFF = () => [
  movie('Inception', ['Sci-Fi', 'Action', 'Thriller'], { people: ['d:Christopher Nolan', 'a:Leonardo DiCaprio'], keywords: ['dream', 'heist'], runtime: 148 }),
  movie('Interstellar', ['Sci-Fi', 'Drama', 'Adventure'], { people: ['d:Christopher Nolan', 'a:Matthew McConaughey'], keywords: ['space', 'time travel'], runtime: 169 }),
  movie('Arrival', ['Sci-Fi', 'Drama', 'Mystery'], { people: ['d:Denis Villeneuve', 'a:Amy Adams'], keywords: ['alien', 'linguistics'] }),
  movie('Blade Runner 2049', ['Sci-Fi', 'Drama'], { people: ['d:Denis Villeneuve', 'a:Ryan Gosling'], keywords: ['dystopia', 'android'], runtime: 164 }),
  movie('Tenet', ['Sci-Fi', 'Action', 'Thriller'], { people: ['d:Christopher Nolan'], keywords: ['time travel', 'spy'], runtime: 150 }),
  movie('Ex Machina', ['Sci-Fi', 'Drama', 'Thriller'], { people: ['d:Alex Garland'], keywords: ['artificial intelligence'], runtime: 108 }),
  movie('The Matrix', ['Sci-Fi', 'Action'], { people: ['d:Lana Wachowski'], keywords: ['dystopia', 'artificial intelligence'], runtime: 136, year: 1999 }),
].map((m, i) => watched(m, { mins: m.runtime, days: 1 + i * 6 }));

const HINDI_VIEWER = () => [
  movie('3 Idiots', ['Comedy', 'Drama'], { language: 'hi', people: ['d:Rajkumar Hirani', 'a:Aamir Khan'], runtime: 170, year: 2009 }),
  movie('Dangal', ['Drama', 'Action'], { language: 'hi', people: ['d:Nitesh Tiwari', 'a:Aamir Khan'], runtime: 161 }),
  movie('Zindagi Na Milegi Dobara', ['Comedy', 'Drama', 'Romance'], { language: 'hi', people: ['d:Zoya Akhtar'], runtime: 155, year: 2011 }),
  show('Panchayat', ['Comedy', 'Drama'], { language: 'hi', people: ['d:Deepak Kumar Mishra'] }),
  movie('Queen', ['Comedy', 'Drama'], { language: 'hi', people: ['d:Vikas Bahl'], runtime: 146, year: 2014 }),
  movie('The Social Network', ['Drama'], { language: 'en', people: ['d:David Fincher'] }),
].map((m, i) => watched(m, { mins: m.kind === 'series' ? 400 : m.runtime, days: 2 + i * 5 }));

test('anime fan: profile picks up anime, action and the studios they return to', () => {
  const p = profileOf(ANIME_FAN());
  const t = tasteReport(p, { now: NOW });
  assert.equal(p.stage.label, 'Preliminary');
  assert.equal(t.top_genre, 'Action');
  assert.equal(t.kinds.find((k) => k.kind === 'anime').share, 100);
  assert.deepEqual(t.studios.map((s) => s.name).sort(), ['MAPPA', 'Wit Studio']);
  assert.equal(t.languages[0].code, 'ja');

  const ranked = score(p, [
    anime('Hell\'s Paradise', ['Action', 'Supernatural'], { people: ['s:MAPPA'] }),
    movie('Pride and Prejudice', ['Romance', 'Drama'], { year: 2005 }),
  ]);
  assert.equal(ranked[0].title, 'Hell\'s Paradise');
  assert.ok(ranked[0].reasons.some((r) => /MAPPA/.test(r)), 'explains with the studio');
});

test('sci-fi buff: favourite genre, directors and themes; a Nolan film beats a rom-com', () => {
  const p = profileOf(SCIFI_BUFF());
  const t = tasteReport(p, { now: NOW });
  assert.equal(t.top_genre, 'Sci-Fi');
  assert.equal(t.genres[0].level, 'Favourite');
  assert.deepEqual(t.directors.slice(0, 2).map((d) => d.name).sort(), ['Christopher Nolan', 'Denis Villeneuve']);
  assert.ok(t.themes.some((x) => x.name === 'time travel'));
  assert.equal(t.duration.label, 'Long films (over 130 min)');
  assert.ok(t.summary.startsWith('Mostly Sci-Fi'));

  const ranked = score(p, [
    movie('Notting Hill', ['Romance', 'Comedy'], { rating: 7.2 }),
    movie('Oppenheimer', ['Drama', 'History'], { people: ['d:Christopher Nolan'], rating: 8.1 }),
    movie('Dune', ['Sci-Fi', 'Adventure'], { people: ['d:Denis Villeneuve'], keywords: ['desert', 'space'], rating: 7.8 }),
  ]);
  assert.equal(ranked.at(-1).title, 'Notting Hill');
  assert.ok(ranked[0].match > ranked.at(-1).match);
  const dune = ranked.find((c) => c.title === 'Dune');
  assert.ok(dune.reasons.some((r) => r.includes('Denis Villeneuve')));
  for (const c of ranked) {
    assert.ok(c.match >= 1 && c.match <= 99);
    assert.ok(['low', 'medium', 'high'].includes(c.confidence));
    assert.ok(c.reasons.length >= 1 && c.reasons.length <= 3);
  }
});

test('Hindi viewer: language shows in the profile and in ranking', () => {
  const p = profileOf(HINDI_VIEWER());
  const t = tasteReport(p, { now: NOW });
  assert.equal(t.languages[0].code, 'hi');
  assert.ok(t.descriptors.includes('Hindi'));
  assert.match(t.summary, /Hindi/);

  const [first, second] = score(p, [
    movie('Some English Comedy-Drama', ['Comedy', 'Drama'], { language: 'en', rating: 7.6 }),
    movie('Some Hindi Comedy-Drama', ['Comedy', 'Drama'], { language: 'hi', rating: 7.6 }),
  ], { languages: ['hi'] });
  assert.equal(first.title, 'Some Hindi Comedy-Drama');
  assert.ok(first.score > second.score);
  assert.ok(first.reasons.some((r) => r.includes('Hindi')));
});

test('a disliked genre is pushed down and listed under "least"', () => {
  const lib = SCIFI_BUFF();
  const horrorA = movie('Scary One', ['Horror', 'Thriller']);
  const horrorB = movie('Scary Two', ['Horror']);
  const feedback = [{ item_key: horrorA.item_key, signal: -1, item: horrorA }, { item_key: horrorB.item_key, signal: -1, item: horrorB }];
  const p = profileOf(lib, feedback);
  assert.ok(p.affinity.genres.Horror < 0);
  assert.ok(tasteReport(p, { now: NOW }).least.some((l) => l.name === 'Horror'));
  assert.ok(p.exclude.has(horrorA.item_key), 'disliked titles are never recommended');

  const ranked = score(p, [movie('New Horror', ['Horror'], { rating: 8 }), movie('New Sci-Fi', ['Sci-Fi'], { rating: 7 })]);
  assert.equal(ranked[0].title, 'New Sci-Fi');
});

test('watchlist titles are weak signals; feedback-only likes count', () => {
  const liked = movie('Liked', ['Western']);
  const saved = movie('Saved', ['War']);
  const p = profileOf([], [{ item_key: liked.item_key, signal: 1, item: liked }], [{ item_key: saved.item_key, added_at: ago(1), item: saved }]);
  assert.equal(p.titles, 1, 'saved-for-later is not a watched title');
  assert.ok(p.pos.genres.Western > p.pos.genres.War);
});

test('taste evolution compares the last 60 days with before', () => {
  const old = [movie('A', ['Drama']), movie('B', ['Drama']), movie('C', ['Drama', 'Romance'])].map((m) => watched(m, { days: 150 }));
  const recent = [movie('D', ['Horror']), movie('E', ['Horror', 'Thriller']), movie('F', ['Horror'])].map((m) => watched(m, { days: 5 }));
  const t = tasteReport(profileOf([...old, ...recent]), { now: NOW });
  assert.ok(t.evolution.enough);
  assert.equal(t.evolution.rising[0].name, 'Horror');
  assert.ok(t.evolution.fading.some((g) => g.name === 'Drama'));
});

/* ---------- ranking mechanics ---------- */

test('item-CF and user-CF signals lift a candidate; missing signals are not held against it', () => {
  const p = profileOf(SCIFI_BUFF());
  const plain = movie('Plain', ['Sci-Fi'], { rating: 7.5 });
  const pointed = { ...movie('Pointed', ['Sci-Fi'], { rating: 7.5 }), cf: 2, because: ['Inception', 'Tenet'], co: 4 };
  const ranked = score(p, [plain, pointed]);
  assert.equal(ranked[0].title, 'Pointed');
  assert.ok(ranked[0].reasons[0].startsWith('Because you watched'));
});

test('quality is shrunk towards the average when few people voted', () => {
  const few = qualityScore({ rating: 9.4, vote_count: 12, source: 'tmdb' });
  const many = qualityScore({ rating: 8.4, vote_count: 20000, source: 'tmdb' });
  assert.ok(many > few);
});

test('titles shown again and again without a click slowly rotate out', () => {
  const p = profileOf(SCIFI_BUFF());
  const a = movie('Shown a lot', ['Sci-Fi']);
  const b = { ...a, item_key: 'tmdb:movie:99999', title: 'Fresh' };
  const ranked = score(p, [a, b], { seenCount: new Map([[a.item_key, 6]]) });
  assert.equal(ranked[0].title, 'Fresh');
});

test('diversify avoids a row of near-identical picks', () => {
  const p = profileOf(SCIFI_BUFF());
  const clones = Array.from({ length: 8 }, (_, i) => movie(`Space Saga ${i + 1}`, ['Sci-Fi', 'Action'], { people: ['d:Same Person'], rating: 7.9 - i * 0.01 }));
  const others = [movie('Mind Thriller', ['Thriller', 'Mystery'], { rating: 7.7 }), movie('Space Drama', ['Drama', 'Sci-Fi'], { rating: 7.6 })];
  const top = diversify(score(p, [...clones, ...others]), 5, 0.6);
  assert.ok(top.some((c) => !c.title.startsWith('Space Saga')), 'something different makes the top 5');
});

test('composeHome: a next best watch, rows, and exploration slots that follow the setting', () => {
  const lib = SCIFI_BUFF();
  const p = profileOf(lib);
  const familiar = Array.from({ length: 30 }, (_, i) => ({
    ...movie(`Sci ${i}`, i % 2 ? ['Sci-Fi', 'Thriller'] : ['Sci-Fi', 'Drama'], { rating: 7 + (i % 10) / 10 }),
    cf: 1 - i / 40, because: [i % 3 ? 'Inception' : 'Arrival'],
  }));
  const fresh = Array.from({ length: 6 }, (_, i) => ({ ...movie(`Doc ${i}`, ['Documentary'], { rating: 8.4, vote_count: 9000 }), tags: ['explore'] }));
  const cands = [...familiar, ...fresh];

  const bold = composeHome(score(p, cands), p, { exploration: 1, size: 24 });
  const safe = composeHome(score(p, cands), p, { exploration: 0, size: 24 });
  const exploreIn = (home) => home.rows.find((r) => r.id === 'top').keys.filter((k) => k.startsWith('tmdb') && fresh.some((f) => f.item_key === k)).length;
  assert.ok(bold.hero);
  assert.ok(exploreIn(bold) > exploreIn(safe), 'more exploration = more new-genre picks');
  assert.ok(bold.rows.some((r) => r.type === 'because'));
  assert.ok(bold.rows.some((r) => r.id === 'explore'));
  assert.ok(!bold.rows.find((r) => r.id === 'top').keys.includes(bold.hero), 'the hero is not repeated in the first row');
  const keys = new Set(bold.picks.map((c) => c.item_key));
  for (const r of bold.rows) for (const k of r.keys) assert.ok(keys.has(k));
});

test('calibrate: match bands learn from what you did after seeing a pick', () => {
  const seen = [
    { item_key: 'a', shown: 1, first_shown: ago(10), last_match: 90 },
    { item_key: 'b', shown: 1, first_shown: ago(10), last_match: 85 },
    { item_key: 'c', shown: 5, first_shown: ago(10), last_match: 82 },
    { item_key: 'd', shown: 1, first_shown: ago(10), last_match: 50 },
  ];
  const cal = calibrate(seen, {
    feedback: [{ item_key: 'a', signal: 1 }, { item_key: 'd', signal: -1 }],
    watchlist: [{ item_key: 'b' }],
    library: [],
  });
  assert.equal(cal.high.hits, 2);
  assert.equal(cal.high.misses, 1);
  assert.equal(cal.low.misses, 1);
  assert.equal(cal.high.rate, 3 / 5);
});

test('predictRating: needs 3 ratings, then follows similar titles you rated', () => {
  const rated = [
    watched(movie('Loved Sci 1', ['Sci-Fi', 'Thriller']), { rating: 5 }),
    watched(movie('Loved Sci 2', ['Sci-Fi', 'Thriller']), { rating: 5 }),
    watched(movie('Meh Romance', ['Romance', 'Comedy']), { rating: 2 }),
  ];
  const p = profileOf(rated);
  assert.ok(predictRating(p, itemFeatures(movie('New Sci', ['Sci-Fi', 'Thriller']))) >= 4.5);
  assert.ok(predictRating(p, itemFeatures(movie('New Romance', ['Romance', 'Comedy']))) <= 2.5);
  assert.equal(predictRating(profileOf(rated.slice(0, 2)), itemFeatures(movie('X', ['Sci-Fi']))), null);
});

test('a brand-new user gets popular, well-rated picks with honest reasons', () => {
  const p = profileOf([]);
  assert.equal(p.stage.level, 0);
  const ranked = score(p, [{ ...movie('Trend', ['Action'], { rating: 8.1 }), tags: ['trending'] }, movie('Low', ['Action'], { rating: 5.1 })]);
  assert.equal(ranked[0].title, 'Trend');
  assert.equal(ranked[0].confidence, 'low');
  assert.equal(tasteReport(p).top_genre, null);
});

/* ---------- plain-language requests ---------- */

test('parseQuery keeps the reference title and reads "lighter" as a mood', () => {
  const f = parseQuery('like Dark but lighter');
  assert.deepEqual(f.similar, ['Dark']);
  assert.deepEqual(f.moods, ['light']);
  assert.deepEqual(parseQuery('something funnier').genres, ['Comedy']);
});

test('parseQuery understands genres, languages, kinds, length and exclusions', () => {
  const f = parseQuery('korean thriller series under 2 hours, no horror');
  assert.deepEqual(f.languages, ['ko']);
  assert.deepEqual(f.genres, ['Thriller']);
  assert.deepEqual(f.exclude, ['Horror']);
  assert.deepEqual(f.kinds, ['series']);
  assert.equal(f.maxRuntime, 120);
});

test('parseQuery: references, decades, moods and quality', () => {
  assert.deepEqual(parseQuery('something like Dark but funnier').similar, ['Dark']);
  const nineties = parseQuery('90s anime');
  assert.deepEqual([nineties.kinds, nineties.yearFrom, nineties.yearTo], [['anime'], 1990, 1999]);
  const good = parseQuery('best feel-good movies');
  assert.deepEqual(good.moods, ['feelgood']);
  assert.deepEqual(good.kinds, ['movie']);
  assert.equal(good.minRating, 7.5);
  assert.deepEqual(parseQuery('hindi comedy').languages, ['hi']);
  assert.deepEqual(parseQuery('nothing too scary').exclude, ['Horror']);
});

test('sanitizeFilters keeps only known values (AI answers go through it)', () => {
  const f = sanitizeFilters({ genres: ['sci-fi', 'Bogus', 'Drama'], exclude: ['drama'], languages: ['HI', 'xx'], kinds: ['movie', 'podcast'], minRating: 50, yearFrom: '1990', moods: ['dark', 'evil'] });
  assert.deepEqual(f.genres, ['Sci-Fi']);
  assert.deepEqual(f.exclude, ['Drama']);
  assert.deepEqual(f.languages, ['hi']);
  assert.deepEqual(f.kinds, ['movie']);
  assert.deepEqual(f.moods, ['dark']);
  assert.equal(f.minRating, null);
  assert.equal(f.yearFrom, 1990);
});

test('queryFit rejects hard misses and rewards matches', () => {
  const f = parseQuery('korean thriller, no horror');
  const fit = (item) => queryFit({ ...item, f: itemFeatures(item) }, f);
  assert.equal(fit(movie('K Horror', ['Horror', 'Thriller'], { language: 'ko' })), 0);
  assert.equal(fit(movie('US Thriller', ['Thriller'], { language: 'en' })), 0);
  assert.equal(fit(movie('K Thriller', ['Thriller', 'Crime'], { language: 'ko' })), 1);
});
