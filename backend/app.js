import { randomBytes, timingSafeEqual } from 'node:crypto'
import cors from 'cors'
import express from 'express'
import {
  generateDesignPlan as defaultGenerateDesignPlan,
  generateStoryContent as defaultGenerateStoryContent,
} from './services/gemini.js'
import { createInstagramAuth, getMetaAppOrigin } from './services/instagramAuth.js'
import { publishInstagramStory as defaultPublishInstagramStory } from './services/instagramPublishing.js'
import { MAX_IMAGE_BYTES, validateStoryJpeg } from './services/storyImage.js'
import { createAutomationService } from './services/automation/service.js'
import { createAutomationRouter } from './routes/automation.js'
import {
  createSessionMiddleware,
  destroySession,
  getAuthenticatedInstagram,
  getLegacyDevInstagram,
  regenerateSession,
  requireInstagramOrLegacyDev,
  saveSession,
  sessionCookieOptions,
  SESSION_COOKIE_NAME,
  toPublicAccount,
  toPublicAccounts,
} from './session.js'

const isDev = process.env.NODE_ENV !== 'production'
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000

function devLog(label, details) {
  if (isDev) console.log(`[api] ${label}`, details)
}

function errorStatus(error) {
  return Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 502
}

function requestSignal(res) {
  const controller = new AbortController()
  let finished = false
  const onClose = () => {
    if (!finished) controller.abort(new Error('Client canceled the request.'))
  }
  const cleanup = () => {
    finished = true
    res.off('close', onClose)
    res.off('finish', cleanup)
  }
  res.on('close', onClose)
  res.on('finish', cleanup)
  return { signal: controller.signal, cleanup }
}

export function getAllowedOrigins(env = process.env) {
  const origins = new Set()
  if (env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173')
    origins.add('http://127.0.0.1:5173')
  }
  for (const value of [env.STORY_STUDIO_ORIGIN, env.STORY_STUDIO_ALLOWED_ORIGINS].filter(Boolean)) {
    for (const origin of String(value).split(',')) {
      const trimmed = origin.trim().replace(/\/+$/, '')
      if (trimmed) origins.add(trimmed)
    }
  }
  if (!origins.size) origins.add('http://localhost:5173')
  return origins
}

export function createOriginGuard(env = process.env) {
  const allowedOrigins = getAllowedOrigins(env)
  return (req, res, next) => {
    const origin = req.get('origin')
    if (!origin || !allowedOrigins.has(origin)) {
      return res.status(403).json({
        error: 'This request did not come from the StoryStudio app.',
        code: 'ORIGIN_NOT_ALLOWED',
      })
    }
    return next()
  }
}

function safeStateEqual(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false
  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(received)
  if (expectedBuffer.length !== receivedBuffer.length) return false
  return timingSafeEqual(expectedBuffer, receivedBuffer)
}

function redirectToApp(env, pathname, searchParams = {}) {
  const url = new URL(pathname, `${getMetaAppOrigin(env)}/`)
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value)
  }
  return url.href
}

function clearSessionCookie(res, env) {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions(env)
  res.clearCookie(SESSION_COOKIE_NAME, options)
}

function publicSessionPayload(req) {
  const instagram = getAuthenticatedInstagram(req)
  if (!instagram) return { authenticated: false }
  return {
    authenticated: true,
    account: toPublicAccount({
      id: instagram.accountId,
      username: instagram.username,
      profilePictureUrl: instagram.profilePictureUrl,
    }),
    accounts: toPublicAccounts(instagram.accounts),
    connectedAt: instagram.connectedAt || null,
  }
}

function pendingAccountsPayload(req) {
  const pending = req.session?.instagramPending
  const instagram = getAuthenticatedInstagram(req)
  const source = pending || instagram
  return {
    authenticated: Boolean(instagram),
    pending: Boolean(pending),
    accounts: toPublicAccounts(source?.accounts),
  }
}

function storeConnectedAccount(instagram, accountId) {
  const account = instagram.accounts.find((entry) => String(entry.id) === String(accountId))
  if (!account) return null
  return {
    ...instagram,
    accountId: account.id,
    username: account.username,
    profilePictureUrl: account.profilePictureUrl,
  }
}

export function createApp({
  generateDesignPlan = defaultGenerateDesignPlan,
  generateStoryContent = defaultGenerateStoryContent,
  publishInstagramStory = defaultPublishInstagramStory,
  instagramAuth = createInstagramAuth(),
  sessionMiddleware = createSessionMiddleware(),
  requireAuth,
  env = process.env,
  automationService = createAutomationService({ env }),
} = {}) {
  const app = express()
  const requireSameOrigin = createOriginGuard(env)
  const allowedOrigins = getAllowedOrigins(env)
  const authMiddleware =
    requireAuth || ((req, res, next) => requireInstagramOrLegacyDev(req, res, next, { env }))

  app.set('trust proxy', 1)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true)
        return callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '64kb' }))
  app.use(sessionMiddleware)

  app.get('/api/health', (_req, res) => {
    return res.status(200).json({ status: 'ok', service: 'storystudio-backend' })
  })

  app.get('/api/auth/session', (req, res) => {
    const hadOAuthSession = Boolean(req.session?.instagram)
    const payload = publicSessionPayload(req)
    if (!payload.authenticated && !hadOAuthSession) {
      const legacy = getLegacyDevInstagram(env)
      if (legacy) {
        return res
          .status(200)
          .json({ ...payload, legacyDevAccess: true, account: legacy.account })
      }
    }
    return res.status(200).json({ ...payload, legacyDevAccess: false })
  })

  app.get('/api/auth/instagram/start', async (req, res) => {
    const status = instagramAuth.getStatus()
    if (!status.configured) {
      return res.redirect(302, redirectToApp(env, '/', { instagram: 'not_configured' }))
    }
    if (!status.allowlistConfigured) {
      return res.redirect(302, redirectToApp(env, '/', { instagram: 'allowlist_not_configured' }))
    }

    const state = randomBytes(32).toString('base64url')
    req.session.oauth = {
      state,
      createdAt: Date.now(),
      forceReauth: req.query.reauth === '1',
    }
    try {
      const loginUrl = instagramAuth.buildLoginUrl({ state })
      await saveSession(req)
      return res.redirect(302, loginUrl)
    } catch (error) {
      console.error('[auth] could not start Instagram login:', error.code || error.message)
      return res.redirect(302, redirectToApp(env, '/', { instagram: 'not_configured' }))
    }
  })

  app.get('/api/auth/instagram/callback', async (req, res) => {
    const oauth = req.session?.oauth
    delete req.session?.oauth

    if (req.query.error) {
      await saveSession(req).catch(() => {})
      return res.redirect(
        302,
        redirectToApp(env, '/', {
          instagram: String(req.query.error) === 'access_denied' ? 'cancelled' : 'authorization_failed',
        }),
      )
    }

    if (
      !oauth ||
      !safeStateEqual(oauth.state, req.query.state) ||
      !Number.isFinite(Number(oauth.createdAt)) ||
      Date.now() - Number(oauth.createdAt) > OAUTH_STATE_TTL_MS
    ) {
      await saveSession(req).catch(() => {})
      return res.redirect(302, redirectToApp(env, '/', { instagram: 'invalid_state' }))
    }

    const code = typeof req.query.code === 'string' ? req.query.code : ''
    if (!code) {
      await saveSession(req).catch(() => {})
      return res.redirect(302, redirectToApp(env, '/', { instagram: 'authorization_failed' }))
    }

    try {
      const authorization = await instagramAuth.completeAuthorization(code)
      const accounts = authorization.accounts

      await regenerateSession(req)
      const instagram = {
        accessToken: authorization.accessToken,
        expiresAt: authorization.expiresAt,
        tokenType: authorization.tokenType,
        clientBusinessId: authorization.clientBusinessId,
        graphVersion: authorization.graphVersion,
        accounts,
        connectedAt: authorization.connectedAt || Date.now(),
      }

      if (accounts.length > 1) {
        req.session.instagramPending = instagram
        await saveSession(req)
        return res.redirect(302, redirectToApp(env, '/connect'))
      }

      const connected = storeConnectedAccount(instagram, accounts[0].id)
      req.session.instagram = connected
      await saveSession(req)
      return res.redirect(302, redirectToApp(env, '/editor'))
    } catch (error) {
      console.error('[auth] Instagram callback failed:', error.code || error.message)
      await saveSession(req).catch(() => {})
      return res.redirect(
        302,
        redirectToApp(env, '/', {
          instagram: error.code === 'INSTAGRAM_ACCOUNT_NOT_ALLOWED'
            ? 'account_not_allowed'
            : error.code === 'INSTAGRAM_ALLOWLIST_NOT_CONFIGURED'
              ? 'allowlist_not_configured'
              : 'authorization_failed',
        }),
      )
    }
  })

  app.get('/api/auth/instagram/pending', (req, res) => {
    return res.status(200).json(pendingAccountsPayload(req))
  })

  app.post('/api/auth/instagram/select', requireSameOrigin, async (req, res) => {
    const pending = req.session?.instagramPending
    const current = req.session?.instagram
    const source = pending || current
    if (!source?.accounts?.length) {
      return res.status(401).json({
        error: 'Authorize an Instagram account before choosing it.',
        code: 'AUTH_REQUIRED',
      })
    }

    const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : ''
    const account = source.accounts.find((entry) => String(entry.id) === accountId)
    if (!account) {
      return res.status(403).json({
        error: 'That Instagram account is not authorized for StoryStudio.',
        code: 'INSTAGRAM_ACCOUNT_NOT_ALLOWED',
      })
    }

    try {
      if (pending) {
        await regenerateSession(req)
        req.session.instagram = storeConnectedAccount(pending, account.id)
      } else {
        req.session.instagram = storeConnectedAccount(current, account.id)
      }
      await saveSession(req)
      return res.status(200).json({
        authenticated: true,
        account: toPublicAccount(account),
      })
    } catch (error) {
      console.error('[auth] could not select Instagram account:', error.message)
      return res.status(500).json({
        error: 'Could not save the Instagram account selection. Please try again.',
        code: 'SESSION_SAVE_FAILED',
      })
    }
  })

  app.post('/api/auth/logout', requireSameOrigin, async (req, res) => {
    try {
      await destroySession(req)
    } catch (error) {
      console.error('[auth] session destroy failed:', error.message)
      return res.status(500).json({ error: 'Could not log out. Please try again.', code: 'LOGOUT_FAILED' })
    }
    clearSessionCookie(res, env)
    return res.status(200).json({ success: true })
  })

  app.post('/api/generate', authMiddleware, async (req, res) => {
    const rawTopic = req.body?.topic
    const topic = typeof rawTopic === 'string' ? rawTopic.trim().replace(/\s+/g, ' ') : ''

    if (!topic) {
      return res.status(400).json({ error: 'Topic is required and must be a non-empty string.' })
    }
    if (topic.length > 120) {
      return res.status(400).json({ error: 'Topic must be 120 characters or fewer.' })
    }

    const { signal, cleanup } = requestSignal(res)
    try {
      const content = await generateStoryContent(topic, { signal })
      return res.json(content)
    } catch (error) {
      console.error('Generation failed:', error.message)
      return res.status(errorStatus(error)).json({
        error: error.message || 'Failed to generate content.',
        code: error.code || 'STORY_GENERATION_FAILED',
      })
    } finally {
      cleanup()
    }
  })

  app.post('/api/design', authMiddleware, async (req, res) => {
    devLog('incoming design request', {
      method: req.method,
      path: req.originalUrl,
      prompt: typeof req.body?.prompt === 'string' ? req.body.prompt.slice(0, 120) : null,
      style: req.body?.style || 'auto',
      templates: Array.isArray(req.body?.templates) ? req.body.templates.length : 0,
      assets: Array.isArray(req.body?.assets) ? req.body.assets.length : 0,
      palettes: Array.isArray(req.body?.palettes) ? req.body.palettes.length : 0,
    })

    const { signal, cleanup } = requestSignal(res)
    try {
      const plan = await generateDesignPlan(req.body || {}, { signal })
      devLog('design plan returned', {
        templateId: plan.templateId,
        paletteId: plan.paletteId,
        assetAssignments: plan.assetAssignments?.length || 0,
      })
      return res.json(plan)
    } catch (error) {
      const status = errorStatus(error)
      console.error('Design request failed:', {
        method: req.method,
        path: req.originalUrl,
        status,
        code: error.code || null,
        message: error.message,
      })
      return res.status(status).json({
        error: error.message || 'Failed to create a design plan.',
        code: error.code || 'DESIGN_REQUEST_FAILED',
      })
    } finally {
      cleanup()
    }
  })

  app.post(
    '/api/instagram/publish-story',
    authMiddleware,
    requireSameOrigin,
    (req, res, next) => {
      if (req.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'image/jpeg') {
        return res.status(415).json({
          error: 'Upload the exported poster as a JPEG image.',
          code: 'INVALID_IMAGE_TYPE',
        })
      }
      if (!req.get('idempotency-key')) {
        return res.status(400).json({
          error: 'A unique publish request key is required.',
          code: 'MISSING_PUBLISH_REQUEST_KEY',
        })
      }
      return next()
    },
    express.raw({ type: 'image/jpeg', limit: MAX_IMAGE_BYTES }),
    async (req, res) => {
      try {
        validateStoryJpeg(req.body)
        const { mediaId } = await publishInstagramStory(req.body, {
          idempotencyKey: req.get('idempotency-key'),
          credentials: req.instagram.credentials,
        })
        return res.status(200).json({ success: true, mediaId })
      } catch (error) {
        const status = errorStatus(error)
        const knownError = typeof error?.code === 'string' && typeof error?.message === 'string'
        return res.status(status).json({
          error: knownError ? error.message : 'Instagram Story publishing failed. Please try again later.',
          code: knownError ? error.code : 'INSTAGRAM_PUBLISH_FAILED',
          reconnect: Boolean(error?.reconnectRequired || status === 401),
        })
      }
    },
  )

  const automation = createAutomationRouter({
    service: automationService,
    requireAuth: authMiddleware,
    requireSameOrigin,
  })
  app.use('/api/automation', automation.router)

  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({ error: 'Invalid JSON body.', code: 'INVALID_JSON' })
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        error: 'The poster JPEG must be no larger than 15 MB.',
        code: 'IMAGE_TOO_LARGE',
      })
    }
    console.error('Server error:', error.message)
    return res
      .status(error.status || 500)
      .json({ error: 'Internal server error.', code: error.code || 'INTERNAL_SERVER_ERROR' })
  })

  return app
}
