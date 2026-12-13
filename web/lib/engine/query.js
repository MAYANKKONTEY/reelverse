// "Ask" in Discover: plain-language requests → structured filters.
// parseQuery() works without any AI. When an AI provider is connected, its
// answer goes through sanitizeFilters() so it can only use known values.
import { GENRES, MOODS, LANGUAGES, isLanguage } from './vocab.js';

const GENRE_WORDS = [
  ['Sci-Fi', /\b(sci-?fi|science fiction|space|cyberpunk|alien)\b/],
  ['Thriller', /\b(thrillers?|suspense|tense)\b/],
  ['Horror', /\b(horror|slasher|zombies?)\b/],
  ['Comedy', /\b(comed(y|ies)|funny|funnier|sitcoms?|comedic|hilarious)\b/],
  ['Romance', /\b(romance|romantic|love stor(y|ies)|rom-?com)\b/],
  ['Crime', /\b(crime|gangsters?|heists?|mafia|cops?)\b/],
  ['Mystery', /\b(myster(y|ies)|whodunn?its?|detective)\b/],
  ['Fantasy', /\b(fantasy|magic|dragons?|wizards?)\b/],
  ['Action', /\b(action|fights?|martial arts)\b/],
  ['Adventure', /\b(adventures?|quest)\b/],
  ['Drama', /\b(dramas?|k-?dramas?)\b/],
  ['Documentary', /\b(documentar(y|ies)|docu-?series|docs?)\b/],
  ['Animation', /\b(animated|animation|cartoons?)\b/],
  ['Family', /\b(family|kids|children)\b/],
  ['War', /\b(war|military)\b/],
  ['History', /\b(history|historical|period piece|biopic)\b/],
  ['Music', /\b(music|musicals?|band)\b/],
  ['Sports', /\b(sports?|football|cricket|basketball|boxing)\b/],
  ['Slice of Life', /\b(slice of life|everyday life|iyashikei)\b/],
  ['Supernatural', /\b(supernatural|ghosts?|spirits?|demons?)\b/],
  ['Western', /\b(westerns?|cowboys?)\b/],
];
const LANG_WORDS = [
  ['ko', /\b(korean|k-?dramas?)\b/], ['hi', /\b(hindi|bollywood)\b/], ['ja', /\b(japanese|j-?dramas?)\b/],
  ['ta', /\b(tamil|kollywood)\b/], ['te', /\b(telugu|tollywood)\b/], ['ml', /\b(malayalam|mollywood)\b/],
  ['kn', /\bkannada\b/], ['bn', /\b(bengali|bangla)\b/], ['mr', /\bmarathi\b/], ['pa', /\bpunjabi\b/],
  ['es', /\bspanish\b/], ['fr', /\bfrench\b/], ['de', /\bgerman\b/], ['it', /\bitalian\b/], ['pt', /\b(portuguese|brazilian)\b/],
  ['zh', /\b(chinese|mandarin|c-?dramas?)\b/], ['cn', /\bcantonese\b/], ['th', /\bthai\b/], ['tr', /\bturkish\b/],
  ['en', /\b(english|hollywood)\b/],
];
const MOOD_WORDS = [
  ['feelgood', /\b(feel-? ?good|wholesome|uplifting|heart-?warming|cozy|cosy)\b/],
  ['mindbending', /\b(mind-? ?bending|mind-? ?blowing|twisty|plot twists?|trippy|complex)\b/],
  ['dark', /\b(dark|gritty|bleak|intense|brutal)\b/],
  ['light', /\b(light|lighter|light-?hearted|chill|relaxing|easy watch|easy|breezy)\b/],
  ['epic', /\b(epic|grand|sweeping)\b/],
  ['scary', /\b(scary|creepy|spooky|terrifying)\b/],
  ['thoughtful', /\b(thought-? ?provoking|deep|meaningful|philosophical)\b/],
  ['romantic', /\b(romantic)\b/],
];
const THEME_WORDS = ['time travel', 'heist', 'dystopia', 'zombie', 'revenge', 'serial killer', 'superhero', 'post-apocalyptic',
  'coming of age', 'based on true story', 'courtroom', 'spy', 'survival', 'isekai', 'mecha', 'vampire', 'school', 'space', 'cooking', 'artificial intelligence'];

const KIND_WORDS = [['movie', /\b(movies?|films?|cinema)\b/], ['series', /\b(series|shows?|tv|season|web ?series|k-?dramas?|sitcoms?|docu-?series)\b/], ['anime', /\banime\b/]];

function genresIn(text) {
  return GENRE_WORDS.filter(([, re]) => re.test(text)).map(([g]) => g);
}

export function emptyFilters() {
  return { kinds: [], genres: [], exclude: [], languages: [], moods: [], similar: [], themes: [], yearFrom: null, yearTo: null, maxRuntime: null, minRating: null };
}

export function parseQuery(input, { year = new Date().getFullYear() } = {}) {
  const f = emptyFilters();
  let text = ` ${String(input || '').toLowerCase().replace(/[“”"]/g, '').slice(0, 300)} `;

  // "like Dark", "similar to Your Name" → titles to start from (kept as typed)
  const original = String(input || '').slice(0, 300);
  const re = /\b(?:like|similar to|such as)\s+(.+?)(?=\s+(?:but|and|with|without|under|from|in|that|which|or|not|no)\b|[,.;!?]|$)/gi;
  for (const m of original.matchAll(re)) {
    const title = m[1].trim().replace(/^(the movie|the show|the anime)\s+/i, '');
    if (title.length >= 2 && f.similar.length < 3) f.similar.push(title);
    text = text.replace(m[0].toLowerCase(), ' ');
  }

  // "no horror", "not too scary", "without romance"
  for (const m of text.matchAll(/\b(?:no|not|without|except|nothing|skip)\s+(?:too\s+|any\s+)?([a-z-]+(?:\s[a-z-]+)?)/g)) {
    const g = genresIn(` ${m[1]} `);
    const mood = MOOD_WORDS.find(([, r]) => r.test(` ${m[1]} `));
    if (mood?.[0] === 'scary') g.push('Horror');
    if (g.length) { f.exclude.push(...g); text = text.replace(m[0], ' '); }
  }

  for (const [k, r] of KIND_WORDS) if (r.test(text)) f.kinds.push(k);
  for (const [code, r] of LANG_WORDS) if (r.test(text)) f.languages.push(code);
  for (const [id, r] of MOOD_WORDS) if (r.test(text)) f.moods.push(id);
  f.genres = genresIn(text).filter((g) => !f.exclude.includes(g));
  f.themes = THEME_WORDS.filter((t) => text.includes(t));
  if (f.languages.includes('ko') && /k-?dramas?/.test(text) && !f.kinds.length) f.kinds.push('series');

  const rt = text.match(/\bunder\s+(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?)\b/);
  if (rt) f.maxRuntime = Math.round(Number(rt[1]) * (rt[2].startsWith('h') ? 60 : 1));
  else if (/\b(short|quick)\b/.test(text)) f.maxRuntime = 100;

  const decade = text.match(/\b(?:(19|20)?(\d)0)'?s\b/);
  if (decade) {
    const start = Number(`${decade[1] || (Number(decade[2]) <= 2 ? '20' : '19')}${decade[2]}0`);
    f.yearFrom = start;
    f.yearTo = start + 9;
  }
  const after = text.match(/\b(?:after|since|from)\s+((?:19|20)\d{2})\b/);
  if (after) f.yearFrom = Number(after[1]);
  const before = text.match(/\bbefore\s+((?:19|20)\d{2})\b/);
  if (before) f.yearTo = Number(before[1]) - 1;
  if (/\b(new|recent|latest|this year)\b/.test(text) && !f.yearFrom) f.yearFrom = year - 3;
  if (/\b(classics?|old)\b/.test(text) && !f.yearTo) f.yearTo = 1999;
  if (/\b(best|acclaimed|top[- ]rated|highly rated|masterpieces?|great)\b/.test(text)) f.minRating = 7.5;

  return dedupe(f);
}

function dedupe(f) {
  for (const k of ['kinds', 'genres', 'exclude', 'languages', 'moods', 'similar', 'themes']) f[k] = [...new Set(f[k])];
  return f;
}

/** Accepts filters from any source (an AI answer, URL params) and keeps only known values. */
export function sanitizeFilters(raw = {}) {
  const f = emptyFilters();
  const arr = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []).map((x) => String(x).trim()).filter(Boolean);
  const genreMap = new Map(GENRES.map((g) => [g.toLowerCase(), g]));
  f.kinds = arr(raw.kinds).filter((k) => ['movie', 'series', 'anime'].includes(k));
  f.genres = arr(raw.genres).map((g) => genreMap.get(g.toLowerCase())).filter(Boolean);
  f.exclude = arr(raw.exclude).map((g) => genreMap.get(g.toLowerCase())).filter(Boolean);
  f.languages = arr(raw.languages).map((l) => l.toLowerCase()).filter(isLanguage);
  f.moods = arr(raw.moods).filter((m) => MOODS.some((x) => x.id === m));
  f.similar = arr(raw.similar).map((s) => s.slice(0, 80)).slice(0, 3);
  f.themes = arr(raw.themes).map((s) => s.toLowerCase().slice(0, 40)).slice(0, 4);
  const num = (v, lo, hi) => (Number.isFinite(Number(v)) && v !== null && v !== '' && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  f.yearFrom = num(raw.yearFrom, 1900, 2100);
  f.yearTo = num(raw.yearTo, 1900, 2100);
  f.maxRuntime = num(raw.maxRuntime, 20, 400);
  f.minRating = num(raw.minRating, 1, 10);
  f.genres = f.genres.filter((g) => !f.exclude.includes(g));
  return dedupe(f);
}

export const hasFilters = (f) => ['kinds', 'genres', 'languages', 'moods', 'similar', 'themes'].some((k) => f[k].length) || f.yearFrom || f.yearTo || f.maxRuntime || f.minRating;

/** How well a title matches the request, 0..1 (hard misses return 0). */
export function queryFit(c, f) {
  const fg = c.f?.genres || [];
  if (f.exclude.some((g) => fg.includes(g))) return 0;
  if (f.kinds.length && !f.kinds.includes(c.kind)) return 0;
  if (f.languages.length && c.f?.language && !f.languages.includes(c.f.language)) return 0;
  if (f.yearFrom && c.year && c.year < f.yearFrom) return 0;
  if (f.yearTo && c.year && c.year > f.yearTo) return 0;
  if (f.maxRuntime && c.kind === 'movie' && c.runtime && c.runtime > f.maxRuntime) return 0;
  if (f.minRating && c.rating && c.rating < f.minRating - 0.3) return 0;
  if (f.genres.length && !f.genres.some((g) => fg.includes(g))) return 0; // asked for sci-fi: only sci-fi
  const parts = [];
  if (f.genres.length) parts.push(f.genres.filter((g) => fg.includes(g)).length / f.genres.length);
  if (f.moods.length) {
    const ms = MOODS.filter((m) => f.moods.includes(m.id));
    parts.push(Math.max(...ms.map((m) => (m.avoid?.some((g) => fg.includes(g)) ? 0 : Math.min(1, m.genres.filter((g) => fg.includes(g)).length / 2)))));
  }
  if (f.themes.length) parts.push((c.f?.themes || []).some((t) => f.themes.some((x) => t.includes(x))) ? 1 : 0.3);
  if (f.similar.length) parts.push(c.because?.length ? 1 : 0.4);
  return parts.length ? parts.reduce((n, x) => n + x, 0) / parts.length : 0.6;
}

