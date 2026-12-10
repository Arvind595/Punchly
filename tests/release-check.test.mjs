import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { readPreviewDefaultsAsset } from '../scripts/app-defaults.mjs'

test('the rollback archive includes the generated version marker', () => {
  const workflow = readFileSync('.github/workflows/checks.yml', 'utf8')
  const artifact = workflow.split('name: punchly-site-')[1].split('  external-links:')[0]
  assert.match(artifact, /^\s+version\.json\s*$/m)
  const marker = JSON.parse(readFileSync('version.json', 'utf8'))
  const config = JSON.parse(readFileSync('release.json', 'utf8'))
  assert.equal(marker.version, config.version)
})

test('the Excel worker and its imports use the deployed content hashes', () => {
  const { scratch, dispose } = previewFixture()
  try {
    const path = 'js/export-workbook.js'
    const original = readFileSync(join(scratch, path), 'utf8')
    const htmlBefore = readFileSync(join(scratch, 'index.html'), 'utf8')
    writeFileSync(join(scratch, path), original + '\n// Changed workbook implementation.\n')
    const sync = spawnSync(process.execPath, ['scripts/release.mjs'], { cwd: scratch, encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.error ?? sync.stderr)
    const manifest = JSON.parse(readFileSync(join(scratch, 'deployment-manifest.json'), 'utf8'))
    const url = file => file + '?v=' + manifest.assets[file].sha256.slice(0, 12)
    const html = readFileSync(join(scratch, 'index.html'), 'utf8')
    const excelWorker = 'js/export-xlsx-worker.js'
    const sheetJs = 'vendor/xlsx-0.20.3.mini.js'
    assert.ok(html.includes(`src="${url(path)}"`))
    assert.ok(html.includes(`data-xlsx-worker="${url(excelWorker)}"`))
    assert.ok(html.includes(`data-sheet-js="${url(sheetJs)}"`))
    assert.ok(!htmlBefore.includes(`data-xlsx-worker="${url(excelWorker)}"`))
    const imports = readFileSync(join(scratch, excelWorker), 'utf8')
    assert.ok(imports.includes(`importScripts('../${url(sheetJs)}', './${url(path).slice(3)}');`))
    const serviceWorker = readFileSync(join(scratch, 'service-worker.js'), 'utf8')
    for (const file of [path, excelWorker, sheetJs]) assert.ok(serviceWorker.includes(`"./${url(file)}"`))
  } finally {
    dispose()
  }
})

test('the app shell ships five release highlights and only loads local fonts', () => {
  const html = readFileSync('index.html', 'utf8')
  const highlights = JSON.parse(/id="bundledReleaseHighlights">(.*?)<\/script>/.exec(html)[1])
  const { version, roadmap } = JSON.parse(readFileSync('release.json', 'utf8'))
  const history = readFileSync('CHANGELOG.md', 'utf8')
  const expected = [...history.matchAll(/^## v(\d+)\s*$/gm)].map(([, number]) => Number(number))
    .filter(number => number <= version).sort((a, b) => b - a).slice(0, 5)
  const bundled = Object.keys(highlights).filter(key => /^\d+$/.test(key)).map(Number).sort((a, b) => b - a)
  assert.deepEqual(bundled, expected)
  assert.deepEqual(highlights.roadmap, roadmap)
  assert.match(html, /font-src 'self';/)
  assert.doesNotMatch(readFileSync('css/style.css', 'utf8'), /cdn\.fontshare\.com/)
})

function previewFixture() {
  const manifest = JSON.parse(readFileSync('deployment-manifest.json', 'utf8'))
  const parent = realpathSync(tmpdir())
  const scratch = mkdtempSync(join(parent, 'punchly-release-'))
  try {
    for (const file of [...Object.keys(manifest.assets), ...manifest.mutableAssets, 'CHANGELOG.md', 'deployment-manifest.json', 'release.json', 'config/app-defaults.json', 'scripts/release.mjs', 'scripts/holiday-check.mjs', 'scripts/app-defaults.mjs']) {
      const destination = join(scratch, file)
      mkdirSync(dirname(destination), { recursive: true })
      copyFileSync(file, destination)
    }
  } catch (error) {
    dispose()
    throw error
  }
  function dispose() {
    if (dirname(realpathSync(scratch)) === parent && basename(scratch).startsWith('punchly-release-')) {
      rmSync(scratch, { recursive: true, force: true })
    }
  }
  return { scratch, dispose }
}

test('release check accepts the generated files with LF and CRLF license checkouts', () => {
  const { scratch, dispose } = previewFixture()
  try {
    const initial = spawnSync(process.execPath, ['scripts/release.mjs'], { cwd: scratch, encoding: 'utf8' })
    assert.equal(initial.status, 0, initial.error ?? initial.stderr)
    const license = readFileSync('LICENSE', 'utf8').replace(/\r\n/g, '\n')
    for (const [lineEnding, contents] of [['LF', license], ['CRLF', license.replace(/\n/g, '\r\n')]]) {
      writeFileSync(join(scratch, 'LICENSE'), contents)
      const check = spawnSync(process.execPath, ['scripts/release.mjs', '--check'], { cwd: scratch, encoding: 'utf8' })
      assert.equal(check.status, 0, `${lineEnding} checkout: ${check.error ?? check.stderr}`)
    }
    const defaultsPath = join(scratch, 'config/app-defaults.json')
    const defaults = JSON.parse(readFileSync(defaultsPath, 'utf8'))
    defaults.soundVolume = defaults.soundVolume === 100 ? 0 : 100
    writeFileSync(defaultsPath, JSON.stringify(defaults))
    const stale = spawnSync(process.execPath, ['scripts/release.mjs', '--check'], { cwd: scratch, encoding: 'utf8' })
    assert.equal(stale.status, 1)
    assert.match(stale.stderr, /js\/storage\.js is out of date/)
    const birthday = 'assets/day_theme_assets/birthday/evening.webp'
    mkdirSync(dirname(join(scratch, birthday)), { recursive: true })
    copyFileSync('assets/day_theme_assets/christmas/evening.webp', join(scratch, birthday))
    const sync = spawnSync(process.execPath, ['scripts/release.mjs'], { cwd: scratch, encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.error ?? sync.stderr)
    const storage = readFileSync(join(scratch, 'js/storage.js'), 'utf8')
    assert.ok(storage.includes(`"soundVolume": ${defaults.soundVolume}`))
    const generated = JSON.parse(readFileSync(join(scratch, 'deployment-manifest.json'), 'utf8'))
    const path = `./${birthday}?v=${generated.assets[birthday].sha256.slice(0, 12)}`
    const html = readFileSync(join(scratch, 'index.html'), 'utf8')
    const catalog = JSON.parse(/id="bundledHolidayScenes">(.*?)<\/script>/.exec(html)[1])
    assert.equal(catalog.birthday.evening, path)
    assert.ok(readFileSync(join(scratch, 'service-worker.js'), 'utf8').split('const HOLIDAY_SCENES = ')[1].includes(path))
  } finally {
    dispose()
  }
})

test('local preview uses edited defaults with a fresh worker cache and leaves packaged files alone', async () => {
  const { scratch, dispose } = previewFixture()
  const configPath = join(scratch, 'config/app-defaults.json')
  const scriptPath = join(scratch, 'js/storage.js')
  const original = readFileSync(scriptPath, 'utf8')
  const defaults = JSON.parse(readFileSync(configPath, 'utf8'))
  const project = pathToFileURL(scratch + sep)
  const manifest = JSON.parse(readFileSync(join(scratch, 'deployment-manifest.json'), 'utf8'))
  const get = file => readPreviewDefaultsAsset(file, manifest, project)
  try {
    const html = await get('index.html')
    const worker = await get('service-worker.js')
    defaults.font = defaults.font.toLowerCase().trim() === 'manrope' ? 'Comic Neue' : 'Manrope'
    defaults.theme = defaults.theme === 'amoled' ? 'ocean' : 'amoled'
    const fontId = defaults.font === 'Manrope' ? 'manrope' : 'comic-neue'
    writeFileSync(configPath, JSON.stringify(defaults))
    const updated = await get('index.html')
    const appearance = JSON.parse(/id="bundledStartupAppearance">(.*?)<\/script>/.exec(updated)[1])
    assert.equal(appearance.defaultTheme, defaults.theme)
    const storageUrl = text => text.match(/js\/storage\.js\?v=[a-f0-9]+/)[0]
    assert.notEqual(storageUrl(updated), storageUrl(html))
    assert.ok((await get('js/storage.js')).includes(`"font": "${fontId}"`))
    const updatedWorker = await get('service-worker.js')
    assert.ok(updatedWorker.includes(storageUrl(updated)))
    const cacheName = text => text.match(/const CACHE_NAME = '([^']+)'/)[1]
    assert.notEqual(cacheName(updatedWorker), cacheName(worker))
    assert.equal(readFileSync(scriptPath, 'utf8'), original)
  } finally {
    dispose()
  }
})
