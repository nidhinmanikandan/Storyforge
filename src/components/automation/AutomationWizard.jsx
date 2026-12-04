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
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import AccountAvatar from '../AccountAvatar'
import Instagram from '../InstagramIcon'
import StoryPoster from '../StoryPoster'
import { builtInTemplates } from '../../data/builtInTemplates'
import { automationApi } from '../../utils/automationApi'
import { formatDuration, todayLocalDate } from '../../utils/automationFormat'

const DURATION_PRESETS = [7, 10, 15, 30]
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
    durationDays: 7,
    designMode: 'auto',
    templateId: '',
    startDate: todayLocalDate(),
    dailyTimes: ['09:00'],
    timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    activate: true,
  }
}

function buildFormFromAutomation(automation, timezone) {
  return {
    name: automation.name || '',
    topic: automation.topic || '',
    durationDays: automation.durationDays || 7,
    designMode: automation.designMode === 'fixed' ? 'fixed' : 'auto',
    templateId: automation.templateId || '',
    startDate: automation.startDate || todayLocalDate(),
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
  const totalStories = (Number(form.durationDays) || 0) * (form.dailyTimes?.length || 0)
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
      if (!DURATION_PRESETS.includes(Number(form.durationDays))) return 'Choose a duration.'
    }
    if (target >= 3) {
      if (form.designMode === 'fixed' && !form.templateId) return 'Choose a template.'
      if (!form.startDate) return 'Choose a start date.'
      if (!form.dailyTimes.length) return 'Add at least one daily publishing time.'
      if (!form.timezone.trim()) return 'Choose a timezone.'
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
        durationDays: Number(form.durationDays),
        dailyTimes: form.dailyTimes,
        timezone: form.timezone,
        startDate: form.startDate,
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
      durationDays: Number(form.durationDays),
      dailyTimes: form.dailyTimes,
      timezone: form.timezone,
      startDate: form.startDate,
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
              </div>
              <div className="rounded-xl border border-line bg-card px-4 py-3 text-[12px] text-muted">
                {totalStories} total Stories will be planned for this automation.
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
                    Intelligent design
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
                    Fixed template
                  </span>
                  <span className="mt-2 block text-[11px] leading-5 text-muted">
                    Keep one of the existing built-in templates and swap in the generated content.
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
                      {formatDuration(form.durationDays)} · {totalStories} Stories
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
                    The topic, duration or daily times changed. Regenerate the plan before saving.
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
