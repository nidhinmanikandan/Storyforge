import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const readSource = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('routing exposes the landing page, account chooser, and protected editor', () => {
  const main = readSource('../src/main.jsx')

  assert.match(main, /<Route path="\/" element=\{<LandingPage \/>\} \/>/)
  assert.match(main, /<Route path="\/connect" element=\{<ConnectPage \/>\} \/>/)
  assert.match(main, /path="\/editor"/)
  assert.match(main, /<RequireAuth>/)
  assert.match(main, /<AuthProvider>/)
})

test('landing page keeps the studio access and Instagram connection paths', () => {
  const landing = readSource('../src/pages/LandingPage.jsx')
  const hero = readSource('../src/pages/landing/HeroSection.jsx')

  assert.match(landing, /href: '#templates'/)
  assert.match(landing, /href: '#workflow'/)
  assert.match(landing, /to="\/editor"/)
  assert.match(landing, /\/api\/auth\/instagram\/start/)
  assert.match(hero, /Make stories/)
  assert.match(hero, /worth sharing\./)
  assert.match(hero, /\/api\/auth\/instagram\/start/)
})

test('editor navbar shows the connected account and exposes switch/logout actions', () => {
  const navbar = readSource('../src/components/TopNavbar.jsx')

  assert.match(navbar, /useAuth\(\)/)
  assert.match(navbar, /AccountAvatar/)
  assert.match(navbar, /Switch account/)
  assert.match(navbar, /Logout/)
  assert.match(navbar, /account\?\.username/)
  assert.match(navbar, /Legacy dev account/)
  assert.match(navbar, /navigate\('\/'/)
})

test('export publishing uses the session API and names the target account', () => {
  const dialog = readSource('../src/components/ExportDialog.jsx')
  const app = readSource('../src/App.jsx')

  assert.match(dialog, /Publishing to/)
  assert.match(dialog, /@\{username\}/)
  assert.match(dialog, /fetch\('\/api\/instagram\/publish-story'/)
  assert.match(dialog, /credentials: 'same-origin'/)
  assert.match(dialog, /\/api\/auth\/instagram\/start\?reauth=1/)
  assert.ok(!dialog.includes('localhost:5000'))

  assert.match(app, /const API_URL = '\/api\/generate'/)
  assert.ok(!app.includes('localhost:5000'))
})

test('auth state is restored from the backend session instead of browser tokens', () => {
  const provider = readSource('../src/auth/AuthProvider.jsx')
  const guard = readSource('../src/auth/RequireAuth.jsx')

  assert.match(provider, /fetch\('\/api\/auth\/session'/)
  assert.match(provider, /fetch\('\/api\/auth\/logout'/)
  assert.match(provider, /credentials: 'same-origin'/)
  assert.match(guard, /Navigate to="\/\?instagram=login_required"/)
  assert.match(guard, /legacyDevAccess/)
  assert.match(provider, /legacyDevAccess/)
  assert.ok(!provider.includes('localStorage'))
  assert.ok(!provider.includes('accessToken'))
})
