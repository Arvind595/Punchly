import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const require = createRequire(import.meta.url)
const XLSX = require('../vendor/xlsx-0.20.3.mini.js')
const backup = JSON.parse(readFileSync('test-data/Punchly_v18_test_backup.json', 'utf8'))

function csvRows(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell); cell = '' }
    else if (char === '\n' && !quoted) { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (char !== '\r' || quoted) cell += char
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

function environment() {
  const values = new Map()
  const blobs = []
  const lines = []
  const pdfPages = []
  let pageStart = 0
  const statusColors = new Map()
  const nodes = { exportChangeLogs: { checked: true }, exportExcel: { setAttribute() {}, removeAttribute() {} }, exportStatus: {} }
  const png = readFileSync('assets/icon-192.png').toString('base64')
  const jpeg = readFileSync('assets/punch-countryside.jpg').toString('base64')
  const canvas = { getContext: () => ({ scale() {}, fillRect() {},
    fillText(text) { lines.push(text); statusColors.set(text, this.fillStyle) }, measureText: value => ({ width: value.length * 7 }) }),
    toBlob(done, type, quality) {
      if (type === 'image/jpeg') {
        pdfPages.push({ lines: lines.slice(pageStart), width: this.width, height: this.height, quality })
        pageStart = lines.length
      }
      done(new Blob([Buffer.from(type === 'image/jpeg' ? jpeg : png, 'base64')], { type }))
    },
  }
  const context = {
    localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) },
    console, Blob, TextEncoder, TextDecoder, Uint8Array, DataView, atob, Intl, Event, setTimeout() {},
    URL: { createObjectURL: blob => { blobs.push(blob); return 'blob:report' }, revokeObjectURL() {} },
    document: { getElementById: id => nodes[id], querySelector: () => ({ content: '30' }),
      createElement: type => type === 'canvas' ? canvas : { click() {} } },
    window: { dispatchEvent() {}, showPunchlyToast() {}, XLSX },
    BackupCrypto: { available: () => false, maxBytes: 10 * 1024 * 1024 },
    ExportDelivery: {
      chooseEncryption: async () => false,
      prepareReport(make) { return make((...args) => this.offer(...args), undefined, () => {}) },
      async offer(content, name, type) { blobs.push(new Blob([content], { type })); return 'download' },
    },
    UiSounds: { feedback: () => () => {}, startLoading: () => () => {}, play() {} },
    Setup: { isDeviceProfile: async () => false }, Charts: { exportChart: () => canvas },
  }
  for (const name of ['shift', 'holidays', 'audit', 'leave-balances', 'storage', 'export-workbook']) runInNewContext(readFileSync(`js/${name}.js`, 'utf8'), context)
  runInNewContext('this.Storage = PunchlyStorage', context)
  context.Storage.importBackup(backup, false)
  context.window.getExportRecords = () => context.Storage.getHistory().slice(0, 2)
  runInNewContext(readFileSync('js/export.js', 'utf8'), context)
  return { context, blobs, lines, statusColors, pdfPages }
}

test('the holiday PNG prints weekdays and day-month-year dates', async () => {
  const e = environment()
  const format = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' })
  await e.context.window.exportHolidayCalendar('2026')
  assert.deepEqual(e.lines.slice(4, 7), ['26-01-2026', format.format(new Date('2026-01-26T00:00Z')), 'Republic Day'])
  assert.equal(e.blobs[0].type, 'image/png')
})

test('CSV and Excel reports can be read back with their records and change logs', async () => {
  const e = environment()
  const profile = { displayName: 'Nila Demo', employeeId: '00142', employeeEmail: 'nila@example.com', role: '=Supervisor', department: 'Operations' }
  e.context.Storage.saveSettings({ ...e.context.Storage.getSettings(), ...profile })
  await e.context.window.exportVisibleCSV()
  const rows = csvRows(await e.blobs.at(-1).text())
  assert.equal(rows.length, 3)
  assert.equal(rows[1][0], backup.history[0].date)
  assert.ok(rows[1][rows[0].indexOf('Notes')].includes(backup.history[0].notes))
  assert.equal(JSON.parse(rows[1][rows[0].indexOf('Change log (JSON)')])[0].at, backup.history[0].audit.events[0].at)
  await e.context.window.exportVisibleExcel()
  const bytes = new Uint8Array(await e.blobs.at(-1).arrayBuffer())
  const zip = XLSX.CFB.read(bytes, { type: 'array' })
  const styles = new TextDecoder().decode(XLSX.CFB.find(zip, '/xl/styles.xml').content)
  assert.match(styles, /<name val="Times New Roman"\/>/)
  const book = XLSX.read(bytes, { type: 'array', cellDates: true })
  assert.deepEqual(book.SheetNames, ['Timesheet', 'Change log'])
  const timesheet = book.Sheets.Timesheet
  const raw = XLSX.utils.sheet_to_json(timesheet, { header: 1, defval: '' })
  const header = raw.findIndex(row => row[0] === 'Date')
  assert.equal(raw[0][0], 'Punchly timesheet')
  const details = Object.fromEntries(raw.slice(1, header).filter(row => row[0]).map(row => row.slice(0, 2)))
  assert.deepEqual(details, {
    'Profile name': profile.displayName,
    'Punchly version': 'v30',
    'Exported at (UTC)': details['Exported at (UTC)'],
    'Export time zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
    'Record source': 'Self-reported local records. Punchly does not authenticate punches or change logs.',
    'Employee ID': profile.employeeId,
    'Employee email': profile.employeeEmail,
    Role: profile.role,
    Department: profile.department,
  })
  assert.ok(Number.isFinite(Date.parse(details['Exported at (UTC)'])))
  assert.equal(timesheet[`B${raw.findIndex(row => row[0] === 'Role') + 1}`].t, 's')
  assert.equal(XLSX.utils.decode_range(timesheet['!autofilter'].ref).s.r, header)
  const sheet = XLSX.utils.sheet_to_json(timesheet, { range: header, defval: '' })
  assert.equal(sheet.length, 2)
  assert.equal(sheet[0]['Total minutes'], backup.history[0].totalMinutes)
  assert.ok(sheet[0]['Date'] instanceof Date)
  assert.ok(XLSX.utils.sheet_to_json(book.Sheets['Change log']).length > 0)
})

test('PNG metadata and PDF container survive report export', async () => {
  const e = environment()
  await e.context.window.exportChartPNG()
  const png = Buffer.from(await e.blobs.at(-1).arrayBuffer())
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  let offset = 8, found = false
  while (offset + 12 <= png.length) {
    const size = png.readUInt32BE(offset), type = png.toString('ascii', offset + 4, offset + 8)
    const payload = png.subarray(offset + 8, offset + 8 + size)
    if (type === 'iTXt' && payload.toString().includes('Punchly Export')) {
      assert.ok(payload.toString().includes('changeLog'))
      assert.ok(payload.toString().includes(backup.history[0].date))
      found = true
    }
    offset += size + 12
    if (type === 'IEND') break
  }
  assert.equal(found, true)
  assert.equal(offset, png.length)
  await e.context.window.exportVisiblePDF()
  const pdf = Buffer.from(await e.blobs.at(-1).arrayBuffer())
  assert.ok(pdf.subarray(0, 8).toString().startsWith('%PDF-1.4'))
  assert.match(pdf.subarray(-256).toString(), /startxref\n\d+\n%%EOF/)
  assert.match(pdf.toString('latin1'), /\/ToUnicode \d+ 0 R/)
  assert.ok(e.lines.some(line => line.includes('User notes:')))
})

test('downloaded JSON backup can be parsed, validated, and restored', async () => {
  const e = environment()
  await e.context.window.downloadBackup()
  const exported = JSON.parse(await e.blobs.at(-1).text())
  e.context.Storage.validateBackup(exported)
  assert.equal(exported.history.length, backup.history.length)
  assert.equal(e.context.Storage.lastBackup() !== '', true)
  assert.equal(e.context.Storage.importBackup(exported, false), backup.history.length)
})

test('PDF includes unpunched working days and prints attendance statuses in their own colors', async () => {
  const e = environment()
  const shift = { kind: 'daily', mode: 'full' }
  e.context.Storage.saveSettings({ ...e.context.Storage.getSettings(), lateEntryTime: '09:30' })
  e.context.window.getExportRecords = () => assert.fail('The PDF has its own record selection')
  e.context.window.getPdfExportRecords = () => [
    { ...shift, date: '2026-12-14', targetMinutes: 480, totalMinutes: 505, extraMinutes: 25, lunchMinutes: 60, lunchLimitMinutes: 45,
      punches: { morningIn: '10:00', lunchOut: '13:00', lunchReturn: '14:00', eveningOut: '19:25' } },
    { ...shift, date: '2026-12-15', punches: { morningIn: '09:00' }, entryStatus: 'Draft' },
    { ...shift, date: '2026-12-16', entryStatus: 'No punch' },
    { ...shift, date: '2026-12-17', mode: 'leave' },
    { ...shift, date: '2026-12-18', mode: 'holiday' },
  ]
  await e.context.window.exportVisiblePDF()
  assert.equal(e.blobs[0].type, 'application/pdf')
  assert.deepEqual(Object.fromEntries(['Target met', 'Late entry', 'Overtime', 'Over lunch limit',
    'Incomplete shift', 'No punch', 'Leave taken', 'Holiday'].map(status => [status, e.statusColors.get(status)])), {
    'Target met': '#14532d', 'Late entry': '#a34708', Overtime: '#a51660', 'Over lunch limit': '#a34708',
    'Incomplete shift': '#ad2538', 'No punch': '#46465b', 'Leave taken': '#693291', Holiday: '#1b52ad',
  })
  assert.ok(e.lines.some(line => line.startsWith('2026-12-16')))
})

test('PDF reserves its cover for the scoped summary and profile and codes every leave category', async () => {
  const e = environment()
  const { context } = e
  context.Storage.saveSettings({ displayName: 'PDF QA Profile', employeeId: 'QA-EID-10' })
  const types = ['casual', 'sick', 'earned', 'comp', undefined]
  const records = types.map((leaveType, index) => ({
    kind: 'daily', mode: 'leave', date: '2026-12-' + (14 + index), leaveType, leaveDays: index === 0 ? 0.5 : 1,
  }))
  context.window.getPdfExportRecords = () => assert.fail('The PDF must use the filter snapshot')
  await context.window.exportVisiblePDF(undefined, undefined, undefined, { records, pdfRecords: records, scope: 'This month · Leave' })
  const [cover, details] = e.pdfPages
  assert.equal(e.pdfPages.length, 2)
  assert.deepEqual([cover.width, cover.height, cover.quality], [2480, 3508, .98])
  for (const value of ['PDF QA Profile', 'Employee ID: QA-EID-10', 'This month · Leave', '5 records in this export', 'Casual leave · 0.5 days', 'Page 1 of 2']) {
    assert.ok(cover.lines.includes(value), value)
  }
  assert.ok(!cover.lines.includes('Half-day leave'))
  assert.ok(!details.lines.includes('PDF QA Profile'))
  for (const page of e.pdfPages) {
    assert.deepEqual(page.lines.filter(line => line.includes('QA-EID-10')), ['Employee ID: QA-EID-10'])
  }
  for (const value of ['CL', 'SL', 'EL', 'CM', 'NA', 'Half-day leave', 'Page 2 of 2']) {
    assert.ok(details.lines.includes(value), value)
  }
})

test('canceling encryption choice or delivery does not record a backup export', async () => {
  const { context } = environment()
  context.ExportDelivery.chooseEncryption = async () => null
  context.ExportDelivery.offer = () => assert.fail('Canceled backups should never create a file')
  assert.equal(await context.window.downloadBackup(), false)
  assert.equal(context.Storage.lastBackup(), '')
  context.ExportDelivery.chooseEncryption = async () => false
  context.ExportDelivery.offer = async () => null
  assert.equal(await context.window.downloadBackup(), false)
  assert.equal(context.Storage.lastBackup(), '')
})

test('manual and folder backups enforce the same compact UTF-8 limit before delivery', async () => {
  const { context, blobs } = environment()
  const profile = context.Storage.getSettings()
  context.Storage.saveSettings({ ...profile, displayName: 'ಮೈಸೂರು' })
  const { content } = context.window.createFolderBackup()
  assert.equal(content, JSON.stringify(JSON.parse(content)))
  assert.ok(Buffer.byteLength(content) > content.length)
  context.BackupCrypto.maxBytes = content.length
  assert.throws(() => context.window.createFolderBackup(), /restore limit/)
  await assert.rejects(context.window.downloadBackup(), /restore limit/)
  assert.equal(blobs.length, 0)
  assert.equal(context.Storage.lastBackup(), '')
})
