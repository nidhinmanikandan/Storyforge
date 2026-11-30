import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { generateDesignPlan, generateStoryContent } from './services/gemini.js'

const app = express()

const isDev = process.env.NODE_ENV !== 'production'
function devLog(label, details) {
  if (isDev) console.log(`[api] ${label}`, details)
}

app.use(cors())
app.use(express.json({ limit: '64kb' }))

app.post('/api/generate', async (req, res) => {
  const rawTopic = req.body?.topic
  const topic = typeof rawTopic === 'string' ? rawTopic.trim().replace(/\s+/g, ' ') : ''

  if (!topic) {
    return res.status(400).json({ error: 'Topic is required and must be a non-empty string.' })
  }
  if (topic.length > 120) {
    return res.status(400).json({ error: 'Topic must be 120 characters or fewer.' })
  }

  try {
    const content = await generateStoryContent(topic)
    return res.json(content)
  } catch (error) {
    console.error('Generation failed:', error.message)
    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status < 600
        ? error.status
        : 502
    return res.status(status).json({ error: error.message || 'Failed to generate content.' })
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

  try {
    const plan = await generateDesignPlan(req.body || {});
    devLog('design plan returned', {
      templateId: plan.templateId,
      paletteId: plan.paletteId,
      assetAssignments: plan.assetAssignments?.length || 0,
    });
    return res.json(plan);
  } catch (error) {
    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status < 600
        ? error.status
        : 502;
    console.error('Design request failed:', {
      method: req.method,
      path: req.originalUrl,
      status,
      message: error.message,
    });
    return res.status(status).json({ error: error.message || 'Failed to create a design plan.' });
  }
})

app.use((error, req, res, _next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Invalid JSON body.' })
  }
  console.error('Server error:', error.message)
  return res.status(error.status || 500).json({ error: 'Internal server error.' })
})

const port = Number(process.env.PORT) || 5000
const server = app.listen(port)

server.on('listening', () => {
  console.log(`StoryStudio backend running on http://localhost:${port}`)
})

server.on('error', (error) => {
  if (error?.code === 'EADDRINUSE') {
    console.error(
      `StoryStudio backend cannot start: port ${port} is already in use. ` +
        `Stop the process listening on port ${port} and try again.`,
    )
  } else {
    console.error('StoryStudio backend server error:', error?.message || error)
  }
  process.exitCode = 1
})
