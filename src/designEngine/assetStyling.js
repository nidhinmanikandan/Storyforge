// Local asset metadata, ranking, aspect-ratio handling and palette-aware
// recoloring. Only curated vector assets are recolored, via editable layer
// properties; original SVG files and uploaded photos are never modified.

import { LAYER_ROLES } from '../data/defaultLayers.js'
import { getCuratedMetadata } from '../data/curatedAssetMetadata.js'
import { isProtectedLayer } from '../utils/aiDesignUtils.js'
import { clamp } from './designTokens.js'

const DEFAULT_ART_RATIOS = {
  tree: 1,
  planet: 1,
  chip: 1,
  wave: 1.5,
}

export function findHeroLayer(design) {
  const layers = Array.isArray(design?.layers) ? design.layers : []
  return (
    layers.find(
      (layer) =>
        layer?.role === LAYER_ROLES.ILLUSTRATION &&
        (layer.type === 'image' || layer.type === 'svg') &&
        !isProtectedLayer(layer),
    ) || null
  )
}

export function findAssetForLayer(layer, assets = []) {
  if (!layer) return null
  const list = Array.isArray(assets) ? assets : []
  if (layer.assetId) {
    const byId = list.find((asset) => asset?.id === layer.assetId)
    if (byId) return byId
  }
  if (typeof layer.src !== 'string' || !layer.src) return null
  return list.find((asset) => asset?.src === layer.src) || null
}

export function heroAspectRatio(design, assets = []) {
  const layer = findHeroLayer(design)
  if (!layer) return 1
  const asset = findAssetForLayer(layer, assets)
  const metadata = getCuratedMetadata(asset)
  if (metadata?.aspectRatio) return clamp(metadata.aspectRatio, 0.55, 1.9)
  if (layer.type === 'svg' && DEFAULT_ART_RATIOS[layer.artType]) {
    return DEFAULT_ART_RATIOS[layer.artType]
  }
  const width = Number(layer.width)
  const height = Number(layer.height)
  if (width > 0 && height > 0) return clamp(width / height, 0.55, 1.9)
  return 1
}

export function rankAssets({ assets = [], topic = '', category = '', compositionId = '', limit = 6 }) {
  const text = `${topic} ${category}`.toLowerCase()
  return (Array.isArray(assets) ? assets : [])
    .filter((asset) => asset && typeof asset.src === 'string' && !/^blob:/i.test(asset.src))
    .map((asset) => {
      const metadata = getCuratedMetadata(asset)
      const haystack = [
        asset.name,
        asset.subject,
        asset.description,
        ...(Array.isArray(asset.tags) ? asset.tags : []),
        ...(Array.isArray(asset.aliases) ? asset.aliases : []),
        ...(Array.isArray(metadata?.subjects) ? metadata.subjects : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      let score = 0
      if (metadata?.subjects?.some((subject) => text.includes(String(subject).toLowerCase()))) score += 5
      if (haystack && text.split(/\s+/).some((word) => word.length > 3 && haystack.includes(word))) score += 3
      if (metadata?.preferredRole === 'hero') score += 2
      if (Array.isArray(metadata?.compatibleCompositions) && metadata.compatibleCompositions.includes(compositionId)) {
        score += 2
      }
      if (metadata?.decorative) score -= 3
      return { asset, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.asset)
}

function roleColor(roles, role) {
  if (!roles) return null
  const value = roles[role]
  return /^#[0-9a-f]{6}$/i.test(value || '') ? value : null
}

export function applyPaletteAwareArtwork({ design, assets = [], settings = {}, roles, warnings = [] }) {
  if (!settings.selectPalette || !roles) return design
  const layers = Array.isArray(design?.layers) ? design.layers : []
  const primary = roleColor(roles, 'primary') || roles.primary
  const secondary = roleColor(roles, 'secondary') || roles.secondary
  const muted = roleColor(roles, 'muted') || roles.muted
  const outline = roleColor(roles, 'outline') || roles.outline

  const nextLayers = layers.map((layer) => {
    if (!layer || isProtectedLayer(layer)) return layer
    if (layer.role !== LAYER_ROLES.ILLUSTRATION || (layer.type !== 'image' && layer.type !== 'svg')) {
      return layer
    }
    const asset = findAssetForLayer(layer, assets)
    const metadata = getCuratedMetadata(asset)
    const artType = metadata?.artType || (layer.type === 'svg' ? layer.artType : null)
    if (!artType || metadata?.recolorable === false) return layer
    // Uploaded photographs and arbitrary SVGs must never be recolored.
    if (layer.type === 'image' && !metadata?.recolorable) return layer
    if (layer.type === 'image' && !asset) return layer

    return {
      ...layer,
      type: 'svg',
      artType,
      fill: primary,
      secondary,
      background: outline,
      artScale: 1,
      paletteRoleMap: {
        fill: 'primary',
        secondary: 'secondary',
        background: 'outline',
        muted,
      },
    }
  })

  if (nextLayers.some((layer, index) => layer !== layers[index])) {
    warnings.push('Curated artwork colors were mapped to the selected palette as editable layer properties.')
  }
  return { ...design, layers: nextLayers }
}

export function describeHero(design, assets = []) {
  const layer = findHeroLayer(design)
  if (!layer) return null
  const asset = findAssetForLayer(layer, assets)
  return {
    layerId: layer.id,
    name: asset?.name || layer.artType || layer.name || 'Illustration',
    assetId: asset?.id || layer.assetId || null,
    artType: layer.type === 'svg' ? layer.artType : null,
    aspectRatio: heroAspectRatio(design, assets),
    recolorable: Boolean(getCuratedMetadata(asset)?.recolorable || layer.type === 'svg'),
  }
}

export { getCuratedMetadata }
