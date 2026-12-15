import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import { chromium } from 'playwright-core'

test('repository map traces modules, handles a new deployment and works without the Pages index', { timeout: 45000 }, async t => {
  const server = spawn(process.execPath, ['scripts/preview-date.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => server.kill())
  const [output] = await once(server.stdout, 'data')
  const base = String(output).match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
  const browser = await chromium.launch({ channel: process.env.PUNCHLY_BROWSER || 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(7000)
  await page.goto(base + 'overview/')
  const file = path => page.locator('.source[href$="/' + path + '"]')
  await page.locator('.file').filter({ hasText: 'Local storage' }).click()
  await page.locator('.detail .panel:last-child a[href$="/js/shift.js"]').waitFor()
  assert.equal(await file('js/storage.js').getAttribute('href'), 'https://github.com/Arvind595/Punchly/blob/main/js/storage.js')
  await page.click('#home')
  await page.click('#fit')
  const fit = parseInt(await page.innerText('#scale'))
  await page.click('#plus')
  assert.ok(parseInt(await page.innerText('#scale')) > fit)
  await page.fill('#search', 'no-such-feature')
  assert.equal(await page.innerText('#notice'), 'No matching files')
  await page.fill('#search', 'guided-punch')
  assert.equal(await page.locator('.file').count(), 1)

  const revision = 'a'.repeat(40)
  await page.route('**/overview/files.json', route => route.fulfill({ json: {
    revision, files: ['/js/new-feature.js', '/js/app.js', '/../hidden.js', '/test-data/backup.json']
  }}))
  await page.route('**/js/new-feature.js', route => route.fulfill({ body: 'Shift.measure({})\nthrow Error("must never execute")' }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + 'overview/#js/new-feature.js')
  await page.reload()
  await page.locator('.detail .panel:last-child a[href$="/js/shift.js"]').waitFor()
  assert.equal(await file('js/new-feature.js').getAttribute('href'), 'https://github.com/Arvind595/Punchly/blob/' + revision + '/js/new-feature.js')
  assert.ok((await page.locator('.primary').boundingBox()).y < 300)
  await page.click('#home')
  assert.equal(await file('js/app.js').count(), 1)
  assert.equal(await file('hidden.js').count(), 0)
  assert.equal(await file('backup.json').count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.route('**/overview/files.json', route => route.fulfill({ status: 404 }))
  await page.reload()
  await file('js/app.js').waitFor()
  assert.equal(await file('js/new-feature.js').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  assert.deepEqual(errors, [])
})
