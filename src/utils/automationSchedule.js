// Client-side mirror of the backend interval schedule math so the wizard can
// show a live preview before anything is saved. Keep the calendar/month rules
// identical to backend/services/automation/time.js.

export const INTERVAL_UNITS = [
  { id: 'minutes', label: 'Minutes', singular: 'minute' },
  { id: 'hours', label: 'Hours', singular: 'hour' },
  { id: 'days', label: 'Days', singular: 'day' },
  { id: 'months', label: 'Months', singular: 'month' },
]

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isValidScheduleDate(value) {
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

export function isValidScheduleTime(value) {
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

export function zonedDateTimeToUtc(dateString, timeString, timeZone) {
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

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatDateParts(parts) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

function formatTimeParts(parts) {
  return `${pad(parts.hour)}:${pad(parts.minute)}`
}

export function nowInTimeZone(timeZone, now = new Date()) {
  try {
    const parts = zonedParts(now, timeZone || 'UTC')
    return { date: formatDateParts(parts), time: formatTimeParts(parts) }
  } catch {
    const parts = zonedParts(now, 'UTC')
    return { date: formatDateParts(parts), time: formatTimeParts(parts) }
  }
}

function addDaysToDateString(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + Number(days || 0))
  return date.toISOString().slice(0, 10)
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

function addMonthsToDateString(dateString, months, anchorDay) {
  const [year, month, day] = dateString.split('-').map(Number)
  const originalDay = Number.isInteger(anchorDay) ? anchorDay : day
  const totalMonths = year * 12 + (month - 1) + Number(months || 0)
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const targetDay = Math.min(originalDay, daysInMonth(targetYear, targetMonth))
  return `${String(targetYear).padStart(4, '0')}-${pad(targetMonth + 1)}-${pad(targetDay)}`
}

export function buildIntervalSchedulePreview({
  startDate,
  startTime,
  totalStories,
  intervalValue,
  intervalUnit,
  timezone,
}) {
  if (
    !isValidScheduleDate(startDate) ||
    !isValidScheduleTime(startTime) ||
    !timezone
  ) {
    return []
  }
  const count = Math.max(0, Math.floor(Number(totalStories) || 0))
  const step = Math.max(1, Math.floor(Number(intervalValue) || 1))
  const anchorDay = Number(startDate.split('-')[2])
  const slots = []

  try {
    if (intervalUnit === 'minutes' || intervalUnit === 'hours') {
      const start = zonedDateTimeToUtc(startDate, startTime, timezone)
      const unitMs = intervalUnit === 'minutes' ? 60_000 : 3_600_000
      for (let index = 0; index < count; index += 1) {
        const date = new Date(start.getTime() + index * step * unitMs)
        const parts = zonedParts(date, timezone)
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
        scheduledAt: zonedDateTimeToUtc(date, startTime, timezone).toISOString(),
      })
    }
  } catch {
    return []
  }
  return slots
}
