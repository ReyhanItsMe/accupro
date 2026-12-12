import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dispatchBackAction, registerBackAction } from '../src/context/backActionStack.js'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('back actions are consumed in last-opened-first order and can fall through', () => {
  const calls = []
  const removeBase = registerBackAction(() => { calls.push('base'); return true })
  const removeTop = registerBackAction(() => { calls.push('top'); return false })
  try {
    assert.equal(dispatchBackAction(), true)
    assert.deepEqual(calls, ['top', 'base'])
  } finally {
    removeTop()
    removeBase()
  }
})

test('native back dismisses UI actions before navigating browser history', async () => {
  const shell = await read('../src/components/layout/AppShell.jsx')
  const overlay = await read('../src/components/atoms/Overlay.jsx')
  assert.match(shell, /App\.addListener\('backButton'/)
  assert.match(shell, /dispatchBackAction\(\)/)
  assert.match(shell, /historyIndex\) && historyIndex > 0/)
  assert.match(overlay, /useBackAction\(\(\) => closeRefCurrent\.current\(\), true\)/)
})

test('trash UI routes, commands, and the journal UI retain the database ID', async () => {
  const app = await read('../src/App.jsx')
  // Menu Setelan dipusatkan di config/settingsNav.js (dipakai indeks dan navigasi samping).
  const settings = await read('../src/config/settingsNav.js')
  const page = await read('../src/pages/settings/TrashPage.jsx')
  const journal = await read('../src/services/journalService.js')
  const journalList = await read('../src/pages/journal/JournalListPage.jsx')
  assert.match(app, /path="settings\/trash"/)
  assert.match(settings, /to: '\/settings\/trash'/)
  assert.match(page, /import Select from '\.\.\/\.\.\/components\/atoms\/Select\.jsx'/)
  assert.match(page, /<Select[\s\S]*?id="trash-retention"/)
  assert.doesNotMatch(page, /<select\b/)
  for (const command of ['get_trash', 'set_trash_retention', 'restore_trash', 'delete_trash_item', 'empty_trash']) {
    assert.ok(page.includes(command), `TrashPage should call ${command}`)
  }
  assert.match(journal, /backendId:row\.id/)
  assert.match(journalList, /requestTrash\('journal', journal\.backendId/)
})
