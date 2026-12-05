// Lightweight always-on scheduler. It checks stored jobs on a short interval,
// prepares a Story shortly before its slot, publishes at the slot, and records
// misses after the grace window. One job is processed at a time by the service.

const DEFAULT_POLL_MS = 10_000
const MIN_POLL_MS = 1_000

function summarizeTick(result) {
  if (!result || result.processed === false) return null
  const job = result.job || {}
  const base = {
    status: result.status,
    automationId: job.automationId || null,
    jobId: job.id || null,
    topic: job.topic || null,
    scheduledAt: job.scheduledAt || null,
  }
  if (result.status === 'published') {
    return { level: 'log', message: '[automation] scheduled Story published', meta: base }
  }
  if (result.status === 'failed' || result.status === 'missed') {
    return {
      level: 'warn',
      message: `[automation] scheduled Story ${result.status}`,
      meta: { ...base, code: job.error?.code || null },
    }
  }
  if (result.status === 'ready') {
    return { level: 'log', message: '[automation] scheduled Story prepared and ready', meta: base }
  }
  return { level: 'log', message: '[automation] scheduler processed a job', meta: base }
}

export function createAutomationScheduler({
  service,
  intervalMs = Number(process.env.AUTOMATION_POLL_MS) || DEFAULT_POLL_MS,
  logger = console,
} = {}) {
  if (!service) throw new Error('An automation service is required.')

  let timer = null
  let running = false
  let started = false
  let stopPromise = null
  const pollMs = Math.max(MIN_POLL_MS, Number(intervalMs) || DEFAULT_POLL_MS)

  async function tick() {
    if (running) return { skipped: true }
    running = true
    try {
      const result = await service.tick()
      const summary = summarizeTick(result)
      if (summary) {
        const log = logger[summary.level] || logger.log || console.log
        log.call(logger, summary.message, summary.meta)
      }
      return result || { processed: false }
    } catch (error) {
      logger.error?.('[automation] scheduler tick failed:', {
        message: error?.message || String(error),
        code: error?.code || null,
      })
      return { error: error?.message || String(error) }
    } finally {
      running = false
    }
  }

  async function start() {
    if (started) return stopPromise || undefined
    started = true
    logger.log?.('[automation] scheduler starting', { pollMs })
    try {
      const recovery = await service.recover()
      logger.log?.('[automation] scheduler recovery complete', {
        recovered: Boolean(recovery?.recovered),
      })
    } catch (error) {
      logger.error?.('[automation] startup recovery failed:', {
        message: error?.message || String(error),
        code: error?.code || null,
      })
    }
    timer = setInterval(() => void tick(), pollMs)
    timer.unref?.()
    void tick()
    logger.log?.('[automation] scheduler started', { pollMs })
    return undefined
  }

  function stop() {
    if (!started) return Promise.resolve()
    started = false
    if (timer) clearInterval(timer)
    timer = null
    logger.log?.('[automation] scheduler stopping')
    if (!stopPromise) {
      stopPromise = Promise.resolve()
        .then(() => service.shutdown())
        .finally(() => {
          stopPromise = null
        })
    }
    return stopPromise
  }

  return { start, stop, tick, get intervalMs() { return pollMs } }
}
