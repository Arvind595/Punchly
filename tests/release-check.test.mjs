import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'

test('the rollback archive includes the generated version marker', () => {
  const workflow = readFileSync('.github/workflows/checks.yml', 'utf8')
  const artifact = workflow.split('name: punchly-site-')[1].split('  external-links:')[0]
  assert.match(artifact, /^\s+version\.json\s*$/m)
  const marker = JSON.parse(readFileSync('version.json', 'utf8'))
  const config = JSON.parse(readFileSync('release.json', 'utf8'))
  assert.equal(marker.version, config.version)
})

test('release check accepts the generated files with LF and CRLF license checkouts', () => {
  const manifest = JSON.parse(readFileSync('deployment-manifest.json', 'utf8'))
  const parent = realpathSync(tmpdir())
  const scratch = mkdtempSync(join(parent, 'punchly-release-'))
  try {
    for (const file of [...Object.keys(manifest.assets), ...manifest.mutableAssets, 'CHANGELOG.md', 'deployment-manifest.json', 'release.json', 'scripts/release.mjs', 'scripts/holiday-check.mjs']) {
      const destination = join(scratch, file)
      mkdirSync(dirname(destination), { recursive: true })
      copyFileSync(file, destination)
    }
    const license = readFileSync('LICENSE', 'utf8').replace(/\r\n/g, '\n')
    for (const [lineEnding, contents] of [['LF', license], ['CRLF', license.replace(/\n/g, '\r\n')]]) {
      writeFileSync(join(scratch, 'LICENSE'), contents)
      const check = spawnSync(process.execPath, ['scripts/release.mjs', '--check'], { cwd: scratch, encoding: 'utf8' })
      assert.equal(check.status, 0, `${lineEnding} checkout: ${check.error ?? check.stderr}`)
    }
    const birthday = 'assets/day_theme_assets/birthday/evening.webp'
    mkdirSync(dirname(join(scratch, birthday)), { recursive: true })
    copyFileSync('assets/day_theme_assets/christmas/evening.webp', join(scratch, birthday))
    const sync = spawnSync(process.execPath, ['scripts/release.mjs'], { cwd: scratch, encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.error ?? sync.stderr)
    const generated = JSON.parse(readFileSync(join(scratch, 'deployment-manifest.json'), 'utf8'))
    const path = `./${birthday}?v=${generated.assets[birthday].sha256.slice(0, 12)}`
    const html = readFileSync(join(scratch, 'index.html'), 'utf8')
    const catalog = JSON.parse(/id="bundledHolidayScenes">(.*?)<\/script>/.exec(html)[1])
    assert.equal(catalog.birthday.evening, path)
    assert.ok(readFileSync(join(scratch, 'service-worker.js'), 'utf8').split('const HOLIDAY_SCENES = ')[1].includes(path))
  } finally {
    if (dirname(realpathSync(scratch)) === parent && basename(scratch).startsWith('punchly-release-')) {
      rmSync(scratch, { recursive: true, force: true })
    }
  }
})
