import {
  CalendarClock,
  Eye,
  Pause,
  Pencil,
  Play,
  Send,
  Trash2,
} from 'lucide-react'
import AccountAvatar from '../AccountAvatar'
import Instagram from '../InstagramIcon'
import {
  formatDateTime,
  formatDuration,
  statusClass,
  statusLabel,
} from '../../utils/automationFormat'

function ActionButton({ icon: Icon, label, onClick, disabled, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? 'border-line bg-card text-muted hover:border-red-500/40 hover:text-red-300'
          : 'border-line bg-card text-muted hover:border-accent/40 hover:text-ink'
      }`}
    >
      <Icon size={14} strokeWidth={1.9} />
    </button>
  )
}

export default function AutomationCard({
  automation,
  busy = false,
  onView,
  onEdit,
  onPause,
  onResume,
  onRunNow,
  onDelete,
}) {
  const total = Number(automation.totalStories) || 0
  const published = Number(automation.publishedCount) || 0
  const percent = total > 0 ? Math.min(100, Math.round((published / total) * 100)) : 0
  const paused = automation.status === 'paused'
  const completed = automation.status === 'completed'

  return (
    <article className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 truncate text-[15px] font-medium tracking-[-0.02em] text-ink">
              {automation.name}
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] ${statusClass(automation.status)}`}
            >
              {statusLabel(automation.status)}
            </span>
          </div>
          <p className="mt-1.5 line-clamp-1 text-[12px] text-muted">{automation.topic}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <ActionButton icon={Eye} label="View" onClick={onView} disabled={busy} />
          <ActionButton icon={Pencil} label="Edit" onClick={onEdit} disabled={busy} />
          {paused ? (
            <ActionButton icon={Play} label="Resume" onClick={onResume} disabled={busy} />
          ) : completed ? null : (
            <ActionButton icon={Pause} label="Pause" onClick={onPause} disabled={busy} />
          )}
          <ActionButton
            icon={Trash2}
            label="Delete"
            onClick={onDelete}
            disabled={busy}
            danger
          />
        </div>
      </div>

      <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <div className="flex items-center gap-2.5">
          <AccountAvatar account={automation.account} size={26} />
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Connected account</p>
            <p className="flex items-center gap-1 truncate text-[12px] text-ink">
              <Instagram size={10} strokeWidth={2} />
              @{automation.account?.username || 'instagram'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-card text-muted">
            <CalendarClock size={13} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.14em] text-faint">Cadence</p>
            <p className="truncate text-[12px] text-ink">
              {formatDuration(automation.durationDays)} · {automation.dailyTimes?.join(', ') || '—'}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-[10px] text-faint">
          <span>
            {published} of {total} Stories published
          </span>
          <span>{percent}%</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-card">
          <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-muted">
          Next publish: <span className="text-ink">{formatDateTime(automation.nextRunAt, automation.timezone)}</span>
        </p>
        <button
          type="button"
          onClick={onRunNow}
          disabled={busy || paused || completed}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send size={12} strokeWidth={1.9} />
          Run now
        </button>
      </div>
    </article>
  )
}
