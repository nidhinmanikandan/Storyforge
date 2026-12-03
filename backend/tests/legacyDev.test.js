import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../app.js'

const legacyEnv = {
  NODE_ENV: 'development',
  ENABLE_LEGACY_INSTAGRAM_ACCESS: 'true',
  INSTAGRAM_USER_ID: '12345',
  INSTAGRAM_ACCESS_TOKEN: 'legacy-test-token',
  INSTAGRAM_GRAPH_API_VERSION: 'v27.0',
  INSTAGRAM_USERNAME: 'legacy-account',
}

function makeJpeg(width = 1080, height = 1920) {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x03, 0x01, 0x00, 0x02, 0x00, 0x03, 0x00, 0x11, 0x22,
    0xff, 0xd9,
  ])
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

test('legacy dev access exposes the env account and opens editor APIs without OAuth', async () => {
  const app = createApp({
    env: legacyEnv,
    generateDesignPlan: async () => ({ templateId: 'builtin-test', paletteId: 'mint', assetAssignments: [] }),
    generateStoryContent: async (topic) => ({
      topic,
      category: 'Test',
      title: 'Legacy story',
      description: 'Legacy story description',
    }),
  })

  await withServer(app, async (url) => {
    const session = await fetch(`${url}/api/auth/session`)
    assert.equal(session.status, 200)
    assert.deepEqual(await session.json(), {
      authenticated: false,
      legacyDevAccess: true,
      account: { id: '12345', username: 'legacy-account', profilePictureUrl: null },
    })

    const design = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
    })
    assert.equal(design.status, 200)

    const generate = await fetch(`${url}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'World Ozone Day' }),
    })
    assert.equal(generate.status, 200)
  })
})

test('legacy dev publishing passes the env credentials to the existing publisher', async () => {
  let receivedCredentials = null
  const app = createApp({
    env: legacyEnv,
    publishInstagramStory: async (_jpeg, options) => {
      receivedCredentials = options.credentials
      return { mediaId: 'legacy-media-1' }
    },
  })

  await withServer(app, async (url) => {
    const response = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'image/jpeg',
        'Idempotency-Key': '123e4567-e89b-42d3-a456-426614174010',
      },
      body: makeJpeg(),
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { success: true, mediaId: 'legacy-media-1' })
    assert.deepEqual(receivedCredentials, {
      userId: '12345',
      accessToken: 'legacy-test-token',
      version: 'v27.0',
    })
  })
})

test('legacy dev access is ignored when disabled, in production, or for a public origin', async () => {
  const scenarios = [
    { ...legacyEnv, ENABLE_LEGACY_INSTAGRAM_ACCESS: 'false' },
    { ...legacyEnv, NODE_ENV: 'production' },
    { ...legacyEnv, STORY_STUDIO_ORIGIN: 'https://studio.example.com' },
  ]

  for (const env of scenarios) {
    const app = createApp({ env, generateDesignPlan: async () => ({}) })
    await withServer(app, async (url) => {
      const session = await fetch(`${url}/api/auth/session`)
      assert.deepEqual(await session.json(), { authenticated: false, legacyDevAccess: false })

      const design = await fetch(`${url}/api/design`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'World Ozone Day' }),
      })
      assert.equal(design.status, 401)
    })
  }
})

test('an existing OAuth session is always used and never falls back to legacy credentials', async () => {
  let receivedCredentials = null
  const future = Date.now() + 60_000
  const makeSession = (instagram) => (req, _res, next) => {
    req.session = { instagram }
    next()
  }
  const validSession = makeSession({
    accessToken: 'oauth-test-token',
    expiresAt: future,
    tokenType: 'bearer',
    graphVersion: 'v27.0',
    accountId: '999',
    username: 'oauth-account',
    profilePictureUrl: null,
    accounts: [{ id: '999', username: 'oauth-account', profilePictureUrl: null }],
    connectedAt: Date.now(),
  })

  const app = createApp({
    env: legacyEnv,
    sessionMiddleware: validSession,
    publishInstagramStory: async (_jpeg, options) => {
      receivedCredentials = options.credentials
      return { mediaId: 'oauth-media-1' }
    },
  })

  await withServer(app, async (url) => {
    const session = await fetch(`${url}/api/auth/session`)
    const payload = await session.json()
    assert.equal(payload.authenticated, true)
    assert.equal(payload.legacyDevAccess, false)
    assert.equal(payload.account.id, '999')

    const response = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'image/jpeg',
        'Idempotency-Key': '123e4567-e89b-42d3-a456-426614174011',
      },
      body: makeJpeg(),
    })
    assert.equal(response.status, 200)
    assert.deepEqual(receivedCredentials, {
      userId: '999',
      accessToken: 'oauth-test-token',
      version: 'v27.0',
    })
  })

  const expiredApp = createApp({
    env: legacyEnv,
    sessionMiddleware: makeSession({
      accessToken: 'expired-test-token',
      expiresAt: Date.now() - 1,
      graphVersion: 'v27.0',
      accountId: '999',
      username: 'oauth-account',
      profilePictureUrl: null,
      accounts: [],
    }),
  })

  await withServer(expiredApp, async (url) => {
    const session = await fetch(`${url}/api/auth/session`)
    assert.deepEqual(await session.json(), { authenticated: false, legacyDevAccess: false })

    const design = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
    })
    assert.equal(design.status, 401)

    const publish = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'image/jpeg',
        'Idempotency-Key': '123e4567-e89b-42d3-a456-426614174012',
      },
      body: makeJpeg(),
    })
    assert.equal(publish.status, 401)
  })
})
