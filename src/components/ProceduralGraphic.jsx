import { generateProceduralElements, sanitizePatternParams } from '../designEngine/proceduralGraphics'

function Primitive({ element, index, color, accent, strokeWidth }) {
  const stroke = index % 3 === 2 ? accent : color
  const common = {
    fill: 'none',
    stroke,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }

  if (element.shape === 'circle') {
    return <circle cx={element.cx} cy={element.cy} r={element.r} fill={stroke} stroke="none" />
  }
  if (element.shape === 'ellipse') {
    return (
      <ellipse
        cx={element.cx}
        cy={element.cy}
        rx={element.rx}
        ry={element.ry}
        {...common}
        strokeDasharray={element.dashArray || undefined}
      />
    )
  }
  if (element.shape === 'line') {
    return <line x1={element.x1} y1={element.y1} x2={element.x2} y2={element.y2} {...common} />
  }
  if (element.shape === 'polyline') {
    return <polyline points={element.points} {...common} />
  }
  if (element.shape === 'rect') {
    return <rect x={element.x} y={element.y} width={element.width} height={element.height} {...common} />
  }
  return null
}

export default function ProceduralGraphic({ layer }) {
  const params = sanitizePatternParams(layer.pattern, layer.patternParams)
  const elements = generateProceduralElements(layer.pattern, params, layer)
  const color = /^#[0-9a-f]{6}$/i.test(layer.patternColor || '') ? layer.patternColor : '#8DA77D'
  const accent = /^#[0-9a-f]{6}$/i.test(layer.patternAccent || '') ? layer.patternAccent : '#426B42'
  const strokeWidth = params.strokeWidth || 3
  const internalRotation = params.rotation || 0
  const rotation = `rotate(${internalRotation} ${layer.width / 2} ${layer.height / 2})`

  return (
    <g transform={rotation}>
      {elements.map((element, index) => (
        <Primitive
          key={`${layer.id}-${index}`}
          element={element}
          index={index}
          color={color}
          accent={accent}
          strokeWidth={strokeWidth}
        />
      ))}
    </g>
  )
}
