import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { generateDesignPlan, generateStoryContent } from './services/gemini.js'

const app = express()

app.use(cors())
app.use(express.json({ limit: '16kb' }))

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
  try {
    const plan = await generateDesignPlan(req.body || {});
    return res.json(plan);
  } catch (error) {
    console.error('Design planning failed:', error.message);
    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status < 600
        ? error.status
        : 502;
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
app.listen(port, () => {
  console.log(`StoryStudio backend running on http://localhost:${port}`)
})
