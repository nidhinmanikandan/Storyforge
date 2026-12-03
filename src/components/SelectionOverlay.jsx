const HANDLES = [
  { id: 'nw', x: 0, y: 0 },
  { id: 'n', x: 0.5, y: 0 },
  { id: 'ne', x: 1, y: 0 },
  { id: 'e', x: 1, y: 0.5 },
  { id: 'se', x: 1, y: 1 },
  { id: 's', x: 0.5, y: 1 },
  { id: 'sw', x: 0, y: 1 },
  { id: 'w', x: 0, y: 0.5 },
]

export default function SelectionOverlay({ layer, scale, onHandlePointerDown }) {
  if (!layer || !layer.visible) return null

  const safeScale = scale > 0 ? scale : 1
  const strokeWidth = 2 / safeScale
  const handleSize = 10 / safeScale
  const rotationDistance = 34 / safeScale
  const cx = layer.x + layer.width / 2
  const cy = layer.y + layer.height / 2
  const height = Math.max(layer.height, strokeWidth * 4)
  const top = cy - height / 2

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox="0 0 1080 1920"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g transform={`rotate(${layer.rotation || 0} ${cx} ${cy})`}>
        <rect
          x={layer.x}
          y={top}
          width={layer.width}
          height={height}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={strokeWidth}
          strokeDasharray={layer.locked ? `${6 / safeScale} ${4 / safeScale}` : undefined}
        />

        {!layer.locked && (
          <>
            <line
              x1={cx}
              y1={top}
              x2={cx}
              y2={top - rotationDistance}
              stroke="var(--color-accent)"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={cx}
              cy={top - rotationDistance}
              r={handleSize / 2}
              fill="#181818"
              stroke="var(--color-accent)"
              strokeWidth={strokeWidth}
              className="pointer-events-auto cursor-grab"
              onPointerDown={(event) => onHandlePointerDown(event, 'rotate')}
            />

            {HANDLES.map((handle) => {
              const hx = layer.x + handle.x * layer.width
              const hy = top + handle.y * height
              return (
                <rect
                  key={handle.id}
                  x={hx - handleSize / 2}
                  y={hy - handleSize / 2}
                  width={handleSize}
                  height={handleSize}
                  fill="#181818"
                  stroke="var(--color-accent)"
                  strokeWidth={strokeWidth}
                  className="pointer-events-auto"
                  style={{ cursor: handle.id.includes('n') || handle.id.includes('s') ? 'ns-resize' : 'ew-resize' }}
                  onPointerDown={(event) => onHandlePointerDown(event, handle.id)}
                />
              )
            })}
          </>
        )}
      </g>
    </svg>
  )
}
