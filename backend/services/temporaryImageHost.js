import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateStoryJpeg } from './storyImage.js'

function logImageHost(stage, fields = {}) {
  console.info(`[instagram-publish] ${JSON.stringify({ stage: `local_image_${stage}`, ...fields })}`)
}

function verificationError(message, cause) {
  const error = new Error(message, { cause })
  error.code = 'IMAGE_SERVER_LOCAL_VERIFY_FAILED'
  return error
}

export async function startTemporaryImageHost(image, { port = 5001, logger = logImageHost } = {}) {
  validateStoryJpeg(image)
  const directory = await mkdtemp(join(tmpdir(), 'storyforge-story-'))
  const filename = `${randomBytes(32).toString('hex')}.jpg`
  const imagePath = join(directory, filename)
  const registeredImages = new Map([[filename, imagePath]])
  let expiryTimer
  let closePromise

  try {
    await writeFile(imagePath, image, { flag: 'wx', mode: 0o600 })
    const server = createServer((request, response) => {
      if (request.method !== 'GET' || typeof request.url !== 'string') {
        response.writeHead(404).end()
        return
      }

      const match = /^\/images\/([a-f0-9]{64}\.jpg)$/.exec(request.url)
      const registeredPath = match && registeredImages.get(match[1])
      if (!registeredPath) {
        response.writeHead(404).end()
        return
      }

      response.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': image.length,
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      })
      createReadStream(registeredPath).pipe(response)
    })

    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject)
        resolve()
      })
    })

    const close = async () => {
      if (closePromise) return closePromise
      closePromise = (async () => {
        clearTimeout(expiryTimer)
        registeredImages.clear()
        server.closeAllConnections?.()
        await new Promise((resolve) => {
          if (!server.listening) return resolve()
          server.close(() => resolve())
        })
        await rm(directory, { recursive: true, force: true })
      })()
      return closePromise
    }

    const actualPort = server.address().port
    try {
      const response = await fetch(`http://127.0.0.1:${actualPort}/images/${filename}`, {
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      })
      const contentType = response.headers.get('content-type')
      if (response.status !== 200 || contentType?.split(';')[0].trim().toLowerCase() !== 'image/jpeg') {
        logger('verification_failed', { status: response.status, contentType })
        throw verificationError('The temporary image server did not return the expected JPEG response.')
      }

      const servedImage = Buffer.from(await response.arrayBuffer())
      try {
        validateStoryJpeg(servedImage)
      } catch (error) {
        logger('verification_failed', {
          status: response.status,
          contentType,
          expectedBytes: image.length,
          receivedBytes: servedImage.length,
        })
        throw verificationError('The temporary image server returned invalid JPEG bytes.', error)
      }
      if (!servedImage.equals(image)) {
        logger('verification_failed', {
          status: response.status,
          contentType,
          expectedBytes: image.length,
          receivedBytes: servedImage.length,
        })
        throw verificationError('The temporary image server returned bytes different from the exported JPEG.')
      }
      logger('verified', { port: actualPort, status: response.status, contentType, imageBytes: servedImage.length })
    } catch (error) {
      await close()
      if (error?.code === 'IMAGE_SERVER_LOCAL_VERIFY_FAILED') throw error
      logger('verification_failed', {
        port: actualPort,
        errorCode: /^[A-Z0-9_]+$/.test(error?.cause?.code || error?.code || '')
          ? error.cause?.code || error.code
          : error?.name || 'REQUEST_FAILED',
      })
      throw verificationError('The temporary image server could not be verified locally.', error)
    }

    expiryTimer = setTimeout(() => {
      void close().catch((error) => console.error('Temporary Instagram image cleanup failed:', error.message))
    }, 10 * 60 * 1000)
    expiryTimer.unref()

    return {
      path: `/images/${filename}`,
      port: actualPort,
      close,
    }
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
}
