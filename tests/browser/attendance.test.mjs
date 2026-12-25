import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import { chromium } from 'playwright-core'

test('half-day leave with work, draft pruning, History Undo, and overnight checkout', { timeout: 45000 }, async t => {
  const preview = spawn(process.execPath, ['scripts/preview-date.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => preview.kill())
  const [output] = await once(preview.stdout, 'data')
  const browser = await chromium.launch({ channel: process.env.PUNCHLY_BROWSER || 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'))
  await page.addInitScript(() => {
    if (localStorage.getItem('punchly_setup_complete')) return
    localStorage.setItem('punchly_setup_complete', 'true')
    localStorage.setItem('punchly_history', JSON.stringify([{ id: 'daily-2026-12-10', kind: 'daily', date: '2026-12-10', mode: 'leave',
      leaveType: 'casual', leaveDays: 0.5, notes: '', punches: {}, in: '', out: '', totalMinutes: 0, targetMinutes: 0, extraMinutes: 0, targetMet: false }]))
  })
  await page.goto(String(output).match(/http:\/\/127\.0\.0\.1:\d+\//)[0])
  await page.locator('html[data-app-ready]').waitFor({ state: 'attached' })
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close()))
  const click = id => page.locator('#' + id).click()
  const saved = () => page.evaluate(() => {
    const record = PunchlyStorage.getDaily('2026-12-10')
    return record ? [record.mode, record.leaveType, record.leaveDays, record.out] : null
  })

  await click('guidedNext')
  assert.equal(await page.inputValue('#firstPunchHalfLeave'), 'casual')
  await click('firstPunchSubmit')
  await page.clock.setFixedTime(new Date('2026-12-10T14:15:00'))
  await page.waitForTimeout(700)
  await click('guidedNext')
  assert.deepEqual(await saved(), ['half', 'casual', 0.5, '14:15'])
  assert.equal(await page.evaluate(() => PunchlyStorage.getDraft('2026-12-10')), null)

  await click('tab-history')
  await page.selectOption('#historyFilter', 'leave')
  await page.locator('#historyTableBody .danger').click()
  assert.equal(await saved(), null)
  await click('toastUndo')
  assert.deepEqual(await saved(), ['half', 'casual', 0.5, '14:15'])

  // A range that ends before the first record has no missed punches to report.
  const unpunched = await page.evaluate(() => {
    const set = (id, value) => { const input = document.getElementById(id); input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })) }
    set('exportRange', 'custom')
    set('exportFrom', '2026-11-02')
    set('exportTo', '2026-11-20')
    document.getElementById('exportCustomRange').requestSubmit()
    return getPdfExportRecords().length
  })
  assert.equal(unpunched, 0)

  // Unplanned overtime still belongs to the evening's shift after midnight.
  await page.evaluate(() => PunchlyStorage.saveDraft('2026-12-11', { morningIn: '14:00', lunchOut: '', lunchReturn: '', eveningOut: '', mode: 'full', notes: '' }))
  await page.clock.setFixedTime(new Date('2026-12-12T00:10:00'))
  await page.reload()
  assert.match(await page.locator('#punch-view').innerText(), /Continuing your overnight shift/)
  await page.clock.setFixedTime(new Date('2026-12-12T05:10:00'))
  await page.reload()
  assert.doesNotMatch(await page.locator('#punch-view').innerText(), /Continuing your overnight shift/)
  assert.deepEqual(errors, [])
})
