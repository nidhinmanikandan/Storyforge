// Deterministic local quality heuristics used only to compare candidate
// layouts. The result is never presented as an AI quality percentage.

import { CANVAS, SAFE, blendHex, contrastRatio } from './designTokens.js'
import { measureTextBlock, normalizeStyle } from './textMeasurement.js'
import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { findHeroLayer, findAssetForLayer } from './assetStyling.js'
import { getCuratedMetadata } from '../data/curatedAssetMetadata.js'

const WEIGHTS = Object.freeze({
  hierarchy: 0.25,
  readability: 0.2,
  spacing: 0.2,
  asset: 0.15,
  color: 0.1,
  balance: 0.1,
})

function clamp(value, min = 0, max = 1) {
  const number = Number(value)
  if (!Number.isFinite(number)) return min
  return Math.min(max, Math.max(min, number))
}

function backgroundFill(design) {
  const layer = (design?.layers || []).find((item) => item?.role === LAYER_ROLES.BACKGROUND)
  return /^#[0-9a-f]{6}$/i.test(layer?.fill || '') ? layer.fill : null
}

export function scoreDesign({ design, spec, assets = [], validation }) {
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const background = backgroundFill(design)
  const textLayers = layers.filter((layer) => layer?.type === 'text' && layer.visible)
  const title = textLayers.find((layer) => getContentRole(layer) === 'title')
  const body = textLayers.find((layer) => getContentRole(layer) === 'description')
  const hero = findHeroLayer(design)

  const titleSize = Number(title?.fontSize) || 100
  const bodySize = Number(body?.fontSize) || 40
  const hierarchy = clamp((titleSize - bodySize) / 90)

  let fitTotal = 0
  let contrastTotal = 0
  let contrastCount = 0
  textLayers.forEach((layer) => {
    const style = normalizeStyle({
      fontFamily: layer.fontFamily,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      lineHeight: layer.lineHeight,
      letterSpacing: layer.letterSpacing,
      textTransform: layer.textTransform,
    })
    const measured = measureTextBlock(layer.text || '', Math.max(20, Number(layer.width) - 4), style)
    fitTotal += clamp(1 - (measured.height - Number(layer.height)) / Math.max(1, Number(layer.height)))
    if (background && getContentRole(layer) !== 'static') {
      const ratio = contrastRatio(blendHex(layer.color, background, layer.opacity ?? 1), background)
      if (ratio !== null) {
        contrastTotal += clamp((ratio - 2) / 6)
        contrastCount += 1
      }
    }
  })
  const readability = textLayers.length ? clamp(fitTotal / textLayers.length) : 0.6
  const color = contrastCount ? clamp(contrastTotal / contrastCount) : 0.6

  const contained = textLayers.filter((layer) => layer.role !== LAYER_ROLES.FOOTER).every((layer) =>
    layer.x >= SAFE.left - 16 &&
    layer.y >= SAFE.top - 16 &&
    layer.x + layer.width <= SAFE.right + 16 &&
    layer.y + layer.height <= CANVAS.height - 72,
  )
  const alignmentValues = textLayers
    .filter((layer) => getContentRole(layer) !== 'static')
    .map((layer) => layer.textAlign || 'left')
  const consistentAlignment = new Set(alignmentValues).size <= 1 ? 1 : 0.65
  const spacing = (contained ? 0.6 : 0.25) + consistentAlignment * 0.4

  let assetScore = 0.5
  if (hero) {
    const area = (Number(hero.width) * Number(hero.height)) / (CANVAS.width * CANVAS.height)
    assetScore = clamp(0.25 + area * 2.4)
    const asset = findAssetForLayer(hero, assets)
    if (getCuratedMetadata(asset)?.preferredRole === 'hero') assetScore = clamp(assetScore + 0.15)
    if (spec?.focalPoint === 'illustration') assetScore = clamp(assetScore + 0.1)
  }

  const centers = layers
    .filter((layer) => layer.visible && layer.role !== LAYER_ROLES.BACKGROUND && layer.role !== LAYER_ROLES.DECORATIVE)
    .map((layer) => ({
      x: Number(layer.x) + Number(layer.width) / 2,
      y: Number(layer.y) + Number(layer.height) / 2,
    }))
  const meanX = centers.length ? centers.reduce((sum, point) => sum + point.x, 0) / centers.length : CANVAS.width / 2
  const meanY = centers.length ? centers.reduce((sum, point) => sum + point.y, 0) / centers.length : CANVAS.height / 2
  const balance = clamp(1 - Math.abs(meanX - CANVAS.width / 2) / CANVAS.width - Math.abs(meanY - CANVAS.height / 2) / CANVAS.height)

  const breakdown = {
    hierarchy: hierarchy * WEIGHTS.hierarchy,
    readability: readability * WEIGHTS.readability,
    spacing: spacing * WEIGHTS.spacing,
    asset: assetScore * WEIGHTS.asset,
    color: color * WEIGHTS.color,
    balance: balance * WEIGHTS.balance,
  }
  const overall = Object.values(breakdown).reduce((sum, value) => sum + value, 0)
  const hardFailures = validation?.hardFailures || 0

  return {
    overall: Number((hardFailures ? 0 : overall).toFixed(4)),
    breakdown: Object.fromEntries(
      Object.entries(breakdown).map(([key, value]) => [key, Number(value.toFixed(4))]),
    ),
    hardFailures,
    weights: WEIGHTS,
  }
}

export { WEIGHTS }
