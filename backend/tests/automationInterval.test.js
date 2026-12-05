import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { sanitizeAutomationConfig } from '../services/automation/config.js'
import {
  addMonthsToDateString,
  buildIntervalScheduleSlots,
  buildScheduleSlots,
} from '../services/automation/time.js'
import { createAutomationService } from '../services/automation/service.js'
import { createAutomationScheduler } from '../services/automation/scheduler.js'

const STORY_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0x80, 0x04, 0x38, 0x03, 0x01, 0x11, 0x00,
  0x02, 0x11, 0x00, 0x03, 0x11, 0x00, 0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x11,
  0x03, 0x11, 0x00, 0x3f, 0x00, 0x00, 0xff, 0xd9,
])

async function tempDir(label) {
  return fsp.mkdtemp(path.join(os.tmpdir(), `storyforge-interval-${label}-`))
}

function uniqueTopicFactory() {
  let counter = 0
  return async ({ count }) => {
    const topics = []
    for (let index = 0; index < count; index += 1) {
      counter += 1
      topics.push(`intervalword${counter} distinct angle`)
    }
    return topics
  }
}

function fakePipeline(calls) {
  return async ({ topic }) => {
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

function createService({ dataDir, clock, pipeline, publishStory, logger }) {
  return createAutomationService({
    dataDir,
    now: () => clock.value,
    defaultTimeZone: 'UTC',
    prepareLeadMs: 5 * 60 * 1000,
    graceMs: 10 * 60 * 1000,
    maxAttempts: 3,
    generateStoryTopics: uniqueTopicFactory(),
    pipeline: pipeline || fakePipeline([]),
    publishStory,
    resolveCredentials: () => ({ userId: 'ig1', accessToken: 'runtime-token', version: 'v23.0' }),
    logger: logger || { info() {}, log() {}, error() {}, warn() {} },
  })
}

const ACCOUNT = { id: 'ig1', username: 'test-account' }

function intervalConfig(overrides = {}) {
  return {
    name: 'Interval series',
    topic: 'Ocean',
    scheduleMode: 'interval',
    totalStories: 10,
    intervalValue: 10,
    intervalUnit: 'minutes',
    startMode: 'custom',
    startDate: '2026-12-04',
    startTime: '09:00',
    timezone: 'UTC',
    designMode: 'auto',
    templateId: null,
    ...overrides,
  }
}

test('interval schedule slots cover minutes, hours, days and months', () => {
  const minutes = buildIntervalScheduleSlots({
    startDate: '2026-12-04',
    startTime: '09:00',
    totalStories: 3,
    intervalValue: 90,
    intervalUnit: 'minutes',
    timeZone: 'UTC',
  })
  assert.deepEqual(
    minutes.map((slot) => slot.scheduledAt),
    ['2026-12-04T09:00:00.000Z', '2026-12-04T10:30:00.000Z', '2026-12-04T12:00:00.000Z'],
  )

  const hours = buildIntervalScheduleSlots({
    startDate: '2026-12-04',
    startTime: '09:00',
    totalStories: 3,
    intervalValue: 2,
    intervalUnit: 'hours',
    timeZone: 'UTC',
  })
  assert.deepEqual(
    hours.map((slot) => slot.scheduledAt),
    ['2026-12-04T09:00:00.000Z', '2026-12-04T11:00:00.000Z', '2026-12-04T13:00:00.000Z'],
  )

  const days = buildIntervalScheduleSlots({
    startDate: '2024-02-28',
    startTime: '09:00',
    totalStories: 3,
    intervalValue: 1,
    intervalUnit: 'days',
    timeZone: 'UTC',
  })
  assert.deepEqual(
    days.map((slot) => slot.date),
    ['2024-02-28', '2024-02-29', '2024-03-01'],
  )

  const months = buildIntervalScheduleSlots({
    startDate: '2024-01-31',
    startTime: '09:00',
    totalStories: 5,
    intervalValue: 1,
    intervalUnit: 'months',
    timeZone: 'UTC',
  })
  assert.deepEqual(
    months.map((slot) => slot.date),
    ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30', '2024-05-31'],
  )
})

test('monthly scheduling preserves the anchor day and clamps non-leap years', () => {
  assert.equal(addMonthsToDateString('2023-01-31', 1, 31), '2023-02-28')
  assert.equal(addMonthsToDateString('2023-01-31', 2, 31), '2023-03-31')
  assert.equal(addMonthsToDateString('2024-02-29', 12, 29), '2025-02-28')
  assert.equal(addMonthsToDateString('2024-02-29', 48, 29), '2028-02-29')
  assert.equal(addMonthsToDateString('2024-01-31', 3, 31), '2024-04-30')
})

test('interval schedules honor timezones across DST boundaries', () => {
  const slots = buildIntervalScheduleSlots({
    startDate: '2026-01-15',
    startTime: '09:00',
    totalStories: 2,
    intervalValue: 1,
    intervalUnit: 'days',
    timeZone: 'America/New_York',
  })
  assert.deepEqual(
    slots.map((slot) => slot.scheduledAt),
    ['2026-01-15T14:00:00.000Z', '2026-01-16T14:00:00.000Z'],
  )

  const summer = buildIntervalScheduleSlots({
    startDate: '2026-07-15',
    startTime: '09:00',
    totalStories: 1,
    intervalValue: 1,
    intervalUnit: 'months',
    timeZone: 'America/New_York',
  })
  assert.equal(summer[0].scheduledAt, '2026-07-15T13:00:00.000Z')
})

test('buildScheduleSlots keeps the legacy daily behavior and switches to interval', () => {
  const daily = buildScheduleSlots({
    startDate: '2026-12-04',
    durationDays: 2,
    dailyTimes: ['10:00', '09:00'],
    timeZone: 'UTC',
  })
  assert.equal(daily.length, 4)

  const interval = buildScheduleSlots(
    intervalConfig({ totalStories: 2, intervalValue: 30, intervalUnit: 'minutes' }),
  )
  assert.equal(interval.length, 2)
  assert.equal(interval[1].scheduledAt, '2026-12-04T09:30:00.000Z')
})

test('config accepts custom daily durations and validates interval inputs', () => {
  const now = new Date('2026-12-04T08:00:00Z')
  const customDaily = sanitizeAutomationConfig(
    {
      name: 'Custom',
      topic: 'Ocean',
      durationDays: 12,
      dailyTimes: ['09:00'],
      timezone: 'UTC',
      startDate: '2026-12-04',
    },
    { now, defaultTimeZone: 'UTC' },
  )
  assert.equal(customDaily.scheduleMode, 'daily')
  assert.equal(customDaily.durationDays, 12)
  assert.equal(customDaily.totalStories, 12)

  assert.throws(
    () =>
      sanitizeAutomationConfig(intervalConfig({ intervalUnit: 'weeks' }), {
        now,
        defaultTimeZone: 'UTC',
      }),
    (error) => error.code === 'INVALID_INTERVAL_UNIT',
  )
  assert.throws(
    () =>
      sanitizeAutomationConfig(intervalConfig({ totalStories: 0 }), {
        now,
        defaultTimeZone: 'UTC',
      }),
    (error) => error.code === 'INVALID_TOTAL_STORIES',
  )
  assert.throws(
    () =>
      sanitizeAutomationConfig(intervalConfig({ startDate: '2026-12-03' }), {
        now,
        defaultTimeZone: 'UTC',
      }),
    (error) => error.code === 'START_DATE_IN_PAST',
  )
  assert.throws(
    () =>
      sanitizeAutomationConfig(
        intervalConfig({ totalStories: 300, intervalValue: 1, intervalUnit: 'minutes' }),
        { now, defaultTimeZone: 'UTC' },
      ),
    (error) => error.code === 'PUBLISHING_LIMIT_EXCEEDED',
  )
})

test('creating an interval automation persists exact job timestamps and topics', async () => {
  const dataDir = await tempDir('create')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({ dataDir, clock, publishStory: recorder.publish })

  const created = await service.createAutomation(intervalConfig(), { account: ACCOUNT })
  assert.equal(created.automation.scheduleMode, 'interval')
  assert.equal(created.automation.totalStories, 10)
  assert.equal(created.automation.intervalValue, 10)
  assert.equal(created.automation.intervalUnit, 'minutes')
  assert.equal(created.automation.estimatedCompletionAt, '2026-12-04T10:30:00.000Z')
  assert.equal(created.automation.prepareLeadMs, 5 * 60 * 1000)
  assert.equal(created.jobs.length, 10)
  assert.equal(created.topics.length, 10)
  assert.equal(new Set(created.topics).size, 10)
  assert.equal(created.jobs[0].scheduledAt, '2026-12-04T09:00:00.000Z')
  assert.equal(created.jobs[9].scheduledAt, '2026-12-04T10:30:00.000Z')
  assert.equal(new Set(created.jobs.map((job) => job.scheduledAt)).size, 10)

  const detail = await service.getAutomation(created.automation.id)
  assert.deepEqual(
    detail.jobs.map((job) => job.scheduledAt),
    created.jobs.map((job) => job.scheduledAt),
  )

  const automationsFile = await fsp.readFile(path.join(dataDir, 'automations.json'), 'utf8')
  assert.match(automationsFile, /"scheduleMode": "interval"/)
  const jobsFile = await fsp.readFile(path.join(dataDir, 'scheduled-jobs.json'), 'utf8')
  assert.match(jobsFile, /"scheduledAt"/)
})

test('short intervals adapt the preparation lead window', async () => {
  const dataDir = await tempDir('lead')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const service = createService({
    dataDir,
    clock,
    publishStory: createPublishRecorder().publish,
  })

  const fast = await service.createAutomation(
    intervalConfig({ totalStories: 2, intervalValue: 1, intervalUnit: 'minutes' }),
    { account: ACCOUNT },
  )
  assert.equal(fast.automation.prepareLeadMs, 30_000)

  const slow = await service.createAutomation(
    intervalConfig({ totalStories: 2, intervalValue: 2, intervalUnit: 'hours' }),
    { account: ACCOUNT },
  )
  assert.equal(slow.automation.prepareLeadMs, 5 * 60 * 1000)
})

test('interval scheduler prepares early and publishes each Story once', async () => {
  const dataDir = await tempDir('publish')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({ dataDir, clock, publishStory: recorder.publish })
  const created = await service.createAutomation(
    intervalConfig({ totalStories: 3, intervalValue: 10, intervalUnit: 'minutes' }),
    { account: ACCOUNT },
  )
  assert.equal(created.jobs[0].scheduledAt, '2026-12-04T09:00:00.000Z')

  clock.value = Date.parse('2026-12-04T08:56:00Z')
  const prepared = await service.tick()
  assert.equal(prepared.status, 'ready')
  assert.equal(recorder.calls.length, 0)

  clock.value = Date.parse('2026-12-04T09:00:00Z')
  const first = await service.tick()
  assert.equal(first.status, 'published')
  assert.equal(recorder.calls.length, 1)

  clock.value = Date.parse('2026-12-04T09:10:00Z')
  const second = await service.tick()
  assert.equal(second.status, 'published')
  assert.equal(recorder.calls.length, 2)
  assert.notEqual(recorder.calls[0].options.idempotencyKey, recorder.calls[1].options.idempotencyKey)

  const duplicate = await service.tick()
  assert.equal(duplicate.processed, false)
  assert.equal(recorder.calls.length, 2)

  const dashboard = await service.getDashboard()
  assert.equal(dashboard.stats.published, 2)
  assert.equal(dashboard.stats.scheduled, 1)
  assert.equal(dashboard.jobs[0].scheduledAt, '2026-12-04T09:20:00.000Z')
})

test('interval automation completes after every Story is published', async () => {
  const dataDir = await tempDir('complete')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({ dataDir, clock, publishStory: recorder.publish })
  const created = await service.createAutomation(
    intervalConfig({ totalStories: 1, intervalValue: 1, intervalUnit: 'minutes' }),
    { account: ACCOUNT },
  )

  clock.value = Date.parse('2026-12-04T08:59:30Z')
  await service.tick()
  clock.value = Date.parse('2026-12-04T09:00:00Z')
  await service.tick()

  const detail = await service.getAutomation(created.automation.id)
  assert.equal(detail.automation.status, 'completed')
  assert.equal(detail.automation.publishedCount, 1)
  assert.ok(detail.automation.completedAt)
})

test('interval pause and resume mark elapsed slots as missed without publishing', async () => {
  const dataDir = await tempDir('pause')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({ dataDir, clock, publishStory: recorder.publish })
  const created = await service.createAutomation(intervalConfig(), { account: ACCOUNT })

  await service.pauseAutomation(created.automation.id)
  clock.value = Date.parse('2026-12-04T09:30:00Z')
  const skipped = await service.tick()
  assert.equal(skipped.processed, false)
  assert.equal(recorder.calls.length, 0)

  clock.value = Date.parse('2026-12-04T09:35:00Z')
  await service.resumeAutomation(created.automation.id)
  const dashboard = await service.getDashboard()
  assert.equal(recorder.calls.length, 0)
  assert.equal(dashboard.stats.failed, 3)
  assert.equal(dashboard.stats.scheduled, 7)
  assert.equal(dashboard.history.filter((entry) => entry.status === 'missed').length, 3)
})

test('backend restart recovery resets an interrupted interval preparation', async () => {
  const dataDir = await tempDir('recovery')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const service = createService({ dataDir, clock, publishStory: recorder.publish })
  const created = await service.createAutomation(intervalConfig(), { account: ACCOUNT })

  await service.storage.mutate((draft) => {
    const job = draft.jobs.find((entry) => entry.automationId === created.automation.id)
    job.status = 'preparing'
    job.prepareAttempts = 1
  })

  const restarted = createService({ dataDir, clock, publishStory: recorder.publish })
  await restarted.recover()
  const detail = await restarted.getAutomation(created.automation.id)
  const first = detail.jobs[0]
  assert.equal(first.status, 'pending')
  assert.equal(first.error.code, 'AUTOMATION_PREPARATION_INTERRUPTED')
  assert.ok(first.nextAttemptAt)
  assert.equal(recorder.calls.length, 0)
})

test('background scheduler publishes a three-Story one-minute automation automatically', async () => {
  const dataDir = await tempDir('scheduler')
  const clock = { value: Date.parse('2026-12-04T08:00:00Z') }
  const recorder = createPublishRecorder()
  const pipelineCalls = []
  const logs = []
  const logger = {
    log: (...args) => logs.push(args),
    warn: (...args) => logs.push(args),
    error: (...args) => logs.push(args),
  }
  const service = createService({
    dataDir,
    clock,
    pipeline: fakePipeline(pipelineCalls),
    publishStory: recorder.publish,
    logger,
  })
  const created = await service.createAutomation(
    intervalConfig({ totalStories: 3, intervalValue: 1, intervalUnit: 'minutes' }),
    { account: ACCOUNT },
  )
  assert.deepEqual(
    created.jobs.map((job) => job.scheduledAt),
    [
      '2026-12-04T09:00:00.000Z',
      '2026-12-04T09:01:00.000Z',
      '2026-12-04T09:02:00.000Z',
    ],
  )

  const scheduler = createAutomationScheduler({ service, intervalMs: 10_000, logger })
  assert.equal(scheduler.intervalMs, 10_000)

  clock.value = Date.parse('2026-12-04T08:56:00Z')
  await scheduler.tick()
  clock.value = Date.parse('2026-12-04T09:00:00Z')
  await scheduler.tick()
  clock.value = Date.parse('2026-12-04T09:01:00Z')
  await scheduler.tick()
  clock.value = Date.parse('2026-12-04T09:02:00Z')
  await scheduler.tick()

  assert.equal(recorder.calls.length, 3)
  assert.equal(pipelineCalls.length, 3)
  assert.equal(new Set(recorder.calls.map((call) => call.options.idempotencyKey)).size, 3)
  const dashboard = await service.getDashboard()
  assert.equal(dashboard.stats.published, 3)
  assert.equal(dashboard.stats.scheduled, 0)
  assert.equal(
    dashboard.automations.find((item) => item.id === created.automation.id).status,
    'completed',
  )
  assert.ok(
    logs.some(([message]) => String(message).includes('scheduler picked due job')),
    'scheduler should log due jobs',
  )
  assert.ok(
    logs.some(([message]) => String(message).includes('story content generated and rendered')),
    'scheduler should log content generation',
  )
  assert.ok(
    logs.some(([message]) => String(message).includes('story published successfully')),
    'scheduler should log publishing success',
  )
  assert.ok(
    logs.every((entry) => !JSON.stringify(entry).includes('accessToken')),
    'scheduler logs must not include credentials',
  )
})

test('interval dry run generates a Story without publishing', async () => {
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
  const created = await service.createAutomation(intervalConfig(), { account: ACCOUNT })

  const result = await service.runNow(created.automation.id, { dryRun: true })
  assert.equal(result.dryRun, true)
  assert.equal(result.imageBytes, STORY_JPEG.length)
  assert.equal(recorder.calls.length, 0)
  assert.equal(pipelineCalls.length, 1)
})
