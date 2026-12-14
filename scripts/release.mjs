import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { holidayWarnings } from './holiday-check.mjs'
import { embedStartupAppearance, packageDefaults } from './app-defaults.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
const config = JSON.parse(await readFile(join(root, 'release.json'), 'utf8'))
if (!Number.isInteger(config.version) || config.version < 1) throw new Error('release.json needs a positive version number')
const textTypes = new Set(['.js', '.css', '.svg', '.html', '.webmanifest'])
const normalized = (file, bytes) => file === 'LICENSE' || textTypes.has(extname(file))
  ? Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'))
  : bytes
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const holidayScenePath = /^assets\/day_theme_assets\/([a-z]+(?:-[a-z]+)*)\/(morning|afternoon|evening|night)\.webp$/
async function readAsset(file) { return normalized(file, await readFile(join(root, file))) }
async function walk(directory) {
  const result = []
  for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
    const name = `${directory}/${entry.name}`
    if (entry.isDirectory()) result.push(...await walk(name))
    else if (name.startsWith('assets/day_theme_assets/')) {
      if (holidayScenePath.test(name)) result.push(name)
    } else if (/\.(?:svg|png|jpe?g|woff2?)$/i.test(name)) result.push(name)
  }
  return result
}
const scripts = (await readdir(join(root, 'js'))).filter(name => name.endsWith('.js')).map(name => `js/${name}`)
const excelWorkerPath = 'js/export-xlsx-worker.js'
const workbookPath = 'js/export-workbook.js'
const sheetJsPath = 'vendor/xlsx-0.20.3.mini.js'
const versioned = ['css/style.css', 'manifest.webmanifest', 'vendor/punchly-sounds.js', sheetJsPath, ...scripts]
const assets = [...new Set([...versioned, 'analytics-frame.html', 'LICENSE', ...await walk('assets')])].sort()
const entries = {}
const policyTag = /(<meta http-equiv="Content-Security-Policy" content=")[^"]*(">)/;
function applyPolicy(html, directives) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  if (scripts.length !== 1 || !policyTag.test(html)) throw new Error('Expected a CSP meta tag and one inline startup script')
  const scriptHash = createHash('sha256').update(scripts[0][1]).digest('base64')
  const policy = directives(`'sha256-${scriptHash}'`).join('; ')
  return html.replace(policyTag, (_, prefix, suffix) => `${prefix}${policy}${suffix}`)
}
const frame = applyPolicy((await readAsset('analytics-frame.html')).toString(), scriptHash => [
  "default-src 'none'", `script-src ${scriptHash} https://static.cloudflareinsights.com/beacon.min.js`,
  "base-uri 'none'", "form-action 'none'"
])
const { code: storageCode, startupAppearance } = await packageDefaults()
for (const file of assets) {
  const bytes = file === 'analytics-frame.html' ? Buffer.from(frame) :
    file === 'js/storage.js' ? Buffer.from(storageCode) : await readAsset(file)
  entries[file] = { sha256: hash(bytes), bytes: bytes.length }
}
for (const [file, expected] of Object.entries(config.vendorSha256 || {})) {
  if (entries[file]?.sha256 !== expected) throw new Error(`Vendor integrity mismatch: ${file}`)
}
for (const [file, limit] of Object.entries(config.assetBudgets || {})) {
  if (!entries[file] || entries[file].bytes > limit) throw new Error(`Asset is missing or exceeds its size budget: ${file}`)
}
const urlFor = file => `./${file}${versioned.includes(file) ? `?v=${entries[file].sha256.slice(0, 12)}` : ''}`
const workerImports = /^importScripts\([^\n]*\);/m
const workerSource = (await readAsset(excelWorkerPath)).toString('utf8')
if (!workerImports.test(workerSource)) throw new Error('Excel worker imports are missing')
const excelWorker = workerSource.replace(workerImports, `importScripts('../${urlFor(sheetJsPath).slice(2)}', '${urlFor(workbookPath).replace('./js/', './')}');`)
entries[excelWorkerPath] = { sha256: hash(Buffer.from(excelWorker)), bytes: Buffer.byteLength(excelWorker) }
const sceneFiles = assets.filter(file => holidayScenePath.test(file))
const sceneUrls = sceneFiles.map(file => `./${file}?v=${entries[file].sha256.slice(0, 12)}`)
const scenes = {}
for (const [i, file] of sceneFiles.entries()) {
  if (entries[file].bytes > 200000) throw new Error(`Holiday scene exceeds 200 KB: ${file}`)
  const [, slug, period] = holidayScenePath.exec(file)
  const times = scenes[slug] ??= {}
  times[period] = sceneUrls[i]
}
let html = (await readFile(join(root, 'index.html'), 'utf8')).replace(/\r\n/g, '\n')
html = embedStartupAppearance(html, startupAppearance)
const brandSvg = (await readAsset('assets/punchly-neon.svg')).toString('utf8')
const artwork = /<!-- BEGIN SHARED ARTWORK -->([\s\S]*?)<!-- END SHARED ARTWORK -->/.exec(brandSvg)?.[1]
const artworkTag = /(<svg id="punchly-brand-artwork"[^>]*>)[\s\S]*?(<\/svg>)/
if (!artwork || !artworkTag.test(html)) throw new Error('Missing shared Punchly logo artwork')
html = html.replace(artworkTag, (_, start, end) => `${start}${artwork}${end}`)
const holidayCalendar = JSON.parse(await readFile(join(root, 'config/holidays.json'), 'utf8'))
const validateHolidays = runInNewContext(`${await readFile(join(root, 'js/holidays.js'), 'utf8')}\nHolidays.validate`)
for (const warning of holidayWarnings(validateHolidays(holidayCalendar))) console.warn(`Holiday calendar: ${warning}`)
const highlights = { roadmap: config.roadmap ?? [] }
let release
for (const line of (await readFile(join(root, 'CHANGELOG.md'), 'utf8')).split(/\r?\n/)) {
  if (/^#{1,3} /.test(line)) release = /^#{2,3} v(\d+)$/.exec(line.trim())?.[1]
  else if (release && line.startsWith('- ')) (highlights[release] ??= []).push(line.slice(2).replace(/[`*]/g, ''))
}
const latestVersions = Object.keys(highlights).filter(key => /^\d+$/.test(key) && Number(key) <= config.version)
  .sort((a, b) => Number(b) - Number(a)).slice(0, 5)
const bundledHighlights = Object.fromEntries([...latestVersions, 'roadmap'].map(key => [key, highlights[key]]))
for (const [id, data] of Object.entries({ bundledHolidayCalendar: holidayCalendar, bundledReleaseHighlights: bundledHighlights, bundledHolidayScenes: scenes })) {
  const tag = new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`)
  if (!tag.test(html)) throw new Error(`Missing bundled data: ${id}`)
  html = html.replace(tag, (_, start, end) => `${start}${JSON.stringify(data).replace(/</g, '\\u003c')}${end}`)
}
const { endpoint } = JSON.parse(await readFile(join(root, 'config/traffic.json'), 'utf8'))
const trafficUrl = endpoint ? new URL(endpoint) : null
if (trafficUrl && (trafficUrl.protocol !== 'https:' || trafficUrl.username || trafficUrl.password ||
    trafficUrl.pathname !== '/stats' || trafficUrl.search || trafficUrl.hash)) throw new Error('Invalid traffic endpoint')
html = applyPolicy(html, scriptHash => [
  "default-src 'self'", `script-src 'self' ${scriptHash}`,
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  `connect-src 'self' https://cloudflareinsights.com/cdn-cgi/rum${trafficUrl ? ` ${trafficUrl.href}` : ''}`,
  "frame-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"
])
html = html.replace(/(<meta name="punchly-release" content=")\d+("\s*>)/, `$1${config.version}$2`)
html = html.replace(/((?:src|href|data-xlsx-worker|data-sheet-js)=")(js\/[^"?]+|css\/style\.css|manifest\.webmanifest|vendor\/(?:punchly-sounds\.js|xlsx-0\.20\.3\.mini\.js))(?:\?[^" ]*)?("\s*)/g,
  (all, prefix, file, suffix) => {
    if (!entries[file]) throw new Error(`Missing asset: ${file}`)
    return `${prefix}${urlFor(file).slice(2)}${suffix}`
  })
const oldWorker = (await readFile(join(root, 'service-worker.js'), 'utf8')).replace(/\r\n/g, '\n')
if (!oldWorker.includes('// BEGIN GENERATED ASSETS') || !oldWorker.includes('// END GENERATED ASSETS')) throw new Error('Service-worker asset markers are missing')
const workerTemplate = oldWorker.replace(/\/\/ BEGIN GENERATED ASSETS[\s\S]*?\/\/ END GENERATED ASSETS/, '// GENERATED ASSETS')
// Normalize the previous build ID before hashing so repeated syncs are stable.
html = html.replace(/<meta name="punchly-build" content="[^"]*">/, '<meta name="punchly-build" content="pending">')
if (!html.includes('<meta name="punchly-build" content="pending">')) throw new Error('Missing build marker')
const cacheDigest = hash(Buffer.from(JSON.stringify([config.version, entries, hash(Buffer.from(html)), hash(Buffer.from(workerTemplate))]))).slice(0, 12)
html = html.replace('name="punchly-build" content="pending"', `name="punchly-build" content="${cacheDigest}"`)
const eagerAssets = assets.filter(file => !holidayScenePath.test(file))
const block = `// BEGIN GENERATED ASSETS\nconst RELEASE = ${config.version};\nconst BUILD = '${cacheDigest}';\nconst CACHE_NAME = 'punchly-static-v${config.version}-${cacheDigest}';\nconst APP_ASSETS = ${JSON.stringify(eagerAssets.map(urlFor), null, 2)}\n  .map(path => new URL(path, sw.registration.scope).href);\nconst HOLIDAY_SCENES = ${JSON.stringify(sceneUrls, null, 2)}\n  .map(path => new URL(path, sw.registration.scope).href);\n// END GENERATED ASSETS`
const worker = oldWorker.replace(/\/\/ BEGIN GENERATED ASSETS[\s\S]*?\/\/ END GENERATED ASSETS/, block)
entries['index.html'] = { sha256: hash(Buffer.from(html)), bytes: Buffer.byteLength(html) }
entries['service-worker.js'] = { sha256: hash(Buffer.from(worker)), bytes: Buffer.byteLength(worker) }
const versionFile = JSON.stringify({ version: config.version, build: cacheDigest }) + '\n'
entries['version.json'] = { sha256: hash(Buffer.from(versionFile)), bytes: Buffer.byteLength(versionFile) }
const manifest = JSON.stringify({ version: config.version, cache: `punchly-static-v${config.version}-${cacheDigest}`,
  assets: entries, mutableAssets: ['config/holidays.json', 'config/traffic.json'] }, null, 2) + '\n'
const outputs = [['js/storage.js', storageCode], [excelWorkerPath, excelWorker], ['index.html', html], ['analytics-frame.html', frame], ['service-worker.js', worker],
  ['version.json', versionFile], ['deployment-manifest.json', manifest]]
let different = false
for (const [file, output] of outputs) {
  const existing = await readFile(join(root, file), 'utf8').catch(() => '')
  if (existing.replace(/\r\n/g, '\n') === output) continue
  if (check) { console.error(`${file} is out of date; run npm run release:sync`); different = true }
  else { await writeFile(join(root, file), output); console.log(`Updated ${file}`) }
}
if (different) process.exitCode = 1
else if (check) console.log('Release assets and vendor integrity verified.')
