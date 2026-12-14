import { useEffect, useRef } from 'react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import Instagram from '../../components/InstagramIcon'
import StoryPoster from '../../components/StoryPoster'
import { apiUrl } from '../../utils/apiUrl'
import { heroTemplates } from './posterSet'

const posterPositions = [
  'hero-poster hero-poster-nature',
  'hero-poster hero-poster-space',
  'hero-poster hero-poster-peach',
  'hero-poster hero-poster-navy',
  'hero-poster hero-poster-mono',
  'hero-poster hero-poster-mint',
]

export default function HeroSection({ hasAccess }) {
  const heroRef = useRef(null)

  useEffect(() => {
    const root = heroRef.current
    if (!root) return undefined

    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const context = gsap.context(() => {
        gsap.from('.hero-eyebrow, .hero-title-line, .hero-description, .hero-actions', {
          y: 28,
          opacity: 0,
          duration: 0.9,
          stagger: 0.12,
          ease: 'power3.out',
          delay: 0.12,
        })
        gsap.from('.hero-poster', {
          y: 46,
          opacity: 0,
          scale: 0.94,
          duration: 0.85,
          stagger: 0.1,
          ease: 'power3.out',
          delay: 0.25,
        })
        gsap.utils.toArray('.hero-poster').forEach((poster, index) => {
          gsap.to(poster, {
            y: index % 2 ? -10 : 10,
            duration: 3.2 + index * 0.25,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            delay: index * 0.12,
          })
        })
      }, root)

      const posters = root.querySelectorAll('.hero-poster')
      const pointerTweens = new Map()
      const onPointerMove = (event) => {
        const bounds = root.getBoundingClientRect()
        const x = (event.clientX - bounds.left) / bounds.width - 0.5
        posters.forEach((poster, index) => {
          const depth = (index % 3 + 1) * 5
          pointerTweens.get(poster)?.kill()
          pointerTweens.set(
            poster,
            gsap.to(poster, { x: x * depth, duration: 0.8, ease: 'power2.out' }),
          )
        })
      }
      root.addEventListener('pointermove', onPointerMove)
      return () => {
        root.removeEventListener('pointermove', onPointerMove)
        pointerTweens.forEach((tween) => tween.kill())
        context.revert()
      }
    })
    return () => mm.revert()
  }, [])

  return (
    <section ref={heroRef} className="landing-hero">
      <div className="hero-poster-field" aria-hidden="true">
        {heroTemplates.map((template, index) => (
          <div key={template.id} className={posterPositions[index]}>
            <StoryPoster design={template.document} isGenerating={false} />
          </div>
        ))}
      </div>

      <div className="hero-copy">
        <p className="hero-eyebrow">YOUR CREATIVE WORKSPACE</p>
        <h1 className="hero-title">
          <span className="hero-title-line">Make stories</span>
          <span className="hero-title-line">worth sharing.</span>
        </h1>
        <p className="hero-description">From your first idea to your next Instagram Story.</p>
        <div className="hero-actions">
          {hasAccess ? (
            <Link to="/editor" className="hero-primary">
              Start creating <ArrowRight size={17} />
            </Link>
          ) : (
            <a href={apiUrl('/api/auth/instagram/start')} className="hero-primary">
              Start creating <ArrowRight size={17} />
            </a>
          )}
          {hasAccess ? (
            <Link to="/connect" className="hero-secondary"><Instagram size={16} /> Connect Instagram</Link>
          ) : (
            <a href={apiUrl('/api/auth/instagram/start')} className="hero-secondary"><Instagram size={16} /> Connect Instagram</a>
          )}
        </div>
      </div>

      <a href="#templates" className="hero-scroll" aria-label="Scroll to templates">
        <ArrowDown size={19} strokeWidth={1.5} />
      </a>
    </section>
  )
}
