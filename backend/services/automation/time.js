// Timezone-aware schedule helpers for the automation runner. These avoid a
// date library by using Intl's IANA timezone database directly.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export const INTERVAL_UNITS = ['minutes', 'hours', 'days', 'months']

const UNIT_MS = {
  minutes: 60 * 1000,
  hours: 60 * 60 * 1000,
}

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

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

/**
 * Add calendar months to a date. The anchor day is preserved for every step so
 * Jan 31 -> Feb 28 -> Mar 31 (and Feb 29 stays the anchor across leap years).
 */
export function addMonthsToDateString(dateString, months, anchorDay) {
  if (!isValidDateString(dateString)) throw new Error('Invalid schedule date.')
  const [year, month, day] = dateString.split('-').map(Number)
  const originalDay = Number.isInteger(anchorDay) ? anchorDay : day
  const totalMonths = year * 12 + (month - 1) + Number(months || 0)
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const targetDay = Math.min(originalDay, daysInMonth(targetYear, targetMonth))
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`
}

export function formatDateParts(parts) {
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

export function formatTimeParts(parts) {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`
}

export function getZonedParts(value, timeZone) {
  const date = value instanceof Date ? value : new Date(value)
  return zonedParts(date, timeZone)
}

export function todayInTimeZone(timeZone, now = new Date()) {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  return formatDateParts(zonedParts(now, safeZone))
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

export function intervalApproxMs(value, unit) {
  const amount = Number(value) || 0
  if (unit === 'minutes' || unit === 'hours') return amount * UNIT_MS[unit]
  if (unit === 'days') return amount * 24 * 60 * 60 * 1000
  if (unit === 'months') return amount * 30 * 24 * 60 * 60 * 1000
  return 0
}

/**
 * Build one slot per Story for an interval schedule. The first Story always
 * lands on the selected start time; subsequent Stories are offset by the
 * configured interval.
 *
 * Minutes and hours are elapsed-time offsets (DST behaves like a real clock).
 * Days use calendar days and months use calendar months, both preserving the
 * local wall-clock time. Monthly schedules clamp to the last valid day of a
 * month but keep the original anchor day for later months.
 */
export function buildIntervalScheduleSlots({
  startDate,
  startTime,
  totalStories,
  intervalValue,
  intervalUnit,
  timeZone,
  timezone,
}) {
  const zone = timeZone || timezone
  if (!isValidDateString(startDate)) throw new Error('Invalid schedule date.')
  if (!isValidTimeString(startTime)) throw new Error('Invalid schedule time.')
  if (!isValidTimeZone(zone)) throw new Error('Invalid schedule timezone.')
  if (!INTERVAL_UNITS.includes(intervalUnit)) throw new Error('Invalid interval unit.')

  const count = Math.max(0, Math.floor(Number(totalStories) || 0))
  const step = Math.max(1, Math.floor(Number(intervalValue) || 1))
  const [, , anchorDay] = startDate.split('-').map(Number)
  const slots = []

  if (intervalUnit === 'minutes' || intervalUnit === 'hours') {
    const start = zonedDateTimeToUtc(startDate, startTime, zone)
    const unitMs = UNIT_MS[intervalUnit]
    for (let index = 0; index < count; index += 1) {
      const date = new Date(start.getTime() + index * step * unitMs)
      const parts = zonedParts(date, zone)
      slots.push({
        date: formatDateParts(parts),
        time: formatTimeParts(parts),
        scheduledAt: date.toISOString(),
      })
    }
    return slots
  }

  for (let index = 0; index < count; index += 1) {
    const date =
      intervalUnit === 'days'
        ? addDaysToDateString(startDate, index * step)
        : addMonthsToDateString(startDate, index * step, anchorDay)
    slots.push({
      date,
      time: startTime,
      scheduledAt: zonedDateTimeToUtc(date, startTime, zone).toISOString(),
    })
  }
  return slots
}

export function buildScheduleSlots(config = {}) {
  if (config.scheduleMode === 'interval') return buildIntervalScheduleSlots(config)
  const { startDate, durationDays, dailyTimes, timeZone, timezone } = config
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
