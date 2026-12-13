// End-to-end check of the extension (about 2.5 minutes): a fake Netflix page plays
// a video, the real extension counts it, a local stand-in for /api/track receives
// the event once the 2-minute threshold passes, and the popup's companion data
// (/api/ext) is fetched for the title on screen.
//
//   npm i --no-save playwright && npx playwright install chromium
//   node tests/e2e-extension.cjs
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
(async () => {
  const ext = path.join(__dirname, '..', 'extension');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-e2e-'));
  const received = [];
  const extQueries = [];
  const server = http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer kc_e2e') { res.writeHead(401, cors); return res.end('{}'); }
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/api/ext') {
        extQueries.push(u.searchParams.get('title'));
        res.writeHead(200, { ...cors, 'content-type': 'application/json' });
        const now = u.searchParams.get('title') ? { item_key: 'tmdb:tv:66732', title: u.searchParams.get('title'), match: 90, reasons: [], similar: [] } : null;
        return res.end(JSON.stringify({ now, next: [], taste: { stage: { level: 0, label: 'Getting to know you', titles: 1, note: '' }, top_genre: null, top: [], kinds: [] } }));
      }
      if (req.method === 'POST') {
        const evs = JSON.parse(body).events;
        received.push(...evs);
        res.writeHead(200, { ...cors, 'content-type': 'application/json' });
        return res.end(JSON.stringify({ ok: true, results: evs.map(() => ({ ok: true, item_key: 'tmdb:tv:66732' })) }));
      }
      res.writeHead(200, { ...cors, 'content-type': 'application/json' }); res.end('{"ok":true}');
    });
  }).listen(3200);

  const ctx = await chromium.launchPersistentContext(profile, {
    headless: true, channel: 'chromium', viewport: { width: 1000, height: 700 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--autoplay-policy=no-user-gesture-required'],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const id = sw.url().split('/')[2];
  // Let the install handler write its defaults first, or it can overwrite the token we set
  await sw.evaluate(async () => {
    for (let i = 0; i < 100 && !(await chrome.storage.local.get('apiBase')).apiBase; i++) await new Promise((r) => setTimeout(r, 100));
    await chrome.storage.local.set({ apiBase: 'http://localhost:3200', token: 'kc_e2e' });
  });

  await ctx.route('https://www.netflix.com/**', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Netflix</title>
    <div data-uia="video-title"><h4>Stranger Things</h4><span>S1:E1</span><span>The Vanishing of Will Byers</span></div>
    <canvas id="c" width="640" height="360"></canvas><video id="v" width="640" height="360" autoplay playsinline></video>
    <script>
      const c = document.getElementById('c'), g = c.getContext('2d'); let i = 0;
      setInterval(() => { g.fillStyle = 'hsl(' + (i++ % 360) + ',70%,50%)'; g.fillRect(0, 0, 640, 360); }, 40);
      const v = document.getElementById('v'); v.srcObject = c.captureStream(25); v.muted = false; v.play();
    </script>` }));

  const page = await ctx.newPage();
  await page.goto('https://www.netflix.com/watch/80057281');
  await page.waitForTimeout(20000);
  const state = await page.evaluate(() => { const v = document.querySelector('video'); return { paused: v.paused, muted: v.muted, rs: v.readyState, t: v.currentTime, w: v.videoWidth }; });
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  // the popup reads the active tab; ask the worker directly for the watch tab instead
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.netflix.com/*' }))[0].id);
  const early = await popup.evaluate((t) => chrome.runtime.sendMessage({ type: 'status', tabId: t }), tabId);
  const companion = await popup.evaluate((t) => chrome.runtime.sendMessage({ type: 'companion', tabId: t }), tabId);
  await popup.close();
  console.log('companion:', JSON.stringify({ ok: companion.ok, now: companion.now?.title, queries: extQueries }));
  console.log('video', JSON.stringify(state));
  console.log('after 20s:', JSON.stringify(early.now));

  const deadline = Date.now() + 150000;
  while (!received.length && Date.now() < deadline) await page.waitForTimeout(2000);
  console.log('events received by API:', JSON.stringify(received));
  const badgeText = await sw.evaluate((t) => chrome.action.getBadgeText({ tabId: t }), tabId);
  console.log('toolbar badge:', JSON.stringify(badgeText));
  if (!received.length) console.log('flush now says:', JSON.stringify(await sw.evaluate(() => doFlush())), 'received after:', received.length);
  const { recent, lastSync } = await sw.evaluate(() => chrome.storage.local.get(['recent', 'lastSync']));
  console.log('popup recent:', JSON.stringify(recent), 'synced:', !!lastSync);
  await ctx.close(); server.close();
  const ok = early.now?.title === 'Stranger Things' && companion.ok && companion.now?.title === 'Stranger Things'
    && received.length === 1 && received[0].seconds >= 120
    && received[0].platform === 'netflix' && recent[0]?.matched === true && !!lastSync && badgeText === '✓';
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
