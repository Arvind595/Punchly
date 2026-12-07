// BEGIN GENERATED ASSETS
const RELEASE = 43;
const CACHE_NAME = 'punchly-static-v43-e7b414f1aeb4';
const APP_ASSETS = [
  "./LICENSE",
  "./analytics-frame.html",
  "./assets/avatar-coffee.svg",
  "./assets/avatar-fern.svg",
  "./assets/avatar-fox.svg",
  "./assets/avatar-orbit.svg",
  "./assets/avatar-whale.svg",
  "./assets/favicon-32.png",
  "./assets/favicon.svg",
  "./assets/fonts/comic-neue-bold.woff",
  "./assets/fonts/comic-neue-regular.woff",
  "./assets/fonts/delius-regular.woff2",
  "./assets/fonts/fredoka-variable.woff2",
  "./assets/fonts/handlee-regular.woff2",
  "./assets/fonts/itim-regular.woff2",
  "./assets/fonts/mali-bold.woff2",
  "./assets/fonts/mali-regular.woff2",
  "./assets/fonts/manrope-bold.woff",
  "./assets/fonts/manrope-regular.woff",
  "./assets/fonts/nunito-bold.woff",
  "./assets/fonts/nunito-regular.woff",
  "./assets/fonts/playpen-sans-bold.woff",
  "./assets/fonts/playpen-sans-regular.woff",
  "./assets/fonts/sora-variable.woff2",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-circle-192.png",
  "./assets/icon-circle-512.png",
  "./assets/logo.svg",
  "./assets/punch-countryside.jpg",
  "./assets/punch-holiday.jpg",
  "./assets/punchly-install-circle-192.png",
  "./assets/punchly-install-circle-512.png",
  "./assets/punchly-install-maskable-192.png",
  "./assets/punchly-install-maskable-512.png",
  "./assets/punchly-neon.svg",
  "./css/style.css?v=7b404c040409",
  "./js/app-tools.js?v=61a3e32024d8",
  "./js/app.js?v=6732c350d804",
  "./js/attendance.js?v=ba6e73af5471",
  "./js/audit.js?v=e05731d35e15",
  "./js/backup-crypto.js?v=00305fc4a79f",
  "./js/calendar-file.js?v=0df3c1bd0e50",
  "./js/charts.js?v=8c8da8e5878f",
  "./js/export-delivery.js?v=c489c67c9dc7",
  "./js/export-workbook.js",
  "./js/export-xlsx-worker.js",
  "./js/export.js?v=2dd42d89eda2",
  "./js/folder-backups.js?v=bf4f896186e1",
  "./js/guided-punch.js?v=f95976f75f55",
  "./js/history-view.js?v=6e2faccc70b5",
  "./js/holidays.js?v=c2601db4692c",
  "./js/icons.js?v=ce5859528ce9",
  "./js/leave-balances.js?v=aa5b014e630c",
  "./js/mini-timer.js?v=1f370f52212e",
  "./js/mobile-timer.js?v=ef5138fb4094",
  "./js/reminders.js?v=ce5471246ff2",
  "./js/settings-layout.js?v=7e52d795a7a4",
  "./js/settings.js?v=2cbe95b8db76",
  "./js/setup.js?v=682da59aa4e6",
  "./js/shift.js?v=a75e34b0684c",
  "./js/statistics.js?v=6164a658786f",
  "./js/stats-view.js?v=303dc10067b9",
  "./js/storage.js?v=6d07865ed918",
  "./js/today-form.js?v=6a77fa0d330e",
  "./js/web-traffic.js?v=1edd3bea8e4f",
  "./manifest.webmanifest?v=41ef0fb3396d",
  "./vendor/punchly-sounds.js?v=dc98fda2ce38",
  "./vendor/xlsx-0.20.3.mini.js"
]
  .map(path => new URL(path, self.registration.scope).href);
const HOLIDAY_SCENES = [
  "./assets/day_theme_assets/birthday/afternoon.webp?v=be6fe36c3c44",
  "./assets/day_theme_assets/birthday/evening.webp?v=aa7815f63e29",
  "./assets/day_theme_assets/birthday/morning.webp?v=a829690456c5",
  "./assets/day_theme_assets/birthday/night.webp?v=1c044e60eaf1",
  "./assets/day_theme_assets/christmas/afternoon.webp?v=9c4907b2b3ab",
  "./assets/day_theme_assets/christmas/evening.webp?v=ddf0005da562",
  "./assets/day_theme_assets/christmas/morning.webp?v=e49e6bda5b3a",
  "./assets/day_theme_assets/christmas/night.webp?v=2aa83975e800",
  "./assets/day_theme_assets/new-year/afternoon.webp?v=3082ddd13a66",
  "./assets/day_theme_assets/new-year/evening.webp?v=11665de4dd1d",
  "./assets/day_theme_assets/new-year/morning.webp?v=7ff6ecbbcdab",
  "./assets/day_theme_assets/new-year/night.webp?v=d35706f15137",
  "./assets/day_theme_assets/saturday/afternoon.webp?v=f0c3b69d3c0b",
  "./assets/day_theme_assets/saturday/evening.webp?v=46d156e73c55",
  "./assets/day_theme_assets/saturday/morning.webp?v=6b6e4b2b378c",
  "./assets/day_theme_assets/saturday/night.webp?v=c9201144bd0f",
  "./assets/day_theme_assets/sunday/afternoon.webp?v=cf5ebd49f2a9",
  "./assets/day_theme_assets/sunday/evening.webp?v=78eb3be68875",
  "./assets/day_theme_assets/sunday/morning.webp?v=c7fdf420a9e7",
  "./assets/day_theme_assets/sunday/night.webp?v=cf1e69099e57"
]
  .map(path => new URL(path, self.registration.scope).href);
// END GENERATED ASSETS
const entryUrl = new URL('./index.html', self.registration.scope).href;
const holidayUrl = new URL('./config/holidays.json', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const page = await fetch(entryUrl, { cache: 'reload' });
    const releaseTag = `<meta name="punchly-release" content="${RELEASE}">`;
    if (!page.ok || !(await page.clone().text()).includes(releaseTag)) {
      throw new Error('The Punchly deployment is still updating.');
    }
    const cache = await caches.open(CACHE_NAME);
    try {
      await cache.addAll([...APP_ASSETS, holidayUrl].map(url => new Request(url, { cache: 'reload' })));
      await cache.put(entryUrl, page);
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => keys.filter(key => key.startsWith('punchly-static-') && key !== CACHE_NAME))
    .then(previous => Promise.all(previous.slice(0, -1).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const appPage = event.request.mode === 'navigate' && (url.href === self.registration.scope || url.href === entryUrl);
  if (appPage) {
    event.respondWith(loadAppPage(event.request));
    return;
  }
  if (url.href === holidayUrl) {
    event.respondWith(loadHolidays(event.request));
    return;
  }
  if (HOLIDAY_SCENES.includes(event.request.url)) {
    event.respondWith(loadScene(event.request));
    return;
  }
  if (!APP_ASSETS.includes(event.request.url)) {
    if (url.origin === self.location.origin && event.request.url.includes('?v=')) {
      event.respondWith((async () => {
        const previous = (await caches.keys()).filter(key => key.startsWith('punchly-static-')).reverse();
        for (const key of previous) {
          const cached = await (await caches.open(key)).match(event.request);
          if (cached) return cached;
        }
        return fetch(event.request);
      })());
    }
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(async cache => {
    const cached = await cache.match(event.request);
    return cached || fetch(event.request);
  }));
});

async function loadScene(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

async function loadHolidays(request) {
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(3500) });
    if (response.ok) return response;
  } catch { /* The install-time calendar is available offline. */ }
  const cached = await (await caches.open(CACHE_NAME)).match(holidayUrl);
  if (!cached) return Response.error();
  return new Response(await cached.text(), { headers: { 'Content-Type': 'application/json', 'X-Punchly-Offline': '1' } });
}

async function loadAppPage(request) {
  const cache = await caches.open(CACHE_NAME);
  const offlinePage = await cache.match(entryUrl);
  const { hostname } = new URL(request.url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  // The active worker already has the matching app shell and its assets.
  if (offlinePage && !local) return offlinePage;
  const controller = new AbortController();
  const timeout = offlinePage ? setTimeout(() => controller.abort(), 4000) : undefined;
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: controller.signal });
    if (!response.ok) return offlinePage || response;
    const releaseTag = `<meta name="punchly-release" content="${RELEASE}">`;
    const html = await response.clone().text();
    if (html.includes(releaseTag)) return response;
    if (local && !html.includes('<meta name="punchly-release"')) return response;
    return offlinePage || response;
  } catch (error) {
    if (offlinePage) return offlinePage;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

self.addEventListener('message', event => {
  if (event.data?.type === 'punchly-release') event.ports[0]?.postMessage(RELEASE);
});

self.addEventListener('notificationclick', event => {
  const miniTimer = event.notification.tag === 'punchly-mini-timer' && event.notification.data?.openMiniTimer === true;
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = pages.find(client => client.url.startsWith(self.registration.scope));
    if (page) {
      if (miniTimer) page.postMessage({ type: 'open-mini-timer' });
      await page.focus();
    } else {
      await self.clients.openWindow(miniTimer ? `${entryUrl}#punch-view` : entryUrl);
    }
  })());
});
