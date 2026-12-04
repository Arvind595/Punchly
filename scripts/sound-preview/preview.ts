import {
  CATEGORIES,
  CUES,
  PACKS,
  createUISFX,
  getCue,
  getPack,
  type CueName,
  type PackName,
  type PlayOptions,
  type UISFXPlayer,
} from 'uisfx'
import {
  soundConfig,
  type DayPeriod,
  type SoundEvent,
} from '../../config/ui-sounds'
import { resolveSound } from '../../src/sound-choices'

const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T
const packSelect = byId<HTMLSelectElement>('pack')
const cueSelect = byId<HTMLSelectElement>('cue')
const eventSelect = byId<HTMLSelectElement>('event')
const seasonSelect = byId<HTMLSelectElement>('season')
const periodSelect = byId<HTMLSelectElement>('period')
const volume = byId<HTMLInputElement>('volume')
const volumeValue = byId<HTMLOutputElement>('volumeValue')
const playCue = byId<HTMLButtonElement>('playCue')
const playEvent = byId<HTMLButtonElement>('playEvent')
const stopButton = byId<HTMLButtonElement>('stop')
const status = byId('status')

function title(name: string) {
  const spaced = name.replace(/([a-z])([A-Z])/g, '$1 $2')
  return spaced[0].toUpperCase() + spaced.slice(1)
}

async function showDefaults() {
  const summary = byId('defaultsStatus')
  try {
    const response = await fetch('defaults.json')
    if (!response.ok) throw new Error(await response.text())
    const defaults = await response.json()
    summary.textContent = `${title(defaults.font)} · ${defaults.targetShift} target · ${defaults.lunchLimit} min lunch · In-app audio ${defaults.punchAudio ? 'on' : 'off'}`
    const list = byId('defaultsList')
    for (const [key, value] of Object.entries(defaults)) {
      const label = document.createElement('dt')
      label.textContent = title(key)
      const description = document.createElement('dd')
      description.textContent = typeof value === 'boolean' ? value ? 'On' : 'Off' :
        typeof value === 'object' ? JSON.stringify(value) : String(value || (value === 0 ? 0 : '—'))
      list.append(label, description)
    }
    volume.value = String(defaults.soundVolume)
  } catch (error) {
    summary.textContent = error instanceof Error ? error.message : 'Could not read the app defaults.'
  }
  volumeValue.value = `${volume.value}%`
}

for (const pack of PACKS) packSelect.add(new Option(pack.name, pack.name))
packSelect.value = PACKS.some((pack) => pack.name === soundConfig.pack)
  ? soundConfig.pack
  : PACKS[0].name
for (const category of CATEGORIES) {
  const group = document.createElement('optgroup')
  group.label = category.label
  for (const cue of CUES.filter((cue) => cue.category === category.id)) {
    group.append(new Option(`${cue.label} (${cue.name})`, cue.name))
  }
  cueSelect.append(group)
}
cueSelect.value = 'checkpoint'

const eventGroups = new Map<string, HTMLOptGroupElement>()
for (const event of Object.keys(soundConfig.events)) {
  const section = event.includes('.') ? event.split('.')[0] : 'general'
  let group = eventGroups.get(section)
  if (!group) {
    group = document.createElement('optgroup')
    group.label = title(section)
    eventGroups.set(section, group)
    eventSelect.append(group)
  }
  group.append(new Option(event, event))
}
eventSelect.value = 'punch.morningIn'

for (const [name, season] of Object.entries(soundConfig.seasons)) {
  const date = new Date(2024, season.month - 1, season.day).toLocaleDateString(
    undefined,
    { month: 'short', day: 'numeric' },
  )
  seasonSelect.add(new Option(`${title(name)} (${date})`, name))
}

function showCatalogChoice() {
  byId('packDescription').textContent = getPack(
    packSelect.value as PackName,
  ).description
  byId('cueDescription').textContent = getCue(
    cueSelect.value as CueName,
  ).description
}

let configuredSound: ReturnType<typeof resolveSound> = null
function showEventChoice() {
  const event = eventSelect.value as SoundEvent
  periodSelect.disabled = !event.startsWith('punch.')
  const description = byId('eventDescription')
  try {
    configuredSound = resolveSound(
      event,
      soundConfig.seasons[seasonSelect.value],
      periodSelect.disabled ? undefined : (periodSelect.value as DayPeriod),
    )
    if (configuredSound) {
      const { pack, cue, options } = configuredSound
      getPack(pack)
      description.textContent = `${pack} / ${cue} · ${Math.round(options.volume * 100)}% cue level · ${Number(options.playbackRate.toFixed(3))}× speed${options.loop ? ' · loop' : ''}`
    } else description.textContent = 'Muted in the configuration.'
  } catch (error) {
    configuredSound = null
    description.textContent =
      error instanceof Error
        ? error.message
        : 'Could not read this sound choice.'
  }
  playEvent.disabled = !configuredSound
}

let player: UISFXPlayer | undefined
let request = 0
let loopTimer: number | undefined
function stop(message?: string) {
  request++
  window.clearTimeout(loopTimer)
  player?.stopAll()
  stopButton.disabled = true
  if (message) status.textContent = message
}

async function audition(pack: PackName, cue: CueName, options: PlayOptions) {
  stop()
  const current = request
  const level = volume.valueAsNumber / 100
  if (level === 0) {
    status.textContent = 'Raise the preview volume to hear a sound.'
    return
  }
  status.textContent = 'Starting audio…'
  stopButton.disabled = false
  try {
    const audio = (player ??= createUISFX({ pack, volume: level }))
    const unlocked = await audio.unlock()
    if (current !== request || document.hidden) return
    if (!unlocked) {
      stop('This browser could not start audio.')
      return
    }
    audio.setPack(pack)
    audio.setVolume(volume.valueAsNumber / 100)
    const sound = audio.play(cue, options)
    if (!sound) {
      stop('Wait for the cue cooldown and try again.')
      return
    }
    status.textContent = `Playing ${pack} / ${cue}${options.loop ? ' · 4-second loop preview' : ''}`
    if (options.loop)
      loopTimer = window.setTimeout(() => stop('Loop preview finished.'), 4000)
    void sound.ended.then(() => {
      if (current === request) stop('Playback finished.')
    })
  } catch (error) {
    if (current === request)
      stop(
        error instanceof Error ? error.message : 'Could not play this sound.',
      )
  }
}

packSelect.addEventListener('change', showCatalogChoice)
cueSelect.addEventListener('change', showCatalogChoice)
for (const select of [eventSelect, seasonSelect, periodSelect])
  select.addEventListener('change', showEventChoice)
playCue.addEventListener('click', () => {
  const cue = getCue(cueSelect.value as CueName)
  void audition(packSelect.value as PackName, cueSelect.value as CueName, {
    loop: cue.loop === true,
    cooldownMs: 0,
  })
})
playEvent.addEventListener('click', () => {
  if (configuredSound)
    void audition(
      configuredSound.pack,
      configuredSound.cue,
      configuredSound.options,
    )
})
stopButton.addEventListener('click', () => stop('Playback stopped.'))
volume.addEventListener('input', () => {
  volumeValue.value = `${volume.value}%`
  player?.setVolume(volume.valueAsNumber / 100)
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !stopButton.disabled) stop('Playback stopped.')
})
window.addEventListener('pagehide', (event) => {
  stop()
  if (!event.persisted) void player?.destroy()
})
showCatalogChoice()
showEventChoice()
playCue.disabled = false
status.textContent = 'Choose a cue or an event to listen.'
void showDefaults()
