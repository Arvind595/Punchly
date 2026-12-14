import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const version = JSON.parse(readFileSync('release.json', 'utf8')).version

function worker(scope = 'https://example.test/Punchly/') {
  const handlers = {}
  const stores = new Map()
  const requests = []
  const self = {
    registration: { scope }, location: { origin: new URL(scope).origin },
    addEventListener: (name, fn) => { handlers[name] = fn }, skipWaiting: async () => {},
    clients: { claim: async () => {} },
  }
  let response = new Response(readFileSync('index.html', 'utf8'))
  let failAssets = false
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const data = stores.get(name)
      return {
        addAll: async requests => { if (failAssets) throw new Error('missing asset'); requests.forEach(request => data.set(request.url, new Response('asset'))) },
        put: async (key, value) => data.set(typeof key === 'string' ? key : key.url, value),
        match: async key => data.get(typeof key === 'string' ? key : key.url)?.clone(),
      }
    },
    keys: async () => [...stores.keys()], delete: async name => stores.delete(name),
    match: async request => { for (const data of stores.values()) if (data.has(request.url)) return data.get(request.url); return undefined },
  }
  const context = {
    self, caches, URL, Request, Response, AbortController, AbortSignal, setTimeout, clearTimeout,
    fetch: async request => { requests.push(request); return response },
  }
  runInNewContext(readFileSync('service-worker.js', 'utf8') + '\nthis.config = { RELEASE, CACHE_NAME, APP_ASSETS, HOLIDAY_SCENES }', context)
  return { handlers, stores, config: context.config, caches, self, requests, setResponse: value => { response = value }, fail: () => { failAssets = true } }
}

function dispatch(fn, extras = {}) {
  let pending
  fn({ ...extras, waitUntil: promise => { pending = promise }, respondWith: promise => { pending = promise } })
  return pending
}

test('install caches the generated assets and retains the previous working cache', async () => {
  const w = worker()
  await w.caches.open(`punchly-static-v${version - 2}`)
  await w.caches.open(`punchly-static-v${version - 1}`)
  await dispatch(w.handlers.install)
  assert.ok(w.config.APP_ASSETS.some(url => /js\/app\.js\?v=[0-9a-f]{12}$/.test(url)))
  assert.ok(w.stores.get(w.config.CACHE_NAME).has('https://example.test/Punchly/index.html'))
  await dispatch(w.handlers.activate)
  assert.equal(w.stores.has(`punchly-static-v${version - 2}`), false)
  assert.equal(w.stores.has(`punchly-static-v${version - 1}`), true)
  assert.equal(w.stores.has(w.config.CACHE_NAME), true)
})

test('failed install removes its partial cache and mismatched HTML falls back to the active release', async () => {
  const failing = worker()
  failing.fail()
  await assert.rejects(dispatch(failing.handlers.install), /missing asset/)
  assert.equal(failing.stores.has(failing.config.CACHE_NAME), false)
  const active = worker()
  await dispatch(active.handlers.install)
  active.setResponse(new Response(`<meta name="punchly-release" content="${version + 1}">`))
  const result = await dispatch(active.handlers.fetch, { request: { method: 'GET', mode: 'navigate', url: 'https://example.test/Punchly/index.html' } })
  assert.ok((await result.text()).includes(`content="${version}"`))
})

test('hosted repeat launches open the cached page without a network request', async () => {
  const w = worker()
  await dispatch(w.handlers.install)
  w.requests.length = 0
  for (const url of [w.self.registration.scope, w.self.registration.scope + 'index.html']) {
    const result = await dispatch(w.handlers.fetch, { request: { method: 'GET', mode: 'navigate', url } })
    assert.match(await result.text(), new RegExp(`content="${version}"`))
  }
  assert.equal(w.requests.length, 0)
})

test('hosted navigation can recover from a missing app shell over the network', async () => {
  const w = worker()
  const request = { method: 'GET', mode: 'navigate', url: w.self.registration.scope + 'index.html' }
  const page = await dispatch(w.handlers.fetch, { request })
  assert.match(await page.text(), new RegExp(`content="${version}"`))
  assert.deepEqual(w.requests, [request])
})

test('on loopback a reused port can serve another project while Punchly still works offline', async () => {
  const url = 'http://localhost:8000/'
  const w = worker(url)
  await dispatch(w.handlers.install)
  const navigate = () => dispatch(w.handlers.fetch, { request: { method: 'GET', mode: 'navigate', url } })
  const otherProject = '<h1>Another local app</h1>'
  w.setResponse(new Response(otherProject))
  assert.equal(await (await navigate()).text(), otherProject)
  w.setResponse(new Response(`<meta name="punchly-release" content="${version + 1}">`))
  assert.match(await (await navigate()).text(), new RegExp(`content="${version}"`))
  w.setResponse(new Response('', { status: 503 }))
  assert.match(await (await navigate()).text(), new RegExp(`content="${version}"`))
})

test('holiday requests prefer the published calendar and fall back to the bundled file', async () => {
  const w = worker()
  const url = 'https://example.test/Punchly/config/holidays.json'
  const request = new Request(url)
  await dispatch(w.handlers.install)
  assert.ok(w.stores.get(w.config.CACHE_NAME).has(url))
  w.setResponse(Response.json({ schemaVersion: 1 }))
  const live = await dispatch(w.handlers.fetch, { request })
  assert.equal((await live.json()).schemaVersion, 1)
  w.setResponse(new Response(null, { status: 503 }))
  const offline = await dispatch(w.handlers.fetch, { request })
  assert.equal(offline.headers.get('X-Punchly-Offline'), '1')
  assert.equal(await offline.text(), 'asset')
})

test('holiday scenes are cached on demand after installation', async () => {
  const w = worker()
  const url = w.config.HOLIDAY_SCENES.find(path => path.includes('christmas/evening.webp'))
  assert.ok(url)
  const request = new Request(url)
  await dispatch(w.handlers.install)
  assert.equal(w.stores.get(w.config.CACHE_NAME).has(url), false)
  w.setResponse(new Response('evening scene'))
  assert.equal(await (await dispatch(w.handlers.fetch, { request })).text(), 'evening scene')
  w.setResponse(new Response(null, { status: 503 }))
  assert.equal(await (await dispatch(w.handlers.fetch, { request })).text(), 'evening scene')
})

test('tapping the Android timer notification focuses an open app or opens Punch', async () => {
  const w = worker()
  const notification = { tag: 'punchly-mini-timer', data: { openMiniTimer: true }, close() {} }
  const actions = []
  const app = {
    url: 'https://example.test/Punchly/#settings-view',
    postMessage: data => actions.push(data.type),
    focus: async () => actions.push('focus'),
  }
  w.self.clients.matchAll = async () => [app]
  w.self.clients.openWindow = async url => actions.push(url)
  await dispatch(w.handlers.notificationclick, { notification })
  assert.deepEqual(actions, ['open-mini-timer', 'focus'])
  w.self.clients.matchAll = async () => []
  await dispatch(w.handlers.notificationclick, { notification })
  assert.equal(actions.at(-1), 'https://example.test/Punchly/index.html#punch-view')
})

test('worker reports its build and rejects a mismatched page on the same release', async () => {
  const w = worker()
  const marker = JSON.parse(readFileSync('version.json', 'utf8'))
  let actual
  w.handlers.message({ data: { type: 'punchly-build' }, ports: [{ postMessage: value => { actual = value } }] })
  assert.deepEqual({ ...actual }, marker)
  assert.match(marker.build, /^[a-f0-9]{12}$/)
  assert.ok(w.config.CACHE_NAME.endsWith('-' + marker.build))
  w.setResponse(new Response(readFileSync('index.html', 'utf8').replace(marker.build, 'wrong-build')))
  await assert.rejects(dispatch(w.handlers.install), /still updating/)
  assert.equal(w.stores.size, 0)
})
