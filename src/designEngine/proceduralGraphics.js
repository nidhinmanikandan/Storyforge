// Modular, deterministic procedural graphics. Every pattern is represented by
// one editable layer with bounded parameters. Generators emit a small list of
// ordinary SVG primitives; no executable SVG, runtime code or AI-provided
// path data is ever accepted.

import { baseLayer } from '../utils/layerUtils.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, clamp } from './designTokens.js'
import { isProtectedLayer } from '../utils/aiDesignUtils.js'

export const PATTERN_BOUNDS = Object.freeze({
  count: [1, 12],
  density: [2, 14],
  spacing: [8, 160],
  strokeWidth: [1, 12],
  dotRadius: [1, 14],
  amplitude: [8, 120],
  dashLength: [4, 60],
  rotation: [0, 360],
  nodeRadius: [2, 16],
})

function definition(label, params, extraBounds = {}) {
  return {
    label,
    params: Object.freeze(params),
    bounds: Object.freeze({ ...baseBounds(params), ...extraBounds }),
  }
}

function baseBounds(params) {
  return Object.fromEntries(Object.keys(params).map((key) => [key, PATTERN_BOUNDS[key]]))
}

export const PROCEDURAL_PATTERNS = Object.freeze({
  'concentric-rings': definition('Concentric rings', { count: 4, spacing: 38, strokeWidth: 3, rotation: 0 }),
  'dashed-orbit': definition('Dashed orbital paths', { count: 3, spacing: 28, strokeWidth: 3, dashLength: 22, rotation: 0 }),
  'dot-grid': definition('Dot grid', { density: 7, spacing: 32, dotRadius: 4, rotation: 0 }),
  'wave-pattern': definition('Wave pattern', { count: 5, spacing: 34, amplitude: 28, strokeWidth: 3, rotation: 0 }),
  'circuit-paths': definition('Circuit paths', { count: 5, spacing: 42, strokeWidth: 3, nodeRadius: 5, rotation: 0 }),
  'geometric-grid': definition('Geometric grid', { count: 7, spacing: 44, strokeWidth: 2, rotation: 0 }),
  'radial-pattern': definition('Radial pattern', { count: 12, spacing: 44, strokeWidth: 3, rotation: 0 }),
  'abstract-shapes': definition('Abstract geometric shapes', { count: 5, spacing: 38, strokeWidth: 3, rotation: 0 }),
})

export const PROCEDURAL_PATTERN_LIST = Object.freeze(
  Object.entries(PROCEDURAL_PATTERNS).map(([value, entry]) => ({ value, label: entry.label })),
)

export function defaultPatternParams(pattern) {
  const entry = PROCEDURAL_PATTERNS[pattern]
  return entry ? { ...entry.params } : {}
}

export function sanitizePatternParams(pattern, params = {}) {
  const entry = PROCEDURAL_PATTERNS[pattern]
  if (!entry) return {}
  return Object.fromEntries(
    Object.entries(entry.params).map(([key, fallback]) => {
      const [min, max] = entry.bounds[key] || PATTERN_BOUNDS[key] || [0, 1]
      const value = Number(params?.[key])
      return [key, Math.round(Number.isFinite(value) ? clamp(value, min, max) : fallback)]
    }),
  )
}

export function validatePatternParams(pattern, params = {}) {
  if (!PROCEDURAL_PATTERNS[pattern]) return [`Unknown procedural pattern "${pattern}".`]
  const errors = []
  const sanitized = sanitizePatternParams(pattern, params)
  Object.entries(params || {}).forEach(([key, value]) => {
    if (!(key in sanitized)) return
    if (Number(value) !== sanitized[key]) errors.push(`Procedural parameter ${key} is outside its safe range.`)
  })
  return errors
}

function safeBox(box = {}) {
  const width = clamp(Number(box.width) || 240, 40, CANVAS.width)
  const height = clamp(Number(box.height) || 240, 40, CANVAS.height)
  return { width, height }
}

function round(value) {
  return Math.round(value * 10) / 10
}

function concentricRings(params, box) {
  const { width, height } = safeBox(box)
  const cx = width / 2
  const cy = height / 2
  const maxRadius = Math.min(width, height) / 2 - 4
  return Array.from({ length: params.count }, (_, index) => {
    const radius = Math.max(6, maxRadius - index * params.spacing)
    return {
      shape: 'ellipse',
      cx: round(cx),
      cy: round(cy),
      rx: round(radius),
      ry: round(radius * (width > height ? 0.78 : 1)),
    }
  }).filter((ring) => ring.rx > 4 && ring.ry > 4)
}

function dashedOrbit(params, box) {
  const { width, height } = safeBox(box)
  const cx = width / 2
  const cy = height / 2
  const maxRadius = Math.min(width, height) / 2 - 4
  return Array.from({ length: params.count }, (_, index) => {
    const radius = Math.max(8, maxRadius - index * params.spacing)
    return {
      shape: 'ellipse',
      cx: round(cx),
      cy: round(cy),
      rx: round(radius),
      ry: round(radius * 0.62),
      dashArray: `${params.dashLength} ${Math.max(6, params.dashLength / 2)}`,
    }
  }).filter((ring) => ring.rx > 4 && ring.ry > 4)
}

function dotGrid(params, box) {
  const { width, height } = safeBox(box)
  const density = Math.min(params.density, 14)
  const stepX = Math.max(params.spacing, width / (density + 1))
  const stepY = Math.max(params.spacing, height / (density + 1))
  const elements = []
  for (let row = 0; row < density && elements.length < 144; row += 1) {
    for (let column = 0; column < density && elements.length < 144; column += 1) {
      const x = (width - stepX * (density - 1)) / 2 + column * stepX
      const y = (height - stepY * (density - 1)) / 2 + row * stepY
      if (x < 0 || y < 0 || x > width || y > height) continue
      elements.push({ shape: 'circle', cx: round(x), cy: round(y), r: params.dotRadius })
    }
  }
  return elements
}

function wavePattern(params, box) {
  const { width, height } = safeBox(box)
  const count = Math.min(params.count, 12)
  return Array.from({ length: count }, (_, index) => {
    const baseY = ((index + 1) * height) / (count + 1)
    const points = []
    for (let step = 0; step <= 8; step += 1) {
      const x = (step / 8) * width
      const y = baseY + Math.sin(step * 0.9 + index * 0.7) * params.amplitude
      points.push(`${round(x)},${round(y)}`)
    }
    return { shape: 'polyline', points: points.join(' ') }
  })
}

function circuitPaths(params, box) {
  const { width, height } = safeBox(box)
  const elements = []
  for (let index = 0; index < Math.min(params.count, 10); index += 1) {
    const y = ((index + 1) * height) / (Math.min(params.count, 10) + 1)
    const start = width * 0.08
    const elbow = width * (index % 2 === 0 ? 0.38 : 0.62)
    const end = width * 0.92
    elements.push({ shape: 'polyline', points: `${round(start)},${round(y)} ${round(elbow)},${round(y)} ${round(elbow)},${round(Math.min(height - 8, y + params.spacing))} ${round(end)},${round(Math.min(height - 8, y + params.spacing))}` })
    elements.push({ shape: 'circle', cx: round(elbow), cy: round(y), r: params.nodeRadius })
    elements.push({ shape: 'circle', cx: round(end), cy: round(Math.min(height - 8, y + params.spacing)), r: Math.max(2, params.nodeRadius / 2) })
  }
  return elements.slice(0, 40)
}

function geometricGrid(params, box) {
  const { width, height } = safeBox(box)
  const count = Math.min(params.count, 12)
  const elements = []
  for (let index = 1; index < count; index += 1) {
    const x = (index / count) * width
    const y = (index / count) * height
    elements.push({ shape: 'line', x1: round(x), y1: 0, x2: round(x), y2: round(height) })
    elements.push({ shape: 'line', x1: 0, y1: round(y), x2: round(width), y2: round(y) })
  }
  return elements.slice(0, 24)
}

function radialPattern(params, box) {
  const { width, height } = safeBox(box)
  const cx = width / 2
  const cy = height / 2
  const radius = Math.min(width, height) / 2 - 4
  const count = Math.min(Math.max(4, params.count), 24)
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    const inner = Math.max(6, radius - params.spacing)
    return {
      shape: 'line',
      x1: round(cx + Math.cos(angle) * inner),
      y1: round(cy + Math.sin(angle) * inner),
      x2: round(cx + Math.cos(angle) * radius),
      y2: round(cy + Math.sin(angle) * radius),
    }
  })
}

function abstractShapes(params, box) {
  const { width, height } = safeBox(box)
  const count = Math.min(params.count, 10)
  return Array.from({ length: count }, (_, index) => {
    const size = Math.max(12, Math.min(width, height) / 5)
    const x = ((index * params.spacing) % Math.max(1, width - size)) + 4
    const y = ((index * params.spacing * 1.6) % Math.max(1, height - size)) + 4
    if (index % 3 === 0) return { shape: 'circle', cx: round(x + size / 2), cy: round(y + size / 2), r: round(size / 2) }
    if (index % 3 === 1) return { shape: 'rect', x: round(x), y: round(y), width: round(size), height: round(size) }
    return { shape: 'polyline', points: `${round(x)},${round(y + size)} ${round(x + size / 2)},${round(y)} ${round(x + size)},${round(y + size)}` }
  })
}

const GENERATORS = {
  'concentric-rings': concentricRings,
  'dashed-orbit': dashedOrbit,
  'dot-grid': dotGrid,
  'wave-pattern': wavePattern,
  'circuit-paths': circuitPaths,
  'geometric-grid': geometricGrid,
  'radial-pattern': radialPattern,
  'abstract-shapes': abstractShapes,
}

export function generateProceduralElements(pattern, params, box = {}) {
  const generator = GENERATORS[pattern]
  if (!generator) return []
  const safeParams = sanitizePatternParams(pattern, params)
  return generator(safeParams, safeBox(box)).map((element) => ({ ...element, shape: String(element.shape) }))
}

export function proceduralSignature(pattern, params, box = {}) {
  const safeParams = sanitizePatternParams(pattern, params)
  const values = Object.keys(safeParams).sort().map((key) => `${key}=${safeParams[key]}`).join(',')
  return `procedural:${pattern}:${values}:${Math.round(box.x || 0)},${Math.round(box.y || 0)},${Math.round(box.width || 0)},${Math.round(box.height || 0)}`
}

export function createProceduralLayer({
  id,
  name,
  pattern,
  params = {},
  color,
  accent,
  colorRole = 'secondary',
  box = {},
  variant = 0,
}) {
  const safePattern = PROCEDURAL_PATTERNS[pattern] ? pattern : 'dot-grid'
  const safeParams = sanitizePatternParams(safePattern, params)
  return baseLayer({
    id,
    name: name || PROCEDURAL_PATTERNS[safePattern].label,
    role: LAYER_ROLES.DECORATIVE,
    type: 'procedural',
    pattern: safePattern,
    patternParams: safeParams,
    patternColor: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#8DA77D',
    patternAccent: /^#[0-9a-f]{6}$/i.test(accent || '') ? accent : '#426B42',
    colorRole,
    x: Math.round(clamp(Number(box.x) || 0, 0, CANVAS.width)),
    y: Math.round(clamp(Number(box.y) || 0, 0, CANVAS.height)),
    width: Math.round(clamp(Number(box.width) || 240, 40, CANVAS.width)),
    height: Math.round(clamp(Number(box.height) || 240, 40, CANVAS.height)),
    rotation: Math.round(clamp(Number(params?.rotation) || 0, 0, 360)),
    opacity: 0.16,
    autoGraphic: true,
    aiGenerated: true,
    graphicSignature: proceduralSignature(safePattern, safeParams, box),
    graphicVariant: variant,
  })
}

export function applyProceduralPalette({ design, settings = {}, roles }) {
  if (!settings.selectPalette || !roles) return design
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const changed = layers.map((layer) => {
    if (!layer || layer.type !== 'procedural' || isProtectedLayer(layer)) return layer
    const role = ['primary', 'secondary', 'accent', 'muted', 'outline', 'text'].includes(layer.colorRole)
      ? layer.colorRole
      : 'secondary'
    const color = /^#[0-9a-f]{6}$/i.test(roles[role] || '') ? roles[role] : layer.patternColor
    const accent = /^#[0-9a-f]{6}$/i.test(roles.accent || '') ? roles.accent : roles.primary
    return { ...layer, patternColor: color, patternAccent: accent }
  })
  return changed.some((layer, index) => layer !== layers[index]) ? { ...design, layers: changed } : design
}

export function describeProceduralGraphics(design) {
  return (Array.isArray(design?.layers) ? design.layers : [])
    .filter((layer) => layer?.type === 'procedural')
    .map((layer) => PROCEDURAL_PATTERNS[layer.pattern]?.label || layer.name || layer.pattern)
}
