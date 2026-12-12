// Canonical metadata for one title. Clients only ever send an item_key; titles,
// posters and genres always come from TMDB/MyAnimeList, so nobody can plant fake metadata.
import { ITEM_KEY_RE, toItemRow } from './db.js';
import { tmdbDetails } from './tmdb.js';
import { animeById } from './jikan.js';

export function parseItemKey(key) {
  if (!ITEM_KEY_RE.test(key || '')) return null;
  const parts = key.split(':');
  return parts[0] === 'mal'
    ? { source: 'mal', id: parts[1] }
    : { source: 'tmdb', type: parts[1], id: parts[2] };
}

export async function fetchItem(key) {
  const k = parseItemKey(key);
  if (!k) return null;
  return k.source === 'mal' ? animeById(k.id) : tmdbDetails(k.type, k.id);
}

// Returns the stored row, fetching + saving it first if we've never seen it.
export async function getItem(db, key) {
  if (!parseItemKey(key)) return null;
  const { data } = await db.from('items').select('*').eq('item_key', key).maybeSingle();
  if (data) return data;
  const item = await fetchItem(key);
  if (!item || item.item_key !== key) return null;
  const row = toItemRow(item);
  const { error } = await db.from('items').upsert(row);
  if (error) throw error;
  return row;
}
