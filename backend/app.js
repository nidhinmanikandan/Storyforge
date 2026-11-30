import cors from 'cors'
import express from 'express'
import {
  generateDesignPlan as defaultGenerateDesignPlan,
  generateStoryContent as defaultGenerateStoryContent,
} from './services/gemini.js'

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

  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({ error: 'Invalid JSON body.', code: 'INVALID_JSON' })
    }
    console.error('Server error:', error.message)
    return res
      .status(error.status || 500)
      .json({ error: 'Internal server error.', code: error.code || 'INTERNAL_SERVER_ERROR' })
  })

  return app
}
