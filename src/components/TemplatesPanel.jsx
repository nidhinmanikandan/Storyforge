import { useCallback, useEffect, useMemo, useState } from 'react'
import { Save, Search } from 'lucide-react'
import SaveTemplateDialog from './SaveTemplateDialog'
import TemplateCard from './TemplateCard'
import { builtInTemplates } from '../data/builtInTemplates'
import {
  deleteCustomTemplate,
  duplicateCustomTemplate,
  hydrateTemplates,
  loadTemplates,
  saveCustomTemplate,
  updateCustomTemplate,
} from '../utils/templateStorage'

function matchesSearch(template, search) {
  if (!search) return true
  return `${template.name} ${template.category || ''}`.toLowerCase().includes(search)
}

export default function TemplatesPanel({ design, onApplyTemplate }) {
  const [templates, setTemplates] = useState([])
  const [previews, setPreviews] = useState({})
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('mine')
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async (fallbackError) => {
    const loaded = loadTemplates()
    setTemplates(loaded.templates)

    const hydrated = await hydrateTemplates(loaded.templates)
    setPreviews(hydrated.previews)
    setError(fallbackError || loaded.error || hydrated.error || '')
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) refresh()
    })
    return () => {
      active = false
    }
  }, [refresh])

  const search = query.trim().toLowerCase()
  const visibleTemplates = useMemo(
    () =>
      (tab === 'mine' ? templates : builtInTemplates).filter((template) =>
        matchesSearch(template, search),
      ),
    [search, tab, templates],
  )

  const handleApply = (template) => {
    const preview = previews[template.id]
    onApplyTemplate?.(preview?.document || template.document, preview?.assets || [])
  }

  const handleAction = async (action, template) => {
    if (action === 'delete') {
      if (!window.confirm(`Delete "${template.name}"? This cannot be undone.`)) return
      setBusy(true)
      const result = await deleteCustomTemplate(template.id)
      setBusy(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      await refresh()
      return
    }

    if (action === 'duplicate') {
      setBusy(true)
      const result = await duplicateCustomTemplate(template.id)
      setBusy(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      await refresh()
      return
    }

    setDialog({ mode: action, template })
  }

  const handleDialogSave = async (metadata) => {
    const current = dialog
    if (!current) return

    setBusy(true)
    let result
    if (current.mode === 'create') {
      result = await saveCustomTemplate({ design, ...metadata })
    } else if (current.mode === 'update') {
      result = await updateCustomTemplate(current.template.id, { design, ...metadata })
    } else {
      result = await updateCustomTemplate(current.template.id, metadata)
    }
    setBusy(false)

    if (!result.ok) {
      setError(result.error)
      return
    }
    setDialog(null)
    await refresh(result.error)
  }

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="shrink-0 border-b border-line px-4 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-medium tracking-[-0.01em]">Templates</h2>
          <span className="text-[10px] text-faint">{templates.length} saved</span>
        </div>

        <button
          type="button"
          onClick={() => setDialog({ mode: 'create' })}
          className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[12px] font-medium text-white transition-[filter] hover:brightness-95"
        >
          <Save size={15} strokeWidth={2} />
          Save current design as template
        </button>

        <div className="relative mt-3">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search templates"
            aria-label="Search templates"
            className="h-9 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[12px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
        </div>

        <div className="mt-3 flex gap-1 rounded-lg border border-line bg-card p-1">
          {[
            { id: 'mine', label: 'My Templates' },
            { id: 'builtin', label: 'Built-in' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
              className={`flex-1 rounded-md py-1.5 text-[11px] transition-colors ${
                tab === item.id
                  ? 'bg-workspace text-accent'
                  : 'text-faint hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-line bg-card px-3 py-2 text-[11px] leading-relaxed text-ink"
          >
            {error}
          </p>
        )}

        {visibleTemplates.length ? (
          <div className="grid grid-cols-2 gap-3">
            {visibleTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                previewDocument={previews[template.id]?.document}
                onApply={handleApply}
                onAction={handleAction}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-line bg-card px-3 py-8 text-center text-[11px] leading-relaxed text-faint">
            {search
              ? 'No templates match your search.'
              : tab === 'mine'
                ? 'No saved templates yet. Save your current design to get started.'
                : 'No built-in templates available.'}
          </p>
        )}
      </div>

      <SaveTemplateDialog
        key={dialog ? `${dialog.mode}-${dialog.template?.id || 'new'}` : 'closed'}
        open={Boolean(dialog)}
        mode={dialog?.mode || 'create'}
        initialName={dialog?.template?.name || ''}
        initialMetadata={dialog?.template || {}}
        busy={busy}
        onSave={handleDialogSave}
        onClose={() => setDialog(null)}
      />
    </aside>
  )
}
