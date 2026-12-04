import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  generateDesignPlan as defaultGenerateDesignPlan,
  generateStoryContent as defaultGenerateStoryContent,
} from '../gemini.js'
import { publishInstagramStory as defaultPublishInstagramStory } from '../instagramPublishing.js'
import {
  automationError,
  sanitizeAccount,
  sanitizeAutomationConfig,
} from './config.js'
import { createAutomationCredentialResolver } from './credentials.js'
import { createAutomationStorage } from './jsonStore.js'
import { createStoryPipeline } from './pipeline.js'
import { buildScheduleSlots, computeBackoffMs } from './time.js'
import { planDistinctTopics, validateTopicPlan } from './topics.js'

const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export const PREPARE_LEAD_MS = 5 * 60 * 1000
export const PUBLISH_GRACE_MS = 10 * 60 * 1000
export const MAX_ATTEMPTS = 3
export const HISTORY_LIMIT = 1000

export const SCHEDULED_JOB_STATUSES = new Set([
  'pending',
  'preparing',
  'ready',
  'publishing',
])
export const TERMINAL_JOB_STATUSES = new Set([
  'published',
  'failed',
  'cancelled',
  'missed',
])

function iso(value) {
  return new Date(value).toISOString()
}

function errorDetails(error) {
  return {
    message:
      typeof error?.message === 'string' && error.message.trim()
        ? error.message.trim().slice(0, 300)
        : 'The automation job failed.',
    code:
      typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : 'AUTOMATION_JOB_FAILED',
  }
}

function safeLog(logger, message, details) {
  try {
    if (typeof logger?.info === 'function') {
      logger.info(`[automation] ${message}`, details)
    } else {
      logger?.log?.(`[automation] ${message}`, details)
    }
  } catch {
    // Logging must never affect job execution.
  }
}

function jobTime(job) {
  const value = Date.parse(job?.scheduledAt)
  return Number.isFinite(value) ? value : 0
}

function sortJobs(jobs) {
  return [...jobs].sort((left, right) => jobTime(left) - jobTime(right))
}

function addHistory(draft, job, automation, status, atMs, extra = {}) {
  draft.history.push({
    id: `hist_${randomUUID()}`,
    automationId: automation?.id || job.automationId,
    automationName: automation?.name || 'Automation',
    jobId: job.id,
    topic: job.topic,
    scheduledAt: job.scheduledAt,
    status,
    at: iso(atMs),
    ...extra,
  })
  if (draft.history.length > HISTORY_LIMIT) {
    draft.history = draft.history.slice(-HISTORY_LIMIT)
  }
}

function decorateAutomation(automation, jobs) {
  const own = jobs.filter((job) => job.automationId === automation.id)
  const scheduled = own.filter((job) => SCHEDULED_JOB_STATUSES.has(job.status))
  const published = own.filter((job) => job.status === 'published')
  const failed = own.filter((job) => job.status === 'failed' || job.status === 'missed')
  const next = sortJobs(scheduled.filter((job) => job.status !== 'publishing'))[0]
  const lastPublished = published
    .map((job) => job.publishedAt)
    .filter(Boolean)
    .sort()
    .at(-1)

  return {
    ...automation,
    totalStories: automation.totalStories || own.length,
    publishedCount: published.length,
    failedCount: failed.length,
    scheduledCount: scheduled.length,
    nextRunAt: next?.scheduledAt || null,
    lastPublishedAt: lastPublished || null,
  }
}

function refreshAutomation(automation, jobs) {
  const own = jobs.filter((job) => job.automationId === automation.id)
  const scheduled = own.filter((job) => SCHEDULED_JOB_STATUSES.has(job.status))
  const next = sortJobs(scheduled.filter((job) => job.status !== 'publishing'))[0]

  automation.scheduledCount = scheduled.length
  automation.publishedCount = own.filter((job) => job.status === 'published').length
  automation.failedCount = own.filter(
    (job) => job.status === 'failed' || job.status === 'missed',
  ).length
  automation.nextRunAt = next?.scheduledAt || null
  automation.updatedAt = automation.updatedAt || iso(Date.now())

  if (own.length && !scheduled.length && automation.status !== 'completed') {
    automation.status = 'completed'
    automation.completedAt = automation.completedAt || iso(Date.now())
  }
}

function refreshAll(draft) {
  draft.automations.forEach((automation) => refreshAutomation(automation, draft.jobs))
}

function buildJobs({ automation, config, topics, nowMs, graceMs, maxAttempts }) {
  const slots = buildScheduleSlots(config)
  const jobs = []
  const missedHistory = []

  slots.forEach((slot, index) => {
    const jobId = randomUUID()
    const missed = jobTime(slot) < nowMs - graceMs
    const job = {
      id: jobId,
      idempotencyKey: jobId,
      automationId: automation.id,
      planIndex: index,
      topic: topics[index],
      scheduledDate: slot.date,
      scheduledTime: slot.time,
      scheduledAt: slot.scheduledAt,
      timezone: config.timezone,
      status: missed ? 'missed' : 'pending',
      attempts: 0,
      prepareAttempts: 0,
      publishAttempts: 0,
      maxAttempts,
      nextAttemptAt: missed ? null : iso(nowMs),
      createdAt: iso(nowMs),
      updatedAt: iso(nowMs),
      error: null,
    }
    jobs.push(job)
    if (missed) {
      missedHistory.push({
        id: `hist_${randomUUID()}`,
        automationId: automation.id,
        automationName: automation.name,
        jobId: job.id,
        topic: job.topic,
        scheduledAt: job.scheduledAt,
        status: 'missed',
        at: iso(nowMs),
        errorCode: 'AUTOMATION_JOB_MISSED',
        errorMessage: 'The scheduled time had already passed when the automation was saved.',
      })
    }
  })

  return { jobs, missedHistory }
}

export function createAutomationService({
  dataDir = path.join(BACKEND_DIR, 'data'),
  storage = createAutomationStorage({ dataDir }),
  generateStoryContent = defaultGenerateStoryContent,
  generateDesignPlan = defaultGenerateDesignPlan,
  generateStoryTopics,
  renderDesignToJpeg,
  publishStory = defaultPublishInstagramStory,
  resolveCredentials,
  pipeline,
  now = () => Date.now(),
  logger = console,
  env = process.env,
  prepareLeadMs = PREPARE_LEAD_MS,
  graceMs = PUBLISH_GRACE_MS,
  maxAttempts = MAX_ATTEMPTS,
  defaultTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
} = {}) {
  const storyPipeline =
    pipeline ||
    createStoryPipeline({
      generateContent: generateStoryContent,
      generateDesignPlan,
      renderDesignToJpeg,
    })
  const credentialResolver =
    resolveCredentials || createAutomationCredentialResolver({ env })

  let queue = Promise.resolve()
  let initialized = null
  const preparedImages = new Map()

  function exclusive(operation) {
    const run = queue.then(operation, operation)
    queue = run.catch(() => {})
    return run
  }

  async function ensureInitialized() {
    if (!initialized) initialized = storage.init()
    await initialized
    return storage
  }

  // Only call this from inside an `exclusive` operation (or a read-only path
  // that is itself wrapped in `exclusive`). Waiting on the mutation queue here
  // would deadlock the operation that owns the queue.
  async function snapshot() {
    await ensureInitialized()
    return storage.read()
  }

  async function persist(draft) {
    refreshAll(draft)
    await storage.mutate(() => draft)
    return draft
  }

  function buildTopicPlan(config, { signal, avoidTopics = [] } = {}) {
    return planDistinctTopics(
      {
        topic: config.topic,
        count: config.totalStories,
        avoidTopics,
        generateTopics: generateStoryTopics,
      },
      { signal },
    )
  }

  async function planAutomation(rawConfig, options = {}) {
    const config = sanitizeAutomationConfig(rawConfig, {
      now: new Date(now()),
      defaultTimeZone,
    })
    const topics = await buildTopicPlan(config, options)
    return { config, topics }
  }

  async function createAutomation(rawConfig, { account, activate = true, topics, signal } = {}) {
    return exclusive(async () => {
      const config = sanitizeAutomationConfig(rawConfig, {
        now: new Date(now()),
        defaultTimeZone,
      })
      const safeAccount = sanitizeAccount(account)
      const finalTopics = topics
        ? validateTopicPlan(topics, config.totalStories)
        : await buildTopicPlan(config, { signal })

      const timestamp = now()
      const automation = {
        id: `aut_${randomUUID()}`,
        name: config.name,
        topic: config.topic,
        durationDays: config.durationDays,
        dailyTimes: config.dailyTimes,
        timezone: config.timezone,
        startDate: config.startDate,
        designMode: config.designMode,
        templateId: config.templateId,
        totalStories: config.totalStories,
        contentPlan: finalTopics.map((topic, index) => ({
          id: `topic_${randomUUID()}`,
          index,
          topic,
        })),
        account: safeAccount,
        status: activate ? 'active' : 'paused',
        createdAt: iso(timestamp),
        updatedAt: iso(timestamp),
      }

      const { jobs, missedHistory } = buildJobs({
        automation,
        config,
        topics: finalTopics,
        nowMs: timestamp,
        graceMs,
        maxAttempts,
      })

      const draft = await snapshot()
      draft.automations.push(automation)
      draft.jobs.push(...jobs)
      draft.history.push(...missedHistory)
      await persist(draft)
      safeLog(logger, 'automation created', {
        automationId: automation.id,
        jobCount: jobs.length,
      })

      return {
        automation: decorateAutomation(automation, jobs),
        jobs: sortJobs(jobs),
        topics: finalTopics,
      }
    })
  }

  async function updateAutomation(
    automationId,
    rawConfig,
    { account, topics, activate, signal } = {},
  ) {
    return exclusive(async () => {
      const draft = await snapshot()
      const index = draft.automations.findIndex((item) => item.id === automationId)
      if (index < 0) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')
      const automation = draft.automations[index]

      const busy = draft.jobs.some(
        (job) =>
          job.automationId === automationId &&
          (job.status === 'preparing' || job.status === 'publishing'),
      )
      if (busy) {
        throw automationError(
          'Wait for the current Story to finish before editing this automation.',
          409,
          'AUTOMATION_BUSY',
        )
      }

      const config = sanitizeAutomationConfig(rawConfig, {
        now: new Date(now()),
        defaultTimeZone,
        allowPastStart: true,
      })
      const safeAccount = account ? sanitizeAccount(account) : automation.account
      const finalTopics = topics
        ? validateTopicPlan(topics, config.totalStories)
        : await buildTopicPlan(config, { signal })

      const timestamp = now()
      Object.assign(automation, {
        name: config.name,
        topic: config.topic,
        durationDays: config.durationDays,
        dailyTimes: config.dailyTimes,
        timezone: config.timezone,
        startDate: config.startDate,
        designMode: config.designMode,
        templateId: config.templateId,
        totalStories: config.totalStories,
        contentPlan: finalTopics.map((topic, planIndex) => ({
          id: `topic_${randomUUID()}`,
          index: planIndex,
          topic,
        })),
        account: safeAccount,
        status:
          activate === false
            ? 'paused'
            : automation.status === 'paused'
              ? 'paused'
              : 'active',
        updatedAt: iso(timestamp),
        completedAt: null,
      })

      // Editing restarts the campaign schedule. History is retained; previous
      // jobs are removed so the dashboard progress always matches the new plan.
      draft.jobs = draft.jobs.filter((job) => job.automationId !== automationId)
      for (const key of [...preparedImages.keys()]) {
        if (key.startsWith(`${automationId}:`)) preparedImages.delete(key)
      }

      const { jobs, missedHistory } = buildJobs({
        automation,
        config,
        topics: finalTopics,
        nowMs: timestamp,
        graceMs,
        maxAttempts,
      })
      draft.jobs.push(...jobs)
      draft.history.push(...missedHistory)
      refreshAutomation(automation, draft.jobs)
      await storage.mutate(() => draft)
      safeLog(logger, 'automation updated', {
        automationId,
        jobCount: jobs.length,
      })

      return {
        automation: decorateAutomation(automation, draft.jobs),
        jobs: sortJobs(jobs),
        topics: finalTopics,
      }
    })
  }

  async function pauseAutomation(automationId) {
    return exclusive(async () => {
      const draft = await snapshot()
      const automation = draft.automations.find((item) => item.id === automationId)
      if (!automation) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')
      if (automation.status === 'paused') {
        return decorateAutomation(automation, draft.jobs)
      }
      automation.status = 'paused'
      automation.pausedAt = iso(now())
      automation.updatedAt = automation.pausedAt
      await storage.mutate(() => draft)
      return decorateAutomation(automation, draft.jobs)
    })
  }

  async function resumeAutomation(automationId) {
    return exclusive(async () => {
      const draft = await snapshot()
      const automation = draft.automations.find((item) => item.id === automationId)
      if (!automation) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')
      automation.status = 'active'
      automation.resumedAt = iso(now())
      automation.updatedAt = automation.resumedAt
      automation.completedAt = null
      markExpiredJobs(draft, now())
      await persist(draft)
      return decorateAutomation(automation, draft.jobs)
    })
  }

  async function deleteAutomation(automationId) {
    return exclusive(async () => {
      const draft = await snapshot()
      const exists = draft.automations.some((item) => item.id === automationId)
      if (!exists) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')
      draft.automations = draft.automations.filter((item) => item.id !== automationId)
      draft.jobs = draft.jobs.filter((job) => job.automationId !== automationId)
      for (const key of [...preparedImages.keys()]) {
        if (key.startsWith(`${automationId}:`)) preparedImages.delete(key)
      }
      await persist(draft)
      return { deleted: true, id: automationId }
    })
  }

  function markExpiredJobs(draft, timestamp) {
    let changed = false
    for (const job of draft.jobs) {
      if (job.status !== 'pending' && job.status !== 'ready') continue
      if (jobTime(job) >= timestamp - graceMs) continue
      const automation = draft.automations.find((item) => item.id === job.automationId)
      job.status = 'missed'
      job.updatedAt = iso(timestamp)
      job.error = {
        code: 'AUTOMATION_JOB_MISSED',
        message: 'The scheduled time passed before this Story could be published.',
      }
      preparedImages.delete(`${job.automationId}:${job.id}`)
      addHistory(draft, job, automation, 'missed', timestamp, {
        errorCode: job.error.code,
        errorMessage: job.error.message,
      })
      changed = true
    }
    return changed
  }

  async function prepareJob(draft, job, automation) {
    const timestamp = now()
    job.status = 'preparing'
    job.prepareAttempts = (job.prepareAttempts || 0) + 1
    job.updatedAt = iso(timestamp)
    await persist(draft)

    try {
      const result = await storyPipeline({
        topic: job.topic,
        config: automation,
      })
      preparedImages.set(`${job.automationId}:${job.id}`, {
        image: result.image,
        imageBytes: result.imageBytes,
        preparedAt: iso(now()),
        content: result.content,
        summary: result.summary,
      })
      job.status = 'ready'
      job.preparedAt = iso(now())
      job.imageBytes = result.imageBytes
      job.contentTitle = result.content?.title || null
      job.templateId = result.templateId || null
      job.updatedAt = job.preparedAt
      job.nextAttemptAt = null
      job.error = null
      await persist(draft)
      safeLog(logger, 'story prepared', {
        automationId: automation.id,
        jobId: job.id,
        imageBytes: result.imageBytes,
      })
      return result
    } catch (error) {
      const attempts = (job.attempts || 0) + 1
      job.attempts = attempts
      job.error = errorDetails(error)
      job.updatedAt = iso(now())
      if (error?.reconnectRequired) job.needsReconnect = true
      preparedImages.delete(`${job.automationId}:${job.id}`)

      if (attempts >= maxAttempts || error?.reconnectRequired) {
        job.status = 'failed'
        job.nextAttemptAt = null
        addHistory(draft, job, automation, 'failed', now(), {
          errorCode: job.error.code,
          errorMessage: job.error.message,
        })
      } else {
        job.status = 'pending'
        job.nextAttemptAt = iso(now() + computeBackoffMs(attempts))
      }
      await persist(draft)
      safeLog(logger, 'story preparation failed', {
        automationId: automation.id,
        jobId: job.id,
        code: job.error.code,
        attempt: attempts,
      })
      return null
    }
  }

  async function publishJob(draft, job, automation) {
    let prepared = preparedImages.get(`${job.automationId}:${job.id}`)
    if (!prepared) {
      const result = await prepareJob(draft, job, automation)
      if (!result) return false
      prepared = preparedImages.get(`${job.automationId}:${job.id}`)
    }
    if (!prepared) return false

    job.status = 'publishing'
    job.publishAttempts = (job.publishAttempts || 0) + 1
    job.publishStartedAt = iso(now())
    job.updatedAt = job.publishStartedAt
    await persist(draft)

    try {
      const credentials = await credentialResolver(automation)
      const result = await publishStory(prepared.image, {
        idempotencyKey: job.idempotencyKey || job.id,
        credentials,
      })
      const publishedAt = now()
      job.status = 'published'
      job.publishedAt = iso(publishedAt)
      job.mediaId = result?.mediaId || null
      job.updatedAt = job.publishedAt
      job.error = null
      job.needsInvestigation = false
      preparedImages.delete(`${job.automationId}:${job.id}`)
      addHistory(draft, job, automation, 'published', publishedAt, {
        mediaId: job.mediaId,
      })
      await persist(draft)
      safeLog(logger, 'story published', {
        automationId: automation.id,
        jobId: job.id,
        mediaId: job.mediaId,
      })
      return true
    } catch (error) {
      const attempts = (job.attempts || 0) + 1
      const uncertain = error?.code === 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN'
      job.attempts = attempts
      job.error = errorDetails(error)
      job.updatedAt = iso(now())
      if (error?.reconnectRequired) job.needsReconnect = true

      if (uncertain) {
        job.status = 'failed'
        job.needsInvestigation = true
        job.nextAttemptAt = null
      } else if (
        attempts >= maxAttempts ||
        error?.reconnectRequired ||
        error?.code === 'AUTOMATION_CREDENTIALS_UNAVAILABLE'
      ) {
        job.status = 'failed'
        job.nextAttemptAt = null
      } else {
        job.status = 'pending'
        job.nextAttemptAt = iso(now() + computeBackoffMs(attempts))
      }

      if (job.status === 'failed') {
        addHistory(draft, job, automation, 'failed', now(), {
          errorCode: job.error.code,
          errorMessage: job.error.message,
          needsInvestigation: Boolean(job.needsInvestigation),
        })
      }
      await persist(draft)
      safeLog(logger, 'story publishing failed', {
        automationId: automation.id,
        jobId: job.id,
        code: job.error.code,
        attempt: attempts,
        uncertain,
      })
      return false
    }
  }

  async function recover() {
    return exclusive(async () => {
      const draft = await snapshot()
      const timestamp = now()
      let changed = false

      for (const job of draft.jobs) {
        if (job.status === 'preparing') {
          job.status = 'pending'
          job.nextAttemptAt = iso(timestamp)
          job.updatedAt = iso(timestamp)
          job.error = {
            code: 'AUTOMATION_PREPARATION_INTERRUPTED',
            message: 'Preparation was interrupted by a restart. It will be retried.',
          }
          changed = true
        } else if (job.status === 'publishing') {
          job.status = 'failed'
          job.needsInvestigation = true
          job.updatedAt = iso(timestamp)
          job.error = {
            code: 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN',
            message:
              'The backend restarted while publishing. Check Instagram before retrying this Story.',
          }
          const automation = draft.automations.find((item) => item.id === job.automationId)
          addHistory(draft, job, automation, 'failed', timestamp, {
            errorCode: job.error.code,
            errorMessage: job.error.message,
            needsInvestigation: true,
          })
          changed = true
        } else if (job.status === 'ready') {
          job.status = 'pending'
          job.nextAttemptAt = iso(timestamp)
          job.updatedAt = iso(timestamp)
          job.error = {
            code: 'AUTOMATION_PREPARED_IMAGE_LOST',
            message: 'The prepared image was lost on restart and will be generated again.',
          }
          changed = true
        }
      }

      if (markExpiredJobs(draft, timestamp)) changed = true
      refreshAll(draft)
      if (changed) await storage.mutate(() => draft)
      preparedImages.clear()
      return { recovered: changed }
    })
  }

  async function tick() {
    return exclusive(async () => {
      const timestamp = now()
      const draft = await snapshot()

      // Drop any in-memory images whose jobs are no longer eligible.
      for (const key of [...preparedImages.keys()]) {
        const [automationId, jobId] = key.split(':')
        const job = draft.jobs.find(
          (entry) => entry.id === jobId && entry.automationId === automationId,
        )
        if (!job || job.status !== 'ready') preparedImages.delete(key)
      }

      let changed = markExpiredJobs(draft, timestamp)
      if (changed) await persist(draft)

      const activeAutomationIds = new Set(
        draft.automations.filter((item) => item.status === 'active').map((item) => item.id),
      )
      const candidates = sortJobs(
        draft.jobs.filter((job) => {
          if (!activeAutomationIds.has(job.automationId)) return false
          if (job.status !== 'pending' && job.status !== 'ready') return false
          if (jobTime(job) > timestamp + prepareLeadMs) return false
          const retryAt = job.nextAttemptAt ? Date.parse(job.nextAttemptAt) : 0
          return !Number.isFinite(retryAt) || retryAt <= timestamp
        }),
      )

      const job = candidates[0]
      if (!job) return { processed: false }
      const automation = draft.automations.find((item) => item.id === job.automationId)
      if (!automation) return { processed: false }

      if (jobTime(job) < timestamp - graceMs) {
        job.status = 'missed'
        job.updatedAt = iso(timestamp)
        addHistory(draft, job, automation, 'missed', timestamp, {
          errorCode: 'AUTOMATION_JOB_MISSED',
          errorMessage: 'The scheduled time passed before this Story could be published.',
        })
        await persist(draft)
        return { processed: true, status: 'missed', job }
      }

      let prepared = preparedImages.get(`${job.automationId}:${job.id}`)
      if (!prepared) {
        const result = await prepareJob(draft, job, automation)
        if (!result) {
          return { processed: true, status: job.status, job }
        }
        prepared = preparedImages.get(`${job.automationId}:${job.id}`)
      }

      if (!prepared) return { processed: true, status: job.status, job }
      if (jobTime(job) > timestamp) {
        return { processed: true, status: 'ready', job }
      }

      const published = await publishJob(draft, job, automation)
      return {
        processed: true,
        status: published ? 'published' : job.status,
        job,
      }
    })
  }

  async function runNow(automationId, { dryRun = false, signal } = {}) {
    return exclusive(async () => {
      const draft = await snapshot()
      const automation = draft.automations.find((item) => item.id === automationId)
      if (!automation) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')

      const next = sortJobs(
        draft.jobs.filter(
          (job) =>
            job.automationId === automationId &&
            (job.status === 'pending' || job.status === 'ready'),
        ),
      )[0]
      if (!next) {
        throw automationError(
          'There is no pending Story to run. Resume the automation or add a new plan first.',
          409,
          'NO_PENDING_JOB',
        )
      }

      if (dryRun) {
        const result = await storyPipeline({
          topic: next.topic,
          config: automation,
          signal,
        })
        return {
          dryRun: true,
          job: next,
          automation: decorateAutomation(automation, draft.jobs),
          content: result.content,
          summary: result.summary,
          warnings: result.warnings,
          imageBytes: result.imageBytes,
        }
      }

      let prepared = preparedImages.get(`${automationId}:${next.id}`)
      if (!prepared) {
        const result = await prepareJob(draft, next, automation)
        if (!result) {
          return {
            dryRun: false,
            job: next,
            automation: decorateAutomation(automation, draft.jobs),
          }
        }
        prepared = preparedImages.get(`${automationId}:${next.id}`)
      }
      if (prepared) await publishJob(draft, next, automation)
      return {
        dryRun: false,
        job: next,
        automation: decorateAutomation(automation, draft.jobs),
      }
    })
  }

  async function getDashboard() {
    return exclusive(async () => {
      const { automations, jobs, history } = await snapshot()
      const views = automations.map((automation) => decorateAutomation(automation, jobs))
      const scheduled = jobs.filter((job) => SCHEDULED_JOB_STATUSES.has(job.status))
      const failed = jobs.filter(
        (job) => job.status === 'failed' || job.status === 'missed',
      )

      return {
        automations: views,
        stats: {
          active: views.filter((automation) => automation.status === 'active').length,
          published: jobs.filter((job) => job.status === 'published').length,
          scheduled: scheduled.length,
          failed: failed.length,
        },
        jobs: sortJobs(scheduled).slice(0, 200),
        history: [...history]
          .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
          .slice(0, 200),
      }
    })
  }

  async function getAutomation(automationId) {
    return exclusive(async () => {
      const { automations, jobs, history } = await snapshot()
      const automation = automations.find((item) => item.id === automationId)
      if (!automation) throw automationError('Automation not found.', 404, 'AUTOMATION_NOT_FOUND')
      return {
        automation: decorateAutomation(automation, jobs),
        jobs: sortJobs(jobs.filter((job) => job.automationId === automationId)),
        history: history
          .filter((entry) => entry.automationId === automationId)
          .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
          .slice(0, 200),
      }
    })
  }

  async function shutdown() {
    await queue.catch(() => {})
    preparedImages.clear()
  }

  return {
    storage,
    init: ensureInitialized,
    recover,
    tick,
    planTopics: planAutomation,
    createAutomation,
    updateAutomation,
    pauseAutomation,
    resumeAutomation,
    deleteAutomation,
    runNow,
    getDashboard,
    getAutomation,
    shutdown,
  }
}
