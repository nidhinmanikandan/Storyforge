// Foundational layout constraints shared by validation and automatic repair.
//
// Hard constraints protect spatial integrity: no clipped text, no unintended
// foreground intersections and no foreground geometry outside the canvas.
// Soft constraints describe aesthetic preferences such as spacing rhythm and
// canvas utilisation; they never force a composition into one arrangement.

import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, SAFE, SPACING, clamp } from './designTokens.js'
import { displayTextLines, measureTextBlock, measureTextWidth, normalizeStyle } from './textMeasurement.js'
import { fittedFontSize } from '../utils/textFitting.js'
import { findAssetForLayer } from './assetStyling.js'

export const HARD_CONSTRAINTS = Object.freeze([
  'canvas-bounds',
  'text-overflow',
  'foreground-overlap',
  'invalid-geometry',
])

export const SOFT_CONSTRAINTS = Object.freeze([
  'visual-hierarchy',
  'alignment',
  'proximity',
  'spacing-rhythm',
  'safe-margins',
  'readability',
  'canvas-utilization',
  'aspect-ratio',
])

export const MIN_CONTENT_GAP = 16
export const MIN_READABLE_BODY_SIZE = 24

const FOOTER_ROLES = new Set([LAYER_ROLES.FOOTER, LAYER_ROLES.FOOTER_LINE])

function finite(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function layerLabel(layer) {
  return layer?.name || layer?.id || 'Layer'
}

export function isLayoutEditable(layer) {
  if (!layer || layer.visible === false) return false
  if (layer.userCreated === true) return false
  if (layer.locked || layer.aiProtected) return false
  if (layer.role === 'brand' || layer.role === 'logo') return false
  return true
}

export function hasInvalidGeometry(layer) {
  if (!layer) return true
  return (
    !Number.isFinite(Number(layer.x)) ||
    !Number.isFinite(Number(layer.y)) ||
    !Number.isFinite(Number(layer.width)) ||
    !Number.isFinite(Number(layer.height)) ||
    Number(layer.width) <= 0 ||
    Number(layer.height) <= 0
  )
}

export function rotateRect(rect, rotation = 0, centerX, centerY) {
  if (!rotation || !Number.isFinite(rotation)) return rect
  const cx = Number.isFinite(centerX) ? centerX : rect.x + rect.width / 2
  const cy = Number.isFinite(centerY) ? centerY : rect.y + rect.height / 2
  const angle = (rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const corners = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height],
  ].map(([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return {
    x: left,
    y: top,
    width: Math.max(0, Math.max(...xs) - left),
    height: Math.max(0, Math.max(...ys) - top),
  }
}

export function layerBounds(layer) {
  if (!layer) return null
  const rect = {
    x: finite(layer.x),
    y: finite(layer.y),
    width: Math.max(0, finite(layer.width)),
    height: Math.max(0, finite(layer.height)),
  }
  return rotateRect(rect, finite(layer.rotation), rect.x + rect.width / 2, rect.y + rect.height / 2)
}

function intersect(a, b) {
  if (!a || !b) return null
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return null
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function area(rect) {
  return rect ? Math.max(0, rect.width) * Math.max(0, rect.height) : 0
}

function horizontalOverlap(a, b) {
  return Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
}

function verticalOverlap(a, b) {
  return Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
}

function alignmentOrigin(layer, width) {
  const align = layer.textAlign || 'left'
  if (align === 'center') return layer.x + (layer.width - width) / 2
  if (align === 'right' || align === 'end') return layer.x + layer.width - width
  return layer.x
}

/**
 * Measured text geometry. Line rectangles are clipped to the text box because
 * the renderer uses `overflow: hidden`; clipping itself is reported separately
 * as a hard text-overflow issue.
 */
export function measureTextLayer(layer) {
  if (!layer || layer.type !== 'text') return null
  const requestedSize = Math.max(8, finite(layer.fontSize, 16))
  const effectiveFontSize = fittedFontSize(layer)
  const style = normalizeStyle({ ...layer, fontSize: effectiveFontSize })
  const width = Math.max(20, finite(layer.width) - 4)
  const lines = displayTextLines(layer)
  const block = measureTextBlock(layer.text || '', width, style, { lines })
  const lineHeightPx = style.fontSize * style.lineHeight
  const rotation = finite(layer.rotation)
  const centerX = finite(layer.x) + finite(layer.width) / 2
  const centerY = finite(layer.y) + finite(layer.height) / 2
  const lineRects = []
  let union = null

  lines.forEach((line, index) => {
    const lineWidth = Math.min(finite(layer.width), measureTextWidth(line, style))
    const rawY = finite(layer.y) + index * lineHeightPx
    const visibleTop = Math.max(rawY, finite(layer.y))
    const visibleBottom = Math.min(rawY + lineHeightPx, finite(layer.y) + finite(layer.height))
    if (visibleBottom <= visibleTop || lineWidth <= 0) return
    const rect = rotateRect(
      {
        x: alignmentOrigin(layer, lineWidth),
        y: visibleTop,
        width: lineWidth,
        height: visibleBottom - visibleTop,
      },
      rotation,
      centerX,
      centerY,
    )
    lineRects.push(rect)
    if (!union) {
      union = { ...rect }
    } else {
      const left = Math.min(union.x, rect.x)
      const top = Math.min(union.y, rect.y)
      const right = Math.max(union.x + union.width, rect.x + rect.width)
      const bottom = Math.max(union.y + union.height, rect.y + rect.height)
      union = { x: left, y: top, width: right - left, height: bottom - top }
    }
  })

  const overflowX = block.maxLineWidth > width + 6
  const overflowY = block.height > finite(layer.height) + 6
  const autoShrink = effectiveFontSize < requestedSize - 1
  const box = layerBounds(layer)
  return {
    layer,
    requestedSize,
    effectiveFontSize,
    style,
    lines,
    lineRects,
    bounds: union || box,
    block,
    overflowX,
    overflowY,
    autoShrink,
    fits: !overflowX && !overflowY && !autoShrink,
    clippedArea: overflowX || overflowY ? area(box) : 0,
  }
}

/** Actual visual bounds of the artwork inside its layer box. */
export function heroVisualBounds(layer, assets = []) {
  if (!layer) return null
  const box = {
    x: finite(layer.x),
    y: finite(layer.y),
    width: Math.max(0, finite(layer.width)),
    height: Math.max(0, finite(layer.height)),
  }
  let visual = { ...box }

  if (layer.type === 'svg') {
    const scale = Math.max(0.1, finite(layer.artScale, 1))
    // PosterArtwork is authored in a 560 x 560 coordinate space and scaled by
    // the smaller layer dimension, so an SVG layer paints a centred square.
    const size = Math.min(box.width, box.height) * scale
    visual = {
      x: box.x + (box.width - size) / 2,
      y: box.y + (box.height - size) / 2,
      width: size,
      height: size,
    }
  } else if (layer.type === 'image' && layer.preserveAspectRatio !== 'none') {
    const asset = findAssetForLayer(layer, assets)
    const ratio = finite(asset?.aspectRatio, 0)
    if (ratio > 0) {
      const boxRatio = box.width / Math.max(1, box.height)
      if (boxRatio > ratio) {
        const width = box.height * ratio
        visual = { x: box.x + (box.width - width) / 2, y: box.y, width, height: box.height }
      } else {
        const height = box.width / ratio
        visual = { x: box.x, y: box.y + (box.height - height) / 2, width: box.width, height }
      }
    }
  }

  return rotateRect(
    visual,
    finite(layer.rotation),
    box.x + box.width / 2,
    box.y + box.height / 2,
  )
}

function textLayersOf(design) {
  return (Array.isArray(design?.layers) ? design.layers : []).filter(
    (layer) => layer?.type === 'text' && layer.visible !== false && String(layer.text || '').trim(),
  )
}

function heroLayersOf(design) {
  return (Array.isArray(design?.layers) ? design.layers : []).filter(
    (layer) =>
      layer?.visible !== false &&
      layer.role === LAYER_ROLES.ILLUSTRATION &&
      (layer.type === 'image' || layer.type === 'svg'),
  )
}

function issue({ code, severity, message, layers, constraint }) {
  const involved = layers.filter(Boolean)
  return {
    code,
    severity,
    constraint,
    message,
    layers: involved,
    layerIds: involved.map((layer) => layer.id),
    editable: involved.every(isLayoutEditable),
  }
}

function overlapsAny(lineRects, target) {
  return lineRects.some((rect) => area(intersect(rect, target)) > 0.5)
}

export function analyzeLayout({ design, assets = [], canvas = CANVAS } = {}) {
  const allTextLayers = textLayersOf(design)
  const allHeroLayers = heroLayersOf(design)
  const hardIssues = []
  const softIssues = []

  // Invalid geometry is a hard failure even when it cannot be measured. The
  // affected layer is skipped by the remaining measurements to avoid noisy
  // duplicate issues from the same broken box.
  const invalidLayers = [...allTextLayers, ...allHeroLayers].filter(hasInvalidGeometry)
  invalidLayers.forEach((layer) => {
    hardIssues.push(
      issue({
        code: 'invalid-geometry',
        severity: 'hard',
        constraint: 'invalid-geometry',
        message: `${layerLabel(layer)} has invalid geometry.`,
        layers: [layer],
      }),
    )
  })
  const textLayers = allTextLayers.filter((layer) => !invalidLayers.includes(layer))
  const heroLayers = allHeroLayers.filter((layer) => !invalidLayers.includes(layer))
  const metrics = textLayers.map(measureTextLayer).filter(Boolean)
  const heroBounds = new Map(heroLayers.map((hero) => [hero.id, heroVisualBounds(hero, assets)]))

  // Hard: clipping, auto-shrunk typography and canvas geometry.
  metrics.forEach((metric) => {
    if (!metric.fits) {
      const reasons = []
      if (metric.overflowX) reasons.push('horizontal overflow')
      if (metric.overflowY) reasons.push('vertical overflow')
      if (metric.autoShrink) reasons.push('renderer auto-shrink')
      hardIssues.push(
        issue({
          code: 'text-overflow',
          severity: 'hard',
          constraint: 'text-overflow',
          message: `${layerLabel(metric.layer)} does not fit its text region (${reasons.join(', ')}).`,
          layers: [metric.layer],
        }),
      )
    }
  })

  ;[...textLayers, ...heroLayers].forEach((layer) => {
    const bounds = layer.type === 'text'
      ? metrics.find((metric) => metric.layer.id === layer.id)?.bounds
      : heroBounds.get(layer.id)
    if (!bounds) return
    if (
      bounds.x < -2 ||
      bounds.y < -2 ||
      bounds.x + bounds.width > canvas.width + 2 ||
      bounds.y + bounds.height > canvas.height + 2
    ) {
      hardIssues.push(
        issue({
          code: 'canvas-bounds',
          severity: 'hard',
          constraint: 'canvas-bounds',
          message: `${layerLabel(layer)} extends outside the canvas.`,
          layers: [layer],
        }),
      )
    }
  })

  // Hard: unintended foreground intersections. Decorative layers, the
  // background and the footer rule are intentionally allowed to sit behind or
  // around the foreground and are not included here.
  for (let index = 0; index < metrics.length; index += 1) {
    const first = metrics[index]
    if (FOOTER_ROLES.has(first.layer.role) && first.layer.type !== 'text') continue
    for (let otherIndex = index + 1; otherIndex < metrics.length; otherIndex += 1) {
      const second = metrics[otherIndex]
      if (getContentRole(first.layer) === 'static' && getContentRole(second.layer) === 'static') {
        continue
      }
      if (FOOTER_ROLES.has(first.layer.role) && FOOTER_ROLES.has(second.layer.role)) continue
      const hit = first.lineRects.some((rect) =>
        second.lineRects.some((other) => area(intersect(rect, other)) > 0.5),
      )
      if (hit) {
        hardIssues.push(
          issue({
            code: 'foreground-overlap',
            severity: 'hard',
            constraint: 'foreground-overlap',
            message: `${layerLabel(first.layer)} overlaps ${layerLabel(second.layer)}.`,
            layers: [first.layer, second.layer],
          }),
        )
      } else {
        const bounds = first.bounds
        const other = second.bounds
        if (bounds && other) {
          const gapX = Math.max(other.x - (bounds.x + bounds.width), bounds.x - (other.x + other.width))
          const gapY = Math.max(other.y - (bounds.y + bounds.height), bounds.y - (other.y + other.height))
          const gap = Math.max(gapX, gapY)
          if (gap >= 0 && gap < SPACING[2]) {
            softIssues.push(
              issue({
                code: 'tight-clearance',
                severity: 'soft',
                constraint: 'spacing-rhythm',
                message: `${layerLabel(first.layer)} and ${layerLabel(second.layer)} sit closer than the minimum spacing rhythm.`,
                layers: [first.layer, second.layer],
              }),
            )
          }
        }
      }
    }
  }

  metrics.forEach((metric) => {
    heroLayers.forEach((hero) => {
      const target = heroBounds.get(hero.id)
      if (!target) return
      if (overlapsAny(metric.lineRects, target)) {
        hardIssues.push(
          issue({
            code: 'foreground-overlap',
            severity: 'hard',
            constraint: 'foreground-overlap',
            message: `${layerLabel(metric.layer)} overlaps the hero illustration.`,
            layers: [metric.layer, hero],
          }),
        )
      }
    })
  })

  // Soft: visual hierarchy, readable supporting copy and space utilisation.
  const title = textLayers.find((layer) => getContentRole(layer) === 'title')
  const body = textLayers.find((layer) => getContentRole(layer) === 'description')
  if (title && body) {
    const titleSize = finite(title.fontSize)
    const bodySize = finite(body.fontSize)
    if (titleSize < bodySize * 1.35) {
      softIssues.push(
        issue({
          code: 'weak-hierarchy',
          severity: 'soft',
          constraint: 'visual-hierarchy',
          message: 'The headline and supporting copy have a weak size contrast.',
          layers: [title, body],
        }),
      )
    }
    if (bodySize < MIN_READABLE_BODY_SIZE) {
      softIssues.push(
        issue({
          code: 'small-supporting-copy',
          severity: 'soft',
          constraint: 'readability',
          message: `${layerLabel(body)} is smaller than the preferred supporting-copy size.`,
          layers: [body],
        }),
      )
    }
  }

  const foregroundArea = [...metrics.map((metric) => metric.bounds), ...heroBounds.values()]
    .filter(Boolean)
    .reduce((sum, rect) => sum + area(rect), 0)
  const utilization = foregroundArea / (canvas.width * canvas.height)
  if (utilization < 0.12) {
    softIssues.push({
      code: 'low-canvas-utilization',
      severity: 'soft',
      constraint: 'canvas-utilization',
      message: 'The composition leaves an unusually large unused portion of the canvas.',
      layers: [],
      layerIds: [],
      editable: true,
    })
  }

  const seen = new Set()
  const dedupe = (list) =>
    list.filter((item) => {
      const key = `${item.code}:${[...(item.layerIds || [])].sort().join('::')}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  return {
    hardIssues: dedupe(hardIssues),
    softIssues: dedupe(softIssues),
    metrics,
    textLayers,
    heroLayers,
    heroBounds,
    utilization: Number(utilization.toFixed(4)),
    hasHardFailures: hardIssues.length > 0,
  }
}

export function distanceBetweenRects(a, b) {
  if (!a || !b) return 0
  const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), 0)
  const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height), 0)
  return Math.hypot(gapX, gapY)
}

export function contentBottomFor(design) {
  const footer = (Array.isArray(design?.layers) ? design.layers : []).find(
    (layer) => layer?.type === 'text' && layer.role === LAYER_ROLES.FOOTER && layer.visible !== false,
  )
  return Math.round(clamp(Math.min(SAFE.bottom, finite(footer?.y, SAFE.bottom) - SPACING[3]), SAFE.top + 240, CANVAS.height))
}

export function horizontalClearanceFor(layer, design, heroLayers = heroLayersOf(design)) {
  let left = SAFE.left
  let right = SAFE.right
  const box = layerBounds(layer)
  heroLayers.forEach((hero) => {
    const heroBox = layerBounds(hero)
    if (!box || !heroBox || verticalOverlap(box, heroBox) <= 0) return
    if (heroBox.x >= box.x) right = Math.min(right, Math.round(heroBox.x - MIN_CONTENT_GAP))
    if (heroBox.x + heroBox.width <= box.x + box.width) {
      left = Math.max(left, Math.round(heroBox.x + heroBox.width + MIN_CONTENT_GAP))
    }
  })
  return { left, right: Math.max(left + 120, right) }
}

export function findContentBelow(layer, layers) {
  const box = layerBounds(layer)
  return (Array.isArray(layers) ? layers : [])
    .filter((other) => {
      if (!other || other.id === layer.id || other.visible === false) return false
      if (other.type !== 'text' && other.role !== LAYER_ROLES.ILLUSTRATION) return false
      if (other.y <= layer.y) return false
      if (other.role === LAYER_ROLES.DECORATIVE || other.role === LAYER_ROLES.BACKGROUND) return false
      const otherBox = layerBounds(other)
      return box && otherBox && horizontalOverlap(box, otherBox) > 8
    })
    .sort((a, b) => a.y - b.y)[0] || null
}

export { intersect, area, horizontalOverlap, verticalOverlap }
