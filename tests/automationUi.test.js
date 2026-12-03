import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const readSource = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('automation workspace is protected and mounted at /automation', () => {
  const main = readSource('../src/main.jsx')

  assert.match(main, /import AutomationPage from '\.\/pages\/AutomationPage'/)
  assert.match(main, /path="\/automation"/)
  assert.match(main, /<AutomationPage \/>/)
  assert.match(main, /<RequireAuth>/)
})

test('automation dashboard exposes summary cards, workflow list, and New Workflow action', () => {
  const page = readSource('../src/pages/AutomationPage.jsx')

  assert.match(page, /Active Workflows/)
  assert.match(page, /Scheduled Stories/)
  assert.match(page, /Published Stories/)
  assert.match(page, /New Workflow/)
  assert.match(page, /WorkflowList/)
  assert.match(page, /SummaryCard/)
  assert.match(page, /Automation Studio/)
})

test('automation navigation contains the required sidebar destinations', () => {
  const sidebar = readSource('../src/components/automation/AutomationSidebar.jsx')

  for (const label of ['Editor', 'Automation', 'Schedule', 'History', 'Settings']) {
    assert.match(sidebar, new RegExp(`label: '${label}'`))
  }
})

test('automation shell displays the connected account and legacy mode state', () => {
  const navbar = readSource('../src/components/automation/AutomationNavbar.jsx')
  const page = readSource('../src/pages/AutomationPage.jsx')

  assert.match(navbar, /useAuth\(\)/)
  assert.match(navbar, /AccountAvatar/)
  assert.match(navbar, /account\?\.username/)
  assert.match(navbar, /legacyDevAccess/)
  assert.match(navbar, /Creative Studio/)
  assert.match(page, /<AutomationNavbar \/>/)
  assert.match(page, /<AutomationSidebar \/>/)
})

test('creative editor and automation workspace link to each other', () => {
  const editorNavbar = readSource('../src/components/TopNavbar.jsx')
  const automationSidebar = readSource('../src/components/automation/AutomationSidebar.jsx')

  assert.match(editorNavbar, /to="\/automation"/)
  assert.match(automationSidebar, /to: '\/editor'/)
  assert.match(automationSidebar, /to: '\/automation'/)
})
