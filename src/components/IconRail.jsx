import {
  Image,
  Layers,
  LayoutTemplate,
  Settings2,
  Shapes,
  Sparkles,
  Type,
} from 'lucide-react'

const tools = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'images', label: 'Images', icon: Image },
  { id: 'elements', label: 'Elements', icon: Shapes },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'ai', label: 'Generate', icon: Sparkles },
]

export default function IconRail({ activeTool = 'text', onToolChange }) {
  return (
    <nav
      aria-label="Editor tools"
      className="flex w-16 shrink-0 flex-col items-center border-r border-line bg-panel py-4"
    >
      <div className="flex flex-col gap-1.5">
        {tools.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={activeTool === id}
            onClick={() => onToolChange?.(id)}
            className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
              activeTool === id
                ? 'bg-card text-accent'
                : 'text-faint hover:bg-card hover:text-ink'
            }`}
          >
            {activeTool === id && (
              <span className="absolute -left-3 h-5 w-[2px] rounded-full bg-accent" />
            )}
            <Icon size={18} strokeWidth={1.7} />
          </button>
        ))}
      </div>

      <div className="mt-auto border-t border-line pt-4">
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-faint transition-colors hover:bg-card hover:text-ink"
        >
          <Settings2 size={18} strokeWidth={1.7} />
        </button>
      </div>
    </nav>
  )
}
