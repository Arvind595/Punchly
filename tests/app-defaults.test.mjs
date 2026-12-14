import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { packageDefaults } from '../scripts/app-defaults.mjs'

test('packaged settings supply defaults for fresh and partial profiles', async () => {
  const { settings, code } = await packageDefaults()
  const [shift, leaveBalances] = await Promise.all(
    ['js/shift.js', 'js/leave-balances.js'].map(file => readFile(file, 'utf8')),
  )
  let saved = null
  const Storage = runInNewContext([shift, leaveBalances, code, 'PunchlyStorage'].join('\n'), {
    localStorage: { getItem: () => saved },
  })
  const snapshot = () => JSON.parse(JSON.stringify(Storage.getSettings()))

  assert.deepEqual(snapshot(), settings)
  saved = JSON.stringify({ font: 'manrope', lateEntryTime: '10:00', punchAudio: false, workdays: [] })
  assert.deepEqual(snapshot(), { ...settings, font: 'manrope', lateEntryTime: '10:00', punchAudio: false, workdays: [] })
  for (const font of ['geist', 'inter', 'verdana', 'tahoma', 'satoshi', 'zodiak']) {
    saved = JSON.stringify({ font })
    assert.equal(snapshot().font, settings.font)
  }
  for (const font of ['itim', 'mali', 'delius', 'handlee', 'fredoka', 'sora', 'times-new-roman', 'calibri']) {
    saved = JSON.stringify({ font })
    assert.equal(snapshot().font, font)
  }
})

test('the startup script applies the saved or device theme before loading stylesheets', async () => {
  const { startupAppearance } = await packageDefaults()
  const html = await readFile('index.html', 'utf8')
  const [script, body] = html.match(/<script>([\s\S]*?)<\/script>/)
  assert.ok(html.indexOf(script) < html.indexOf('<link rel="stylesheet"'))
  const startWithTheme = (theme, dark) => {
    const styles = new Map()
    const meta = {}
    const root = { dataset: {}, style: { setProperty: (name, value) => styles.set(name, value) }, setAttribute() {} }
    runInNewContext(body, {
      document: {
        documentElement: root,
        getElementById: () => ({ textContent: JSON.stringify(startupAppearance) }),
        querySelector: () => meta,
        addEventListener() {},
      },
      localStorage: { getItem: () => JSON.stringify({ theme }) },
      matchMedia: () => ({ matches: dark }),
      window: { setTimeout() {} },
    })
    assert.equal(meta.content, styles.get('--bg-color'))
    return [root.dataset.theme, root.dataset.colorMode, meta.content]
  }
  assert.deepEqual(startWithTheme('ocean', true), ['ocean', 'light', '#eef7ff'])
  assert.deepEqual(startWithTheme('amoled', false), ['amoled', 'dark', '#000000'])
  assert.deepEqual(startWithTheme('system', true), ['dark', 'dark', '#17172a'])
  assert.deepEqual(startWithTheme('system', false), ['light', 'light', '#f7f7ff'])
})
