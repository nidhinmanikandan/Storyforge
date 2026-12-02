import cors from 'cors'
import express from 'express'
import {
  generateDesignPlan as defaultGenerateDesignPlan,
  generateStoryContent as defaultGenerateStoryContent,
} from './services/gemini.js'
import { publishInstagramStory as defaultPublishInstagramStory } from './services/instagramPublishing.js'
import { MAX_IMAGE_BYTES, validateStoryJpeg } from './services/storyImage.js'

const isDev = process.env.NODE_ENV !== 'production'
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

export function createApp({
  generateDesignPlan = defaultGenerateDesignPlan,
  generateStoryContent = defaultGenerateStoryContent,
  publishInstagramStory = defaultPublishInstagramStory,
} = {}) {
  const app = express()

  app.use(cors())
  app.use(express.json({ limit: '64kb' }))

  app.get('/api/health', (_req, res) => {
    return res.status(200).json({ status: 'ok', service: 'storystudio-backend' })
  })

  app.post('/api/generate', async (req, res) => {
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

  app.post('/api/design', async (req, res) => {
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
    (req, res, next) => {
      const allowedOrigins = new Set([
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        process.env.STORY_STUDIO_ORIGIN,
      ].filter(Boolean))
      const origin = req.get('origin')

      if (!origin || !allowedOrigins.has(origin)) {
        return res.status(403).json({
          error: 'Instagram publishing is available only from the local StoryStudio app.',
          code: 'PUBLISH_ORIGIN_NOT_ALLOWED',
        })
      }
      if (!['localhost', '127.0.0.1', '::1'].includes(req.hostname)) {
        return res.status(403).json({
          error: 'Instagram publishing is restricted to the local backend.',
          code: 'PUBLISH_HOST_NOT_ALLOWED',
        })
      }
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
        })
        return res.status(200).json({ success: true, mediaId })
      } catch (error) {
        const status =
          Number.isInteger(error?.status) && error.status >= 400 && error.status < 600 ? error.status : 502
        const knownError = typeof error?.code === 'string' && typeof error?.message === 'string'
        return res.status(status).json({
          error: knownError ? error.message : 'Instagram Story publishing failed. Please try again later.',
          code: knownError ? error.code : 'INSTAGRAM_PUBLISH_FAILED',
        })
      }
    },
  )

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
