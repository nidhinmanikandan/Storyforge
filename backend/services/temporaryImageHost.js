import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateStoryJpeg } from './storyImage.js'

export async function startTemporaryImageHost(image) {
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
      server.listen(5001, '127.0.0.1', () => {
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

    expiryTimer = setTimeout(() => {
      void close().catch((error) => console.error('Temporary Instagram image cleanup failed:', error.message))
    }, 10 * 60 * 1000)
    expiryTimer.unref()

    return {
      path: `/images/${filename}`,
      close,
    }
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
}
