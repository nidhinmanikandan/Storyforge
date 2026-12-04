// Lightweight always-on scheduler. It checks stored jobs on a short interval,
// prepares a Story shortly before its slot, publishes at the slot, and records
// misses after the grace window. One job is processed at a time by the service.

const DEFAULT_POLL_MS = 30_000
const MIN_POLL_MS = 1_000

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
      return result || { processed: false }
    } catch (error) {
      logger.error?.('[automation] scheduler tick failed:', error?.message || error)
      return { error: error?.message || String(error) }
    } finally {
      running = false
    }
  }

  async function start() {
    if (started) return stopPromise || undefined
    started = true
    try {
      const recovery = await service.recover()
      if (recovery?.recovered) logger.log?.('[automation] recovered interrupted jobs on startup')
    } catch (error) {
      logger.error?.('[automation] startup recovery failed:', error?.message || error)
    }
    timer = setInterval(() => void tick(), pollMs)
    timer.unref?.()
    void tick()
    return undefined
  }

  function stop() {
    if (!started) return Promise.resolve()
    started = false
    if (timer) clearInterval(timer)
    timer = null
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
