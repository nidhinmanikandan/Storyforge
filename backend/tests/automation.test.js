import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  createAutomationStorage,
} from '../services/automation/jsonStore.js'
import {
  buildScheduleSlots,
  zonedDateTimeToUtc,
} from '../services/automation/time.js'
import {
  planDistinctTopics,
  validateTopicPlan,
} from '../services/automation/topics.js'
import { createAutomationService } from '../services/automation/service.js'

const STORY_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0x80, 0x04, 0x38, 0x03, 0x01, 0x11, 0x00,
  0x02, 0x11, 0x00, 0x03, 0x11, 0x00, 0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x11,
  0x03, 0x11, 0x00, 0x3f, 0x00, 0x00, 0xff, 0xd9,
])

async function tempDir(label) {
  return fsp.mkdtemp(path.join(os.tmpdir(), `storyforge-${label}-`))
}

function uniqueTopicFactory() {
  let counter = 0
  return async ({ count }) => {
    const topics = []
    for (let index = 0; index < count; index += 1) {
      counter += 1
      // Different unique token per topic keeps local similarity checks happy.
      topics.push(`topicword${counter} separate angle`)
    }
    return topics
  }
}

function fakePipeline(calls, { failFirst = false } = {}) {
  let attempts = 0
  return async ({ topic }) => {
    attempts += 1
    if (failFirst && attempts === 1) {
      const error = new Error('Simulated generation failure.')
      error.code = 'SIMULATED_GENERATION_FAILURE'
      throw error
    }
    calls.push(topic)
    return {
      content: { topic, category: 'Test', title: `Title ${topic}`, description: 'Description.' },
      design: { layers: [{ id: 'layer' }] },
      summary: { templateId: 'builtin-test' },
      warnings: [],
      image: STORY_JPEG,
      imageBytes: STORY_JPEG.length,
      templateId: 'builtin-test',
    }
  }
}

function createPublishRecorder() {
  const calls = []
  const publish = async (image, options) => {
    calls.push({ image, options })
    return { mediaId: `media_${calls.length}` }
  }
  return { calls, publish }
}

function createService({
  dataDir,
  clock,
  pipeline,
  publishStory,
  generateStoryTopics = uniqueTopicFactory(),
  failFirst = false,
}) {
  return createAutomationService({
    dataDir,
    now: () => clock.value,
    defaultTimeZone: 'UTC',
    prepareLeadMs: 5 * 60 * 1000,
    graceMs: 10 * 60 * 1000,
    maxAttempts: 3,
    generateStoryTopics,
    pipeline: pipeline || fakePipeline([], { failFirst }),
    publishStory,
    resolveCredentials: () => ({ userId: 'ig1', accessToken: 'runtime-token', version: 'v23.0' }),
    logger: { info() {}, log() {}, error() {} },
  })
}

const ACCOUNT = { id: 'ig1', username: 'test-account' }
const CONFIG = {
  name: 'Ocean series',
  topic: 'Ocean',
  durationDays: 7,
  dailyTimes: ['09:00'],
  timezone: 'UTC',
  startDate: '2026-12-04',
  designMode: 'auto',
  templateId: null,
}

test('storage initializes every JSON file and serializes concurrent mutations', async () => {
  const dataDir = await tempDir('storage')
  const storage = createAutomationStorage({ dataDir })
  await storage.init()

  await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      storage.mutate((draft) => {
        draft.automations.push({ id: `automation-${index}` })
        draft.history.push({ id: `history-${index}` })
      }),
    ),
  )

  const data = await storage.read()
  assert.equal(data.automations.length, 6)
  assert.equal(data.history.length, 6)
  for (const file of ['automations.json', 'scheduled-jobs.json', 'publishing-history.json']) {
    const stat = await fsp.stat(path.join(dataDir, file))
    assert.ok(stat.isFile())
  }
})

test('timezone conversion and schedule slots respect DST and ordering', () => {
  assert.equal(
    zonedDateTimeToUtc('2026-01-15', '09:00', 'America/New_York').toISOString(),
    '2026-01-15T14:00:00.000Z',
  )
  assert.equal(
    zonedDateTimeToUtc('2026-07-15', '09:00', 'America/New_York').toISOString(),
    '2026-07-15T13:00:00.000Z',
  )

  const slots = buildScheduleSlots({
    startDate: '2026-12-04',
    durationDays: 2,
    dailyTimes: ['10:00', '09:00'],
    timeZone: 'UTC',
  })
  assert.equal(slots.length, 4)
  assert.deepEqual(
    slots.map((slot) => slot.scheduledAt),
    [
      '2026-12-04T09:00:00.000Z',
      '2026-12-04T10:00:00.000Z',
      '2026-12-05T09:00:00.000Z',
      '2026-12-05T10:00:00.000Z',
    ],
  )
})

test('topic planning rejects incomplete, duplicate and similar plans', async () => {
  const topics = await planDistinctTopics({
    topic: 'Ocean',
    count: 3,
    generateTopics: uniqueTopicFactory(),
  })
  assert.equal(topics.length, 3)
  assert.equal(new Set(topics).size, 3)

  assert.throws(
    () => validateTopicPlan(['Ocean plastic pollution facts', 'Ocean plastic pollution facts'], 2),
    /duplicates|closely repeats/i,
  )
  assert.throws(
    () =>
      validateTopicPlan(
        ['Ocean plastic pollution facts', 'Plastic ocean pollution facts'],
        2,
      ),
    /duplicates|closely repeats/i,
  )

  await assert.rejects(
    planDistinctTopics({
      topic: 'Ocean',
      count: 2,
      generateTopics: async () => ['Repeated topic phrase', 'Repeated topic phrase'],
    }),
    (error) => error.code === 'TOPIC_PLAN_INCOMPLETE',
  )
})

test('creating an automation persists the plan, jobs, account and no secrets', async () => {
  const dataDir = await tempDir('create')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({
    dataDir,
    clock,
    publishStory: recorder.publish,
  })

  const created = await service.createAutomation(CONFIG, { account: ACCOUNT })
  assert.equal(created.automation.totalStories, 7)
  assert.equal(created.automation.status, 'active')
  assert.equal(created.jobs.length, 7)
  assert.equal(created.topics.length, 7)
  assert.equal(new Set(created.topics).size, 7)

  const dashboard = await service.getDashboard()
  assert.equal(dashboard.automations.length, 1)
  assert.equal(dashboard.stats.active, 1)
  assert.equal(dashboard.stats.scheduled, 7)

  const automationsFile = await fsp.readFile(path.join(dataDir, 'automations.json'), 'utf8')
  const jobsFile = await fsp.readFile(path.join(dataDir, 'scheduled-jobs.json'), 'utf8')
  const historyFile = await fsp.readFile(path.join(dataDir, 'publishing-history.json'), 'utf8')
  for (const contents of [automationsFile, jobsFile, historyFile]) {
    assert.doesNotMatch(contents, /runtime-token|accessToken/)
  }
  assert.doesNotMatch(automationsFile, /"token"/i)
})

test('editing an automation keeps a past start date and rebuilds the schedule', async () => {
  const dataDir = await tempDir('update')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({
    dataDir,
    clock,
    publishStory: recorder.publish,
  })
  const created = await service.createAutomation(CONFIG, { account: ACCOUNT })

  clock.value = Date.parse('2026-12-06T08:00:00Z')
  const updated = await service.updateAutomation(
    created.automation.id,
    { ...CONFIG, name: 'Ocean series revised' },
    { account: ACCOUNT, topics: created.topics },
  )

  assert.equal(updated.automation.name, 'Ocean series revised')
  assert.equal(updated.automation.status, 'active')
  assert.equal(updated.jobs.length, 7)
  assert.equal(updated.jobs.filter((job) => job.status === 'missed').length, 2)
  const dashboard = await service.getDashboard()
  assert.equal(dashboard.stats.active, 1)
  assert.equal(dashboard.stats.failed, 2)
  assert.equal(dashboard.stats.scheduled, 5)
})

test('scheduler prepares early, publishes once at the slot and never duplicates a Story', async () => {
  const dataDir = await tempDir('publish')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const pipelineCalls = []
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(pipelineCalls),
    publishStory: recorder.publish,
  })

  const created = await service.createAutomation(CONFIG, { account: ACCOUNT })
  const firstJob = created.jobs[0]

  clock.value = Date.parse('2026-12-04T08:56:00Z')
  const prepared = await service.tick()
  assert.equal(prepared.status, 'ready')
  assert.equal(recorder.calls.length, 0)
  assert.equal(pipelineCalls.length, 1)

  clock.value = Date.parse('2026-12-04T09:00:00Z')
  const published = await service.tick()
  assert.equal(published.status, 'published')
  assert.equal(recorder.calls.length, 1)
  assert.equal(recorder.calls[0].options.idempotencyKey, firstJob.idempotencyKey)

  const again = await service.tick()
  assert.equal(again.processed, false)
  assert.equal(recorder.calls.length, 1)

  const dashboard = await service.getDashboard()
  assert.equal(dashboard.stats.published, 1)
  assert.equal(dashboard.stats.scheduled, 6)
  assert.equal(dashboard.history.filter((entry) => entry.status === 'published').length, 1)
})

test('dry run generates a Story without publishing', async () => {
  const dataDir = await tempDir('dryrun')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const pipelineCalls = []
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(pipelineCalls),
    publishStory: recorder.publish,
  })
  const created = await service.createAutomation(CONFIG, { account: ACCOUNT })

  const result = await service.runNow(created.automation.id, { dryRun: true })
  assert.equal(result.dryRun, true)
  assert.equal(result.imageBytes, STORY_JPEG.length)
  assert.equal(recorder.calls.length, 0)
  assert.equal(pipelineCalls.length, 1)
})

test('pause stops execution, resume restores it, and expired jobs are missed not published', async () => {
  const dataDir = await tempDir('pause')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline([]),
    publishStory: recorder.publish,
  })
  const created = await service.createAutomation(CONFIG, { account: ACCOUNT })

  await service.pauseAutomation(created.automation.id)
  clock.value = Date.parse('2026-12-04T09:00:00Z')
  const skipped = await service.tick()
  assert.equal(skipped.processed, false)
  assert.equal(recorder.calls.length, 0)

  clock.value = Date.parse('2026-12-04T11:00:00Z')
  await service.resumeAutomation(created.automation.id)
  const dashboard = await service.getDashboard()
  assert.equal(dashboard.stats.scheduled, 6)
  assert.equal(dashboard.stats.failed, 1)
  assert.equal(recorder.calls.length, 0)
  assert.deepEqual(
    dashboard.history.map((entry) => entry.status),
    ['missed'],
  )
})

test('restart recovery retries interrupted preparation and flags uncertain publishes', async () => {
  const dataDir = await tempDir('recovery')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline([]),
    publishStory: recorder.publish,
  })
  const created = await service.createAutomation(
    { ...CONFIG, dailyTimes: ['09:00', '10:00'] },
    { account: ACCOUNT },
  )

  clock.value = Date.parse('2026-12-04T11:00:00Z')
  await service.storage.mutate((draft) => {
    const jobs = draft.jobs.filter((job) => job.automationId === created.automation.id)
    jobs[0].status = 'publishing'
    jobs[0].publishStartedAt = '2026-12-04T08:59:00.000Z'
    jobs[1].status = 'pending'
  })

  const restarted = createService({
    dataDir,
    clock,
    pipeline: fakePipeline([]),
    publishStory: recorder.publish,
  })
  await restarted.recover()
  const detail = await restarted.getAutomation(created.automation.id)

  const uncertain = detail.jobs.find((job) => job.status === 'failed')
  const missed = detail.jobs.find((job) => job.status === 'missed')
  assert.ok(uncertain)
  assert.equal(uncertain.needsInvestigation, true)
  assert.equal(uncertain.error.code, 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN')
  assert.ok(missed)
  assert.equal(recorder.calls.length, 0)
})

test('a validated poster is saved, restored after restart and published unchanged', async () => {
  const dataDir = await tempDir('saved-poster')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const firstPipelineCalls = []
  const firstService = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(firstPipelineCalls),
    publishStory: recorder.publish,
  })
  const created = await firstService.createAutomation(CONFIG, {
    account: ACCOUNT,
    topics: ['Solar flares', 'Coral reefs', 'Ancient Rome', 'Quantum sensors', 'Urban farming', 'Ocean currents', 'Sea turtles'],
  })
  clock.value = Date.parse('2026-12-04T08:56:00Z')
  assert.equal((await firstService.tick()).status, 'ready')
  const posterPath = path.join(dataDir, 'posters', `${created.jobs[0].id}.jpg`)
  assert.deepEqual(await fsp.readFile(posterPath), STORY_JPEG)

  const secondPipelineCalls = []
  const restarted = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(secondPipelineCalls),
    publishStory: recorder.publish,
  })
  await restarted.recover()
  const recovered = await restarted.getAutomation(created.automation.id)
  assert.equal(recovered.jobs[0].status, 'ready')
  assert.equal(secondPipelineCalls.length, 0)

  clock.value = Date.parse('2026-12-04T09:00:00Z')
  assert.equal((await restarted.tick()).status, 'published')
  assert.equal(secondPipelineCalls.length, 0)
  assert.deepEqual(recorder.calls[0].image, STORY_JPEG)
  const history = (await restarted.getDashboard()).history.find((entry) => entry.status === 'published')
  assert.ok(history.posterUrl)
  assert.deepEqual(await restarted.getPoster(created.jobs[0].id), STORY_JPEG)
})

test('preparation failures retry with backoff before publishing', async () => {
  const dataDir = await tempDir('retry')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const pipelineCalls = []
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(pipelineCalls, { failFirst: true }),
    publishStory: recorder.publish,
  })
  const created = await service.createAutomation(
    { ...CONFIG, dailyTimes: ['09:00'] },
    { account: ACCOUNT },
  )

  clock.value = Date.parse('2026-12-04T08:56:00Z')
  const failed = await service.tick()
  assert.equal(failed.status, 'pending')
  let detail = await service.getAutomation(created.automation.id)
  assert.equal(detail.jobs[0].attempts, 1)
  assert.ok(detail.jobs[0].nextAttemptAt)

  clock.value = Date.parse('2026-12-04T08:57:00Z')
  const retried = await service.tick()
  assert.equal(retried.status, 'ready')

  clock.value = Date.parse('2026-12-04T09:00:00Z')
  const published = await service.tick()
  assert.equal(published.status, 'published')
  assert.equal(recorder.calls.length, 1)
  assert.equal(pipelineCalls.length, 1)
})
