import { getContentRole } from '../data/contentRoles'
import { LAYER_ROLES } from '../data/defaultLayers'
import { palettes } from '../data/templates'
import { ALLOWED_FONT_FAMILIES, DEFAULT_AUTOMATION_SETTINGS } from '../data/aiDesignMetadata'
import { deepClone, instantiateTemplateDocumentWithIdMap } from './templateUtils'
import { measureTextFit } from './textFitting'

const HEX_COLOR = /^#[0-9a-f]{6}$/i
const PROTECTED_ROLES = new Set(['brand', 'logo'])
const SUPPORTED_FONT_WEIGHTS = new Set([400, 500, 600, 700, 800])
const TYPOGRAPHY_PROPERTIES = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
]

function clamp(value, min, max) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.min(max, Math.max(min, Math.round(number)))
}

export function isProtectedLayer(layer) {
  return Boolean(layer?.locked || layer?.aiProtected || PROTECTED_ROLES.has(layer?.role))
}

export function isAiReplaceableLayer(layer) {
  return (
    layer?.aiReplaceable === true &&
    (layer.type === 'image' || layer.type === 'svg') &&
    !isProtectedLayer(layer)
  )
}

function isDynamicTextLayer(layer) {
  if (!layer || layer.type !== 'text' || isProtectedLayer(layer)) return false
  const role = getContentRole(layer)
  return Boolean(role && role !== 'static')
}

function isValidDocument(document) {
  return Boolean(document && Array.isArray(document.layers) && document.layers.length > 0)
}

function isUsableAsset(asset) {
  return Boolean(
    asset && typeof asset.src === 'string' && asset.src && !/^blob:/i.test(asset.src),
  )
}

function legacyColorRole(layer) {
  if (layer.type === 'text' && getContentRole(layer) === 'static') return null
  switch (layer.role) {
    case LAYER_ROLES.BACKGROUND:
      return 'background'
    case LAYER_ROLES.DECORATIVE:
      return 'secondary'
    case LAYER_ROLES.ILLUSTRATION:
      return 'accent'
    case LAYER_ROLES.FOOTER_LINE:
    case LAYER_ROLES.FOOTER:
    case LAYER_ROLES.CATEGORY:
    case LAYER_ROLES.TOPIC:
    case LAYER_ROLES.HEADING:
    case LAYER_ROLES.DESCRIPTION:
      return 'text'
    default:
      return null
  }
}

function effectiveColorRole(layer) {
  if (layer.type === 'text' && getContentRole(layer) === 'static') return null
  if (['background', 'primary', 'secondary', 'accent', 'text'].includes(layer.colorRole)) {
    return layer.colorRole
  }
  return legacyColorRole(layer)
}

function paletteColor(palette, colorRole) {
  const colors = {
    background: palette.background,
    primary: palette.artwork,
    secondary: palette.shape,
    accent: palette.artwork,
    text: palette.text,
  }
  const value = colors[colorRole]
  return HEX_COLOR.test(value || '') ? value : null
}

function applyColorRole(layer, colorRole, palette) {
  const color = paletteColor(palette, colorRole)
  if (!color) return layer

  if (layer.type === 'text') return { ...layer, color }
  if (layer.type === 'svg') {
    const secondary = paletteColor(palette, 'secondary') || color
    const background = paletteColor(palette, 'background') || color
    return { ...layer, fill: color, secondary, background }
  }
  if (layer.type === 'background' || layer.type === 'shape') return { ...layer, fill: color }
  return layer
}

function isPaletteEditable(layer) {
  // The background is locked for direct manipulation, but it is the primary
  // palette target. Other locked/protected layers keep their colors.
  if (layer?.role === LAYER_ROLES.BACKGROUND && layer?.type === 'background') return true
  return !isProtectedLayer(layer)
}

function applyPaletteToLayers(layers, palette) {
  return layers.map((layer) => {
    if (!isPaletteEditable(layer)) return layer
    const colorRole = effectiveColorRole(layer)
    if (!colorRole) return layer
    return applyColorRole(layer, colorRole, palette)
  })
}

function overlapRatio(a, b) {
  if (![a.width, a.height, b.width, b.height].every((value) => Number.isFinite(value) && value > 0)) {
    return 0
  }
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return 0

  const area = (right - left) * (bottom - top)
  const smaller = Math.min(a.width * a.height, b.width * b.height)
  return smaller > 0 ? area / smaller : 0
}

function clearStaleSvgProperties(layer) {
  const next = { ...layer }
  delete next.artType
  delete next.artScale
  delete next.secondary
  delete next.background
  return next
}

function illustrationDescriptor(layer) {
  if (!layer || isProtectedLayer(layer)) return null
  if (layer.type === 'image' && isUsableAsset(layer)) {
    return { type: 'image', src: layer.src, assetId: layer.assetId || null }
  }
  if (layer.type === 'svg' && typeof layer.artType === 'string' && layer.artType) {
    return {
      type: 'svg',
      artType: layer.artType,
      fill: layer.fill,
      secondary: layer.secondary,
      background: layer.background,
      artScale: layer.artScale,
    }
  }
  return null
}

function applyIllustrationDescriptor(slot, descriptor) {
  if (descriptor.type === 'image') {
    return {
      ...clearStaleSvgProperties(slot),
      type: 'image',
      src: descriptor.src,
      assetId: descriptor.assetId,
      preserveAspectRatio: slot.preserveAspectRatio || 'xMidYMid meet',
    }
  }

  const next = clearStaleSvgProperties(slot)
  delete next.src
  delete next.assetId
  delete next.preserveAspectRatio
  return {
    ...next,
    type: 'svg',
    artType: descriptor.artType,
    fill: descriptor.fill || next.fill,
    secondary: descriptor.secondary || next.secondary,
    background: descriptor.background || next.background,
    ...(Number.isFinite(descriptor.artScale) ? { artScale: descriptor.artScale } : {}),
  }
}

function preserveIllustration(next, base, skip) {
  const layers = Array.isArray(next.layers) ? next.layers : []
  const baseLayers = Array.isArray(base?.layers) ? base.layers : []
  const source = baseLayers.find(
    (layer) =>
      layer?.role === LAYER_ROLES.ILLUSTRATION &&
      (layer.type === 'svg' || layer.type === 'image'),
  )
  const descriptor = illustrationDescriptor(source)
  const targets = layers.filter(
    (layer) =>
      layer?.role === LAYER_ROLES.ILLUSTRATION &&
      (layer.type === 'svg' || layer.type === 'image') &&
      !isProtectedLayer(layer),
  )

  if (!descriptor || !targets.length) {
    if (source && !targets.length) {
      skip('The selected template has no editable illustration slot, so the existing asset was kept aside.')
    }
    return next
  }

  const targetId = targets[0].id
  const preserved = {
    ...next,
    layers: layers.map((layer) =>
      layer.id === targetId ? applyIllustrationDescriptor(layer, descriptor) : layer,
    ),
  }

  if (descriptor.type === 'image') {
    preserved.assetId = descriptor.assetId
    preserved.assetSrc = descriptor.src
  } else {
    preserved.illustration = descriptor.artType
    preserved.assetId = null
    preserved.assetSrc = null
  }
  return preserved
}

function preservePalette(next, base, skip) {
  const layers = Array.isArray(next.layers) ? next.layers : []
  const paletteId = typeof base?.palette === 'string' && palettes[base.palette] ? base.palette : null
  if (paletteId) {
    return {
      ...next,
      palette: paletteId,
      layers: applyPaletteToLayers(layers, palettes[paletteId]),
    }
  }

  const baseByRole = new Map()
  ;(Array.isArray(base?.layers) ? base.layers : []).forEach((layer) => {
    if (layer?.role && !baseByRole.has(layer.role)) baseByRole.set(layer.role, layer)
  })

  let preservedCount = 0
  const preservedLayers = layers.map((layer) => {
    const source = baseByRole.get(layer?.role)
    if (!source) return layer

    if (layer.type === 'text' && HEX_COLOR.test(source.color || '')) {
      preservedCount += 1
      return { ...layer, color: source.color }
    }
    if ((layer.type === 'background' || layer.type === 'shape') && HEX_COLOR.test(source.fill || '')) {
      preservedCount += 1
      return { ...layer, fill: source.fill }
    }
    if (layer.type === 'svg') {
      const patch = {}
      if (HEX_COLOR.test(source.fill || '')) patch.fill = source.fill
      if (HEX_COLOR.test(source.secondary || '')) patch.secondary = source.secondary
      if (HEX_COLOR.test(source.background || '')) patch.background = source.background
      if (Object.keys(patch).length) {
        preservedCount += 1
        return { ...layer, ...patch }
      }
    }
    return layer
  })

  if (!preservedCount) {
    skip('The existing palette could not be mapped to the selected template, so its colors were kept where possible.')
  }
  return { ...next, palette: base?.palette || next.palette, layers: preservedLayers }
}

function preserveTypography(next, base, skip) {
  const layers = Array.isArray(next.layers) ? next.layers : []
  const baseByContentRole = new Map()
  ;(Array.isArray(base?.layers) ? base.layers : [])
    .filter(isDynamicTextLayer)
    .forEach((layer) => {
      const role = getContentRole(layer)
      if (role && !baseByContentRole.has(role)) baseByContentRole.set(role, layer)
    })

  const missingRoles = new Set()
  const preservedLayers = layers.map((layer) => {
    if (!isDynamicTextLayer(layer)) return layer
    const role = getContentRole(layer)
    const source = baseByContentRole.get(role)
    if (!source) {
      missingRoles.add(role)
      return layer
    }
    const patch = {}
    TYPOGRAPHY_PROPERTIES.forEach((key) => {
      if (source[key] !== undefined) patch[key] = source[key]
    })
    return Object.keys(patch).length ? { ...layer, ...patch } : layer
  })

  if (missingRoles.size) {
    skip(
      `Typography could not be preserved for ${[...missingRoles].join(', ')}; ` +
        'the selected template has no matching text role.',
    )
  }
  return { ...next, layers: preservedLayers }
}

export function applyAiDesignPlan({ design, plan, settings, templates = [], assets = [] }) {
  const options = { ...DEFAULT_AUTOMATION_SETTINGS, ...(settings || {}) }
  const safePlan = plan && typeof plan === 'object' ? plan : {}
  const warnings = []
  const usedAssets = new Map()
  const summary = {
    templateName: null,
    templateId: null,
    paletteLabel: null,
    paletteId: null,
    assetNames: [],
    assetIds: [],
    contentApplied: false,
    typographyApplied: false,
    skipped: [],
    reasoning: typeof safePlan.reasoningSummary === 'string' ? safePlan.reasoningSummary : '',
  }
  const skip = (message) => {
    warnings.push(message)
    summary.skipped.push(message)
  }

  let next = deepClone(design) || {}
  const idMap = new Map()
  let templateApplied = false

  if (options.selectTemplate) {
    const template = templates.find(
      (item) =>
        item?.id === safePlan.templateId &&
        item.aiEnabled !== false &&
        isValidDocument(item.document),
    )
    if (template) {
      const instantiated = instantiateTemplateDocumentWithIdMap(template.document)
      next = instantiated.document
      instantiated.idMap.forEach((value, key) => idMap.set(key, value))
      next.templateId = template.id
      summary.templateName = template.name || template.id
      summary.templateId = template.id
      templateApplied = true
    } else {
      skip('The chosen template is unavailable or incomplete, so the current design was kept.')
    }
  }

  // A template replaces the whole document. Preserve properties whose
  // automation checkbox is off before any enabled operation runs.
  if (templateApplied) {
    if (!options.selectAssets) next = preserveIllustration(next, design || {}, skip)
    if (!options.selectPalette) next = preservePalette(next, design || {}, skip)
    if (!options.customizeTypography) next = preserveTypography(next, design || {}, skip)
  }

  if (options.generateContent) {
    const content = safePlan.content
    if (content && typeof content === 'object') {
      const values = {
        topic: content.topic,
        category: content.category,
        title: content.title,
        description: content.description,
      }
      let contentChanges = 0
      Object.entries(values).forEach(([key, value]) => {
        if (typeof value === 'string' && value && next[key] !== value) {
          next[key] = value
          contentChanges += 1
        }
      })
      next.layers = (Array.isArray(next.layers) ? next.layers : []).map((layer) => {
        if (!isDynamicTextLayer(layer)) return layer
        const value = values[getContentRole(layer)]
        if (typeof value !== 'string' || !value || layer.text === value) return layer
        contentChanges += 1
        return { ...layer, text: value }
      })
      if (contentChanges) summary.contentApplied = true
      else skip('No usable generated content was returned, so the current text was kept.')
    } else {
      skip('No usable generated content was returned, so the current text was kept.')
    }
  }

  if (options.selectAssets) {
    const layers = Array.isArray(next.layers) ? next.layers : []
    const replaceableSlots = layers.filter(isAiReplaceableLayer)
    const assetById = new Map(
      (Array.isArray(assets) ? assets : [])
        .filter((asset) => asset && typeof asset.id === 'string')
        .map((asset) => [asset.id, asset]),
    )
    const assignments = new Map()
    const requestedAssignments = []

    ;(Array.isArray(safePlan.assetAssignments) ? safePlan.assetAssignments : []).forEach(
      (assignment) => {
        if (!assignment?.layerId || !assignment?.assetId) return
        const resolvedLayerId = idMap.get(assignment.layerId) || assignment.layerId
        assignments.set(resolvedLayerId, assignment.assetId)
        requestedAssignments.push({ layerId: resolvedLayerId, assetId: assignment.assetId })
      },
    )

    if (!replaceableSlots.length) {
      skip('No AI-replaceable illustration slot is available, so the current illustration was kept.')
    }
    if (!assetById.size) {
      skip('No usable assets are available, so the current illustration was kept.')
    }
    if (!assignments.size && replaceableSlots.length && assetById.size) {
      skip('Gemini did not return a valid asset assignment, so the current illustration was kept.')
    }

    const matchedLayers = new Set()
    next = {
      ...next,
      layers: layers.map((layer) => {
        const assetId = assignments.get(layer.id)
        if (!assetId) return layer
        matchedLayers.add(layer.id)

        if (!isAiReplaceableLayer(layer)) {
          skip(`Skipped asset for ${layer.name || 'layer'}: it is not an editable AI illustration slot.`)
          return layer
        }
        const asset = assetById.get(assetId)
        if (!asset) {
          skip(`Skipped asset ${assetId}: it is no longer in the asset library.`)
          return layer
        }
        if (!isUsableAsset(asset)) {
          skip(`Skipped asset ${asset.name || asset.id}: its image data is unavailable locally.`)
          return layer
        }

        const appliedAsset = {
          ...clearStaleSvgProperties(layer),
          type: 'image',
          src: asset.src,
          assetId: asset.id,
          preserveAspectRatio: layer.preserveAspectRatio || 'xMidYMid meet',
        }
        usedAssets.set(asset.id, asset)
        summary.assetNames.push(asset.name || asset.id)
        summary.assetIds.push(asset.id)
        return appliedAsset
      }),
    }

    requestedAssignments.forEach((assignment) => {
      if (!matchedLayers.has(assignment.layerId)) {
        skip(
          `Skipped asset ${assignment.assetId}: target layer ${assignment.layerId} was not found in the applied document.`,
        )
      }
    })

    if (usedAssets.size) {
      const [firstAsset] = [...usedAssets.values()]
      next.assetId = firstAsset.id
      next.assetSrc = firstAsset.src
      next.illustration = 'asset'
    }
  }

  if (options.selectPalette) {
    const palette =
      typeof safePlan.paletteId === 'string' && palettes[safePlan.paletteId]
        ? palettes[safePlan.paletteId]
        : null
    if (palette) {
      next = {
        ...next,
        palette: safePlan.paletteId,
        layers: applyPaletteToLayers(Array.isArray(next.layers) ? next.layers : [], palette),
      }
      summary.paletteLabel = palette.label
      summary.paletteId = safePlan.paletteId
    } else {
      skip('Gemini did not select a valid available palette, so the current palette was kept.')
    }
  }

  if (options.customizeTypography) {
    const typography = safePlan.typography && typeof safePlan.typography === 'object' ? safePlan.typography : null
    if (typography) {
      const fontFamily = ALLOWED_FONT_FAMILIES.includes(typography.fontFamily)
        ? typography.fontFamily
        : null
      const fontWeight = SUPPORTED_FONT_WEIGHTS.has(Number(typography.fontWeight))
        ? Number(typography.fontWeight)
        : null
      const titleFontSize = clamp(typography.titleFontSize, 48, 180)
      const descriptionFontSize = clamp(typography.descriptionFontSize, 24, 80)

      let typographyChanges = 0
      next.layers = (Array.isArray(next.layers) ? next.layers : []).map((layer) => {
        if (!isDynamicTextLayer(layer)) return layer
        const role = getContentRole(layer)
        const patch = {}
        if (fontFamily) patch.fontFamily = fontFamily
        if (fontWeight) patch.fontWeight = fontWeight
        if (role === 'title' && titleFontSize) patch.fontSize = titleFontSize
        if (role === 'description' && descriptionFontSize) patch.fontSize = descriptionFontSize
        if (!Object.keys(patch).length) return layer
        typographyChanges += 1
        return { ...layer, ...patch }
      })

      if (typographyChanges) summary.typographyApplied = true
      else skip('No eligible text layers were available for typography customization.')
    } else {
      skip('Gemini did not return usable typography, so the current typography was kept.')
    }
  }

  const layers = Array.isArray(next.layers) ? next.layers : []
  const textLayers = layers.filter(isDynamicTextLayer)
  const assetSlots = layers.filter(isAiReplaceableLayer)

  textLayers.forEach((layer) => {
    if (!measureTextFit(layer).fits) {
      skip(`${layer.name || 'Text'} may not fit its box. Try shorter content.`)
    }
    assetSlots.forEach((slot) => {
      if (overlapRatio(layer, slot) > 0.15) {
        skip(`${layer.name || 'Text'} overlaps ${slot.name || 'an asset slot'}. Try shorter content.`)
      }
    })
  })

  summary.assetNames = [...new Set(summary.assetNames)]
  summary.assetIds = [...new Set(summary.assetIds)]
  summary.skipped = [...new Set(summary.skipped)]

  return {
    design: next,
    assetsToAdd: [...usedAssets.values()],
    warnings: [...new Set(warnings)],
    summary,
  }
}
