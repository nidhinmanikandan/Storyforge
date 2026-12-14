import { useEffect, useRef, useState } from 'react'
import { Camera, Download, LoaderCircle, Unplug, X } from 'lucide-react'
import StoryPoster from './StoryPoster'
import { useAuth } from '../auth/AuthContext'
import {
  createPosterJpeg,
  downloadJpeg,
  POSTER_HEIGHT,
  POSTER_WIDTH,
} from '../utils/posterExport'
import { apiUrl } from '../utils/apiUrl'

async function createPublishRequestKey(blob) {
  const digest = new Uint8Array(await window.crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
  const bytes = Array.from(digest.slice(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export default function ExportDialog({ design, onClose }) {
  const { account } = useAuth()
  const previewRef = useRef(null)
  const [action, setAction] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reconnect, setReconnect] = useState(false)
  const isBusy = action !== ''
  const username = account?.username || 'instagram'

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isBusy) onClose?.()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBusy, onClose])

  const handleDownload = async () => {
    if (isBusy) return

    const svg = previewRef.current?.querySelector('svg')
    if (!svg) {
      setError('The poster preview is not ready yet.')
      return
    }

    setAction('downloading')
    setError('')
    setSuccess('')

    try {
      const blob = await createPosterJpeg(svg)
      downloadJpeg(blob)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed. Please try again.')
    } finally {
      setAction('')
    }
  }

  const handlePublish = async () => {
    if (isBusy) return

    const svg = previewRef.current?.querySelector('svg')
    if (!svg) {
      setError('The poster preview is not ready yet.')
      return
    }

    setAction('publishing')
    setError('')
    setSuccess('')
    setReconnect(false)

    try {
      const blob = await createPosterJpeg(svg)
      const idempotencyKey = await createPublishRequestKey(blob)
      const response = await fetch(apiUrl('/api/instagram/publish-story'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'image/jpeg',
          'Idempotency-Key': idempotencyKey,
        },
        body: blob,
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok || result.success !== true || !result.mediaId) {
        setReconnect(Boolean(result.reconnect) || response.status === 401)
        throw new Error(
          typeof result.error === 'string'
            ? result.error
            : 'Instagram Story publishing failed. Please try again later.',
        )
      }
      setSuccess(`Story published to @${username}`)
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? 'Could not reach the StoryStudio backend. Make sure it is running and try again.'
          : cause instanceof Error
            ? cause.message
            : 'Instagram Story publishing failed. Please try again.',
      )
    } finally {
      setAction('')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
      onClick={() => {
        if (!isBusy) onClose?.()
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
            disabled={isBusy}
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

        <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-faint">Publishing to</span>
          <span className="max-w-[230px] truncate text-[12px] text-accent">@{username}</span>
        </div>

        {error && (
          <div role="alert" className="mt-3 text-[11px] text-[#ff9b9b]">
            <p>{error}</p>
            {reconnect && (
              <a
                href={apiUrl('/api/auth/instagram/start?reauth=1')}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1.5 text-[11px] text-ink transition-colors hover:border-accent"
              >
                <Unplug size={12} strokeWidth={2} />
                Reconnect Instagram
              </a>
            )}
          </div>
        )}
        {success && (
          <p role="status" className="mt-3 text-[11px] text-accent">
            {success}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isBusy}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[12px] font-medium text-white transition-[filter] hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
          >
            {action === 'downloading' ? (
              <LoaderCircle size={15} className="animate-spin" strokeWidth={2} />
            ) : (
              <Download size={15} strokeWidth={2} />
            )}
            {action === 'downloading' ? 'Exporting…' : 'Download Image'}
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={isBusy}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-card px-3 text-[12px] text-ink transition-colors hover:border-accent disabled:cursor-wait disabled:opacity-60"
          >
            {action === 'publishing' ? (
              <LoaderCircle size={15} className="animate-spin" strokeWidth={2} />
            ) : (
              <Camera size={15} strokeWidth={1.8} />
            )}
            {action === 'publishing' ? 'Publishing Story…' : 'Post to Instagram Story'}
          </button>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="h-9 rounded-lg border border-line bg-card px-4 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
