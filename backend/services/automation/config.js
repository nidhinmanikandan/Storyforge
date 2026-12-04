import { builtInTemplates } from '../../../src/data/builtInTemplates.js'
import { isValidDateString, isValidTimeZone, todayInTimeZone } from './time.js'

export const DURATION_PRESETS = [7, 10, 15, 30]
export const MAX_DAILY_TIMES = 10
export const MAX_TOTAL_STORIES = 300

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
  const durationDays = Number(source.durationDays ?? source.duration)
  if (!DURATION_PRESETS.includes(durationDays)) {
    throw automationError(
      `Duration must be one of ${DURATION_PRESETS.join(', ')} days.`,
      400,
      'INVALID_DURATION',
    )
  }

  const timeZone =
    typeof source.timezone === 'string' && source.timezone.trim()
      ? source.timezone.trim()
      : defaultTimeZone
  if (!isValidTimeZone(timeZone)) {
    throw automationError('Choose a valid IANA timezone.', 400, 'INVALID_TIMEZONE')
  }

  const dailyTimes = normalizeDailyTimes(source.dailyTimes)
  const totalStories = durationDays * dailyTimes.length
  if (totalStories > MAX_TOTAL_STORIES) {
    throw automationError(
      `This schedule creates ${totalStories} Stories. Reduce the duration or daily times to stay under ${MAX_TOTAL_STORIES}.`,
      400,
      'TOO_MANY_STORIES',
    )
  }

  const startDate =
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
    durationDays,
    dailyTimes,
    timezone: timeZone,
    startDate,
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
