import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildIntervalSchedulePreview,
  nowInTimeZone,
} from '../src/utils/automationSchedule.js'
import {
  formatCadence,
  formatInterval,
} from '../src/utils/automationFormat.js'

test('interval preview calculates minutes, hours, days and months', () => {
  const minutes = buildIntervalSchedulePreview({
    startDate: '2026-12-04',
    startTime: '09:00',
    totalStories: 3,
    intervalValue: 10,
    intervalUnit: 'minutes',
    timezone: 'UTC',
  })
  assert.deepEqual(
    minutes.map((slot) => slot.scheduledAt),
    ['2026-12-04T09:00:00.000Z', '2026-12-04T09:10:00.000Z', '2026-12-04T09:20:00.000Z'],
  )

  const hours = buildIntervalSchedulePreview({
    startDate: '2026-12-04',
    startTime: '09:00',
    totalStories: 2,
    intervalValue: 2,
    intervalUnit: 'hours',
    timezone: 'UTC',
  })
  assert.deepEqual(
    hours.map((slot) => slot.scheduledAt),
    ['2026-12-04T09:00:00.000Z', '2026-12-04T11:00:00.000Z'],
  )

  const days = buildIntervalSchedulePreview({
    startDate: '2024-02-28',
    startTime: '09:00',
    totalStories: 3,
    intervalValue: 1,
    intervalUnit: 'days',
    timezone: 'UTC',
  })
  assert.deepEqual(
    days.map((slot) => slot.date),
    ['2024-02-28', '2024-02-29', '2024-03-01'],
  )

  const months = buildIntervalSchedulePreview({
    startDate: '2024-01-31',
    startTime: '09:00',
    totalStories: 4,
    intervalValue: 1,
    intervalUnit: 'months',
    timezone: 'UTC',
  })
  assert.deepEqual(
    months.map((slot) => slot.date),
    ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30'],
  )
})

test('interval preview handles timezones and invalid input safely', () => {
  const slots = buildIntervalSchedulePreview({
    startDate: '2026-01-15',
    startTime: '09:00',
    totalStories: 2,
    intervalValue: 1,
    intervalUnit: 'days',
    timezone: 'America/New_York',
  })
  assert.deepEqual(
    slots.map((slot) => slot.scheduledAt),
    ['2026-01-15T14:00:00.000Z', '2026-01-16T14:00:00.000Z'],
  )

  assert.deepEqual(
    buildIntervalSchedulePreview({
      startDate: 'not-a-date',
      startTime: '09:00',
      totalStories: 2,
      intervalValue: 1,
      intervalUnit: 'days',
      timezone: 'UTC',
    }),
    [],
  )

  const now = nowInTimeZone('America/New_York', new Date('2026-12-04T14:30:00Z'))
  assert.deepEqual(now, { date: '2026-12-04', time: '09:30' })
})

test('cadence formatting supports both scheduling modes', () => {
  assert.equal(formatInterval(10, 'minutes'), '10 minutes')
  assert.equal(formatInterval(1, 'month'), '1 month')
  assert.equal(
    formatCadence({
      scheduleMode: 'interval',
      totalStories: 20,
      intervalValue: 2,
      intervalUnit: 'hours',
    }),
    '20 Stories every 2 hours',
  )
  assert.equal(
    formatCadence({
      scheduleMode: 'daily',
      durationDays: 7,
      dailyTimes: ['09:00', '18:00'],
    }),
    '7 days · 09:00, 18:00',
  )
})
