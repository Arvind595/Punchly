(() => {
  if (location.origin !== 'https://arvind595.github.io' || !location.pathname.startsWith('/Punchly/')) return;

  // Keep the remotely served beacon in an opaque origin with no access to app data.
  const frame = document.createElement('iframe');
  const publicSiteId = '7d082ed2634e4a418cfe3535e047cd27';
  frame.title = 'Website traffic';
  frame.hidden = true;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  frame.src = `analytics-frame.html#${publicSiteId}`;
  let referrer = '';
  try {
    const source = new URL(document.referrer);
    if (source.origin === location.origin) referrer = `${location.origin}/`;
    else if (/^(?:www\.)?google\.(?:com|co\.in|co\.uk)$/.test(source.hostname)) referrer = 'https://www.google.com/';
    else if (source.hostname === 'github.com' || source.hostname === 'www.github.com') referrer = 'https://github.com/';
    else if (source.hostname === 'bing.com' || source.hostname === 'www.bing.com') referrer = 'https://www.bing.com/';
    else referrer = 'https://external-referrer.invalid/';
  } catch { /* Direct traffic or a browser-hidden referrer. */ }
  let relayed = 0;
  // Settings → About & help can turn measurement off. The public totals below stay readable.
  function applyChoice() {
    if (!PunchlyStorage.getSettings().websiteAnalytics) frame.remove();
    else if (!frame.isConnected) document.body.append(frame);
  }
  window.addEventListener('message', event => {
    const data = event.data;
    if (event.origin !== 'null' || event.source !== frame.contentWindow || !frame.isConnected || relayed >= 4 ||
        data?.type !== 'punchly-traffic-measurement' || typeof data.payload !== 'string' || data.payload.length > 16384) return;
    let report;
    try { report = JSON.parse(data.payload); } catch { return; }
    if (report?.siteToken !== publicSiteId || typeof report.pageloadId !== 'string' || !Number.isInteger(report.eventType)) return;
    relayed++;
    // Report the public app URL and a fixed referrer category without forwarding referring pages.
    report.location = `${location.origin}/Punchly/`;
    report.referrer = referrer;
    fetch('https://cloudflareinsights.com/cdn-cgi/rum', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report)
    }).catch(() => {});
  });
  applyChoice();
  document.getElementById('websiteAnalytics').addEventListener('change', applyChoice);
  for (const type of ['storage', 'punchly:backup-imported', 'punchly:settings-imported']) window.addEventListener(type, applyChoice);

  const panel = document.getElementById('webTraffic');
  const status = document.getElementById('webTrafficStatus');
  const totals = document.getElementById('webTrafficTotals');
  const formatter = new Intl.NumberFormat();
  let endpoint;
  let due = 0;
  let loading = false;

  async function refresh() {
    if (document.hidden || loading || Date.now() < due ||
        document.getElementById('settings-view').hidden || !panel.closest('details').open) return;
    loading = true;
    try {
      /** @type {RequestInit} */
      const options = { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) };
      if (!endpoint) {
        const config = await fetch('config/traffic.json', { ...options, cache: 'no-cache' });
        if (!config.ok) throw new Error('Traffic configuration unavailable');
        const { endpoint: configured } = await config.json();
        if (!configured) {
          status.textContent = 'Public traffic statistics are awaiting setup.';
          due = Date.now() + 5 * 60000;
          return;
        }
        const url = new URL(configured);
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/stats') {
          throw new Error('Invalid traffic endpoint');
        }
        endpoint = url.href;
      }
      const response = await fetch(endpoint, options);
      if (!response.ok) throw new Error('Traffic unavailable');
      const data = await response.json();
      if (data.periodDays !== 7 || ![data.pageViews, data.visits].every(value => Number.isSafeInteger(value) && value >= 0) ||
          !Number.isFinite(Date.parse(data.asOf))) throw new Error('Invalid traffic data');
      document.getElementById('webPageViews').textContent = formatter.format(data.pageViews);
      document.getElementById('webVisits').textContent = formatter.format(data.visits);
      const timestamp = new Date(data.asOf);
      status.textContent = `Seven-day totals · Updated ${timestamp.toLocaleString()}`;
      totals.hidden = false;
      due = Date.now() + 30 * 60000;
    } catch {
      if (totals.hidden) status.textContent = 'Public traffic statistics are temporarily unavailable.';
      due = Date.now() + 5 * 60000;
    } finally {
      loading = false;
    }
  }

  panel.hidden = false;
  window.addEventListener('punchly:settings-opened', refresh);
  document.addEventListener('visibilitychange', refresh);
  panel.closest('details').addEventListener('toggle', refresh);
  window.setInterval(refresh, 5 * 60000);
  refresh();
})();
