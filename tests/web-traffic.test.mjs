import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import worker from '../workers/traffic/index.mjs'

test('the traffic Worker caches and exposes only fixed-window totals', async t => {
  const memory = new Map()
  const waits = []
  const previousCaches = globalThis.caches
  globalThis.caches = { default: {
    match: async request => memory.get(request.url)?.clone(),
    put: async (request, response) => { memory.set(request.url, response.clone()) },
  } }
  t.after(() => { if (previousCaches === undefined) delete globalThis.caches; else globalThis.caches = previousCaches })
  const env = { CF_ACCOUNT_ID: 'a'.repeat(32), CF_WEB_ANALYTICS_SITE_TAG: 'b'.repeat(32), CF_ANALYTICS_API_TOKEN: 'secret-for-test' }
  const upstream = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.cloudflare.com/client/v4/graphql')
    assert.equal(options.headers.Authorization, 'Bearer secret-for-test')
    const { query } = JSON.parse(options.body)
    assert.ok(query.includes(`siteTag: "${env.CF_WEB_ANALYTICS_SITE_TAG}"`))
    assert.match(query, /requestPath_like: "\/Punchly\/%"/)
    const row = (dimension, value, visits) => ({ dimensions: { [dimension]: value }, sum: { visits }, count: visits })
    const account = query.includes('summary:') ? { summary: [{ count: 72, ip: 'test value', sum: { visits: 35 } }] } : {
      daily: [], hourly: [], systems: [], browsers: [],
      devices: [row('deviceType', 'desktop', 20), row('deviceType', 'mobile', 12), row('deviceType', 'tablet', 2)],
      countries: [row('countryName', 'IN', 10), row('countryName', 'GB', 1)],
      referrers: [row('refererHost', 'private.example', 8), row('refererHost', 'github.com', 7)],
    }
    return Response.json({ data: { viewer: { accounts: [account] } } })
  })
  const ctx = { waitUntil: task => waits.push(task) }
  const route = new Request('https://traffic.example/stats')
  assert.equal((await worker.fetch(route, {}, ctx)).status, 503)
  assert.equal((await worker.fetch(new Request(route.url + '?range=recent'), env, ctx)).status, 404)
  const response = await worker.fetch(route, env, ctx)
  await Promise.all(waits)
  assert.equal(response.headers.get('cache-control'), 'public, max-age=1800')
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://arvind595.github.io')
  const totals = await response.json()
  assert.equal(totals.pageViews, 72)
  assert.equal(totals.visits, 35)
  assert.equal(totals.uniqueVisitors, null)
  assert.equal(totals.periodDays, 7)
  assert.equal(totals.daily.length, 7)
  assert.equal(totals.hourly.length, 24)
  assert.deepEqual(totals.breakdowns['Device type'], [{ label: 'Desktop', visits: 20 }, { label: 'Mobile', visits: 12 }])
  assert.deepEqual(totals.breakdowns.Referrer, [{ label: 'Other', visits: 8 }, { label: 'GitHub', visits: 7 }])
  assert.doesNotMatch(JSON.stringify(totals), /private.example|test value/)
  assert.ok(Number.isFinite(Date.parse(totals.asOf)))
  assert.deepEqual(await (await worker.fetch(route, env, ctx)).json(), totals)
  const badge = await worker.fetch(new Request('https://traffic.example/badge.svg'), env, ctx)
  assert.match(badge.headers.get('content-type'), /image\/svg\+xml/)
  const image = await badge.text()
  assert.match(image, /35 visits and 72 page views/)
  assert.match(image, /Punchly – Community Statistics/)
  assert.match(image, /Hourly page views/)
  assert.doesNotMatch(image, /secret-for-test|test value|United Kingdom/)
  const unavailable = await worker.fetch(new Request('https://traffic.example/badge.svg'), {}, ctx)
  assert.match(await unavailable.text(), /temporarily unavailable/)
  assert.equal(unavailable.headers.get('cache-control'), 'no-store')
  assert.equal(upstream.mock.callCount(), 2)
})

test('a totals-only response uses the short cache lifetime for stats and the badge', async t => {
  const memory = new Map()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { query } = JSON.parse(options.body)
    if (!query.includes('summary:')) return Response.json({ errors: [{ message: 'details failed' }] })
    return Response.json({ data: { viewer: { accounts: [{ summary: [{ count: 12, sum: { visits: 8 } }] }] } } })
  })
  t.mock.method(console, 'warn', () => {})
  globalThis.caches = { default: {
    match: async request => memory.get(request.url)?.clone(),
    put: async (request, response) => { memory.set(request.url, response.clone()) },
  } }
  t.after(() => { delete globalThis.caches })
  const env = { CF_ACCOUNT_ID: 'a'.repeat(32), CF_WEB_ANALYTICS_SITE_TAG: 'b'.repeat(32), CF_ANALYTICS_API_TOKEN: 'secret-for-test' }
  const context = { waitUntil() {} }
  const stats = await worker.fetch(new Request('https://traffic.example/stats'), env, context)
  assert.equal(stats.headers.get('cache-control'), 'public, max-age=120')
  assert.equal((await stats.json()).visits, 8)
  const badge = await worker.fetch(new Request('https://traffic.example/badge.svg'), env, context)
  assert.match(badge.headers.get('cache-control'), /max-age=120/)
})

test('hosted traffic UI isolates the page-view beacon and renders aggregate counts without credentials', async () => {
  const source = readFileSync('js/web-traffic.js', 'utf8')
  assert.doesNotThrow(() => runInNewContext(source, { location: { origin: 'null' } }))
  const calls = []
  const handlers = {}
  const elements = {
    webTraffic: { hidden: true, closest: () => ({ open: true, addEventListener() {} }) },
    webTrafficStatus: {}, webTrafficTotals: { hidden: true },
    webPageViews: {}, webVisits: {}, 'settings-view': { hidden: true },
    websiteAnalytics: { addEventListener(type, callback) { this[type] = callback } },
  }
  const frame = { contentWindow: {}, isConnected: false, remove() { this.isConnected = false }, setAttribute(name, value) { this[name] = value } }
  let websiteAnalytics = true
  const reports = []
  const context = {
    location: { origin: 'https://arvind595.github.io', pathname: '/Punchly/' },
    document: {
      hidden: false, referrer: 'https://github.com/private/search?query=secret',
      body: { append(node) { node.isConnected = true; calls.push(node.src) } }, addEventListener() {},
      createElement: tag => { assert.equal(tag, 'iframe'); return frame }, getElementById: id => elements[id],
    },
    PunchlyStorage: { getSettings: () => ({ websiteAnalytics }) },
    window: { addEventListener(name, callback) { handlers[name] = callback }, setInterval() {} },
    URL, AbortSignal,
    fetch: async (url, options) => {
      calls.push(url)
      assert.equal(options.credentials, 'omit')
      if (options.method === 'POST') {
        assert.equal(url, 'https://cloudflareinsights.com/cdn-cgi/rum')
        reports.push(JSON.parse(options.body))
        return new Response(null, { status: 204 })
      }
      assert.equal(options.headers, undefined)
      return url === 'config/traffic.json'
        ? Response.json({ endpoint: 'https://example.test/stats' })
        : Response.json({ pageViews: 23, visits: 15, periodDays: 7, asOf: '2026-11-25T12:00:00Z' })
    },
  }
  runInNewContext(source, context)
  assert.match(calls[0], /^analytics-frame\.html#[a-f0-9]{32}$/)
  assert.equal(frame.sandbox, 'allow-scripts')
  assert.equal(frame.referrerPolicy, 'no-referrer')
  elements['settings-view'].hidden = false
  await handlers['punchly:settings-opened']()
  assert.deepEqual(calls.slice(1), ['config/traffic.json', 'https://example.test/stats'])
  assert.equal(elements.webTrafficTotals.hidden, false)
  assert.equal(elements.webPageViews.textContent, '23')
  assert.equal(elements.webVisits.textContent, '15')
  const measurement = {
    origin: 'null', source: frame.contentWindow,
    data: { type: 'punchly-traffic-measurement', payload: JSON.stringify({
      siteToken: frame.src.split('#')[1], pageloadId: 'test-id', eventType: 1,
      location: 'https://arvind595.github.io/Punchly/analytics-frame.html', referrer: 'https://hidden.test/',
    }) },
  }
  handlers.message({ ...measurement, source: {} })
  handlers.message({ ...measurement, origin: context.location.origin })
  handlers.message({ ...measurement, data: { ...measurement.data, payload: '"invalid"' } })
  assert.equal(reports.length, 0)
  websiteAnalytics = false
  elements.websiteAnalytics.change()
  assert.equal(frame.isConnected, false)
  handlers.message(measurement)
  assert.equal(reports.length, 0)
  websiteAnalytics = true
  elements.websiteAnalytics.change()
  assert.equal(frame.isConnected, true)
  for (let i = 0; i < 5; i++) handlers.message(measurement)
  assert.equal(reports.length, 4)
  assert.equal(reports[0].location, 'https://arvind595.github.io/Punchly/')
  assert.equal(reports[0].referrer, 'https://github.com/')
})

test('the frame loads Cloudflare only on the public host and with an opaque origin', () => {
  const source = readFileSync('analytics-frame.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
  const host = 'https://arvind595.github.io'
  for (const [origin, locationOrigin, expected] of [[host, host, false], ['null', 'http://localhost', false], ['null', host, true]]) {
    const scripts = []
    const messages = []
    const parent = { postMessage: (...message) => messages.push(message) }
    const window = { origin, parent }
    const navigator = {}
    runInNewContext(source, {
      window, parent, navigator, Blob, location: { origin: locationOrigin, hash: '#0123456789abcdef0123456789abcdef' },
      document: { createElement: () => ({ dataset: {} }), head: { append: script => scripts.push(script) } },
    })
    assert.equal(scripts.length, Number(expected))
    if (expected) {
      assert.equal(JSON.parse(scripts[0].dataset.cfBeacon).spa, false)
      const request = new window.XMLHttpRequest()
      request.open('POST', 'https://example.test/collect')
      request.send('{}')
      assert.equal(messages.length, 0)
      request.open('POST', 'https://cloudflareinsights.com/cdn-cgi/rum')
      request.send('{}')
      assert.equal(messages[0][0].payload, '{}')
      assert.equal(messages[0][1], host)
    }
  }
})
