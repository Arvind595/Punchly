import { badge } from './badge.mjs';

const analyticsUrl = 'https://api.cloudflare.com/client/v4/graphql';
const pageOrigin = 'https://arvind595.github.io';
const ttl = 1800;
const retryTtl = 120;
const hour = 3600000;
const day = 24 * hour;
const minimumGroup = 5;
const dimensions = {
  devices: ['deviceType', 'Device type'],
  systems: ['userAgentOS', 'Operating system'],
  browsers: ['userAgentBrowser', 'Browser'],
  countries: ['countryName', 'Country'],
  referrers: ['refererHost', 'Referrer']
};
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const utc = epoch => new Date(epoch).toISOString().replace('.000Z', 'Z');
const count = value => Number.isSafeInteger(value) && value >= 0;
const knownLabel = (labels, value) => Object.hasOwn(labels, value) ? labels[value] : 'Other';
const group = (alias, filter, limit, field = '') => `${alias}: rumPageloadEventsAdaptiveGroups(
  limit: ${limit}, filter: { ${filter} }${field && !['date', 'datetimeHour'].includes(field) ? ', orderBy: [sum_visits_DESC]' : ''}
) { ${field ? `dimensions { ${field} }` : ''} count sum { visits } }`;
let pending;
class TrafficError extends Error {}

function json(data, status = 200, maxAge = ttl) {
  return Response.json(data, {
    status,
    headers: {
      'Access-Control-Allow-Origin': pageOrigin,
      'Cache-Control': status === 200 ? `public, max-age=${maxAge}` : 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function queryWindow(site, from, to) {
  return `siteTag: "${site}", datetime_geq: "${utc(from)}", datetime_lt: "${utc(to)}", requestPath_like: "/Punchly/%"`;
}

async function query(env, groups) {
  const response = await fetch(analyticsUrl, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.CF_ANALYTICS_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `query PunchlyTraffic {
      viewer { accounts(filter: { accountTag: "${env.CF_ACCOUNT_ID}" }) { ${groups.join('\n')} } }
    }` }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new TrafficError(`Analytics API HTTP ${response.status}`);
  const result = await response.json();
  if (result.errors?.length) throw new TrafficError('Analytics API rejected the query or token permissions');
  const account = result.data?.viewer?.accounts?.[0];
  if (!account || typeof account !== 'object') throw new TrafficError('Analytics dataset unavailable for this account');
  return account;
}

function labelFor(field, value) {
  const name = String(value ?? '').trim().toLowerCase();
  if (field === 'deviceType') {
    return knownLabel({ mobile: 'Mobile', desktop: 'Desktop', tablet: 'Tablet' }, name);
  }
  if (field === 'userAgentOS') {
    return knownLabel({ android: 'Android', windows: 'Windows', ios: 'iOS', macos: 'macOS', 'mac os x': 'macOS', linux: 'Linux', 'chrome os': 'ChromeOS' }, name);
  }
  if (field === 'userAgentBrowser') {
    return knownLabel({ chrome: 'Chrome', 'chrome mobile': 'Chrome', safari: 'Safari', 'mobile safari': 'Safari', firefox: 'Firefox',
      edge: 'Edge', 'microsoft edge': 'Edge', samsung: 'Samsung Internet', 'samsung internet': 'Samsung Internet' }, name);
  }
  if (field === 'countryName') return /^[a-z]{2}$/.test(name) && name !== 'xx' ? (countryNames.of(name.toUpperCase()) || 'Unknown') : 'Unknown';
  if (!name) return 'Direct / unknown';
  if (/^(?:www\.)?google\.(?:com|co\.in|co\.uk)$/.test(name)) return 'Google';
  if (name === 'github.com' || name === 'www.github.com') return 'GitHub';
  if (/^(?:www\.)?bing\.com$/.test(name)) return 'Bing';
  return 'Other';
}

function summarizeGroups(rows, field) {
  const totals = new Map();
  for (const row of rows ?? []) {
    const visits = row.sum?.visits;
    if (!count(visits)) continue;
    const label = labelFor(field, row.dimensions?.[field]);
    totals.set(label, (totals.get(label) ?? 0) + visits);
  }
  return [...totals].filter(([, visits]) => visits >= minimumGroup)
    .sort(([labelA, a], [labelB, b]) => b - a || labelA.localeCompare(labelB))
    .slice(0, field === 'deviceType' ? 4 : 3).map(([label, visits]) => ({ label, visits }));
}

function timeSeries(rows, field, start, length, interval) {
  const values = new Map();
  for (const row of rows ?? []) {
    const bucket = row.dimensions?.[field];
    if (typeof bucket !== 'string' || !count(row.count) || row.count < minimumGroup) continue;
    const key = bucket.slice(0, field === 'date' ? 10 : 13);
    values.set(key, row.count);
  }
  return Array.from({ length }, (_, i) => {
    const timestamp = utc(start + i * interval);
    const key = timestamp.slice(0, field === 'date' ? 10 : 13);
    return { label: field === 'date' ? timestamp.slice(5, 10) : timestamp.slice(11, 16), value: values.get(key) ?? null };
  });
}

async function readTraffic(env) {
  const end = Math.floor(Date.now() / 60000) * 60000;
  const scope = env.CF_WEB_ANALYTICS_SITE_TAG;
  const window = queryWindow(scope, end - 7 * day, end);
  const dailyFrom = Math.floor(end / day) * day - 6 * day;
  const hourlyFrom = Math.floor(end / hour) * hour - 23 * hour;
  const required = query(env, [group('summary', window, 1)]);
  const optional = query(env, [
    group('daily', queryWindow(scope, dailyFrom, end), 7, 'date'),
    group('hourly', queryWindow(scope, hourlyFrom, end), 24, 'datetimeHour'),
    ...Object.entries(dimensions).map(([key, [dimension]]) => group(key, window, 12, dimension))
  ]).catch(error => {
    console.warn('Punchly traffic details:', error instanceof TrafficError ? error.message : 'Unavailable');
    return {};
  });
  const [{ summary }, detail] = await Promise.all([required, optional]);
  if (!Array.isArray(summary)) throw new TrafficError('Analytics totals are unavailable');
  const totals = summary[0];
  const pageViews = totals ? totals.count : 0;
  const visits = totals ? totals.sum?.visits : 0;
  if (![pageViews, visits].every(count)) throw new Error('Invalid aggregate');
  const hasDetails = ['daily', 'hourly', ...Object.keys(dimensions)].every(key => Array.isArray(detail[key]));
  const totalsForResponse = { pageViews, visits, periodDays: 7, asOf: utc(end), uniqueVisitors: null,
    daily: timeSeries(detail.daily, 'date', dailyFrom, 7, day),
    hourly: timeSeries(detail.hourly, 'datetimeHour', hourlyFrom, 24, hour),
    breakdowns: Object.fromEntries(Object.entries(dimensions)
      .map(([key, [field, label]]) => [label, summarizeGroups(detail[key], field)]))
  };
  return { totals: totalsForResponse, maxAge: hasDetails ? ttl : retryTtl };
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const asBadge = url.pathname === '/badge.svg';
    if (url.pathname !== '/stats' && !asBadge || url.search) return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const unavailable = () => asBadge ? badge(null, ttl) : json({ error: 'Traffic statistics unavailable' }, 503);
    if (!env.CF_ANALYTICS_API_TOKEN || !/^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID ?? '') ||
        !/^[a-f0-9]{32}$/i.test(env.CF_WEB_ANALYTICS_SITE_TAG ?? '')) {
      console.warn('Punchly traffic: missing or invalid Worker bindings');
      return unavailable();
    }

    try {
      const cache = caches.default;
      const key = new Request(`${url.origin}/stats?scope=punchly-community-v2&site=${env.CF_WEB_ANALYTICS_SITE_TAG}`);
      const cached = await cache.match(key);
      if (cached) {
        const maxAge = Number(/max-age=(\d+)/.exec(cached.headers.get('Cache-Control') ?? '')?.[1]) || retryTtl;
        return asBadge ? badge(await cached.json(), maxAge) : cached;
      }
      if (!pending) pending = readTraffic(env).finally(() => { pending = null; });
      const { totals, maxAge } = await pending;
      const response = json(totals, 200, maxAge);
      context.waitUntil(cache.put(key, response.clone()).catch(() => {}));
      return asBadge ? badge(totals, maxAge) : response;
    } catch (error) {
      console.warn('Punchly traffic:', error instanceof TrafficError ? error.message : 'Could not read the configured analytics dataset');
      return unavailable();
    }
  }
};
