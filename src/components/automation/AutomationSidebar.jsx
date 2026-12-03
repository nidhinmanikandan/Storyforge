import { NavLink } from 'react-router-dom'
import { CalendarClock, History, PenLine, Settings, Workflow } from 'lucide-react'

const primaryNavigation = [
  { label: 'Editor', to: '/editor', icon: PenLine },
  { label: 'Automation', to: '/automation', icon: Workflow },
]

const upcomingNavigation = [
  { label: 'Schedule', icon: CalendarClock },
  { label: 'History', icon: History },
  { label: 'Settings', icon: Settings },
]

export default function AutomationSidebar() {
  return (
    <aside className="shrink-0 border-b border-line bg-nav/70 lg:min-h-[calc(100vh-4rem)] lg:w-60 lg:border-b-0 lg:border-r">
      <nav
        aria-label="Automation workspace"
        className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:overflow-visible"
      >
        {primaryNavigation.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={label}
            to={to}
            end={to === '/automation'}
            className={({ isActive }) =>
              `flex min-w-max items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12px] transition-colors lg:min-w-0 ${
                isActive
                  ? 'bg-accent/[0.09] text-accent'
                  : 'text-muted hover:bg-card hover:text-ink'
              }`
            }
          >
            <Icon size={16} strokeWidth={1.9} />
            {label}
          </NavLink>
        ))}

        {upcomingNavigation.map(({ label, icon: Icon }) => (
          <span
            key={label}
            aria-disabled="true"
            title={`${label} arrives in a later phase`}
            className="flex min-w-max cursor-not-allowed items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12px] text-faint/70 lg:min-w-0"
          >
            <Icon size={16} strokeWidth={1.9} />
            <span className="flex-1">{label}</span>
            <span className="rounded-full border border-line bg-card px-1.5 py-0.5 text-[8px] uppercase tracking-[0.1em] text-faint">
              Soon
            </span>
          </span>
        ))}
      </nav>

      <div className="hidden border-t border-line px-4 py-4 lg:block">
        <p className="text-[9px] uppercase tracking-[0.16em] text-faint">Workspace</p>
        <p className="mt-2 text-[12px] text-muted">
          Foundation phase. Scheduling and workflow execution will be added next.
        </p>
      </div>
    </aside>
  )
}
