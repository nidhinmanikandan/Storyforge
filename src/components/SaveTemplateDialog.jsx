import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import {
  DESIGN_STYLES,
  SUPPORTED_CONTENT_ROLES,
  normalizeTemplateMetadata,
} from '../data/aiDesignMetadata'

const modeConfig = {
  create: {
    title: 'Save as template',
    description: 'Save the current poster design so you can reuse it later.',
    submitLabel: 'Save template',
  },
  rename: {
    title: 'Template settings',
    description: 'Update the name, details and AI metadata for this template.',
    submitLabel: 'Save changes',
  },
  update: {
    title: 'Update template',
    description: 'Replace this template with the current poster design.',
    submitLabel: 'Update template',
  },
}

function parseTags(value) {
  return [...new Set(
    value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
  )]
}

export default function SaveTemplateDialog({
  open,
  mode = 'create',
  initialName = '',
  initialMetadata = {},
  busy = false,
  onSave,
  onClose,
}) {
  const metadata = normalizeTemplateMetadata(initialMetadata)
  const [name, setName] = useState(initialName)
  const [category, setCategory] = useState(
    metadata.category === 'Uncategorized' ? '' : metadata.category,
  )
  const [tags, setTags] = useState(metadata.tags.join(', '))
  const [style, setStyle] = useState(metadata.style)
  const [mood, setMood] = useState(metadata.mood)
  const [aiEnabled, setAiEnabled] = useState(metadata.aiEnabled)
  const [contentRoles, setContentRoles] = useState(metadata.contentRoles)
  const config = modeConfig[mode] || modeConfig.create

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const toggleRole = (role) => {
    setContentRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    )
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName || busy) return
    onSave?.({
      name: trimmedName,
      category: category.trim(),
      tags: parseTags(tags),
      style,
      mood: mood.trim(),
      aiEnabled,
      contentRoles: aiEnabled ? contentRoles : [],
    })
  }

  const inputClass =
    'h-10 w-full rounded-lg border border-line bg-card px-3 text-[12px] text-ink outline-none placeholder:text-faint focus:border-accent disabled:opacity-50'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
      onClick={() => !busy && onClose?.()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={config.title}
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-[400px] overflow-y-auto rounded-xl border border-line bg-panel p-5 shadow-[0_24px_70px_rgba(0,0,0,0.6)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-medium text-ink">{config.title}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-faint">{config.description}</p>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={busy}
            className="rounded-md p-1 text-faint transition-colors hover:bg-card hover:text-ink"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <label className="mt-5 block">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Template name
          </span>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="My poster template"
            disabled={busy}
            className={inputClass}
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
              Category
            </span>
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="e.g. Nature"
              disabled={busy}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
              Mood
            </span>
            <input
              value={mood}
              onChange={(event) => setMood(event.target.value)}
              placeholder="e.g. Calm"
              disabled={busy}
              className={inputClass}
            />
          </label>
        </div>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Tags <span className="normal-case tracking-normal">(comma separated)</span>
          </span>
          <input
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            placeholder="nature, editorial, green"
            disabled={busy}
            className={inputClass}
          />
        </label>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Design style
          </span>
          <select
            value={style}
            onChange={(event) => setStyle(event.target.value)}
            disabled={busy}
            className={`${inputClass} appearance-none`}
          >
            {DESIGN_STYLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-card px-3 py-2.5">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(event) => setAiEnabled(event.target.checked)}
            disabled={busy}
            className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]"
          />
          <span>
            <span className="block text-[11px] text-ink">AI enabled</span>
            <span className="mt-0.5 block text-[10px] leading-relaxed text-faint">
              Include this template in automatic AI selection.
            </span>
          </span>
        </label>

        <div className="mt-4">
          <span className="mb-2 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Supported content roles
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SUPPORTED_CONTENT_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                disabled={busy || !aiEnabled}
                onClick={() => toggleRole(role)}
                aria-pressed={contentRoles.includes(role)}
                className={`rounded-full border px-2.5 py-1 text-[10px] capitalize transition-colors disabled:opacity-40 ${
                  contentRoles.includes(role)
                    ? 'border-accent bg-card text-accent'
                    : 'border-line bg-card text-muted hover:text-ink'
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-9 rounded-lg border border-line bg-card px-4 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="h-9 rounded-lg bg-accent px-4 text-[11px] font-medium text-black transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Working…' : config.submitLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
