import { useState } from 'react'
import { Layers } from 'lucide-react'
import LayerItem from './LayerItem'

export default function LayersPanel({
  layers = [],
  selectedId,
  onSelectLayer,
  onRenameLayer,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onReorderLayer,
}) {
  const [draggedId, setDraggedId] = useState(null)
  const [dropTargetId, setDropTargetId] = useState(null)
  const visualLayers = [...layers].reverse()

  return (
    <aside className="flex w-[292px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <div className="flex items-center gap-2">
          <Layers size={15} strokeWidth={1.7} className="text-accent" />
          <h2 className="text-[14px] font-medium tracking-[-0.01em]">Layers</h2>
        </div>
        <span className="text-[10px] uppercase tracking-[0.14em] text-faint">
          {layers.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="space-y-1.5">
          {visualLayers.map((layer) => (
            <LayerItem
              key={layer.id}
              layer={layer}
              selected={layer.id === selectedId}
              dropTarget={dropTargetId === layer.id && draggedId !== layer.id}
              onSelect={onSelectLayer}
              onRename={onRenameLayer}
              onToggleVisible={onToggleVisible}
              onToggleLock={onToggleLock}
              onDuplicate={onDuplicateLayer}
              onDelete={onDeleteLayer}
              onDragStart={setDraggedId}
              onDragEnd={() => {
                setDraggedId(null)
                setDropTargetId(null)
              }}
              onDragOver={setDropTargetId}
              onDragLeave={(id) => {
                setDropTargetId((current) => (current === id ? null : current))
              }}
              onDrop={(sourceId, targetId) => {
                if (sourceId && targetId) onReorderLayer(sourceId, targetId)
                setDraggedId(null)
                setDropTargetId(null)
              }}
            />
          ))}
        </div>
        {!visualLayers.length && (
          <p className="rounded-lg border border-line bg-card px-3 py-5 text-center text-[11px] text-faint">
            No layers yet.
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-line px-4 py-3 text-[10px] leading-relaxed text-faint">
        Drag to reorder · double-click a name to rename
      </div>
    </aside>
  )
}
