import { createHash } from 'node:crypto'
import {
  createStoryContainer,
  publishStoryContainer,
  verifyInstagramAccount,
  waitForStoryContainer,
} from './instagramApi.js'
import { startCloudflareTunnel } from './cloudflareTunnel.js'
import { startTemporaryImageHost } from './temporaryImageHost.js'
import { validateStoryJpeg } from './storyImage.js'

const activeCleanups = new Set()
const PUBLIC_IMAGE_TIMEOUT_MS = 60000
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

export class PublishingError extends Error {
  constructor(message, code = 'INSTAGRAM_PUBLISH_FAILED', status = 502, options = {}) {
    super(message, options)
    this.name = 'PublishingError'
    this.code = code
    this.status = status
  }
}

async function waitForPublicImage(
  url,
  expectedImage,
  { fetchImpl = fetch, timeoutMs = PUBLIC_IMAGE_TIMEOUT_MS, isCancelled = () => false } = {},
) {
  const deadline = Date.now() + timeoutMs
  let lastError
  while (Date.now() < deadline) {
    if (isCancelled()) {
      throw new PublishingError('Story publishing was stopped because the backend is shutting down.', 'PUBLISHING_SHUTDOWN', 503)
    }
    const controller = new AbortController()
    const requestTimer = setTimeout(() => controller.abort(), 8000)
    try {
      const response = await fetchImpl(url, { signal: controller.signal, cache: 'no-store' })
      if (response.ok && response.headers.get('content-type')?.split(';')[0] === 'image/jpeg') {
        const contentLength = response.headers.get('content-length')
        if (contentLength && Number(contentLength) !== expectedImage.length) {
          throw new Error('The public image did not match the exported JPEG.')
        }
        const publishedImage = Buffer.from(await response.arrayBuffer())
        if (publishedImage.equals(expectedImage)) return
      }
      lastError = new Error('The public image host is not ready.')
    } catch (error) {
      lastError = error
    } finally {
      clearTimeout(requestTimer)
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new PublishingError(
    'The temporary image host could not be verified by Instagram. Check the Cloudflare connection and try again.',
    'IMAGE_HOST_UNAVAILABLE',
    504,
    { cause: lastError },
  )
}

export function createInstagramPublisher({
  verifyAccount = verifyInstagramAccount,
  createContainer = createStoryContainer,
  waitForContainer = waitForStoryContainer,
  publishContainer = publishStoryContainer,
  createImageHost = startTemporaryImageHost,
  createTunnel = startCloudflareTunnel,
  fetchImpl = fetch,
} = {}) {
  let publishing = false
  let shuttingDown = false
  let activeCleanup = null
  let activeOperation = null
  let uncertainPublishError = null
  const requestsByKey = new Map()

  async function runPublishStory(image) {
    if (shuttingDown) {
      throw new PublishingError('The backend is shutting down. Start it again before publishing.', 'PUBLISHING_SHUTDOWN', 503)
    }
    if (publishing) {
      throw new PublishingError('An Instagram Story is already being published. Wait for it to finish.', 'PUBLISH_IN_PROGRESS', 409)
    }
    validateStoryJpeg(image)
    publishing = true
    let imageHost
    let tunnel
    let tunnelStartupController
    let cleanupPromise = Promise.resolve()
    let operationFinished
    activeOperation = new Promise((resolve) => {
      operationFinished = resolve
    })

    const cleanup = async () => {
      if (tunnelStartupController && !tunnel) tunnelStartupController.abort()
      const tunnelToClose = tunnel
      const imageHostToClose = imageHost
      tunnel = null
      imageHost = null
      if (!tunnelToClose && !imageHostToClose) return cleanupPromise

      cleanupPromise = cleanupPromise.then(async () => {
        const errors = []
        if (tunnelToClose) {
          try {
            await tunnelToClose.close()
          } catch (error) {
            errors.push(error)
          }
        }
        if (imageHostToClose) {
          try {
            await imageHostToClose.close()
          } catch (error) {
            errors.push(error)
          }
        }
        if (errors.length) {
          console.error('Instagram publishing cleanup failed:', errors.map((error) => error.message).join('; '))
        }
      })
      return cleanupPromise
    }

    const ensureActive = () => {
      if (shuttingDown) {
        throw new PublishingError(
          'Story publishing was stopped because the backend is shutting down.',
          'PUBLISHING_SHUTDOWN',
          503,
        )
      }
    }

    activeCleanup = cleanup
    activeCleanups.add(cleanup)
    try {
      const { credentials } = await verifyAccount()
      ensureActive()
      imageHost = await createImageHost(image)
      ensureActive()
      tunnelStartupController = new AbortController()
      tunnel = await createTunnel({ signal: tunnelStartupController.signal })
      tunnelStartupController = null
      ensureActive()
      const publicUrl = new URL(imageHost.path, `${tunnel.url}/`).href
      await waitForPublicImage(publicUrl, image, { fetchImpl, isCancelled: () => shuttingDown })
      ensureActive()
      tunnel.assertRunning()

      const containerId = await createContainer(publicUrl, { credentials })
      ensureActive()
      await waitForContainer(containerId, { credentials })
      ensureActive()
      tunnel.assertRunning()
      const mediaId = await publishContainer(containerId, { credentials })
      return { mediaId }
    } catch (error) {
      if (shuttingDown) {
        throw new PublishingError(
          'Story publishing was stopped because the backend is shutting down.',
          'PUBLISHING_SHUTDOWN',
          503,
          { cause: error },
        )
      }
      if (error instanceof PublishingError || (Number.isInteger(error?.status) && error?.code)) {
        throw error
      }
      if (error?.code === 'EADDRINUSE') {
        throw new PublishingError(
          'The temporary image server could not start because port 5001 is already in use.',
          'IMAGE_SERVER_UNAVAILABLE',
          503,
          { cause: error },
        )
      }
      if (error?.message === 'Could not start cloudflared. Confirm it is installed and available on PATH.') {
        throw new PublishingError(error.message, 'CLOUDFLARED_UNAVAILABLE', 503, { cause: error })
      }
      if (error?.message === 'Cloudflare Tunnel did not start in time.') {
        throw new PublishingError(error.message, 'CLOUDFLARE_START_TIMEOUT', 504, { cause: error })
      }
      if (error?.message === 'Cloudflare Tunnel stopped before publishing completed.') {
        throw new PublishingError(error.message, 'CLOUDFLARE_TUNNEL_STOPPED', 502, { cause: error })
      }
      throw new PublishingError(
        'Instagram Story publishing failed. Check the account configuration and try again.',
        'INSTAGRAM_PUBLISH_FAILED',
        502,
        { cause: error },
      )
    } finally {
      await cleanup()
      activeCleanups.delete(cleanup)
      activeCleanup = null
      publishing = false
      activeOperation = null
      operationFinished()
    }
  }

  async function publishStory(image, { idempotencyKey } = {}) {
    validateStoryJpeg(image)
    if (idempotencyKey !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      throw new PublishingError('The publish request key is invalid.', 'INVALID_PUBLISH_REQUEST_KEY', 400)
    }

    const now = Date.now()
    for (const [key, entry] of requestsByKey) {
      if (entry.expiresAt <= now) requestsByKey.delete(key)
    }

    const imageDigest = createHash('sha256').update(image).digest('hex')
    if (idempotencyKey) {
      const existing = requestsByKey.get(idempotencyKey)
      if (existing) {
        if (existing.imageDigest !== imageDigest) {
          throw new PublishingError(
            'This publish request key was already used for a different image.',
            'PUBLISH_REQUEST_KEY_REUSED',
            409,
          )
        }
        if (existing.promise) return existing.promise
        if (existing.error) throw existing.error
        return existing.result
      }
    }

    if (uncertainPublishError) {
      throw uncertainPublishError
    }
    if (idempotencyKey && requestsByKey.size >= 128) {
      throw new PublishingError(
        'The temporary publish-request safety limit has been reached. Wait before publishing again.',
        'PUBLISH_REQUEST_LIMIT',
        429,
      )
    }

    const entry = {
      imageDigest,
      expiresAt: now + IDEMPOTENCY_TTL_MS,
      promise: null,
      result: null,
      error: null,
    }
    if (idempotencyKey) requestsByKey.set(idempotencyKey, entry)
    const operation = runPublishStory(image)
    if (idempotencyKey) entry.promise = operation

    try {
      const result = await operation
      entry.promise = null
      entry.result = result
      return result
    } catch (error) {
      entry.promise = null
      if (error?.code === 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN') {
        uncertainPublishError = error
        entry.error = error
      } else if (idempotencyKey) {
        requestsByKey.delete(idempotencyKey)
      }
      throw error
    }
  }

  return {
    publishStory,
    async shutdown() {
      shuttingDown = true
      if (activeCleanup) await activeCleanup()
      if (activeOperation) await activeOperation
    },
  }
}

const defaultPublisher = createInstagramPublisher()
export const publishInstagramStory = defaultPublisher.publishStory

export async function shutdownInstagramPublishing() {
  await Promise.all([defaultPublisher.shutdown(), ...[...activeCleanups].map((cleanup) => cleanup())])
}
