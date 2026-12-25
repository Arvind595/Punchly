import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const example = JSON.parse(readFileSync('test-data/Punchly_v18_test_backup.json', 'utf8'))

function browser(initial = {}) {
  const data = new Map(Object.entries(initial))
  const events = []
  let storageEvent
  let fail = () => false
  let discard = () => false
  let reads = 0
  const localStorage = {
    get length() { return data.size },
    key: index => [...data.keys()][index] ?? null,
    getItem(key) { if (key === "punchly_daily_drafts") reads++; return data.get(key) ?? null },
    setItem(key, value) {
      if (fail(key, value)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' })
      if (!discard(key, value)) data.set(key, String(value))
    },
    removeItem: key => data.delete(key),
  }
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail } }
  const ctx = { localStorage, window: {
    dispatchEvent: event => events.push(event),
    addEventListener: (type, listener) => { if (type === 'storage') storageEvent = listener },
  }, CustomEvent, TextEncoder, console: { warn() {}, error() {} } }
  for (const name of ['shift', 'audit', 'leave-balances', 'storage']) runInNewContext(readFileSync(`js/${name}.js`, 'utf8'), ctx)
  runInNewContext('this.Storage = PunchlyStorage; this.Audit = Audit; this.LeaveBalances = LeaveBalances', ctx)
  return { Storage: ctx.Storage, Audit: ctx.Audit, LeaveBalances: ctx.LeaveBalances, data, events,
    setFailure: callback => { fail = callback }, discardWrite: callback => { discard = callback },
    draftReads: () => reads,
    externalChange(key, value) { data.set(key, value); storageEvent({ key }) },
  }
}

test('storage usage counts Punchly data and excludes other apps on the same site', () => {
  const settings = '{"displayName":"Ánanya"}'
  const weekly = '[]'
  const { Storage } = browser({
    punchly_settings: settings,
    timecard_calculator_history_v1: weekly,
    other_app: 'An unrelated app',
  })
  assert.equal(Storage.localUsageBytes(), Buffer.byteLength('punchly_settings' + settings + 'timecard_calculator_history_v1' + weekly))
})

test('earned leave preserves quarter-day quotas through backup and balance calculation', () => {
  const { Storage } = browser()
  assert.equal(Storage.saveSettings({ leaveQuotas: {
    2026: { earned: 6.25 },
    2027: { casual: 2.5, sick: 1.25, earned: 1.25 },
  } }), true)
  assert.equal(Storage.saveRecord({ kind: 'daily', date: '2027-01-04', mode: 'leave', leaveType: 'earned', leaveDays: 0.5 }), true)
  const restored = browser()
  restored.Storage.importBackup(JSON.parse(JSON.stringify(Storage.exportBackup())), false)
  const { leaveQuotas } = restored.Storage.getSettings()
  assert.equal(leaveQuotas[2026].earned, 6.25)
  assert.equal(leaveQuotas[2027].earned, 1.25)
  assert.equal(leaveQuotas[2027].casual, 2.5)
  assert.equal(leaveQuotas[2027].sick, undefined)
  const rows = restored.LeaveBalances.summarize('2027', restored.Storage.getHistory(), leaveQuotas[2027], () => false)
  assert.equal(Object.fromEntries(rows)['Earned leave'], '0.75 remaining · 0.5 of 1.25 used or reserved')
})

test('a new leave year starts at six days, carries unused earned leave, and keeps the prior year', () => {
  const { Storage, LeaveBalances } = browser()
  Storage.saveSettings({ leaveQuotas: { 2026: { casual: 5, sick: 4, earned: 16.25 } } })
  Storage.saveRecord({ kind: 'daily', date: '2026-12-18', mode: 'leave', leaveType: 'casual', leaveDays: 0.5 })
  Storage.saveRecord({ kind: 'daily', date: '2026-12-21', mode: 'leave', leaveType: 'earned', leaveDays: 0.5 })
  Storage.saveRecord({ kind: 'daily', date: '2026-12-22', mode: 'leave', leaveType: 'earned', leaveDays: 1 })
  Storage.saveRecord({ kind: 'daily', date: '2026-12-20', mode: 'leave', leaveType: 'earned', leaveDays: 1 })
  Storage.saveRecord({ kind: 'daily', date: '2027-01-04', mode: 'leave', leaveType: 'earned', leaveDays: 1 })
  const { leaveQuotas } = Storage.getSettings({ leaveYear: '2027' })
  assert.deepEqual(JSON.parse(JSON.stringify(leaveQuotas)), {
    2026: { casual: 5, sick: 4, earned: 16.25 },
    2027: { casual: 6, sick: 6, earned: 14.75 },
  })
  const past = LeaveBalances.summarize('2026', Storage.getHistory(), leaveQuotas[2026], () => false)
  assert.equal(Object.fromEntries(past)['Casual leave'], '4.5 remaining · 0.5 of 5 used or reserved')
  Storage.saveSettings({ leaveQuotas: { ...leaveQuotas, 2027: { casual: 0, sick: 7, earned: 17.5 } } })
  assert.equal(Storage.getSettings({ leaveYear: '2027' }).leaveQuotas[2027].casual, 0)
  assert.equal(Storage.exportBackup().settings.leaveQuotas[2027].earned, 17.5)
})

test('a partial new-year quota carries earned leave through skipped years and clamps overuse to zero', () => {
  const { Storage } = browser()
  Storage.saveSettings({ leaveQuotas: { 2026: { earned: 0.75 }, 2028: { casual: 4, sick: 6 } } })
  Storage.saveRecord({ kind: 'daily', date: '2027-01-04', mode: 'leave', leaveType: 'earned', leaveDays: 1 })
  const { leaveQuotas } = Storage.getSettings({ leaveYear: '2028' })
  assert.deepEqual(JSON.parse(JSON.stringify(leaveQuotas[2028])), { casual: 4, sick: 6, earned: 0 })
  assert.equal(Storage.getSettings({ leaveYear: '2028' }).leaveQuotas[2028].earned, 0)
})

test('old backups get the default Late entry cutoff and settings imports keep a valid custom cutoff', () => {
  const { Storage } = browser()
  Storage.importBackup(example, false)
  const { lateEntryTime } = JSON.parse(readFileSync('config/app-defaults.json', 'utf8'))
  assert.equal(Storage.getSettings().lateEntryTime, lateEntryTime)
  const exported = { format: 'punchly-settings', version: 1, settings: { lateEntryTime: '10:00' } }
  Storage.importSettings(exported)
  assert.equal(Storage.getSettings().lateEntryTime, '10:00')
  assert.throws(() => Storage.importSettings({ ...exported, settings: { lateEntryTime: '25:00' } }))
  assert.equal(Storage.getSettings().lateEntryTime, '10:00')
})

test('an invalid draft or saved record cannot damage other attendance data', () => {
  const { Storage, data } = browser()
  const date = '2026-11-24'
  const leave = { kind: 'daily', date, mode: 'leave', leaveType: 'sick', leaveDays: 0.5 }
  assert.equal(Storage.saveRecord(leave), true)
  assert.equal(Storage.saveDraft(date, { notes: 'Keep this' }), true)
  const original = [...data]
  assert.equal(Storage.saveDraft(date, { mode: 'leave', leaveDays: 0.25 }), false)
  assert.match(Storage.lastError(), /invalid fields/)
  assert.equal(Storage.saveDraft(date, { mode: 'full', leaveDays: 0.5 }), false)
  assert.equal(Storage.saveDraft('2026-02-30', { mode: 'full' }), false)
  assert.equal(Storage.saveRecord({ ...leave, leaveType: 'bad' }), false)
  assert.equal(Storage.saveRecord({ ...leave, mode: 'half', leaveDays: 1 }), false)
  assert.equal(Storage.saveRecord({ ...leave, leaveDays: 2 }), false)
  assert.equal(Storage.saveRecord({ ...leave, totalMinutes: NaN }), false)
  assert.deepEqual([...data], original)
  assert.equal(Storage.getDaily(date).leaveDays, 0.5)
  assert.equal(Storage.getDraft(date).notes, 'Keep this')
  assert.equal(Storage.diagnostics().issues.length, 0)
  assert.equal(Storage.saveDraft(date, { mode: 'leave', leaveDays: 1 }), true)
  assert.equal(Storage.lastError(), '')
})

test('leave type and duration changes survive a backup round trip with descriptive audit entries', () => {
  const first = browser()
  const { Storage, Audit } = first
  const date = '2026-11-24'
  const before = { kind: 'daily', date, mode: 'leave', leaveType: 'casual' }
  const after = { ...before, leaveType: 'sick', leaveDays: 0.5 }
  const audit = Audit.track(undefined, Audit.leaveFields(before), Audit.leaveFields(after), new Date('2026-11-24T11:00:00Z'))
  assert.equal(Storage.saveRecord({ ...after, audit }), true)
  const second = browser()
  second.Storage.importBackup(JSON.parse(JSON.stringify(Storage.exportBackup())), false)
  const record = second.Storage.getDaily(date)
  assert.equal(record.leaveDays, 0.5)
  assert.deepEqual(Array.from(record.audit.events[0].changes, second.Audit.describe), [
    'Leave type Casual leave → Sick leave', 'Leave duration Full day → Half day',
  ])
})

test('undoing checkout restores the previous draft and record without touching other dates', () => {
  const { Storage } = browser()
  const date = '2026-11-24'
  Storage.saveDraft(date, { morningIn: '09:00', notes: 'Before checkout' })
  Storage.saveRecord({ kind: 'daily', date, in: '09:00', totalMinutes: 120, targetMinutes: 500 })
  const before = Storage.punchState(date)
  Storage.saveDraft(date, { morningIn: '09:00', eveningOut: '18:00' })
  Storage.saveRecord({ kind: 'daily', date, in: '09:00', out: '18:00', totalMinutes: 495, targetMinutes: 500 })
  const after = Storage.punchState(date)
  Storage.saveDraft('2026-11-23', { notes: 'Other date' })
  assert.equal(Storage.undoPunch(date, before, after), true)
  assert.equal(Storage.getDaily(date).out, undefined)
  assert.equal(Storage.getDaily(date).id, before.record.id)
  assert.equal(Storage.getDraft(date).notes, 'Before checkout')
  assert.equal(Storage.getDraft('2026-11-23').notes, 'Other date')
})

test('undo handles an unsaved first punch and refuses to overwrite a newer edit', () => {
  const { Storage } = browser()
  const date = '2026-11-24'
  const before = Storage.punchState(date)
  Storage.saveDraft(date, { morningIn: '09:00' })
  const after = Storage.punchState(date)
  Storage.saveDraft(date, { morningIn: '09:10' })
  assert.equal(Storage.undoPunch(date, before, after), false)
  assert.equal(Storage.getDraft(date).morningIn, '09:10')
  assert.equal(Storage.undoPunch(date, before, Storage.punchState(date)), true)
  assert.equal(Storage.getDraft(date), null)
})

test('undo restores the checkout draft if reverting the History entry fails', () => {
  const b = browser()
  const date = '2026-11-24'
  b.Storage.saveDraft(date, { morningIn: '09:00' })
  const before = b.Storage.punchState(date)
  b.Storage.saveDraft(date, { morningIn: '09:00', eveningOut: '18:00' })
  b.Storage.saveRecord({ kind: 'daily', date, in: '09:00', out: '18:00', totalMinutes: 495 })
  const after = b.Storage.punchState(date)
  b.setFailure(key => key === 'punchly_history')
  assert.throws(() => b.Storage.undoPunch(date, before, after), /full/)
  assert.equal(b.Storage.getDraft(date).eveningOut, '18:00')
  assert.equal(b.Storage.getDaily(date).out, '18:00')
})

test('valid backup survives export and replace round trip, including drafts and change logs', () => {
  const first = browser()
  assert.equal(first.Storage.importBackup(example, false), example.history.length)
  const backup = JSON.parse(JSON.stringify(first.Storage.exportBackup()))
  const second = browser()
  second.Storage.validateBackup(backup)
  second.Storage.importBackup(backup, false)
  assert.equal(second.Storage.getHistory().length, example.history.length)
  assert.deepEqual(JSON.parse(JSON.stringify(second.Storage.getDrafts())), example.drafts)
  assert.deepEqual(JSON.parse(JSON.stringify(second.Storage.getHistory()[0].audit)), example.history[0].audit)
  assert.equal(second.data.has('punchly_restore_recovery_v1'), false)
})

test('replace does not bring back weekly records from an older local calculator', () => {
  const b = browser({ timecard_calculator_history_v1: JSON.stringify([{ id: 'old-week', dateFormatted: '2025-01-01', header: 'Old' }]) })
  b.Storage.importBackup(example, false)
  assert.equal(b.Storage.getHistory().some(row => row.id === 'old-week'), false)
})

test('legacy history migration retries when storage could not save the imported records', () => {
  const b = browser({ timecard_calculator_history_v1: JSON.stringify([{ id: 'old-week', dateFormatted: '2025-01-01' }]) })
  b.setFailure(key => key === 'punchly_history')
  assert.equal(b.Storage.getHistory()[0].id, 'old-week')
  assert.equal(b.data.has('punchly_legacy_weekly_migrated_v1'), false)
  b.setFailure(() => false)
  assert.equal(b.Storage.getHistory()[0].id, 'old-week')
  assert.equal(JSON.parse(b.data.get('punchly_history'))[0].id, 'old-week')
})

test('backup preview reports the overnight punch and overlapping dates before any writes', () => {
  const { Storage, data } = browser()
  Storage.saveDraft('2026-10-24', { morningIn: '08:00' })
  Storage.saveRecord({ id: 'daily-existing', kind: 'daily', date: '2026-10-23', in: '09:00', out: '17:00' })
  const before = [...data]
  const result = Storage.previewBackup({ format: 'punchly-backup', version: 1, history: [
    { id: 'incoming', kind: 'daily', date: '2026-10-23', in: '09:00', out: '17:00' },
    { id: 'overnight', kind: 'daily', date: '2026-10-24', in: '22:00', out: '06:30' },
  ], drafts: { '2026-10-24': { morningIn: '22:00' } } })
  assert.equal(result.shifts, 2)
  assert.equal(result.drafts, 1)
  assert.equal(result.latestPunch, Date.parse('2026-10-25T06:30Z'))
  assert.deepEqual(Array.from(result.overlappingDates), ['2026-10-24', '2026-10-23'])
  assert.equal(result.added, 0)
  assert.equal(result.preserved, 2)
  assert.deepEqual([...data], before)
})

test('malformed and duplicate backup data is rejected before changing storage', () => {
  const b = browser({ punchly_history: '[]', punchly_settings: '{"displayName":"Existing"}' })
  const original = [...b.data]
  const invalid = structuredClone(example)
  invalid.history[0].punches.morningIn = 'not a time'
  assert.throws(() => b.Storage.importBackup(invalid, false), /not a supported/)
  assert.deepEqual([...b.data], original)
  const duplicate = structuredClone(example)
  duplicate.history.push({ ...duplicate.history[0], id: 'another-id' })
  assert.throws(() => b.Storage.importBackup(duplicate, false), /duplicate attendance dates/i)
  assert.deepEqual([...b.data], original)
  const badSettings = structuredClone(example)
  badSettings.settings.lunchLimit = '45'
  assert.throws(() => b.Storage.importBackup(badSettings, false), /not a supported/)
  assert.deepEqual([...b.data], original)
})

test('merge identifies existing attendance dates and keeps existing records', () => {
  const b = browser()
  b.Storage.importBackup(example, false)
  assert.equal(b.Storage.duplicateDates(example).length, example.history.filter(row => row.kind === 'daily').length)
  assert.equal(b.Storage.importBackup(example, true), 0)
  assert.equal(b.Storage.getHistory().length, example.history.length)
})

test('merge assigns a unique ID when different attendance dates share an ID', () => {
  const b = browser()
  const original = example.history[0]
  b.Storage.importBackup({ ...example, drafts: {}, history: [original] }, false)
  const incoming = { ...original, date: '2026-01-28' }
  assert.equal(b.Storage.importBackup({ ...example, drafts: {}, history: [incoming] }), 1)
  assert.equal(b.Storage.getDaily(original.date).id, original.id)
  assert.notEqual(b.Storage.getDaily(incoming.date).id, original.id)
  assert.equal(b.Storage.diagnostics().issues.length, 0)
})

test('restore recalculates completed punches and preserves newer pending draft edits', () => {
  const b = browser()
  const original = {
    ...example.history[0], totalMinutes: 99999, minimumLunch: true,
    out: '10:00', punches: { morningIn: '09:00', eveningOut: '10:00' },
  }
  const second = { ...original, id: 'second', date: '2026-01-28' }
  const audit = b.Audit.track(original.audit, { notes: '' }, { notes: 'Pending' }, new Date('2026-01-29T12:00Z'))
  const settings = JSON.parse('{"targetShift":null,"evil":"discard","__proto__":{"evil":true},"font":"satoshi"}')
  b.Storage.importBackup({
    ...example, settings, history: [original, second],
    drafts: { [original.date]: { morningIn: '09:01' }, [second.date]: { notes: 'Pending', audit } },
  }, false)
  assert.equal(b.Storage.getDaily(original.date).totalMinutes, 15)
  assert.equal(b.Storage.getDaily(original.date).extraMinutes, 0)
  assert.equal(b.Storage.getDaily(original.date).targetMet, false)
  assert.equal(b.Storage.getDraft(original.date), null)
  assert.equal(b.Storage.getDraft(second.date).notes, 'Pending')
  const saved = JSON.parse(b.data.get('punchly_settings'))
  assert.equal(saved.targetShift, '08:20')
  assert.equal(saved.font, 'manrope')
  assert.equal(Object.hasOwn(saved, 'evil') || Object.hasOwn(saved, '__proto__'), false)
})

test('failed readback rolls back a full or settings-only import', () => {
  for (const mode of ['backup', 'settings']) {
    const initial = { punchly_history: '[]', punchly_settings: '{"displayName":"Original"}' }
    const b = browser(initial)
    b.discardWrite((key, value) => key === 'punchly_settings' && value.includes('"Changed"'))
    const settings = { displayName: 'Changed' }
    assert.throws(() => mode === 'backup'
      ? b.Storage.importBackup({ ...example, settings }, false)
      : b.Storage.importSettings({ format: 'punchly-settings', version: 1, settings }), /original data was restored/i)
    assert.deepEqual(Object.fromEntries(b.data), initial)
  }
})

test('a timestamp and date-only record on the same local day are diagnosed as duplicates', () => {
  const date = '2026-11-02'
  const raw = JSON.stringify([{ id: 'first', date }, { id: 'second', date: `${date}T00:00` }])
  const b = browser({ punchly_history: raw })
  assert.equal(b.Storage.getHistory().length, 0)
  assert.match(b.Storage.diagnostics().issues[0].message, /duplicate dates/i)
  assert.equal(b.data.get('punchly_history'), raw)
})

test('cached history refreshes after external changes and never exposes stale data after corruption', () => {
  const b = browser()
  b.Storage.importBackup(example, false)
  const original = example.history[0]
  assert.equal(b.Storage.getDaily(original.date).id, original.id)
  b.Storage.getHistory().pop()
  assert.equal(b.Storage.getHistory().length, example.history.length)
  b.externalChange('punchly_history', JSON.stringify([{ ...original, notes: 'Changed in another tab' }]))
  assert.equal(b.Storage.getDaily(original.date).notes, 'Changed in another tab')
  b.externalChange('punchly_history', '{broken')
  assert.equal(b.Storage.getDaily(original.date), undefined)
  assert.ok(b.Storage.diagnostics().issues.some(issue => issue.key === 'punchly_history'))
})

test('repeated daily lookups reuse validated history instead of revalidating every record', () => {
  const b = browser()
  b.Storage.importBackup(example, false)
  let validations = 0
  const original = b.Audit.valid
  b.Audit.valid = value => { validations++; return original(value) }
  b.Storage.getDaily(example.history[0].date)
  const first = validations
  assert.ok(first > 0)
  for (let i = 0; i < 10; i++) b.Storage.getDaily(example.history[0].date)
  assert.equal(validations, first)
})

test('corrupted history is reported and preserved rather than normalized or overwritten', () => {
  for (const raw of ['{broken', '[{"date":"2026-11-23","punches":{"morningIn":"bad"}}]', '[{"date":"2026-11-23","totalMinutes":"oops"}]']) {
    const b = browser({ punchly_history: raw })
    const state = b.Storage.diagnostics()
    assert.ok(state.issues.some(issue => issue.key === 'punchly_history'))
    assert.equal(b.Storage.saveRecord({ id: 'x', kind: 'daily', date: '2026-11-23' }), false)
    assert.equal(b.data.get('punchly_history'), raw)
    assert.equal(b.Storage.recoveryData().raw.punchly_history, raw)
    assert.throws(() => b.Storage.exportBackup(), /recovery/i)
  }
})

test('quota failure during replace restores original raw data', () => {
  const initial = { punchly_history: '[]', punchly_settings: '{"displayName":"Original"}', punchly_daily_drafts: '{}' }
  const b = browser(initial)
  let failed = false
  b.setFailure(key => key === 'punchly_daily_drafts' && !failed && (failed = true))
  assert.throws(() => b.Storage.importBackup(example, false), /storage is full.*original data was restored/i)
  for (const [key, value] of Object.entries(initial)) assert.equal(b.data.get(key), value)
  assert.equal(b.data.has('punchly_restore_recovery_v1'), false)
})

test('when automatic rollback fails the recovery copy remains available and can be restored later', () => {
  const initial = { punchly_history: '[]', punchly_settings: '{"displayName":"Original"}' }
  const b = browser(initial)
  b.setFailure(key => key === 'punchly_history')
  assert.throws(() => b.Storage.importBackup(example, false), /automatic recovery failed/i)
  assert.equal(b.Storage.recoveryData().raw.punchly_settings, initial.punchly_settings)
  b.setFailure(() => false)
  b.Storage.recoverPrevious()
  for (const [key, value] of Object.entries(initial)) assert.equal(b.data.get(key), value)
  assert.equal(b.data.has('punchly_restore_recovery_v1'), false)
})

test('quota errors creating a recovery copy prevent replacement and are reported on ordinary writes', () => {
  const b = browser({ punchly_history: '[]' })
  b.setFailure(key => key === 'punchly_restore_recovery_v1')
  assert.throws(() => b.Storage.importBackup(example, false), /storage is full/i)
  assert.equal(b.data.get('punchly_history'), '[]')
  b.setFailure(key => key === 'punchly_settings')
  assert.equal(b.Storage.saveSettings({}), false)
  assert.match(b.events.at(-1).detail, /storage is full/i)
})

test('new annual quotas do not mark a clean installation as configured', () => {
  const { Storage, data } = browser()
  const initial = Storage.getSettings({ leaveYear: '2026' })
  assert.equal(initial.leaveQuotas[2026].casual, 6)
  assert.equal(Storage.needsSetup(), true)
  assert.equal(data.has(Storage.keys.SETTINGS), false)
  assert.equal(Storage.finishSetup(initial), true)
  assert.equal(Storage.needsSetup(), false)
  assert.equal(Storage.getSettings().leaveQuotas[2026].sick, 6)
})

test('Merge preserves a local punch through export and Replace even with a newer incoming checkout', () => {
  const { Storage, Audit } = browser()
  const date = '2026-12-10'
  const draft = { morningIn: '10:30', audit: Audit.track(null, {}, { morningIn: '10:30' }, new Date('2026-12-10T05:00Z')) }
  Storage.saveDraft(date, draft)
  const incoming = { format: 'punchly-backup', version: 1, history: [
    { id: 'completed', kind: 'daily', date, in: '09:00', out: '18:00',
      audit: Audit.track(null, {}, { eveningOut: '18:00' }, new Date('2026-12-10T12:30Z')) },
    { id: 'other', kind: 'daily', date: '2026-12-09', in: '09:00', out: '18:00' }
  ], drafts: { [date]: { morningIn: '09:00' } } }
  assert.deepEqual([...Storage.duplicateDates(incoming)], [date])
  const preview = Storage.previewBackup(incoming)
  assert.equal(preview.preserved, 1)
  assert.equal(preview.added, 1)
  assert.equal(Storage.importBackup(incoming, true), preview.added)
  const target = browser().Storage
  target.importBackup(JSON.parse(JSON.stringify(Storage.exportBackup())), false)
  for (const app of [Storage, target]) {
    assert.equal(app.getDaily(date), undefined)
    assert.deepEqual(JSON.parse(JSON.stringify(app.getDraft(date))), JSON.parse(JSON.stringify(draft)))
    assert.equal(app.getDaily('2026-12-09').out, '18:00')
  }
})

test('reset removes pending recovery and rolls back if the reset marker was discarded', () => {
  const b = browser({ punchly_settings: '{"displayName":"Original"}', unrelated: 'other' })
  const { Storage, data } = b
  data.set('punchly_restore_recovery_v1', JSON.stringify(Storage.recoveryData()))
  assert.equal(Storage.diagnostics().recovery, true)
  b.discardWrite(key => key === Storage.resetKey)
  assert.equal(Storage.reset(), false)
  assert.equal(Storage.diagnostics().recovery, true)
  assert.equal(Storage.getSettings().displayName, 'Original')
  b.discardWrite(() => false)
  assert.equal(Storage.reset(), true)
  assert.equal(Storage.diagnostics().recovery, false)
  assert.throws(() => Storage.recoverPrevious(), /No recovery/)
  assert.equal(Storage.needsSetup(), true)
  assert.equal(data.get('unrelated'), 'other')
})

test('draft cache refreshes on storage events and failed writes never leak into views', () => {
  const { Storage, draftReads, externalChange, setFailure } = browser()
  const date = '2026-12-10'
  Storage.saveDraft(date, { morningIn: '09:00' })
  const before = draftReads()
  for (let i = 0; i < 50; i++) assert.equal(Storage.getDraft(date).morningIn, '09:00')
  assert.equal(draftReads(), before + 1)
  externalChange(Storage.keys.DRAFTS, JSON.stringify({ [date]: { morningIn: '09:30' } }))
  assert.equal(Storage.getDraft(date).morningIn, '09:30')
  setFailure(key => key === Storage.keys.DRAFTS)
  assert.equal(Storage.saveDraft(date, { morningIn: '10:00' }), false)
  assert.equal(Storage.getDraft(date).morningIn, '09:30')
  setFailure(() => false)
  Storage.deleteDraft(date)
  assert.equal(Storage.getDraft(date), null)
})
