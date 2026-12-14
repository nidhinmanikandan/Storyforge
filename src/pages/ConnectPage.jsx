import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, LoaderCircle, Sparkles } from 'lucide-react'
import AccountAvatar from '../components/AccountAvatar'
import Instagram from '../components/InstagramIcon'
import { useAuth } from '../auth/AuthContext'
import { apiUrl } from '../utils/apiUrl'

export default function ConnectPage() {
  const navigate = useNavigate()
  const { authenticated, account: activeAccount, setActiveAccount, refresh } = useAuth()
  const [state, setState] = useState({ loading: true, accounts: [] })
  const [selectingId, setSelectingId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'StoryStudio — Choose an Instagram account'
    let cancelled = false

    const load = async () => {
      try {
        const response = await fetch(apiUrl('/api/auth/instagram/pending'), {
          credentials: 'include',
          cache: 'no-store',
        })
        const payload = await response.json().catch(() => ({}))
        if (cancelled) return
        setState({
          loading: false,
          accounts: Array.isArray(payload?.accounts) ? payload.accounts : [],
        })
      } catch {
        if (cancelled) return
        setState({ loading: false, accounts: [] })
        setError('Could not read the authorized accounts. Check the backend and try again.')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const activeId = useMemo(() => String(activeAccount?.id || ''), [activeAccount])

  const handleSelect = async (accountId) => {
    if (selectingId) return
    setSelectingId(accountId)
    setError('')
    try {
      const response = await fetch(apiUrl('/api/auth/instagram/select'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'StoryStudio',
        },
        body: JSON.stringify({ accountId }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || payload.authenticated !== true) {
        throw new Error(payload.error || 'That Instagram account could not be selected.')
      }
      setActiveAccount(payload.account)
      await refresh().catch(() => {})
      navigate('/editor', { replace: true })
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? 'Could not reach the backend. Make sure StoryStudio is running and try again.'
          : cause instanceof Error
            ? cause.message
            : 'That Instagram account could not be selected.',
      )
    } finally {
      setSelectingId('')
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0b0b] text-ink">
      <header className="border-b border-white/[0.06] bg-[#0b0b0b]/85">
        <div className="mx-auto flex h-16 max-w-[860px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="StoryStudio home">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-black">
              <Sparkles size={16} strokeWidth={2.3} />
            </span>
            <span className="text-[15px] font-medium tracking-[-0.02em]">StoryStudio</span>
          </Link>
          <Link to="/" className="text-[12px] text-muted transition-colors hover:text-ink">
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-14 sm:px-8">
        <div className="w-full max-w-[620px]">
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Instagram access</p>
          <h1 className="mt-3 text-[clamp(1.9rem,4vw,2.6rem)] font-medium leading-[1.04] tracking-[-0.045em]">
            Choose the account StoryStudio may publish to.
          </h1>
          <p className="mt-4 text-[13px] leading-6 text-muted">
            Only accounts approved in this Studio&apos;s backend allowlist are shown. You can switch
            accounts at any time from the editor.
          </p>

          {error && (
            <p role="alert" className="mt-6 rounded-lg border border-[#ff9b9b]/30 bg-[#ff9b9b]/[0.06] px-3 py-2 text-[12px] text-[#ffb3b3]">
              {error}
            </p>
          )}

          {state.loading ? (
            <div className="mt-10 flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-5 text-[12px] text-muted">
              <LoaderCircle size={18} className="animate-spin text-accent" strokeWidth={1.9} />
              Reading authorized accounts…
            </div>
          ) : state.accounts.length === 0 ? (
            <div className="mt-10 rounded-xl border border-line bg-card p-5">
              <p className="text-[13px] text-ink">No authorized Instagram account is waiting.</p>
              <p className="mt-2 text-[12px] leading-6 text-muted">
                Start an Instagram authorization, or reconnect the account you already use.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={apiUrl('/api/auth/instagram/start')}
                  className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[12px] font-medium text-white transition-[filter] hover:brightness-95"
                >
                  <Instagram size={15} strokeWidth={2.1} />
                  Continue with Instagram
                </a>
                {authenticated && (
                  <Link
                    to="/editor"
                    className="flex h-10 items-center gap-2 rounded-lg border border-line bg-panel px-4 text-[12px] text-ink transition-colors hover:border-accent"
                  >
                    Open editor
                    <ArrowRight size={14} strokeWidth={2.2} />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-8 space-y-2">
              {state.accounts.map((account) => {
                const selected = activeId === String(account.id)
                return (
                  <button
                    key={account.id}
                    type="button"
                    disabled={Boolean(selectingId)}
                    onClick={() => handleSelect(account.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-wait disabled:opacity-70 ${
                      selected
                        ? 'border-accent/50 bg-accent/[0.07]'
                        : 'border-line bg-card hover:border-white/25'
                    }`}
                  >
                    <AccountAvatar account={account} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-ink">
                        @{account.username || 'instagram'}
                      </span>
                      <span className="block truncate text-[10px] text-faint">
                        Instagram Business Account ID {account.id}
                      </span>
                    </span>
                    {selectingId === account.id ? (
                      <LoaderCircle size={16} className="animate-spin text-accent" strokeWidth={2} />
                    ) : selected ? (
                      <Check size={17} strokeWidth={2.4} className="text-accent" />
                    ) : (
                      <ArrowRight size={16} strokeWidth={2.2} className="text-muted" />
                    )}
                  </button>
                )
              })}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                <a
                  href={apiUrl('/api/auth/instagram/start?reauth=1')}
                  className="text-[11px] text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink"
                >
                  Authorize a different Instagram account
                </a>
                {authenticated && (
                  <Link
                    to="/editor"
                    className="text-[11px] text-muted transition-colors hover:text-ink"
                  >
                    Keep current account →
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
