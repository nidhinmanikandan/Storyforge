import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { getContentRole } from '../../src/data/contentRoles.js'
import { SAFE } from '../../src/designEngine/designTokens.js'
import { createAutomationService } from '../services/automation/service.js'
import { createStoryPipeline } from '../services/automation/pipeline.js'
import { renderDesignToJpeg, shutdownAutomationRenderer } from '../services/automation/render.js'

const TOPICS = [
  'Solar flare prediction',
  'Coral reef restoration',
  'Ancient Roman aqueducts',
  'Quantum sensor imaging',
  'Urban rooftop farming',
]
const TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00']

function createPublishingRecorder() {
  const calls = []
  return {
    calls,
    publishStory: async (image, options) => {
      calls.push({ image: Buffer.from(image), options })
      return { mediaId: `mock_${calls.length}` }
    },
  }
}

test('five scheduled topics render distinct content and publish saved posters once', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'storyforge-posters-'))
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const renderedDesigns = []
  const publishing = createPublishingRecorder()
  const templates = [
    'builtin-sage-editorial',
    'builtin-sage-centered',
    'builtin-mint-centered',
    'builtin-navy-editorial',
    'builtin-mono-centered',
  ]
  const pipeline = createStoryPipeline({
    generateContent: async (topic) => ({
      topic,
      category: 'Research',
      title: `Discover ${topic}`,
      description:
        `${topic} reveals how careful observation connects scientific evidence with useful decisions. ` +
        'Researchers compare reliable measurements, explain important patterns, and share practical findings.',
    }),
    generateDesignPlan: async ({ prompt }) => {
      const index = TOPICS.findIndex((topic) => prompt.startsWith(topic))
      return {
        content: null,
        templateId: templates[index],
        paletteId: null,
        assetAssignments: [],
        typography: null,
        reasoningSummary: 'Mocked design plan for an isolated automation integration test.',
      }
    },
    renderDesignToJpeg: async (design) => {
      renderedDesigns.push(structuredClone(design))
      return renderDesignToJpeg(design)
    },
  })
  const service = createAutomationService({
    dataDir,
    now: () => clock.value,
    defaultTimeZone: 'UTC',
    prepareLeadMs: 5 * 60 * 1000,
    generateStoryTopics: async () => TOPICS,
    pipeline,
    publishStory: publishing.publishStory,
    resolveCredentials: () => ({ userId: 'mock-instagram-account', accessToken: 'test-only' }),
    logger: { info() {}, log() {}, error() {} },
  })

  try {
    const created = await service.createAutomation(
      {
        name: 'Poster integration',
        topic: 'Science',
        scheduleMode: 'daily',
        durationDays: 1,
        dailyTimes: TIMES,
        startDate: '2026-12-04',
        timezone: 'UTC',
        designMode: 'auto',
      },
      {
        account: { id: 'mock-instagram-account', username: 'mock' },
        topics: TOPICS,
      },
    )

    for (let index = 0; index < TOPICS.length; index += 1) {
      const scheduledAt = Date.parse(created.jobs[index].scheduledAt)
      clock.value = scheduledAt - 4 * 60 * 1000
      assert.equal((await service.tick()).status, 'ready')
      assert.equal(publishing.calls.length, index)
      clock.value = scheduledAt
      assert.equal((await service.tick()).status, 'published')
    }

    assert.equal(renderedDesigns.length, TOPICS.length)
    assert.equal(publishing.calls.length, TOPICS.length)
    const fingerprints = new Set()
    for (let index = 0; index < TOPICS.length; index += 1) {
      const design = renderedDesigns[index]
      const expectedTopic = TOPICS[index]
      const textByRole = new Map(
        design.layers
          .filter((layer) => layer.type === 'text')
          .map((layer) => [getContentRole(layer), layer.text]),
      )
      for (const layer of design.layers.filter((entry) => {
        const role = getContentRole(entry)
        return entry.type === 'text' && role !== 'static' && role !== 'footer'
      })) {
        assert.ok(layer.x >= SAFE.left - 16)
        assert.ok(layer.y >= SAFE.top - 16)
        assert.ok(layer.x + layer.width <= SAFE.right + 16)
        assert.ok(layer.y + layer.height <= SAFE.bottom + 16)
      }
      assert.equal(design.topic, expectedTopic)
      assert.equal(textByRole.get('topic'), expectedTopic)
      assert.equal(textByRole.get('title'), `Discover ${expectedTopic}`)
      assert.ok(textByRole.get('description').startsWith(expectedTopic))
      assert.equal(publishing.calls[index].options.idempotencyKey, created.jobs[index].id)
      fingerprints.add(createHash('sha256').update(publishing.calls[index].image).digest('hex'))
    }
    assert.equal(fingerprints.size, TOPICS.length, 'each topic must render a different JPEG')

    const dashboard = await service.getDashboard()
    const publishedHistory = dashboard.history.filter((entry) => entry.status === 'published')
    assert.equal(publishedHistory.length, TOPICS.length)
    for (let index = 0; index < publishedHistory.length; index += 1) {
      const entry = publishedHistory.find((item) => item.topic === TOPICS[index])
      assert.ok(entry.posterUrl)
      const savedPoster = await service.getPoster(entry.jobId)
      assert.deepEqual(savedPoster, publishing.calls[index].image)
    }
  } finally {
    await service.shutdown()
    await shutdownAutomationRenderer()
  }
})
