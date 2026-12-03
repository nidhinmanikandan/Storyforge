import { Link } from 'react-router-dom'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import AccountAvatar from '../AccountAvatar'
import Instagram from '../InstagramIcon'
import { useAuth } from '../../auth/AuthContext'

export default function AutomationNavbar() {
  const { account, legacyDevAccess } = useAuth()
  const username = account?.username || 'instagram'

  return (
    <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-nav/95 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="StoryStudio home">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-black">
            <Sparkles size={16} strokeWidth={2.3} />
          </span>
          <span className="hidden text-[15px] font-medium tracking-[-0.02em] sm:block">
            StoryStudio
          </span>
        </Link>
        <span className="hidden h-5 w-px bg-line sm:block" />
        <span className="hidden rounded-md border border-accent/20 bg-accent/[0.07] px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-accent sm:inline-flex">
          Automation Studio
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          to="/editor"
          className="hidden h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[12px] text-muted transition-colors hover:border-accent/40 hover:text-ink md:flex"
        >
          Creative Studio
          <ArrowUpRight size={14} strokeWidth={2} />
        </Link>

        <span className="flex h-10 max-w-[190px] items-center gap-2 rounded-lg border border-line bg-card px-2.5">
          <AccountAvatar account={account} size={26} />
          <span className="min-w-0">
            <span className="block truncate text-[11px] leading-4 text-ink">@{username}</span>
            <span className="flex items-center gap-1 text-[9px] uppercase tracking-[0.12em] text-faint">
              <Instagram size={9} strokeWidth={2} />
              {legacyDevAccess ? 'Legacy dev' : 'Connected'}
            </span>
          </span>
        </span>
      </div>
    </header>
  )
}
