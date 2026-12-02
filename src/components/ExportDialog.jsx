import { useEffect, useRef, useState } from 'react'
import { Camera, Download, LoaderCircle, X } from 'lucide-react'
import StoryPoster from './StoryPoster'
import {
  createPosterJpeg,
  downloadJpeg,
  POSTER_HEIGHT,
  POSTER_WIDTH,
} from '../utils/posterExport'

export default function ExportDialog({ design, onClose }) {
  const previewRef = useRef(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isDownloading) onClose?.()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isDownloading, onClose])

  const handleDownload = async () => {
    if (isDownloading) return

    const svg = previewRef.current?.querySelector('svg')
    if (!svg) {
      setError('The poster preview is not ready yet.')
      return
    }

    setIsDownloading(true)
    setError('')

    try {
      const blob = await createPosterJpeg(svg)
      downloadJpeg(blob)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed. Please try again.')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
      onClick={() => {
        if (!isDownloading) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Export Design"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-[420px] rounded-xl border border-line bg-panel p-5 shadow-[0_24px_70px_rgba(0,0,0,0.6)]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-medium text-ink">Export Design</h2>
          <button
            type="button"
            aria-label="Close export"
            disabled={isDownloading}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div
          ref={previewRef}
          className="mx-auto mt-4 overflow-hidden rounded-md border border-line bg-card"
          style={{ width: 216, height: 384 }}
        >
          <StoryPoster design={design} isGenerating={false} />
        </div>

        <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-faint">Resolution</span>
          <span className="text-[12px] text-ink">
            {POSTER_WIDTH} × {POSTER_HEIGHT} px
          </span>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-[11px] text-[#ff9b9b]">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[12px] font-medium text-black transition-[filter] hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
          >
            {isDownloading ? (
              <LoaderCircle size={15} className="animate-spin" strokeWidth={2} />
            ) : (
              <Download size={15} strokeWidth={2} />
            )}
            {isDownloading ? 'Exporting…' : 'Download Image'}
          </button>

          <button
            type="button"
            disabled
            className="flex h-10 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-line bg-card px-3 text-[12px] text-faint opacity-70"
          >
            <Camera size={15} strokeWidth={1.8} />
            Post to Instagram Story
            <span className="rounded border border-line px-1.5 py-0.5 text-[9px] uppercase tracking-[0.12em] text-muted">
              Coming Soon
            </span>
          </button>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="h-9 rounded-lg border border-line bg-card px-4 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
