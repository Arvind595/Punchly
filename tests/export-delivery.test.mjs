import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

function preview(navigator) {
  const nodes = new Map()
  const downloads = []
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      dataset: {}, listeners: {}, hidden: false,
      addEventListener(type, listener) { this.listeners[type] = listener },
      setAttribute() {},
      click() { return this.listeners.click() }, focus() {},
    })
    return nodes.get(id)
  }
  const pane = node('exportDialog')
  const encrypted = node('encryptBackup')
  const unencrypted = node('plainBackup')
  encrypted.dataset.backupEncryption = 'on'
  unencrypted.dataset.backupEncryption = 'off'
  pane.querySelectorAll = selector => selector === '[data-backup-encryption]' ? [encrypted, unencrypted] : []
  pane.hasAttribute = () => Boolean(pane.open)
  const context = {
    navigator, Blob, File, AbortController, setTimeout(resolve, delay) { if (!delay) queueMicrotask(resolve) },
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL() {} },
    AppTools: { modal: (_, onClose) => ({
      open() { pane.open = true },
      close() { pane.open = false; queueMicrotask(onClose) },
    }) },
    document: { getElementById: node, body: { append() {} }, createElement: () => ({
      click() { downloads.push(this.download) }, remove() {},
    }) },
  }
  const api = runInNewContext(`${readFileSync('js/export-delivery.js', 'utf8')}\nExportDelivery`, context)
  return { node, api, downloads, stage: () => pane.dataset.exportStep }
}

test('sharing sends the prepared file and a canceled share leaves the local download available', async () => {
  let shared
  const browser = preview({
    canShare: ({ files }) => files[0].type === 'text/csv',
    async share(data) {
      if (!shared) { shared = data; throw new DOMException('Canceled', 'AbortError') }
      shared = data
    },
  })
  const exportChoice = browser.api.offer('date,notes', 'shift.csv', 'text/csv')
  await browser.node('shareExportFile').click()
  assert.equal(browser.stage(), 'delivery')
  assert.deepEqual(browser.downloads, [])
  await browser.node('shareExportFile').click()
  assert.equal(await exportChoice, 'share')
  assert.equal(shared.files[0].name, 'shift.csv')
  assert.equal(await shared.files[0].text(), 'date,notes')
  assert.equal(browser.stage(), 'done')
})

test('unsupported file sharing falls back to an explicit download and encryption choice can be canceled', async () => {
  const browser = preview({ canShare: () => false, share: () => assert.fail('File sharing unavailable') })
  const protection = browser.api.chooseEncryption(true)
  assert.equal(browser.stage(), 'encryption')
  browser.node('plainBackup').click()
  assert.equal(await protection, false)
  const file = browser.api.offer('data', 'backup.json', 'application/json')
  assert.equal(browser.node('shareExportFile').hidden, true)
  browser.node('downloadExportFile').click()
  assert.equal(await file, 'download')
  assert.deepEqual(browser.downloads, ['backup.json'])
  browser.node('finishExport').click()
  await Promise.resolve()
  const unavailable = browser.api.chooseEncryption(false)
  assert.equal(browser.node('encryptBackup').disabled, true)
  browser.node('closeExportDialog').click()
  assert.equal(await unavailable, null)
})

test('closing a report during preparation drops the file when it arrives', async () => {
  const browser = preview({})
  browser.api.openReports()
  let release
  const result = browser.api.prepareReport(async (deliver, signal) => {
    await new Promise(resolve => { release = resolve })
    assert.equal(signal.aborted, true)
    return deliver('data', 'shift.csv', 'text/csv')
  })
  assert.equal(browser.stage(), 'prepare')
  browser.node('closeExportDialog').click()
  release()
  await result
  assert.deepEqual(browser.downloads, [])
  assert.equal(browser.node('exportDialog').open, false)
})

test('preparation shows monotonic percentages before presenting a finished file', async () => {
  const browser = preview({})
  let fileReady
  const ready = new Promise(resolve => { fileReady = resolve })
  const exported = browser.api.prepareReport(async (deliver, signal, progress) => {
    assert.equal(browser.node('exportPercent').textContent, '0%')
    await progress(31.5, 'Writing records…')
    await progress(18, 'Writing records…')
    assert.equal(browser.node('exportProgress').value, 32)
    assert.equal(browser.node('exportPercent').textContent, '32%')
    assert.equal(browser.node('exportStatus').textContent, 'Writing records…')
    const delivery = deliver('data', 'shift.csv', 'text/csv')
    assert.equal(browser.node('exportPercent').textContent, '100%')
    await new Promise(setImmediate)
    fileReady()
    return delivery
  })
  await ready
  assert.equal(browser.stage(), 'delivery')
  browser.node('downloadExportFile').click()
  assert.equal(await exported, 'download')
})
