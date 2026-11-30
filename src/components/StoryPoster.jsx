import { LoaderCircle } from 'lucide-react'
import CanvasLayer from './CanvasLayer'
import SelectionOverlay from './SelectionOverlay'
import { createDefaultLayers } from '../data/defaultLayers'

export default function StoryPoster({
  design,
  isGenerating,
  interactive = false,
  selectedId,
  editingId,
  scale = 1,
  onSelectLayer,
  onLayerPointerDown,
  onLayerDoubleClick,
  onHandlePointerDown,
  onTextChange,
  onTextFinish,
}) {
  const layers = design.layers?.length ? design.layers : createDefaultLayers(design)
  const selectedLayer = layers.find((layer) => layer.id === selectedId) || null

  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 1080 1920"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Story poster preview"
        onPointerDown={
          interactive
            ? (event) => {
                if (event.target === event.currentTarget) onSelectLayer?.(null)
              }
            : undefined
        }
      >
        {layers.map((layer) => (
          <CanvasLayer
            key={layer.id}
            layer={layer}
            interactive={interactive}
            isEditing={interactive && editingId === layer.id}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
            onTextChange={onTextChange}
            onTextFinish={onTextFinish}
          />
        ))}
      </svg>

      {interactive && (
        <SelectionOverlay
          layer={selectedLayer}
          scale={scale}
          onHandlePointerDown={onHandlePointerDown}
        />
      )}

      {isGenerating && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/75 text-ink">
          <LoaderCircle size={24} className="animate-spin text-accent" strokeWidth={1.8} />
          <span className="text-[11px] uppercase tracking-[0.22em] text-muted">
            Composing your story
          </span>
        </div>
      )}
    </div>
  )
}
