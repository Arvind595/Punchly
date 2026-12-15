// Names are editorial. Membership and references come from the published files.
const areas = [
  ['Punch capture', 'guided-punch today-form shift holidays config/holidays.json audit'],
  ['Review & attendance', 'attendance history-view stats-view statistics charts leave-balances'],
  ['Setup & settings', 'setup settings settings-layout app-tools usage-diagnostics icons'],
  ['Data & exports', 'storage backup-crypto folder-backups export export-delivery calendar-file export-xlsx-worker export-workbook'],
  ['Timers & sound', 'mini-timer mobile-timer reminders src/ui-sounds.ts src/sound-choices.ts config/ui-sounds.ts'],
  ['Web app & offline', 'index.html css/style.css manifest.webmanifest service-worker.js version.json config/app-defaults.json'],
  ['Site traffic', 'web-traffic analytics-frame.html config/traffic.json'],
  ['Developer tools', 'scripts/release.mjs scripts/app-defaults.mjs scripts/preview-date.mjs'],
  ['Other modules', '']
]
const titles = {
  'app': 'App & punch dial', 'shift': 'Shift calculation', 'guided-punch': 'Guided punch',
  'today-form': 'Today editor', 'audit': 'Change log', 'attendance': 'Calendar',
  'holidays': 'Holiday rules', 'storage': 'Local storage', 'export': 'Report builder',
  'backup-crypto': 'Backup encryption', 'mobile-timer': 'Android timer', 'mini-timer': 'Desktop timer',
  'export-xlsx-worker': 'Excel worker', 'export-workbook': 'Excel workbook',
  'index.html': 'App shell', 'css/style.css': 'Styles & themes', 'version.json': 'Build marker',
  'config/holidays.json': 'Holiday dates', 'config/app-defaults.json': 'Default settings',
  'config/ui-sounds.ts': 'Sound settings', 'src/ui-sounds.ts': 'Sound engine',
  'manifest.webmanifest': 'Installation', 'workers/traffic/index.mjs': 'Traffic worker'
}
const key = path => path.replace(/^js\/(.+)\.js$/, '$1')
export function title(path) {
  return titles[key(path)] ?? path.split('/').pop().split('.')[0].replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase())
}
export function inventory(paths) {
  return [...new Set(paths)].filter(path => typeof path === 'string' &&
    /^(?:(?:js|src|workers|config|css|scripts)\/(?:[\w-]+\/)*[\w-]+\.(?:[cm]?js|ts|json|css|toml)|(?:index|analytics-frame)\.html|manifest\.webmanifest|service-worker\.js|version\.json)$/.test(path)).sort()
}
export function groups(files) {
  const remaining = new Set(files)
  return areas.map(([name, order], i) => {
    const names = order.split(' ')
    const paths = [...remaining].filter(path => names.includes(key(path)) ||
      (i === 4 && path.startsWith('src/')) || (i === 6 && path.startsWith('workers/traffic/')) ||
      (i === 7 && path.startsWith('scripts/')) || i === areas.length - 1)
    const rank = path => names.includes(key(path)) ? names.indexOf(key(path)) : names.length
    paths.sort((a, b) => rank(a) - rank(b))
    for (const path of paths) remaining.delete(path)
    return { name, paths, color: i }
  }).filter(group => group.paths.length)
}

// Inspect text only. Discover classic script globals, window hooks and literal file references.
export function references(sources) {
  const edges = new Map([...sources.keys()].map(path => [path, new Set()]))
  const symbols = new Map()
  const hooks = new Map()
  for (const [path, code] of sources) {
    if (!path.startsWith('js/')) continue
    for (const [, name] of code.matchAll(/^const ([A-Z]\w*)\s*=/gm)) symbols.set(name, path)
    for (const [, name] of code.matchAll(/^function (\w+)\(/gm)) symbols.set(name, path)
    for (const [, name] of code.matchAll(/\bwindow\.(\w+)\s*=(?!=)/g)) hooks.set(name, path)
  }
  if (sources.has('src/ui-sounds.ts')) symbols.set('UiSounds', 'src/ui-sounds.ts')
  for (const [path, code] of sources) {
    const add = other => {
      if (other && path !== other && sources.has(other)) edges.get(path).add(other)
    }
    if (!/\.(?:[cm]?js|ts|html)$/.test(path)) continue
    const text = code.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, name] of text.matchAll(/\b([A-Za-z_$][\w$]*)\s*(?=\.|\()/g)) add(symbols.get(name))
    for (const [, name] of text.matchAll(/\bwindow\.(\w+)/g)) add(hooks.get(name))
    for (const [, raw] of text.matchAll(/['"`]([.\w/-]+)(?=['"`?#])/g)) {
      if (raw.startsWith('//') || (!raw.includes('/') && !raw.includes('.'))) continue
      const file = new URL(raw, 'https://local.invalid/' + path).pathname.slice(1)
      for (const candidate of [raw, file, file + '.ts', file + '.js']) {
        if (sources.has(candidate)) { add(candidate); break }
      }
    }
  }
  return edges
}
