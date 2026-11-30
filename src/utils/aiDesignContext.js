import { assetLibrary } from '../data/assetLibrary'
import { builtInTemplates } from '../data/builtInTemplates'
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_AUTOMATION_SETTINGS,
  getPaletteMetadata,
  normalizeAssetMetadata,
  normalizeTemplateMetadata,
  templateLayerSlots,
} from '../data/aiDesignMetadata'
import { hydrateTemplates, loadTemplates } from './templateStorage'

const MAX_TEMPLATES = 8
const MAX_ASSETS = 24
const MAX_SLOTS = 6
const MAX_TAGS = 5

function compactTags(tags, max = MAX_TAGS) {
  return (Array.isArray(tags) ? tags : []).filter(Boolean).slice(0, max)
}

export async function buildAiDesignContext({ design, uploadedAssets = [] }) {
  const saved = loadTemplates().templates || []
  const candidates = [...saved, ...builtInTemplates].filter(
    (template) => normalizeTemplateMetadata(template).aiEnabled === true,
  )

  let hydratedPreviews = {}
  try {
    const hydrated = await hydrateTemplates(candidates)
    hydratedPreviews = hydrated.previews || {}
  } catch {
    hydratedPreviews = {}
  }

  const templates = candidates.slice(0, MAX_TEMPLATES).map((template) => {
    const metadata = normalizeTemplateMetadata(template)
    const preview = hydratedPreviews[template.id]?.document || template.document
    return {
      id: template.id,
      name: template.name,
      document: template.document,
      metadata: {
        ...metadata,
        category: metadata.category.slice(0, 60),
        mood: metadata.mood.slice(0, 60),
        tags: compactTags(metadata.tags, 8),
      },
      slots: templateLayerSlots(preview).slice(0, MAX_SLOTS),
    }
  })

  const allAssets = [...uploadedAssets, ...assetLibrary].filter(
    (asset) => asset && typeof asset.id === 'string',
  )
  const assetsForApply = allAssets
    .filter((asset) => typeof asset.src === 'string' && !/^blob:/i.test(asset.src))
    .slice(0, MAX_ASSETS)
  const assetIds = new Set(assetsForApply.map((asset) => asset.id))
  const metadataAssets = assetsForApply.map((asset) => {
    const metadata = normalizeAssetMetadata(asset)
    return {
      ...metadata,
      name: metadata.name.slice(0, 80),
      category: metadata.category.slice(0, 60),
      type: metadata.type.slice(0, 30),
      tags: compactTags(metadata.tags),
      description: metadata.description.slice(0, 120),
    }
  })

  const palettes = getPaletteMetadata().map((palette) => ({
    id: palette.id,
    label: palette.label,
    mood: palette.mood,
    tags: compactTags(palette.tags),
  }))

  return {
    metadata: {
      templates: templates.map((template) => ({
        id: template.id,
        name: template.name,
        ...template.metadata,
        layerSlots: template.slots,
      })),
      assets: metadataAssets,
      palettes,
      document: {
        paletteId: design?.palette || '',
        layout: design?.layout || '',
        layerSlots: templateLayerSlots(design).slice(0, MAX_SLOTS),
      },
      previous: { templateId: null, paletteId: null, assetIds: [] },
      settings: DEFAULT_AUTOMATION_SETTINGS,
      allowedFontFamilies: ALLOWED_FONT_FAMILIES,
    },
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      ...template.metadata,
      document: template.document,
    })),
    assets: assetsForApply.filter((asset) => assetIds.has(asset.id)),
  }
}
