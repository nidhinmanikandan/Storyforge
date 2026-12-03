import { randomBytes } from 'node:crypto'
import session from 'express-session'

export const SESSION_COOKIE_NAME = 'storystudio.sid'
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

export function sessionCookieOptions(env = process.env) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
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
    delete req.session.instagram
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
