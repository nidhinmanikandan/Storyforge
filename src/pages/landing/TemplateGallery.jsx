import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import StoryPoster from '../../components/StoryPoster'
import { galleryTemplates } from './posterSet'

gsap.registerPlugin(ScrollTrigger)

export default function TemplateGallery() {
  const sectionRef = useRef(null)
  const trackRef = useRef(null)
  const [progress, setProgress] = useState(0)
  const [mobileIndex, setMobileIndex] = useState(0)

  useEffect(() => {
    const section = sectionRef.current
    const track = trackRef.current
    if (!section || !track) return undefined

    const media = gsap.matchMedia()
    media.add('(min-width: 800px) and (prefers-reduced-motion: no-preference)', () => {
      const getDistance = () => Math.max(0, track.scrollWidth - section.clientWidth + 64)
      const tween = gsap.to(track, {
        x: () => -getDistance(),
        ease: 'none',
        scrollTrigger: {
          id: 'story-template-gallery',
          trigger: section,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.8,
          invalidateOnRefresh: true,
          onUpdate: (self) => setProgress(self.progress),
        },
      })
      return () => {
        tween.scrollTrigger?.kill()
        tween.kill()
      }
    })

    const onMobileScroll = () => {
      if (window.matchMedia('(min-width: 800px)').matches) return
      const max = section.scrollWidth - section.clientWidth
      setProgress(max > 0 ? section.scrollLeft / max : 0)
      const cards = track.querySelectorAll('.template-card')
      if (cards.length) {
        const left = section.scrollLeft
        let closest = 0
        let distance = Number.POSITIVE_INFINITY
        cards.forEach((card, index) => {
          const nextDistance = Math.abs(card.offsetLeft - left)
          if (nextDistance < distance) {
            closest = index
            distance = nextDistance
          }
        })
        setMobileIndex(closest)
      }
    }

    section.addEventListener('scroll', onMobileScroll, { passive: true })
    const observer = new ResizeObserver(() => ScrollTrigger.refresh())
    observer.observe(section)
    return () => {
      section.removeEventListener('scroll', onMobileScroll)
      observer.disconnect()
      media.revert()
    }
  }, [])

  const moveGallery = (direction) => {
    const section = sectionRef.current
    const track = trackRef.current
    if (!section || !track) return
    if (window.matchMedia('(min-width: 800px) and (prefers-reduced-motion: no-preference)').matches) {
      const trigger = ScrollTrigger.getById('story-template-gallery')
      if (!trigger) return
      const amount = Math.max(180, (trigger.end - trigger.start) * 0.28)
      trigger.scroll(trigger.scroll() + direction * amount)
      ScrollTrigger.update()
      return
    }

    const nextIndex = Math.max(0, Math.min(galleryTemplates.length - 1, mobileIndex + direction * 2))
    const card = track.querySelectorAll('.template-card')[nextIndex]
    if (!card) return
    setMobileIndex(nextIndex)
    section.scrollTo({ left: card.offsetLeft, behavior: 'smooth' })
  }

  return (
    <section id="templates" className="template-gallery-section">
      <div className="gallery-head">
        <div>
          <p className="section-kicker">01 / THE POSSIBILITIES</p>
          <h2>One idea. Endless expressions.</h2>
        </div>
        <p className="gallery-support">Explore a collection of editable Story templates.</p>
      </div>

      <div ref={sectionRef} className="template-gallery-viewport" aria-label="Story templates">
        <div className="gallery-shape gallery-shape-left" aria-hidden="true" />
        <div className="gallery-shape gallery-shape-right" aria-hidden="true" />
        <div ref={trackRef} className="template-gallery-track">
          {galleryTemplates.map((template, index) => (
            <article key={template.id} className={`template-card template-card-${index % 5}`}>
              <div className="template-poster-frame">
                <StoryPoster design={template.document} isGenerating={false} />
              </div>
              <p className="template-card-name">{template.name}</p>
              <p className="template-card-category">{template.category}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="gallery-controls">
        <div className="gallery-arrows">
          <button type="button" aria-label="Previous templates" onClick={() => moveGallery(-1)}>
            <ArrowLeft size={19} strokeWidth={1.5} />
          </button>
          <button type="button" aria-label="Next templates" onClick={() => moveGallery(1)}>
            <ArrowRight size={19} strokeWidth={1.5} />
          </button>
        </div>
        <div className="gallery-progress" aria-label={`${Math.round(progress * 100)}% through templates`}>
          <span style={{ transform: `scaleX(${Math.max(0.08, progress)})` }} />
        </div>
        <span className="gallery-count">{String(Math.min(galleryTemplates.length, Math.round(progress * (galleryTemplates.length - 1)) + 1)).padStart(2, '0')} / {galleryTemplates.length}</span>
      </div>
    </section>
  )
}
