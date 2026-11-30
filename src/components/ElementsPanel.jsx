import { Circle, Minus, Square, Triangle, Type } from 'lucide-react'

const elements = [
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'triangle', label: 'Triangle', icon: Triangle },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'text', label: 'Text', icon: Type },
]

export default function ElementsPanel({ onInsert }) {
  return (
    <aside className="flex w-[292px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[14px] font-medium tracking-[-0.01em]">Elements</h2>
        <p className="mt-1 text-[12px] text-faint">Add a basic layer to the poster.</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2.5">
          {elements.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onInsert(id)}
              className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card px-3 py-5 text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <Icon size={20} strokeWidth={1.6} />
              <span className="text-[11px]">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}
