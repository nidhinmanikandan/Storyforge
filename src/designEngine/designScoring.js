// Deterministic local quality heuristics used only to compare candidate
// layouts. These numbers are never presented as objective design ratings or
// shown as a professional-quality score in the UI.

import { CANVAS, SAFE, blendHex, contrastRatio, clamp as tokenClamp } from './designTokens.js'
import { displayTextLines, measureTextBlock, normalizeStyle } from './textMeasurement.js'
import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { findHeroLayer, findAssetForLayer } from './assetStyling.js'
import { getCuratedMetadata } from '../data/curatedAssetMetadata.js'

const WEIGHTS = Object.freeze({
  readability: 0.14,
  focalClarity: 0.1,
  balance: 0.09,
  alignment: 0.07,
  spacingRhythm: 0.1,
  assetProminence: 0.1,
  semanticRelevance: 0.08,
  contrast: 0.08,
  decorativeRestraint: 0.08,
  canvasUtilization: 0.06,
  suitability: 0.1,
})

function clamp(value, min = 0, max = 1) {
  const number = Number(value)
  if (!Number.isFinite(number)) return min
  return Math.min(max, Math.max(min, number))
}

function overlapRatio(a, b) {
  if (![a.width, a.height, b.width, b.height].every((value) => Number.isFinite(value) && value > 0)) return 0
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return 0
  const smaller = Math.min(a.width * a.height, b.width * b.height)
  return smaller > 0 ? ((right - left) * (bottom - top)) / smaller : 0
}

function backgroundFill(design) {
  const layer = (design?.layers || []).find((item) => item?.role === LAYER_ROLES.BACKGROUND)
  return /^#[0-9a-f]{6}$/i.test(layer?.fill || '') ? layer.fill : null
}

export function scoreDesign({ design, spec, assets = [], validation, context = {} }) {
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const background = backgroundFill(design)
  const textLayers = layers.filter((layer) => layer?.type === 'text' && layer.visible)
  const title = textLayers.find((layer) => getContentRole(layer) === 'title')
  const body = textLayers.find((layer) => getContentRole(layer) === 'description')
  const hero = findHeroLayer(design)
  const warnings = Array.isArray(validation?.warnings) ? validation.warnings : []
  const forbidden = ['clipping', 'overflow', 'overlap', 'outside the canvas']
  const hasGeometryWarning = warnings.some((warning) => forbidden.some((word) => warning.toLowerCase().includes(word)))

  // Readability: measured fit, minimum legible size and unresolved overflow.
  let fitTotal = 0
  let tinyText = 0
  textLayers.forEach((layer) => {
    const style = normalizeStyle({
      fontFamily: layer.fontFamily,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      lineHeight: layer.lineHeight,
      letterSpacing: layer.letterSpacing,
      textTransform: layer.textTransform,
    })
    const measured = measureTextBlock(layer.text || '', Math.max(20, Number(layer.width) - 4), style, {
      lines: displayTextLines(layer),
    })
    fitTotal += clamp(1 - (measured.height - Number(layer.height)) / Math.max(1, Number(layer.height)))
    if (getContentRole(layer) !== 'static' && style.fontSize < 22) tinyText += 1
  })
  const readability = clamp(
    (textLayers.length ? fitTotal / textLayers.length : 0.6) - tinyText * 0.18 - (hasGeometryWarning ? 0.18 : 0),
  )

  // Contrast against the actual background layer.
  let contrastTotal = 0
  let contrastCount = 0
  textLayers.forEach((layer) => {
    if (!background || getContentRole(layer) === 'static') return
    const ratio = contrastRatio(blendHex(layer.color, background, layer.opacity ?? 1), background)
    if (ratio === null) return
    contrastTotal += clamp((ratio - 2) / 6)
    contrastCount += 1
  })
  const contrast = contrastCount ? clamp(contrastTotal / contrastCount) : 0.6

  // Focal clarity: one clear primary role, with competing large media penalised.
  const heroArea = hero ? (Number(hero.width) * Number(hero.height)) / (CANVAS.width * CANVAS.height) : 0
  const titleSize = Number(title?.fontSize) || 100
  const bodySize = Number(body?.fontSize) || 40
  const hierarchy = clamp((titleSize - bodySize) / 90)
  const focalIsHero = spec?.focalPoint === 'illustration'
  const competing = focalIsHero ? 0 : clamp((heroArea - 0.24) * 2)
  const focalClarity = clamp(
    (focalIsHero ? clamp(0.25 + heroArea * 2) : clamp(0.45 + hierarchy * 0.55)) - competing * 0.35,
  )

  // Alignment and spacing rhythm from the final editable layers.
  const contained = textLayers
    .filter((layer) => layer.role !== LAYER_ROLES.FOOTER)
    .every((layer) =>
      layer.x >= SAFE.left - 18 &&
      layer.y >= SAFE.top - 18 &&
      layer.x + layer.width <= SAFE.right + 18 &&
      layer.y + layer.height <= CANVAS.height - 70,
    )
  const alignmentValues = textLayers
    .filter((layer) => getContentRole(layer) !== 'static')
    .map((layer) => layer.textAlign || 'left')
  const alignment = new Set(alignmentValues).size <= 1 ? 1 : 0.62
  const textOverlaps = textLayers.some((layer, index) =>
    textLayers.slice(index + 1).some((other) => overlapRatio(layer, other) > 0.2),
  )
  const spacingRhythm = clamp((contained ? 0.58 : 0.22) + alignment * 0.22 - (textOverlaps ? 0.2 : 0))

  // Asset prominence and semantic relevance.
  const asset = findAssetForLayer(hero, assets)
  const metadata = getCuratedMetadata(asset)
  let assetProminence = hero ? clamp(0.22 + heroArea * 2.3) : 0.5
  if (focalIsHero) assetProminence = clamp(assetProminence + 0.08)
  const topicText = `${design?.topic || ''} ${design?.title || ''} ${design?.category || ''}`.toLowerCase()
  const subjects = Array.isArray(metadata?.subjects) ? metadata.subjects : []
  const semanticRelevance = hero
    ? metadata?.preferredRole === 'hero'
      ? subjects.some((subject) => topicText.includes(String(subject).toLowerCase())) ? 1 : 0.72
      : 0.55
    : 0.6

  // Decorative restraint and canvas utilization.
  const decorationCount = layers.filter((layer) => layer?.autoDecoration || layer?.autoGraphic).length
  const decorativeProminence = spec?.hierarchy?.['decorative-element']?.prominence ?? 0.12
  const decorativeRestraint = clamp(1 - Math.max(0, decorationCount - 2) * 0.16 - decorativeProminence * 0.3)
  const primaryZones = [spec?.zones?.headline, spec?.zones?.body, spec?.zones?.hero].filter(Boolean)
  const utilizedArea = primaryZones.length
    ? primaryZones.reduce((sum, zone) => sum + zone.width * zone.height, 0) / (CANVAS.width * CANVAS.height)
    : 0
  const canvasUtilization = clamp(0.2 + utilizedArea * 1.4)

  // Suitability uses only local context hints, never an external critique.
  let suitability = 0.82
  if (context.scientificTopic) suitability = spec?.id === 'technical' || spec?.id === 'swiss-grid' ? 0.95 : 0.7
  if (context.style === 'minimal') {
    suitability = ['minimal-premium', 'minimal-editorial'].includes(spec?.id) ? 0.96 : 0.62
  }
  if (context.style === 'corporate' && ['technical', 'swiss-grid'].includes(spec?.id)) suitability = 0.94

  const balanceLayers = layers.filter(
    (layer) => layer.visible && ![LAYER_ROLES.BACKGROUND, LAYER_ROLES.DECORATIVE].includes(layer.role),
  )
  const meanX = balanceLayers.length
    ? balanceLayers.reduce((sum, layer) => sum + Number(layer.x) + Number(layer.width) / 2, 0) / balanceLayers.length
    : CANVAS.width / 2
  const measures = {
    readability,
    focalClarity,
    balance: clamp(1 - Math.abs(meanX - CANVAS.width / 2) / CANVAS.width),
    alignment,
    spacingRhythm,
    assetProminence,
    semanticRelevance,
    contrast,
    decorativeRestraint,
    canvasUtilization,
    suitability,
  }
  const breakdown = Object.fromEntries(
    Object.entries(WEIGHTS).map(([key, weight]) => [key, Number((measures[key] * weight).toFixed(4))]),
  )
  const overall = Object.values(breakdown).reduce((sum, value) => sum + value, 0)
  const hardFailures = validation?.hardFailures || 0

  return {
    overall: Number((hardFailures ? 0 : tokenClamp(overall, 0, 1)).toFixed(4)),
    breakdown,
    hardFailures,
    weights: WEIGHTS,
  }
}

export { WEIGHTS }
