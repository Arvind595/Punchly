import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = new URL('./sound-preview/', import.meta.url)
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
])
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname
  if (
    request.method !== 'GET' ||
    (pathname !== '/preview.js' && !files.has(pathname))
  ) {
    response.writeHead(404, headers).end()
    return
  }

  if (pathname === '/preview.js') {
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

  try {
    const [file, type] = files.get(pathname)
    const body = await readFile(new URL(file, root))
    response
      .writeHead(200, { ...headers, 'Content-Type': `${type}; charset=utf-8` })
      .end(body)
  } catch (error) {
    console.error(error.message)
    response.writeHead(500, headers).end('Could not open the sound preview.')
  }
})

server.listen(0, '127.0.0.1', () => {
  console.log(
    `Open http://127.0.0.1:${server.address().port}/ to preview Punchly sounds.`,
  )
  console.log(
    'Refresh after editing config/ui-sounds.ts. Press Ctrl+C to stop.',
  )
})
