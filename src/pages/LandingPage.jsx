import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Camera,
  Check,
  Layers,
  LayoutTemplate,
  LockKeyhole,
  Sparkles,
  WandSparkles,
  Zap,
} from 'lucide-react'
import AccountAvatar from '../components/AccountAvatar'
import Instagram from '../components/InstagramIcon'
import StoryPoster from '../components/StoryPoster'
import { useAuth } from '../auth/AuthContext'
import { builtInTemplates } from '../data/builtInTemplates'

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

const features = [
  {
    icon: WandSparkles,
    title: 'AI story copy',
    description: 'Turn a topic into a complete story with a headline, context and a point of view.',
  },
  {
    icon: LayoutTemplate,
    title: 'Templates that stay editable',
    description: 'Start from a designed 9:16 template, then tune every layer and type choice.',
  },
  {
    icon: Layers,
    title: 'A real design workspace',
    description: 'Layers, alignment, palette controls and an intelligent layout engine built in.',
  },
  {
    icon: Zap,
    title: 'One-click publishing',
    description: 'Export a crisp 1080 × 1920 JPEG and publish it straight to your Instagram Story.',
  },
  {
    icon: Instagram,
    title: 'Connected account aware',
    description: 'Every publish targets the Instagram account connected in your active session.',
  },
  {
    icon: LockKeyhole,
    title: 'Server-side credentials',
    description: 'Access tokens stay in HttpOnly server sessions and never reach the browser.',
  },
]

const CURRENT_YEAR = new Date().getFullYear()

export default function LandingPage() {
  const { loading, authenticated, account } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const noticeCode = searchParams.get('instagram')
  const notice = noticeCode ? noticeMessages[noticeCode] : ''

  useEffect(() => {
    document.title = 'StoryStudio — Create. Design. Publish.'
  }, [])

  const dismissNotice = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('instagram')
    setSearchParams(next, { replace: true })
  }

  const heroTemplate =
    builtInTemplates.find((template) => template.id === 'builtin-navy-editorial') ||
    builtInTemplates[0]
  const sideTemplates = builtInTemplates.filter((template) => template.id !== heroTemplate?.id).slice(0, 2)
  const showcaseTemplates = builtInTemplates.slice(0, 6)

  return (
    <div className="landing-page min-h-screen overflow-x-hidden bg-[#0b0b0b] text-ink">
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#0b0b0b]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="StoryStudio home">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-black shadow-[0_0_26px_rgba(79,255,66,0.28)]">
              <Sparkles size={16} strokeWidth={2.3} />
            </span>
            <span className="text-[15px] font-medium tracking-[-0.02em]">StoryStudio</span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-7 text-[13px] text-muted md:flex">
            <a href="#showcase" className="transition-colors hover:text-ink">
              Templates
            </a>
            <a href="#workflow" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#features" className="transition-colors hover:text-ink">
              Features
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {!loading && authenticated ? (
              <>
                <span className="hidden items-center gap-2 rounded-full border border-line bg-card px-2.5 py-1.5 text-[12px] text-muted sm:flex">
                  <AccountAvatar account={account} size={20} />
                  <span className="max-w-[120px] truncate">@{account?.username || 'instagram'}</span>
                </span>
                <Link
                  to="/editor"
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12px] font-medium text-black transition-[filter] hover:brightness-95 sm:px-4"
                >
                  Open editor
                  <ArrowRight size={14} strokeWidth={2.2} />
                </Link>
              </>
            ) : (
              <a
                href="/api/auth/instagram/start"
                className="flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12px] font-medium text-black transition-[filter] hover:brightness-95 sm:px-4"
              >
                <Instagram size={14} strokeWidth={2} />
                Continue with Instagram
              </a>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate overflow-hidden px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:pb-28 lg:pt-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-70"
            style={{
              background:
                'radial-gradient(ellipse 55% 42% at 76% 18%, rgba(79,255,66,0.14), transparent 68%), radial-gradient(ellipse 40% 36% at 18% 28%, rgba(65,105,255,0.09), transparent 72%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.18) 1px, transparent 1px)',
              backgroundSize: '64px 64px',
              maskImage: 'linear-gradient(to bottom, black, transparent 72%)',
            }}
          />

          {notice && (
            <div
              role="status"
              className="mx-auto mb-10 flex max-w-[760px] items-start justify-between gap-4 rounded-xl border border-accent/25 bg-accent/[0.07] px-4 py-3 text-[12px] leading-relaxed text-[#c9f7c4]"
            >
              <span className="flex items-start gap-2">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {notice}
              </span>
              <button
                type="button"
                onClick={dismissNotice}
                className="shrink-0 text-[11px] uppercase tracking-[0.14em] text-accent/80 hover:text-accent"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="mx-auto grid max-w-[1240px] items-center gap-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10">
            <div className="max-w-[620px]">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[11px] uppercase tracking-[0.16em] text-muted">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                </span>
                Instagram Stories, end to end
              </div>

              <h1 className="mt-7 text-[clamp(3rem,7vw,5.7rem)] font-medium leading-[0.94] tracking-[-0.065em] text-ink">
                Create.
                <br />
                Design.
                <br />
                <span className="text-accent">Publish.</span>
              </h1>

              <p className="mt-7 max-w-[510px] text-[15px] leading-7 text-[#a8a8a8] sm:text-[17px]">
                StoryStudio turns an idea into a polished Instagram Story and publishes it in one
                flow. Connect your Instagram account, create inside the editor, and send the finished
                9:16 story straight from StoryStudio.
              </p>

              <div className="mt-9 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                {!loading && authenticated ? (
                  <Link
                    to="/editor"
                    className="group flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-[14px] font-medium text-black shadow-[0_14px_44px_rgba(79,255,66,0.2)] transition-[filter] hover:brightness-95"
                  >
                    Open StoryStudio
                    <ArrowRight size={17} strokeWidth={2.3} className="transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ) : (
                  <a
                    href="/api/auth/instagram/start"
                    className="group flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-[14px] font-medium text-black shadow-[0_14px_44px_rgba(79,255,66,0.2)] transition-[filter] hover:brightness-95"
                  >
                    <Instagram size={17} strokeWidth={2.1} />
                    Continue with Instagram
                    <ArrowRight size={16} strokeWidth={2.3} className="transition-transform group-hover:translate-x-0.5" />
                  </a>
                )}
                {!loading && !authenticated && (
                  <Link
                    to="/editor"
                    className="flex h-12 items-center justify-center rounded-xl border border-line bg-white/[0.025] px-6 text-[13px] text-ink transition-colors hover:border-white/25 hover:bg-white/[0.05]"
                  >
                    Open Editor
                  </Link>
                )}
                <a
                  href="#showcase"
                  className="flex h-12 items-center justify-center rounded-xl border border-line bg-white/[0.025] px-6 text-[13px] text-ink transition-colors hover:border-white/25 hover:bg-white/[0.05]"
                >
                  Explore templates
                </a>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-faint">
                <span className="flex items-center gap-1.5">
                  <Check size={12} strokeWidth={2.4} className="text-accent" />
                  Official Meta authorization
                </span>
                <span className="flex items-center gap-1.5">
                  <LockKeyhole size={12} strokeWidth={2.2} className="text-accent" />
                  Tokens stay server-side
                </span>
                <span className="flex items-center gap-1.5">
                  <Camera size={12} strokeWidth={2.2} className="text-accent" />
                  1080 × 1920 export
                </span>
              </div>

              {!loading && authenticated && (
                <div className="mt-7 inline-flex items-center gap-2 rounded-lg border border-line bg-card/70 px-3 py-2 text-[12px] text-muted">
                  <AccountAvatar account={account} size={24} />
                  Connected as <span className="font-medium text-ink">@{account?.username || 'instagram'}</span>
                </div>
              )}
            </div>

            <div className="relative mx-auto w-full max-w-[430px] lg:max-w-[500px]">
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-1/2 h-[58%] w-[76%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/20 blur-[90px]"
              />
              {sideTemplates[0] && (
                <div className="absolute -left-6 top-16 hidden w-[135px] -rotate-[11deg] overflow-hidden rounded-xl border border-white/15 bg-[#161616] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:block lg:-left-14 lg:w-[160px]">
                  <div className="aspect-[9/16] overflow-hidden rounded-lg">
                    <StoryPoster design={sideTemplates[0].document} isGenerating={false} />
                  </div>
                </div>
              )}
              {sideTemplates[1] && (
                <div className="absolute -right-5 bottom-10 hidden w-[125px] rotate-[9deg] overflow-hidden rounded-xl border border-white/15 bg-[#161616] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:block lg:-right-12 lg:w-[150px]">
                  <div className="aspect-[9/16] overflow-hidden rounded-lg">
                    <StoryPoster design={sideTemplates[1].document} isGenerating={false} />
                  </div>
                </div>
              )}

              <div className="relative mx-auto w-[min(82vw,330px)] rotate-[-2deg] rounded-[22px] border border-white/15 bg-[#171717]/95 p-2.5 shadow-[0_40px_100px_rgba(0,0,0,0.72)] sm:w-[330px] lg:w-[360px]">
                <div className="flex items-center justify-between px-1.5 pb-2.5 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    <span className="text-[9px] uppercase tracking-[0.2em] text-faint">Story preview</span>
                  </div>
                  <span className="text-[9px] uppercase tracking-[0.16em] text-faint">9:16</span>
                </div>
                <div className="aspect-[9/16] overflow-hidden rounded-[13px] border border-white/10">
                  <StoryPoster design={heroTemplate?.document} isGenerating={false} />
                </div>
                <div className="flex items-center justify-between gap-3 px-1 pt-2.5">
                  <span className="truncate text-[10px] text-muted">{heroTemplate?.name || 'StoryStudio template'}</span>
                  <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-[9px] font-medium text-black">
                    <Instagram size={10} strokeWidth={2.4} />
                    Ready to publish
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="showcase" className="border-t border-white/[0.06] px-5 py-20 sm:px-8 lg:py-24">
          <div className="mx-auto max-w-[1240px]">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Product showcase</p>
                <h2 className="mt-3 max-w-[620px] text-[clamp(2rem,4vw,3.4rem)] font-medium leading-[1.02] tracking-[-0.045em]">
                  Designed stories, not empty canvases.
                </h2>
              </div>
              <p className="max-w-[370px] text-[13px] leading-6 text-muted">
                Every built-in template is a real StoryStudio document. Open one, edit the layers,
                swap the palette, and make it yours.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
              {showcaseTemplates.map((template) => (
                <div key={template.id} className="group">
                  <div className="relative overflow-hidden rounded-xl border border-line bg-card p-1.5 transition-transform duration-300 group-hover:-translate-y-1 group-hover:border-accent/40">
                    <div className="aspect-[9/16] overflow-hidden rounded-lg">
                      <StoryPoster design={template.document} isGenerating={false} />
                    </div>
                    <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex items-center justify-between rounded-md bg-black/70 px-2 py-1.5 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
                      <span className="text-[9px] text-ink">Open in editor</span>
                      <ArrowRight size={10} className="text-accent" />
                    </div>
                  </div>
                  <p className="mt-2 truncate text-[11px] text-ink">{template.name}</p>
                  <p className="text-[10px] text-faint">{template.category}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="workflow" className="relative border-t border-white/[0.06] px-5 py-20 sm:px-8 lg:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.35) 1px, transparent 0)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="relative mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-accent">The workflow</p>
              <h2 className="mt-3 text-[clamp(2rem,4vw,3.4rem)] font-medium leading-[1.03] tracking-[-0.045em]">
                From a topic to a live Story in one sitting.
              </h2>
              <p className="mt-5 max-w-[420px] text-[13px] leading-6 text-muted">
                The existing StoryStudio editor stays exactly where it is. Authentication simply
                connects it to the Instagram account you choose.
              </p>
              <a
                href="/api/auth/instagram/start"
                className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[13px] font-medium text-black transition-[filter] hover:brightness-95"
              >
                <Instagram size={16} strokeWidth={2.1} />
                Connect Instagram
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  step: '01',
                  title: 'Connect',
                  body: 'Authorize through Meta and choose the Instagram account StoryStudio may use.',
                },
                {
                  step: '02',
                  title: 'Create',
                  body: 'Generate story copy, pick a template, and refine the composition in the editor.',
                },
                {
                  step: '03',
                  title: 'Publish',
                  body: 'Export the JPEG and publish to the connected account in one click.',
                },
              ].map((item) => (
                <div key={item.step} className="rounded-2xl border border-line bg-[#151515]/80 p-5">
                  <span className="text-[13px] font-medium text-accent">{item.step}</span>
                  <h3 className="mt-7 text-[16px] font-medium tracking-[-0.02em]">{item.title}</h3>
                  <p className="mt-2 text-[12px] leading-6 text-muted">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-white/[0.06] px-5 py-20 sm:px-8 lg:py-24">
          <div className="mx-auto max-w-[1240px]">
            <div className="max-w-[640px]">
              <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Features</p>
              <h2 className="mt-3 text-[clamp(2rem,4vw,3.4rem)] font-medium leading-[1.02] tracking-[-0.045em]">
                A complete Story workflow, already built.
              </h2>
            </div>

            <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-line bg-[#141414] p-5 transition-colors hover:border-white/20"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent">
                    <Icon size={16} strokeWidth={1.9} />
                  </span>
                  <h3 className="mt-5 text-[15px] font-medium tracking-[-0.02em]">{title}</h3>
                  <p className="mt-2 text-[12px] leading-6 text-muted">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 pb-20 sm:px-8">
          <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-3xl border border-accent/20 bg-accent/[0.06] px-6 py-12 text-center sm:px-10 lg:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-64 w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/20 blur-[80px]"
            />
            <p className="relative text-[11px] uppercase tracking-[0.22em] text-accent">Ready when you are</p>
            <h2 className="relative mx-auto mt-4 max-w-[720px] text-[clamp(2rem,4.5vw,3.8rem)] font-medium leading-[1.02] tracking-[-0.05em]">
              Create. Design. Publish.
            </h2>
            <p className="relative mx-auto mt-4 max-w-[520px] text-[13px] leading-6 text-muted">
              Connect your Instagram account, open the editor, and make your next Story.
            </p>
            <a
              href="/api/auth/instagram/start"
              className="relative mt-7 inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 text-[13px] font-medium text-black shadow-[0_16px_40px_rgba(79,255,66,0.22)] transition-[filter] hover:brightness-95"
            >
              <Instagram size={16} strokeWidth={2.1} />
              Continue with Instagram
              <ArrowRight size={15} strokeWidth={2.3} />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06] px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-black">
              <Sparkles size={14} strokeWidth={2.2} />
            </span>
            <div>
              <p className="text-[12px] font-medium">StoryStudio</p>
              <p className="text-[10px] text-faint">Stories, from idea to Instagram.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-faint">
            <a href="#showcase" className="transition-colors hover:text-ink">
              Templates
            </a>
            <a href="#features" className="transition-colors hover:text-ink">
              Features
            </a>
            <Link to="/editor" className="transition-colors hover:text-ink">
              Editor
            </Link>
            <span>© {CURRENT_YEAR} StoryStudio</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
