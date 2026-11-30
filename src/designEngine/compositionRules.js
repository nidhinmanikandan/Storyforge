// Reusable composition rules. Each rule calculates layer geometry from content,
// asset dimensions and available canvas space instead of selecting a fixed template.

import { CANVAS, SAFE, SPACING, TYPE_SCALE, HERO, clamp } from './designTokens.js'
import { fitTextToBox } from './textMeasurement.js'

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
  const fitted = fitTextToBox(
    text,
    { width, height: maxHeight },
    { ...style, fontSize: preferred, textAlign: align },
    { maxSize: preferred, minSize, step: 2 },
  )
  return {
    x: 0,
    y: 0,
    width: Math.round(width),
    height: Math.round(Math.min(maxHeight, Math.max(120, fitted.height + 12))),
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

const RULES = {
  'bold-typography': boldTypography,
  'image-dominant': imageDominant,
  'minimal-editorial': minimalEditorial,
  technical,
}

export function buildLayoutSpec({ compositionId, content = {}, hero = {}, style = {}, options = {} }) {
  const rule = RULES[compositionId] || RULES['bold-typography']
  const safeContent = {
    title: String(content.title || 'Untitled'),
    description: String(content.description || ''),
    category: String(content.category || ''),
    topic: String(content.topic || ''),
  }
  return rule(
    safeContent,
    { aspectRatio: parseAspectRatio(hero.aspectRatio) },
    style,
    {
      emphasis: options.emphasis || 'unspecified',
      alignmentHint: options.alignmentHint || 'unspecified',
      scientificTopic: Boolean(options.scientificTopic),
    },
  )
}

export { parseAspectRatio, heroBox }
