// Reusable composition rules. Each rule calculates layer geometry from content,
// asset dimensions and available canvas space instead of selecting a fixed template.

import { CANVAS, SAFE, SPACING, TYPE_SCALE, HERO, clamp } from './designTokens.js'
import { fitTextToBox } from './textMeasurement.js'
import {
  asymmetricalGrid,
  centeredStack,
  decorativeBackground,
  heroRegion,
  horizontalSplit,
  labelFooterRegion,
  supportingRegion,
  verticalFlow,
} from './compositionPrimitives.js'
import { hierarchyFor } from './visualHierarchy.js'

const SAFE_WIDTH = SAFE.right - SAFE.left
const SAFE_HEIGHT = SAFE.bottom - SAFE.top

function parseAspectRatio(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string') {
    const match = value.match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/)
    if (match) {
      const width = Number(match[1])
      const height = Number(match[2])
      if (width > 0 && height > 0) return width / height
    }
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) return numeric
  }
  return 1
}

function heroBox(ratio, maxWidth, maxHeight, minWidth) {
  const aspect = clamp(ratio, 0.55, 1.9)
  let width = Math.min(maxWidth, maxHeight * aspect)
  width = Math.max(Math.min(minWidth, maxWidth), width)
  let height = width / aspect
  if (height > maxHeight) {
    height = maxHeight
    width = height * aspect
  }
  return {
    width: Math.round(width),
    height: Math.round(height),
    aspectRatio: aspect,
  }
}

function headline(text, width, maxHeight, preferred, minSize, style, align = 'left') {
  // Display headings may grow into a bounded reserve instead of clipping.
  const fitHeight = Math.min(760, maxHeight + 160)
  const fitted = fitTextToBox(
    text,
    { width, height: fitHeight },
    { ...style, fontSize: preferred, textAlign: align },
    { maxSize: preferred, minSize, step: 2, balance: true },
  )
  return {
    x: 0,
    y: 0,
    width: Math.round(width),
    height: Math.round(Math.min(fitHeight, Math.max(120, fitted.height + 12))),
    fontSize: fitted.fontSize,
    lineCount: fitted.lineCount,
    fits: fitted.fits,
    textAlign: align,
    lines: fitted.lines,
  }
}

function bodyBox(text, x, y, width, maxHeight, style, align = 'left') {
  const fitted = fitTextToBox(
    text,
    { width, height: maxHeight },
    { ...style, fontSize: TYPE_SCALE.bodyMax, textAlign: align },
    { maxSize: TYPE_SCALE.bodyMax, minSize: TYPE_SCALE.bodyMin, step: 2 },
  )
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(Math.min(maxHeight, Math.max(120, fitted.height + 12))),
    fontSize: fitted.fontSize,
    lineCount: fitted.lineCount,
    fits: fitted.fits,
    textAlign: align,
    lines: fitted.lines,
  }
}

function baseZones(content, style) {
  const category = {
    x: SAFE.left,
    y: SAFE.top,
    width: Math.round(SAFE_WIDTH * 0.58),
    height: 56,
    fontSize: TYPE_SCALE.labelMax,
    textAlign: 'left',
  }
  const topic = {
    x: SAFE.right - Math.round(SAFE_WIDTH * 0.38),
    y: SAFE.top,
    width: Math.round(SAFE_WIDTH * 0.38),
    height: 56,
    fontSize: TYPE_SCALE.labelMin,
    textAlign: 'right',
  }
  return {
    category,
    topic,
    headline: headline(content.title, SAFE_WIDTH, 520, 150, TYPE_SCALE.displayMin, style, 'left'),
    body: bodyBox(content.description, SAFE.left, SAFE.top + 700, SAFE_WIDTH, 320, style),
    hero: null,
  }
}

function boldTypography(content, heroInput, style, options) {
  const zones = baseZones(content, style)
  const align = options.alignmentHint === 'center' ? 'center' : 'left'
  zones.headline = headline(
    content.title,
    SAFE_WIDTH,
    560,
    options.emphasis === 'dominant' ? TYPE_SCALE.displayMax : 156,
    TYPE_SCALE.displayMin,
    style,
    align,
  )
  zones.headline.x = SAFE.left
  zones.headline.y = SAFE.top + 128

  const bodyY = zones.headline.y + zones.headline.height + SPACING[4]
  zones.body = bodyBox(
    content.description,
    SAFE.left,
    bodyY,
    Math.round(SAFE_WIDTH * 0.82),
    300,
    style,
    align,
  )

  const heroLimitWidth = Math.round(SAFE_WIDTH * 0.66)
  const heroLimitHeight = Math.max(360, SAFE.bottom - (zones.body.y + zones.body.height) - SPACING[4])
  const box = heroBox(heroInput.aspectRatio, heroLimitWidth, heroLimitHeight, Math.round(SAFE_WIDTH * 0.55))
  zones.hero = {
    x: Math.round(align === 'center' ? (CANVAS.width - box.width) / 2 : SAFE.left + SPACING[6]),
    y: Math.round(zones.body.y + zones.body.height + SPACING[4]),
    width: box.width,
    height: box.height,
    aspectRatio: box.aspectRatio,
  }

  return {
    id: 'bold-typography',
    name: 'Bold typography',
    alignment: align,
    focalPoint: 'headline',
    zones,
    decorations: [{ kind: 'accent-bar', x: SAFE.left, y: SAFE.top - 24, width: 96, height: 6 }],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

function imageDominant(content, heroInput, style, _options) {
  const zones = baseZones(content, style)
  const heroWidth = Math.round(SAFE_WIDTH * HERO.maxRatio)
  const heroHeightLimit = Math.round(SAFE_HEIGHT * 0.56)
  const box = heroBox(heroInput.aspectRatio, heroWidth, heroHeightLimit, Math.round(SAFE_WIDTH * HERO.minRatio))
  zones.hero = {
    x: Math.round((CANVAS.width - box.width) / 2),
    y: SAFE.top + SPACING[5],
    width: box.width,
    height: box.height,
    aspectRatio: box.aspectRatio,
  }

  const textY = zones.hero.y + zones.hero.height + SPACING[5]
  zones.headline = headline(
    content.title,
    SAFE_WIDTH,
    Math.max(240, SAFE.bottom - textY - 240),
    TYPE_SCALE.displayMax,
    TYPE_SCALE.displayMin,
    style,
    'center',
  )
  zones.headline.x = SAFE.left
  zones.headline.y = textY
  zones.body = bodyBox(
    content.description,
    SAFE.left + SPACING[4],
    zones.headline.y + zones.headline.height + SPACING[3],
    SAFE_WIDTH - SPACING[7],
    Math.max(160, SAFE.bottom - (zones.headline.y + zones.headline.height) - SPACING[3]),
    style,
    'center',
  )

  return {
    id: 'image-dominant',
    name: 'Image-dominant',
    alignment: 'center',
    focalPoint: 'illustration',
    zones,
    decorations: [],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

function minimalEditorial(content, heroInput, style, _options) {
  const zones = baseZones(content, style)
  zones.headline = headline(
    content.title,
    Math.round(SAFE_WIDTH * 0.73),
    520,
    132,
    TYPE_SCALE.displayMin,
    style,
    'left',
  )
  zones.headline.x = SAFE.left + SPACING[6]
  zones.headline.y = SAFE.top + 168

  const heroWidth = Math.round(SAFE_WIDTH * 0.6)
  const box = heroBox(heroInput.aspectRatio, heroWidth, 700, Math.round(SAFE_WIDTH * 0.55))
  zones.hero = {
    x: Math.round(SAFE.right - box.width - SPACING[4]),
    y: Math.round(Math.max(zones.headline.y + zones.headline.height + SPACING[4], 860)),
    width: box.width,
    height: box.height,
    aspectRatio: box.aspectRatio,
  }
  zones.body = bodyBox(
    content.description,
    SAFE.left + SPACING[6],
    zones.headline.y + zones.headline.height + SPACING[5],
    Math.round(SAFE_WIDTH * 0.46),
    Math.max(200, SAFE.bottom - (zones.headline.y + zones.headline.height) - SPACING[5]),
    style,
    'left',
  )

  return {
    id: 'minimal-editorial',
    name: 'Minimal editorial',
    alignment: 'left',
    focalPoint: 'headline',
    zones,
    decorations: [
      {
        kind: 'divider-line',
        x: SAFE.left,
        y: SAFE.top + 96,
        width: SAFE_WIDTH,
        height: 3,
      },
      {
        kind: 'geometric-arc',
        x: zones.hero.x - 60,
        y: zones.hero.y - 60,
        width: zones.hero.width + 120,
        height: zones.hero.height + 120,
      },
    ],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

function technical(content, heroInput, style, _options) {
  const zones = baseZones(content, style)
  zones.headline = headline(
    content.title,
    SAFE_WIDTH,
    420,
    148,
    TYPE_SCALE.displayMin,
    style,
    'center',
  )
  zones.headline.x = SAFE.left
  zones.headline.y = SAFE.top + 128

  const heroWidth = Math.round(SAFE_WIDTH * 0.7)
  const heroTop = zones.headline.y + zones.headline.height + SPACING[5]
  const box = heroBox(
    heroInput.aspectRatio,
    heroWidth,
    Math.max(420, SAFE.bottom - heroTop - 300),
    Math.round(SAFE_WIDTH * HERO.minRatio),
  )
  zones.hero = {
    x: Math.round((CANVAS.width - box.width) / 2),
    y: Math.round(heroTop),
    width: box.width,
    height: box.height,
    aspectRatio: box.aspectRatio,
  }
  zones.body = bodyBox(
    content.description,
    SAFE.left + SPACING[4],
    zones.hero.y + zones.hero.height + SPACING[5],
    SAFE_WIDTH - SPACING[7],
    Math.max(180, SAFE.bottom - (zones.hero.y + zones.hero.height) - SPACING[5]),
    style,
    'left',
  )

  return {
    id: 'technical',
    name: 'Scientific / technical',
    alignment: 'center',
    focalPoint: 'illustration',
    zones,
    decorations: [
      {
        kind: 'concentric-rings',
        x: zones.hero.x - 72,
        y: zones.hero.y - 72,
        width: zones.hero.width + 144,
        height: zones.hero.height + 144,
      },
      {
        kind: 'dot-grid',
        x: SAFE.right - 120,
        y: SAFE.top + 120,
        width: 120,
        height: 120,
      },
    ],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

function variantShift(options, factor = 1) {
  const value = Number(options.variant) || 0
  return value === 0 ? 0 : ((value % 3) - 1) * 16 * factor
}

function finalSpec(spec, style, options) {
  const styleId = options.styleId || style.styleId || 'auto'
  const hierarchy = hierarchyFor({
    focalPoint: spec.focalPoint,
    style: styleId,
    headlineSize: spec.typeScale.headline,
    bodySize: spec.typeScale.body,
  })
  let typographyStrategy = 'Constrained sans hierarchy'
  if (styleId === 'editorial' || /georgia/i.test(style.fontFamily || '')) {
    typographyStrategy = 'Editorial serif hierarchy'
  } else if (styleId === 'corporate' || ['technical', 'swiss-grid'].includes(spec.id)) {
    typographyStrategy = 'Technical sans hierarchy'
  } else if (spec.id === 'bold-typography' || spec.typeScale.headline >= 155) {
    typographyStrategy = 'Oversized display hierarchy'
  }
  return { ...spec, hierarchy, typographyStrategy, variant: Number(options.variant) || 0 }
}

/** Structured Swiss-inspired grid with one dominant reading column. */
function swissGrid(content, heroInput, style, options) {
  const zones = baseZones(content, style)
  const shift = variantShift(options)
  const columns = horizontalSplit({
    x: SAFE.left,
    y: SAFE.top,
    width: SAFE_WIDTH,
    height: SAFE_HEIGHT,
    split: 0.48,
    gap: 56,
  })
  const labels = labelFooterRegion({ y: SAFE.bottom - 48 })

  zones.headline = headline(
    content.title,
    columns[0].width,
    500,
    options.emphasis === 'dominant' ? 158 : 138,
    TYPE_SCALE.displayMin,
    style,
    'left',
  )
  zones.headline.x = columns[0].x
  zones.headline.y = SAFE.top + 148 + shift
  zones.body = bodyBox(
    content.description,
    columns[0].x,
    zones.headline.y + zones.headline.height + 40,
    columns[0].width,
    340,
    style,
    'left',
  )
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: columns[1].width,
    maxHeight: 760,
    x: columns[1].x,
    y: SAFE.top + 268 + shift,
    align: 'center',
  })
  zones.hero = { x: box.x, y: box.y, width: box.width, height: box.height, aspectRatio: heroInput.aspectRatio }
  zones.footerLabel = labels[0]
  zones.footerMeta = labels[1]

  return {
    id: 'swiss-grid',
    name: 'Swiss grid',
    alignment: 'left',
    focalPoint: options.primaryFocus === 'illustration' ? 'illustration' : 'headline',
    zones,
    decorations: [{ kind: 'divider-line', x: SAFE.left, y: SAFE.top + 100, width: SAFE_WIDTH, height: 3 }],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

/** Offset reading order with intentional, non-centred negative space. */
function asymmetricalEditorial(content, heroInput, style, options) {
  const zones = baseZones(content, style)
  const shift = variantShift(options, -1)
  const grid = asymmetricalGrid({ width: SAFE_WIDTH, height: SAFE_HEIGHT })
  zones.headline = headline(
    content.title,
    grid[0].width,
    540,
    146,
    TYPE_SCALE.displayMin,
    style,
    'left',
  )
  zones.headline.x = grid[0].x
  zones.headline.y = SAFE.top + 136 + shift
  zones.body = bodyBox(
    content.description,
    grid[0].x,
    zones.headline.y + zones.headline.height + 48,
    grid[0].width - 24,
    360,
    style,
    'left',
  )
  const heroTop = Math.max(zones.headline.y + zones.headline.height + 32, SAFE.top + 680)
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: grid[1].width,
    maxHeight: Math.max(480, SAFE.bottom - heroTop - 80),
    x: grid[1].x,
    y: heroTop + shift,
    align: 'right',
  })
  zones.hero = { x: box.x, y: box.y, width: box.width, height: box.height, aspectRatio: heroInput.aspectRatio }

  return {
    id: 'asymmetric-editorial',
    name: 'Asymmetrical editorial',
    alignment: 'left',
    focalPoint: 'headline',
    zones,
    decorations: [{ kind: 'accent-bar', x: SAFE.left, y: SAFE.top - 20, width: 72, height: 6 }],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

/** Centred stack framed by restrained geometric decoration. */
function abstractGeometric(content, heroInput, style, options) {
  const shift = variantShift(options, 1)
  const stack = centeredStack({
    y: SAFE.top + 132 + shift,
    height: SAFE_HEIGHT - 320,
    widthRatio: 0.78,
    gap: 40,
    ratios: [1.1, 2.25, 0.9],
    roles: ['headline', 'hero', 'supporting'],
  })
  const zones = baseZones(content, style)
  zones.headline = headline(content.title, stack[0].width, stack[0].height, 148, TYPE_SCALE.displayMin, style, 'center')
  zones.headline.x = stack[0].x
  zones.headline.y = stack[0].y
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: stack[1].width,
    maxHeight: stack[1].height,
    x: stack[1].x,
    y: stack[1].y,
    align: 'center',
  })
  zones.hero = { x: box.x, y: box.y, width: box.width, height: box.height, aspectRatio: heroInput.aspectRatio }
  const bodyRegion = supportingRegion({ ...stack[2] })
  zones.body = {
    ...bodyBox(content.description, bodyRegion.x, bodyRegion.y, bodyRegion.width, bodyRegion.height, style, 'center'),
    x: bodyRegion.x,
    y: bodyRegion.y,
    width: bodyRegion.width,
    height: bodyRegion.height,
  }
  const background = decorativeBackground({ inset: 24, ratio: 0.86 })
  return {
    id: 'abstract-geometric',
    name: 'Abstract geometric',
    alignment: 'center',
    focalPoint: 'illustration',
    zones,
    decorations: [
      { kind: 'geometric-arc', x: background.x, y: Math.max(SAFE.top + 240, background.y), width: background.width, height: background.height },
    ],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

/** Distinct hero/text halves; effective for landscape and travel subjects. */
function splitComposition(content, heroInput, style, options) {
  const shift = variantShift(options)
  const rows = verticalFlow({
    x: SAFE.left,
    y: SAFE.top,
    width: SAFE_WIDTH,
    height: SAFE_HEIGHT,
    gap: 56,
    ratios: [1.34, 1],
    roles: ['hero', 'text'],
  })
  const zones = baseZones(content, style)
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: rows[0].width,
    maxHeight: rows[0].height,
    x: SAFE.left,
    y: rows[0].y + shift,
    align: 'center',
  })
  zones.hero = { x: box.x, y: box.y, width: box.width, height: box.height, aspectRatio: heroInput.aspectRatio }
  const columns = horizontalSplit({
    x: SAFE.left,
    y: rows[1].y,
    width: SAFE_WIDTH,
    height: rows[1].height,
    split: 0.56,
    gap: 48,
  })
  zones.headline = headline(content.title, columns[0].width, 320, 132, TYPE_SCALE.displayMin, style, 'left')
  zones.headline.x = columns[0].x
  zones.headline.y = columns[0].y + 24
  zones.body = bodyBox(content.description, columns[1].x, columns[1].y + 24, columns[1].width, columns[1].height - 48, style, 'left')
  return {
    id: 'split-composition',
    name: 'Split composition',
    alignment: 'left',
    focalPoint: options.primaryFocus === 'headline' ? 'headline' : 'illustration',
    zones,
    decorations: [{ kind: 'divider-line', x: SAFE.left, y: rows[0].y + rows[0].height + 20, width: SAFE_WIDTH, height: 3 }],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

/** Restrained premium layout: generous negative space and a single clear hero. */
function minimalPremium(content, heroInput, style, options) {
  const shift = variantShift(options, -1)
  const stack = centeredStack({
    y: SAFE.top + 190 + shift,
    height: SAFE_HEIGHT - 410,
    widthRatio: 0.64,
    gap: 56,
    ratios: [1.25, 2.1, 0.8],
    roles: ['headline', 'hero', 'supporting'],
  })
  const zones = baseZones(content, style)
  zones.headline = headline(content.title, stack[0].width, stack[0].height, 132, TYPE_SCALE.displayMin, style, 'center')
  zones.headline.x = stack[0].x
  zones.headline.y = stack[0].y
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: stack[1].width,
    maxHeight: stack[1].height,
    x: stack[1].x,
    y: stack[1].y,
    align: 'center',
  })
  zones.hero = { x: box.x, y: box.y, width: box.width, height: box.height, aspectRatio: heroInput.aspectRatio }
  zones.body = bodyBox(content.description, stack[2].x, stack[2].y, stack[2].width, stack[2].height, style, 'center')
  return {
    id: 'minimal-premium',
    name: 'Minimal premium',
    alignment: 'center',
    focalPoint: options.primaryFocus === 'illustration' ? 'illustration' : 'headline',
    zones,
    decorations: [],
    typeScale: { headline: zones.headline.fontSize, body: zones.body.fontSize, label: zones.category.fontSize },
  }
}

const RULES = {
  'bold-typography': boldTypography,
  'image-dominant': imageDominant,
  'minimal-editorial': minimalEditorial,
  technical,
  'swiss-grid': swissGrid,
  'asymmetric-editorial': asymmetricalEditorial,
  'abstract-geometric': abstractGeometric,
  'split-composition': splitComposition,
  'minimal-premium': minimalPremium,
}

export function buildLayoutSpec({ compositionId, content = {}, hero = {}, style = {}, options = {} }) {
  const rule = RULES[compositionId] || RULES['bold-typography']
  const safeContent = {
    title: String(content.title || 'Untitled'),
    description: String(content.description || ''),
    category: String(content.category || ''),
    topic: String(content.topic || ''),
  }
  const spec = rule(
    safeContent,
    { aspectRatio: parseAspectRatio(hero.aspectRatio) },
    style,
    {
      emphasis: options.emphasis || 'unspecified',
      alignmentHint: options.alignmentHint || 'unspecified',
      scientificTopic: Boolean(options.scientificTopic),
      primaryFocus: options.primaryFocus || 'unspecified',
      variant: Number(options.variant) || 0,
      styleId: options.styleId || 'auto',
    },
  )
  return finalSpec(spec, style, options)
}

export { parseAspectRatio, heroBox }
