// Small in-memory limiter for expensive per-user calls (AI requests, key tests).
// Per server instance: a soft guard on top of the providers' own limits.
const hits = new Map();

export function allow(id, limit, windowMs) {
  const now = Date.now();
  const recent = (hits.get(id) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(id, recent);
    return false;
  }
  recent.push(now);
  hits.set(id, recent);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return true;
}
