import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

function app(manager, protocol = 'https:') {
  const status = {}
  const button = { addEventListener(type, fn) { this.click = fn } }
  const context = {
    navigator: { storage: manager },
    window: { isSecureContext: true },
    location: { protocol },
    document: {
      getElementById: id => id === 'storageProtectionStatus' ? status : button,
      addEventListener(type, fn) { this.click = fn },
      removeEventListener() { delete this.click },
    },
  }
  runInNewContext(readFileSync('js/app-tools.js', 'utf8') + '\nAppTools.connectStorageProtection()', context)
  return { status, button, document: context.document }
}

test('storage protection requests on the first trusted action and supports retrying', async () => {
  let requests = 0
  const ui = app({ persisted: async () => false, persist: async () => ++requests === 2 })
  ui.document.click({ isTrusted: false })
  assert.equal(requests, 0)
  ui.document.click({ isTrusted: true })
  await new Promise(setImmediate)
  assert.equal(requests, 1)
  assert.match(ui.status.textContent, /best-effort/)
  await ui.button.click()
  assert.equal(requests, 2)
  assert.equal(ui.button.hidden, true)
  assert.match(ui.status.textContent, /Persistent storage is enabled/)
})

test('opening the local HTML reports storage protection as unavailable', async () => {
  const ui = app({ persist() { throw new Error('unexpected request') } }, 'file:')
  await ui.button.click()
  assert.equal(ui.button.hidden, true)
  assert.match(ui.status.textContent, /unavailable/)
})
