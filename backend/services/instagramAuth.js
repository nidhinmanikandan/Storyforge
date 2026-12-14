const FACEBOOK_DIALOG_URL = 'https://www.facebook.com/dialog/oauth'
const GRAPH_HOST = 'https://graph.facebook.com'
const DEFAULT_GRAPH_VERSION = 'v27.0'
const DEFAULT_APP_ORIGIN = 'http://localhost:5173'
const REQUEST_TIMEOUT_MS = 15000

export class InstagramAuthError extends Error {
  constructor(message, code = 'INSTAGRAM_AUTH_FAILED', status = 502, options = {}) {
    super(message, options)
    this.name = 'InstagramAuthError'
    this.code = code
    this.status = status
    if (options.reconnectRequired) this.reconnectRequired = true
  }
}

function parseList(value) {
  return String(value || '')
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function normalizeAllowlist(env) {
  const ids = parseList(env.INSTAGRAM_ALLOWED_ACCOUNT_IDS).filter((id) => /^\d+$/.test(id))
  const usernames = parseList(env.INSTAGRAM_ALLOWED_USERNAMES).map((name) =>
    name.replace(/^@/, '').toLowerCase(),
  )
  return { ids: [...new Set(ids)], usernames: [...new Set(usernames)] }
}

export function getMetaAppOrigin(env = process.env) {
  return (env.STORY_STUDIO_ORIGIN || DEFAULT_APP_ORIGIN).replace(/\/+$/, '')
}

export function getInstagramRedirectUri(env = process.env) {
  const configured = env.INSTAGRAM_REDIRECT_URI?.trim()
  if (configured) return configured
  const backendOrigin = (env.RENDER_EXTERNAL_URL || getMetaAppOrigin(env)).replace(/\/+$/, '')
  return `${backendOrigin}/api/auth/instagram/callback`
}

export function getInstagramAuthConfig(env = process.env) {
  const appId = env.META_APP_ID?.trim() || env.INSTAGRAM_APP_ID?.trim() || ''
  const appSecret = env.META_APP_SECRET?.trim() || env.INSTAGRAM_APP_SECRET?.trim() || ''
  const configId = env.INSTAGRAM_CONFIG_ID?.trim() || env.META_CONFIG_ID?.trim() || ''
  const graphVersion = env.INSTAGRAM_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_VERSION
  const redirectUri = getInstagramRedirectUri(env)
  const missing = []
  if (!appId) missing.push('META_APP_ID')
  if (!appSecret) missing.push('META_APP_SECRET')
  if (!configId) missing.push('INSTAGRAM_CONFIG_ID')
  if (!/^v\d+\.\d+$/.test(graphVersion)) missing.push('INSTAGRAM_GRAPH_API_VERSION')

  return { appId, appSecret, configId, graphVersion, redirectUri, missing }
}

function createTimeoutSignal() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  return { signal: controller.signal, clear: () => clearTimeout(timer) }
}

function metaErrorCode(payload) {
  const candidates = [
    payload?.error?.code,
    payload?.code,
    payload?.error?.error_subcode,
  ]
  for (const candidate of candidates) {
    const code = Number(candidate)
    if (Number.isFinite(code)) return code
  }
  return null
}

function graphError(message, payload, status) {
  const code = metaErrorCode(payload)
  if (code === 190 || code === 102 || code === 463 || code === 467) {
    return new InstagramAuthError(
      'The Instagram authorization is no longer valid. Reconnect your Instagram account.',
      'INSTAGRAM_AUTH_EXPIRED',
      401,
      { reconnectRequired: true },
    )
  }
  return new InstagramAuthError(message, `INSTAGRAM_AUTH_${code || status || 'FAILED'}`, 502)
}

async function readJson(response) {
  return response.json().catch(() => ({}))
}

function graphUrl(version, path, params) {
  const url = new URL(`${GRAPH_HOST}/${version}/${path}`)
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  }
  return url
}

function normalizeAccount(account) {
  const id = String(account?.id || '').trim()
  const username = typeof account?.username === 'string' ? account.username.trim() : ''
  if (!/^\d+$/.test(id) || !username) return null

  const profilePictureUrl =
    typeof account?.profile_picture_url === 'string' && /^https:\/\//i.test(account.profile_picture_url)
      ? account.profile_picture_url
      : null

  return { id, username, profilePictureUrl }
}

export function filterAllowedAccounts(accounts, env = process.env) {
  const allowlist = normalizeAllowlist(env)
  if (!allowlist.ids.length && !allowlist.usernames.length) {
    throw new InstagramAuthError(
      'Instagram access is not configured. Add INSTAGRAM_ALLOWED_ACCOUNT_IDS to the backend environment.',
      'INSTAGRAM_ALLOWLIST_NOT_CONFIGURED',
      503,
    )
  }

  const allowed = accounts.filter((account) => {
    if (allowlist.ids.includes(account.id)) return true
    return allowlist.usernames.includes(account.username.toLowerCase())
  })

  if (!allowed.length) {
    throw new InstagramAuthError(
      'This Instagram account is not authorized for StoryStudio. Ask the owner to add its account ID to the backend allowlist.',
      'INSTAGRAM_ACCOUNT_NOT_ALLOWED',
      403,
    )
  }
  return allowed
}

export function createInstagramAuth({ env = process.env, fetchImpl = fetch, now = () => Date.now() } = {}) {
  function config() {
    const value = getInstagramAuthConfig(env)
    if (value.missing.length) {
      throw new InstagramAuthError(
        `Instagram login is not configured. Set ${value.missing.join(', ')} in backend/.env.`,
        'INSTAGRAM_AUTH_NOT_CONFIGURED',
        503,
      )
    }
    return value
  }

  function buildLoginUrl({ state }) {
    const settings = config()
    if (typeof state !== 'string' || state.length < 16) {
      throw new InstagramAuthError('A valid authorization state is required.', 'INSTAGRAM_STATE_INVALID', 400)
    }

    const url = new URL(FACEBOOK_DIALOG_URL)
    url.searchParams.set('client_id', settings.appId)
    url.searchParams.set('config_id', settings.configId)
    url.searchParams.set('redirect_uri', settings.redirectUri)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('state', state)
    url.searchParams.set('display', 'popup')
    url.searchParams.set('prompt', 'login')
    return url.href
  }

  async function exchangeCode(code, redirectUri = config().redirectUri) {
    const settings = config()
    if (typeof code !== 'string' || !code.trim() || code.length > 4096) {
      throw new InstagramAuthError('Instagram did not return a valid authorization code.', 'INSTAGRAM_CODE_INVALID', 400)
    }

    const url = graphUrl(settings.graphVersion, 'oauth/access_token', {
      client_id: settings.appId,
      client_secret: settings.appSecret,
      redirect_uri: redirectUri,
      code: code.trim(),
    })
    const { signal, clear } = createTimeoutSignal()
    try {
      const response = await fetchImpl(url, { signal, cache: 'no-store' })
      const payload = await readJson(response)
      const accessToken = payload?.access_token
      if (!response.ok || payload?.error || !accessToken) {
        throw graphError(
          'Instagram login could not be completed. Check the Meta app configuration and try again.',
          payload,
          response.status,
        )
      }
      const expiresIn = Number(payload.expires_in)
      return {
        accessToken: String(accessToken),
        tokenType: payload.token_type || 'bearer',
        expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? now() + expiresIn * 1000 : null,
      }
    } catch (error) {
      if (error instanceof InstagramAuthError) throw error
      throw new InstagramAuthError(
        'Could not reach Meta to complete Instagram login. Check your connection and try again.',
        'INSTAGRAM_AUTH_UNAVAILABLE',
        502,
      )
    } finally {
      clear()
    }
  }

  async function graphGet(path, accessToken, params) {
    const settings = config()
    const url = graphUrl(settings.graphVersion, path, params)
    const { signal, clear } = createTimeoutSignal()
    try {
      const response = await fetchImpl(url, {
        signal,
        cache: 'no-store',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const payload = await readJson(response)
      if (!response.ok || payload?.error) {
        throw graphError(
          'Meta rejected the Instagram account request. Check the app permissions and try again.',
          payload,
          response.status,
        )
      }
      return payload
    } catch (error) {
      if (error instanceof InstagramAuthError) throw error
      throw new InstagramAuthError(
        'Could not reach Meta to read the Instagram account. Check your connection and try again.',
        'INSTAGRAM_AUTH_UNAVAILABLE',
        502,
      )
    } finally {
      clear()
    }
  }

  async function fetchClientBusinessId(accessToken) {
    const payload = await graphGet('me', accessToken, { fields: 'client_business_id' })
    const value = payload?.client_business_id
    return value ? String(value) : null
  }

  async function fetchAssignedAccounts(accessToken) {
    let payload
    try {
      payload = await graphGet('me/assigned_instagram_accounts', accessToken, {
        fields: 'id,username,profile_picture_url',
        limit: '100',
      })
    } catch (error) {
      if (error?.reconnectRequired) throw error
      payload = await graphGet('me/assigned_instagram_accounts', accessToken, {
        fields: 'id,username',
        limit: '100',
      })
    }

    const seen = new Set()
    return (Array.isArray(payload?.data) ? payload.data : [])
      .map(normalizeAccount)
      .filter((account) => {
        if (!account || seen.has(account.id)) return false
        seen.add(account.id)
        return true
      })
  }

  async function completeAuthorization(code, redirectUri) {
    const settings = config()
    const token = await exchangeCode(code, redirectUri || settings.redirectUri)
    let clientBusinessId = null
    try {
      clientBusinessId = await fetchClientBusinessId(token.accessToken)
    } catch (error) {
      if (error?.reconnectRequired) throw error
      // The business ID is only needed for future token management. The account
      // request below still proves that the token works.
      console.warn('[auth] could not read client_business_id:', error.message)
    }

    const accounts = await fetchAssignedAccounts(token.accessToken)
    const allowedAccounts = filterAllowedAccounts(accounts, env)
    return {
      accessToken: token.accessToken,
      expiresAt: token.expiresAt,
      tokenType: token.tokenType,
      clientBusinessId,
      accounts: allowedAccounts,
      graphVersion: settings.graphVersion,
      connectedAt: now(),
    }
  }

  function getStatus() {
    const value = getInstagramAuthConfig(env)
    const allowlist = normalizeAllowlist(env)
    return {
      configured: value.missing.length === 0,
      missing: value.missing,
      allowlistConfigured: allowlist.ids.length > 0 || allowlist.usernames.length > 0,
    }
  }

  return {
    buildLoginUrl,
    completeAuthorization,
    getStatus,
    getConfig: () => getInstagramAuthConfig(env),
  }
}
