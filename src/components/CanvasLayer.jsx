import { useEffect, useRef } from 'react'
import PosterArtwork from './PosterArtwork'
import ProceduralGraphic from './ProceduralGraphic'
import { fittedFontSize } from '../utils/textFitting'
import { displayTextLines } from '../designEngine/textMeasurement.js'

function Shape({ layer }) {
  const rotation = `rotate(${layer.rotation || 0} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`
  const stroke = layer.strokeWidth ? layer.stroke || 'none' : 'none'
  const strokeWidth = layer.strokeWidth || 0

  if (layer.shape === 'path') {
    const sx = layer.width / (layer.baseWidth || 1)
    const sy = layer.height / (layer.baseHeight || 1)
    return (
      <g transform={`${rotation} translate(${layer.x} ${layer.y}) scale(${sx} ${sy})`}>
        <path d={layer.d || ''} fill={layer.fill} stroke={stroke} strokeWidth={strokeWidth} />
      </g>
    )
  }

  if (layer.shape === 'ellipse') {
    return (
      <g transform={rotation}>
        <ellipse
          cx={layer.x + layer.width / 2}
          cy={layer.y + layer.height / 2}
          rx={layer.width / 2}
          ry={layer.height / 2}
          fill={layer.fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </g>
    )
  }

  if (layer.shape === 'triangle') {
    const cx = layer.x + layer.width / 2
    return (
      <g transform={rotation}>
        <polygon
          points={`${cx},${layer.y} ${layer.x + layer.width},${layer.y + layer.height} ${layer.x},${layer.y + layer.height}`}
          fill={layer.fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </g>
    )
  }

  if (layer.shape === 'line') {
    const y = layer.y + layer.height / 2
    return (
      <g transform={rotation}>
        <line
          x1={layer.x}
          y1={y}
          x2={layer.x + layer.width}
          y2={y}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <line
          x1={layer.x}
          y1={y}
          x2={layer.x + layer.width}
          y2={y}
          stroke="transparent"
          strokeWidth={Math.max(18, strokeWidth + 12)}
        />
      </g>
    )
  }

  return (
    <g transform={rotation}>
      <rect
        x={layer.x}
        y={layer.y}
        width={layer.width}
        height={layer.height}
        rx={layer.radius || 0}
        fill={layer.fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    </g>
  )
}

function TextLayer({ layer, isEditing, onTextChange, onTextFinish }) {
  const inputRef = useRef(null)
  const fontSize = fittedFontSize(layer)
  const displayValue = displayTextLines(layer).join('\n')

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  const sharedStyle = {
    margin: 0,
    width: '100%',
    height: '100%',
    color: layer.color,
    fontFamily: layer.fontFamily || 'Inter, sans-serif',
    fontSize: `${fontSize}px`,
    fontWeight: layer.fontWeight || 400,
    lineHeight: layer.lineHeight || 1.2,
    letterSpacing: `${layer.letterSpacing || 0}px`,
    textAlign: layer.textAlign || 'left',
    textTransform: layer.textTransform || 'none',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'break-word',
    overflow: 'hidden',
  }

  if (isEditing) {
    return (
      <textarea
        ref={inputRef}
        value={layer.text || ''}
        onChange={(event) => onTextChange(layer.id, event.target.value)}
        onBlur={() => onTextFinish(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onTextFinish(true)
          }
        }}
        onPointerDown={(event) => event.stopPropagation()}
        aria-label={`Edit ${layer.name}`}
        style={{
          ...sharedStyle,
          border: '1px solid var(--color-accent)',
          background: 'rgba(0, 0, 0, 0.35)',
          outline: 'none',
          resize: 'none',
          padding: 0,
        }}
      />
    )
  }

  return (
    <div style={sharedStyle}>
      {displayValue}
    </div>
  )
}

export default function CanvasLayer({
  layer,
  interactive,
  isEditing,
  onPointerDown,
  onDoubleClick,
  onTextChange,
  onTextFinish,
}) {
  if (!layer.visible) return null

  const opacity = Number.isFinite(layer.opacity) ? Math.min(1, Math.max(0, layer.opacity)) : 1
  const canInteract = interactive && !layer.locked && !isEditing
  const handlers = canInteract
    ? {
        onPointerDown: (event) => onPointerDown(event, layer),
        onDoubleClick: (event) => onDoubleClick(event, layer),
        style: { cursor: 'move' },
      }
    : {}

  let content = null

  if (layer.type === 'background') {
    return (
      <rect
        x={layer.x}
        y={layer.y}
        width={layer.width}
        height={layer.height}
        fill={layer.fill}
        opacity={opacity}
        pointerEvents="none"
      />
    )
  }

  if (layer.type === 'image') {
    content = (
      <image
        href={layer.src}
        x={layer.x}
        y={layer.y}
        width={layer.width}
        height={layer.height}
        opacity={opacity}
        preserveAspectRatio={layer.preserveAspectRatio || 'xMidYMid meet'}
        transform={`rotate(${layer.rotation || 0} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`}
      />
    )
  } else if (layer.type === 'shape') {
    content = <g opacity={opacity}><Shape layer={layer} /></g>
  } else if (layer.type === 'procedural') {
    content = (
      <g opacity={opacity} transform={`translate(${layer.x} ${layer.y}) rotate(${layer.rotation || 0} ${layer.width / 2} ${layer.height / 2})`}>
        <ProceduralGraphic layer={layer} />
      </g>
    )
  } else if (layer.type === 'svg') {
    const cx = layer.x + layer.width / 2
    const cy = layer.y + layer.height / 2
    const scale = ((Math.min(layer.width, layer.height) / 560) * (layer.artScale || 1))
    content = (
      <g opacity={opacity} transform={`rotate(${layer.rotation || 0} ${cx} ${cy})`}>
        <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
          <PosterArtwork
            type={layer.artType}
            color={layer.fill}
            secondary={layer.secondary}
            background={layer.background}
          />
        </g>
      </g>
    )
  } else if (layer.type === 'text') {
    content = (
      <g opacity={opacity} transform={`rotate(${layer.rotation || 0} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`}>
        <foreignObject x={layer.x} y={layer.y} width={layer.width} height={layer.height}>
          <div xmlns="http://www.w3.org/1999/xhtml" style={{ width: '100%', height: '100%' }}>
            <TextLayer
              layer={layer}
              isEditing={isEditing}
              onTextChange={onTextChange}
              onTextFinish={onTextFinish}
            />
          </div>
        </foreignObject>
      </g>
    )
  }

  return (
    <g {...handlers} pointerEvents={layer.locked && interactive ? 'none' : undefined}>
      {content}
    </g>
  )
}
