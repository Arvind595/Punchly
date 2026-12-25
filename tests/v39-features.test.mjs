import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { holidayWarnings } from '../scripts/holiday-check.mjs'

function classic(file, name, context = {}) {
  return runInNewContext(`${readFileSync(`js/${file}.js`, 'utf8')}\n${name}`, {
    TextEncoder, TextDecoder, crypto, btoa, atob, ...(name === 'LeaveBalances' ? { Shift: classic('shift', 'Shift') } : {}), ...context,
  })
}

test('encrypted backups round-trip with fresh parameters and reject wrong passwords and changes', async () => {
  const tool = classic('backup-crypto', 'BackupCrypto')
  const content = JSON.stringify({ format: 'punchly-backup', history: [{ notes: '家族と休暇', id: 'private-id' }] })
  const passphrase = 'some long example passphrase'
  const first = JSON.parse(await tool.encrypt(content, passphrase))
  const second = JSON.parse(await tool.encrypt(content, passphrase))
  assert.notEqual(first.salt, second.salt)
  assert.notEqual(first.iv, second.iv)
  assert.equal(await tool.decrypt(first, passphrase), content)
  assert.doesNotMatch(JSON.stringify(first), /private-id|家族/)
  await assert.rejects(tool.decrypt(first, 'wrong password'), /incorrect or.*damaged/)
  first.data = (first.data[0] === 'A' ? 'B' : 'A') + first.data.slice(1)
  await assert.rejects(tool.decrypt(first, passphrase), /incorrect or.*damaged/)
})

test('half-day leave and comp-off use holiday exclusions, target thresholds, and carryover', () => {
  const tool = classic('leave-balances', 'LeaveBalances')
  const record = (date, mode, extra = {}) => ({ date, mode, kind: 'daily', ...extra })
  const completed = (totalMinutes, targetMinutes) => ({ in: '09:00', out: '17:00', totalMinutes, targetMinutes })
  const calendar = new Set(['2026-12-20', '2026-12-25', '2026-12-27', '2027-01-02', '2027-01-03'])
  const records = [
    record('2026-12-20', 'full', completed(1, 500)),
    record('2026-12-25', 'full', completed(500, 500)),
    record('2026-12-27', 'half', completed(250, 250)),
    record('2027-01-01', 'leave', { leaveType: 'comp' }),
    record('2027-01-02', 'leave', { leaveType: 'casual' }),
    record('2027-01-03', 'full', completed(249, 500)),
    record('2027-01-04', 'leave', { leaveType: 'casual', leaveDays: 0.5 }),
    record('2027-01-05', 'leave', { leaveType: 'casual' }),
    record('2027-01-06', 'leave'),
    record('2027-01-07', 'half', { ...completed(250, 250), leaveType: 'sick', leaveDays: 0.5 }),
    record('2027-01-08', 'half', completed(250, 250)),
  ]
  const rows = Object.fromEntries(tool.summarize('2027', records, { casual: 0.5 }, date => calendar.has(date)))
  assert.equal(rows['Casual leave'], '1 over quota · 1.5 of 0.5 used or reserved')
  assert.equal(rows['Comp-off'], '0.5 remaining · 0 earned this year · 1 used or reserved')
  assert.equal(rows['Sick leave'], '0.5 used or reserved · No quota set')
  assert.equal(rows['Uncategorized leave'], '1')
})

test('comp-off consumes older credits first and expires after the configured calendar days', () => {
  const tool = classic('leave-balances', 'LeaveBalances')
  const worked = (date, totalMinutes) => ({
    date, kind: 'daily', mode: 'full', in: '09:00', out: '17:00', targetMinutes: 500, totalMinutes,
  })
  const credit = worked('2026-12-25', 500)
  const later = worked('2027-01-17', 250)
  const records = [
    later, credit,
    {date: '2027-01-22', kind: 'daily', mode: 'leave', leaveType: 'comp', leaveDays: 0.5},
    {date: '2027-01-25', kind: 'daily', mode: 'leave', leaveType: 'comp', leaveDays: 0.5},
  ]
  const rows = expiryDays => Object.fromEntries(tool.summarize('2027', records, {},
    date => [credit.date, later.date].includes(date), { today: '2027-01-25', expiryDays }))
  assert.equal(rows(0)['Comp-off'], '0.5 remaining · 0.5 earned this year · 1 used or reserved')
  assert.equal(rows(30)['Comp-off'], '0 remaining · 0.5 earned this year · 1 used or reserved')
  assert.equal(rows(1)['Comp-off'], '0 remaining · 0.5 earned this year · 1 used or reserved · 1 uncovered')
})

test('scheduled folder encryption keeps a non-extractable key and produces portable backups', async () => {
  const tool = classic('backup-crypto', 'BackupCrypto')
  const password = 'a temporary testing passphrase'
  const material = structuredClone(await tool.prepare(password))
  assert.equal(material.key.extractable, false)
  const first = JSON.parse(await tool.encryptWith('private backup one', material))
  const second = JSON.parse(await tool.encryptWith('private backup two', material))
  assert.equal(first.salt, second.salt)
  assert.notEqual(first.iv, second.iv)
  assert.equal(await tool.decrypt(second, password), 'private backup two')
})

test('a February 29 birthday uses February 28 only in non-leap years', () => {
  const { isBirthday } = classic('settings', 'Preferences', { window: { matchMedia: () => ({}) } })
  const settings = { birthday: '02-29' }
  assert.equal(isBirthday(settings, new Date(2027, 1, 28, 12)), true)
  assert.equal(isBirthday(settings, new Date(2027, 2, 1, 12)), false)
  assert.equal(isBirthday(settings, new Date(2028, 1, 28, 12)), false)
  assert.equal(isBirthday(settings, new Date(2028, 1, 29, 12)), true)
})

test('calendar exports use all-day local dates, escape event names and fold Unicode lines', () => {
  const tool = classic('calendar-file', 'CalendarFile')
  const output = tool.build([
    { date: '2026-12-25', name: 'Festive, Day; with a slash\\and\n' + '祝'.repeat(45), kind: 'holiday' },
    { date: '2026-12-26', name: 'Reserved leave', kind: 'leave' },
  ], new Date('2026-11-30T00:00Z'))
  assert.match(output, /DTSTART;VALUE=DATE:20261225\r\nDURATION:P1D/)
  assert.match(output, /SUMMARY:Festive\\, Day\\; with a slash\\\\and\\n/)
  assert.match(output, /DTSTAMP:20261130T000000Z/)
  assert.match(output, /TRANSP:TRANSPARENT/)
  assert.match(output, /TRANSP:OPAQUE/)
  for (const line of output.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  assert.match(output.replace(/\r\n /g, ''), /祝{45}/)
})

test('the .ics export defaults to named holidays and avoids duplicate events with recurring weekends', async () => {
  const tool = classic('calendar-file', 'CalendarFile')
  const holidays = new Map([['2027-01-02', 'Special Saturday'], ['2027-01-03', 'Special Sunday']])
  const records = [
    {date: '2027-01-03', kind: 'daily', mode: 'leave'},
    {date: '2027-01-04', kind: 'daily', mode: 'leave', leaveDays: 0.5},
  ]
  const downloads = []
  const browser = classic('export', 'window', {
    window: {}, Blob, CalendarFile: tool, Audit: {},
    Shift: { fields: [], holidaysForYear: () => ({ holidays }), calendarHoliday: date => holidays.get(date) },
    PunchlyStorage: { getHistory: () => records },
    ExportDelivery: { prepareReport: make => make(async content => { downloads.push(content); return 'download' }, undefined, () => {}) },
    document: { querySelector: () => ({content: '39'}) },
  })
  await browser.exportCalendarFile('2027', '2027-01-01', [1, 2, 3, 4, 5, 6])
  const defaults = downloads[0]
  assert.equal((defaults.match(/BEGIN:VEVENT/g) || []).length, 3)
  assert.doesNotMatch(defaults, /RRULE/)
  assert.match(defaults, /SUMMARY:Reserved half-day leave\r\nTRANSP:TRANSPARENT/)

  await browser.exportCalendarFile('2027', '2027-01-01', [1, 2, 3, 4, 5, 6], true)
  const recurring = downloads[1]
  assert.equal((recurring.match(/BEGIN:VEVENT/g) || []).length, 5)
  assert.match(recurring, /RRULE:FREQ=MONTHLY;BYDAY=1SA,3SA;UNTIL=20271231\r\nEXDATE;VALUE=DATE:20270102/)
  assert.match(recurring, /RRULE:FREQ=WEEKLY;BYDAY=SU;UNTIL=20271231\r\nEXDATE;VALUE=DATE:20270103/)
  assert.equal(tool.weekends('2027', false, []).length, 1)
})

test('holiday check detects missing upcoming coverage and a bad Good Friday date', () => {
  const calendar = year => ({
    holidays: new Map([[year === 2026 ? '2026-04-03' : '2027-03-15', 'Good Friday'],
      [year === 2026 ? '2026-10-01' : '2027-11-12', 'Diwali']]),
    optionalLeaves: new Map(),
  })
  const years = new Map([['2026', calendar(2026)]])
  assert.deepEqual(holidayWarnings(years, new Date('2026-10-01')), [])
  assert.match(holidayWarnings(years, new Date('2026-11-30'))[0], /2027.*60 days/)
  years.set('2027', calendar(2027))
  assert.deepEqual(holidayWarnings(years, new Date('2026-11-30')), [
    'Good Friday is listed as 2027-03-15. The Gregorian date is 2027-03-26.',
    'Diwali falls 407 days after 2026-10-01, on 2027-11-12. Expected about 354 or 384 days. Verify the approved date.',
  ])
  const list = (...rows) => ({ holidays: new Map(rows), optionalLeaves: new Map() })
  const pair = (first, second, name) => holidayWarnings(new Map([['2026', list([first, name])], ['2027', list([second, name])]]), new Date('2026-10-01'))
  assert.deepEqual(pair('2026-05-27', '2027-05-17', 'Bakrid'), [])
  assert.match(pair('2026-05-27', '2027-05-26', 'Bakrid')[0], /364 days/)
  assert.deepEqual(pair('2026-03-19', '2027-04-07', 'Ugadi'), [])
})

test('update polling uses version.json and reloads only after the user chooses Reload', async () => {
  const nodes = new Map()
  const listeners = new Map()
  const calls = []
  let elapsed = 0
  let dialogOpen = false
  let reloads = 0
  let poll
  const app = classic('app-tools', 'AppTools', {
    AbortController, setTimeout, clearTimeout,
    Date: { now: () => elapsed },
    setInterval(callback, time) { assert.equal(time, 900000); poll = callback },
    navigator: { onLine: true },
    location: { protocol: 'https:', reload() { reloads++ } },
    sessionStorage: { setItem(key, version) { calls.push([key, version]) } },
    window: { addEventListener() {} },
    document: {
      hidden: false, addEventListener() {},
      querySelector: () => dialogOpen,
      getElementById(id) {
        if (!nodes.has(id)) nodes.set(id, {
          dataset: {}, addEventListener(type, listener) { listeners.set(id, listener) },
          setAttribute() {}, removeAttribute() {},
        })
        return nodes.get(id)
      },
    },
    fetch: async (url, options) => {
      calls.push(url)
      assert.equal(options.cache, 'no-cache')
      return Response.json({ version: 40 })
    },
  })
  assert.equal(await app.connectUpdates('39', notice => calls.push(notice)), 'ready')
  assert.equal(nodes.get('updateReady').hidden, false)
  assert.equal(reloads, 0)
  elapsed = 899999
  await poll()
  assert.deepEqual(calls, ['version.json'])
  dialogOpen = true
  await listeners.get('applyUpdate')()
  assert.equal(reloads, 0)
  assert.match(calls.at(-1), /Finish the open dialog/)
  dialogOpen = false
  await listeners.get('applyUpdate')()
  assert.equal(reloads, 1)
  assert.deepEqual(calls.at(-1), ['punchly-update-39', '40'])
})

test('a same-version update requires Reload and waits for a matching worker build', async () => {
  const nodes = new Map()
  const notices = []
  let reloads = 0
  let current = '111111111111'
  let published = current
  const controller = {
    postMessage({ type }, [port]) {
      assert.equal(type, 'punchly-build')
      port.postMessage({ version: 44, build: current })
      port.close()
    }
  }
  const serviceWorker = {
    controller, addEventListener() {}, removeEventListener() {},
    register: async () => ({ active: controller, update: async () => {} })
  }
  const app = classic('app-tools', 'AppTools', {
    AbortController, MessageChannel, setTimeout, clearTimeout, setInterval() {},
    navigator: { onLine: true, serviceWorker },
    location: { protocol: 'https:', reload() { reloads++ } },
    window: { isSecureContext: true, addEventListener() {} },
    document: {
      addEventListener() {}, querySelector: () => null,
      getElementById(id) {
        if (!nodes.has(id)) nodes.set(id, {
          dataset: {}, setAttribute() {}, removeAttribute() {},
          addEventListener(name, handle) { this[name] = handle }
        })
        return nodes.get(id)
      }
    },
    fetch: async () => Response.json({ version: 44, build: published })
  })
  assert.equal(await app.connectUpdates('44', msg => notices.push(msg), current), 'current')
  published = '222222222222'
  await nodes.get('refreshPage').click()
  assert.equal(nodes.get('updateReady').hidden, false)
  assert.equal(reloads, 0)
  await nodes.get('applyUpdate').click()
  assert.match(notices.at(-1), /still preparing/)
  assert.equal(reloads, 0)
  current = published
  await nodes.get('applyUpdate').click()
  assert.equal(reloads, 1)
})
