import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Timer,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import AccountAvatar from '../AccountAvatar'
import Instagram from '../InstagramIcon'
import StoryPoster from '../StoryPoster'
import { builtInTemplates } from '../../data/builtInTemplates'
import { automationApi } from '../../utils/automationApi'
import { formatDateTime, formatDuration, formatInterval, todayLocalDate } from '../../utils/automationFormat'
import {
  INTERVAL_UNITS,
  buildIntervalSchedulePreview,
  nowInTimeZone,
} from '../../utils/automationSchedule'

const DURATION_PRESETS = [7, 10, 15, 30]
const MAX_TOTAL_STORIES = 300
const MAX_DURATION_DAYS = 365
const STEPS = [
  { id: 1, label: 'Content' },
  { id: 2, label: 'Design' },
  { id: 3, label: 'Schedule' },
]

const fieldClass =
  'h-10 w-full rounded-lg border border-line bg-card px-3 text-[12px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60'

function defaultForm(timezone) {
  return {
    name: '',
    topic: '',
    scheduleMode: 'daily',
    durationDays: 7,
    totalStories: 10,
    intervalValue: 10,
    intervalUnit: 'minutes',
    startMode: 'immediate',
    startDate: todayLocalDate(),
    startTime: '09:00',
    designMode: 'auto',
    templateId: '',
    dailyTimes: ['09:00'],
    timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    activate: true,
  }
}

function buildFormFromAutomation(automation, timezone) {
  return {
    name: automation.name || '',
    topic: automation.topic || '',
    scheduleMode: automation.scheduleMode === 'interval' ? 'interval' : 'daily',
    durationDays: automation.durationDays || 7,
    totalStories: automation.totalStories || 10,
    intervalValue: automation.intervalValue || 10,
    intervalUnit: automation.intervalUnit || 'minutes',
    startMode: automation.startMode === 'custom' ? 'custom' : 'immediate',
    startDate: automation.startDate || todayLocalDate(),
    startTime: automation.startTime || '09:00',
    designMode: automation.designMode === 'fixed' ? 'fixed' : 'auto',
    templateId: automation.templateId || '',
    dailyTimes: automation.dailyTimes?.length ? [...automation.dailyTimes] : ['09:00'],
    timezone: automation.timezone || timezone,
    activate: automation.status !== 'paused',
  }
}

function StepBadge({ step, current }) {
  const complete = current > step.id
  const active = current === step.id
  return (
    <span
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] ${
        active
          ? 'border-accent/40 bg-accent/10 text-accent'
          : complete
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-line bg-card text-faint'
      }`}
    >
      {complete ? <Check size={11} strokeWidth={2.6} /> : <span>{step.id}</span>}
      {step.label}
    </span>
  )
}

export default function AutomationWizard({
  open,
  initial = null,
  templates = builtInTemplates,
  timezone,
  account,
  onClose,
  onSaved,
}) {
  const [step, setStep] = useState(1)
  const [form, setForm] = useState(() => defaultForm(timezone))
  const [topics, setTopics] = useState([])
  const [planStale, setPlanStale] = useState(true)
  const [planLoading, setPlanLoading] = useState(false)
  const [planError, setPlanError] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const editing = Boolean(initial)
  const totalStories =
    form.scheduleMode === 'interval'
      ? Number(form.totalStories) || 0
      : (Number(form.durationDays) || 0) * (form.dailyTimes?.length || 0)

  const intervalPreview = useMemo(() => {
    if (form.scheduleMode !== 'interval') return []
    const start =
      form.startMode === 'immediate'
        ? nowInTimeZone(form.timezone || 'UTC')
        : { date: form.startDate, time: form.startTime }
    return buildIntervalSchedulePreview({
      startDate: start.date,
      startTime: start.time,
      totalStories: form.totalStories,
      intervalValue: form.intervalValue,
      intervalUnit: form.intervalUnit,
      timezone: form.timezone,
    })
  }, [
    form.scheduleMode,
    form.startMode,
    form.startDate,
    form.startTime,
    form.timezone,
    form.totalStories,
    form.intervalValue,
    form.intervalUnit,
  ])

  const estimatedCompletionAt = intervalPreview.at(-1)?.scheduledAt || null
  const templateList = useMemo(() => templates.slice(0, 6), [templates])
  const timezoneOptions = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone')
    } catch {
      return [
        'UTC',
        'Europe/London',
        'Europe/Paris',
        'America/New_York',
        'America/Los_Angeles',
        'Asia/Kolkata',
        'Asia/Tokyo',
        'Australia/Sydney',
      ]
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const nextForm = initial ? buildFormFromAutomation(initial, timezone) : defaultForm(timezone)
    // The wizard must reset whenever it opens for a different automation.
    // oxlint-disable-next-line react/set-state-in-effect
    setStep(1)
    setForm(nextForm)
    setTopics(
      initial?.contentPlan?.length
        ? initial.contentPlan.map((entry) => entry.topic)
        : [],
    )
    setPlanStale(!initial?.contentPlan?.length)
    setPlanLoading(false)
    setPlanError('')
    setSaving(false)
    setError('')
  }, [open, initial, timezone])

  if (!open) return null

  const update = (patch, { staleTopics = false } = {}) => {
    setForm((current) => ({ ...current, ...patch }))
    if (staleTopics) {
      setPlanStale(true)
      setPlanError('')
    }
    setError('')
  }

  function validateStep(target) {
    if (target >= 2) {
      if (form.topic.trim().length < 2) return 'Add a topic with at least 2 characters.'
    }
    if (target >= 3) {
      if (form.designMode === 'fixed' && !form.templateId) return 'Choose a template.'
      if (!form.timezone.trim()) return 'Choose a timezone.'
      if (form.scheduleMode === 'interval') {
        const count = Number(form.totalStories)
        if (!Number.isInteger(count) || count < 1 || count > MAX_TOTAL_STORIES) {
          return `Enter a whole number of Stories between 1 and ${MAX_TOTAL_STORIES}.`
        }
        const interval = Number(form.intervalValue)
        if (!Number.isInteger(interval) || interval < 1) {
          return 'Enter a whole-number publishing interval of at least 1.'
        }
        if (!INTERVAL_UNITS.some((unit) => unit.id === form.intervalUnit)) {
          return 'Choose a publishing interval unit.'
        }
        if (form.startMode === 'custom') {
          if (!form.startDate) return 'Choose a start date.'
          if (!form.startTime) return 'Choose a start time.'
        }
        if (!intervalPreview.length) return 'Check the start time and timezone for this schedule.'
      } else {
        const duration = Number(form.durationDays)
        if (
          !Number.isInteger(duration) ||
          duration < 1 ||
          duration > MAX_DURATION_DAYS
        ) {
          return `Choose a duration between 1 and ${MAX_DURATION_DAYS} days.`
        }
        if (!form.startDate) return 'Choose a start date.'
        if (!form.dailyTimes.length) return 'Add at least one daily publishing time.'
      }
    }
    return ''
  }

  function goNext() {
    const message = validateStep(step + 1)
    if (message) {
      setError(message)
      return
    }
    setStep((current) => Math.min(3, current + 1))
  }

  function addTime() {
    update({ dailyTimes: [...form.dailyTimes, '12:00'] }, { staleTopics: true })
  }

  function updateTime(index, value) {
    const next = form.dailyTimes.map((entry, entryIndex) => (entryIndex === index ? value : entry))
    update({ dailyTimes: next })
  }

  function removeTime(index) {
    update(
      { dailyTimes: form.dailyTimes.filter((_, entryIndex) => entryIndex !== index) },
      { staleTopics: true },
    )
  }

  function schedulePayload() {
    if (form.scheduleMode === 'interval') {
      const start =
        form.startMode === 'immediate'
          ? nowInTimeZone(form.timezone || 'UTC')
          : { date: form.startDate, time: form.startTime }
      return {
        scheduleMode: 'interval',
        totalStories: Number(form.totalStories),
        intervalValue: Number(form.intervalValue),
        intervalUnit: form.intervalUnit,
        startMode: form.startMode,
        startDate: start.date,
        startTime: start.time,
        timezone: form.timezone,
      }
    }
    return {
      scheduleMode: 'daily',
      durationDays: Number(form.durationDays),
      dailyTimes: form.dailyTimes,
      startDate: form.startDate,
      timezone: form.timezone,
    }
  }

  async function generatePlan() {
    const message = validateStep(3)
    if (message) {
      setError(message)
      return
    }
    setPlanLoading(true)
    setPlanError('')
    setError('')
    try {
      const result = await automationApi.plan({
        name: form.name,
        topic: form.topic,
        ...schedulePayload(),
        designMode: form.designMode,
        templateId: form.designMode === 'fixed' ? form.templateId : null,
      })
      setTopics(result.topics || [])
      setPlanStale(false)
    } catch (planFailure) {
      setPlanError(planFailure.message)
    } finally {
      setPlanLoading(false)
    }
  }

  async function save() {
    const message = validateStep(3)
    if (message) {
      setError(message)
      return
    }
    if (!topics.length || planStale) {
      setError('Generate a fresh content plan before saving this automation.')
      return
    }
    if (topics.length !== totalStories) {
      setError(`The content plan needs exactly ${totalStories} topics. Regenerate it.`)
      return
    }

    setSaving(true)
    setError('')
    const payload = {
      name: form.name,
      topic: form.topic,
      ...schedulePayload(),
      designMode: form.designMode,
      templateId: form.designMode === 'fixed' ? form.templateId : null,
      activate: form.activate,
      topics: topics.map((entry) => entry.trim()).filter(Boolean),
    }
    try {
      const result = editing
        ? await automationApi.update(initial.id, payload)
        : await automationApi.create(payload)
      onSaved?.(result)
    } catch (saveFailure) {
      setError(saveFailure.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="automation-wizard-title"
        className="my-4 w-full max-w-[920px] overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
              {editing ? 'Edit automation' : 'New automation'}
            </p>
            <h2
              id="automation-wizard-title"
              className="mt-1 text-[20px] font-medium tracking-[-0.03em] text-ink"
            >
              {editing ? initial.name : 'Automation Studio'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wizard"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3 sm:px-6">
          {STEPS.map((entry) => (
            <StepBadge key={entry.id} step={entry} current={step} />
          ))}
        </div>

        <div className="max-h-[calc(100vh-15rem)] overflow-y-auto px-5 py-5 sm:px-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="automation-name">
                  Automation name
                </label>
                <input
                  id="automation-name"
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                  placeholder="Morning nature facts"
                  className={`${fieldClass} mt-2`}
                  maxLength={80}
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="automation-topic">
                  Topic
                </label>
                <input
                  id="automation-topic"
                  value={form.topic}
                  onChange={(event) => update({ topic: event.target.value }, { staleTopics: true })}
                  placeholder="Ocean conservation"
                  className={`${fieldClass} mt-2`}
                  maxLength={120}
                />
                <p className="mt-2 text-[11px] leading-5 text-muted">
                  Every Story in this automation explores a distinct angle on this topic.
                </p>
              </div>
              <div className="rounded-xl border border-line bg-card px-4 py-3 text-[12px] text-muted">
                Choose how often this automation publishes in the Schedule step. You will plan{' '}
                {totalStories} distinct {totalStories === 1 ? 'Story' : 'Stories'} before saving.
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => update({ designMode: 'auto', templateId: '' })}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    form.designMode === 'auto'
                      ? 'border-accent/50 bg-accent/[0.07]'
                      : 'border-line bg-card hover:border-accent/30'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                    <Wand2 size={16} strokeWidth={1.9} className="text-accent" />
                    Automatic AI Design (default)
                  </span>
                  <span className="mt-2 block text-[11px] leading-5 text-muted">
                    The existing design engine selects a template, palette and relevant assets for
                    each topic automatically.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => update({ designMode: 'fixed' })}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    form.designMode === 'fixed'
                      ? 'border-accent/50 bg-accent/[0.07]'
                      : 'border-line bg-card hover:border-accent/30'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                    <Sparkles size={16} strokeWidth={1.9} className="text-accent" />
                    Fixed Template
                  </span>
                  <span className="mt-2 block text-[11px] leading-5 text-muted">
                    Keep one selected template for every Story while the content and layout-safe text fitting still adapt to each topic.
                  </span>
                </button>
              </div>

              {form.designMode === 'fixed' && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Choose template</p>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {templateList.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => update({ templateId: template.id })}
                        className={`overflow-hidden rounded-xl border text-left transition-colors ${
                          form.templateId === template.id
                            ? 'border-accent/60 ring-1 ring-accent/40'
                            : 'border-line hover:border-accent/30'
                        }`}
                      >
                        <span className="pointer-events-none block aspect-[9/16] w-full bg-workspace">
                          <StoryPoster design={template.document} />
                        </span>
                        <span className="block border-t border-line bg-card px-3 py-2 text-[11px] text-ink">
                          {template.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Scheduling mode</p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => update({ scheduleMode: 'daily' }, { staleTopics: true })}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      form.scheduleMode === 'daily'
                        ? 'border-accent/50 bg-accent/[0.07]'
                        : 'border-line bg-card hover:border-accent/30'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                      <CalendarClock size={16} strokeWidth={1.9} className="text-accent" />
                      Daily Schedule
                    </span>
                    <span className="mt-2 block text-[11px] leading-5 text-muted">
                      Preserve one or more fixed daily publishing times across a number of days.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ scheduleMode: 'interval' }, { staleTopics: true })}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      form.scheduleMode === 'interval'
                        ? 'border-accent/50 bg-accent/[0.07]'
                        : 'border-line bg-card hover:border-accent/30'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                      <Timer size={16} strokeWidth={1.9} className="text-accent" />
                      Interval Schedule
                    </span>
                    <span className="mt-2 block text-[11px] leading-5 text-muted">
                      Publish an exact number of Stories at a custom minute, hour, day or month
                      interval.
                    </span>
                  </button>
                </div>
              </div>

              {form.scheduleMode === 'daily' ? (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Duration</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {DURATION_PRESETS.map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => update({ durationDays: days }, { staleTopics: true })}
                          className={`rounded-lg border px-3 py-2.5 text-[12px] transition-colors ${
                            Number(form.durationDays) === days
                              ? 'border-accent/50 bg-accent/10 text-accent'
                              : 'border-line bg-card text-muted hover:text-ink'
                          }`}
                        >
                          {formatDuration(days)}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label
                        className="text-[11px] text-muted"
                        htmlFor="automation-custom-duration"
                      >
                        Custom duration (days)
                      </label>
                      <input
                        id="automation-custom-duration"
                        type="number"
                        min={1}
                        max={MAX_DURATION_DAYS}
                        value={form.durationDays}
                        onChange={(event) =>
                          update({ durationDays: event.target.value }, { staleTopics: true })
                        }
                        className={`${fieldClass} w-28`}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="automation-start">
                        Start date
                      </label>
                      <input
                        id="automation-start"
                        type="date"
                        value={form.startDate}
                        min={todayLocalDate()}
                        onChange={(event) => update({ startDate: event.target.value })}
                        className={`${fieldClass} mt-2`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="automation-timezone">
                        Timezone
                      </label>
                      <input
                        id="automation-timezone"
                        value={form.timezone}
                        list="automation-timezones"
                        onChange={(event) => update({ timezone: event.target.value })}
                        className={`${fieldClass} mt-2`}
                      />
                      <datalist id="automation-timezones">
                        {timezoneOptions.map((zone) => (
                          <option key={zone} value={zone} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Daily publishing times</p>
                      <button
                        type="button"
                        onClick={addTime}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[11px] text-muted hover:text-ink"
                      >
                        <Plus size={13} strokeWidth={2.2} />
                        Add time
                      </button>
                    </div>
                    <div className="mt-2 space-y-2">
                      {form.dailyTimes.map((time, index) => (
                        <div key={`${index}-${time}`} className="flex items-center gap-2">
                          <input
                            type="time"
                            value={time}
                            onChange={(event) => updateTime(index, event.target.value)}
                            className={fieldClass}
                            aria-label={`Daily time ${index + 1}`}
                          />
                          <button
                            type="button"
                            onClick={() => removeTime(index)}
                            disabled={form.dailyTimes.length === 1}
                            aria-label={`Remove time ${time}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-red-300 disabled:opacity-40"
                          >
                            <Trash2 size={14} strokeWidth={1.9} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        className="text-[10px] uppercase tracking-[0.16em] text-faint"
                        htmlFor="automation-total-stories"
                      >
                        Total number of Stories
                      </label>
                      <input
                        id="automation-total-stories"
                        type="number"
                        min={1}
                        max={MAX_TOTAL_STORIES}
                        value={form.totalStories}
                        onChange={(event) =>
                          update({ totalStories: event.target.value }, { staleTopics: true })
                        }
                        className={`${fieldClass} mt-2`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="automation-timezone">
                        Timezone
                      </label>
                      <input
                        id="automation-timezone"
                        value={form.timezone}
                        list="automation-timezones"
                        onChange={(event) => update({ timezone: event.target.value })}
                        className={`${fieldClass} mt-2`}
                      />
                      <datalist id="automation-timezones">
                        {timezoneOptions.map((zone) => (
                          <option key={zone} value={zone} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        className="text-[10px] uppercase tracking-[0.16em] text-faint"
                        htmlFor="automation-interval-value"
                      >
                        Publishing interval
                      </label>
                      <input
                        id="automation-interval-value"
                        type="number"
                        min={1}
                        value={form.intervalValue}
                        onChange={(event) => update({ intervalValue: event.target.value })}
                        className={`${fieldClass} mt-2`}
                      />
                    </div>
                    <div>
                      <label
                        className="text-[10px] uppercase tracking-[0.16em] text-faint"
                        htmlFor="automation-interval-unit"
                      >
                        Interval unit
                      </label>
                      <select
                        id="automation-interval-unit"
                        value={form.intervalUnit}
                        onChange={(event) => update({ intervalUnit: event.target.value })}
                        className={`${fieldClass} mt-2`}
                      >
                        {INTERVAL_UNITS.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Start</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => update({ startMode: 'immediate' })}
                        className={`rounded-lg border px-3 py-2.5 text-left text-[12px] transition-colors ${
                          form.startMode === 'immediate'
                            ? 'border-accent/50 bg-accent/10 text-accent'
                            : 'border-line bg-card text-muted hover:text-ink'
                        }`}
                      >
                        <span className="block text-ink">Start immediately</span>
                        <span className="mt-1 block text-[10px] text-muted">
                          The first Story is scheduled as soon as the automation is saved.
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => update({ startMode: 'custom' })}
                        className={`rounded-lg border px-3 py-2.5 text-left text-[12px] transition-colors ${
                          form.startMode === 'custom'
                            ? 'border-accent/50 bg-accent/10 text-accent'
                            : 'border-line bg-card text-muted hover:text-ink'
                        }`}
                      >
                        <span className="block text-ink">Custom start</span>
                        <span className="mt-1 block text-[10px] text-muted">
                          Choose an exact start date and time in the selected timezone.
                        </span>
                      </button>
                    </div>
                    {form.startMode === 'custom' && (
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            className="text-[10px] uppercase tracking-[0.16em] text-faint"
                            htmlFor="automation-interval-start"
                          >
                            Start date
                          </label>
                          <input
                            id="automation-interval-start"
                            type="date"
                            value={form.startDate}
                            min={todayLocalDate()}
                            onChange={(event) => update({ startDate: event.target.value })}
                            className={`${fieldClass} mt-2`}
                          />
                        </div>
                        <div>
                          <label
                            className="text-[10px] uppercase tracking-[0.16em] text-faint"
                            htmlFor="automation-interval-start-time"
                          >
                            Start time
                          </label>
                          <input
                            id="automation-interval-start-time"
                            type="time"
                            value={form.startTime}
                            onChange={(event) => update({ startTime: event.target.value })}
                            className={`${fieldClass} mt-2`}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-3 rounded-xl border border-line bg-card px-4 py-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.14em] text-faint">First Story</p>
                      <p className="mt-1 text-[12px] text-ink">
                        {formatDateTime(intervalPreview[0]?.scheduledAt, form.timezone)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.14em] text-faint">
                        Estimated completion
                      </p>
                      <p className="mt-1 text-[12px] text-ink">
                        {formatDateTime(estimatedCompletionAt, form.timezone)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[12px] font-medium text-ink">
                          Preview of scheduled publications
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          {totalStories} Stories · {formatInterval(form.intervalValue, form.intervalUnit)}{' '}
                          apart
                        </p>
                      </div>
                    </div>
                    <ol className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {intervalPreview.map((slot, index) => (
                        <li
                          key={`${index}-${slot.scheduledAt}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2 text-[11px]"
                        >
                          <span className="text-faint">Story {index + 1}</span>
                          <span className="text-ink">
                            {formatDateTime(slot.scheduledAt, form.timezone)}
                          </span>
                        </li>
                      ))}
                      {!intervalPreview.length && (
                        <li className="rounded-lg border border-line bg-panel px-3 py-2 text-[11px] text-muted">
                          Choose a valid start and interval to preview the schedule.
                        </li>
                      )}
                    </ol>
                  </div>
                </>
              )}

              <div className="grid gap-3 rounded-xl border border-line bg-card px-4 py-3 sm:grid-cols-2">
                <div className="flex items-center gap-2.5">
                  <AccountAvatar account={account} size={28} />
                  <div className="min-w-0">
                    <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Publishing to</p>
                    <p className="flex items-center gap-1 truncate text-[12px] text-ink">
                      <Instagram size={10} strokeWidth={2} />
                      @{account?.username || 'instagram'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-panel text-muted">
                    <CalendarClock size={14} strokeWidth={1.9} />
                  </span>
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Schedule</p>
                    <p className="text-[12px] text-ink">
                      {form.scheduleMode === 'interval'
                        ? `${totalStories} Stories · ${formatInterval(
                            form.intervalValue,
                            form.intervalUnit,
                          )} apart`
                        : `${formatDuration(form.durationDays)} · ${totalStories} Stories`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-medium text-ink">Content plan</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {topics.length
                        ? `${topics.length} topics ready. Edit any topic before saving.`
                        : 'Generate one distinct topic for every scheduled Story.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={generatePlan}
                    disabled={planLoading}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 text-[11px] text-accent hover:bg-accent/15 disabled:cursor-wait disabled:opacity-60"
                  >
                    {planLoading ? (
                      <LoaderCircle size={13} className="animate-spin" strokeWidth={2} />
                    ) : topics.length ? (
                      <RefreshCw size={13} strokeWidth={2} />
                    ) : (
                      <Sparkles size={13} strokeWidth={2} />
                    )}
                    {planLoading ? 'Generating…' : topics.length ? 'Regenerate plan' : 'Generate content plan'}
                  </button>
                </div>

                {planStale && topics.length > 0 && (
                  <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    The topic or scheduled Story count changed. Regenerate the plan before saving.
                  </p>
                )}
                {planError && (
                  <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                    {planError}
                  </p>
                )}

                {topics.length > 0 && (
                  <ol className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                    {topics.map((topic, index) => (
                      <li key={index} className="flex items-center gap-2">
                        <span className="w-6 shrink-0 text-right text-[10px] text-faint">{index + 1}</span>
                        <input
                          value={topic}
                          onChange={(event) => {
                            const next = topics.map((entry, entryIndex) =>
                              entryIndex === index ? event.target.value : entry,
                            )
                            setTopics(next)
                            setPlanStale(false)
                          }}
                          className={fieldClass}
                          aria-label={`Topic ${index + 1}`}
                          maxLength={120}
                        />
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-line bg-card px-4 py-3">
                <input
                  type="checkbox"
                  checked={form.activate}
                  onChange={(event) => update({ activate: event.target.checked })}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  <span className="block text-[12px] text-ink">Activate this automation</span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    The scheduler will prepare each Story about five minutes early and publish at
                    the scheduled time.
                  </span>
                </span>
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-h-5 text-[11px] text-red-300">{error}</div>
          <div className="flex items-center justify-end gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((current) => current - 1)}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-card px-4 text-[12px] text-muted hover:text-ink"
              >
                <ArrowLeft size={14} strokeWidth={2} />
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[12px] font-medium text-white hover:brightness-95"
              >
                Continue
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[12px] font-medium text-white hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
              >
                {saving && <LoaderCircle size={14} className="animate-spin" strokeWidth={2} />}
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create automation'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
