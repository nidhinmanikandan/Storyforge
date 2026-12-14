import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../app.js'
import {
  createInstagramAuth,
  filterAllowedAccounts,
  getInstagramRedirectUri,
  InstagramAuthError,
} from '../services/instagramAuth.js'
import { sessionCookieOptions } from '../session.js'

const baseEnv = {
  META_APP_ID: 'meta-app-id',
  META_APP_SECRET: 'meta-app-secret',
  INSTAGRAM_CONFIG_ID: 'login-config-id',
  INSTAGRAM_REDIRECT_URI: 'https://storyforge-api.onrender.com/api/auth/instagram/callback',
  INSTAGRAM_GRAPH_API_VERSION: 'v27.0',
  INSTAGRAM_ALLOWED_ACCOUNT_IDS: '111',
  STORY_STUDIO_ORIGIN: 'https://studio.example.com',
}

async function withServer(app, callback) {
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://127.0.0.1:${server.address().port}`
  try {
    await callback(url)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
}

function sessionCookie(response) {
  const cookies = response.headers.getSetCookie?.() || []
  const value = cookies
    .map((cookie) => cookie.split(';')[0])
    .find((cookie) => cookie.startsWith('storystudio.sid='))
  return value || ''
}

test('production uses cross-site secure cookies and Render callback URLs', () => {
  assert.deepEqual(
    {
      sameSite: sessionCookieOptions({ NODE_ENV: 'production' }).sameSite,
      secure: sessionCookieOptions({ NODE_ENV: 'production' }).secure,
    },
    { sameSite: 'none', secure: true },
  )
  assert.equal(
    getInstagramRedirectUri({
      RENDER_EXTERNAL_URL: 'https://storyforge-api.onrender.com/',
      STORY_STUDIO_ORIGIN: 'https://studio.example.com',
    }),
    'https://storyforge-api.onrender.com/api/auth/instagram/callback',
  )
  assert.equal(
    getInstagramRedirectUri({
      INSTAGRAM_REDIRECT_URI: baseEnv.INSTAGRAM_REDIRECT_URI,
      RENDER_EXTERNAL_URL: 'https://storyforge-api.onrender.com',
    }),
    baseEnv.INSTAGRAM_REDIRECT_URI,
  )
})

test('CORS allows the configured Vercel origin with credentials and rejects other origins', async () => {
  const app = createApp({ env: { ...baseEnv, NODE_ENV: 'production' } })
  await withServer(app, async (url) => {
    const preflight = await fetch(`${url}/api/auth/logout`, {
      method: 'OPTIONS',
      headers: {
        Origin: baseEnv.STORY_STUDIO_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'x-requested-with',
      },
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), baseEnv.STORY_STUDIO_ORIGIN)
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')

    const blocked = await fetch(`${url}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://untrusted.example' },
    })
    assert.equal(blocked.status, 403)
  })
})

test('Unified Login URL uses the business configuration and never exposes the app secret', () => {
  const auth = createInstagramAuth({ env: baseEnv })
  const state = 's'.repeat(43)
  const loginUrl = new URL(auth.buildLoginUrl({ state }))

  assert.equal(loginUrl.origin, 'https://www.facebook.com')
  assert.equal(loginUrl.pathname, '/dialog/oauth')
  assert.equal(loginUrl.searchParams.get('client_id'), 'meta-app-id')
  assert.equal(loginUrl.searchParams.get('config_id'), 'login-config-id')
  assert.equal(loginUrl.searchParams.get('state'), state)
  assert.equal(loginUrl.searchParams.get('response_type'), 'code')
  assert.equal(loginUrl.searchParams.get('redirect_uri'), baseEnv.INSTAGRAM_REDIRECT_URI)
  assert.ok(!loginUrl.href.includes('meta-app-secret'))
})

test('allowlist denies an unconfigured backend and keeps only approved accounts', () => {
  assert.throws(
    () => filterAllowedAccounts([{ id: '111', username: 'allowed' }], { ...baseEnv, INSTAGRAM_ALLOWED_ACCOUNT_IDS: '' }),
    (error) =>
      error instanceof InstagramAuthError &&
      error.code === 'INSTAGRAM_ALLOWLIST_NOT_CONFIGURED' &&
      error.status === 503,
  )

  const byId = filterAllowedAccounts(
    [
      { id: '111', username: 'allowed' },
      { id: '222', username: 'blocked' },
    ],
    baseEnv,
  )
  assert.deepEqual(byId.map((account) => account.id), ['111'])

  const byUsername = filterAllowedAccounts(
    [{ id: '333', username: 'approved.name' }],
    {
      ...baseEnv,
      INSTAGRAM_ALLOWED_ACCOUNT_IDS: '',
      INSTAGRAM_ALLOWED_USERNAMES: '@approved.name',
    },
  )
  assert.deepEqual(byUsername.map((account) => account.id), ['333'])
})

test('authorization exchanges the code and returns only allowlisted Unified Login accounts', async () => {
  const requests = []
  const auth = createInstagramAuth({
    env: baseEnv,
    now: () => 1_000,
    fetchImpl: async (url) => {
      requests.push(String(url))
      if (String(url).includes('/oauth/access_token')) {
        return new Response(
          JSON.stringify({ access_token: 'system-user-token', token_type: 'bearer', expires_in: 3600 }),
          { headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (String(url).includes('client_business_id')) {
        return new Response(JSON.stringify({ client_business_id: 'business-1' }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(
        JSON.stringify({
          data: [
            { id: '111', username: 'allowed', profile_picture_url: 'https://cdn.example.com/a.jpg' },
            { id: '222', username: 'blocked', profile_picture_url: 'https://cdn.example.com/b.jpg' },
          ],
        }),
        { headers: { 'Content-Type': 'application/json' } },
      )
    },
  })

  const result = await auth.completeAuthorization('authorization-code')

  assert.equal(result.accessToken, 'system-user-token')
  assert.equal(result.expiresAt, 1_000 + 3600 * 1000)
  assert.equal(result.clientBusinessId, 'business-1')
  assert.deepEqual(result.accounts.map((account) => account.id), ['111'])
  assert.equal(result.graphVersion, 'v27.0')
  assert.ok(requests.every((url) => url.startsWith('https://graph.facebook.com/v27.0/')))
  assert.match(requests[0], /\/oauth\/access_token\?/)
  assert.ok(requests.slice(1).every((url) => !url.includes('meta-app-secret')))
})

test('protected APIs reject requests without an Instagram session', async () => {
  const app = createApp({ env: baseEnv })
  await withServer(app, async (url) => {
    const session = await fetch(`${url}/api/auth/session`)
    assert.equal(session.status, 200)
    assert.deepEqual(await session.json(), { authenticated: false, legacyDevAccess: false })

    const design = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
    })
    assert.equal(design.status, 401)
    const payload = await design.json()
    assert.equal(payload.code, 'AUTH_REQUIRED')
    assert.equal(payload.reconnect, true)
  })
})

test('callback rejects a mismatched OAuth state and accepts a valid state', async () => {
  const fakeAuth = {
    getStatus: () => ({ configured: true, allowlistConfigured: true }),
    buildLoginUrl: ({ state }) =>
      `https://www.facebook.com/dialog/oauth?client_id=meta-app-id&state=${state}`,
    completeAuthorization: async () => ({
      accessToken: 'session-token',
      expiresAt: null,
      tokenType: 'bearer',
      clientBusinessId: 'business-1',
      graphVersion: 'v27.0',
      connectedAt: Date.now(),
      accounts: [
        { id: '111', username: 'allowed', profilePictureUrl: 'https://cdn.example.com/a.jpg' },
      ],
    }),
  }
  const app = createApp({ instagramAuth: fakeAuth, env: baseEnv })

  await withServer(app, async (url) => {
    const start = await fetch(`${url}/api/auth/instagram/start`, { redirect: 'manual' })
    assert.equal(start.status, 302)
    const startCookie = sessionCookie(start)

    const invalid = await fetch(`${url}/api/auth/instagram/callback?state=wrong&code=abc`, {
      redirect: 'manual',
      headers: { Cookie: startCookie },
    })
    assert.equal(invalid.status, 302)
    assert.match(invalid.headers.get('location'), /instagram=invalid_state/)

    const restarted = await fetch(`${url}/api/auth/instagram/start`, { redirect: 'manual' })
    const validState = new URL(restarted.headers.get('location')).searchParams.get('state')
    const restartedCookie = sessionCookie(restarted)

    const callback = await fetch(
      `${url}/api/auth/instagram/callback?state=${encodeURIComponent(validState)}&code=abc`,
      { redirect: 'manual', headers: { Cookie: restartedCookie } },
    )
    assert.equal(callback.status, 302)
    assert.equal(callback.headers.get('location'), 'https://studio.example.com/editor')

    const session = await fetch(`${url}/api/auth/session`, {
      headers: { Cookie: sessionCookie(callback) },
    })
    const payload = await session.json()
    assert.equal(payload.authenticated, true)
    assert.equal(payload.account.id, '111')
    assert.equal(payload.account.username, 'allowed')
    assert.ok(!JSON.stringify(payload).includes('session-token'))
  })
})
