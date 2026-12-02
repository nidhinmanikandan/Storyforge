// Reusable composition rules. Each rule calculates layer geometry from content,
// asset dimensions and available canvas space instead of selecting a fixed template.

import { CANVAS, SAFE, SPACING, TYPE_SCALE, HERO, clamp } from './designTokens.js'
import { fitTextToBox, measureTextBlock, normalizeStyle } from './textMeasurement.js'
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

const MIN_BODY_SIZE = 24
const MIN_HERO_HEIGHT = 240
const STACK_GAP = SPACING[4]

function measuredText(text, width, style, { balance = false } = {}) {
  const normalized = normalizeStyle(style)
  const block = measureTextBlock(text, Math.max(40, width - 4), normalized, {
    balance,
    allowWordBreaking: false,
  })
  return {
    ...block,
    height: Math.ceil(block.height),
    regionHeight: Math.ceil(block.height) + 8,
    width,
    textAlign: style.textAlign,
  }
}

/**
 * Fit a headline and supporting copy together into one measured text area.
 * The headline is prioritised (largest first) but the supporting copy must fit
 * at a readable minimum before a candidate is accepted. Geometry is therefore
 * derived from the actual content instead of two independent height guesses.
 */
function fitTextPair({
  title,
  description,
  titleWidth,
  bodyWidth,
  height,
  style,
  titleMax,
  titleMin,
  titleAlign = 'left',
  bodyAlign = 'left',
  gap = STACK_GAP,
}) {
  const bodyMax = TYPE_SCALE.bodyMax
  const available = Math.max(80, Number(height) || 80)
  const titleCeiling = Math.max(titleMin, Math.min(TYPE_SCALE.displayMax, Math.round(titleMax)))
  const headlineStyle = normalizeStyle({ ...style, fontSize: titleCeiling, textAlign: titleAlign })
  const lineHeight = headlineStyle.lineHeight

  for (let size = titleCeiling; size >= titleMin; size -= 2) {
    const titleMeasure = measuredText(title, titleWidth, { ...style, fontSize: size, textAlign: titleAlign }, { balance: true })
    if (titleMeasure.maxLineWidth > titleWidth + 4) continue
    const titleHeight = titleMeasure.regionHeight
    const bodyAvailable = available - titleHeight - gap
    if (description) {
      if (bodyAvailable < MIN_BODY_SIZE * lineHeight + 4) continue
      const bodyFit = fitTextToBox(
        description,
        { width: bodyWidth, height: bodyAvailable },
        { ...style, fontSize: bodyMax, textAlign: bodyAlign },
        { maxSize: bodyMax, minSize: MIN_BODY_SIZE, step: 2 },
      )
      if (!bodyFit.fits) continue
      return {
        fits: true,
        title: { ...titleMeasure, fontSize: size, textAlign: titleAlign, fits: true },
        body: { ...bodyFit, height: Math.ceil(bodyFit.height) + 8, textAlign: bodyAlign, fits: true },
      }
    }
    return {
      fits: true,
      title: { ...titleMeasure, fontSize: size, textAlign: titleAlign, fits: true },
      body: null,
    }
  }

  // No ordinary word-boundary fit exists. As a last resort an exceptionally
  // long token may be split, but the whole string is preserved and the region
  // is expanded to the measured line count instead of silently clipping.
  const reservedBody = description ? MIN_BODY_SIZE * lineHeight + gap : 0
  const titleFit = fitTextToBox(
    title,
    { width: titleWidth, height: Math.max(80, available - reservedBody) },
    { ...style, fontSize: titleCeiling, textAlign: titleAlign },
    { maxSize: titleCeiling, minSize: titleMin, step: 2, balance: true },
  )
  const titleHeight = Math.ceil(titleFit.height) + 8
  let bodyFit = null
  if (description) {
    bodyFit = fitTextToBox(
      description,
      { width: bodyWidth, height: Math.max(80, available - titleHeight - gap) },
      { ...style, fontSize: bodyMax, textAlign: bodyAlign },
      { maxSize: bodyMax, minSize: MIN_BODY_SIZE, step: 2 },
    )
  }
  const bodyHeight = bodyFit ? Math.ceil(bodyFit.height) + 8 : 0
  return {
    fits: titleFit.fits !== false && (!bodyFit || bodyFit.fits !== false) && titleHeight + gap + bodyHeight <= available + 2,
    title: {
      ...titleFit,
      fontSize: Math.round(titleFit.fontSize),
      regionHeight: titleHeight,
      height: titleHeight,
      textAlign: titleAlign,
    },
    body: bodyFit
      ? { ...bodyFit, height: bodyHeight, textAlign: bodyAlign }
      : null,
  }
}

function verticalOverlap(first, second) {
  return Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y)
}

function horizontalOverlap(first, second) {
  return Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x)
}

function sharesColumn(first, second) {
  if (!first || !second) return false
  const overlap = horizontalOverlap(first, second)
  return overlap > Math.min(first.width, second.width) * 0.45
}

function zoneTextFits(zone, text, style, role) {
  if (!zone) return true
  const measured = measuredText(text, zone.width, {
    ...style,
    fontSize: zone.fontSize,
    textAlign: zone.textAlign,
  }, { balance: role === 'title' })
  return (
    zone.fits !== false &&
    measured.height <= zone.height + 4 &&
    measured.maxLineWidth <= zone.width + 4 &&
    zone.y + zone.height <= SAFE.bottom + 2
  )
}

/**
 * Reflow a single-column stack only when its measured content genuinely does
 * not fit. Valid compositions are returned untouched, preserving their
 * intentional negative space and existing layout identity.
 */
function rebalanceVerticalSpec(spec, content, style) {
  const zones = spec?.zones
  if (!zones?.headline || !zones?.body || !zones?.hero) return spec
  const entries = [
    { role: 'headline', zone: zones.headline, text: content.title },
    { role: 'body', zone: zones.body, text: content.description },
    { role: 'hero', zone: zones.hero, text: '' },
  ].sort((a, b) => a.zone.y - b.zone.y)

  for (let index = 0; index < entries.length - 1; index += 1) {
    if (!sharesColumn(entries[index].zone, entries[index + 1].zone)) return spec
  }

  const invalid = entries.some(({ role, zone, text }) => {
    if (role === 'hero') return false
    return !zoneTextFits(zone, text, style, role === 'headline' ? 'title' : 'description')
  })
  const overlap = entries.some(({ zone }, index) =>
    entries.slice(index + 1).some(({ zone: other }) => {
      if (!sharesColumn(zone, other)) return false
      const gap = verticalOverlap(zone, other)
      return gap > -STACK_GAP
    }),
  )
  const outside = entries.some(({ zone }) => zone.y + zone.height > SAFE.bottom + 2)
  if (!invalid && !overlap && !outside) return spec

  const availableTop = Math.max(SAFE.top, Math.min(...entries.map(({ zone }) => zone.y)))
  const availableHeight = SAFE.bottom - availableTop
  const headlineEntry = entries.find(({ role }) => role === 'headline')
  const bodyEntry = entries.find(({ role }) => role === 'body')
  const heroEntry = entries.find(({ role }) => role === 'hero')
  const pairHeightBudget = availableHeight - MIN_HERO_HEIGHT - STACK_GAP * 2
  const fitPair = (height) =>
    fitTextPair({
      title: content.title,
      description: content.description,
      titleWidth: headlineEntry.zone.width,
      bodyWidth: bodyEntry.zone.width,
      height,
      style,
      titleMax: headlineEntry.zone.fontSize,
      titleMin: Math.min(TYPE_SCALE.displayMin, headlineEntry.zone.fontSize),
      titleAlign: headlineEntry.zone.textAlign,
      bodyAlign: bodyEntry.zone.textAlign,
    })

  let pair = null
  let heroHeight = 0
  if (entries[0].role === 'hero') {
    const heroCeiling = Math.max(MIN_HERO_HEIGHT, availableHeight - STACK_GAP * 2 - 160)
    const ceiling = Math.min(heroEntry.zone.height, heroCeiling)
    const candidates = [ceiling, ceiling * 0.82, ceiling * 0.66, ceiling * 0.5, MIN_HERO_HEIGHT]
      .map((value) => Math.round(clamp(value, MIN_HERO_HEIGHT, ceiling)))
      .filter((value, index, list) => list.indexOf(value) === index)
    for (const candidate of candidates) {
      const textBudget = availableHeight - candidate - STACK_GAP * 2
      const attempt = fitPair(textBudget)
      if (attempt.fits) {
        pair = attempt
        heroHeight = candidate
        break
      }
      if (!pair || attempt.title.fontSize > pair.title.fontSize) {
        pair = attempt
        heroHeight = candidate
      }
    }
  } else {
    pair = fitPair(pairHeightBudget)
    const textHeight = (pair.title?.regionHeight || 0) + (pair.body?.height || 0) + STACK_GAP
    const remaining = availableHeight - textHeight - STACK_GAP * 2
    heroHeight = Math.round(clamp(remaining, MIN_HERO_HEIGHT, heroEntry.zone.height))
  }
  if (!pair) return spec

  const next = {
    ...spec,
    zones: { ...zones },
  }
  let cursor = availableTop
  entries.forEach(({ role, zone }, index) => {
    if (role === 'hero') {
      const box = heroBox(
        zone.aspectRatio || 1,
        zone.width,
        heroHeight,
        Math.round(SAFE_WIDTH * HERO.minRatio),
      )
      const center = zone.x + zone.width / 2
      next.zones[role] = {
        ...zone,
        x: Math.round(clamp(center - box.width / 2, SAFE.left, SAFE.right - box.width)),
        y: Math.round(cursor),
        width: box.width,
        height: box.height,
      }
      cursor += box.height
    } else {
      const fitted = role === 'headline' ? pair.title : pair.body
      if (!fitted) return
      next.zones[role] = {
        ...zone,
        y: Math.round(cursor),
        height: Math.round(role === 'headline' ? fitted.regionHeight : fitted.height),
        fontSize: fitted.fontSize,
        lineCount: fitted.lineCount,
        fits: fitted.fits !== false,
        lines: fitted.lines,
        textAlign: role === 'headline' ? pair.title.textAlign : pair.body.textAlign,
      }
      cursor += next.zones[role].height
    }
    if (index < entries.length - 1) cursor += STACK_GAP
  })
  next.typeScale = {
    ...spec.typeScale,
    headline: next.zones.headline.fontSize,
    body: next.zones.body.fontSize,
  }
  return next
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

function minimalEditorial(content, heroInput, style, options) {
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
      // Minimal styling stays restrained; the framing arc is only used when an
      // editorial treatment explicitly calls for it.
      ...(options.styleId === 'minimal'
        ? []
        : [{
            kind: 'geometric-arc',
            x: zones.hero.x - 60,
            y: zones.hero.y - 60,
            width: zones.hero.width + 120,
            height: zones.hero.height + 120,
          }]),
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
  // Labels occupy the top safe area; the hero starts below them so the two
  // regions never share foreground space.
  const labelBottom = SAFE.top + zones.category.height + SPACING[3]
  const heroTop = Math.max(rows[0].y + shift, labelBottom)
  const box = heroRegion({
    aspectRatio: heroInput.aspectRatio,
    maxWidth: rows[0].width,
    maxHeight: Math.max(160, rows[0].y + rows[0].height - heroTop),
    x: SAFE.left,
    y: heroTop,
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
  // Only a genuinely invalid single-column stack is re-flowed. Compositions
  // that already fit keep their original spacing and negative space.
  return finalSpec(rebalanceVerticalSpec(spec, safeContent, style), style, options)
}

export { parseAspectRatio, heroBox }
