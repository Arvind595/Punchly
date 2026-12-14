import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import { chromium } from 'playwright-core'

test('fresh mobile launch, punch, update check, Undo, and reset', { timeout: 45000 }, async t => {
  const preview = spawn(process.execPath, ['scripts/preview-date.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => preview.kill())
  const [output] = await once(preview.stdout, 'data')
  const url = String(output).match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
  const browser = await chromium.launch({ channel: process.env.PUNCHLY_BROWSER || 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-10T10:30:00'))
  await page.goto(url)
  const click = id => page.locator('#' + id).click()
  await page.locator('#setupWelcome').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('punchly_settings')), null)
  assert.equal(await page.locator('#releaseNoticeDialog').isVisible(), false)
  await click('setupSkip')
  await click('confirmSetupSkip')
  await click('setupDone')
  await page.reload()
  await page.locator('#guidedNext').waitFor()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await click('guidedNext')
  await click('firstPunchSubmit')
  await click('tab-weekly')
  await click('refreshPage')
  await page.waitForFunction(() => !document.getElementById('refreshPage').hasAttribute('aria-busy'))
  assert.match(await page.locator('#toastMessage').innerText(), /10:30/)
  await click('toastUndo')
  await page.waitForFunction(() => document.getElementById('toastMessage').textContent.includes('undone'))
  assert.equal(await page.evaluate(() => PunchlyStorage.getDraft('2026-12-10')?.morningIn || ''), '')
  await click('moreTabs')
  await click('tab-settings')
  await page.evaluate(() => {
    localStorage.setItem('punchly_restore_recovery_v1', JSON.stringify(PunchlyStorage.recoveryData()))
    document.getElementById('resetApp').click()
  })
  assert.match(await page.locator('#resetBackup').innerText(), /recovery copy/i)
  await page.fill('#resetPhrase', 'CONFIRM')
  await click('confirmReset')
  await click('applyReset')
  await page.locator('#setupWelcome').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('punchly_settings')), null)
  assert.equal(await page.evaluate(() => localStorage.getItem('punchly_restore_recovery_v1')), null)
  assert.deepEqual(errors, [])
})
