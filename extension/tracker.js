// Runs in every frame of supported sites (and sites you add).
// Top frame: works out WHAT is on screen. Any frame: reports IF a video is playing.
// The background worker joins the two (players often live in iframes).
(() => {
  if (window.__konteycatyTracker) return;
  window.__konteycatyTracker = true;

  const TICK_MS = 5000;
  const host = location.hostname.replace(/^www\./, '');
  const isTop = window === window.top;

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const text = (...sels) => {
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el && clean(el.textContent)) return clean(el.textContent);
    }
    return '';
  };
  const mediaMeta = () => {
    try {
      const m = navigator.mediaSession && navigator.mediaSession.metadata;
      return m ? { title: clean(m.title), artist: clean(m.artist), album: clean(m.album) } : null;
    } catch { return null; }
  };
  const ogTitle = () => clean(document.querySelector('meta[property="og:title"]')?.content);
  // "HIDIVE" or "Netflix" on its own is the site, not the show.
  const labels = host.split('.');
  const brand = (labels.length > 2 && /^(co|com|net|org)$/.test(labels.at(-2)) ? labels.at(-3) : labels.at(-2) || host).replace(/[^a-z0-9]/g, '');
  const meaningful = (t) => {
    const k = clean(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    return k.length >= 2 && k !== brand;
  };

  // Player overlays hide the title a few seconds after you stop moving the mouse,
  // so remember the last title seen on this page.
  const memo = { key: '', title: '', subtitle: '' };
  const pageKey = () => location.pathname + (new URLSearchParams(location.search).get('v') || '');
  function remember(title, subtitle) {
    const key = pageKey();
    if (title) Object.assign(memo, { key, title: clean(title), subtitle: clean(subtitle) });
    return memo.key === key && memo.title ? { title: memo.title, subtitle: memo.subtitle } : null;
  }

  // Site adapters: each one knows where a site shows the title of what's playing.
  // To support a new site, add an entry here and its domain to manifest.json.
  const ADAPTERS = [
    {
      platform: 'netflix',
      hosts: /(^|\.)netflix\.com$/,
      read() {
        if (!location.pathname.startsWith('/watch')) return null;
        const box = document.querySelector('[data-uia="video-title"]');
        const h = box?.querySelector('h4');
        const title = h ? h.textContent : box?.textContent;
        const sub = h ? [...box.querySelectorAll('span')].map((s) => s.textContent).join(' ') : '';
        return remember(title || mediaMeta()?.title, sub);
      },
    },
    {
      platform: 'prime',
      hosts: /(^|\.)(primevideo\.com|amazon\.(com|in|co\.uk|de))$/,
      read() {
        const t = text('.atvwebplayersdk-title-text');
        const s = text('.atvwebplayersdk-subtitle-text');
        // On amazon.* only trust the video player's own title (shopping pages have videos too)
        return remember(t || (host.includes('primevideo') ? mediaMeta()?.title : ''), s);
      },
    },
    {
      platform: 'youtube',
      hosts: /(^|\.)youtube\.com$/,
      read() {
        if (location.pathname !== '/watch') return null;
        const t = text('h1.ytd-watch-metadata yt-formatted-string', '#title h1') ||
          document.title.replace(/\s*-\s*YouTube\s*$/, '');
        return remember(t, text('#owner #channel-name a', 'ytd-channel-name a'));
      },
    },
    {
      platform: 'crunchyroll',
      hosts: /(^|\.)crunchyroll\.com$/,
      read() {
        if (!location.pathname.includes('/watch/')) return null;
        const series = text('a.show-title-link h4', '[data-t="show-title-link"] h4', 'a.show-title-link');
        const episode = text('h1.title', '[data-t="episode-title"]');
        const fallback = (ogTitle() || document.title).replace(/\s*-\s*Watch on Crunchyroll\s*$/i, '');
        return remember(series || fallback, episode);
      },
    },
  ];
  // Sites you added yourself: the page title is usually "Watch <Show> Episode 5 …"
  const GENERIC = {
    platform: host,
    read() {
      const m = mediaMeta();
      return remember([ogTitle(), document.title, m?.title].find(meaningful) || '', m?.artist);
    },
  };
  const adapter = ADAPTERS.find((a) => a.hosts.test(host)) || GENERIC;
  const { platform } = adapter;

  function videoPlaying() {
    for (const v of document.querySelectorAll('video')) {
      const big = (v.videoWidth || v.clientWidth) >= 320;
      if (!v.paused && !v.ended && v.readyState > 2 && v.currentTime > 0 && !v.muted && big) return true;
    }
    return false;
  }

  let hadMeta = false;
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) { clearInterval(timer); return; } // extension was reloaded
    const playing = videoPlaying();
    let meta = null;
    if (isTop) {
      try {
        const m = adapter.read();
        if (m && m.title) meta = { ...m, platform, url: location.href.split('#')[0] };
      } catch { /* site changed its markup; ignore this tick */ }
    }
    // Stay quiet unless there's something to say
    if (isTop ? !(meta || playing || hadMeta) : !playing) return;
    hadMeta = !!meta;
    chrome.runtime.sendMessage({ type: 'pulse', top: isTop, playing, meta }).catch(() => {});
  }, TICK_MS);
})();
