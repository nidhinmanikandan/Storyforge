import { builtInTemplates } from '../../../src/data/builtInTemplates.js'
import {
  INTERVAL_UNITS,
  buildIntervalScheduleSlots,
  formatDateParts,
  formatTimeParts,
  getZonedParts,
  isValidDateString,
  isValidTimeString,
  isValidTimeZone,
  todayInTimeZone,
  zonedDateTimeToUtc,
} from './time.js'

export const DURATION_PRESETS = [7, 10, 15, 30]
export const MAX_DAILY_TIMES = 10
export const MAX_TOTAL_STORIES = 300
export const MAX_DURATION_DAYS = 365
export const MAX_INTERVAL_VALUE = 100000
// Instagram limits API-published content per rolling 24-hour window. Keep the
// same guard for interval schedules so a very short cadence cannot queue more
// Stories than the account is allowed to publish.
export const MAX_PUBLISHES_PER_24H = 100

export const TEMPLATE_IDS = new Set(builtInTemplates.map((template) => template.id))

export function automationError(message, status, code) {
  const error = new Error(message)
  error.status = status
  error.code = code
  return error
}

function cleanText(value, max) {
  if (typeof value !== 'string') return ''
  return Array.from(value)
    .map((character) => {
      const codePoint = character.codePointAt(0)
      return codePoint < 32 || character === '<' || character === '>' ? ' ' : character
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function normalizeDailyTimes(raw) {
  if (!Array.isArray(raw)) {
    throw automationError('Add at least one daily publishing time.', 400, 'INVALID_DAILY_TIMES')
  }
  const values = []
  for (const entry of raw) {
    if (typeof entry !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.trim())) {
      throw automationError('Daily times must use the 24-hour HH:mm format.', 400, 'INVALID_DAILY_TIME')
    }
    const value = entry.trim()
    if (!values.includes(value)) values.push(value)
  }
  if (!values.length) {
    throw automationError('Add at least one daily publishing time.', 400, 'INVALID_DAILY_TIMES')
  }
  if (values.length > MAX_DAILY_TIMES) {
    throw automationError(
      `Use no more than ${MAX_DAILY_TIMES} daily publishing times.`,
      400,
      'TOO_MANY_DAILY_TIMES',
    )
  }
  return values.sort()
}

function enforcePublishingLimit(slots) {
  const windowMs = 24 * 60 * 60 * 1000
  const times = slots.map((slot) => Date.parse(slot.scheduledAt)).sort((a, b) => a - b)
  let windowStart = 0
  for (let index = 0; index < times.length; index += 1) {
    while (times[index] - times[windowStart] >= windowMs) windowStart += 1
    if (index - windowStart + 1 > MAX_PUBLISHES_PER_24H) {
      throw automationError(
        `This cadence would publish more than ${MAX_PUBLISHES_PER_24H} Stories in 24 hours. Increase the interval or reduce the number of Stories.`,
        400,
        'PUBLISHING_LIMIT_EXCEEDED',
      )
    }
  }
}

export function sanitizeAutomationConfig(
  raw,
  { now = new Date(), defaultTimeZone = 'UTC', allowPastStart = false } = {},
) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const topic = cleanText(source.topic, 120)
  if (topic.length < 2) {
    throw automationError('Add a topic for the automation.', 400, 'INVALID_TOPIC')
  }

  const name = cleanText(source.name, 80) || `${topic.slice(0, 60)} automation`
  const scheduleMode =
    source.scheduleMode === 'interval' || source.scheduleMode === 'daily'
      ? source.scheduleMode
      : 'daily'

  const timeZone =
    typeof source.timezone === 'string' && source.timezone.trim()
      ? source.timezone.trim()
      : defaultTimeZone
  if (!isValidTimeZone(timeZone)) {
    throw automationError('Choose a valid IANA timezone.', 400, 'INVALID_TIMEZONE')
  }

  let durationDays = null
  let dailyTimes = []
  let intervalValue = null
  let intervalUnit = null
  let startMode = null
  let startTime = null
  let startDate
  let totalStories

  if (scheduleMode === 'interval') {
    totalStories = Number(source.totalStories)
    if (!Number.isInteger(totalStories) || totalStories < 1) {
      throw automationError(
        'Enter the total number of Stories to publish.',
        400,
        'INVALID_TOTAL_STORIES',
      )
    }
    if (totalStories > MAX_TOTAL_STORIES) {
      throw automationError(
        `Use no more than ${MAX_TOTAL_STORIES} Stories per automation.`,
        400,
        'TOO_MANY_STORIES',
      )
    }

    intervalValue = Number(source.intervalValue)
    if (
      !Number.isInteger(intervalValue) ||
      intervalValue < 1 ||
      intervalValue > MAX_INTERVAL_VALUE
    ) {
      throw automationError(
        `The publishing interval must be a whole number between 1 and ${MAX_INTERVAL_VALUE}.`,
        400,
        'INVALID_INTERVAL_VALUE',
      )
    }

    intervalUnit = typeof source.intervalUnit === 'string' ? source.intervalUnit.trim() : ''
    if (!INTERVAL_UNITS.includes(intervalUnit)) {
      throw automationError(
        'Choose Minutes, Hours, Days or Months for the interval.',
        400,
        'INVALID_INTERVAL_UNIT',
      )
    }

    const inferredCustomStart =
      source.startMode === undefined &&
      typeof source.startDate === 'string' &&
      source.startDate.trim() &&
      typeof source.startTime === 'string' &&
      source.startTime.trim()
    startMode =
      source.startMode === 'custom' || (source.startMode !== 'immediate' && inferredCustomStart)
        ? 'custom'
        : 'immediate'
    if (startMode === 'immediate') {
      const parts = getZonedParts(now, timeZone)
      startDate = formatDateParts(parts)
      startTime = formatTimeParts(parts)
    } else {
      startDate =
        typeof source.startDate === 'string' && source.startDate.trim()
          ? source.startDate.trim()
          : todayInTimeZone(timeZone, now)
      startTime =
        typeof source.startTime === 'string' && source.startTime.trim()
          ? source.startTime.trim()
          : ''
      if (!isValidDateString(startDate)) {
        throw automationError('Choose a valid start date.', 400, 'INVALID_START_DATE')
      }
      if (!isValidTimeString(startTime)) {
        throw automationError('Choose a valid start time.', 400, 'INVALID_START_TIME')
      }
      const startAt = zonedDateTimeToUtc(startDate, startTime, timeZone)
      if (!allowPastStart && startAt.getTime() < now.getTime()) {
        throw automationError(
          'The first Story cannot be scheduled in the past.',
          400,
          'START_DATE_IN_PAST',
        )
      }
    }

    const slots = buildIntervalScheduleSlots({
      startDate,
      startTime,
      totalStories,
      intervalValue,
      intervalUnit,
      timeZone,
    })
    enforcePublishingLimit(slots)
  } else {
    durationDays = Number(source.durationDays ?? source.duration)
    if (
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > MAX_DURATION_DAYS
    ) {
      throw automationError(
        `Duration must be a whole number of days between 1 and ${MAX_DURATION_DAYS}.`,
        400,
        'INVALID_DURATION',
      )
    }

    dailyTimes = normalizeDailyTimes(source.dailyTimes)
    totalStories = durationDays * dailyTimes.length
    if (totalStories > MAX_TOTAL_STORIES) {
      throw automationError(
        `This schedule creates ${totalStories} Stories. Reduce the duration or daily times to stay under ${MAX_TOTAL_STORIES}.`,
        400,
        'TOO_MANY_STORIES',
      )
    }

    startDate =
      typeof source.startDate === 'string' && source.startDate.trim()
        ? source.startDate.trim()
        : todayInTimeZone(timeZone, now)
    if (!isValidDateString(startDate)) {
      throw automationError('Choose a valid start date.', 400, 'INVALID_START_DATE')
    }
    // New automations cannot start in the past. Updates may keep an existing
    // start date so an active campaign can be edited; elapsed slots are then
    // recorded as missed by the job builder.
    if (!allowPastStart && startDate < todayInTimeZone(timeZone, now)) {
      throw automationError('The start date cannot be in the past.', 400, 'START_DATE_IN_PAST')
    }
  }

  const designMode = source.designMode === 'fixed' ? 'fixed' : 'auto'
  let templateId = null
  if (designMode === 'fixed') {
    templateId = typeof source.templateId === 'string' ? source.templateId : ''
    if (!TEMPLATE_IDS.has(templateId)) {
      throw automationError('Choose an available design template.', 400, 'INVALID_TEMPLATE')
    }
  }

  return {
    name,
    topic,
    scheduleMode,
    durationDays,
    dailyTimes,
    intervalValue,
    intervalUnit,
    startMode,
    startDate,
    startTime,
    timezone: timeZone,
    designMode,
    templateId,
    totalStories,
  }
}

export function sanitizeAccount(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const id = typeof source.id === 'string' ? source.id.trim().slice(0, 120) : ''
  if (!id) {
    throw automationError('Connect an Instagram account first.', 401, 'AUTH_REQUIRED')
  }
  return {
    id,
    username: typeof source.username === 'string' ? source.username.trim().slice(0, 80) : '',
  }
}
