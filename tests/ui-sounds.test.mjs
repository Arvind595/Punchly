import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { createRecipe, getCue, renderRecipe } from 'uisfx'

// Keep lifecycle expectations stable when maintainers edit the shipped config.
const fixture = {
  pack: 'zen',
  gain: 1.5,
  punchRates: { morning: 1.08, afternoon: 1, evening: 0.94, night: 0.86 },
  events: {
    'shift.save': 'success',
    'punch.morningIn': 'checkpoint',
    'punch.lunchOut': 'checkpoint',
    'punch.lunchReturn': 'checkpoint',
    'punch.eveningOut': 'checkpoint',
    'navigation.tab': { cue: 'select', volume: 0.12, cooldownMs: 110 },
    'reminder.alert': 'notification',
    'export.excel.loading': 'loading',
    typing: { cue: 'typing', volume: 0.035 },
  },
  seasons: {
    christmas: { month: 12, day: 25, pack: 'glass', events: {} },
    newYear: { month: 1, day: 1, pack: 'dreamy', events: {} },
  },
}

async function testBundle(config) {
  const result = await build({
    entryPoints: ['src/ui-sounds.ts'],
    bundle: true,
    format: 'iife',
    globalName: 'UiSounds',
    write: false,
    plugins: [
      {
        name: 'test-sound-config',
        setup(plugin) {
          plugin.onLoad({ filter: /[\\/]config[\\/]ui-sounds\.ts$/ }, () => ({
            contents: `export const soundConfig = ${JSON.stringify(config)}`,
            loader: 'js',
          }))
        },
      },
    ],
  })
  return result.outputFiles[0].text
}

const bundle = await testBundle(fixture)
const defaults = { punchAudio: true, soundVolume: 70, typingSounds: false }
const sampleRate = 8000
const lengths = new Map(
  ['success', 'notification', 'checkpoint', 'loading', 'typing'].map((cue) => [
    renderRecipe(createRecipe('zen', cue), sampleRate).left.length,
    cue,
  ]),
)

function events() {
  const handlers = new Map()
  return {
    hidden: false,
    addEventListener(type, handler, { signal }) {
      if (!handlers.has(type)) handlers.set(type, new Set())
      const list = handlers.get(type)
      list.add(handler)
      signal.addEventListener('abort', () => list.delete(handler), {
        once: true,
      })
    },
    emit(type, fields = {}) {
      for (const handler of handlers.get(type) ?? [])
        handler({ isTrusted: true, ...fields })
    },
  }
}

function clock() {
  let time = 0
  let id = 0
  const jobs = new Map()
  return {
    performance: { now: () => time },
    setTimeout(fn, delay) {
      jobs.set(++id, { fn, at: time + delay })
      return id
    },
    clearTimeout(handle) {
      jobs.delete(handle)
    },
    tick(ms) {
      const target = time + ms
      for (;;) {
        const job = [...jobs].sort((a, b) => a[1].at - b[1].at)[0]
        if (!job || job[1].at > target) break
        jobs.delete(job[0])
        time = job[1].at
        job[1].fn()
      }
      time = target
    },
  }
}

function browser(initialState = 'running', code = bundle) {
  const heard = []
  let localDate = [2026, 11, 24]
  let opened = 0
  let closed = 0
  let resume
  class AudioContext {
    state = initialState
    currentTime = 0
    sampleRate = sampleRate
    constructor() {
      opened++
    }
    resume() {
      return new Promise((resolve) => {
        resume = () => {
          this.state = 'running'
          resolve()
        }
      })
    }
    async close() {
      this.state = 'closed'
      closed++
    }
    createBuffer(channels, length) {
      return { length, getChannelData: () => new Float32Array(length) }
    }
    createBufferSource() {
      let end
      const output = {
        playbackRate: { value: 1 },
        connect(level) {
          output.level = level
        },
        disconnect() {},
        addEventListener(type, handler) {
          end = handler
        },
        start() {
          heard.push(output)
        },
        stop() {
          output.stopped = true
          end()
        },
        get cue() {
          return lengths.get(this.buffer.length)
        },
      }
      return output
    }
    createGain() {
      return {
        connect(destination) {
          this.destination = destination
        },
        disconnect() {},
        gain: {
          value: 1,
          cancelScheduledValues() {},
          setValueAtTime(value) {
            this.value = value
          },
          linearRampToValueAtTime(value) {
            this.value = value
          },
        },
      }
    }
  }
  class Element {
    matches() {
      return true
    }
  }
  const window = { ...events(), AudioContext }
  const document = events()
  const timers = clock()
  class LocalDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : localDate))
    }
  }
  const global = {
    window,
    document,
    Element,
    AbortController,
    Date: LocalDate,
    ...timers,
  }
  runInNewContext(code, global)
  return {
    ...timers,
    window,
    document,
    Element,
    heard,
    setLocalDate: (...date) => {
      localDate = date
    },
    ui: global.UiSounds,
    opened: () => opened,
    closed: () => closed,
    resume: () => resume(),
  }
}

const waitStatus = { getClientRects: () => [true] }

test('switches seasonal cue packs at local midnight using the same unlocked player', () => {
  const b = browser()
  b.ui.connect(defaults)
  assert.equal(b.ui.play('shift.save'), null)
  b.document.emit('click')
  for (const [date, pack] of [
    [[2026, 11, 24], 'zen'],
    [[2026, 11, 25], 'glass'],
    [[2027, 0, 1], 'dreamy'],
    [[2027, 0, 2], 'zen'],
  ]) {
    b.setLocalDate(...date)
    b.ui.play('shift.save')
    assert.equal(
      b.heard.at(-1).buffer.length,
      renderRecipe(createRecipe(pack, 'success'), sampleRate).left.length,
    )
    b.ui.punch('eveningOut', 'night')
    assert.equal(
      b.heard.at(-1).buffer.length,
      renderRecipe(createRecipe(pack, 'checkpoint'), sampleRate).left.length,
    )
    assert.equal(b.heard.at(-1).playbackRate.value, 0.86)
    b.tick(1000)
  }
  assert.equal(b.opened(), 1)
  b.ui.sync({ ...defaults, punchAudio: false })
  assert.equal(b.ui.play('shift.save'), null)
})

test('custom event choices adjust sounds independently and seasonal overrides merge with the base choice', async () => {
  const config = structuredClone(fixture)
  config.events['punch.lunchOut'] = null
  config.events['punch.morningIn'] = {
    cue: 'checkpoint',
    volume: 0.8,
    playbackRate: 1.2,
  }
  config.events['shift.save'] = 'loading'
  config.seasons.christmas.events = {
    'punch.lunchOut': 'checkpoint',
    'punch.morningIn': { cue: 'success', volume: 0.2 },
    'shift.save': null,
  }
  const b = browser('running', await testBundle(config))
  b.ui.connect({ ...defaults, soundVolume: 35 })
  b.document.emit('click')
  b.ui.punch('lunchOut', 'morning')
  assert.equal(b.heard.length, 0)
  b.ui.punch('morningIn', 'morning')
  assert.equal(b.heard.at(-1).cue, 'checkpoint')
  assert.equal(b.heard.at(-1).level.gain.value, 1)
  assert.equal(b.heard.at(-1).playbackRate.value, 1.2 * 1.08)
  b.ui.play('shift.save')
  assert.equal(b.heard.at(-1).cue, 'loading')
  assert.equal(b.heard.at(-1).loop, false)
  b.setLocalDate(2026, 11, 25)
  assert.equal(b.ui.play('shift.save'), null)
  b.ui.punch('lunchOut', 'afternoon')
  assert.equal(
    b.heard.at(-1).buffer.length,
    renderRecipe(createRecipe('glass', 'checkpoint'), sampleRate).left.length,
  )
  b.ui.punch('morningIn', 'morning')
  assert.equal(
    b.heard.at(-1).buffer.length,
    renderRecipe(createRecipe('glass', 'success'), sampleRate).left.length,
  )
  assert.equal(b.heard.at(-1).playbackRate.value, 1.2 * 1.08)
  assert.equal(b.heard.at(-1).level.gain.value, 0.2 * 1.5)
  assert.equal(b.heard.at(-1).level.destination.gain.value, 0.35)
})

test('boosts individual cues while honoring the stored master volume', () => {
  const b = browser()
  b.ui.connect({ ...defaults, soundVolume: 35 })
  b.document.emit('click')
  b.ui.play('shift.save')
  assert.equal(
    b.heard[0].level.gain.value,
    getCue('success').defaultVolume * 1.5,
  )
  assert.equal(b.heard[0].level.destination.gain.value, 0.35)
  b.ui.play('navigation.tab')
  assert.equal(b.heard[1].level.gain.value, 0.12 * 1.5)
})

test('does not instantiate or play on the server, at startup, or for synthetic gestures', () => {
  const server = {}
  runInNewContext(bundle, server)
  server.UiSounds.connect(defaults)
  assert.equal(server.UiSounds.play('shift.save'), null)
  const b = browser()
  b.ui.connect(defaults)
  b.document.emit('click', { isTrusted: false })
  assert.equal(b.ui.play('shift.save'), null)
  assert.equal(b.opened(), 0)
})

test('shares one context across pointer and keyboard activation and plays one mapped punch cue per action', () => {
  const b = browser()
  b.ui.connect(defaults)
  b.ui.connect(defaults)
  b.document.emit('pointerdown', { pointerType: 'mouse' })
  b.document.emit('click')
  b.document.emit('keydown', { key: 'Enter' })
  b.document.emit('click')
  assert.equal(b.opened(), 1)
  assert.equal(b.heard.length, 0)
  for (const period of ['morning', 'afternoon', 'evening', 'night']) {
    b.ui.punch('morningIn', period)
    b.tick(1000)
  }
  assert.deepEqual(
    b.heard.map((source) => source.cue),
    Array(4).fill('checkpoint'),
  )
  assert.deepEqual(
    b.heard.map((source) => source.playbackRate.value),
    [1.08, 1, 0.94, 0.86],
  )
})

test('drops an async cue captured before unlock and invalidates a pending cue when leaving the view', () => {
  const b = browser('suspended')
  b.ui.connect(defaults)
  const before = b.ui.feedback()
  b.document.emit('pointerup', { pointerType: 'touch' })
  const suspended = b.ui.feedback()
  b.resume()
  before('shift.save')
  suspended('shift.save')
  assert.equal(b.heard.length, 0)
  const active = b.ui.feedback()
  active('shift.save')
  assert.equal(b.heard[0].cue, 'success')
  b.ui.leaveView()
  active('reminder.alert')
  assert.equal(b.heard.length, 1)
})

test('opt-in typing plays for each trusted text input and stops at mute', () => {
  const b = browser()
  b.ui.connect(defaults)
  b.document.emit('keydown', { key: 'a' })
  const target = new b.Element()
  b.document.emit('input', { target })
  b.ui.sync({ ...defaults, typingSounds: true })
  b.document.emit('input', { target })
  b.document.emit('input', { target })
  b.document.emit('input', { target, isTrusted: false })
  assert.deepEqual(
    b.heard.map((source) => source.cue),
    ['typing', 'typing'],
  )
  b.ui.sync({ ...defaults, typingSounds: true, punchAudio: false })
  assert.ok(b.heard.every((source) => source.stopped))
  b.document.emit('input', { target })
  assert.equal(b.heard.length, 2)
})

test('delays loading, ignores duplicate starts, and stops at completion, cancellation, timeout, mute, and cleanup', async () => {
  const b = browser()
  b.ui.connect(defaults)
  b.document.emit('click')
  const skipped = b.ui.startLoading(waitStatus)
  skipped()
  b.tick(300)
  assert.equal(b.heard.length, 0)
  for (const end of [
    (stop) => stop(),
    () => b.ui.leaveView(),
    () => b.tick(8000),
    () => b.ui.sync({ ...defaults, punchAudio: false }),
    () => b.ui.sync({ ...defaults, soundVolume: 0 }),
    () => {
      b.document.hidden = true
      b.document.emit('visibilitychange')
    },
    () => b.window.emit('pagehide', { persisted: true }),
  ]) {
    const stop = b.ui.startLoading(waitStatus)
    assert.equal(stop, b.ui.startLoading(waitStatus))
    const before = b.heard.length
    b.tick(300)
    assert.equal(b.heard.length, before + 1)
    assert.equal(b.heard.at(-1).cue, 'loading')
    assert.equal(b.heard.at(-1).loop, true)
    end(stop)
    assert.equal(b.heard.at(-1).stopped, true)
    b.document.hidden = false
    b.ui.sync(defaults)
    b.tick(8000)
    assert.equal(b.heard.length, before + 1)
  }
  b.ui.startLoading(waitStatus)
  b.tick(300)
  await b.ui.destroy()
  assert.ok(b.heard.at(-1).stopped)
  assert.equal(b.closed(), 1)
  b.document.emit('click')
  assert.equal(b.opened(), 1)
  b.ui.connect(defaults)
  b.document.emit('click')
  assert.equal(b.opened(), 2)
  await b.ui.destroy()
  assert.equal(b.closed(), 2)
})

test('retains mute, volume, and typing preferences across app instances', () => {
  const data = new Map([
    ['punchly_settings', JSON.stringify({ punchAudio: false })],
  ])
  const localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  function storage() {
    const browsingContext = { localStorage }
    runInNewContext(readFileSync('js/shift.js', 'utf8'), browsingContext)
    runInNewContext(
      readFileSync('js/storage.js', 'utf8') + '\nthis.appStorage = PunchlyStorage;',
      browsingContext,
    )
    return browsingContext.appStorage
  }
  const { soundVolume } = JSON.parse(readFileSync('config/app-defaults.json', 'utf8'))
  assert.equal(storage().getSettings().soundVolume, soundVolume)
  assert.equal(storage().getSettings().punchAudio, false)
  storage().saveSettings({
    ...defaults,
    punchAudio: false,
    soundVolume: 35,
    typingSounds: true,
  })
  const saved = storage().getSettings()
  assert.equal(saved.soundVolume, 35)
  assert.equal(saved.typingSounds, true)
  const b = browser()
  b.ui.connect(saved)
  b.document.emit('click')
  assert.equal(b.ui.play('shift.save'), null)
})

test('backup import sounds follow the committed restore, cancellation, invalid file, and write failure', async () => {
  const log = []
  const window = {
    dispatchEvent: (event) => log.push(event.type),
  }
  let close
  const dialog = {
    showModal() {
      log.push('shown')
    },
    addEventListener(type, handler) {
      close = handler
    },
    querySelector: () => ({}),
  }
  const storage = {
    previewBackup: () => ({
      shifts: 2,
      drafts: 1,
      weekly: 0,
      latestPunch: Date.parse('2026-11-23T10:00Z'),
      overlappingDates: ['2026-11-23'],
      preserved: 1,
      added: 1,
      mergeBlocked: false,
    }),
    importBackup() {
      log.push('write')
      return 2
    },
  }
  const preview = {}
  runInNewContext(readFileSync('js/export.js', 'utf8'), {
    window,
    Shift: { fields: [] },
    Audit: {},
    PunchlyStorage: storage,
    BackupCrypto: {
      format: 'punchly-encrypted-backup',
      maxBytes: 10 * 1024 * 1024,
      maxFileBytes: 14 * 1024 * 1024,
    },
    CustomEvent: Event,
    UiSounds: { feedback: () => (cue) => log.push(cue) },
    document: {
      getElementById: (id) =>
        id === 'restoreDialog'
          ? dialog
          : id === 'restorePreview'
            ? preview
            : {},
    },
  })
  const notify = () => log.push('status')
  function begin(text) {
    return window.importBackupFile(
      { value: 'backup.json', files: [{ text }] },
      notify,
    )
  }
  async function decide(choice) {
    await new Promise((resolve) => setImmediate(resolve))
    dialog.returnValue = choice
    close()
  }
  let resolve
  const success = begin(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  assert.deepEqual(log, [])
  resolve('{"history":[]}')
  await decide('replace')
  assert.equal(await success, true)
  assert.match(preview.textContent, /1 attendance date already exists/)
  assert.deepEqual(log.splice(0), [
    'shown',
    'import.preview.open',
    'write',
    'punchly:backup-imported',
    'status',
    'import.backup.success',
  ])
  const cancelled = begin(async () => '{"history":[]}')
  await decide('cancel')
  assert.equal(await cancelled, false)
  assert.deepEqual(log.splice(0), [
    'shown',
    'import.preview.open',
    'import.cancel',
  ])
  assert.equal(await begin(async () => 'invalid json'), false)
  assert.deepEqual(log.splice(0), ['status', 'import.error'])
  assert.equal(
    await window.importBackupFile(
      {
        files: [
          {
            size: 14 * 1024 * 1024 + 1,
            text: () => {
              throw new Error('must not read')
            },
          },
        ],
      },
      (message) => {
        assert.match(message, /too large/)
        log.push('status')
      },
    ),
    false,
  )
  assert.deepEqual(log.splice(0), ['status', 'import.error'])
  storage.importBackup = () => {
    throw new Error('Storage full')
  }
  const failure = begin(async () => '{"history":[]}')
  await decide('merge')
  assert.equal(await failure, false)
  assert.deepEqual(log, [
    'shown',
    'import.preview.open',
    'status',
    'import.error',
  ])
})
