import { getContentRole } from '../data/contentRoles.js'
import { LAYER_ROLES } from '../data/defaultLayers.js'
import { palettes } from '../data/templates.js'
import { ALLOWED_FONT_FAMILIES, DEFAULT_AUTOMATION_SETTINGS } from '../data/aiDesignMetadata.js'
import { deepClone, instantiateTemplateDocumentWithIdMap } from './templateUtils.js'
import { measureTextFit } from './textFitting.js'
import {
  mapPaletteHintToId,
  matchesAssetSubject,
  resolveTopic,
} from '../../shared/creativePrompt.js'
import {
  ALIGNMENT_VALUES,
  COMPOSITION_VALUES,
  EMPHASIS_VALUES,
} from '../../shared/designKnowledge.js'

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

function enumValue(value, allowed, fallback = 'unspecified') {
  return allowed.includes(value) ? value : fallback
}

function isLargeEmphasis(value) {
  return value === 'large' || value === 'dominant'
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

function usableAppliedText(value, max) {
  if (typeof value !== 'string') return ''
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned || /^(?:large|small|big|dominant|bold)\b/i.test(cleaned)) return ''
  if (/<[^>]*>|https?:\/\/|[A-Za-z]:[\\/]|\.\.?\//i.test(cleaned)) return ''
  return cleaned.slice(0, max)
}

function planBrief(plan) {
  if (plan?.creativeBrief && typeof plan.creativeBrief === 'object') return plan.creativeBrief
  // Defensive fallback for older backend responses that omitted creativeBrief.
  // The generated content already contains the interpreted topic, so the
  // Design Decisions panel must not report "Not provided" in that case.
  const topic = plan?.content?.topic
  return typeof topic === 'string' && topic.trim() ? { topic: topic.trim() } : null
}

function briefEmphasis(brief) {
  const requirements = brief?.requirements || {}
  const inferred = enumValue(
    requirements.inferred?.headlineEmphasis,
    EMPHASIS_VALUES,
    'unspecified',
  )
  const explicit = enumValue(
    requirements.explicit?.headlineEmphasis,
    EMPHASIS_VALUES,
    'unspecified',
  )
  return inferred !== 'unspecified' ? inferred : explicit
}

function illustrationEmphasis(brief) {
  const requirements = brief?.requirements || {}
  const inferred = enumValue(
    requirements.inferred?.illustrationEmphasis,
    EMPHASIS_VALUES,
    'unspecified',
  )
  const explicit = enumValue(
    requirements.explicit?.illustrationEmphasis,
    EMPHASIS_VALUES,
    'unspecified',
  )
  return inferred !== 'unspecified' ? inferred : explicit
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
  // palette target. Protected and explicitly user-created layers keep their colors.
  if (layer?.role === LAYER_ROLES.BACKGROUND && layer?.type === 'background') return true
  if (layer?.userCreated === true) return false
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

function preserveContent(next, base, skip) {
  const layers = Array.isArray(next.layers) ? next.layers : []
  const values = {}
  ;['topic', 'category', 'title', 'description'].forEach((key) => {
    if (typeof base?.[key] === 'string' && base[key]) values[key] = base[key]
  })
  const baseByRole = new Map()
  ;(Array.isArray(base?.layers) ? base.layers : [])
    .filter(isDynamicTextLayer)
    .forEach((layer) => {
      const role = getContentRole(layer)
      if (role && !baseByRole.has(role)) baseByRole.set(role, layer)
    })

  let preservedCount = 0
  const preservedLayers = layers.map((layer) => {
    if (!isDynamicTextLayer(layer)) return layer
    const source = baseByRole.get(getContentRole(layer))
    if (!source || typeof source.text !== 'string') return layer
    preservedCount += 1
    return { ...layer, text: source.text }
  })

  if (!preservedCount && !Object.keys(values).length) {
    skip('No current content was available to preserve when the template changed.')
  }
  return { ...next, ...values, layers: preservedLayers }
}

function preserveProtectedLayers(next, base, skip) {
  const baseLayers = Array.isArray(base?.layers) ? base.layers : []
  const protectedLayers = baseLayers.filter(
    (layer) =>
      isProtectedLayer(layer) &&
      layer?.type !== 'background' &&
      layer?.role !== LAYER_ROLES.BACKGROUND,
  )
  if (!protectedLayers.length) return next

  const layers = Array.isArray(next.layers) ? [...next.layers] : []
  const existingIds = new Set(layers.map((layer) => layer.id))
  const additions = []
  baseLayers.forEach((layer, index) => {
    if (!protectedLayers.includes(layer) || existingIds.has(layer.id)) return
    additions.push({ layer, index })
  })
  additions.sort((a, b) => a.index - b.index).forEach(({ layer, index }) => {
    layers.splice(Math.min(index, layers.length), 0, deepClone(layer))
    skip(`Protected layer "${layer.name || layer.id}" was preserved outside the selected template.`)
  })
  return { ...next, layers }
}

export function buildDesignDecisions(summary = {}, plan = {}, prompt = '') {
  const brief = planBrief(plan)
  const interpretedTopic =
    resolveTopic(
      prompt,
      summary.interpretedTopic,
      brief?.topic,
      plan?.content?.topic,
      summary.appliedTopic,
    ) || 'Not provided'
  const composition = enumValue(summary.composition || brief?.composition, COMPOSITION_VALUES, null)
  const direction =
    summary.creativeDirection ||
    [brief?.mood, brief?.visualConcept].filter(Boolean).join(' · ') ||
    brief?.designRationale ||
    null
  return [
    { label: 'Interpreted topic', value: interpretedTopic },
    {
      label: 'Topic layer',
      value: summary.contentApplied ? summary.appliedTopic || 'Generated' : 'Unchanged',
    },
    { label: 'Creative direction', value: direction ? `${direction} (interpreted)` : 'Not provided' },
    { label: 'Template', value: summary.templateName || 'Unchanged' },
    { label: 'Palette', value: summary.paletteLabel || 'Unchanged' },
    {
      label: 'Asset',
      value: summary.assetNames?.length ? summary.assetNames.join(', ') : 'Unchanged',
    },
    {
      label: 'Typography',
      value: summary.typographyApplied
        ? `${summary.typographyDecision || 'Customized'} (applied)`
        : 'Unchanged',
    },
    {
      label: 'Composition',
      value: composition ? `${composition} (recommended only)` : 'Not provided',
    },
    {
      label: 'Applied composition',
      value: summary.appliedComposition
        ? `${summary.composition || summary.appliedComposition} (applied)`
        : 'Not applied',
    },
    { label: 'Adaptive layout', value: summary.adaptiveApplied ? 'Applied locally' : 'Not applied' },
    {
      label: 'Composition strategy',
      value: summary.appliedComposition
        ? `${summary.compositionId || summary.appliedComposition} (applied)`
        : 'Not applied',
    },
    { label: 'Primary focal point', value: summary.focalPoint || 'Not provided' },
    { label: 'Hero asset', value: summary.heroAsset || 'Unchanged' },
    {
      label: 'Typography strategy',
      value: summary.typographyStrategy || 'Preserved',
    },
    {
      label: 'Procedural graphics',
      value: summary.proceduralGraphics?.length ? summary.proceduralGraphics.join(', ') : 'None added',
    },
    {
      label: 'Applied palette',
      value: summary.paletteId ? `${summary.paletteLabel || summary.paletteId} (applied)` : 'Unchanged',
    },
    {
      label: 'Auto decorations',
      value: summary.decorations?.length ? summary.decorations.join(', ') : 'None added',
    },
    {
      label: 'Validation warnings',
      value: summary.validationWarnings?.length
        ? `${summary.validationWarnings.length} warning${summary.validationWarnings.length === 1 ? '' : 's'}`
        : 'None',
    },
  ]
}

export function applyAiDesignPlan({ design, plan, settings, templates = [], assets = [] }) {
  const options = { ...DEFAULT_AUTOMATION_SETTINGS, ...(settings || {}) }
  const safePlan = plan && typeof plan === 'object' ? plan : {}
  const warnings = []
  const usedAssets = new Map()
  const brief = planBrief(safePlan)
  const explicit = brief?.requirements?.explicit || {}
  const inferred = brief?.requirements?.inferred || {}
  const headlineEmphasis = briefEmphasis(brief)
  const imageEmphasis = illustrationEmphasis(brief)
  const paletteHint = typeof explicit.paletteHint === 'string' ? explicit.paletteHint : ''
  const assetSubject = typeof explicit.assetSubject === 'string' ? explicit.assetSubject : ''
  const alignmentHint = enumValue(explicit.alignmentHint, ALIGNMENT_VALUES, 'unspecified')
  const summary = {
    templateName: null,
    templateId: null,
    paletteLabel: null,
    paletteId: null,
    assetNames: [],
    assetIds: [],
    contentApplied: false,
    appliedTopic: null,
    interpretedTopic: brief?.topic || null,
    creativeDirection:
      [brief?.mood, brief?.visualConcept].filter(Boolean).join(' · ') || brief?.designRationale || null,
    composition: enumValue(brief?.composition, COMPOSITION_VALUES, null),
    typographyApplied: false,
    typographyDecision: null,
    skipped: [],
    unmetRequirements: [],
    reasoning: typeof safePlan.reasoningSummary === 'string' ? safePlan.reasoningSummary : '',
  }

  const skip = (message) => {
    if (!warnings.includes(message)) warnings.push(message)
    if (!summary.skipped.includes(message)) summary.skipped.push(message)
  }
  const unmet = (message) => {
    if (!summary.unmetRequirements.includes(message)) summary.unmetRequirements.push(message)
    skip(message)
  }

  ;(Array.isArray(safePlan.warnings) ? safePlan.warnings : []).forEach((message) => {
    if (typeof message === 'string' && message) skip(message)
  })
  ;(Array.isArray(safePlan.unmetRequirements) ? safePlan.unmetRequirements : []).forEach((message) => {
    if (typeof message === 'string' && message) unmet(message)
  })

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
      if (safePlan.templateId) unmet('The chosen template is unavailable or incomplete, so the current design was kept.')
      else skip('The chosen template is unavailable or incomplete, so the current design was kept.')
    }
  } else if (safePlan.templateId) {
    skip('Template automation is disabled, so the current template was kept.')
  }

  // A template replaces the whole document. Preserve properties whose
  // automation checkbox is off before any enabled operation runs.
  if (templateApplied) {
    if (!options.selectAssets) next = preserveIllustration(next, design || {}, skip)
    if (!options.selectPalette) next = preservePalette(next, design || {}, skip)
    if (!options.customizeTypography) next = preserveTypography(next, design || {}, skip)
    if (!options.generateContent) next = preserveContent(next, design || {}, skip)
    next = preserveProtectedLayers(next, design || {}, skip)
  }

  if (options.generateContent) {
    const content = safePlan.content
    if (content && typeof content === 'object') {
      const values = {
        topic: content.topic,
        category: content.category,
        title: usableAppliedText(explicit.text?.headline, 120) || content.title,
        description: usableAppliedText(explicit.text?.supportingText, 240) || content.description,
      }
      if (usableAppliedText(explicit.text?.category, 60)) {
        values.category = usableAppliedText(explicit.text.category, 60)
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
      if (contentChanges) {
        summary.contentApplied = true
        summary.appliedTopic = next.topic
      } else {
        skip('No usable generated content was returned, so the current text was kept.')
      }
    } else {
      skip('No usable generated content was returned, so the current text was kept.')
    }
  }

  let appliedAsset = null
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

    const hasRequestedAsset = assetSubject
      ? [...assetById.values()].some((asset) => matchesAssetSubject(asset, assetSubject))
      : true
    if (assetSubject && !hasRequestedAsset) {
      unmet(
        `Requested "${assetSubject}" illustration is unavailable in the local asset library; the existing illustration was kept.`,
      )
      assignments.clear()
      requestedAssignments.length = 0
    }
    if (!replaceableSlots.length) {
      skip('No AI-replaceable illustration slot is available, so the current illustration was kept.')
    }
    if (!assetById.size) {
      skip('No usable assets are available, so the current illustration was kept.')
    }
    if (!assignments.size && replaceableSlots.length && assetById.size && !assetSubject) {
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
        if (assetSubject && !matchesAssetSubject(asset, assetSubject)) {
          skip(
            `Skipped unrelated asset ${asset.name || asset.id} for requested subject "${assetSubject}".`,
          )
          return layer
        }

        const appliedAssetLayer = {
          ...clearStaleSvgProperties(layer),
          type: 'image',
          src: asset.src,
          assetId: asset.id,
          preserveAspectRatio: layer.preserveAspectRatio || 'xMidYMid meet',
        }
        usedAssets.set(asset.id, asset)
        summary.assetNames.push(asset.name || asset.id)
        summary.assetIds.push(asset.id)
        appliedAsset = asset
        return appliedAssetLayer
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
  } else if (assetSubject || isLargeEmphasis(imageEmphasis)) {
    if (assetSubject) {
      skip(
        `Asset request "${assetSubject}" was not applied because asset automation is disabled; the current illustration was kept.`,
      )
    } else {
      skip('Asset automation is disabled, so the current illustration was kept.')
    }
  }

  if (options.selectPalette) {
    let paletteId = typeof safePlan.paletteId === 'string' ? safePlan.paletteId : null
    if (paletteHint) {
      const requestedId = mapPaletteHintToId(paletteHint, palettes)
      if (requestedId) {
        paletteId = requestedId
      } else {
        unmet(`Requested palette "${paletteHint}" has no exact match in the available palettes.`)
      }
    }
    const palette = paletteId && palettes[paletteId] ? palettes[paletteId] : null
    if (palette) {
      next = {
        ...next,
        palette: paletteId,
        layers: applyPaletteToLayers(Array.isArray(next.layers) ? next.layers : [], palette),
      }
      summary.paletteLabel = palette.label
      summary.paletteId = paletteId
    } else {
      skip('Gemini did not select a valid available palette, so the current palette was kept.')
    }
  } else if (paletteHint) {
    skip(`Palette request "${paletteHint}" was not applied because palette automation is disabled.`)
  }

  let largeHeadingApplied = false
  if (options.customizeTypography) {
    const typography =
      safePlan.typography && typeof safePlan.typography === 'object' ? safePlan.typography : null
    if (typography) {
      const fontFamily = ALLOWED_FONT_FAMILIES.includes(typography.fontFamily)
        ? typography.fontFamily
        : null
      const fontWeight = SUPPORTED_FONT_WEIGHTS.has(Number(typography.fontWeight))
        ? Number(typography.fontWeight)
        : null
      let titleFontSize = clamp(typography.titleFontSize, 48, 180)
      const descriptionFontSize = clamp(typography.descriptionFontSize, 24, 80)

      if (titleFontSize === null && isLargeEmphasis(headlineEmphasis)) {
        titleFontSize = headlineEmphasis === 'dominant' ? 160 : 130
      }
      if (
        titleFontSize !== null &&
        descriptionFontSize !== null &&
        titleFontSize <= descriptionFontSize
      ) {
        titleFontSize = Math.min(180, descriptionFontSize + 40)
      }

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

      if (typographyChanges) {
        summary.typographyApplied = true
        largeHeadingApplied = isLargeEmphasis(headlineEmphasis) && titleFontSize !== null
        const parts = []
        if (fontFamily) parts.push(fontFamily.split(',')[0])
        if (fontWeight) parts.push(`${fontWeight} weight`)
        if (titleFontSize) parts.push(`title ${titleFontSize}px`)
        if (descriptionFontSize) parts.push(`body ${descriptionFontSize}px`)
        summary.typographyDecision = parts.join(', ')
        if (largeHeadingApplied) {
          skip(
            `Large heading font size ${titleFontSize}px was applied to the layer property; heading box geometry is fixed in Phase 6A and auto-fit may reduce the rendered size.`,
          )
        }
      } else {
        skip('No eligible text layers were available for typography customization.')
      }
    } else {
      skip('Gemini did not return usable typography, so the current typography was kept.')
    }
  } else if (isLargeEmphasis(headlineEmphasis)) {
    skip('Large headline requested, but typography automation is disabled.')
  }

  if (isLargeEmphasis(imageEmphasis)) {
    if (appliedAsset) {
      skip('Large image recommendation is recorded; Phase 6A does not change image geometry.')
    } else {
      skip('Large image was requested but no matching asset was applied; image box geometry is fixed in Phase 6A.')
    }
  }
  if (alignmentHint !== 'unspecified') {
    skip(`Alignment recommendation (${alignmentHint}) is advisory; Phase 6A does not change geometry.`)
  }
  if (typeof inferred.composition === 'string') {
    summary.composition = enumValue(inferred.composition, COMPOSITION_VALUES, summary.composition)
  }
  if (typeof brief?.composition === 'string' && COMPOSITION_VALUES.includes(brief.composition)) {
    summary.composition = brief.composition
  }

  const layers = Array.isArray(next.layers) ? next.layers : []
  const textLayers = layers.filter(isDynamicTextLayer)
  const assetSlots = layers.filter(isAiReplaceableLayer)

  textLayers.forEach((layer) => {
    if (!measureTextFit(layer).fits) {
      if (getContentRole(layer) === 'title' && largeHeadingApplied) {
        skip(
          `${layer.name || 'Heading'} may not fit its box at the requested size; auto-fit may reduce the rendered size.`,
        )
      } else {
        skip(`${layer.name || 'Text'} may not fit its box. Try shorter content.`)
      }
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
  summary.unmetRequirements = [...new Set(summary.unmetRequirements)]

  return {
    design: next,
    assetsToAdd: [...usedAssets.values()],
    warnings: [...new Set(warnings)],
    summary,
  }
}
