// Editable, deterministic decorative layers. Only engine-generated decorations
// are replaced; manual and protected layers are never removed or edited.

import { baseLayer } from '../utils/layerUtils.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, DECORATION_OPACITY, clamp } from './designTokens.js'
import { isProtectedLayer } from '../utils/aiDesignUtils.js'
import {
  createSemanticGraphics,
  selectSemanticPatterns,
} from './semanticDecorations.js'

function overlapRatio(a, b) {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return 0
  const area = (right - left) * (bottom - top)
  const smaller = Math.min(a.width * a.height, b.width * b.height)
  return smaller > 0 ? area / smaller : 0
}

function safeColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback
}

function decorationLayer({ id, name, signature, x, y, width, height, kind, fill, stroke, strokeWidth, opacity }) {
  const shape = kind === 'rect' ? 'rect' : kind === 'line' ? 'line' : 'ellipse'
  return baseLayer({
    id,
    name,
    role: LAYER_ROLES.DECORATIVE,
    colorRole: 'secondary',
    type: 'shape',
    shape,
    x: Math.round(clamp(x, 0, CANVAS.width - 8)),
    y: Math.round(clamp(y, 0, CANVAS.height - 8)),
    width: Math.max(8, Math.round(width)),
    height: Math.max(4, Math.round(height)),
    fill: fill || 'transparent',
    stroke: stroke || 'transparent',
    strokeWidth: strokeWidth || 0,
    opacity: clamp(opacity, DECORATION_OPACITY.min, DECORATION_OPACITY.max),
    autoDecoration: true,
    aiGenerated: true,
    decorationSignature: signature,
  })
}

function makeLayers(spec, zones, roles, scientificTopic, atmosphericTopic, usedIds) {
  const layers = []
  const muted = safeColor(roles?.muted, '#8DA77D')
  const outline = safeColor(roles?.outline, '#426B42')
  let counter = 0
  const nextId = (kind) => {
    let id = `auto-decor-${kind}`
    while (usedIds.has(id)) {
      counter += 1
      id = `auto-decor-${kind}-${counter}`
    }
    usedIds.add(id)
    return id
  }
  const intersectsText = (box) =>
    ['headline', 'body', 'category', 'topic']
      .map((key) => zones[key])
      .filter(Boolean)
      .some((zone) => overlapRatio(box, zone) > 0.12)

  spec.decorations.forEach((decoration, index) => {
    // Atmospheric rings are only meaningful for ozone/atmosphere topics.
    if (decoration.kind === 'concentric-rings' && !atmosphericTopic) return
    if (decoration.kind === 'dot-grid' && spec.id !== 'technical') return
    if (decoration.kind === 'geometric-arc' && spec.id !== 'minimal-editorial') return
    const signature = `${spec.id}:${decoration.kind}:${index}`
    const base = {
      signature,
      x: decoration.x,
      y: decoration.y,
      width: decoration.width,
      height: decoration.height,
    }
    if (decoration.kind === 'accent-bar') {
      layers.push(
        decorationLayer({
          ...base,
          id: nextId('accent-bar'),
          name: 'Auto accent bar',
          kind: 'rect',
          fill: outline,
          opacity: 0.28,
        }),
      )
      return
    }
    if (decoration.kind === 'divider-line') {
      layers.push(
        decorationLayer({
          ...base,
          id: nextId('divider'),
          name: 'Auto divider',
          kind: 'line',
          stroke: muted,
          strokeWidth: 3,
          opacity: 0.3,
        }),
      )
      return
    }
    if (decoration.kind === 'geometric-arc') {
      const box = { ...base, x: base.x, y: base.y, width: base.width, height: base.height }
      if (intersectsText(box)) return
      layers.push(
        decorationLayer({
          ...base,
          id: nextId('arc'),
          name: 'Auto arc',
          kind: 'ellipse',
          stroke: muted,
          strokeWidth: 4,
          opacity: 0.18,
        }),
      )
      return
    }
    if (decoration.kind === 'concentric-rings') {
      const ratios = [1, 0.72, 0.44]
      ratios.forEach((ratio, ringIndex) => {
        const width = base.width * ratio
        const height = base.height * ratio
        const box = {
          x: base.x + (base.width - width) / 2,
          y: base.y + (base.height - height) / 2,
          width,
          height,
        }
        if (intersectsText(box)) return
        layers.push(
          decorationLayer({
            signature: `${signature}:${ringIndex}`,
            x: box.x,
            y: box.y,
            width,
            height,
            id: nextId(`rings-${ringIndex}`),
            name: `Auto concentric ring ${ringIndex + 1}`,
            kind: 'ellipse',
            stroke: muted,
            strokeWidth: 3,
            opacity: 0.14 + ringIndex * 0.02,
          }),
        )
      })
      return
    }
    if (decoration.kind === 'dot-grid') {
      const positions = [
        [0, 0],
        [0.5, 0],
        [0, 0.5],
        [0.5, 0.5],
      ]
      positions.forEach(([fx, fy], dotIndex) => {
        const x = base.x + base.width * fx
        const y = base.y + base.height * fy
        const box = { x, y, width: 8, height: 8 }
        if (intersectsText(box)) return
        layers.push(
          decorationLayer({
            signature: `${signature}:${dotIndex}`,
            x,
            y,
            width: 8,
            height: 8,
            id: nextId(`dot-${dotIndex}`),
            name: 'Auto grid dot',
            kind: 'ellipse',
            fill: outline,
            opacity: 0.16,
          }),
        )
      })
    }
  })
  return layers.slice(0, 6)
}

export function applyDecorations({
  design,
  spec,
  settings = {},
  roles,
  scientificTopic = false,
  atmosphericTopic = false,
  topic = '',
  category = '',
  description = '',
  direction = '',
  style = 'auto',
  variant = 0,
  warnings = [],
}) {
  if (!settings.selectTemplate || !settings.selectAssets) {
    return { design, added: [] }
  }
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const kept = layers.filter(
    (layer) =>
      !(
        (layer?.autoDecoration === true || layer?.autoGraphic === true) &&
        !isProtectedLayer(layer) &&
        layer?.userCreated !== true
      ),
  )
  const usedIds = new Set(kept.map((layer) => layer.id))
  const existingSignatures = new Set(
    kept.filter((layer) => layer?.autoDecoration).map((layer) => layer.decorationSignature),
  )
  const generated = makeLayers(spec, spec?.zones || {}, roles, scientificTopic, atmosphericTopic, usedIds).filter(
    (layer) => !existingSignatures.has(layer.decorationSignature),
  )
  const patterns = selectSemanticPatterns({
    topic,
    category,
    description,
    direction,
    compositionId: spec?.id || '',
    style,
    scientificTopic,
  })
  const graphics = createSemanticGraphics({
    zones: spec?.zones || {},
    patterns,
    roles,
    variant,
    usedIds,
  })
  if (!generated.length && !graphics.length) {
    return { design: { ...design, layers: kept }, added: [] }
  }

  // Insert decorations directly below the illustration so they frame it
  // without covering text layers.
  const heroIndex = kept.findIndex((layer) => layer?.role === LAYER_ROLES.ILLUSTRATION)
  const insertAt = heroIndex >= 0 ? heroIndex : Math.max(0, kept.length - 1)
  const nextLayers = [...kept]
  nextLayers.splice(insertAt, 0, ...generated, ...graphics)
  const count = generated.length + graphics.length
  warnings.push(`Added ${count} editable decorative layer${count === 1 ? '' : 's'}.`)
  return { design: { ...design, layers: nextLayers }, added: [...generated, ...graphics] }
}

export function describeDecorations(design) {
  return (Array.isArray(design?.layers) ? design.layers : [])
    .filter((layer) => layer?.autoDecoration === true)
    .map((layer) => layer.name || layer.decorationSignature || layer.id)
}
