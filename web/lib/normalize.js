// Turns messy page titles ("Watch Frieren Episode 5 (Dub) - Crunchyroll")
// into clean, searchable titles ("Frieren").

const PLATFORM_SUFFIX =
  /\s*[|\-–—:]\s*(netflix|prime video|amazon(\.[a-z.]+)?|youtube|crunchyroll|watch on crunchyroll|jiohotstar|hotstar)\s*$/i;

export function extractYear(raw = '') {
  const m = String(raw).match(/\((19\d{2}|20\d{2})\)/);
  return m ? Number(m[1]) : null;
}

export function cleanTitle(raw = '') {
  let t = String(raw)
    .normalize('NFKC')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

  t = t.replace(/^\(\d+\)\s*/, '');                       // YouTube "(3) " notification count
  t = t.replace(/^(prime video|netflix)\s*:\s*/i, '');
  t = t.replace(/^(watch|now playing|playing|stream)\s*:?\s+/i, '');

  // Strip platform suffixes and "… online free on X"-style tails (repeat: titles can stack them).
  for (let i = 0; i < 3; i++) t = t.replace(PLATFORM_SUFFIX, '');
  t = t.replace(/\s+(watch\s+)?online\b.*$/i, '').replace(/\s+for free\b.*$/i, '');

  // Episode / season markers and everything after them.
  t = t.replace(/\s*[,:\-–—|]?\s*\bS\d{1,2}\s*[:.]?\s*E\d{1,4}\b.*$/i, '');
  t = t.replace(/\s*[,:\-–—|]?\s*\b(season|series|part|cour)\s*\d+\b.*$/i, '');
  t = t.replace(/\s*[,:\-–—|]?\s*\b(episode|ep\.?)\s*\d+\b.*$/i, '');

  t = t.replace(/\s*[([]?\b(english|hindi|japanese)?\s*(dub|sub|dubbed|subbed)\b[)\]]?/gi, ' ');
  t = t.replace(/\b(official\s+(trailer|teaser|clip)|full\s+movie|trailer|hd|4k|1080p|720p)\b/gi, ' ');
  t = t.replace(/\((19\d{2}|20\d{2})\)/g, ' ');

  return t.replace(/\s+/g, ' ').replace(/^[\s\-–—|:,."']+|[\s\-–—|:,."']+$/g, '').trim();
}

export function normKey(t = '') {
  return String(t)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function bigrams(s) {
  const out = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

// Dice coefficient on character bigrams, 0..1
export function similarity(a, b) {
  const x = normKey(a).replace(/ /g, '');
  const y = normKey(b).replace(/ /g, '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const A = bigrams(x);
  const B = bigrams(y);
  let overlap = 0;
  for (const [g, n] of A) overlap += Math.min(n, B.get(g) || 0);
  return (2 * overlap) / (x.length - 1 + (y.length - 1));
}
