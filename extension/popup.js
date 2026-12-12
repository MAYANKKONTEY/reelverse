const $ = (id) => document.getElementById(id);
const SUPPORTED = /(^|\.)(netflix\.com|primevideo\.com|youtube\.com|crunchyroll\.com|amazon\.(com|in|co\.uk|de))$/;
const send = (msg) => chrome.runtime.sendMessage(msg);
const fmt = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : `${Math.max(1, Math.round(s / 60))}m`);

let activeTab = null;
let state = null;

async function render() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state = await send({ type: 'status', tabId: activeTab?.id });
  const { settings, now, recent, queued, lastSync, authError } = state;

  // connection pill
  const conn = $('conn');
  conn.className = 'pill ' + (authError ? 'bad' : settings.hasToken ? 'ok' : '');
  conn.textContent = authError ? 'token rejected' : settings.hasToken ? 'connected' : 'not connected';

  $('setup').hidden = settings.hasToken && !authError && !render.editing;
  $('actions').hidden = !settings.hasToken;
  $('apiBase').value ||= settings.apiBase;
  $('paused').checked = settings.paused;

  // now watching
  if (now) {
    $('nowTitle').textContent = now.title;
    const counted = now.total >= now.threshold;
    $('nowSub').textContent = `${now.platform}${now.subtitle ? ' · ' + now.subtitle : ''} · ${fmt(now.total)}${
      settings.paused ? ' · paused' : counted ? ' · ✓ counted' : ` · counts after ${fmt(now.threshold)}`}`;
    $('nowBar').style.width = `${Math.min(100, (now.total / now.threshold) * 100)}%`;
  } else {
    $('nowTitle').textContent = 'Nothing playing';
    $('nowSub').textContent = 'Play a movie, episode or anime and it will show up here.';
    $('nowBar').style.width = '0%';
  }

  // recent
  $('recent').innerHTML = '';
  if (!recent.length) $('recent').innerHTML = '<li class="sub">Nothing yet. Press play on something.</li>';
  for (const r of recent) {
    const li = document.createElement('li');
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = r.title;
    const m = document.createElement('span');
    m.className = 'm';
    m.textContent = `${fmt(r.seconds)} ${r.matched === true ? '✓' : r.matched === false ? '?' : '…'}`;
    m.title = r.matched === true ? 'Matched' : r.matched === false ? "Couldn't match this title" : 'Waiting to sync';
    li.append(t, m);
    $('recent').append(li);
  }

  $('sync').textContent = queued ? `${queued} waiting to sync` : lastSync ? `synced ${new Date(lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';

  // custom site
  let url;
  try { url = new URL(activeTab?.url || ''); } catch { url = null; }
  const web = url && /^https?:$/.test(url.protocol);
  const host = url?.hostname.replace(/^www\./, '');
  const custom = web && settings.customSites.includes(url.origin);
  $('siteCard').hidden = !web || SUPPORTED.test(host) || url.origin === new URL(settings.apiBase).origin;
  if (web) {
    $('siteText').textContent = custom ? `Tracking ${host}.` : `${host} isn't tracked. Add it if you watch shows here.`;
    $('siteBtn').textContent = custom ? 'Stop tracking this site' : 'Track this site';
  }
}

$('save').onclick = async () => {
  const msg = $('setupMsg');
  let apiBase = $('apiBase').value.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(apiBase)) apiBase = 'https://' + apiBase;
  const token = $('token').value.trim();
  if (!/^(kc|rv)_/.test(token)) { msg.className = 'msg err'; msg.textContent = 'Tokens start with kc_ (copy it from the dashboard).'; return; }
  await chrome.storage.local.set({ apiBase, token });
  msg.className = 'msg';
  msg.textContent = 'Testing…';
  const r = await send({ type: 'test' });
  msg.className = 'msg ' + (r.ok ? 'ok' : 'err');
  msg.textContent = r.ok ? 'Connected ✓' : r.reason;
  if (r.ok) { render.editing = false; $('token').value = ''; }
  render();
};

$('open').onclick = () => chrome.tabs.create({ url: state.settings.apiBase.replace(/\/+$/, '') + '/dashboard' });
$('edit').onclick = (e) => { e.preventDefault(); render.editing = !render.editing; render(); };
$('paused').onchange = async (e) => { await chrome.storage.local.set({ paused: e.target.checked }); render(); };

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
