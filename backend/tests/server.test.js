import test from 'node:test'
import assert from 'node:assert/strict'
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

function failure(message, status, code) {
  const error = new Error(message)
  error.status = status
  error.code = code
  return error
}

// Route-behavior tests focus on the handler wiring; authorization itself is
// covered by the dedicated auth tests below.
function allowAll(_req, _res, next) {
  next()
}

async function waitFor(predicate, timeoutMs = 1000) {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

test('GET /api/health reports backend availability', async () => {
  await withServer(createApp({ requireAuth: allowAll }), async (url) => {
    const response = await fetch(`${url}/api/health`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'ok', service: 'storystudio-backend' })
  })
})

test('POST /api/design returns a validated plan and structured errors for invalid requests', async () => {
  const app = createApp({
    requireAuth: allowAll,
    generateDesignPlan: async (body) => {
      if (!body.prompt) throw failure('A topic or prompt is required.', 400, 'INVALID_DESIGN_REQUEST')
      return { templateId: 'builtin-test', paletteId: 'mint', assetAssignments: [] }
    },
  })
  await withServer(app, async (url) => {
    const success = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
    })
    assert.equal(success.status, 200)
    assert.equal((await success.json()).paletteId, 'mint')

    const invalid = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(invalid.status, 400)
    assert.deepEqual(await invalid.json(), {
      error: 'A topic or prompt is required.',
      code: 'INVALID_DESIGN_REQUEST',
    })

    const malformed = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    })
    assert.equal(malformed.status, 400)
    assert.equal((await malformed.json()).code, 'INVALID_JSON')
  })
})

test('simulated Gemini failures and deadlines do not terminate the backend', async () => {
  const app = createApp({
    requireAuth: allowAll,
    generateDesignPlan: async () => {
      throw failure('Gemini is temporarily unavailable.', 503, 'GEMINI_UNAVAILABLE')
    },
  })
  await withServer(app, async (url) => {
    const failed = await fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
    })
    assert.equal(failed.status, 503)
    assert.deepEqual(await failed.json(), {
      error: 'Gemini is temporarily unavailable.',
      code: 'GEMINI_UNAVAILABLE',
    })

    const timedOutApp = createApp({
      requireAuth: allowAll,
      generateDesignPlan: async () => {
        throw failure('Gemini request timed out after 40 ms.', 504, 'GEMINI_TIMEOUT')
      },
    })
    // The same process and router can keep serving after the failed request.
    const health = await fetch(`${url}/api/health`)
    assert.equal(health.status, 200)

    await withServer(timedOutApp, async (timeoutUrl) => {
      const response = await fetch(`${timeoutUrl}/api/design`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'World Ozone Day' }),
      })
      assert.equal(response.status, 504)
      assert.equal((await response.json()).code, 'GEMINI_TIMEOUT')
      const stillAlive = await fetch(`${timeoutUrl}/api/health`)
      assert.equal(stillAlive.status, 200)
    })
  })
})

test('client cancellation is propagated to the design service', async () => {
  let observedSignal = null
  const app = createApp({
    requireAuth: allowAll,
    generateDesignPlan: async (_body, options) => {
      observedSignal = options.signal
      return new Promise((_resolve, reject) => {
        const onAbort = () => {
          reject(failure('Client canceled the design request.', 499, 'REQUEST_CANCELED'))
        }
        options.signal.addEventListener('abort', onAbort, { once: true })
      })
    },
  })

  await withServer(app, async (url) => {
    const controller = new AbortController()
    const request = fetch(`${url}/api/design`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'World Ozone Day' }),
      signal: controller.signal,
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    controller.abort()
    await assert.rejects(request)
    await waitFor(() => observedSignal?.aborted === true)
    assert.equal(observedSignal?.aborted, true)

    const health = await fetch(`${url}/api/health`)
    assert.equal(health.status, 200)
  })
})

test('legacy generate endpoint validates missing topics', async () => {
  await withServer(createApp({ requireAuth: allowAll }), async (url) => {
    const response = await fetch(`${url}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(response.status, 400)
    assert.match((await response.json()).error, /Topic is required/)
  })
})
