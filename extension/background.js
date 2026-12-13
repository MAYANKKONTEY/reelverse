// Joins title + playback pulses per tab, counts real watch time,
// and syncs finished chunks to the KONTEYcaty API (queued, retried, offline-safe).

const DEFAULTS = { apiBase: 'http://localhost:3000', token: '', paused: false, customSites: [] };
const TICK = 5;                                   // seconds per pulse
const THRESHOLD = { youtube: 300, default: 120 }; // must watch this long before it counts
const SEND_EVERY = 60;                            // then send a heartbeat every 60s of playback

const tabs = new Map(); // tabId -> session

const getSettings = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) });
const apiUrl = (s, path) => s.apiBase.replace(/\/+$/, '') + path;
const threshold = (platform) => THRESHOLD[platform] || THRESHOLD.default;

chrome.runtime.onInstalled.addListener(async () => {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  await chrome.storage.local.set({ ...DEFAULTS, ...s });
  chrome.alarms.create('flush', { periodInMinutes: 1 });
});
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('flush', { periodInMinutes: 1 }));
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'flush') flushQueue(); });

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const st = tabs.get(tabId);
  tabs.delete(tabId);
  if (st) await closeSession(st);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {
    case 'pulse':
      if (sender.tab) onPulse(msg, sender.tab).catch(console.error);
      return false;
    case 'status':
      status(msg.tabId).then(sendResponse);
      return true;
    case 'flush':
      flushQueue().then(sendResponse);
      return true;
    case 'test':
      testConnection().then(sendResponse);
      return true;
    case 'companion':
      companion(msg.tabId, msg.fresh).then(sendResponse);
      return true;
    case 'rate':
      rate(msg.action, msg.itemKey).then(sendResponse);
      return true;
    case 'forget':
      chrome.storage.local.set({ recent: [], companion: null }).then(() => sendResponse({ ok: true }));
      return true;
    case 'addSite':
      addSite(msg.origin, msg.tabId).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    case 'removeSite':
      removeSite(msg.origin).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    default:
      return false;
  }
});

/* ---------------- sessions ---------------- */

async function onPulse(msg, tab) {
  let st = tabs.get(tab.id);
  if (!st) { st = { key: null, meta: null, total: 0, unsent: 0, sentAny: false, childAt: 0 }; tabs.set(tab.id, st); }

  if (!msg.top) { // an iframe (e.g. the Crunchyroll player) says a video is playing
    if (msg.playing) st.childAt = Date.now();
    return;
  }

  const meta = msg.meta && msg.meta.title ? msg.meta : null;
  const key = meta ? `${meta.platform}|${meta.title}` : null;
  if (key !== st.key) {
    await closeSession(st);
    Object.assign(st, { key, meta, total: 0, unsent: 0, sentAny: false });
    badge(tab.id, st, null);
  } else if (meta) {
    st.meta = meta; // episode subtitle may change on autoplay
  }
  if (!meta) return;

  const s = await getSettings();
  if (s.paused) { badge(tab.id, st, 'paused'); return; }

  // Fallback for players in iframes we can't see into: the tab is making sound
  const playing = msg.playing || Date.now() - st.childAt < 8000 || tab.audible === true;
  if (!playing) return;

  st.total += TICK;
  st.unsent += TICK;
  st.lastPlayedAt = Date.now();
  badge(tab.id, st, st.total >= threshold(meta.platform) ? 'counted' : 'counting');
  if (st.total >= threshold(meta.platform) && st.unsent >= (st.sentAny ? SEND_EVERY : 0)) await emit(st);
}

// Toolbar badge for this tab: • while a title is being timed, ✓ once it counts, II when paused.
const BADGES = {
  counting: { text: '•', color: '#0466c8', title: (m) => `KONTEYcaty: timing “${m.title}”. It counts after ${Math.round(threshold(m.platform) / 60)} min.` },
  counted: { text: '✓', color: '#16a34a', title: (m) => `KONTEYcaty: “${m.title}” is in your history.` },
  paused: { text: 'II', color: '#5c677d', title: () => 'KONTEYcaty: tracking is paused.' },
};
function badge(tabId, st, state) {
  if (st.badge === state) return;
  st.badge = state;
  const b = BADGES[state];
  chrome.action.setBadgeText({ tabId, text: b ? b.text : '' }).catch(() => {});
  if (b) chrome.action.setBadgeBackgroundColor({ tabId, color: b.color }).catch(() => {});
  chrome.action.setTitle({ tabId, title: b ? b.title(st.meta || {}) : 'KONTEYcaty' }).catch(() => {});
}

async function closeSession(st) {
  if (st.meta && st.total >= threshold(st.meta.platform)) await emit(st);
}

async function emit(st) {
  if (!st.unsent || !st.meta) return;
  const { title, subtitle = '', platform, url = '' } = st.meta;
  const seconds = st.unsent;
  st.unsent = 0;
  st.sentAny = true;
  await enqueue({ title, subtitle, platform, url, seconds, at: new Date().toISOString() });
  await addRecent({ title, platform, seconds });
}

/* ---------------- queue + sync ---------------- */

async function enqueue(ev) {
  const { queue = [] } = await chrome.storage.local.get('queue');
  queue.push(ev);
  await chrome.storage.local.set({ queue: queue.slice(-500) });
  flushQueue();
}

let flushing = null;
function flushQueue() {
  if (!flushing) flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}

// Calls your dashboard with the extension token. Never throws.
async function api(path, { method = 'GET', body } = {}) {
  const s = await getSettings();
  if (!s.token) return { ok: false, reason: 'Not connected yet' };
  try {
    const res = await fetch(apiUrl(s, path), {
      method,
      headers: { authorization: `Bearer ${s.token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await chrome.storage.local.set({ authError: true });
      return { ok: false, reason: 'Token rejected. Generate a new one on the dashboard.' };
    }
    if (!res.ok) return { ok: false, reason: data.error || `Server error ${res.status}` };
    return { ok: true, data };
  } catch {
    return { ok: false, reason: `Can't reach ${s.apiBase}`, offline: true };
  }
}

async function doFlush() {
  const { queue = [] } = await chrome.storage.local.get('queue');
  if (!queue.length) return { ok: true, sent: 0 };

  const batch = queue.slice(0, 50);
  const r = await api('/api/track', { method: 'POST', body: { events: batch } });
  if (!r.ok) return r;

  const { queue: latest = [] } = await chrome.storage.local.get('queue');
  await chrome.storage.local.set({ queue: latest.slice(batch.length), lastSync: Date.now(), authError: false });
  await markMatched(batch, r.data.results || []);
  if (latest.length > batch.length) setTimeout(flushQueue, 500);
  return { ok: true, sent: batch.length };
}

async function testConnection() {
  const r = await api('/api/track');
  if (!r.ok) return r;
  await chrome.storage.local.set({ authError: false });
  flushQueue();
  return { ok: true };
}

/* ---------------- companion: picks for the popup ---------------- */

// One request per title per minute at most; the popup asks every time it opens.
const companionCache = new Map(); // `${platform}|${title}` -> { at, data }

async function companion(tabId, fresh) {
  const meta = tabs.get(tabId)?.meta;
  const key = meta ? `${meta.platform}|${meta.title}` : '';
  const hit = companionCache.get(key);
  if (!fresh && hit && Date.now() - hit.at < 60e3) return { ok: true, ...hit.data };

  const query = meta ? `?${new URLSearchParams({ title: meta.title, platform: meta.platform })}` : '';
  const r = await api('/api/ext' + query);
  if (!r.ok) {
    // Show the last picks we had rather than an empty popup
    const { companion: saved } = await chrome.storage.local.get('companion');
    return { ...r, ...(saved || {}), now: null };
  }
  if (companionCache.size > 50) companionCache.clear();
  companionCache.set(key, { at: Date.now(), data: r.data });
  await chrome.storage.local.set({ companion: { next: r.data.next, taste: r.data.taste } });
  return { ok: true, ...r.data };
}

async function rate(action, itemKey) {
  const r = await api('/api/ext', { method: 'POST', body: { action, item_key: itemKey } });
  if (r.ok) companionCache.clear();
  return r;
}

/* ---------------- popup data ---------------- */

async function addRecent({ title, platform, seconds }) {
  const { recent = [] } = await chrome.storage.local.get('recent');
  const i = recent.findIndex((r) => r.title === title && r.platform === platform);
  const entry = i >= 0 ? recent.splice(i, 1)[0] : { title, platform, seconds: 0, matched: null };
  entry.seconds += seconds;
  entry.at = Date.now();
  recent.unshift(entry);
  await chrome.storage.local.set({ recent: recent.slice(0, 20) });
}

async function markMatched(batch, results) {
  const { recent = [] } = await chrome.storage.local.get('recent');
  batch.forEach((ev, i) => {
    const r = recent.find((x) => x.title === ev.title && x.platform === ev.platform);
    if (r && results[i]?.ok) r.matched = !!results[i].item_key;
  });
  await chrome.storage.local.set({ recent });
}

async function status(tabId) {
  const st = tabs.get(tabId);
  const s = await getSettings();
  const { queue = [], recent = [], lastSync = null, authError = false } =
    await chrome.storage.local.get(['queue', 'recent', 'lastSync', 'authError']);
  return {
    settings: { apiBase: s.apiBase, hasToken: !!s.token, paused: s.paused, customSites: s.customSites },
    now: st?.meta
      ? { ...st.meta, total: st.total, threshold: threshold(st.meta.platform), playing: Date.now() - (st.lastPlayedAt || 0) < 8000 }
      : null,
    queued: queue.length,
    recent: recent.slice(0, 6),
    lastSync,
    authError,
  };
}

/* ---------------- custom sites ---------------- */

const scriptId = (origin) => 'site_' + origin.replace(/[^a-z0-9]/gi, '_');

async function addSite(origin, tabId) {
  const id = scriptId(origin);
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (!existing.length) {
    await chrome.scripting.registerContentScripts([{
      id, matches: [`${origin}/*`], js: ['tracker.js'], allFrames: true, runAt: 'document_idle', persistAcrossSessions: true,
    }]);
  }
  if (tabId) await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['tracker.js'] }).catch(() => {});
  const s = await getSettings();
  if (!s.customSites.includes(origin)) await chrome.storage.local.set({ customSites: [...s.customSites, origin] });
  return { ok: true };
}

async function removeSite(origin) {
  await chrome.scripting.unregisterContentScripts({ ids: [scriptId(origin)] }).catch(() => {});
  await chrome.permissions.remove({ origins: [`${origin}/*`] }).catch(() => {});
  const s = await getSettings();
  await chrome.storage.local.set({ customSites: s.customSites.filter((o) => o !== origin) });
  return { ok: true };
}
