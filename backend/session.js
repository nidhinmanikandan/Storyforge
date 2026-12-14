import { randomBytes } from 'node:crypto'
import session from 'express-session'

export const SESSION_COOKIE_NAME = 'storystudio.sid'
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

const LOCAL_DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
// Matches the Graph version used by the previous env-credential publishing flow.
const DEFAULT_LEGACY_GRAPH_VERSION = 'v23.0'

function isTrueFlag(value) {
  return String(value || '').trim().toLowerCase() === 'true'
}

function isLocalHttpOrigin(value) {
  try {
    const url = new URL(String(value).trim())
    return url.protocol === 'http:' && LOCAL_DEV_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}

export function isLegacyDevAccessEnabled(env = process.env) {
  if (!isTrueFlag(env.ENABLE_LEGACY_INSTAGRAM_ACCESS)) return false
  if (env.NODE_ENV === 'production') return false

  const configuredOrigins = [env.STORY_STUDIO_ORIGIN, env.STORY_STUDIO_ALLOWED_ORIGINS]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((value) => value.trim())
    .filter(Boolean)

  return configuredOrigins.every(isLocalHttpOrigin)
}

export function getLegacyDevInstagram(env = process.env) {
  if (!isLegacyDevAccessEnabled(env)) return null

  const userId = env.INSTAGRAM_USER_ID?.trim()
  const accessToken = env.INSTAGRAM_ACCESS_TOKEN?.trim()
  const version = env.INSTAGRAM_GRAPH_API_VERSION?.trim() || DEFAULT_LEGACY_GRAPH_VERSION

  if (!userId || !/^\d+$/.test(userId) || !accessToken || !/^v\d+\.\d+$/.test(version)) {
    return null
  }

  return {
    account: {
      id: userId,
      username: env.INSTAGRAM_USERNAME?.trim() || userId,
      profilePictureUrl: null,
    },
    accounts: [],
    credentials: { userId, accessToken, version },
  }
}

export function sessionCookieOptions(env = process.env) {
  const isProduction = env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    maxAge: SESSION_MAX_AGE_MS,
    path: '/',
  }
}

export function createSessionMiddleware({ env = process.env, store, secret } = {}) {
  const isProduction = env.NODE_ENV === 'production'
  const sessionSecret = secret || env.SESSION_SECRET?.trim()
  if (!sessionSecret && isProduction) {
    throw new Error(
      'SESSION_SECRET is required in production so StoryStudio can sign server-side sessions securely.',
    )
  }
  if (!sessionSecret) {
    console.warn(
      '[auth] SESSION_SECRET is not set. Using a temporary development secret; sessions will end when the backend restarts.',
    )
  }

  return session({
    name: SESSION_COOKIE_NAME,
    secret: sessionSecret || randomBytes(48).toString('hex'),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    store,
    cookie: sessionCookieOptions(env),
  })
}

export function toPublicAccount(account) {
  if (!account || !account.id) return null
  const profilePictureUrl =
    typeof account.profilePictureUrl === 'string' && /^https:\/\//i.test(account.profilePictureUrl)
      ? account.profilePictureUrl
      : null

  return {
    id: String(account.id),
    username: typeof account.username === 'string' ? account.username : '',
    profilePictureUrl,
  }
}

export function toPublicAccounts(accounts) {
  return (Array.isArray(accounts) ? accounts : [])
    .map(toPublicAccount)
    .filter(Boolean)
}

export function isInstagramSessionExpired(instagram) {
  const expiresAt = Number(instagram?.expiresAt)
  return Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt <= Date.now()
}

export function getAuthenticatedInstagram(req) {
  const instagram = req.session?.instagram
  if (!instagram?.accessToken || !instagram?.accountId) return null
  if (isInstagramSessionExpired(instagram)) return null
  return instagram
}

export function requireInstagramSession(req, res, next) {
  const instagram = req.session?.instagram
  if (!instagram) {
    return res.status(401).json({
      error: 'Connect an Instagram account to continue.',
      code: 'AUTH_REQUIRED',
      reconnect: true,
    })
  }
  if (isInstagramSessionExpired(instagram)) {
    // Keep the expired OAuth record. Removing it would let a later request fall
    // through to legacy dev credentials after an OAuth session has failed.
    return res.status(401).json({
      error: 'Your Instagram authorization has expired. Reconnect your account to continue.',
      code: 'INSTAGRAM_SESSION_EXPIRED',
      reconnect: true,
    })
  }

  const account = toPublicAccount({
    id: instagram.accountId,
    username: instagram.username,
    profilePictureUrl: instagram.profilePictureUrl,
  })
  if (!account) {
    return res.status(401).json({
      error: 'Connect an Instagram account to continue.',
      code: 'AUTH_REQUIRED',
      reconnect: true,
    })
  }

  req.instagram = {
    account,
    accounts: toPublicAccounts(instagram.accounts),
    credentials: {
      userId: instagram.accountId,
      accessToken: instagram.accessToken,
      version: instagram.graphVersion,
    },
  }
  return next()
}

// Legacy access is a local-development escape hatch only. It is used when no OAuth
// session exists at all. An existing OAuth session (including an expired or invalid
// one) is always handled by requireInstagramSession and never falls back to env creds.
export function requireInstagramOrLegacyDev(req, res, next, { env = process.env } = {}) {
  if (req.session?.instagram) {
    return requireInstagramSession(req, res, next)
  }

  const legacy = getLegacyDevInstagram(env)
  if (!legacy) {
    return requireInstagramSession(req, res, next)
  }

  req.instagram = legacy
  return next()
}

export function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()))
  })
}

export function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()))
  })
}

export function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()))
  })
}
