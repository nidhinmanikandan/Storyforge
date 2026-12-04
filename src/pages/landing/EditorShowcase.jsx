import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import IconRail from '../../components/IconRail'
import PropertiesPanel from '../../components/PropertiesPanel'
import StoryPoster from '../../components/StoryPoster'
import TopNavbar from '../../components/TopNavbar'
import TopicPanel from '../../components/TopicPanel'
import { defaultDocument } from '../../data/defaultLayers'

gsap.registerPlugin(ScrollTrigger)

const noop = () => {}

export default function EditorShowcase() {
  const sectionRef = useRef(null)
  const previewClipRef = useRef(null)
  const design = defaultDocument
  const selectedLayer = design.layers.find((layer) => layer.type === 'text') || null

  useLayoutEffect(() => {
    const clip = previewClipRef.current
    if (!clip) return undefined

    const updateScale = () => {
      clip.style.setProperty('--preview-scale', String(clip.clientWidth / 1280))
    }
    const observer = new ResizeObserver(updateScale)
    observer.observe(clip)
    updateScale()

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const root = sectionRef.current
    if (!root) return undefined
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const context = gsap.context(() => {
        gsap.from('.editor-preview-clip', {
          y: 56,
          opacity: 0,
          duration: 1,
          ease: 'power3.out',
          scrollTrigger: { trigger: root, start: 'top 68%', once: true },
        })
      }, root)
      return () => context.revert()
    })
    return () => mm.revert()
  }, [])

  return (
    <section id="studio" ref={sectionRef} className="editor-showcase-section">
      <div className="editor-showcase-heading">
        <div>
          <p className="section-kicker">02 / THE CREATIVE STUDIO</p>
          <h2>Your ideas.<br />Your canvas.</h2>
        </div>
        <p>Every layer, color and detail stays yours to shape.</p>
      </div>

      <div ref={previewClipRef} className="editor-preview-clip">
        <div className="editor-preview-shell" aria-label="Read-only preview of the StoryStudio editor" aria-hidden="true" inert>
          <div className="editor-preview-topbar">
            <TopNavbar onPreview={noop} onExport={noop} />
          </div>
          <div className="editor-preview-workspace">
            <div className="editor-preview-rail"><IconRail activeTool="text" onToolChange={noop} /></div>
            <TopicPanel
              topic="Nature"
              onTopicChange={noop}
              onGenerate={noop}
              isGenerating={false}
              error=""
              design={design}
            />
            <div className="editor-preview-canvas">
              <div className="showcase-canvas-heading">
                <span>Canvas</span><span>Instagram Story · 1080 × 1920</span>
              </div>
              <div className="showcase-story">
                <StoryPoster design={design} isGenerating={false} />
              </div>
              <div className="showcase-canvas-controls">− &nbsp;&nbsp; 100% &nbsp;&nbsp; +</div>
            </div>
            <PropertiesPanel
              design={design}
              selectedLayer={selectedLayer}
              onUpdateLayer={noop}
              onArrange={noop}
              onDuplicate={noop}
              onDelete={noop}
              onPaletteChange={noop}
              onLayoutChange={noop}
              onGenerateVariation={noop}
            />
          </div>
          <div className="editor-preview-shield" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
