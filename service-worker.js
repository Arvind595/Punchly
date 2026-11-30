// BEGIN GENERATED ASSETS
const RELEASE = 37;
const CACHE_NAME = 'punchly-static-v37-ff86b05a8c74';
const APP_ASSETS = [
  "./LICENSE",
  "./analytics-frame.html",
  "./assets/avatar-coffee.svg",
  "./assets/avatar-fern.svg",
  "./assets/avatar-fox.svg",
  "./assets/avatar-orbit.svg",
  "./assets/avatar-whale.svg",
  "./assets/fonts/comic-neue-bold.woff",
  "./assets/fonts/comic-neue-regular.woff",
  "./assets/fonts/inter-bold.woff",
  "./assets/fonts/inter-regular.woff",
  "./assets/fonts/manrope-bold.woff",
  "./assets/fonts/manrope-regular.woff",
  "./assets/fonts/nunito-bold.woff",
  "./assets/fonts/nunito-regular.woff",
  "./assets/fonts/playpen-sans-bold.woff",
  "./assets/fonts/playpen-sans-regular.woff",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/logo.svg",
  "./assets/punch-countryside.jpg",
  "./assets/punch-holiday.jpg",
  "./css/style.css?v=7fd48a254e35",
  "./js/app-tools.js?v=74d6624b1d19",
  "./js/app.js?v=55d15889a74c",
  "./js/attendance.js?v=0db30e083425",
  "./js/audit.js?v=752164cdd977",
  "./js/charts.js?v=2bfe4ffaf06f",
  "./js/export.js?v=1c6681e02ad7",
  "./js/guided-punch.js?v=e18133dc9303",
  "./js/holidays.js?v=7145dbe7da31",
  "./js/icons.js?v=74e70b32813f",
  "./js/mini-timer.js?v=51aa43dc2528",
  "./js/mobile-timer.js?v=ef5138fb4094",
  "./js/reminders.js?v=4f0d9bdc02a0",
  "./js/settings.js?v=8162426ddf7f",
  "./js/setup.js?v=8a09ae3dfd49",
  "./js/shift.js?v=76dc0e6f7827",
  "./js/statistics.js?v=22e5cc80e04c",
  "./js/storage.js?v=46049c8a549b",
  "./js/web-traffic.js?v=54ed3770121d",
  "./manifest.webmanifest?v=2558bca903f1",
  "./vendor/punchly-sounds.js?v=6428b26e6b88",
  "./vendor/xlsx-0.20.3.mini.js"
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
  const controller = new AbortController();
  const timeout = offlinePage ? setTimeout(() => controller.abort(), 4000) : undefined;
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: controller.signal });
    if (!response.ok) return offlinePage || response;
    const releaseTag = `<meta name="punchly-release" content="${RELEASE}">`;
    return (await response.clone().text()).includes(releaseTag) ? response : offlinePage || response;
  } catch (error) {
    if (offlinePage) return offlinePage;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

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
