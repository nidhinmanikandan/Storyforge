import { assetLibrary } from '../data/assetLibrary.js'
import { builtInTemplates } from '../data/builtInTemplates.js'
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_AUTOMATION_SETTINGS,
  getPaletteMetadata,
  normalizeAssetMetadata,
  normalizeTemplateMetadata,
  templateLayerSlots,
} from '../data/aiDesignMetadata.js'
import { hydrateTemplates, loadTemplates } from './templateStorage.js'
import { parsePromptHints, scoreAssetRelevance } from '../../shared/creativePrompt.js'

const MAX_TEMPLATES = 8
const MAX_ASSETS = 24
const MAX_SLOTS = 12
const MAX_TAGS = 5

function compactTags(tags, max = MAX_TAGS) {
  return (Array.isArray(tags) ? tags : []).filter(Boolean).slice(0, max)
}

function hasFullDocument(document) {
  return Boolean(document && Array.isArray(document.layers) && document.layers.length > 0)
}

export async function buildAiDesignContext({
  design,
  uploadedAssets = [],
  settings,
  prompt = '',
  style = 'auto',
} = {}) {
  const saved = loadTemplates().templates || []
  const candidates = [...saved, ...builtInTemplates].filter((template) => {
    const metadata = normalizeTemplateMetadata(template)
    return metadata.aiEnabled === true && hasFullDocument(template.document)
  })

  let hydratedPreviews = {}
  try {
    const hydrated = await hydrateTemplates(candidates)
    hydratedPreviews = hydrated.previews || {}
  } catch {
    hydratedPreviews = {}
  }

  const templates = candidates
    .slice(0, MAX_TEMPLATES)
    .map((template) => {
      const metadata = normalizeTemplateMetadata(template)
      // Apply the hydrated document. Saved templates store uploaded images as
      // template-asset: references; the preview is the only renderable version.
      const document = hydratedPreviews[template.id]?.document || template.document
      if (!hasFullDocument(document)) return null

      return {
        id: template.id,
        name: template.name,
        document,
        metadata: {
          ...metadata,
          hasDocument: true,
          category: metadata.category.slice(0, 60),
          mood: metadata.mood.slice(0, 60),
          tags: compactTags(metadata.tags, 8),
        },
        slots: templateLayerSlots(document).slice(0, MAX_SLOTS),
      }
    })
    .filter(Boolean)

  const hints = parsePromptHints(prompt, style)
  const allAssets = [...uploadedAssets, ...assetLibrary].filter(
    (asset) => asset && typeof asset.id === 'string' && typeof asset.src === 'string',
  )
  const usableAssets = allAssets.filter((asset) => !/^blob:/i.test(asset.src))
  // Explicit subject requirements must not be crowded out by the candidate cap.
  if (hints.assetSubject) {
    usableAssets.sort(
      (a, b) =>
        scoreAssetRelevance(b, hints.assetSubject) - scoreAssetRelevance(a, hints.assetSubject),
    )
  }
  const assetsForApply = usableAssets.slice(0, MAX_ASSETS)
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
    ...palette,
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
      settings: { ...DEFAULT_AUTOMATION_SETTINGS, ...(settings || {}) },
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
