import { useCallback, useEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import StoryPoster from './StoryPoster'
import { clientToDocument } from '../utils/canvasCoordinates'
import { isTypingTarget } from '../utils/layerUtils'

const ASPECT = 9 / 16
const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
const PADDING_X = 80
const PADDING_Y = 110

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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function wheelDelta(event) {
  return event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
}

export default function Workspace({
  design,
  isGenerating,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  posterRef,
  onAssetDrop,
  editorProps = {},
}) {
  const [viewport, setViewport] = useState({ zoom: 1, panX: 0, panY: 0 })
  const [available, setAvailable] = useState({ width: 0, height: 0 })
  const [spacePressed, setSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const areaRef = useRef(null)
  const viewportRef = useRef(viewport)
  const panGestureRef = useRef(null)

  const applyViewport = useCallback((next) => {
    viewportRef.current = next
    setViewport(next)
  }, [])

  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      setAvailable({
        width: Math.max(0, rect.width - PADDING_X),
        height: Math.max(0, rect.height - PADDING_Y),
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

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.code !== 'Space' || isTypingTarget(event.target)) return
      event.preventDefault()
      setSpacePressed(true)
    }
    const handleKeyUp = (event) => {
      if (event.code === 'Space') setSpacePressed(false)
    }
    const handleBlur = () => setSpacePressed(false)

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])

  const fitted = fitSize(available.width, available.height)
  const displayWidth = Math.round(fitted.width * viewport.zoom)
  const displayHeight = Math.round(fitted.height * viewport.zoom)
  const baseLeft = Math.round((available.width - displayWidth) / 2)
  const baseTop = Math.round((available.height - displayHeight) / 2)

  const zoomTo = useCallback(
    (requestedZoom, clientX, clientY) => {
      const current = viewportRef.current
      const nextZoom = Math.round(clamp(requestedZoom, MIN_ZOOM, MAX_ZOOM) * 1000) / 1000
      if (nextZoom === current.zoom) return

      const area = areaRef.current
      const poster = posterRef.current
      if (!area || !poster) {
        applyViewport({ ...current, zoom: nextZoom })
        return
      }

      const areaRect = area.getBoundingClientRect()
      const x = clientX ?? areaRect.left + areaRect.width / 2
      const y = clientY ?? areaRect.top + areaRect.height / 2
      const documentPoint = clientToDocument(x, y, poster)

      const borderX = Math.max(0, poster.offsetWidth - poster.clientWidth)
      const borderY = Math.max(0, poster.offsetHeight - poster.clientHeight)
      const nextOuterWidth = Math.round(fitted.width * nextZoom)
      const nextOuterHeight = Math.round(fitted.height * nextZoom)
      const nextContentWidth = Math.max(1, nextOuterWidth - borderX)
      const nextContentHeight = Math.max(1, nextOuterHeight - borderY)
      const nextBaseLeft = Math.round((areaRect.width - PADDING_X - nextOuterWidth) / 2)
      const nextBaseTop = Math.round((areaRect.height - PADDING_Y - nextOuterHeight) / 2)
      const nextPanX =
        x - areaRect.left - poster.clientLeft - (documentPoint.x / 1080) * nextContentWidth - nextBaseLeft
      const nextPanY =
        y - areaRect.top - poster.clientTop - (documentPoint.y / 1920) * nextContentHeight - nextBaseTop

      applyViewport({ zoom: nextZoom, panX: nextPanX, panY: nextPanY })
    },
    [applyViewport, fitted.height, fitted.width, posterRef],
  )

  useEffect(() => {
    const el = areaRef.current
    if (!el) return

    const handleWheel = (event) => {
      event.preventDefault()
      const current = viewportRef.current

      if (event.ctrlKey) {
        zoomTo(current.zoom * Math.exp(-wheelDelta(event) * 0.0015), event.clientX, event.clientY)
        return
      }

      if (event.shiftKey) {
        const horizontal = wheelDelta(event) || event.deltaX
        applyViewport({ ...current, panX: current.panX - horizontal })
        return
      }

      applyViewport({
        ...current,
        panX: current.panX - event.deltaX,
        panY: current.panY - wheelDelta(event),
      })
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [applyViewport, zoomTo])

  const changeZoom = (step) => {
    zoomTo(viewportRef.current.zoom + step)
  }

  const fitCanvas = () => {
    applyViewport({ zoom: 1, panX: 0, panY: 0 })
  }

  const handlePanPointerDownCapture = (event) => {
    const panRequested = event.button === 1 || (spacePressed && event.button === 0)
    if (!panRequested) return

    event.preventDefault()
    event.stopPropagation()

    const element = event.currentTarget
    try {
      element.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture may be unavailable for synthetic events.
    }

    const current = viewportRef.current
    panGestureRef.current = {
      pointerId: event.pointerId,
      element,
      startX: event.clientX,
      startY: event.clientY,
      startPanX: current.panX,
      startPanY: current.panY,
    }
    setIsPanning(true)
  }

  const handlePanPointerMove = (event) => {
    const gesture = panGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    event.preventDefault()

    const current = viewportRef.current
    applyViewport({
      ...current,
      panX: gesture.startPanX + (event.clientX - gesture.startX),
      panY: gesture.startPanY + (event.clientY - gesture.startY),
    })
  }

  const handlePanPointerUp = (event) => {
    const gesture = panGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return

    try {
      gesture.element.releasePointerCapture(event.pointerId)
    } catch {
      // Pointer capture may already be released.
    }
    panGestureRef.current = null
    setIsPanning(false)
  }

  const deselectFromWorkspace = (event) => {
    if (event.button !== 0 || panGestureRef.current) return
    if (event.target.closest?.('[data-canvas-controls]')) return
    if (posterRef.current?.contains(event.target)) return
    editorProps.onSelectLayer?.(null)
  }

  const deselectFromPosterFrame = (event) => {
    if (event.button !== 0 || panGestureRef.current) return
    if (event.target === event.currentTarget || event.target.tagName === 'svg') {
      editorProps.onSelectLayer?.(null)
    }
  }

  const viewportClass = [
    isPanning ? 'canvas-panning' : '',
    !isPanning && spacePressed ? 'canvas-space-pan' : '',
  ]
    .filter(Boolean)
    .join(' ')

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

      <div
        ref={areaRef}
        className={`relative min-h-0 flex-1 overflow-hidden ${viewportClass}`}
        onPointerDownCapture={handlePanPointerDownCapture}
        onPointerMove={handlePanPointerMove}
        onPointerUp={handlePanPointerUp}
        onPointerCancel={handlePanPointerUp}
        onPointerDown={deselectFromWorkspace}
        onAuxClick={(event) => event.preventDefault()}
      >
        <div
          className="absolute"
          style={{
            left: baseLeft + viewport.panX,
            top: baseTop + viewport.panY,
            width: displayWidth,
          }}
        >
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] uppercase tracking-[0.2em] text-faint">
            Story preview
          </span>
          <div
            ref={posterRef}
            className="relative overflow-hidden rounded-md border border-line shadow-[0_24px_70px_rgba(0,0,0,0.5)]"
            style={{ width: displayWidth, height: displayHeight }}
            onPointerDown={deselectFromPosterFrame}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const assetId = event.dataTransfer.getData('text/plain')
              if (!assetId) return
              const point = clientToDocument(event.clientX, event.clientY, posterRef.current)
              onAssetDrop?.(assetId, point)
            }}
          >
            <StoryPoster
              design={design}
              isGenerating={isGenerating}
              scale={displayWidth / 1080}
              {...editorProps}
            />
          </div>
        </div>

        <div
          data-canvas-controls
          className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-line bg-panel p-1 shadow-[0_12px_30px_rgba(0,0,0,0.35)]"
        >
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
            onClick={() => zoomTo(1)}
          >
            {Math.round(viewport.zoom * 100)}%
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
            title="Fit to canvas"
            aria-label="Fit to canvas"
            onClick={fitCanvas}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink"
          >
            <Maximize2 size={14} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </main>
  )
}
