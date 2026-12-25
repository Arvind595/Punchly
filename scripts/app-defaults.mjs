import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const root = new URL('../', import.meta.url)
const schema = {
  string: [
    'theme', 'font', 'clockFormat', 'avatar', 'displayName', 'employeeId', 'employeeEmail', 'role',
    'department', 'profilePhoto', 'profileNameSource', 'birthday', 'targetShift', 'lateEntryTime',
    'rounding', 'historyRange', 'reminderIn', 'reminderLunchOut', 'reminderLunchReturn', 'reminderOut',
  ],
  number: ['lunchLimit', 'compOffExpiryDays', 'soundVolume', 'miniTimerOpacity'],
  boolean: [
    'compactMode', 'minimumLunch', 'mobileHaptics', 'websiteAnalytics', 'punchAudio', 'typingSounds', 'miniTimerOnTop',
    'mobileTimerEnabled', 'mobileTimerTarget', 'mobileTimerOvertime', 'reminderTarget',
  ],
  array: ['workdays'],
  object: ['leaveQuotas'],
}
const expected = Object.fromEntries(Object.entries(schema).flatMap(([type, keys]) => keys.map(key => [key, type])))
export async function packageDefaults(project = root) {
  const readSource = file => readFile(new URL(file, project), 'utf8')
  const [config, storage, shift, leaveBalances, preferences] = await Promise.all(
    ['config/app-defaults.json', 'js/storage.js', 'js/shift.js', 'js/leave-balances.js', 'js/settings.js'].map(readSource),
  )
  const settings = JSON.parse(config)
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('config/app-defaults.json must contain a settings object.')
  }
  for (const [key, type] of Object.entries(expected)) {
    const value = settings[key]
    const actual = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value
    if (actual !== type) throw new Error(`config/app-defaults.json: "${key}" must be of type ${type}.`)
  }
  for (const key of Object.keys(settings)) {
    if (!Object.hasOwn(expected, key)) throw new Error(`config/app-defaults.json: unknown setting "${key}".`)
  }
  const Preferences = runInNewContext(`${preferences}\nPreferences`, {
    window: { matchMedia: () => ({ matches: false }) },
  })
  const fontName = settings.font.trim().toLowerCase()
  const font = Preferences.fonts.find(([id, label]) => id === fontName || label.toLowerCase() === fontName)
  if (!font) {
    throw new Error(`config/app-defaults.json: unknown font "${settings.font}". Choose ${Preferences.fonts.map(([, label]) => label).join(', ')}.`)
  }
  settings.font = font[0]
  const markers = /^  \/\/ BEGIN GENERATED DEFAULTS[\s\S]*?^  \/\/ END GENERATED DEFAULTS/gm
  const source = storage.replace(/\r\n/g, '\n')
  if ([...source.matchAll(markers)].length !== 1) throw new Error('Missing or duplicate app defaults markers in js/storage.js.')
  const formatted = JSON.stringify(settings, null, 2).replace(/\n/g, '\n  ')
  const code = source.replace(markers, () => `  // BEGIN GENERATED DEFAULTS
  const defaults = ${formatted};
  // END GENERATED DEFAULTS`)

  const Storage = runInNewContext(
    [shift, leaveBalances, code, 'PunchlyStorage'].join('\n'),
    { localStorage: { getItem: () => null } },
  )
  try {
    Storage.validateBackup({ format: 'punchly-backup', version: 1, history: [], settings })
  } catch (error) {
    throw new Error('config/app-defaults.json contains an invalid tracking, reminder, or sound value.', { cause: error })
  }
  const choices = {
    avatar: Storage.avatarOptions.map(([id]) => id),
    theme: Preferences.themeGroups.flatMap(([, themes]) => themes.map(({ id }) => id)),
    rounding: ['none', '5', '15', '30'],
    clockFormat: ['12', '24'],
    historyRange: ['weekly', 'monthly', 'yearly', 'all'],
    profileNameSource: ['', 'device', 'user'],
  }
  const normalized = JSON.parse(JSON.stringify(Storage.getSettings()))
  for (const [key, value] of Object.entries(settings)) {
    if ((choices[key] && !choices[key].includes(value)) || !isDeepStrictEqual(normalized[key], value)) {
      throw new Error(`config/app-defaults.json: invalid value for "${key}".`)
    }
  }
  if (settings.birthday && !Storage.validBirthday(settings.birthday)) {
    throw new Error('config/app-defaults.json: birthday must be blank or MM-DD.')
  }
  const themes = Object.fromEntries(Preferences.themeGroups.flatMap(([, options]) =>
    options.filter(({ id }) => id !== 'system').map(({ id, colors, dark }) =>
      [id, { background: colors[0], accent: colors[1], primary: colors[2], secondary: colors[3], mode: dark ? 'dark' : 'light' }]),
  ))
  const device = [false, true].map(dark => Preferences.resolveTheme('system', dark).id)
  return { settings, code, startupAppearance: { defaultTheme: settings.theme, themes, device } }
}

export function embedStartupAppearance(html, appearance) {
  const tag = /(<script type="application\/json" id="bundledStartupAppearance">)[\s\S]*?(<\/script>)/
  if (!tag.test(html)) throw new Error('Missing bundled startup appearance in index.html.')
  return html.replace(tag, (_, start, end) => `${start}${JSON.stringify(appearance).replace(/</g, '\\u003c')}${end}`)
}

export const previewDefaultsFiles = new Set(['index.html', 'service-worker.js', 'js/storage.js'])

export async function readPreviewDefaultsAsset(file, manifest, project = root) {
  const { code, startupAppearance } = await packageDefaults(project)
  const storagePath = 'js/storage.js'
  if (file === storagePath) return code
  let asset = await readFile(new URL(file, project), 'utf8')
  if (file === 'index.html') asset = embedStartupAppearance(asset, startupAppearance)
  const packagedHash = manifest.assets[storagePath].sha256.slice(0, 12)
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 12)
  if (hash === packagedHash) return asset
  // Keep the live script and the service worker's offline cache on the same content version.
  const updated = asset.replaceAll(`${storagePath}?v=${packagedHash}`, `${storagePath}?v=${hash}`)
  return file === 'service-worker.js' ? updated.replace(manifest.cache, `${manifest.cache}-${hash}`) : updated
}
