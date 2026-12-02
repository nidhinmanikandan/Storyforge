// Bounded, local layout repair. It reacts only to measured hard failures and
// never moves locked, protected, manual or brand layers. Each candidate change
// is re-measured before it is accepted, and the previous document is returned
// unchanged when repairing would not improve the result.

import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { CANVAS, SAFE, SPACING, clamp } from './designTokens.js'
import { analyzeLayout, contentBottomFor, isLayoutEditable } from './layoutConstraints.js'
import { fitTextToBox, measureTextBlock, normalizeStyle } from './textMeasurement.js'

const MIN_BODY_SIZE = 24
const MIN_HERO_HEIGHT = 240
const STACK_GAP = SPACING[3]

function hardCount(analysis) {
  return analysis.hardIssues.filter((issue) => issue.editable).length
}

function cloneDesign(design) {
  return {
    ...design,
    layers: (Array.isArray(design?.layers) ? design.layers : []).map((layer) => ({ ...layer })),
  }
}

function patchLayerById(design, id, patch) {
  return {
    ...design,
    layers: design.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
  }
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

function fitTextLayer(layer, settings) {
  if (!layer || layer.type !== 'text' || !isLayoutEditable(layer)) return null
  const role = getContentRole(layer)
  const style = textStyle(layer)
  const width = Math.max(20, Number(layer.width) - 4)
  const current = measureTextBlock(layer.text || '', width, style, {
    lines: Array.isArray(layer.displayLines) ? layer.displayLines : undefined,
  })
  if (
    current.height <= Number(layer.height) + 4 &&
    current.maxLineWidth <= width + 4
  ) {
    return null
  }

  if (settings.customizeTypography) {
    const fitted = fitTextToBox(
      layer.text || '',
      { width: layer.width, height: layer.height },
      { ...style, textAlign: layer.textAlign },
      {
        maxSize: style.fontSize,
        minSize: Math.max(MIN_BODY_SIZE, Math.round(style.fontSize * 0.55)),
        step: 2,
        balance: role === 'title',
      },
    )
    if (fitted.fits) {
      return {
        fontSize: Math.round(fitted.fontSize),
        displayLines: [...fitted.lines],
        autoFit: true,
      }
    }
  }

  const bottomLimit = contentBottomFor({ layers: [layer] })
  const nextHeight = Math.min(
    Math.max(Number(layer.height), Math.ceil(current.height) + 12),
    Math.max(Number(layer.height), bottomLimit - Number(layer.y)),
  )
  if (nextHeight > Number(layer.height) + 4) {
    return { height: Math.round(nextHeight), autoFit: true }
  }
  return null
}

function isStackable(layer) {
  if (!layer || !isLayoutEditable(layer) || layer.visible === false) return false
  const role = getContentRole(layer)
  return role === 'title' || role === 'description' || layer.role === LAYER_ROLES.ILLUSTRATION
}

function horizontalOverlap(first, second) {
  return Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x)
}

function sharesColumn(first, second) {
  const overlap = horizontalOverlap(first, second)
  return overlap > Math.min(first.width, second.width) * 0.35
}

function naturalText(layer, settings) {
  const role = getContentRole(layer)
  let size = Math.max(8, Number(layer.fontSize) || 32)
  const width = Math.max(20, Number(layer.width) - 4)
  let measured = measureTextBlock(layer.text || '', width, textStyle(layer, { fontSize: size }), {
    balance: role === 'title',
    allowWordBreaking: false,
  })
  if (measured.maxLineWidth > width + 4 && settings.customizeTypography) {
    const fitted = fitTextToBox(
      layer.text || '',
      { width: layer.width, height: CANVAS.height },
      { ...textStyle(layer), textAlign: layer.textAlign },
      {
        maxSize: size,
        minSize: Math.max(MIN_BODY_SIZE, Math.round(size * 0.55)),
        step: 2,
        balance: role === 'title',
      },
    )
    size = Math.round(fitted.fontSize)
    measured = {
      ...fitted,
      lines: fitted.lines,
    }
  }
  return {
    fontSize: size,
    lines: measured.lines,
    height: Math.ceil(measured.height) + 10,
    maxLineWidth: measured.maxLineWidth,
  }
}

function repairStack(design, settings, assets) {
  const stack = design.layers
    .filter(isStackable)
    .sort((a, b) => a.y - b.y)
  if (stack.length < 2) return null
  for (let index = 0; index < stack.length - 1; index += 1) {
    if (!sharesColumn(stack[index], stack[index + 1])) return null
  }

  const hero = stack.find((layer) => layer.role === LAYER_ROLES.ILLUSTRATION)
  const textLayers = stack.filter((layer) => layer.type === 'text')
  if (!textLayers.length) return null

  const top = Math.max(SAFE.top, Math.min(...stack.map((layer) => layer.y)))
  const bottom = contentBottomFor(design) - STACK_GAP
  let available = Math.max(200, bottom - top)
  const measuredText = new Map(textLayers.map((layer) => [layer.id, naturalText(layer, settings)]))
  let heroHeight = hero ? Math.max(MIN_HERO_HEIGHT, Number(hero.height) || 0) : 0
  const measureTotal = () => {
    const textTotal = [...measuredText.values()].reduce((sum, item) => sum + item.height, 0)
    return textTotal + (hero ? heroHeight : 0) + STACK_GAP * (stack.length - 1)
  }

  let total = measureTotal()
  if (total > available && hero) {
    const overlap = total - available
    heroHeight = Math.max(MIN_HERO_HEIGHT, heroHeight - overlap)
    total = measureTotal()
  }
  if (total > available && settings.customizeTypography) {
    // Reduce typographic size in bounded steps before accepting overflow.
    let scale = 0.92
    while (scale >= 0.55 && total > available) {
      textLayers.forEach((layer) => {
        const item = measuredText.get(layer.id)
        const style = textStyle(layer, { fontSize: Math.max(MIN_BODY_SIZE, Math.round(item.fontSize * scale)) })
        const measured = measureTextBlock(layer.text || '', Math.max(20, layer.width - 4), style, {
          balance: getContentRole(layer) === 'title',
          allowWordBreaking: false,
        })
        if (measured.maxLineWidth <= Math.max(20, layer.width - 4) + 4) {
          measuredText.set(layer.id, {
            fontSize: Math.round(style.fontSize),
            lines: measured.lines,
            height: Math.ceil(measured.height) + 10,
            maxLineWidth: measured.maxLineWidth,
          })
        }
      })
      total = measureTotal()
      scale -= 0.08
    }
  }

  let cursor = top
  const patches = {}
  stack.forEach((layer, index) => {
    if (layer.role === LAYER_ROLES.ILLUSTRATION) {
      const aspect = clamp(Number(layer.width) / Math.max(1, Number(layer.height) || 1), 0.55, 1.9)
      const width = Math.round(Math.min(Number(layer.width), heroHeight * aspect))
      const height = Math.round(width / aspect)
      const center = Number(layer.x) + Number(layer.width) / 2
      patches[layer.id] = {
        x: Math.round(clamp(center - width / 2, SAFE.left, SAFE.right - width)),
        y: Math.round(cursor),
        width,
        height,
      }
      cursor += height
    } else {
      const item = measuredText.get(layer.id)
      if (!item) return
      patches[layer.id] = {
        y: Math.round(cursor),
        height: item.height,
        autoFit: true,
      }
      // Typography automation owns font properties and the engine's explicit
      // line breaks. Without that permission only composition geometry moves.
      if (settings.customizeTypography) {
        patches[layer.id].fontSize = item.fontSize
        patches[layer.id].displayLines = [...item.lines]
      }
      cursor += item.height
    }
    if (index < stack.length - 1) cursor += STACK_GAP
  })

  return { patches, height: total, available, assets }
}

function applyPatches(design, patches) {
  if (!patches || !Object.keys(patches).length) return design
  return {
    ...design,
    layers: design.layers.map((layer) => (patches[layer.id] ? { ...layer, ...patches[layer.id] } : layer)),
  }
}

function issueSignature(analysis) {
  return analysis.hardIssues
    .filter((issue) => issue.editable)
    .map((issue) => `${issue.code}:${[...(issue.layerIds || [])].sort().join('::')}`)
    .sort()
    .join('|')
}

/**
 * Attempt bounded repairs until no editable hard issue remains or the result
 * stops improving. The caller still validates the returned document; if hard
 * failures remain it can keep the previous known-good design.
 */
export function repairLayout({
  design,
  settings = {},
  assets = [],
  canvas = CANVAS,
  maxPasses = 6,
  warnings = [],
} = {}) {
  if (!design || !Array.isArray(design.layers)) {
    return { design, repaired: false, attempts: 0, analysis: null, warnings }
  }

  let working = cloneDesign(design)
  let analysis = analyzeLayout({ design: working, assets, canvas })
  const originalAnalysis = analysis
  if (!hardCount(analysis)) {
    if (analysis.hardIssues.length) {
      warnings.push(
        'Measured layout issues remain on locked, manual or protected layers; automatic repair did not modify them.',
      )
    }
    return { design, repaired: false, attempts: 0, analysis, warnings }
  }

  let attempts = 0
  let previousSignature = issueSignature(analysis)
  for (let pass = 0; pass < maxPasses; pass += 1) {
    attempts += 1
    let changed = false

    // Pass 1: repair individual overflow regions using the current box.
    working.layers.forEach((layer) => {
      if (layer.type !== 'text') return
      const patch = fitTextLayer(layer, settings)
      if (patch) {
        working = patchLayerById(working, layer.id, patch)
        changed = true
      }
    })

    if (changed) {
      analysis = analyzeLayout({ design: working, assets, canvas })
      if (!hardCount(analysis)) break
    }

    // Pass 2: reflow a single-column foreground stack, shrinking the hero or
    // typography only as far as the measured content requires.
    const stack = repairStack(working, settings, assets)
    if (stack) {
      working = applyPatches(working, stack.patches)
      changed = true
      analysis = analyzeLayout({ design: working, assets, canvas })
      if (!hardCount(analysis)) break
    }

    if (!changed) break
    const signature = issueSignature(analysis)
    if (signature === previousSignature) break
    previousSignature = signature
  }

  const originalHard = hardCount(originalAnalysis)
  const repairedHard = hardCount(analysis)
  if (repairedHard >= originalHard) {
    warnings.push('Automatic layout repair did not improve the measured layout; the previous document was kept.')
    return {
      design,
      repaired: false,
      attempts,
      analysis: originalAnalysis,
      warnings,
    }
  }

  if (repairedHard > 0) {
    warnings.push(
      `Automatic layout repair resolved ${originalHard - repairedHard} of ${originalHard} issue${originalHard === 1 ? '' : 's'}; ${repairedHard} measured issue${repairedHard === 1 ? '' : 's'} remain.`,
    )
  } else {
    warnings.push(`Automatic layout repair adjusted ${attempts} measured layout issue${attempts === 1 ? '' : 's'} locally.`)
  }
  if (analysis.hardIssues.some((issue) => !issue.editable)) {
    warnings.push(
      'Some measured layout issues could not be repaired because they affect locked, manual or protected layers; those layers were left unchanged.',
    )
  }

  return {
    design: working,
    repaired: true,
    attempts,
    analysis,
    warnings,
  }
}

export { fitTextLayer, repairStack, MIN_BODY_SIZE, MIN_HERO_HEIGHT }
