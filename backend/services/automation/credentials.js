import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getLegacyDevInstagram } from '../../session.js'

// Secrets must never be written to the automation JSON files. OAuth credentials
// are kept in process memory and in a server-side-only credentials file under the
// backend data directory so scheduled publishing can continue after restarts
// without depending on an active browser session. Access tokens are never logged.
const runtimeCredentials = new Map()

function defaultStorePath() {
  const dir = path.dirname(fileURLToPath(import.meta.url))
  return path.resolve(dir, '../../data/automation-credentials.json')
}

function normalizeEntry(value) {
  const accessToken =
    typeof value?.credentials?.accessToken === 'string' ? value.credentials.accessToken.trim() : ''
  const userId =
    typeof value?.credentials?.userId === 'string' ? value.credentials.userId.trim() : ''
  const version =
    typeof value?.credentials?.version === 'string' && value.credentials.version.trim()
      ? value.credentials.version.trim()
      : 'v23.0'
  if (!accessToken || !userId) return null
  return {
    credentials: { userId, accessToken, version },
    registeredAt: Number(value?.registeredAt) || Date.now(),
  }
}

async function readStore(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8')
    const parsed = JSON.parse(raw)
    const accounts = parsed && typeof parsed === 'object' ? parsed.accounts : null
    return accounts && typeof accounts === 'object' ? accounts : {}
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    return {}
  }
}

async function writeStore(filePath, accounts) {
  await fsp.mkdir(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  const payload = JSON.stringify({ version: 1, accounts }, null, 2)
  await fsp.writeFile(tmp, payload, { encoding: 'utf8', mode: 0o600 })
  await fsp.rename(tmp, filePath)
  try {
    await fsp.chmod(filePath, 0o600)
  } catch {
    // Best effort on platforms/filesystems that do not support POSIX modes.
  }
}

export function createAutomationCredentialStore({ filePath = defaultStorePath() } = {}) {
  let loaded = false
  let loadPromise = null

  async function ensureLoaded() {
    if (loaded) return
    if (!loadPromise) {
      loadPromise = (async () => {
        const accounts = await readStore(filePath)
        for (const [accountId, value] of Object.entries(accounts)) {
          const entry = normalizeEntry(value)
          if (entry) runtimeCredentials.set(String(accountId), entry)
        }
        loaded = true
      })().finally(() => {
        loadPromise = null
      })
    }
    await loadPromise
  }

  async function register(instagram) {
    const accountId = String(instagram?.account?.id || '')
    const entry = normalizeEntry({ credentials: instagram?.credentials, registeredAt: Date.now() })
    if (!accountId || !entry) return
    runtimeCredentials.set(accountId, entry)
    await ensureLoaded()
    const accounts = await readStore(filePath)
    accounts[accountId] = entry
    await writeStore(filePath, accounts)
  }

  async function clear(accountId) {
    if (accountId) runtimeCredentials.delete(String(accountId))
    else runtimeCredentials.clear()
    await ensureLoaded()
    const accounts = await readStore(filePath)
    if (accountId) delete accounts[String(accountId)]
    else {
      for (const key of Object.keys(accounts)) delete accounts[key]
    }
    await writeStore(filePath, accounts)
  }

  function get(accountId) {
    return runtimeCredentials.get(String(accountId || '')) || null
  }

  // Synchronous best-effort preload for cold-start scheduler ticks.
  function preloadSync() {
    if (loaded) return
    try {
      const raw = fs.readFileSync(filePath, 'utf8')
      const parsed = JSON.parse(raw)
      const accounts = parsed && typeof parsed === 'object' ? parsed.accounts : null
      if (accounts && typeof accounts === 'object') {
        for (const [accountId, value] of Object.entries(accounts)) {
          const entry = normalizeEntry(value)
          if (entry) runtimeCredentials.set(String(accountId), entry)
        }
      }
    } catch {
      // Missing/invalid file is non-fatal; credentials may still arrive via auth.
    } finally {
      loaded = true
    }
  }

  return { ensureLoaded, register, clear, get, preloadSync, filePath }
}

const defaultStore = createAutomationCredentialStore()

export function preloadAutomationCredentials() {
  defaultStore.preloadSync()
}

export function registerAutomationCredentials(instagram) {
  // Fire-and-forget persistence; the in-memory map is updated synchronously by
  // the store so the current request and scheduler can use it immediately.
  void defaultStore.register(instagram).catch(() => {})
}

export async function registerAutomationCredentialsAsync(instagram) {
  await defaultStore.register(instagram)
}

export function clearAutomationCredentials(accountId) {
  void defaultStore.clear(accountId).catch(() => {})
}

export function getAutomationCredentialRecord(accountId) {
  defaultStore.preloadSync()
  return defaultStore.get(accountId)
}

export function createAutomationCredentialResolver({ env = process.env, store = defaultStore } = {}) {
  store.preloadSync()
  return function resolveAutomationCredentials(automation) {
    const accountId = String(automation?.account?.id || '')
    const runtime = accountId ? store.get(accountId) : null
    if (runtime?.credentials?.accessToken) {
      return { ...runtime.credentials }
    }

    const legacy = getLegacyDevInstagram(env)
    if (legacy) {
      if (!accountId || String(legacy.account.id) === accountId) {
        return { ...legacy.credentials }
      }
    }

    const error = new Error(
      'Publishing credentials for this Instagram account are not available to the background scheduler. ' +
        'Open StoryStudio while signed in to refresh the server session, or configure the local legacy account.',
    )
    error.status = 401
    error.code = 'AUTOMATION_CREDENTIALS_UNAVAILABLE'
    error.reconnectRequired = true
    throw error
  }
}
