import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { packageDefaults } from './app-defaults.mjs'

const root = new URL('./sound-preview/', import.meta.url)
const files = new Map([
  ['/__config/', ['index.html', 'text/html']],
  ['/__config/style.css', ['style.css', 'text/css']],
])
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

export async function serveConfigPreview(pathname, response) {
  if (pathname === '/__config/defaults.json') {
    try {
      const { settings } = await packageDefaults()
      response.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify(settings))
    } catch (error) {
      response.writeHead(500, headers).end(error.message)
    }
    return
  }
  if (pathname === '/__config/preview.js') {
    let script
    try {
      const result = await build({
        entryPoints: [fileURLToPath(new URL('preview.ts', root))],
        bundle: true,
        format: 'iife',
        write: false,
        target: 'es2020',
        logLevel: 'silent',
      })
      script = result.outputFiles[0].text
    } catch (error) {
      const message = `Could not build the sound preview. Fix the error and refresh.\n${error.message}`
      script = `document.getElementById('status').textContent = ${JSON.stringify(message)};`
    }
    response
      .writeHead(200, {
        ...headers,
        'Content-Type': 'text/javascript; charset=utf-8',
      })
      .end(script)
    return
  }

  if (!files.has(pathname)) {
    response.writeHead(404, headers).end()
    return
  }
  try {
    const [file, type] = files.get(pathname)
    const body = await readFile(new URL(file, root))
    response
      .writeHead(200, { ...headers, 'Content-Type': `${type}; charset=utf-8` })
      .end(body)
  } catch (error) {
    console.error(error.message)
    response.writeHead(500, headers).end('Could not open the configuration preview.')
  }
}

export async function buildPreviewSoundBundle() {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/ui-sounds.ts', import.meta.url))],
    bundle: true,
    minify: true,
    target: 'es2020',
    format: 'iife',
    globalName: 'UiSounds',
    write: false,
  })
  return result.outputFiles[0].text
}
