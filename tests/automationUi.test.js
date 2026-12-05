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

test('automation dashboard exposes summary cards, workflow list, and New automation action', () => {
  const page = readSource('../src/pages/AutomationPage.jsx')

  assert.match(page, /Active Workflows/)
  assert.match(page, /Scheduled Stories/)
  assert.match(page, /Published Stories/)
  assert.match(page, /Failed Stories/)
  assert.match(page, /New automation/)
  assert.match(page, /WorkflowList/)
  assert.match(page, /SummaryCard/)
  assert.match(page, /Automation Studio/)
  assert.match(page, /Your content, working on autopilot\./)
  assert.match(page, /AutomationWizard/)
})

test('automation wizard covers content, design, schedule and plan editing', () => {
  const wizard = readSource('../src/components/automation/AutomationWizard.jsx')

  for (const label of ['Content', 'Design', 'Schedule']) {
    assert.match(wizard, new RegExp(`label: '${label}'`))
  }
  assert.match(wizard, /DURATION_PRESETS = \[7, 10, 15, 30\]/)
  assert.match(wizard, /Intelligent design/)
  assert.match(wizard, /Fixed template/)
  assert.match(wizard, /Generate content plan/)
  assert.match(wizard, /Regenerate plan/)
  assert.match(wizard, /Activate this automation/)
  assert.match(wizard, /dailyTimes/)
  assert.match(wizard, /timezone/)
})

test('automation wizard offers daily and interval schedule modes with interval preview', () => {
  const wizard = readSource('../src/components/automation/AutomationWizard.jsx')

  assert.match(wizard, /Daily Schedule/)
  assert.match(wizard, /Interval Schedule/)
  assert.match(wizard, /scheduleMode/)
  assert.match(wizard, /Total number of Stories/)
  assert.match(wizard, /Publishing interval/)
  assert.match(wizard, /Interval unit/)
  assert.match(wizard, /Start immediately/)
  assert.match(wizard, /Custom start/)
  assert.match(wizard, /Estimated completion/)
  assert.match(wizard, /Preview of scheduled publications/)
  assert.match(wizard, /automation-custom-duration/)
  assert.match(wizard, /intervalPreview/)
})

test('interval scheduling helpers mirror the backend calendar rules', () => {
  const schedule = readSource('../src/utils/automationSchedule.js')
  const card = readSource('../src/components/automation/AutomationCard.jsx')

  assert.match(schedule, /addMonthsToDateString/)
  assert.match(schedule, /buildIntervalSchedulePreview/)
  assert.match(schedule, /'months'/)
  assert.match(card, /formatCadence/)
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
