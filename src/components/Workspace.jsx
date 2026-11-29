import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import StoryPoster from './StoryPoster'

const ASPECT = 9 / 16

function fitSize(width, height) {
  if (!width || !height) return { width: 360, height: 640 }
  let w = width
  let h = w / ASPECT
  if (h > height) {
    h = height
    w = h * ASPECT
  }
  return { width: Math.floor(w), height: Math.floor(h) }
}

export default function Workspace({
  design,
  isGenerating,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) {
  const [zoom, setZoom] = useState(1)
  const [available, setAvailable] = useState({ width: 0, height: 0 })
  const areaRef = useRef(null)

  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      const paddingX = 80
      const paddingY = 120
      setAvailable({
        width: Math.max(0, rect.width - paddingX),
        height: Math.max(0, rect.height - paddingY),
      })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  const fitted = fitSize(available.width, available.height)
  const displayWidth = Math.round(fitted.width * zoom)
  const displayHeight = Math.round(fitted.height * zoom)

  const changeZoom = (step) => {
    setZoom((current) => Math.min(1.6, Math.max(0.5, Math.round((current + step) * 10) / 10)))
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-workspace">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-5">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-medium">Canvas</span>
          <span className="text-[11px] text-faint">Instagram Story · 1080 × 1920</span>
        </div>
        <div className="flex items-center gap-1 text-faint">
          <button
            type="button"
            title="Undo"
            aria-label="Undo"
            onClick={onUndo}
            disabled={!canUndo}
            className="rounded-md p-1.5 hover:bg-card hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 size={16} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            title="Redo"
            aria-label="Redo"
            onClick={onRedo}
            disabled={!canRedo}
            className="rounded-md p-1.5 hover:bg-card hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 size={16} strokeWidth={1.7} />
          </button>
        </div>
      </div>

      <div ref={areaRef} className="relative min-h-0 flex-1 overflow-auto p-10">
        <div className="m-auto flex w-max flex-col items-center gap-3">
          <span className="text-[10px] uppercase tracking-[0.2em] text-faint">
            Story preview
          </span>
          <div
            className="relative overflow-hidden rounded-md border border-line shadow-[0_24px_70px_rgba(0,0,0,0.5)]"
            style={{ width: displayWidth, height: displayHeight }}
          >
            <StoryPoster design={design} isGenerating={isGenerating} />
          </div>
        </div>

        <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-line bg-panel p-1 shadow-[0_12px_30px_rgba(0,0,0,0.35)]">
          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => changeZoom(-0.1)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink"
          >
            <Minus size={15} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            title="Reset zoom"
            className="min-w-[52px] text-center text-[11px] text-ink hover:text-accent"
            onClick={() => setZoom(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => changeZoom(0.1)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink"
          >
            <Plus size={15} strokeWidth={1.8} />
          </button>
          <span className="mx-1 h-4 w-px bg-line" />
          <button
            type="button"
            title="Fit to screen"
            aria-label="Fit to screen"
            onClick={() => setZoom(1)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink"
          >
            <Maximize2 size={14} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </main>
  )
}
