import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const calendar = {
  schemaVersion: 1,
  years: {
    2027: {
      approval: { by: 'Calendar owner', date: '2026-11-25' },
      holidays: [{ date: '2027-03-22', name: 'Regional festival' }],
      optionalLeaves: [{ date: '2027-04-14', name: 'Optional festival' }],
    },
  },
}

function browser(initial, protocol = 'https:', bundled = null) {
  const memory = new Map([['punchly_holiday_calendar_v1', initial ? JSON.stringify(initial) : null]])
  let payload = calendar
  let offline = false
  const context = {
    location: { protocol }, AbortSignal,
    document: { getElementById: () => bundled ? { textContent: JSON.stringify(bundled) } : null },
    fetch: async () => Response.json(payload, { headers: offline ? { 'X-Punchly-Offline': '1' } : {} }),
    localStorage: { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) },
  }
  for (const name of ['shift', 'holidays', 'attendance']) runInNewContext(readFileSync(`js/${name}.js`, 'utf8'), context)
  return { ...runInNewContext('({ Shift, Holidays, Attendance })', context), setPayload(data, fallback = false) {
    payload = data
    offline = fallback
  } }
}

test('the published holiday calendar conforms to the schema', () => {
  const { Holidays } = browser()
  const published = JSON.parse(readFileSync('config/holidays.json', 'utf8'))
  assert.equal(published.schemaVersion, 2)
  assert.deepEqual([...Holidays.validate(published).keys()], Object.keys(published.years))
})

test('day-month-year dates normalize and retain the correct weekday', () => {
  const { Holidays } = browser()
  const feed = { schemaVersion: 2, years: { 2028: {
    approval: { by: 'Calendar owner', date: '25-11-2027' },
    holidays: [{ date: '29-02-2028', name: 'Leap day' }],
    optionalLeaves: [{ date: '05-12-2028', name: 'Optional' }],
  } } }
  const year = Holidays.validate(feed).get('2028')
  assert.equal(year.approval.date, '2027-11-25')
  assert.equal(year.holidays.get('2028-02-29'), 'Leap day')
  assert.equal(year.optionalLeaves.get('2028-12-05'), 'Optional')
  assert.equal(Holidays.displayDate('2028-02-29'), '29-02-2028')
  const format = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' })
  assert.equal(Holidays.weekday('2028-02-29'), format.format(new Date('2028-02-29T00:00Z')))
  for (const date of ['31-02-2028', '2028-02-29', '28-02-2029']) {
    feed.years[2028].holidays[0].date = date
    assert.throws(() => Holidays.validate(feed), /invalid or duplicate date/i)
  }
})

test('opening the local HTML uses the bundled holiday calendar', () => {
  const { Shift, Holidays } = browser(null, 'file:', calendar)
  Holidays.connect(() => {}).refresh(true)
  assert.equal(Shift.calendarHoliday('2027-03-22'), 'Regional festival')
})

test('holiday artwork resolves aliases and uses only the requested day period', () => {
  const { Holidays } = browser()
  const scenes = { deepavali: { evening: 'diwali.webp' }, saturday: { morning: 'sat.webp' }, birthday: { evening: 'birthday.webp' } }
  assert.equal(Holidays.sceneFor(scenes, 'Diwali', 'evening'), 'diwali.webp')
  assert.equal(Holidays.sceneFor(scenes, '3rd Saturday holiday', 'morning'), 'sat.webp')
  assert.equal(Holidays.sceneFor(scenes, 'Diwali', 'night'), undefined)
  assert.equal(Holidays.sceneFor(scenes, 'Christmas', 'morning'), undefined)
  assert.equal(Holidays.sceneFor(scenes, 'Birthday', 'evening'), undefined)
})

test('Punch uses matching birthday, New Year, and holiday artwork', () => {
  const nodes = new Map()
  const scene = name => `./assets/day_theme_assets/${name}.webp`
  const catalog = {
    birthday: { morning: scene('birthday/morning'), evening: scene('birthday/evening') },
    christmas: { afternoon: scene('christmas/afternoon'), evening: scene('christmas/evening') },
    'new-year': { evening: scene('new-year/evening') },
  }
  const context = {
    URL,
    window: { matchMedia: () => ({}) },
    document: {
      baseURI: 'https://example.test/Punchly/',
      getElementById(id) {
        if (id === 'bundledHolidayScenes') return { textContent: JSON.stringify(catalog) }
        if (!nodes.has(id)) {
          const styles = new Map()
          nodes.set(id, {
            attributes: new Map(), styles, dataset: {},
            style: { setProperty: (name, value) => styles.set(name, value), removeProperty: name => styles.delete(name) },
            addEventListener() {}, replaceChildren() {},
            toggleAttribute(name, value) { this.attributes.set(name, value) },
          })
        }
        return nodes.get(id)
      },
    },
  }
  for (const name of ['shift', 'holidays', 'settings', 'guided-punch']) {
    runInNewContext(readFileSync(`js/${name}.js`, 'utf8'), context)
  }
  const { GuidedPunch, Preferences } = runInNewContext('({ GuidedPunch, Preferences })', context)
  const settings = { birthday: '12-25' }
  const punch = GuidedPunch.connect({
    isBirthday: now => Preferences.isBirthday(settings, now),
    getShift: () => ({ date: '2026-12-25', mode: 'holiday', holiday: 'Christmas', punches: {}, result: {} }),
    formatDate: date => date,
  })
  const scenery = nodes.get('guidedScenery')
  function check(now, path, birthday) {
    punch.refresh(now)
    assert.ok(scenery.styles.get('--special-scene').includes(scene(path).slice(1)))
    assert.equal(scenery.attributes.get('data-birthday-art'), birthday)
  }
  check(new Date(2026, 11, 25, 9), 'birthday/morning', true)
  check(new Date(2026, 11, 25, 13), 'christmas/afternoon', false)
  check(new Date(2026, 11, 25, 18), 'birthday/evening', true)
  check(new Date(2026, 11, 26, 18), 'christmas/evening', false)
  settings.birthday = ''
  check(new Date(2026, 11, 25, 18), 'christmas/evening', false)
  check(new Date(2027, 0, 1, 18), 'new-year/evening', false)
  check(new Date(2027, 0, 1, 13), 'christmas/afternoon', false)
  check(new Date(2027, 0, 2, 18), 'christmas/evening', false)
})

test('the holiday feed overrides only its listed years', async () => {
  const { Shift, Holidays, Attendance } = browser()
  const feed = Holidays.connect(() => {})
  await feed.refresh(true)
  assert.equal(Shift.nationalHoliday('2027-03-22'), 'Regional festival')
  assert.equal(Shift.nationalHoliday('2027-01-26'), undefined)
  assert.equal(Shift.nationalHoliday('2028-01-26'), 'Republic Day')
  assert.equal(Shift.holidaysForYear('2027').approval.by, 'Calendar owner')
  assert.deepEqual(Array.from(Shift.nationalHolidayDates('2027-03-01', '2027-04-30')), ['2027-03-22'])
  assert.equal(Attendance.stateFor('2027-04-14', '2027-02-01', null, [1, 2, 3, 4, 5]), 'optional')
  assert.equal(Attendance.stateFor('2027-04-14', '2027-04-15', { mode: 'leave' }, [1, 2, 3, 4, 5]), 'leave')
  assert.equal(Shift.recordStatus({ date: '2027-03-22', kind: 'daily', in: '08:00', out: '17:00', targetMet: true }), 'Worked on holiday · Target met')
})

test('the bundled offline feed works without replacing a newer validated calendar', async () => {
  const updated = structuredClone(calendar)
  updated.years[2027].holidays[0].name = 'Revised festival'
  for (const initial of [null, updated]) {
    const { Shift, Holidays, setPayload } = browser(initial)
    setPayload(calendar, true)
    await Holidays.connect(() => {}).refresh(true)
    assert.equal(Shift.nationalHoliday('2027-03-22'), initial ? 'Revised festival' : 'Regional festival')
  }
})

test('holiday refresh retains the last validated calendar when the next update is invalid', async () => {
  const { Shift, Holidays, setPayload } = browser()
  let changes = 0
  const feed = Holidays.connect(() => { changes++ })
  await feed.refresh(true)
  const invalid = structuredClone(calendar)
  invalid.years[2027].optionalLeaves.push({ date: '2027-03-22', name: 'Duplicate' })
  setPayload(invalid)
  assert.throws(() => Holidays.validate(invalid), /duplicate/)
  await feed.refresh(true)
  assert.equal(changes, 1)
  assert.equal(Shift.nationalHoliday('2027-03-22'), 'Regional festival')
})
