import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  Download,
  Eye,
  LogOut,
  RefreshCw,
  Sparkles,
  Workflow,
} from 'lucide-react'
import AccountAvatar from './AccountAvatar'
import Instagram from './InstagramIcon'
import { useAuth } from '../auth/AuthContext'

export default function TopNavbar({ onPreview, onExport }) {
  const navigate = useNavigate()
  const { account, legacyDevAccess, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState('')
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return
    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    setError('')
    try {
      await logout()
      navigate('/', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not log out. Please try again.')
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-nav px-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-black">
          <Sparkles size={16} strokeWidth={2.2} />
        </div>
        <span className="text-[15px] font-medium tracking-[-0.02em]">
          StoryStudio
        </span>
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <button
          type="button"
          className="hidden items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-muted transition-colors hover:bg-card hover:text-ink sm:flex"
        >
          Untitled Story
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span className="mr-3 hidden items-center gap-2 text-xs text-faint lg:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          All changes saved
        </span>

        <Link
          to="/automation"
          className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-[12px] text-muted transition-colors hover:border-accent/40 hover:text-ink sm:flex"
        >
          <Workflow size={14} strokeWidth={1.9} />
          Automation
        </Link>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-2.5 text-[12px] text-ink transition-colors hover:border-[#4a4a4a]"
          >
            <AccountAvatar account={account} size={24} />
            <span className="hidden max-w-[130px] truncate sm:block">
              @{account?.username || 'instagram'}
            </span>
            <ChevronDown size={14} className="text-muted" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Instagram account"
              className="absolute right-0 top-[calc(100%+8px)] z-50 w-[260px] rounded-xl border border-line bg-panel p-1.5 shadow-[0_20px_60px_rgba(0,0,0,0.55)]"
            >
              <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2.5">
                <AccountAvatar account={account} size={34} />
                <div className="min-w-0">
                  <p className="truncate text-[12px] text-ink">
                    @{account?.username || 'instagram'}
                  </p>
                  <p className="flex items-center gap-1 text-[10px] text-faint">
                    <Instagram size={10} strokeWidth={2} />
                    {legacyDevAccess ? 'Legacy dev account' : 'Connected account'}
                  </p>
                </div>
              </div>

              <div className="my-1 h-px bg-line" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/connect')
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] text-muted transition-colors hover:bg-card hover:text-ink"
              >
                <RefreshCw size={14} strokeWidth={1.9} />
                Switch account
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={loggingOut}
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] text-muted transition-colors hover:bg-card hover:text-ink disabled:opacity-60"
              >
                <LogOut size={14} strokeWidth={1.9} />
                {loggingOut ? 'Logging out…' : 'Logout'}
              </button>

              {error && (
                <p role="alert" className="px-2.5 pb-1.5 pt-1 text-[10px] text-[#ff9b9b]">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onPreview}
          className="flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-[13px] text-ink transition-colors hover:border-[#4a4a4a] hover:bg-[#303030]"
        >
          <Eye size={15} strokeWidth={1.8} />
          Preview
        </button>
        <button
          type="button"
          onClick={onExport}
          className="flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-medium text-black transition-[filter] hover:brightness-95"
        >
          <Download size={15} strokeWidth={2} />
          Export
        </button>
      </div>
    </header>
  )
}
