import { getLegacyDevInstagram } from '../../session.js'

// Secrets must never be written to the automation JSON files. OAuth credentials
// therefore live only in this process-local map and are registered whenever an
// authenticated automation request arrives. Legacy env credentials are resolved
// from configuration at publish time.
const runtimeCredentials = new Map()

export function registerAutomationCredentials(instagram) {
  if (!instagram?.credentials?.accessToken || !instagram?.account?.id) return
  runtimeCredentials.set(String(instagram.account.id), {
    credentials: { ...instagram.credentials },
    registeredAt: Date.now(),
  })
}

export function clearAutomationCredentials(accountId) {
  if (accountId) runtimeCredentials.delete(String(accountId))
  else runtimeCredentials.clear()
}

export function createAutomationCredentialResolver({ env = process.env } = {}) {
  return function resolveAutomationCredentials(automation) {
    const accountId = String(automation?.account?.id || '')
    const runtime = accountId ? runtimeCredentials.get(accountId) : null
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
