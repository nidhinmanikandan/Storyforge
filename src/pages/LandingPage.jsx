import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Menu, Sparkles, X } from 'lucide-react'
import AccountAvatar from '../components/AccountAvatar'
import { useAuth } from '../auth/AuthContext'
import { apiUrl } from '../utils/apiUrl'
import HeroSection from './landing/HeroSection'
import TemplateGallery from './landing/TemplateGallery'
import EditorShowcase from './landing/EditorShowcase'
import HowItWorks from './landing/HowItWorks'
import LandingFooter from './landing/LandingFooter'
import './landing/landing.css'

const noticeMessages = {
  cancelled: 'Instagram authorization was cancelled. You can connect whenever you are ready.',
  invalid_state: 'The Instagram login request expired or could not be verified. Please start again.',
  authorization_failed: 'Instagram authorization could not be completed. Please try again.',
  account_not_allowed: 'That Instagram account is not on this StoryStudio allowlist.',
  allowlist_not_configured: 'Instagram access is not configured yet. Add an account allowlist on the backend.',
  not_configured: 'Instagram login is not configured yet. Add the Meta app credentials to the backend.',
  login_required: 'Connect an Instagram account to open the StoryStudio editor.',
  session_expired: 'Your Instagram session expired. Reconnect your account to continue.',
}

export default function LandingPage() {
  const { loading, authenticated, legacyDevAccess, account } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const notice = noticeMessages[searchParams.get('instagram')] || ''
  const hasAccess = authenticated || legacyDevAccess

  useEffect(() => {
    document.title = 'StoryStudio — Make stories worth sharing.'
  }, [])

  const dismissNotice = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('instagram')
    setSearchParams(next, { replace: true })
  }

  const navLinks = [
    { href: '#studio', label: 'Studio' },
    { href: '#templates', label: 'Templates' },
    { href: '#workflow', label: 'How it works' },
  ]

  return (
    <div className="landing-page min-h-screen overflow-x-clip bg-[#101110] text-white">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link to="/" className="landing-brand" aria-label="StoryStudio home">
            <span className="landing-brand-icon"><Sparkles size={17} strokeWidth={2.2} /></span>
            <span>StoryStudio</span>
          </Link>

          <nav aria-label="Landing navigation" className="landing-nav-links">
            {navLinks.map(({ href, label }) => (
              <a key={href} href={href}>{label}</a>
            ))}
          </nav>

          <div className="landing-nav-actions">
            {!loading && hasAccess && account && (
              <span className="landing-account">
                <AccountAvatar account={account} size={22} />
                <span>@{account.username || 'instagram'}</span>
              </span>
            )}
            {hasAccess ? (
              <Link to="/editor" className="landing-open-button">
                Open Studio <ArrowUpRight size={15} />
              </Link>
            ) : (
              <a href={apiUrl('/api/auth/instagram/start')} className="landing-open-button">
                Open Studio <ArrowUpRight size={15} />
              </a>
            )}
            <button
              type="button"
              className="landing-menu-button"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav aria-label="Mobile navigation" className="landing-mobile-menu">
            {navLinks.map(({ href, label }) => (
              <a key={href} href={href} onClick={() => setMobileMenuOpen(false)}>{label}</a>
            ))}
          </nav>
        )}
      </header>

      <main>
        {notice && (
          <div role="status" className="landing-notice">
            <span>{notice}</span>
            <button type="button" onClick={dismissNotice}>Dismiss</button>
          </div>
        )}
        <HeroSection hasAccess={hasAccess} />
        <TemplateGallery />
        <EditorShowcase />
        <HowItWorks hasAccess={hasAccess} />
      </main>
      <LandingFooter />
    </div>
  )
}
