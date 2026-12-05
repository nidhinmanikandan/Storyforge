import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../app.js'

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

function authenticated(req, _res, next) {
  req.instagram = {
    account: { id: 'ig1', username: 'test-account' },
    credentials: { userId: 'ig1', accessToken: 'runtime-test-token', version: 'v23.0' },
  }
  next()
}

function createFakeService() {
  const calls = []
  return {
    calls,
    getDashboard: async () => ({
      automations: [{ id: 'aut_1', name: 'Test automation' }],
      stats: { active: 1, published: 2, scheduled: 3, failed: 0 },
      jobs: [],
      history: [],
    }),
    getAutomation: async (id) => ({ automation: { id }, jobs: [], history: [] }),
    getPoster: async (jobId) => Buffer.from(`poster:${jobId}`),
    planTopics: async (body) => ({ config: body, topics: ['One', 'Two'] }),
    createAutomation: async (body, options) => {
      calls.push({ type: 'create', body, options })
      return { automation: { id: 'aut_created' }, jobs: [], topics: body.topics || [] }
    },
    updateAutomation: async (id, body, options) => {
      calls.push({ type: 'update', id, body, options })
      return { automation: { id }, jobs: [], topics: body.topics || [] }
    },
    pauseAutomation: async (id) => {
      calls.push({ type: 'pause', id })
      return { id, status: 'paused' }
    },
    resumeAutomation: async (id) => {
      calls.push({ type: 'resume', id })
      return { id, status: 'active' }
    },
    runNow: async (id, options) => {
      calls.push({ type: 'runNow', id, options })
      return { dryRun: options.dryRun, imageBytes: 123 }
    },
    deleteAutomation: async (id) => {
      calls.push({ type: 'delete', id })
      return { deleted: true, id }
    },
  }
}

const ORIGIN = 'http://localhost:5173'

test('automation API returns the dashboard and requires authentication', async () => {
  const service = createFakeService()
  await withServer(createApp({ requireAuth: authenticated, automationService: service }), async (url) => {
    const response = await fetch(`${url}/api/automation/dashboard`)
    assert.equal(response.status, 200)
    const data = await response.json()
    assert.equal(data.stats.active, 1)
    assert.equal(data.automations[0].id, 'aut_1')

    const context = await fetch(`${url}/api/automation/context`).then((entry) => entry.json())
    assert.ok(context.timezone)
    assert.equal(context.prepareLeadMinutes, 5)
  })

  await withServer(
    createApp({
      requireAuth: (_req, res) => res.status(401).json({ error: 'Connect an account.', code: 'AUTH_REQUIRED' }),
      automationService: createFakeService(),
    }),
    async (url) => {
      const response = await fetch(`${url}/api/automation/dashboard`)
      assert.equal(response.status, 401)
      assert.equal((await response.json()).code, 'AUTH_REQUIRED')
    },
  )
})

test('published poster thumbnails require authentication and return JPEG responses', async () => {
  await withServer(
    createApp({ requireAuth: authenticated, automationService: createFakeService() }),
    async (url) => {
      const response = await fetch(`${url}/api/automation/posters/job-1`)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/jpeg')
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      assert.equal(await response.text(), 'poster:job-1')
    },
  )

  await withServer(
    createApp({
      requireAuth: (_req, res) => res.status(401).json({ code: 'AUTH_REQUIRED' }),
      automationService: createFakeService(),
    }),
    async (url) => {
      const response = await fetch(`${url}/api/automation/posters/job-1`)
      assert.equal(response.status, 401)
    },
  )
})

test('automation API creates through the authenticated account and guards mutations by origin', async () => {
  const service = createFakeService()
  await withServer(createApp({ requireAuth: authenticated, automationService: service }), async (url) => {
    const createBody = {
      name: 'Ocean series',
      topic: 'Ocean',
      durationDays: 7,
      dailyTimes: ['09:00'],
      timezone: 'UTC',
      startDate: '2026-12-04',
      designMode: 'auto',
      topics: ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'],
    }

    const missingOrigin = await fetch(`${url}/api/automation/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createBody),
    })
    assert.equal(missingOrigin.status, 403)
    assert.equal((await missingOrigin.json()).code, 'ORIGIN_NOT_ALLOWED')

    const created = await fetch(`${url}/api/automation/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify(createBody),
    })
    assert.equal(created.status, 201)
    const createCall = service.calls.find((entry) => entry.type === 'create')
    assert.equal(createCall.options.account.id, 'ig1')
    assert.equal(createCall.options.topics.length, 7)

    const dryRun = await fetch(`${url}/api/automation/automations/aut_created/run-now`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ dryRun: true }),
    })
    assert.equal(dryRun.status, 200)
    assert.equal((await dryRun.json()).dryRun, true)
    assert.equal(service.calls.find((entry) => entry.type === 'runNow').options.dryRun, true)

    const paused = await fetch(`${url}/api/automation/automations/aut_created/pause`, {
      method: 'POST',
      headers: { Origin: ORIGIN },
    })
    assert.equal(paused.status, 200)
    assert.equal(service.calls.filter((entry) => entry.type === 'pause').length, 1)

    const removed = await fetch(`${url}/api/automation/automations/aut_created`, {
      method: 'DELETE',
      headers: { Origin: ORIGIN },
    })
    assert.equal(removed.status, 200)
    assert.equal((await removed.json()).deleted, true)
  })
})
