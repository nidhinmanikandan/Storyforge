import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const CURRENT_YEAR = new Date().getFullYear()

export default function LandingFooter() {
  const footerRef = useRef(null)

  useEffect(() => {
    const footer = footerRef.current
    if (!footer) return undefined
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const context = gsap.context(() => {
        gsap.from('.footer-wordmark', {
          y: 40,
          opacity: 0.45,
          duration: 0.8,
          ease: 'power2.out',
          scrollTrigger: { trigger: footer, start: 'top 90%', once: true },
        })
      }, footer)
      return () => context.revert()
    })
    return () => mm.revert()
  }, [])

  return (
    <footer ref={footerRef} className="landing-footer">
      <div className="footer-rule" />
      <p className="footer-wordmark" aria-label="StoryStudio">StoryStudio</p>
      <div className="footer-rule" />
      <div className="footer-meta">
        <Link to="/" className="footer-home">StoryStudio</Link>
        <nav aria-label="Footer navigation">
          <a href="#templates">Templates</a>
          <a href="#workflow">How it works</a>
          <Link to="/editor">Studio</Link>
        </nav>
        <span>© {CURRENT_YEAR} StoryStudio</span>
      </div>
    </footer>
  )
}
