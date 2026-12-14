const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
const fmt = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.max(1, Math.round(s / 60))}m`);
const KIND = { movie: 'Movie', series: 'Series', anime: 'Anime' };
const SITE = { netflix: 'Netflix', prime: 'Prime Video', youtube: 'YouTube', crunchyroll: 'Crunchyroll' };

// Sites tracked out of the box, read from the manifest so there's one list.
const BUILT_IN = chrome.runtime.getManifest().content_scripts
  .flatMap((c) => c.matches).map((m) => m.replace(/^\*:\/\/\*\./, '').replace(/\/\*$/, ''));
const builtIn = (host) => BUILT_IN.some((d) => host === d || host.endsWith('.' + d));

let activeTab = null;
let state = null;
let comp = null;        // last companion answer: { ok, now, next, taste, reason, offline }
let compFor = null;     // the title it was fetched for
let editing = false;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function pickItem(p) {
  const li = el('li', 'pick');
  li.tabIndex = 0;
  li.title = 'Open details';
  if (p.poster) { const img = el('img', 'thumb'); img.src = p.poster; img.alt = ''; li.append(img); } else li.append(el('div', 'thumb'));
  const body = el('div', 'pick-body');
  const top = el('div', 'pick-top');
  top.append(el('span', 't', p.title));
  if (p.match != null) top.append(el('span', 'match', `${p.match}`));
  body.append(top, el('div', 'meta', [p.year, KIND[p.kind]].filter(Boolean).join(' · ')));
  if (p.reason) body.append(el('div', 'why', p.reason));
  li.append(body);
  const open = () => p.url && chrome.tabs.create({ url: p.url });
  li.onclick = open;
  li.onkeydown = (e) => { if (e.key === 'Enter') open(); };
  return li;
}

function renderPicks(listId, cardId, picks) {
  const ul = $(listId);
  ul.replaceChildren(...(picks || []).map(pickItem));
  $(cardId).hidden = !picks?.length;
}

function renderCompanion() {
  const c = comp || {};
  const now = c.now;

  // what's on screen, as your taste engine sees it
  $('nowMatch').hidden = !now;
  $('nowActions').hidden = !now;
  $('nowPoster').hidden = !now?.poster;
  if (now) {
    if (now.poster) $('nowPoster').src = now.poster;
    $('nowScore').textContent = `MATCH ${now.match}`;
    $('nowReason').textContent = now.reasons?.[0] || now.reason || '';
    const save = $('saveBtn');
    save.textContent = now.saved ? save.dataset.on : save.dataset.off;
    save.classList.toggle('on', !!now.saved);
    $('likeBtn').classList.toggle('on', now.signal === 1);
    $('dislikeBtn').classList.toggle('on', now.signal === -1);
  }
  const similar = now?.similar?.slice(0, 3) || [];
  renderPicks('similar', 'similarCard', similar);
  renderPicks('next', 'nextCard', c.next?.filter((p) => !similar.some((x) => x.item_key === p.item_key)));

  // taste: the genre you like most, after 5 titles
  const t = c.taste;
  $('tasteCard').hidden = !t;
  if (t) {
    $('lvl').textContent = `LVL ${t.stage.level} · ${t.stage.label}`;
    const top = $('topGenre');
    top.replaceChildren();
    if (t.top_genre) top.append(el('span', 'k', 'You like most'), el('b', null, t.top_genre));
    else top.append(el('span', 'k', `${t.stage.titles} of 5 titles`), el('b', 'soon', 'Soon'));
    const genres = t.stage.level >= 1 ? t.top || [] : [];
    const max = Math.max(1, ...genres.map((g) => g.share));
    $('genres').replaceChildren(...genres.map((g) => {
      const li = el('li');
      const bar = el('span', 'gbar');
      const fill = el('i');
      fill.style.width = `${Math.max(4, (g.share / max) * 100)}%`;
      bar.append(fill);
      li.append(el('span', 'gname', g.name), bar, el('span', 'gpct', `${Math.round(g.share)}%`));
      return li;
    }));
    const kinds = (t.kinds || []).filter((k) => k.titles).map((k) => `${KIND[k.kind]} ${Math.round(k.share)}%`).join(' · ');
    $('tasteNote').textContent = t.stage.level >= 1 ? kinds : t.stage.note;
  }
}

let loading = false;
async function loadCompanion(fresh = false) {
  if (loading || !state?.settings.hasToken || state.authError) return;
  loading = true;
  compFor = state.now?.title || '';
  try {
    comp = await send({ type: 'companion', tabId: activeTab?.id, fresh });
  } finally {
    loading = false;
  }
  renderCompanion();
  renderConn();
}

function renderConn() {
  const { settings, authError } = state;
  const conn = $('conn');
  const offline = comp && !comp.ok && comp.offline;
  conn.className = 'pill ' + (authError ? 'bad' : !settings.hasToken ? '' : offline ? 'warn' : 'ok');
  conn.textContent = authError ? 'token rejected' : !settings.hasToken ? 'not connected' : offline ? 'offline' : 'connected';
}

async function render() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state = await send({ type: 'status', tabId: activeTab?.id });
  const { settings, now, recent, queued, lastSync, authError } = state;
  renderConn();

  const connected = settings.hasToken && !authError;
  $('setup').hidden = connected && !editing;
  $('privacy').hidden = !editing;
  $('actions').hidden = !connected;
  $('apiBase').value ||= settings.apiBase;
  $('paused').checked = settings.paused;

  if (now) {
    $('nowTitle').textContent = now.title;
    const counted = now.total >= now.threshold;
    $('nowSub').textContent = `${SITE[now.platform] || now.platform}${now.subtitle ? ' · ' + now.subtitle : ''} · ${fmt(now.total)}${
      settings.paused ? ' · paused' : counted ? ' · ✓ counted' : ` · counts after ${fmt(now.threshold)}`}`;
    $('nowBar').style.width = `${Math.min(100, (now.total / now.threshold) * 100)}%`;
  } else {
    $('nowTitle').textContent = 'Nothing playing';
    $('nowSub').textContent = 'Play a movie, episode or anime and it shows up here.';
    $('nowBar').style.width = '0%';
  }
  if (connected && (comp === null || (now?.title || '') !== compFor)) loadCompanion();

  $('recent').replaceChildren(...(recent.length ? recent.map((r) => {
    const li = el('li');
    const m = el('span', 'm', `${fmt(r.seconds)} ${r.matched === true ? '✓' : r.matched === false ? '?' : '…'}`);
    m.title = r.matched === true ? 'Matched and in your history' : r.matched === false ? "Couldn't match this title. Fix it in History on the dashboard." : 'Waiting to sync';
    li.append(el('span', 't', r.title), m);
    return li;
  }) : [el('li', 'sub', 'Nothing yet. Press play on something.')]));

  $('sync').textContent = queued ? `${queued} waiting to sync`
    : lastSync ? `synced ${new Date(lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';

  let url;
  try { url = new URL(activeTab?.url || ''); } catch { url = null; }
  const web = url && /^https?:$/.test(url.protocol);
  const host = url?.hostname.replace(/^www\./, '');
  const custom = web && settings.customSites.includes(url.origin);
  let dashboard = null;
  try { dashboard = new URL(settings.apiBase).origin; } catch { /* not set yet */ }
  $('siteCard').hidden = !web || builtIn(host) || url.origin === dashboard;
  if (web) {
    $('siteText').textContent = custom ? `Tracking ${host}.` : `${host} isn't tracked. Add it if you watch shows here.`;
    $('siteBtn').textContent = custom ? 'Stop tracking this site' : 'Track this site';
  }
}

async function act(action) {
  const now = comp?.now;
  if (!now) return;
  const r = await send({ type: 'rate', action, itemKey: now.item_key });
  if (!r.ok) { $('nowReason').textContent = r.reason; return; }
  if (action === 'save' || action === 'unsave') now.saved = action === 'save';
  else now.signal = action === 'like' ? 1 : action === 'dislike' ? -1 : 0;
  renderCompanion();
  loadCompanion(true); // your picks change with every signal
}

$('saveBtn').onclick = () => act(comp?.now?.saved ? 'unsave' : 'save');
$('likeBtn').onclick = () => act(comp?.now?.signal === 1 ? 'clear' : 'like');
$('dislikeBtn').onclick = () => act(comp?.now?.signal === -1 ? 'clear' : 'dislike');

$('save').onclick = async () => {
  const msg = $('setupMsg');
  let apiBase = $('apiBase').value.trim().replace(/\/+$/, '');
  // No scheme typed: local dev servers are plain http, everything else https.
  if (!/^https?:\/\//.test(apiBase)) apiBase = (/^(localhost|127\.0\.0\.1)(:|$)/.test(apiBase) ? 'http://' : 'https://') + apiBase;
  const token = $('token').value.trim();
  if (!/^(kc|rv)_/.test(token)) { msg.className = 'msg err'; msg.textContent = 'Tokens start with kc_ (copy it from the dashboard).'; return; }
  await chrome.storage.local.set({ apiBase, token });
  msg.className = 'msg';
  msg.textContent = 'Testing…';
  const r = await send({ type: 'test' });
  msg.className = 'msg ' + (r.ok ? 'ok' : 'err');
  msg.textContent = r.ok ? 'Connected ✓' : r.reason;
  if (r.ok) { editing = false; $('token').value = ''; comp = null; }
  render();
};

$('open').onclick = () => chrome.tabs.create({ url: state.settings.apiBase.replace(/\/+$/, '') + '/dashboard' });
$('edit').onclick = (e) => { e.preventDefault(); editing = !editing; render(); };
$('paused').onchange = async (e) => { await chrome.storage.local.set({ paused: e.target.checked }); render(); };
$('forget').onclick = async () => { await send({ type: 'forget' }); render(); };

$('siteBtn').onclick = async () => {
  const origin = new URL(activeTab.url).origin;
  if (state.settings.customSites.includes(origin)) {
    await send({ type: 'removeSite', origin });
  } else {
    // Must be requested from the popup (needs the user's click)
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) return;
    await send({ type: 'addSite', origin, tabId: activeTab.id });
  }
  render();
};

render();
setInterval(render, 2000);
