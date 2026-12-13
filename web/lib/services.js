// Streaming services people can tick as "mine". Matched against provider names
// from JustWatch (via TMDB) and the streaming links MyAnimeList lists.
export const SERVICES = [
  { id: 'netflix', name: 'Netflix', re: /netflix/i },
  { id: 'prime', name: 'Prime Video', re: /prime video/i },
  { id: 'hotstar', name: 'JioHotstar', re: /hotstar/i },
  { id: 'disney', name: 'Disney+', re: /disney\s*(\+|plus)/i },
  { id: 'crunchyroll', name: 'Crunchyroll', re: /crunchyroll/i },
  { id: 'apple', name: 'Apple TV+', re: /apple tv\s*(\+|plus)/i },
  { id: 'max', name: 'Max', re: /^(hbo )?max\b|hbo max/i },
  { id: 'hulu', name: 'Hulu', re: /hulu/i },
  { id: 'youtube', name: 'YouTube', re: /youtube/i },
  { id: 'zee5', name: 'ZEE5', re: /zee5/i },
  { id: 'sonyliv', name: 'SonyLIV', re: /sony\s*liv/i },
  { id: 'hidive', name: 'HIDIVE', re: /hidive/i },
  { id: 'mubi', name: 'MUBI', re: /mubi/i },
  { id: 'paramount', name: 'Paramount+', re: /paramount/i },
  { id: 'peacock', name: 'Peacock', re: /peacock/i },
];

// Rent/Buy doesn't count as "on my services": you'd still have to pay for it.
const INCLUDED = new Set(['Stream', 'Free', 'Free with ads']);

export const isIncluded = (offer) => INCLUDED.has(offer?.type);

/** Services from `mine` (ids) that include this title. */
export function servicesFor(offers = [], mine = []) {
  const picked = SERVICES.filter((s) => mine.includes(s.id));
  return picked.filter((s) => offers.some((o) => isIncluded(o) && s.re.test(o.name || '')));
}

/** Up to `n` offers you can watch without renting or buying. */
export const includedOffers = (offers = [], n = 3) => offers.filter(isIncluded).slice(0, n);
