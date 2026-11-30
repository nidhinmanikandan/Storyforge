// Reusable, geometry-only composition primitives for the local design engine.
// These helpers never read Gemini output directly and do not mutate layers.
// All values are document coordinates and are clamped to the fixed canvas.

import { CANVAS, SAFE, clamp } from './designTokens.js'

const SAFE_WIDTH = SAFE.right - SAFE.left
const SAFE_HEIGHT = SAFE.bottom - SAFE.top

function box({ x, y, width, height, role, alignment = 'left', priority = 'supporting' }) {
  return {
    x: Math.round(clamp(x, 0, CANVAS.width)),
    y: Math.round(clamp(y, 0, CANVAS.height)),
    width: Math.max(16, Math.round(width)),
    height: Math.max(12, Math.round(height)),
    role,
    alignment,
    priority,
  }
}

/** Sequential vertical flow inside a region. Ratios are normalized locally. */
export function verticalFlow({ x, y, width, height, ratios = [1, 1], gap = 24, roles = [] }) {
  const weights = ratios.map((value) => Math.max(0, Number(value) || 0))
  const total = weights.reduce((sum, value) => sum + value, 0) || 1
  const usableHeight = Math.max(0, height - gap * Math.max(0, weights.length - 1))
  let cursor = y
  return weights.map((weight, index) => {
    const itemHeight = Math.round((usableHeight * weight) / total)
    const result = box({
      x,
      y: cursor,
      width,
      height: itemHeight,
      role: roles[index] || `flow-${index + 1}`,
    })
    cursor += itemHeight + gap
    return result
  })
}

/** Two-column split. `reverse` places the first region on the right. */
export function horizontalSplit({ x, y, width, height, split = 0.5, gap = 32, reverse = false }) {
  const safeSplit = clamp(split, 0.18, 0.82)
  const usableWidth = Math.max(0, width - gap)
  const firstWidth = Math.round(usableWidth * safeSplit)
  const secondWidth = Math.round(usableWidth - firstWidth)
  const first = box({ x, y, width: firstWidth, height, role: 'split-primary' })
  const second = box({
    x: x + firstWidth + gap,
    y,
    width: secondWidth,
    height,
    role: 'split-secondary',
  })
  return reverse ? [second, first] : [first, second]
}

/** Centered stack with bounded outer margins. */
export function centeredStack({ y, height, widthRatio = 0.82, gap = 32, ratios = [1, 1], roles = [] }) {
  const width = Math.round(SAFE_WIDTH * clamp(widthRatio, 0.3, 1))
  return verticalFlow({
    x: (CANVAS.width - width) / 2,
    y,
    width,
    height,
    ratios,
    gap,
    roles,
  })
}

/** Offset grid used by editorial and Swiss-inspired compositions. */
export function asymmetricalGrid({ x = SAFE.left, y = SAFE.top, width = SAFE_WIDTH, height = SAFE_HEIGHT, columns = 2 }) {
  const count = Math.round(clamp(columns, 2, 3))
  const gap = 32
  const usable = width - gap * (count - 1)
  const columnWidth = Math.round(usable / count)
  return Array.from({ length: count }, (_, index) =>
    box({
      x: x + index * (columnWidth + gap),
      y: y + (index === 1 ? 48 : 0),
      width: columnWidth,
      height: height - (index === 1 ? 48 : 0),
      role: `grid-column-${index + 1}`,
      alignment: index === count - 1 ? 'right' : 'left',
    }),
  )
}

/** Keeps an artwork rectangle proportionally inside a chosen region. */
export function heroRegion({ aspectRatio = 1, maxWidth, maxHeight, x, y, align = 'center' }) {
  const aspect = clamp(Number(aspectRatio) || 1, 0.55, 1.9)
  const widthLimit = Math.max(120, Math.min(maxWidth, maxHeight * aspect))
  const width = Math.round(widthLimit)
  const height = Math.round(width / aspect)
  const originX = align === 'right' ? x + maxWidth - width : align === 'left' ? x : x + (maxWidth - width) / 2
  return box({
    x: originX,
    y,
    width,
    height,
    role: 'hero',
    alignment: align,
    priority: 'primary',
  })
}

export function headlineRegion({ x, y, width, height, alignment = 'left' }) {
  return box({ x, y, width, height, role: 'headline', alignment, priority: 'primary' })
}

export function supportingRegion({ x, y, width, height, alignment = 'left' }) {
  return box({ x, y, width, height, role: 'supporting', alignment, priority: 'supporting' })
}

export function labelFooterRegion({ y = SAFE.bottom - 44 } = {}) {
  return horizontalSplit({
    x: SAFE.left,
    y,
    width: SAFE_WIDTH,
    height: 44,
    split: 0.58,
    gap: 24,
  }).map((region, index) => ({
    ...region,
    role: index === 0 ? 'label' : 'footer',
    priority: 'contextual',
  }))
}

export function decorativeBackground({ inset = 0, ratio = 1 } = {}) {
  const width = Math.round(Math.min(SAFE_WIDTH * 1.08, CANVAS.width - inset * 2))
  return box({
    x: (CANVAS.width - width) / 2,
    y: SAFE.top + inset,
    width,
    height: Math.round(width / clamp(ratio, 0.5, 2)),
    role: 'decorative-background',
    priority: 'decorative',
  })
}

/**
 * Compose a full region set without prescribing content. Callers provide the
 * focal priority; all geometry is derived from canvas space and text/asset
 * dimensions supplied by the rule modules.
 */
export function layerComposition({ focalPoint = 'headline', headline, supporting, hero, labels, decoration }) {
  return {
    zones: {
      headline: headline || null,
      body: supporting || null,
      hero: hero || null,
      category: labels?.[0] || null,
      topic: labels?.[1] || null,
    },
    hierarchy: {
      primary: focalPoint === 'illustration' ? hero : headline,
      secondary: focalPoint === 'illustration' ? headline : hero,
      supporting,
      contextual: labels || [],
      decorative: decoration || null,
    },
  }
}

export const PRIMITIVE_NAMES = Object.freeze([
  'verticalFlow',
  'horizontalSplit',
  'centeredStack',
  'asymmetricalGrid',
  'heroRegion',
  'headlineRegion',
  'supportingRegion',
  'labelFooterRegion',
  'decorativeBackground',
  'layerComposition',
])

export { SAFE_WIDTH, SAFE_HEIGHT }
