const day = 86400000
const festivalAliases = new Map([
  ['diwali', 'deepavali'], ['vijayadashami-ayudha-pooja', 'dussehra'],
  ['eid-al-fitr', 'ramzan'], ['eid-al-adha', 'bakrid'], ['janmashtami', 'krishna-jayanti']
])
const movable = new Set(['maha-shivaratri', 'ramzan', 'bakrid', 'good-friday', 'onam', 'ugadi',
  'ganesh-chaturthi', 'dussehra', 'deepavali', 'krishna-jayanti'])
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function goodFriday(year) {
  // Gregorian Easter (Meeus/Jones/Butcher), then go back two days.
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  const easter = Date.UTC(year, Math.floor(n / 31) - 1, n % 31 + 1)
  return new Date(easter - 2 * day).toISOString().slice(0, 10)
}

export function holidayWarnings(years, today = new Date()) {
  const warnings = []
  const year = today.getUTCFullYear()
  const next = year + 1
  if (Date.UTC(next, 0, 1) - today.getTime() <= 60 * day && !years.has(String(next))) {
    warnings.push(`No approved holiday list for ${next}, which starts within 60 days.`)
  }
  let previous = new Map()
  for (const [key, schedule] of [...years].sort(([a], [b]) => a.localeCompare(b))) {
    const current = new Map()
    for (const [date, name] of [...schedule.holidays, ...schedule.optionalLeaves]) {
      const label = slug(name)
      const festival = festivalAliases.get(label) ?? label
      if (!movable.has(festival)) continue
      const earlier = previous.get(festival)
      const monthDay = value => Date.parse(`2000-${value.slice(5)}`)
      if (earlier && Number(earlier.slice(0, 4)) === Number(key) - 1) {
        const difference = Math.abs(monthDay(date) - monthDay(earlier)) / day
        if (Math.min(difference, 366 - difference) > 21) {
          warnings.push(`${name} moves by more than three weeks between ${earlier} and ${date}. Verify the approved date.`)
        }
      }
      if (festival === 'good-friday' && date !== goodFriday(Number(key))) {
        warnings.push(`Good Friday is listed as ${date}. The Gregorian date is ${goodFriday(Number(key))}.`)
      }
      current.set(festival, date)
    }
    previous = current
  }
  return warnings
}
