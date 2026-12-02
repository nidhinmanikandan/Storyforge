// Applies locally calculated geometry to an already-staged document. It only
// changes editable layers and honours automation permissions.

import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, SAFE, clamp } from './designTokens.js'
import {
  displayTextLines,
  fitTextToBox,
  measureTextBlock,
  normalizeStyle,
  visibleText,
} from './textMeasurement.js'
import { isProtectedLayer } from '../utils/aiDesignUtils.js'

const TEXT_TARGETS = new Set(['title', 'description', 'category', 'topic'])

function isProtected(layer) {
  return isProtectedLayer(layer)
}

function textStyle(layer, overrides = {}) {
  return normalizeStyle({
    fontFamily: layer.fontFamily,
    fontSize: layer.fontSize,
    fontWeight: layer.fontWeight,
    lineHeight: layer.lineHeight,
    letterSpacing: layer.letterSpacing,
    textTransform: layer.textTransform,
    ...overrides,
  })
}

function zoneFor(layer, zones) {
  const role = getContentRole(layer)
  if (role === 'title') return zones.headline
  if (role === 'description') return zones.body
  if (role === 'category') return zones.category
  if (role === 'topic') return zones.topic
  if (layer.role === LAYER_ROLES.ILLUSTRATION) return zones.hero
  return null
}

function applyTextZone(layer, zone, options, warnings) {
  if (!zone || !TEXT_TARGETS.has(getContentRole(layer))) return layer
  const allowTypography = options.customizeTypography
  const role = getContentRole(layer)
  const baseStyle = textStyle(layer, {
    textAlign: zone.textAlign,
    fontSize: allowTypography && zone.fontSize ? zone.fontSize : layer.fontSize,
  })
  const availableHeight = Math.max(80, Math.min(CANVAS.height - zone.y - 80, zone.height))
  const suppliedLines =
    Array.isArray(zone.lines) && zone.lines.length && zone.lines.every((line) => typeof line === 'string')
      ? zone.lines
      : null
  const suppliedMeasurement = suppliedLines
    ? measureTextBlock(layer.text || '', Math.max(20, zone.width - 4), baseStyle, { lines: suppliedLines })
    : null
  const suppliedFits =
    suppliedMeasurement &&
    suppliedMeasurement.height <= availableHeight - 4 &&
    suppliedMeasurement.maxLineWidth <= zone.width - 4
  let fitted
  if (suppliedFits) {
    // The composition already fitted these lines at this exact size. Reuse
    // them so the stored font size, line breaks and rendered output agree.
    const expected = visibleText(layer.text || '', baseStyle).replace(/\s+/g, ' ').trim()
    const actual = suppliedLines.join(' ').replace(/\s+/g, ' ').trim()
    fitted = {
      ...suppliedMeasurement,
      fontSize: baseStyle.fontSize,
      fits: true,
      overflow: false,
      forcedWordBreaks: expected !== actual,
    }
  } else {
    fitted = fitTextToBox(
      layer.text || '',
      { width: zone.width, height: availableHeight },
      baseStyle,
      {
        maxSize: baseStyle.fontSize,
        // Keep the existing size when typography automation is off; only the
        // box is allowed to grow in that case.
        minSize: allowTypography ? Math.max(22, Math.round(baseStyle.fontSize * 0.55)) : baseStyle.fontSize,
        step: allowTypography ? 2 : 1,
        balance: role === 'title',
      },
    )
  }

  if (fitted.forcedWordBreaks) {
    warnings.push(`${layer.name || 'Text'} contains an unusually long word that was split to avoid clipping; the content was not truncated.`)
  } else if (!fitted.fits && role === 'title') {
    warnings.push(`Heading may not fit its box at ${Math.round(baseStyle.fontSize)}px; the box was enlarged to its available space.`)
  } else if (!fitted.fits) {
    warnings.push(`${layer.name || 'Text'} may not fit its allocated space; no text was truncated.`)
  }

  const patch = {
    x: Math.round(zone.x),
    y: Math.round(zone.y),
    width: Math.round(zone.width),
    height: Math.round(availableHeight),
    autoFit: true,
  }
  if (allowTypography) {
    patch.fontSize = Math.round(fitted.fontSize)
    patch.textAlign = zone.textAlign
    if (role === 'title') {
      patch.fontWeight = Math.max(700, Number(layer.fontWeight) || 700)
    }
    // The engine and renderer must share one set of lines. Using the fitted
    // result here keeps the rendered size and stored geometry in agreement.
    if (Array.isArray(fitted.lines) && fitted.lines.length) {
      patch.displayLines = [...fitted.lines]
    }
  }
  return { ...layer, ...patch }
}

function applyHeroZone(layer, zone, options) {
  if (!zone) return layer
  const patch = {
    x: Math.round(zone.x),
    y: Math.round(zone.y),
    width: Math.round(zone.width),
    height: Math.round(zone.height),
    preserveAspectRatio: layer.preserveAspectRatio || 'xMidYMid meet',
  }
  if (options.selectPalette && layer.type === 'svg' && layer.artScale !== undefined) {
    patch.artScale = 1
  }
  return { ...layer, ...patch }
}

function applyDecorativeZone(layer, zones, _options) {
  if (!zones.hero) return layer
  const hero = zones.hero
  // Existing decorative layers sit behind the hero and may be enlarged to
  // frame it, but they are never moved over text.
  const width = Math.min(CANVAS.width - SAFE.left * 2, Math.round(hero.width * 1.25))
  const height = Math.min(CANVAS.height - SAFE.top * 2, Math.round(hero.height * 1.2))
  const patch = {
    x: Math.round(clamp((CANVAS.width - width) / 2, SAFE.left, CANVAS.width - SAFE.left - width)),
    y: Math.round(clamp(hero.y - 60, SAFE.top, CANVAS.height - 160 - height)),
    width,
    height,
  }
  if (layer.type === 'shape' && layer.shape === 'path') {
    patch.baseWidth = width
    patch.baseHeight = height
  }
  return { ...layer, ...patch }
}

export function applyLayoutSpec({ design, spec, settings = {}, warnings = [] }) {
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const options = {
    customizeTypography: Boolean(settings.customizeTypography),
    selectPalette: Boolean(settings.selectPalette),
  }

  const nextLayers = layers.map((layer) => {
    if (!layer || !layer.visible || isProtected(layer) || layer.userCreated === true) return layer
    const zone = zoneFor(layer, spec.zones)
    if (!zone) return layer
    if (layer.type === 'text') return applyTextZone(layer, zone, options, warnings)
    if (layer.role === LAYER_ROLES.ILLUSTRATION && (layer.type === 'image' || layer.type === 'svg')) {
      return applyHeroZone(layer, zone, options)
    }
    if (layer.role === LAYER_ROLES.DECORATIVE && layer.type === 'shape') {
      return applyDecorativeZone(layer, spec.zones, options)
    }
    return layer
  })

  return { ...design, layers: nextLayers }
}

export function layerTextMetrics(layer) {
  if (!layer || layer.type !== 'text') return null
  const style = textStyle(layer)
  const measured = measureTextBlock(layer.text || '', Math.max(20, layer.width - 4), style, {
    lines: displayTextLines(layer),
  })
  const fittedHeight = Number(layer.height) || 0
  return {
    fontSize: style.fontSize,
    height: measured.height,
    fits: measured.height <= fittedHeight + 4,
    lineCount: measured.lineCount,
  }
}

export { textStyle, zoneFor }
