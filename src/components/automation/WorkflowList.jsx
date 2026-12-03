import { Plus, Workflow } from 'lucide-react'

export default function WorkflowList({ workflows = [], onNewWorkflow }) {
  if (workflows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel/60 px-6 py-14 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-card text-accent">
          <Workflow size={23} strokeWidth={1.7} />
        </span>
        <h3 className="mt-5 text-[16px] font-medium tracking-[-0.02em] text-ink">
          No workflows yet
        </h3>
        <p className="mx-auto mt-2 max-w-[430px] text-[12px] leading-6 text-muted">
          Your automated story workflows will appear here. Create one when the workflow builder is
          available to connect a topic, schedule, and Instagram destination.
        </p>
        <button
          type="button"
          onClick={onNewWorkflow}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-card px-4 text-[12px] text-ink transition-colors hover:border-accent/50 hover:bg-[#303030]"
        >
          <Plus size={14} strokeWidth={2.1} />
          Create your first workflow
        </button>
      </div>
    )
  }

  return (
    <ul className="space-y-2">
      {workflows.map((workflow) => (
        <li
          key={workflow.id}
          className="flex items-center justify-between gap-4 rounded-xl border border-line bg-panel px-4 py-3"
        >
          <div className="min-w-0">
            <p className="truncate text-[13px] text-ink">{workflow.name}</p>
            <p className="mt-1 text-[11px] text-muted">{workflow.description}</p>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-card px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-muted">
            {workflow.status}
          </span>
        </li>
      ))}
    </ul>
  )
}
