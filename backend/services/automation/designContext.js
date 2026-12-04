import { assetLibrary } from '../../../src/data/assetLibrary.js'
import { builtInTemplates } from '../../../src/data/builtInTemplates.js'
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_AUTOMATION_SETTINGS,
  getPaletteMetadata,
  normalizeAssetMetadata,
  normalizeTemplateMetadata,
  templateLayerSlots,
} from '../../../src/data/aiDesignMetadata.js'
import { createDefaultDocument } from '../../../src/data/defaultLayers.js'

const MAX_TEMPLATES = 8
const MAX_ASSETS = 40
const MAX_SLOTS = 12
const MAX_TAGS = 5

function compactTags(tags, max = MAX_TAGS) {
  return (Array.isArray(tags) ? tags : []).filter(Boolean).slice(0, max)
}

function hasFullDocument(document) {
  return Boolean(document && Array.isArray(document.layers) && document.layers.length > 0)
}

/**
 * Server-side equivalent of the editor's buildAiDesignContext. It uses only
 * the built-in template and local asset libraries because automations never
 * receive editor uploads.
 */
export function buildAutomationDesignContext({ design, settings } = {}) {
  const templates = builtInTemplates
    .filter((template) => {
      const metadata = normalizeTemplateMetadata(template)
      return metadata.aiEnabled === true && hasFullDocument(template.document)
    })
    .slice(0, MAX_TEMPLATES)
    .map((template) => {
      const metadata = normalizeTemplateMetadata(template)
      return {
        id: template.id,
        name: template.name,
        document: template.document,
        metadata: {
          ...metadata,
          hasDocument: true,
          category: metadata.category.slice(0, 60),
          mood: metadata.mood.slice(0, 60),
          tags: compactTags(metadata.tags, 8),
          layerSlots: templateLayerSlots(template.document).slice(0, MAX_SLOTS),
        },
      }
    })

  const usableAssets = assetLibrary
    .filter(
      (asset) =>
        asset &&
        typeof asset.id === 'string' &&
        typeof asset.src === 'string' &&
        !/^blob:/i.test(asset.src),
    )
    .slice(0, MAX_ASSETS)

  const assets = usableAssets.map((asset) => {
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

  const baseDesign = design || createDefaultDocument()

  return {
    metadata: {
      templates: templates.map((template) => ({
        id: template.id,
        name: template.name,
        ...template.metadata,
      })),
      assets,
      palettes,
      document: {
        paletteId: baseDesign.palette || '',
        layout: baseDesign.layout || '',
        layerSlots: templateLayerSlots(baseDesign).slice(0, MAX_SLOTS),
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
    assets: usableAssets,
  }
}
