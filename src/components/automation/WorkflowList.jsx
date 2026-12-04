import { Plus, Workflow } from 'lucide-react'
import AutomationCard from './AutomationCard'

export default function WorkflowList({
  workflows = [],
  busyId = null,
  onNewWorkflow,
  onView,
  onEdit,
  onPause,
  onResume,
  onRunNow,
  onDelete,
}) {
  if (workflows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel/60 px-6 py-14 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-card text-accent">
          <Workflow size={23} strokeWidth={1.7} />
        </span>
        <h3 className="mt-5 text-[16px] font-medium tracking-[-0.02em] text-ink">
          No automations yet
        </h3>
        <p className="mx-auto mt-2 max-w-[430px] text-[12px] leading-6 text-muted">
          Create an automation to plan distinct topics, generate posters automatically and publish
          them to Instagram on your schedule.
        </p>
        <button
          type="button"
          onClick={onNewWorkflow}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-card px-4 text-[12px] text-ink transition-colors hover:border-accent/40"
        >
          <Plus size={14} strokeWidth={2.2} />
          New automation
        </button>
      </div>
    )
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {workflows.map((automation) => (
        <AutomationCard
          key={automation.id}
          automation={automation}
          busy={busyId === automation.id}
          onView={() => onView?.(automation)}
          onEdit={() => onEdit?.(automation)}
          onPause={() => onPause?.(automation)}
          onResume={() => onResume?.(automation)}
          onRunNow={() => onRunNow?.(automation)}
          onDelete={() => onDelete?.(automation)}
        />
      ))}
    </div>
  )
}
