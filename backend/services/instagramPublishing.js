import { createHash } from 'node:crypto'
import { lookup as dnsLookup } from 'node:dns'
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
const PUBLIC_IMAGE_TIMEOUT_MS = 120000
const PUBLIC_IMAGE_REQUEST_TIMEOUT_MS = 5000
const PUBLIC_IMAGE_RETRY_DELAY_MS = 1000
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

function logPublishingStage(stage, fields = {}) {
  console.info(`[instagram-publish] ${JSON.stringify({ stage, ...fields })}`)
}

function safeErrorCode(error) {
  const code = error?.cause?.code || error?.code
  return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? code : error?.name || 'REQUEST_FAILED'
}

function lookupHostname(hostname, lookupImpl, timeoutMs) {
  return new Promise((resolve, reject) => {
    let completed = false
    const timer = setTimeout(() => {
      completed = true
      const error = new Error('Public hostname DNS lookup timed out.')
      error.code = 'DNS_LOOKUP_TIMEOUT'
      reject(error)
    }, timeoutMs)

    try {
      lookupImpl(hostname, { all: true, order: 'ipv4first' }, (error, addresses) => {
        if (completed) return
        completed = true
        clearTimeout(timer)
        if (error) return reject(error)
        if (!Array.isArray(addresses) || addresses.length === 0) {
          const noAddressError = new Error('Public hostname returned no IP addresses.')
          noAddressError.code = 'DNS_NO_ADDRESSES'
          return reject(noAddressError)
        }
        return resolve(addresses)
      })
    } catch (error) {
      if (completed) return
      completed = true
      clearTimeout(timer)
      reject(error)
    }
  })
}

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
  {
    fetchImpl = fetch,
    timeoutMs = PUBLIC_IMAGE_TIMEOUT_MS,
    requestTimeoutMs = PUBLIC_IMAGE_REQUEST_TIMEOUT_MS,
    retryDelayMs = PUBLIC_IMAGE_RETRY_DELAY_MS,
    lookupImpl = dnsLookup,
    isCancelled = () => false,
    assertTunnelRunning = () => {},
    logger = logPublishingStage,
  } = {},
) {
  const deadline = Date.now() + timeoutMs
  const startedAt = Date.now()
  const hostname = new URL(url).hostname
  let lastProbe = { kind: 'not_yet_probed' }
  let lastLoggedProbe = ''
  let lastLoggedDns = ''
  let attempt = 0
  const logProbe = () => {
    const probeSignature = JSON.stringify(lastProbe)
    if (probeSignature !== lastLoggedProbe) {
      logger('public_image_probe', { attempt, ...lastProbe })
      lastLoggedProbe = probeSignature
    }
  }

  const waitBeforeRetry = async () => {
    const remaining = deadline - Date.now()
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(retryDelayMs, remaining)))
  }

  while (Date.now() < deadline) {
    if (isCancelled()) {
      throw new PublishingError('Story publishing was stopped because the backend is shutting down.', 'PUBLISHING_SHUTDOWN', 503)
    }
    assertTunnelRunning()
    attempt += 1
    let addresses
    try {
      addresses = await lookupHostname(
        hostname,
        lookupImpl,
        Math.max(1, Math.min(requestTimeoutMs, deadline - Date.now())),
      )
    } catch (error) {
      lastProbe = { kind: 'dns_error', hostname, errorCode: safeErrorCode(error) }
      logProbe()
      await waitBeforeRetry()
      continue
    }

    const addressFamilies = [...new Set(addresses.map(({ family }) => family))]
    const dnsSignature = JSON.stringify({ hostname, addressFamilies })
    if (dnsSignature !== lastLoggedDns) {
      logger('public_image_dns_resolved', { hostname, addressFamilies })
      lastLoggedDns = dnsSignature
    }

    const controller = new AbortController()
    const requestTimer = setTimeout(
      () => controller.abort(),
      Math.max(1, Math.min(requestTimeoutMs, deadline - Date.now())),
    )
    try {
      const response = await fetchImpl(url, { signal: controller.signal, cache: 'no-store' })
      const contentType = response.headers.get('content-type')?.slice(0, 100) || null
      if (response.status !== 200) {
        lastProbe = { kind: 'http_response', hostname, status: response.status, contentType }
      } else if (contentType?.split(';')[0].trim().toLowerCase() !== 'image/jpeg') {
        lastProbe = { kind: 'wrong_content_type', hostname, status: response.status, contentType }
      } else {
        const contentLength = Number(response.headers.get('content-length'))
        if (Number.isFinite(contentLength) && contentLength > 0 && contentLength !== expectedImage.length) {
          lastProbe = {
            kind: 'byte_length_mismatch',
            hostname,
            status: response.status,
            contentType,
            expectedBytes: expectedImage.length,
            receivedBytes: contentLength,
          }
        } else {
          const publishedImage = Buffer.from(await response.arrayBuffer())
          if (publishedImage.equals(expectedImage)) {
            logger('public_image_verified', {
              status: response.status,
              contentType,
              imageBytes: publishedImage.length,
              attempts: attempt,
              elapsedMs: Date.now() - startedAt,
            })
            return
          }
          lastProbe = {
            kind: 'jpeg_bytes_mismatch',
            hostname,
            status: response.status,
            contentType,
            expectedBytes: expectedImage.length,
            receivedBytes: publishedImage.length,
          }
        }
      }
    } catch (error) {
      lastProbe = { kind: 'public_fetch_error', hostname, errorCode: safeErrorCode(error) }
    } finally {
      clearTimeout(requestTimer)
    }

    logProbe()
    await waitBeforeRetry()
  }

  logger('public_image_verification_failed', {
    attempts: attempt,
    elapsedMs: Date.now() - startedAt,
    ...lastProbe,
  })
  let description = 'no successful HTTP response'
  if (lastProbe.kind === 'http_response') {
    description = `last response was HTTP ${lastProbe.status}${lastProbe.contentType ? ` (${lastProbe.contentType})` : ''}`
  } else if (lastProbe.kind === 'wrong_content_type') {
    description = `last response was HTTP ${lastProbe.status} with content-type ${lastProbe.contentType || 'missing'}`
  } else if (lastProbe.kind === 'network_error') {
    description = `last network error was ${lastProbe.errorCode}`
  } else if (lastProbe.kind === 'dns_error') {
    description = `DNS lookup for ${lastProbe.hostname} failed with ${lastProbe.errorCode}`
  } else if (lastProbe.kind === 'public_fetch_error') {
    description = `request to ${lastProbe.hostname} failed with ${lastProbe.errorCode}`
  } else if (lastProbe.kind === 'byte_length_mismatch' || lastProbe.kind === 'jpeg_bytes_mismatch') {
    description = `last response was HTTP ${lastProbe.status}, image/jpeg, with ${lastProbe.receivedBytes} bytes instead of ${lastProbe.expectedBytes}`
  }
  throw new PublishingError(
    `The public Story image could not be verified before timeout; ${description}. Check the Cloudflare connection and try again.`,
    'IMAGE_HOST_UNAVAILABLE',
    504,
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
  dnsLookupImpl = dnsLookup,
  publicImageTimeoutMs = PUBLIC_IMAGE_TIMEOUT_MS,
  publicImageRequestTimeoutMs = PUBLIC_IMAGE_REQUEST_TIMEOUT_MS,
  publicImageRetryDelayMs = PUBLIC_IMAGE_RETRY_DELAY_MS,
  logger = logPublishingStage,
} = {}) {
  let publishing = false
  let shuttingDown = false
  let activeCleanup = null
  let activeOperation = null
  const uncertainPublishErrors = new Map()
  const requestsByKey = new Map()

  async function runPublishStory(image, credentials) {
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
    let stage = 'account_verification'
    try {
      await verifyAccount({ credentials })
      logger('account_verified')
      stage = 'temporary_image_server_start'
      ensureActive()
      imageHost = await createImageHost(image, { logger })
      logger('temporary_image_server_ready', {
        port: imageHost.port || 5001,
        imageBytes: image.length,
        locallyVerified: true,
      })
      stage = 'cloudflare_tunnel_startup'
      ensureActive()
      tunnelStartupController = new AbortController()
      tunnel = await createTunnel({ signal: tunnelStartupController.signal, logger })
      tunnelStartupController = null
      ensureActive()
      logger('tunnel_ready')
      stage = 'public_image_verification'
      const publicImageUrl = new URL(imageHost.path, `${tunnel.url}/`)
      const publicUrl = publicImageUrl.href
      const urlDetails = { hostname: publicImageUrl.hostname }
      if (process.env.NODE_ENV !== 'production') {
        urlDetails.tunnelUrl = tunnel.url
        urlDetails.localImageUrl = `http://127.0.0.1:${imageHost.port || 5001}${imageHost.path}`
        urlDetails.publicImageUrl = publicUrl
      }
      logger('public_image_url_constructed', urlDetails)
      await waitForPublicImage(publicUrl, image, {
        fetchImpl,
        timeoutMs: publicImageTimeoutMs,
        requestTimeoutMs: publicImageRequestTimeoutMs,
        retryDelayMs: publicImageRetryDelayMs,
        lookupImpl: dnsLookupImpl,
        isCancelled: () => shuttingDown,
        assertTunnelRunning: () => tunnel.assertRunning(),
        logger,
      })
      ensureActive()

      stage = 'media_container_creation'
      const containerId = await createContainer(publicUrl, { credentials })
      logger('media_container_created')
      ensureActive()
      stage = 'container_processing'
      await waitForContainer(containerId, { credentials })
      ensureActive()
      tunnel.assertRunning()
      stage = 'media_publish'
      const mediaId = await publishContainer(containerId, { credentials })
      logger('publish_confirmed')
      return { mediaId }
    } catch (error) {
      logger('stage_failed', { failedAtStage: stage, errorCode: safeErrorCode(error) })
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
      if (error?.code === 'CLOUDFLARED_SPAWN_FAILED') {
        throw new PublishingError(error.message, 'CLOUDFLARED_UNAVAILABLE', 503, { cause: error })
      }
      if (error?.code === 'IMAGE_SERVER_LOCAL_VERIFY_FAILED') {
        throw new PublishingError(
          'The temporary image server could not serve the exported JPEG locally.',
          'IMAGE_SERVER_LOCAL_VERIFY_FAILED',
          503,
          { cause: error },
        )
      }
      if (error?.code === 'CLOUDFLARE_START_TIMEOUT') {
        throw new PublishingError(error.message, 'CLOUDFLARE_START_TIMEOUT', 504, { cause: error })
      }
      if (
        error?.code === 'CLOUDFLARE_TUNNEL_STOPPED' ||
        error?.code === 'CLOUDFLARE_EXITED_EARLY' ||
        error?.code === 'CLOUDFLARE_START_CANCELLED'
      ) {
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

  async function publishStory(image, { idempotencyKey, credentials } = {}) {
    validateStoryJpeg(image)
    if (idempotencyKey !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      throw new PublishingError('The publish request key is invalid.', 'INVALID_PUBLISH_REQUEST_KEY', 400)
    }

    // Idempotency is scoped to the connected account. The same exported story
    // may intentionally be published to a different account after a switch.
    const accountScope = String(credentials?.userId || '').trim() || 'unscoped'
    const requestKey = idempotencyKey ? `${accountScope}:${idempotencyKey}` : null

    const now = Date.now()
    for (const [key, entry] of requestsByKey) {
      if (entry.expiresAt <= now) requestsByKey.delete(key)
    }

    const imageDigest = createHash('sha256').update(image).digest('hex')
    if (requestKey) {
      const existing = requestsByKey.get(requestKey)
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

    if (uncertainPublishErrors.has(accountScope)) {
      throw uncertainPublishErrors.get(accountScope)
    }
    if (requestKey && requestsByKey.size >= 128) {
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
    if (requestKey) requestsByKey.set(requestKey, entry)
    const operation = runPublishStory(image, credentials)
    if (requestKey) entry.promise = operation

    try {
      const result = await operation
      entry.promise = null
      entry.result = result
      return result
    } catch (error) {
      entry.promise = null
      if (error?.code === 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN') {
        uncertainPublishErrors.set(accountScope, error)
        entry.error = error
      } else if (requestKey) {
        requestsByKey.delete(requestKey)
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
