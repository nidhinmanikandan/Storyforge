// Deterministic validation pass. Hard failures outrank aesthetic scores.

import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, SAFE, blendHex, contrastRatio } from './designTokens.js'
import { displayTextLines, measureTextBlock, normalizeStyle } from './textMeasurement.js'
import { validatePatternParams } from './proceduralGraphics.js'
import { isProtectedLayer } from '../utils/aiDesignUtils.js'
import { findHeroLayer, findAssetForLayer } from './assetStyling.js'
import { getCuratedMetadata } from '../data/curatedAssetMetadata.js'

const TYPOGRAPHY_PROPERTIES = [
  'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'textTransform',
]
const GEOMETRY_PROPERTIES = ['x', 'y', 'width', 'height', 'rotation']

function layerLabel(layer) {
  return layer?.name || layer?.id || 'Layer'
}

function overlapRatio(a, b) {
  if (![a.width, a.height, b.width, b.height].every((value) => Number.isFinite(value) && value > 0)) return 0
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return 0
  const area = (right - left) * (bottom - top)
  const smaller = Math.min(a.width * a.height, b.width * b.height)
  return smaller > 0 ? area / smaller : 0
}

function backgroundFill(design) {
  const background = (design?.layers || []).find((layer) => layer?.role === LAYER_ROLES.BACKGROUND)
  return /^#[0-9a-f]{6}$/i.test(background?.fill || '') ? background.fill : null
}

export function validateDesign({ design, baseDesign, settings = {}, assets = [], canvas = CANVAS }) {
  const errors = []
  const warnings = []
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const baseLayers = Array.isArray(baseDesign?.layers) ? baseDesign.layers : []
  const baseById = new Map(baseLayers.map((layer) => [layer.id, layer]))
  const background = backgroundFill(design)

  if (!layers.length) errors.push('The design has no layers.')

  layers.forEach((layer) => {
    if (!layer || typeof layer !== 'object') {
      errors.push('The design contains an invalid layer reference.')
      return
    }
    GEOMETRY_PROPERTIES.forEach((key) => {
      if (layer[key] !== undefined && !Number.isFinite(Number(layer[key]))) {
        errors.push(`${layerLabel(layer)} has non-finite ${key}.`)
      }
    })
    if (!(Number(layer.width) > 0) || !(Number(layer.height) > 0)) {
      errors.push(`${layerLabel(layer)} has invalid dimensions.`)
    }
    const right = Number(layer.x) + Number(layer.width)
    const bottom = Number(layer.y) + Number(layer.height)
    if (
      Number.isFinite(right) && Number.isFinite(bottom) &&
      (Number(layer.x) < -2 || Number(layer.y) < -2 || right > canvas.width + 2 || bottom > canvas.height + 2)
    ) {
      errors.push(`${layerLabel(layer)} extends outside the canvas.`)
    }

    if (layer.type === 'text') {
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
      if (measured.height > Number(layer.height) + 6) {
        warnings.push(`${layerLabel(layer)} may overflow its box; no text was truncated.`)
      }
      if (background) {
        const effectiveColor = blendHex(layer.color, background, layer.opacity ?? 1)
        const ratio = contrastRatio(effectiveColor, background)
        const large = style.fontSize >= 32 || (style.fontWeight >= 700 && style.fontSize >= 24)
        const threshold = large ? 3 : 4.5
        if (ratio !== null && ratio < threshold) {
          warnings.push(`${layerLabel(layer)} contrast is ${ratio.toFixed(1)}:1 (below ${threshold}:1).`)
        }
      }
    }

    if (layer.type === 'image' || layer.type === 'svg') {
      if (layer.type === 'image' && (typeof layer.src !== 'string' || !layer.src)) {
        errors.push(`${layerLabel(layer)} is missing its image source.`)
      }
      if (layer.assetId && assets.length && !assets.some((asset) => asset?.id === layer.assetId)) {
        warnings.push(`${layerLabel(layer)} references an asset that is no longer available.`)
      }
    }

    if (layer.type === 'procedural') {
      validatePatternParams(layer.pattern, layer.patternParams).forEach((message) =>
        errors.push(`${layerLabel(layer)} ${message}`),
      )
      if (typeof layer.d === 'string' || typeof layer.script === 'string') {
        errors.push(`${layerLabel(layer)} contains unsupported procedural payload.`)
      }
    }

    const exemptSafeArea = new Set([
      LAYER_ROLES.BACKGROUND,
      LAYER_ROLES.DECORATIVE,
      LAYER_ROLES.FOOTER,
      LAYER_ROLES.FOOTER_LINE,
    ])
    if (
      layer.role &&
      layer.type !== 'background' &&
      !exemptSafeArea.has(layer.role) &&
      !layer.autoDecoration &&
      !layer.autoGraphic &&
      Number.isFinite(Number(layer.x)) &&
      (Number(layer.x) < SAFE.left - 16 || Number(layer.x) + Number(layer.width) > SAFE.right + 16)
    ) {
      warnings.push(`${layerLabel(layer)} sits outside the horizontal safe margin.`)
    }
  })

  // Unwanted text collisions. Decorative shapes and backgrounds behind the
  // illustration are intentional and are not reported here.
  const textLayers = layers.filter((layer) => layer?.type === 'text' && layer.visible)
  const focalLayers = layers.filter(
    (layer) => layer?.role === LAYER_ROLES.ILLUSTRATION && (layer.type === 'image' || layer.type === 'svg'),
  )
  textLayers.forEach((text, index) => {
    textLayers.slice(index + 1).forEach((other) => {
      if (getContentRole(text) === 'static' && getContentRole(other) === 'static') return
      if (overlapRatio(text, other) > 0.25) {
        warnings.push(`${layerLabel(text)} overlaps ${layerLabel(other)}.`)
      }
    })
    focalLayers.forEach((hero) => {
      if (overlapRatio(text, hero) > 0.2) {
        warnings.push(`${layerLabel(text)} overlaps the hero illustration.`)
      }
    })
  })

  const hero = findHeroLayer(design)
  if (hero) {
    const asset = findAssetForLayer(hero, assets)
    const expected = getCuratedMetadata(asset)?.aspectRatio
    const actual = Number(hero.width) / Number(hero.height)
    if (expected && Math.abs(actual - expected) / expected > 0.35 && hero.preserveAspectRatio !== 'none') {
      warnings.push('Hero illustration box differs from the asset aspect ratio; the image is letterboxed rather than stretched.')
    }
  }

  // Permission compliance is checked against the staged design, so Phase 6A
  // changes are already accepted and only engine side effects are validated.
  if (!settings.selectTemplate && baseDesign) {
    layers.forEach((layer) => {
      const before = baseById.get(layer.id)
      if (!before) return
      if (GEOMETRY_PROPERTIES.some((key) => Number(layer[key]) !== Number(before[key]))) {
        errors.push(`Template automation is disabled but ${layerLabel(layer)} geometry changed.`)
      }
    })
    if (layers.length !== baseLayers.length) {
      errors.push('Template automation is disabled but layers were added or removed.')
    }
  }
  if (!settings.customizeTypography && baseDesign) {
    layers.forEach((layer) => {
      const before = baseById.get(layer.id)
      if (!before || layer.type !== 'text') return
      if (TYPOGRAPHY_PROPERTIES.some((key) => layer[key] !== before[key])) {
        errors.push(`Typography automation is disabled but ${layerLabel(layer)} typography changed.`)
      }
    })
  }

  baseLayers.filter(isProtectedLayer).forEach((before) => {
    if (before.role === LAYER_ROLES.BACKGROUND) return
    const after = layers.find((layer) => layer.id === before.id)
    if (!after) {
      errors.push(`Protected layer ${layerLabel(before)} was removed.`)
      return
    }
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      errors.push(`Protected layer ${layerLabel(before)} was modified.`)
    }
  })

  return {
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
    hardFailures: errors.length,
    checks: {
      layers: layers.length,
      textLayers: textLayers.length,
      focalLayers: focalLayers.length,
      contrastVerifiedOverSolidBackground: Boolean(background),
    },
  }
}

export { overlapRatio }
