import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../app.js'
import {
  InstagramApiError,
  publishStoryContainer,
  verifyInstagramAccount,
} from '../services/instagramApi.js'
import { createInstagramPublisher } from '../services/instagramPublishing.js'
import { StoryImageError, validateStoryJpeg } from '../services/storyImage.js'

function makeJpeg(width = 1080, height = 1920) {
  const sof = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x03, 0x01, 0x00, 0x02, 0x00, 0x03, 0x00, 0x11, 0x22,
    0xff, 0xd9,
  ])
  return sof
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

test('JPEG validation requires a correctly sized JPEG and rejects invalid dimensions', () => {
  const jpeg = makeJpeg()
  assert.equal(validateStoryJpeg(jpeg), jpeg)
  assert.throws(() => validateStoryJpeg(makeJpeg(720, 1280)), StoryImageError)
  assert.throws(() => validateStoryJpeg(Buffer.from('not a jpeg')), StoryImageError)
})

test('publish workflow verifies public bytes, publishes once, and always cleans up', async () => {
  const jpeg = makeJpeg()
  const events = []
  const publisher = createInstagramPublisher({
    verifyAccount: async () => {
      events.push('verify')
      return { credentials: { userId: '12345' } }
    },
    createImageHost: async (image) => {
      assert.equal(image, jpeg)
      events.push('host')
      return { path: '/images/opaque.jpg', close: async () => events.push('close-host') }
    },
    createTunnel: async () => {
      events.push('tunnel')
      return {
        url: 'https://test.trycloudflare.com',
        assertRunning: () => events.push('assert-running'),
        close: async () => events.push('close-tunnel'),
      }
    },
    fetchImpl: async (url) => {
      assert.equal(url, 'https://test.trycloudflare.com/images/opaque.jpg')
      return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
    },
    createContainer: async (url) => {
      assert.equal(url, 'https://test.trycloudflare.com/images/opaque.jpg')
      events.push('container')
      return 'container-1'
    },
    waitForContainer: async (id) => {
      assert.equal(id, 'container-1')
      events.push('ready')
    },
    publishContainer: async (id) => {
      assert.equal(id, 'container-1')
      events.push('publish')
      return 'media-1'
    },
  })

  assert.deepEqual(await publisher.publishStory(jpeg), { mediaId: 'media-1' })
  assert.deepEqual(events, [
    'verify',
    'host',
    'tunnel',
    'assert-running',
    'container',
    'ready',
    'assert-running',
    'publish',
    'close-tunnel',
    'close-host',
  ])
})

test('publish workflow allows only one active operation and cleans resources on failure', async () => {
  const jpeg = makeJpeg()
  let releaseVerification
  let hostClosed = false
  const publisher = createInstagramPublisher({
    verifyAccount: () =>
      new Promise((resolve) => {
        releaseVerification = () => resolve({ credentials: {} })
      }),
    createImageHost: async () => ({ path: '/image.jpg', close: async () => (hostClosed = true) }),
    createTunnel: async () => ({
      url: 'https://test.trycloudflare.com',
      assertRunning() {},
      close: async () => {},
    }),
    fetchImpl: async () => new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }),
    createContainer: async () => {
      throw new InstagramApiError('container failed', 'INSTAGRAM_CONTAINER_FAILED')
    },
  })

  const firstPublish = publisher.publishStory(jpeg)
  await assert.rejects(publisher.publishStory(jpeg), { code: 'PUBLISH_IN_PROGRESS', status: 409 })
  releaseVerification()
  await assert.rejects(firstPublish, { code: 'INSTAGRAM_CONTAINER_FAILED' })
  assert.equal(hostClosed, true)
})

test('uncertain media_publish result is not retried', async () => {
  let requests = 0
  await assert.rejects(
    publishStoryContainer('container-1', {
      credentials: { userId: '12345', accessToken: 'secret', version: 'v23.0' },
      fetchImpl: async () => {
        requests += 1
        throw new TypeError('network failure')
      },
    }),
    { code: 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN' },
  )
  assert.equal(requests, 1)
})

test('idempotency reuses confirmed results and blocks another publish after an uncertain result', async () => {
  const jpeg = makeJpeg()
  const key = '123e4567-e89b-42d3-a456-426614174002'
  let successfulPublishes = 0
  const idempotentPublisher = createInstagramPublisher({
    verifyAccount: async () => ({ credentials: {} }),
    createImageHost: async () => ({ path: '/image.jpg', close: async () => {} }),
    createTunnel: async () => ({
      url: 'https://test.trycloudflare.com',
      assertRunning() {},
      close: async () => {},
    }),
    fetchImpl: async () => new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }),
    createContainer: async () => 'container-1',
    waitForContainer: async () => {},
    publishContainer: async () => {
      successfulPublishes += 1
      return 'media-1'
    },
  })

  assert.deepEqual(await idempotentPublisher.publishStory(jpeg, { idempotencyKey: key }), { mediaId: 'media-1' })
  assert.deepEqual(await idempotentPublisher.publishStory(jpeg, { idempotencyKey: key }), { mediaId: 'media-1' })
  assert.equal(successfulPublishes, 1)

  let uncertainPublishes = 0
  const uncertainPublisher = createInstagramPublisher({
    verifyAccount: async () => ({ credentials: {} }),
    createImageHost: async () => ({ path: '/image.jpg', close: async () => {} }),
    createTunnel: async () => ({
      url: 'https://test.trycloudflare.com',
      assertRunning() {},
      close: async () => {},
    }),
    fetchImpl: async () => new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }),
    createContainer: async () => 'container-1',
    waitForContainer: async () => {},
    publishContainer: async () => {
      uncertainPublishes += 1
      throw new InstagramApiError('unknown result', 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN')
    },
  })
  const uncertainKey = '123e4567-e89b-42d3-a456-426614174003'
  await assert.rejects(uncertainPublisher.publishStory(jpeg, { idempotencyKey: uncertainKey }), {
    code: 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN',
  })
  await assert.rejects(
    uncertainPublisher.publishStory(jpeg, { idempotencyKey: '123e4567-e89b-42d3-a456-426614174004' }),
    { code: 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN' },
  )
  assert.equal(uncertainPublishes, 1)
})

test('connection verification uses Facebook Graph API and requires Unified Login system-user permissions', async () => {
  const requests = []
  const result = await verifyInstagramAccount({
    env: {
      INSTAGRAM_USER_ID: '12345',
      INSTAGRAM_ACCESS_TOKEN: 'never-log-this',
      INSTAGRAM_GRAPH_API_VERSION: 'v23.0',
    },
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), options })
      const body = String(url).includes('/me/permissions')
        ? {
            data: [
              { permission: 'instagram_basic', status: 'granted' },
              { permission: 'instagram_content_publish', status: 'granted' },
            ],
          }
        : { id: '12345', username: 'test-account' }
      return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    },
  })

  assert.equal(result.userId, '12345')
  assert.equal(requests.length, 2)
  assert.ok(requests.every(({ url }) => url.startsWith('https://graph.facebook.com/v23.0/')))
  assert.ok(requests.every(({ url }) => !url.includes('never-log-this')))
  assert.ok(requests.every(({ options }) => options.headers.Authorization === 'Bearer never-log-this'))
  assert.ok(requests.every(({ options }) => !options.method || options.method === 'GET'))
  assert.match(requests[0].url, /12345\?fields=id,username$/)
  assert.match(requests[1].url, /\/me\/permissions$/)
})

test('connection verification reports missing system-user permissions using Unified Login scope names', async () => {
  await assert.rejects(
    verifyInstagramAccount({
      env: {
        INSTAGRAM_USER_ID: '12345',
        INSTAGRAM_ACCESS_TOKEN: 'never-log-this',
        INSTAGRAM_GRAPH_API_VERSION: 'v23.0',
      },
      fetchImpl: async (url) =>
        new Response(
          JSON.stringify(
            String(url).includes('/me/permissions')
              ? { data: [{ permission: 'instagram_basic', status: 'granted' }] }
              : { id: '12345', username: 'test-account' },
          ),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    }),
    {
      code: 'INSTAGRAM_PERMISSION_MISSING',
      message:
        'The system-user token is missing required Instagram API permissions: instagram_content_publish. Grant these permissions to the system user in Meta Business Settings.',
    },
  )
})

test('publish endpoint rejects remote origins and accepts only valid local JPEGs', async () => {
  let publishCalls = 0
  const app = createApp({
    publishInstagramStory: async () => {
      publishCalls += 1
      return { mediaId: 'media-1' }
    },
  })

  await withServer(app, async (url) => {
    const denied = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: { Origin: 'https://attacker.example', 'Content-Type': 'image/jpeg' },
      body: makeJpeg(),
    })
    assert.equal(denied.status, 403)
    assert.equal(publishCalls, 0)

    const invalid = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'image/jpeg',
        'Idempotency-Key': '123e4567-e89b-42d3-a456-426614174000',
      },
      body: makeJpeg(720, 1280),
    })
    assert.equal(invalid.status, 400)
    assert.equal(publishCalls, 0)

    const success = await fetch(`${url}/api/instagram/publish-story`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'image/jpeg',
        'Idempotency-Key': '123e4567-e89b-42d3-a456-426614174001',
      },
      body: makeJpeg(),
    })
    assert.equal(success.status, 200)
    assert.deepEqual(await success.json(), { success: true, mediaId: 'media-1' })
    assert.equal(publishCalls, 1)
  })
})
