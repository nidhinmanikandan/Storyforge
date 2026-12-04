// Timezone-aware schedule helpers for the automation runner. These avoid a
// date library by using Intl's IANA timezone database directly.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function isValidDateString(value) {
  if (typeof value !== 'string') return false
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function isValidTimeString(value) {
  return typeof value === 'string' && TIME_PATTERN.test(value)
}

function zonedParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  return Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  )
}

function timeZoneOffsetMs(utcMs, timeZone) {
  const parts = zonedParts(new Date(utcMs), timeZone)
  const wallClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  return wallClockAsUtc - utcMs
}

/**
 * Convert a wall-clock date/time in an IANA timezone to a UTC Date. The two
 * offset passes converge across normal DST transitions.
 */
export function zonedDateTimeToUtc(dateString, timeString, timeZone) {
  if (!isValidDateString(dateString)) throw new Error('Invalid schedule date.')
  if (!isValidTimeString(timeString)) throw new Error('Invalid schedule time.')
  if (!isValidTimeZone(timeZone)) throw new Error('Invalid schedule timezone.')

  const [year, month, day] = dateString.split('-').map(Number)
  const [hour, minute] = timeString.split(':').map(Number)
  const wallClock = Date.UTC(year, month - 1, day, hour, minute, 0, 0)

  let timestamp = wallClock
  for (let pass = 0; pass < 3; pass += 1) {
    const offset = timeZoneOffsetMs(timestamp, timeZone)
    const next = wallClock - offset
    if (next === timestamp) break
    timestamp = next
  }
  return new Date(timestamp)
}

export function addDaysToDateString(dateString, days) {
  if (!isValidDateString(dateString)) throw new Error('Invalid schedule date.')
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + Number(days || 0))
  return date.toISOString().slice(0, 10)
}

export function todayInTimeZone(timeZone, now = new Date()) {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  return zonedParts(now, safeZone) && formatDateParts(zonedParts(now, safeZone))
}

function formatDateParts(parts) {
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

export function formatDateTimeInTimeZone(value, timeZone) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime()) || !isValidTimeZone(timeZone)) return null
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).format(date)
}

export function buildScheduleSlots({ startDate, durationDays, dailyTimes, timeZone, timezone }) {
  const zone = timeZone || timezone
  const slots = []
  for (let day = 0; day < durationDays; day += 1) {
    const date = addDaysToDateString(startDate, day)
    for (const time of dailyTimes) {
      slots.push({
        date,
        time,
        scheduledAt: zonedDateTimeToUtc(date, time, zone).toISOString(),
      })
    }
  }
  return slots.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
}

export function computeBackoffMs(attempt, baseMs = 30_000, maxMs = 15 * 60_000) {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1))
}
