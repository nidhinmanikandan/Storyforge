import { migrateDocumentContentRoles } from '../data/contentRoles.js'
import { createId } from './layerUtils.js'

export const TEMPLATE_SCHEMA_VERSION = 1

const ASSET_REF_PREFIX = 'template-asset:'
const PLACEHOLDER_IMAGE_SRC =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"%3E%3Crect width="40" height="40" fill="%232a2a2a"/%3E%3Cpath d="M8 28l8-9 6 6 5-5 5 8z" fill="%23707070"/%3E%3Ccircle cx="15" cy="13" r="3" fill="%23707070"/%3E%3C/svg%3E'

const TRANSIENT_DOCUMENT_KEYS = new Set([
  'viewport',
  'zoom',
  'pan',
  'panX',
  'panY',
  'selectedId',
  'selection',
  'editingId',
  'handles',
  'isGenerating',
  'activeTool',
])

const TRANSIENT_LAYER_KEYS = new Set([
  'selected',
  'isSelected',
  'editing',
  'isEditing',
  'handles',
  'zoom',
  'panX',
  'panY',
  'viewport',
])

const PRESERVED_VALUE_KEYS = new Set([
  'id',
  'name',
  'text',
  'src',
  'assetId',
  'contentRole',
  'role',
  'type',
])

export function deepClone(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch {
      // Fall through to the JSON-based clone used by the rest of the app.
    }
  }
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

export function createTemplateId() {
  return createId('template')
}

export function snapshotTemplateDocument(design) {
  const document = deepClone(migrateDocumentContentRoles(design || {}))
  if (!document || typeof document !== 'object') return { width: 1080, height: 1920, layers: [] }

  TRANSIENT_DOCUMENT_KEYS.forEach((key) => delete document[key])

  const layers = Array.isArray(document.layers) ? document.layers : []
  document.layers = layers.map((layer) => {
    const copy = deepClone(layer)
    TRANSIENT_LAYER_KEYS.forEach((key) => delete copy[key])
    return copy
  })

  if (!Number.isFinite(document.width)) document.width = 1080
  if (!Number.isFinite(document.height)) document.height = 1920

  return document
}

function isDataImage(src) {
  return typeof src === 'string' && /^data:image\//i.test(src)
}

function makeAssetKey(src) {
  const source = src
  let hash = 2166136261
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `asset-${(hash >>> 0).toString(36)}-${source.length.toString(36)}`
}

function toAssetRef(key) {
  return `${ASSET_REF_PREFIX}${key}`
}

function fromAssetRef(src) {
  if (typeof src !== 'string' || !src.startsWith(ASSET_REF_PREFIX)) return null
  return src.slice(ASSET_REF_PREFIX.length)
}

export function getTemplateAssetKeys(document) {
  const keys = new Set()
  const layers = Array.isArray(document?.layers) ? document.layers : []
  layers.forEach((layer) => {
    const key = fromAssetRef(layer?.src)
    if (key) keys.add(key)
  })
  return keys
}

export function extractTemplateAssets(document) {
  const assets = []
  const layers = Array.isArray(document?.layers) ? document.layers : []

  const nextLayers = layers.map((layer) => {
    if (!layer || layer.type !== 'image' || !isDataImage(layer.src)) return layer

    const key = makeAssetKey(layer.src)
    if (!assets.some((asset) => asset.key === key)) {
      assets.push({
        key,
        id: typeof layer.assetId === 'string' && layer.assetId ? layer.assetId : key,
        name: layer.name || 'Uploaded image',
        type: 'image',
        category: 'uploads',
        tags: ['upload'],
        src: layer.src,
      })
    }
    return { ...layer, src: toAssetRef(key) }
  })

  return { document: { ...document, layers: nextLayers }, assets }
}

export function hydrateTemplateDocument(document, assetMap = {}) {
  const hydrated = deepClone(document)
  const layers = Array.isArray(hydrated?.layers) ? hydrated.layers : []
  const assets = []

  hydrated.layers = layers.map((layer) => {
    const key = fromAssetRef(layer?.src)
    if (!key) return layer

    const asset = assetMap[key]
    if (!asset?.src) return { ...layer, src: PLACEHOLDER_IMAGE_SRC }

    if (!assets.some((item) => item.id === asset.id && item.src === asset.src)) {
      assets.push(asset)
    }
    return { ...layer, src: asset.src }
  })

  return { document: hydrated, assets }
}

export function instantiateTemplateDocument(document) {
  return instantiateTemplateDocumentWithIdMap(document).document
}

export function instantiateTemplateDocumentWithIdMap(document) {
  const next = migrateDocumentContentRoles(deepClone(document))
  const layers = Array.isArray(next?.layers) ? next.layers : []
  const idMap = new Map()

  layers.forEach((layer) => {
    if (layer?.id) idMap.set(layer.id, createId('layer'))
  })

  function remapValue(value, key) {
    if (PRESERVED_VALUE_KEYS.has(key)) return value
    if (typeof value === 'string') return idMap.get(value) || value
    if (Array.isArray(value)) return value.map((item) => remapValue(item, key))
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, remapValue(child, childKey)]))
    }
    return value
  }

  if (next) {
    next.layers = layers.map((layer) =>
      Object.fromEntries(
        Object.entries(layer).map(([key, value]) => {
          if (key === 'id') return [key, idMap.get(value) || createId('layer')]
          return [key, remapValue(value, key)]
        }),
      ),
    )
  }

  return { document: next, idMap }
}
