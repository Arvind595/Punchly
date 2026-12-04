import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { previewDefaultsFiles, readPreviewDefaultsAsset } from './app-defaults.mjs'

const args = process.argv.slice(2)
const configPreview = args[0] === '--config'
const soundPreview = configPreview ? await import('./preview-sounds.mjs') : null
const [input, time = '09:00', ...extra] = configPreview ? args.slice(1) : args
const date = /^\d{2}-\d{2}-\d{4}$/.test(input ?? '') ? input.split('-').reverse().join('-') : input
if (input !== undefined) {
  const calendarDate = new Date(`${date}T00:00:00Z`)
  if (extra.length || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date < '0001-01-01' ||
      !Number.isFinite(+calendarDate) || calendarDate.toISOString().slice(0, 10) !== date ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    console.error('Usage: npm run preview or npm run preview:date -- DD-MM-YYYY [HH:MM] (YYYY-MM-DD also works)')
    process.exit(1)
  }
}

const root = new URL('../', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('deployment-manifest.json', root), 'utf8'))
const assets = new Set([...Object.keys(manifest.assets), ...manifest.mutableAssets])
const mimeTypes = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2',
}
const clockPath = '__punchly_preview_clock.js'
const clock = date ? `(() => {
  const RealDate = Date;
  const offset = +new RealDate(${JSON.stringify(`${date}T${time}:00`)}) - RealDate.now();
  const now = () => RealDate.now() + offset;
  window.Date = new Proxy(RealDate, {
    apply: () => new RealDate(now()).toString(),
    construct: (target, args, derived) => Reflect.construct(target, args.length ? args : [now()], derived),
    get: (target, key, receiver) => key === 'now' ? now : Reflect.get(target, key, receiver)
  });
})();` : null
const contentHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname
  if (configPreview && request.method === 'GET' && pathname.startsWith('/__config/')) {
    await soundPreview.serveConfigPreview(pathname, response)
    return
  }
  const file = pathname === '/' ? 'index.html' : pathname.slice(1)
  if (configPreview && file === 'service-worker.js') {
    response.writeHead(404, contentHeaders).end()
    return
  }
  if (!['GET', 'HEAD'].includes(request.method) || (!(clock && file === clockPath) && !assets.has(file))) {
    response.writeHead(404).end()
    return
  }
  try {
    let body
    if (previewDefaultsFiles.has(file)) body = await readPreviewDefaultsAsset(file, manifest)
    else if (configPreview && file === 'vendor/punchly-sounds.js') body = await soundPreview.buildPreviewSoundBundle()
    else body = file === clockPath ? clock : await readFile(new URL(file, root))
    if (clock && file === 'index.html') {
      body = body.toString().replace('</head>', `<script src="${clockPath}"></script></head>`)
    }
    response.writeHead(200, { ...contentHeaders, 'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream' })
    response.end(request.method === 'HEAD' ? undefined : body)
  } catch (error) {
    if (error.code === 'ENOENT') response.writeHead(404, contentHeaders).end()
    else {
      console.error(error.message)
      response.writeHead(500, { ...contentHeaders, 'Content-Type': 'text/plain; charset=utf-8' }).end(error.message)
    }
  }
})

server.listen(0, '127.0.0.1', () => {
  const page = configPreview ? '/__config/' : date ? '/#today-view' : '/'
  const preview = configPreview ? 'Punchly defaults and sounds' : date ? `${date} at ${time} local time` : 'Punchly with the current local time'
  console.log(`Open http://127.0.0.1:${server.address().port}${page} to preview ${preview}.`)
  console.log('The preview uses its own browser storage. Press Ctrl+C to stop.')
})
