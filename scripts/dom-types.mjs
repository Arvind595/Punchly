// Derive DOM types for literal IDs from the same HTML used in production.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const html = readFileSync('index.html', 'utf8')
const ids = []
for (const [, tag, id] of html.matchAll(/<([a-z][\w-]*)\b[^>]*?\sid="([\w-]+)"/gi)) {
  ids.push(`  "${id}": Tag<"${tag}">`)
}
mkdirSync('node_modules/.cache', { recursive: true })
writeFileSync('node_modules/.cache/punchly-dom.d.ts', `
type Tag<T> = T extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[T] :
  T extends keyof SVGElementTagNameMap ? SVGElementTagNameMap[T] : Element
interface AppElements {
${ids.join('\n')}
}
interface Document {
  getElementById<K extends keyof AppElements>(id: K): AppElements[K]
}
interface ParentNode {
  querySelector(selector: 'meta[name="punchly-release"]' | 'meta[name="punchly-build"]' | 'meta[name="theme-color"]'): HTMLMetaElement
}
`)
