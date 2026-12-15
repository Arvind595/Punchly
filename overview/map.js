import { groups, inventory, references, title } from './model.js'

const $ = id => document.getElementById(id)
const viewport = $('viewport')
const stage = $('stage')
const repo = 'https://github.com/Arvind595/Punchly'
let files = [], edges, selected, revision, version, unavailable
let zoom = 1, drawing, fitting = true

function element(tag, cls, label) {
  const el = document.createElement(tag)
  el.className = cls
  if (label) el.textContent = label
  return el
}

function card(path, primary = false) {
  const box = element('div', 'card' + (primary ? ' primary' : ''))
  const button = element('button', 'file')
  button.title = (path === selected ? 'Open source for ' : 'Trace references for ') + path
  button.append(element('strong', '', title(path)), element('code', '', path.split('/').pop()))
  button.onclick = () => {
    if (path === selected) { link.click(); return }
    $('search').value = ''
    location.hash = path
  }
  const link = element('a', 'source', '↗')
  link.href = repo + '/blob/' + revision + '/' + path
  link.title = 'Open ' + path + ' on GitHub'
  link.setAttribute('aria-label', link.title)
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  box.append(button, link)
  return box
}

function panel({ name, paths, color }) {
  const section = element('section', 'panel tone' + color)
  const heading = element('h2', '', name)
  heading.append(element('span', '', String(paths.length)))
  const grid = element('div', 'grid')
  for (const path of paths) grid.append(card(path))
  if (!paths.length) grid.append(element('p', 'empty', edges ? 'No direct references found' : 'Reading references…'))
  section.append(heading, grid)
  return section
}

function draw() {
  if (!files.length) return
  const term = $('search').value.trim().toLowerCase()
  const hash = location.hash.slice(1)
  selected = !term && files.includes(hash) ? hash : null
  $('home').disabled = !selected && !term
  const matches = groups(files).filter(group => term && group.name.toLowerCase().includes(term))
  const grouped = new Set(matches.flatMap(group => group.paths))
  const visible = files.filter(path => grouped.has(path) || (path + ' ' + title(path)).toLowerCase().includes(term))
  $('notice').hidden = visible.length > 0
  $('notice').textContent = 'No matching files'
  drawing = element('div', 'drawing' + (selected ? ' detail' : ''))
  if (selected) {
    const incoming = files.filter(path => edges?.get(path).has(selected))
    const outgoing = [...(edges?.get(selected) ?? [])].sort()
    drawing.append(panel({ name: 'Referenced by', paths: incoming, color: 1 }),
      card(selected, true), panel({ name: 'References', paths: outgoing, color: 0 }))
  } else {
    const main = 'js/app.js'
    if (visible.includes(main)) drawing.append(card(main, true))
    const branches = element('div', 'branches')
    for (const group of groups(visible.filter(path => path !== main))) branches.append(panel(group))
    drawing.append(branches)
  }
  stage.replaceChildren(drawing)
  showInfo()
  fit()
}
function showInfo() {
  $('info').textContent = 'v' + version + ' · ' + (selected || drawing.querySelectorAll('.card').length + ' files') +
    (revision === 'main' ? '' : ' · ' + revision.slice(0, 7)) +
    (unavailable ? ' · ' + unavailable + ' files unavailable' : '')
}

function resize(scale, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
  if (!drawing) return
  const before = drawing.getBoundingClientRect()
  const rect = viewport.getBoundingClientRect()
  const u = (rect.left + x - before.left) / zoom
  const v = (rect.top + y - before.top) / zoom
  zoom = Math.min(2.5, Math.max(.05, scale))
  const w = drawing.offsetWidth * zoom
  const h = drawing.offsetHeight * zoom
  stage.style.width = Math.max(w + 40, viewport.clientWidth) + 'px'
  stage.style.height = Math.max(h + 40, viewport.clientHeight) + 'px'
  const left = (stage.offsetWidth - w) / 2
  const top = matchMedia('(max-width: 650px)').matches ? 20 : (stage.offsetHeight - h) / 2
  drawing.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + zoom + ')'
  viewport.scrollTo(left + u * zoom - x, top + v * zoom - y)
  $('scale').textContent = Math.round(zoom * 100) + '%'
}
function fit(all = false) {
  if (!drawing) return
  fitting = true
  const w = (viewport.clientWidth - 40) / drawing.offsetWidth
  const h = (viewport.clientHeight - 40) / drawing.offsetHeight
  resize(all ? Math.min(w, h) : Math.min(w, 1))
  viewport.scrollTo((stage.offsetWidth - viewport.clientWidth) / 2, 0)
}
function magnify(value, x, y) {
  fitting = false
  resize(value, x, y)
}
function home() {
  $('search').value = ''
  history.replaceState(null, '', location.pathname + location.search)
  draw()
}
$('home').onclick = home
$('search').oninput = () => {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  draw()
}
$('fit').onclick = () => fit(true)
$('scale').onclick = () => magnify(1)
$('minus').onclick = () => magnify(zoom / 1.2)
$('plus').onclick = () => magnify(zoom * 1.2)
if (document.fullscreenEnabled) {
  $('full').hidden = false
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () => $('full').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen')
}
window.addEventListener('hashchange', () => { $('search').value = ''; draw() })
window.addEventListener('resize', () => fitting ? fit() : resize(zoom))
viewport.addEventListener('keydown', event => {
  if (['+', '=', '-'].includes(event.key)) {
    event.preventDefault()
    magnify(zoom * (event.key === '-' ? 1 / 1.2 : 1.2))
  }
})
viewport.addEventListener('wheel', event => {
  if (!event.ctrlKey && !event.metaKey) return
  event.preventDefault()
  const rect = viewport.getBoundingClientRect()
  magnify(zoom * Math.exp(-event.deltaY * .003), event.clientX - rect.left, event.clientY - rect.top)
}, { passive: false })

// Leave touch scrolling and pinch zoom to the browser. Suppress clicks after a mouse drag.
let start, dragged = false
viewport.onpointerdown = event => {
  dragged = false
  if (event.pointerType !== 'mouse' || event.button !== 0) return
  start = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop }
}
viewport.onpointermove = event => {
  if (!start || !(event.buttons & 1)) return
  const dx = event.clientX - start.x, dy = event.clientY - start.y
  if (!dragged && Math.hypot(dx, dy) < 5) return
  dragged = true
  viewport.setPointerCapture(event.pointerId)
  viewport.scrollTo(start.left - dx, start.top - dy)
}
viewport.onpointercancel = viewport.onpointerup = () => { start = null }
viewport.ondragstart = event => event.preventDefault()
viewport.addEventListener('click', event => {
  if (dragged && event.detail) { event.preventDefault(); event.stopPropagation() }
}, true)

async function read(path) {
  const response = await fetch(path, { cache: 'no-cache', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error(path)
  return response.text()
}
async function load() {
  const [manifest, listing] = await Promise.all([
    read('../deployment-manifest.json').then(JSON.parse),
    read('files.json').then(JSON.parse).catch(() => null)
  ])
  version = manifest.version
  revision = /^[a-f0-9]{40}$/.test(listing?.revision) ? listing.revision : 'main'
  const published = Array.isArray(listing?.files) ? listing.files.map(path => path.replace(/^\//, '')) : []
  files = inventory([...Object.keys(manifest.assets), ...manifest.mutableAssets, ...published])
  if (!files.length) throw Error('Empty inventory')
  const sources = new Map(files.map(path => [path, '']))
  // The file browser is usable while reference discovery finishes.
  unavailable = 0
  draw()
  $('info').textContent = 'Tracing module references…'
  await Promise.all(files.filter(path => /\.(?:[cm]?js|ts|html)$/.test(path)).map(async path => {
    try { sources.set(path, await read('../' + path)) }
    catch { unavailable++ }
  }))
  edges = references(sources)
  if (selected) draw()
  else showInfo()
}
load().catch(() => {
  $('notice').hidden = false
  $('notice').textContent = 'Could not load the repository map. Check your connection and reload.'
})
