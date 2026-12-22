import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

test('the Late entry filter keeps its name and updates History and exports when the cutoff changes', () => {
  function element() {
    const children = []
    return {
      children, cells: children, value: '', textContent: '',
      append(...nodes) { children.push(...nodes) },
      replaceChildren() { children.length = 0 },
      addEventListener(type, listener) { this[type] = listener },
      setAttribute() {}, querySelector() {},
    }
  }
  const body = element()
  const options = [...readFileSync('index.html', 'utf8').matchAll(/<option value="late">([^<]*)<\/option>/g)]
  assert.deepEqual(options.map(match => match[1]), ['Late entry'])
  const cutoffOption = { textContent: options[0][1] }
  const filter = { ...element(), value: 'all', querySelector: () => cutoffOption }
  const range = { ...element(), value: 'all' }
  const nodes = {
    historySearch: element(), historyFilter: filter, 'history-view': { hidden: false },
    'export-view': { hidden: true }, historyTableBody: body, historyMore: element(), emptyHistory: element(),
  }
  const records = [
    { kind: 'daily', date: '2026-12-02', mode: 'full', in: '09:45', out: '18:50', targetMet: true },
    { kind: 'daily', date: '2026-12-03', mode: 'full', in: '10:05', out: '19:10', targetMet: true },
  ]
  const context = {
    window: {},
    document: { getElementById: id => nodes[id], createElement: element },
    PunchlyStorage: { getHistory: () => records }, Icons: { make: element },
  }
  for (const name of ['shift', 'history-view']) {
    runInNewContext(readFileSync(`js/${name}.js`, 'utf8'), context)
  }
  const { Shift, HistoryView } = runInNewContext('({ Shift, HistoryView })', context)
  const settings = { lateEntryTime: '09:30', clockFormat: '12', workdays: [1, 2, 3, 4, 5, 6] }
  let exportDates
  const view = HistoryView.connect({
    historyRange: range, settings, localDateKey: () => '2026-12-03', formatDate: date => date,
    formatDuration: () => '8h 20m',
    historyRecords: (all, now, selectedRange, selectedFilter) => {
      assert.equal(selectedRange, 'all')
      return selectedFilter === 'late' ? all.filter(record => Shift.isLateEntry(record, settings.lateEntryTime)) : all
    },
    updateExport: visible => { exportDates = Array.from(visible, record => record.date) },
  })
  const statuses = () => body.children.map(row => row.cells[3].textContent)
  view.update()
  assert.deepEqual(statuses(), ['Late entry · Target met', 'Late entry · Target met'])
  assert.equal(cutoffOption.textContent, 'Late entry')
  settings.lateEntryTime = '10:00'
  view.update()
  assert.deepEqual(statuses(), ['Late entry · Target met', 'Target met'])
  assert.equal(cutoffOption.textContent, 'Late entry')

  filter.value = 'late'
  filter.change()
  assert.deepEqual(exportDates, ['2026-12-03'])
  assert.equal(body.children.length, 1)
  settings.lateEntryTime = '09:30'
  view.update()
  assert.deepEqual(exportDates, ['2026-12-03', '2026-12-02'])
  assert.equal(body.children.length, 2)
  assert.equal(cutoffOption.textContent, 'Late entry')

  filter.value = 'all'
  const many = Array.from({ length: 130 }, () => records[0])
  const view2 = HistoryView.connect({ historyRange: range, settings, localDateKey: () => '2026-12-03', formatDate: date => date,
    formatDuration: () => '', historyRecords: () => many, updateExport: visible => assert.equal(visible.length, 130) })
  view2.update()
  assert.equal(body.children.length, 100)
  nodes.historyMore.click()
  assert.equal(body.children.length, 130)
  assert.equal(nodes.historyMore.hidden, true)
})
