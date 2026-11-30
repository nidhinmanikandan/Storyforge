import { Copy, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import StoryPoster from './StoryPoster'

const actions = [
  { id: 'rename', label: 'Rename template', icon: Pencil },
  { id: 'duplicate', label: 'Duplicate template', icon: Copy },
  { id: 'update', label: 'Update template with current design', icon: RefreshCw },
  { id: 'delete', label: 'Delete template', icon: Trash2 },
]

export default function TemplateCard({
  template,
  previewDocument,
  onApply,
  onAction,
}) {
  const readOnly = Boolean(template.isBuiltIn)
  const document = previewDocument || template.document

  return (
    <div className="group rounded-xl border border-line bg-card p-2 transition-colors hover:border-accent">
      <button
        type="button"
        title={`Apply ${template.name}`}
        aria-label={`Apply ${template.name}`}
        onClick={() => onApply?.(template)}
        className="block w-full overflow-hidden rounded-lg bg-workspace text-left"
      >
        <div className="pointer-events-none relative aspect-[9/16] w-full overflow-hidden">
          <StoryPoster design={document} isGenerating={false} interactive={false} />
        </div>
      </button>

      <div className="mt-2 min-h-[34px]">
        <div className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-ink">{template.name}</p>
            <p className="mt-0.5 truncate text-[10px] text-faint">
              {template.category || 'Uncategorized'}
            </p>
          </div>
          {readOnly && (
            <span className="mt-0.5 shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-faint">
              Built-in
            </span>
          )}
        </div>

        {!readOnly && (
          <div className="mt-2 flex justify-between border-t border-line pt-1.5">
            {actions.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => onAction?.(id, template)}
                className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-workspace hover:text-accent"
              >
                <Icon size={12} strokeWidth={1.8} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
