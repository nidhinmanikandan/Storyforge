import { useEffect, useState } from 'react'
import { CalendarClock, Plus, Send, Workflow } from 'lucide-react'
import AutomationNavbar from '../components/automation/AutomationNavbar'
import AutomationSidebar from '../components/automation/AutomationSidebar'
import SummaryCard from '../components/automation/SummaryCard'
import WorkflowList from '../components/automation/WorkflowList'

const workflows = []
const scheduledStories = []
const publishedStories = []

export default function AutomationPage() {
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.title = 'StoryStudio — Automation Studio'
  }, [])

  const handleNewWorkflow = () => {
    setNotice('Workflow creation is not available in this foundation phase. The dashboard is ready for the workflow builder.')
  }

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
                Build repeatable publishing workflows.
              </h1>
              <p className="mt-4 max-w-[590px] text-[13px] leading-6 text-muted">
                This workspace will manage story workflows, schedules, and publishing history.
                The foundation is in place now; workflow execution and scheduling arrive in a
                later phase.
              </p>
            </div>

            <button
              type="button"
              onClick={handleNewWorkflow}
              className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[13px] font-medium text-black shadow-[0_12px_38px_rgba(79,255,66,0.16)] transition-[filter] hover:brightness-95"
            >
              <Plus size={16} strokeWidth={2.3} />
              New Workflow
            </button>
          </header>

          {notice && (
            <div
              role="status"
              className="mt-6 flex items-start justify-between gap-4 rounded-xl border border-accent/25 bg-accent/[0.07] px-4 py-3 text-[12px] leading-relaxed text-[#c9f7c4]"
            >
              <span className="flex items-start gap-2">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice('')}
                className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-accent/80 hover:text-accent"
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
              <span className="text-[11px] text-faint">Live workspace data</span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <SummaryCard
                icon={Workflow}
                label="Active Workflows"
                value={workflows.length}
                description="No workflows are active yet."
              />
              <SummaryCard
                icon={CalendarClock}
                label="Scheduled Stories"
                value={scheduledStories.length}
                description="Nothing is queued for a future date."
              />
              <SummaryCard
                icon={Send}
                label="Published Stories"
                value={publishedStories.length}
                description="No automated stories have been published."
              />
            </div>
          </section>

          <section aria-labelledby="workflow-list" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-faint">Workflow library</p>
                <h2 id="workflow-list" className="mt-2 text-[18px] font-medium tracking-[-0.02em]">
                  Workflows
                </h2>
              </div>
              <span className="rounded-full border border-line bg-panel px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-muted">
                {workflows.length} total
              </span>
            </div>

            <div className="mt-4">
              <WorkflowList workflows={workflows} onNewWorkflow={handleNewWorkflow} />
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
