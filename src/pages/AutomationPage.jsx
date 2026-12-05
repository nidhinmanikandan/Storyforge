import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  History,
  LoaderCircle,
  Plus,
  Send,
  Workflow,
  X,
} from 'lucide-react'
import AutomationNavbar from '../components/automation/AutomationNavbar'
import AutomationSidebar from '../components/automation/AutomationSidebar'
import AutomationWizard from '../components/automation/AutomationWizard'
import SummaryCard from '../components/automation/SummaryCard'
import WorkflowList from '../components/automation/WorkflowList'
import { useAuth } from '../auth/AuthContext'
import { automationApi } from '../utils/automationApi'
import {
  formatDateTime,
  statusClass,
  statusLabel,
} from '../utils/automationFormat'

const TABS = [
  { id: 'automations', label: 'Automations' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'history', label: 'History' },
]

function DetailModal({ detail, loading, error, onClose, onDryRun, dryRunBusy }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="automation-detail-title"
        className="my-4 w-full max-w-[760px] rounded-2xl border border-line bg-panel shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-accent">Automation details</p>
            <h2 id="automation-detail-title" className="mt-1 text-[20px] font-medium tracking-[-0.03em]">
              {detail?.automation?.name || 'Loading…'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>
        <div className="px-5 py-5">
          {loading && (
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <LoaderCircle size={15} className="animate-spin" strokeWidth={2} />
              Loading automation details…
            </div>
          )}
          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
              {error}
            </p>
          )}
          {detail && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-line bg-card px-3 py-2">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Status</p>
                  <p className="mt-1 text-[12px] text-ink">{statusLabel(detail.automation.status)}</p>
                </div>
                <div className="rounded-lg border border-line bg-card px-3 py-2">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Progress</p>
                  <p className="mt-1 text-[12px] text-ink">
                    {detail.automation.publishedCount} / {detail.automation.totalStories} published
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-card px-3 py-2">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Next run</p>
                  <p className="mt-1 text-[12px] text-ink">
                    {formatDateTime(detail.automation.nextRunAt, detail.automation.timezone)}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-faint">Scheduled jobs</p>
                  <button
                    type="button"
                    onClick={onDryRun}
                    disabled={dryRunBusy}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[11px] text-muted hover:text-ink disabled:opacity-50"
                  >
                    {dryRunBusy && <LoaderCircle size={12} className="animate-spin" />}
                    Dry run next Story
                  </button>
                </div>
                <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-line">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-card text-faint">
                      <tr>
                        <th className="px-3 py-2 font-medium">Topic</th>
                        <th className="px-3 py-2 font-medium">Scheduled</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.jobs.map((job) => (
                        <tr key={job.id} className="border-t border-line">
                          <td className="px-3 py-2 text-ink">{job.topic}</td>
                          <td className="px-3 py-2 text-muted">
                            {formatDateTime(job.scheduledAt, detail.automation.timezone)}
                          </td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full border px-2 py-0.5 text-[9px] ${statusClass(job.status)}`}>
                              {statusLabel(job.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AutomationPage() {
  const { account } = useAuth()
  const [dashboard, setDashboard] = useState({
    automations: [],
    stats: { active: 0, published: 0, scheduled: 0, failed: 0 },
    jobs: [],
    history: [],
  })
  const [context, setContext] = useState({ timezone: '' })
  const [tab, setTab] = useState('automations')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [wizard, setWizard] = useState({ open: false, initial: null })
  const [detail, setDetail] = useState({ open: false, data: null, loading: false, error: '' })
  const [dryRunBusy, setDryRunBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true)
    try {
      const data = await automationApi.dashboard()
      setDashboard(data)
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    document.title = 'StoryStudio — Automation Studio'
    void refresh()
    automationApi
      .context()
      .then((value) => setContext(value || {}))
      .catch(() => {})
  }, [refresh])

  const runAction = async (automation, action) => {
    setBusyId(automation.id)
    setError('')
    try {
      await action()
      await refresh({ quiet: true })
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function openDetail(automation) {
    setDetail({ open: true, data: null, loading: true, error: '' })
    try {
      const data = await automationApi.get(automation.id)
      setDetail({ open: true, data, loading: false, error: '' })
    } catch (detailError) {
      setDetail({ open: true, data: null, loading: false, error: detailError.message })
    }
  }

  async function handleDryRun() {
    if (!detail.data?.automation) return
    setDryRunBusy(true)
    setDetail((current) => ({ ...current, error: '' }))
    try {
      const result = await automationApi.runNow(detail.data.automation.id, true)
      setNotice(
        `Dry run generated "${result.content?.title || result.job?.topic || 'story'}" ` +
          `(${Math.round((result.imageBytes || 0) / 1024)} KB JPEG). Nothing was published.`,
      )
    } catch (dryRunError) {
      setDetail((current) => ({ ...current, error: dryRunError.message }))
    } finally {
      setDryRunBusy(false)
    }
  }

  function handleDelete(automation) {
    if (!window.confirm(`Delete "${automation.name}" and its scheduled Stories?`)) return
    void runAction(automation, () => automationApi.remove(automation.id))
  }

  async function handleSaved() {
    setWizard({ open: false, initial: null })
    setNotice('Automation saved.')
    await refresh({ quiet: true })
  }

  const stats = dashboard.stats || {}
  const automations = dashboard.automations || []
  const scheduledJobs = dashboard.jobs || []
  const history = dashboard.history || []

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0b0b] text-ink">
      <AutomationNavbar />

      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:flex-row">
        <AutomationSidebar />

        <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <header className="flex flex-col gap-6 border-b border-line pb-8 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[680px]">
              <p className="text-[10px] uppercase tracking-[0.2em] text-accent">Automation Studio</p>
              <h1 className="mt-3 text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.02] tracking-[-0.05em] text-ink">
                Automation Studio
              </h1>
              <p className="mt-4 max-w-[590px] text-[13px] leading-6 text-muted">
                Your content, working on autopilot.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setWizard({ open: true, initial: null })}
              className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[13px] font-medium text-white transition-[filter] hover:brightness-95"
            >
              <Plus size={16} strokeWidth={2.3} />
              New automation
            </button>
          </header>

          {(notice || error) && (
            <div
              role="status"
              className={`mt-6 flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-[12px] leading-relaxed ${
                error
                  ? 'border-red-500/30 bg-red-500/10 text-red-200'
                  : 'border-accent/25 bg-accent/[0.07] text-[#c9f7c4]'
              }`}
            >
              <span className="flex items-start gap-2">
                <span className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${error ? 'bg-red-400' : 'bg-accent'}`} />
                {error || notice}
              </span>
              <button
                type="button"
                onClick={() => (error ? setError('') : setNotice(''))}
                className="shrink-0 text-[10px] uppercase tracking-[0.14em] opacity-80 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}

          <section aria-labelledby="automation-summary" className="mt-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-faint">Workspace summary</p>
                <h2 id="automation-summary" className="mt-2 text-[18px] font-medium tracking-[-0.02em]">
                  At a glance
                </h2>
              </div>
              <span className="text-[11px] text-faint">
                {loading ? 'Loading…' : 'Live workspace data'}
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                icon={Workflow}
                label="Active Workflows"
                value={stats.active || 0}
                description="Automations currently publishing on schedule."
              />
              <SummaryCard
                icon={Send}
                label="Published Stories"
                value={stats.published || 0}
                description="Stories delivered to Instagram so far."
              />
              <SummaryCard
                icon={CalendarClock}
                label="Scheduled Stories"
                value={stats.scheduled || 0}
                description="Pending, preparing or ready to publish."
              />
              <SummaryCard
                icon={AlertTriangle}
                label="Failed Stories"
                value={stats.failed || 0}
                description="Failed or missed jobs that need attention."
              />
            </div>
          </section>

          <section aria-labelledby="automation-library" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-faint">Automation library</p>
                <h2 id="automation-library" className="mt-2 text-[18px] font-medium tracking-[-0.02em]">
                  Automations
                </h2>
              </div>
              <div className="flex rounded-lg border border-line bg-panel p-1">
                {TABS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setTab(entry.id)}
                    className={`rounded-md px-3 py-1.5 text-[11px] transition-colors ${
                      tab === entry.id
                        ? 'bg-card text-ink'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              {loading ? (
                <div className="flex items-center gap-2 rounded-2xl border border-line bg-panel px-5 py-10 text-[12px] text-muted">
                  <LoaderCircle size={15} className="animate-spin" strokeWidth={2} />
                  Loading automations…
                </div>
              ) : tab === 'automations' ? (
                <WorkflowList
                  workflows={automations}
                  busyId={busyId}
                  onNewWorkflow={() => setWizard({ open: true, initial: null })}
                  onView={openDetail}
                  onEdit={(automation) => setWizard({ open: true, initial: automation })}
                  onPause={(automation) =>
                    runAction(automation, () => automationApi.pause(automation.id))
                  }
                  onResume={(automation) =>
                    runAction(automation, () => automationApi.resume(automation.id))
                  }
                  onDelete={handleDelete}
                />
              ) : tab === 'schedule' ? (
                <div className="overflow-hidden rounded-2xl border border-line bg-panel">
                  {scheduledJobs.length === 0 ? (
                    <p className="px-5 py-10 text-center text-[12px] text-muted">
                      No Stories are scheduled right now.
                    </p>
                  ) : (
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-nav text-[10px] uppercase tracking-[0.12em] text-faint">
                        <tr>
                          <th className="px-4 py-3 font-medium">Story</th>
                          <th className="px-4 py-3 font-medium">Scheduled</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scheduledJobs.map((job) => {
                          const owner = automations.find((entry) => entry.id === job.automationId)
                          return (
                            <tr key={job.id} className="border-t border-line">
                              <td className="px-4 py-3">
                                <p className="text-ink">{job.topic}</p>
                                <p className="mt-0.5 text-[10px] text-faint">{owner?.name || 'Automation'}</p>
                              </td>
                              <td className="px-4 py-3 text-muted">
                                {formatDateTime(job.scheduledAt, job.timezone)}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`rounded-full border px-2 py-0.5 text-[9px] ${statusClass(job.status)}`}>
                                  {statusLabel(job.status)}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-line bg-panel">
                  {history.length === 0 ? (
                    <p className="px-5 py-10 text-center text-[12px] text-muted">
                      Publishing history will appear here.
                    </p>
                  ) : (
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-nav text-[10px] uppercase tracking-[0.12em] text-faint">
                        <tr>
                          <th className="px-4 py-3 font-medium">Story</th>
                          <th className="px-4 py-3 font-medium">Poster</th>
                          <th className="px-4 py-3 font-medium">Automation</th>
                          <th className="px-4 py-3 font-medium">Result</th>
                          <th className="px-4 py-3 font-medium">When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((entry) => (
                          <tr key={entry.id} className="border-t border-line">
                            <td className="px-4 py-3 text-ink">{entry.topic}</td>
                            <td className="px-4 py-2">
                              {entry.posterUrl ? (
                                <img
                                  src={entry.posterUrl}
                                  alt={`${entry.topic} poster`}
                                  loading="lazy"
                                  className="h-20 w-12 rounded-md border border-line bg-card object-cover"
                                />
                              ) : (
                                <span className="text-[10px] text-faint">-</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-muted">{entry.automationName}</td>
                            <td className="px-4 py-3">
                              <span className={`rounded-full border px-2 py-0.5 text-[9px] ${statusClass(entry.status)}`}>
                                {statusLabel(entry.status)}
                              </span>
                              {entry.errorMessage && (
                                <p className="mt-1 max-w-[260px] text-[10px] text-red-300">
                                  {entry.errorMessage}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-muted">{formatDateTime(entry.at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-5 text-[11px] text-faint">
            <History size={13} strokeWidth={1.9} />
            Publishing history is kept locally. Instagram tokens are never written to automation
            files.
          </section>
        </main>
      </div>

      <AutomationWizard
        open={wizard.open}
        initial={wizard.initial}
        timezone={context.timezone}
        account={account}
        onClose={() => setWizard({ open: false, initial: null })}
        onSaved={handleSaved}
      />

      {detail.open && (
        <DetailModal
          detail={detail.data}
          loading={detail.loading}
          error={detail.error}
          dryRunBusy={dryRunBusy}
          onDryRun={handleDryRun}
          onClose={() => setDetail({ open: false, data: null, loading: false, error: '' })}
        />
      )}
    </div>
  )
}
