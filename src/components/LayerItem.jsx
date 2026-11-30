import { useState } from 'react'
import {
  Circle,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Lock,
  Minus,
  Shapes,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Type,
  Unlock,
} from 'lucide-react'

function LayerIcon({ layer }) {
  if (layer.type === 'image') return <ImageIcon size={14} strokeWidth={1.7} />
  if (layer.type === 'text') return <Type size={14} strokeWidth={1.7} />
  if (layer.type === 'svg') return <Sparkles size={14} strokeWidth={1.7} />
  if (layer.type === 'background') return <Square size={14} strokeWidth={1.7} />
  if (layer.shape === 'circle' || layer.shape === 'ellipse') return <Circle size={14} strokeWidth={1.7} />
  if (layer.shape === 'triangle') return <Triangle size={14} strokeWidth={1.7} />
  if (layer.shape === 'line') return <Minus size={14} strokeWidth={1.7} />
  return <Shapes size={14} strokeWidth={1.7} />
}

export default function LayerItem({
  layer,
  selected,
  dropTarget,
  onSelect,
  onRename,
  onToggleVisible,
  onToggleLock,
  onDuplicate,
  onDelete,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(layer.name)

  const startRename = () => {
    setName(layer.name)
    setRenaming(true)
  }

  const commitRename = () => {
    const next = name.trim()
    if (next && next !== layer.name) onRename(layer.id, next)
    else setName(layer.name)
    setRenaming(false)
  }

  return (
    <div
      draggable={!renaming}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', layer.id)
        onDragStart?.(layer.id)
      }}
      onDragEnd={onDragEnd}
      onDragOver={(event) => {
        event.preventDefault()
        onDragOver?.(layer.id)
      }}
      onDragLeave={() => onDragLeave?.(layer.id)}
      onDrop={(event) => {
        event.preventDefault()
        onDrop?.(event.dataTransfer.getData('text/plain'), layer.id)
      }}
      onClick={() => onSelect(layer.id)}
      className={`group flex items-center gap-2 rounded-lg border px-2 py-2 transition-colors ${
        selected
          ? 'border-accent bg-card text-accent'
          : dropTarget
            ? 'border-accent/60 bg-card text-ink'
            : 'border-transparent bg-card/40 text-muted hover:bg-card hover:text-ink'
      } ${layer.visible ? '' : 'opacity-50'}`}
    >
      <GripVertical size={12} className="shrink-0 text-faint opacity-60 group-hover:opacity-100" />
      <span className="shrink-0 text-faint group-hover:text-muted">
        <LayerIcon layer={layer} />
      </span>

      {renaming ? (
        <input
          autoFocus
          value={name}
          aria-label="Layer name"
          onChange={(event) => setName(event.target.value)}
          onBlur={commitRename}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Enter') commitRename()
            if (event.key === 'Escape') {
              setName(layer.name)
              setRenaming(false)
            }
          }}
          onClick={(event) => event.stopPropagation()}
          className="min-w-0 flex-1 rounded border border-accent bg-workspace px-1.5 py-0.5 text-[11px] text-ink outline-none"
        />
      ) : (
        <span
          onDoubleClick={(event) => {
            event.stopPropagation()
            startRename()
          }}
          title="Double-click to rename"
          className="min-w-0 flex-1 truncate text-[11px]"
        >
          {layer.name}
        </span>
      )}

      <button
        type="button"
        title={layer.visible ? 'Hide layer' : 'Show layer'}
        aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
        onClick={(event) => {
          event.stopPropagation()
          onToggleVisible(layer.id, !layer.visible)
        }}
        className="text-faint transition-colors hover:text-accent"
      >
        {layer.visible ? <Eye size={13} strokeWidth={1.7} /> : <EyeOff size={13} strokeWidth={1.7} />}
      </button>
      <button
        type="button"
        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
        aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
        onClick={(event) => {
          event.stopPropagation()
          onToggleLock(layer.id, !layer.locked)
        }}
        className={`transition-colors hover:text-accent ${layer.locked ? 'text-accent' : 'text-faint'}`}
      >
        {layer.locked ? <Lock size={13} strokeWidth={1.7} /> : <Unlock size={13} strokeWidth={1.7} />}
      </button>
      <button
        type="button"
        title="Duplicate layer"
        aria-label="Duplicate layer"
        disabled={layer.locked}
        onClick={(event) => {
          event.stopPropagation()
          onDuplicate(layer.id)
        }}
        className="text-faint transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Copy size={13} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        title="Delete layer"
        aria-label="Delete layer"
        disabled={layer.locked}
        onClick={(event) => {
          event.stopPropagation()
          onDelete(layer.id)
        }}
        className="text-faint transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Trash2 size={13} strokeWidth={1.7} />
      </button>
    </div>
  )
}
