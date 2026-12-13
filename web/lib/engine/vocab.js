// Shared vocabulary for the recommendation engine: one canonical genre list
// (TMDB and MyAnimeList name things differently), moods, and content languages.

export const GENRES = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family',
  'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War',
  'Western', 'Reality', 'Slice of Life', 'Sports', 'Supernatural',
];
const GENRE_SET = new Set(GENRES);

// Source labels → canonical genres. Anything else (MAL "themes" such as
// "Time Travel" or "Isekai") becomes a theme instead of a genre.
const ALIASES = {
  'Sci-Fi & Fantasy': ['Sci-Fi', 'Fantasy'],
  'Action & Adventure': ['Action', 'Adventure'],
  'War & Politics': ['War'],
  'Science Fiction': ['Sci-Fi'],
  Suspense: ['Thriller'],
  Kids: ['Family'],
  Historical: ['History'],
  Military: ['War'],
  'Award Winning': [],
  'TV Movie': [],
  News: [],
  Talk: [],
  Soap: ['Drama'],
};
const HIDDEN_THEMES = new Set(['ecchi', 'erotica', 'hentai', 'adult cast', 'cgdct', 'anthropomorphic']);

export function normalizeGenres(list = []) {
  const genres = new Set();
  const themes = new Set();
  for (const raw of list) {
    const g = String(raw || '').trim();
    if (!g) continue;
    if (GENRE_SET.has(g)) genres.add(g);
    else if (ALIASES[g]) ALIASES[g].forEach((x) => genres.add(x));
    else if (!HIDDEN_THEMES.has(g.toLowerCase())) themes.add(g.toLowerCase());
  }
  return { genres: [...genres], themes: [...themes] };
}

// TMDB discover takes genre ids, and movies and TV use different ones.
export const TMDB_GENRE_IDS = {
  movie: {
    Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18,
    Family: 10751, Fantasy: 14, History: 36, Horror: 27, Music: 10402, Mystery: 9648, Romance: 10749,
    'Sci-Fi': 878, Thriller: 53, War: 10752, Western: 37,
  },
  tv: {
    Action: 10759, Adventure: 10759, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18,
    Family: 10751, Fantasy: 10765, Mystery: 9648, 'Sci-Fi': 10765, War: 10768, Western: 37, Reality: 10764,
  },
};
// MyAnimeList genre ids (Jikan /anime?genres=…)
export const MAL_GENRE_IDS = {
  Action: 1, Adventure: 2, Comedy: 4, Mystery: 7, Drama: 8, Fantasy: 10, Horror: 14, Romance: 22,
  'Sci-Fi': 24, Sports: 30, 'Slice of Life': 36, Supernatural: 37, Thriller: 41,
};

// Keywords that say nothing about taste ("based on novel", end-credit scenes…)
const DULL = /^(based on (novel|book|comic|manga|light novel|video game)|.*credits?stinger|woman director|sequel|remake|duringcreditsstinger|aftercreditsstinger|anime|animation|live action|tv series|miniseries|series|film|movie|adaptation|manga|original|award winning|3d|imax)$/;
export const usefulTheme = (t) => t && t.length > 2 && t.length < 40 && !DULL.test(t);

export const MOODS = [
  { id: 'feelgood', label: 'Feel-good', genres: ['Comedy', 'Family', 'Romance', 'Animation', 'Slice of Life'], avoid: ['Horror', 'War'], themes: ['friendship', 'feel-good', 'iyashikei', 'found family'] },
  { id: 'mindbending', label: 'Mind-bending', genres: ['Sci-Fi', 'Mystery', 'Thriller'], themes: ['time travel', 'twist ending', 'parallel world', 'psychological', 'dream', 'nonlinear timeline'] },
  { id: 'dark', label: 'Dark & intense', genres: ['Crime', 'Thriller', 'Horror', 'War', 'Drama'], avoid: ['Family'], themes: ['revenge', 'dystopia', 'serial killer', 'gore', 'survival'] },
  { id: 'light', label: 'Light & easy', genres: ['Comedy', 'Family', 'Animation', 'Slice of Life'], avoid: ['Horror', 'War'], maxRuntime: 110 },
  { id: 'epic', label: 'Epic', genres: ['Adventure', 'Fantasy', 'Action', 'History', 'Sci-Fi'], themes: ['epic', 'quest', 'kingdom', 'space opera'] },
  { id: 'romantic', label: 'Romantic', genres: ['Romance'], themes: ['love', 'love polygon', 'romantic subtext'] },
  { id: 'scary', label: 'Scary', genres: ['Horror', 'Supernatural'], themes: ['ghost', 'haunted house', 'vampire'] },
  { id: 'thoughtful', label: 'Thought-provoking', genres: ['Drama', 'Documentary', 'History'], themes: ['based on true story', 'philosophy', 'biography', 'social commentary'] },
];
export const moodById = (id) => MOODS.find((m) => m.id === id) || null;

// Content languages people actually look for (TMDB uses ISO 639-1, "cn" = Cantonese).
export const LANGUAGES = [
  ['en', 'English'], ['hi', 'Hindi'], ['ja', 'Japanese'], ['ko', 'Korean'], ['es', 'Spanish'],
  ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'], ['kn', 'Kannada'], ['bn', 'Bengali'],
  ['mr', 'Marathi'], ['pa', 'Punjabi'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'],
  ['pt', 'Portuguese'], ['zh', 'Mandarin'], ['cn', 'Cantonese'], ['th', 'Thai'], ['tr', 'Turkish'],
  ['id', 'Indonesian'], ['ar', 'Arabic'], ['ru', 'Russian'], ['da', 'Danish'], ['sv', 'Swedish'],
  ['no', 'Norwegian'], ['pl', 'Polish'], ['nl', 'Dutch'],
];
const LANG_NAME = Object.fromEntries(LANGUAGES);
export const languageName = (code) => LANG_NAME[code] || (code ? code.toUpperCase() : '');
export const isLanguage = (code) => code in LANG_NAME;

// Milestones for the taste profile: honest about how much 5 titles can tell.
export const STAGES = [
  { min: 0, level: 0, label: 'Getting to know you', note: 'Watch or add 5 titles for a first taste profile.' },
  { min: 5, level: 1, label: 'Preliminary', note: 'A first sketch from a handful of titles. Expect it to change.' },
  { min: 10, level: 2, label: 'Early', note: 'Early genre preferences and recurring themes.' },
  { min: 25, level: 3, label: 'Developing', note: 'Subgenres, people and languages start to show.' },
  { min: 50, level: 4, label: 'Reliable', note: 'Enough history for a dependable profile. It keeps learning.' },
];
export function stageFor(titles) {
  let i = 0;
  while (i + 1 < STAGES.length && titles >= STAGES[i + 1].min) i += 1;
  const s = STAGES[i];
  const next = STAGES[i + 1] || null;
  return { ...s, titles, next: next ? next.min : null, progress: next ? (titles - s.min) / (next.min - s.min) : 1 };
}

// People are stored with a role prefix: d = director/creator, a = actor, s = studio.
export const ROLE = { d: 'director', a: 'actor', s: 'studio' };
export const personName = (p) => String(p).slice(2);
export const personRole = (p) => ROLE[String(p)[0]] || 'actor';
