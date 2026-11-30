import { getContentRole } from '../data/contentRoles'
import { LAYER_ROLES } from '../data/defaultLayers'
import { palettes } from '../data/templates'
import { ALLOWED_FONT_FAMILIES, DEFAULT_AUTOMATION_SETTINGS } from '../data/aiDesignMetadata'
import { deepClone, instantiateTemplateDocumentWithIdMap } from './templateUtils'
import { measureTextFit } from './textFitting'

const HEX_COLOR = /^#[0-9a-f]{6}$/i
const PROTECTED_ROLES = new Set(['brand', 'logo'])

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

export function applyAiDesignPlan({ design, plan, settings, templates = [], assets = [] }) {
  const options = { ...DEFAULT_AUTOMATION_SETTINGS, ...(settings || {}) }
  const safePlan = plan || {}
  const warnings = []
  const usedAssets = []
  const summary = {
    templateName: null,
    paletteLabel: null,
    assetNames: [],
    contentApplied: false,
    typographyApplied: false,
    reasoning: typeof safePlan.reasoningSummary === 'string' ? safePlan.reasoningSummary : '',
  }

  let next = deepClone(design)
  const idMap = new Map()

  if (options.selectTemplate && safePlan.templateId) {
    const template = templates.find((item) => item.id === safePlan.templateId)
    if (template?.document) {
      const instantiated = instantiateTemplateDocumentWithIdMap(template.document)
      next = instantiated.document
      idMap.clear()
      instantiated.idMap.forEach((value, key) => idMap.set(key, value))
      summary.templateName = template.name || template.id
    } else {
      warnings.push('The chosen template is no longer available, so the current design was kept.')
    }
  }

  if (options.generateContent) {
    const content = safePlan.content
    if (content) {
      const values = {
        topic: content.topic,
        category: content.category,
        title: content.title,
        description: content.description,
      }
      next = {
        ...next,
        ...(values.topic ? { topic: values.topic } : {}),
        ...(values.category ? { category: values.category } : {}),
        ...(values.title ? { title: values.title } : {}),
        ...(values.description ? { description: values.description } : {}),
      }
      next.layers = (next.layers || []).map((layer) => {
        if (layer.type !== 'text' || isProtectedLayer(layer)) return layer
        const role = getContentRole(layer)
        const value = role && role !== 'static' ? values[role] : null
        return value ? { ...layer, text: value } : layer
      })
      summary.contentApplied = true
    } else {
      warnings.push('No usable generated content was returned, so the current text was kept.')
    }
  }

  if (options.selectAssets && Array.isArray(safePlan.assetAssignments)) {
    const assetById = new Map(assets.map((asset) => [asset.id, asset]))
    const assignments = new Map()
    safePlan.assetAssignments.forEach((assignment) => {
      if (!assignment?.layerId || !assignment.assetId) return
      assignments.set(idMap.get(assignment.layerId) || assignment.layerId, assignment.assetId)
    })

    next.layers = (next.layers || []).map((layer) => {
      const assetId = assignments.get(layer.id)
      if (!assetId || !isAiReplaceableLayer(layer)) return layer

      const asset = assetById.get(assetId)
      if (!asset?.src || /^blob:/i.test(asset.src)) {
        warnings.push(`${layer.name || 'Asset layer'} could not be updated from local storage.`)
        return layer
      }

      const updated = { ...layer, src: asset.src, assetId: asset.id }
      if (layer.type === 'svg') {
        updated.type = 'image'
        updated.preserveAspectRatio = layer.preserveAspectRatio || 'xMidYMid meet'
      }
      usedAssets.push(asset)
      summary.assetNames.push(asset.name || asset.id)
      return updated
    })
  }

  if (options.selectPalette && safePlan.paletteId && palettes[safePlan.paletteId]) {
    const palette = palettes[safePlan.paletteId]
    next.palette = safePlan.paletteId
    next.layers = (next.layers || []).map((layer) => {
      if (isProtectedLayer(layer)) return layer
      const colorRole = effectiveColorRole(layer)
      if (!colorRole) return layer
      return applyColorRole(layer, colorRole, palette)
    })
    summary.paletteLabel = palette.label
  }

  if (options.customizeTypography && safePlan.typography) {
    const typography = safePlan.typography
    const fontFamily = ALLOWED_FONT_FAMILIES.includes(typography.fontFamily)
      ? typography.fontFamily
      : null
    const fontWeight = clamp(typography.fontWeight, 400, 800)
    const titleFontSize = clamp(typography.titleFontSize, 48, 180)
    const descriptionFontSize = clamp(typography.descriptionFontSize, 24, 80)

    next.layers = (next.layers || []).map((layer) => {
      if (layer.type !== 'text' || isProtectedLayer(layer)) return layer
      const role = getContentRole(layer)
      if (!role || role === 'static') return layer

      const patch = {}
      if (fontFamily) patch.fontFamily = fontFamily
      if (fontWeight) patch.fontWeight = fontWeight
      if (role === 'title' && titleFontSize) patch.fontSize = titleFontSize
      if (role === 'description' && descriptionFontSize) patch.fontSize = descriptionFontSize
      return Object.keys(patch).length ? { ...layer, ...patch } : layer
    })
    summary.typographyApplied = true
  }

  const textLayers = (next.layers || []).filter(
    (layer) => layer.type === 'text' && getContentRole(layer) !== 'static' && !isProtectedLayer(layer),
  )
  const assetSlots = (next.layers || []).filter((layer) => isAiReplaceableLayer(layer))

  textLayers.forEach((layer) => {
    if (!measureTextFit(layer).fits) {
      warnings.push(`${layer.name || 'Text'} may not fit its box. Try shorter content.`)
    }
    assetSlots.forEach((slot) => {
      if (overlapRatio(layer, slot) > 0.15) {
        warnings.push(`${layer.name || 'Text'} overlaps ${slot.name || 'an asset slot'}. Try shorter content.`)
      }
    })
  })

  summary.assetNames = [...new Set(summary.assetNames)]

  return {
    design: next,
    assetsToAdd: usedAssets,
    warnings: [...new Set(warnings)],
    summary,
  }
}
