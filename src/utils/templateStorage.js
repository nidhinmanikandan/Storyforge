import { migrateDocumentContentRoles } from '../data/contentRoles.js'
import { normalizeTemplateMetadata } from '../data/aiDesignMetadata.js'
import {
  TEMPLATE_SCHEMA_VERSION,
  createTemplateId,
  deepClone,
  extractTemplateAssets,
  getTemplateAssetKeys,
  hydrateTemplateDocument,
  snapshotTemplateDocument,
} from './templateUtils.js'

const STORAGE_KEY = 'storyforge.custom-templates.v1'
const DB_NAME = 'storyforge-template-assets'
const DB_VERSION = 1
const STORE_NAME = 'assets'

function storageMessage(error, fallback) {
  return error?.message || fallback
}

function openTemplateDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open template asset storage.'))
    request.onblocked = () => reject(new Error('Template asset storage is busy.'))
  })
}

function runStore(mode, callback) {
  return openTemplateDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        let transaction
        try {
          transaction = db.transaction(STORE_NAME, mode)
        } catch (error) {
          db.close()
          reject(error)
          return
        }

        transaction.oncomplete = () => {
          db.close()
          resolve()
        }
        transaction.onerror = () => {
          db.close()
          reject(transaction.error || new Error('Template asset storage failed.'))
        }
        transaction.onabort = () => {
          db.close()
          reject(transaction.error || new Error('Template asset storage was aborted.'))
        }

        try {
          callback(transaction.objectStore(STORE_NAME))
        } catch (error) {
          try {
            transaction.abort()
          } catch {
            db.close()
          }
          reject(error)
        }
      }),
  )
}

async function putTemplateAssets(assets = []) {
  if (!assets.length) return { ok: true }
  try {
    await runStore('readwrite', (store) => {
      assets.forEach((asset) => store.put(asset))
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: storageMessage(error, 'Could not store template images.') }
  }
}

async function getTemplateAssets(keys = []) {
  const uniqueKeys = [...new Set(keys.filter(Boolean))]
  if (!uniqueKeys.length) return { ok: true, assets: {} }

  const result = { assets: {} }
  try {
    await runStore('readonly', (store) => {
      uniqueKeys.forEach((key) => {
        const request = store.get(key)
        request.onsuccess = () => {
          if (request.result) result.assets[key] = request.result
        }
      })
    })
    return { ok: true, assets: result.assets }
  } catch (error) {
    return {
      ok: false,
      assets: result.assets,
      error: storageMessage(error, 'Could not read template images.'),
    }
  }
}

async function listTemplateAssetKeys() {
  const result = { keys: [] }
  try {
    await runStore('readonly', (store) => {
      const request = store.getAllKeys()
      request.onsuccess = () => {
        result.keys = request.result || []
      }
    })
    return result.keys
  } catch {
    return []
  }
}

async function deleteTemplateAssets(keys = []) {
  const uniqueKeys = [...new Set(keys.filter(Boolean))]
  if (!uniqueKeys.length) return { ok: true }
  try {
    await runStore('readwrite', (store) => {
      uniqueKeys.forEach((key) => store.delete(key))
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: storageMessage(error, 'Could not remove unused template images.') }
  }
}

function readTemplates() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { templates: [] }

    const parsed = JSON.parse(raw)
    const items = Array.isArray(parsed?.templates) ? parsed.templates : []
    const templates = items
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          item.document &&
          Array.isArray(item.document.layers),
      )
      .map((item) => ({
        ...item,
        ...normalizeTemplateMetadata(item),
        schemaVersion: item.schemaVersion || TEMPLATE_SCHEMA_VERSION,
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
        document: migrateDocumentContentRoles(item.document),
      }))

    return { templates }
  } catch {
    return { templates: [], error: 'Saved templates could not be read from local storage.' }
  }
}

function writeTemplates(templates) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: TEMPLATE_SCHEMA_VERSION, templates }))
    return { ok: true }
  } catch {
    return {
      ok: false,
      error: 'Could not save the template. Local storage is full or unavailable.',
    }
  }
}

function templateFromDesign(design, input, existing = null) {
  const now = new Date().toISOString()
  const metadata = normalizeTemplateMetadata(input)
  const snapshot = snapshotTemplateDocument(design)
  const { document, assets } = extractTemplateAssets(snapshot)

  return {
    template: {
      id: existing?.id || createTemplateId(),
      name: typeof input?.name === 'string' && input.name.trim() ? input.name.trim() : 'Untitled template',
      ...metadata,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      document,
    },
    assets,
  }
}

async function pruneUnusedAssets(templates) {
  const activeKeys = new Set()
  templates.forEach((template) => {
    getTemplateAssetKeys(template.document).forEach((key) => activeKeys.add(key))
  })

  const storedKeys = await listTemplateAssetKeys()
  const staleKeys = storedKeys.filter((key) => !activeKeys.has(key))
  if (staleKeys.length) await deleteTemplateAssets(staleKeys)
}

export function loadTemplates() {
  return readTemplates()
}

export async function saveCustomTemplate(input) {
  const { templates } = readTemplates()
  const { template, assets } = templateFromDesign(input.design, input)

  const assetResult = await putTemplateAssets(assets)
  const writeResult = writeTemplates([template, ...templates])
  if (!writeResult.ok) return writeResult

  await pruneUnusedAssets([template, ...templates])
  return {
    ok: true,
    template,
    error: assetResult.ok ? null : 'Template saved, but uploaded images may not survive a refresh.',
  }
}

export async function updateCustomTemplate(id, input = {}) {
  const { templates } = readTemplates()
  const existing = templates.find((template) => template.id === id)
  if (!existing) return { ok: false, error: 'This template no longer exists.' }

  const mergedInput = { ...existing, ...input }
  let nextTemplate = {
    ...existing,
    ...normalizeTemplateMetadata(mergedInput),
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : existing.name,
    updatedAt: new Date().toISOString(),
  }
  let assets = []

  if (input.design) {
    const prepared = templateFromDesign(
      input.design,
      { ...mergedInput, name: nextTemplate.name },
      existing,
    )
    nextTemplate = prepared.template
    assets = prepared.assets
  }

  const assetResult = await putTemplateAssets(assets)
  const writeResult = writeTemplates(
    templates.map((template) => (template.id === id ? nextTemplate : template)),
  )
  if (!writeResult.ok) return writeResult

  await pruneUnusedAssets(
    templates.map((template) => (template.id === id ? nextTemplate : template)),
  )
  return {
    ok: true,
    template: nextTemplate,
    error: assetResult.ok ? null : 'Template updated, but uploaded images may not survive a refresh.',
  }
}

export async function duplicateCustomTemplate(id) {
  const { templates } = readTemplates()
  const existing = templates.find((template) => template.id === id)
  if (!existing) return { ok: false, error: 'This template no longer exists.' }

  const now = new Date().toISOString()
  const copy = {
    ...deepClone(existing),
    id: createTemplateId(),
    name: `${existing.name} copy`,
    createdAt: now,
    updatedAt: now,
  }

  const writeResult = writeTemplates([copy, ...templates])
  if (!writeResult.ok) return writeResult
  return { ok: true, template: copy }
}

export async function deleteCustomTemplate(id) {
  const { templates } = readTemplates()
  const next = templates.filter((template) => template.id !== id)
  const writeResult = writeTemplates(next)
  if (!writeResult.ok) return writeResult

  await pruneUnusedAssets(next)
  return { ok: true }
}

export async function hydrateTemplates(templates = []) {
  const keys = new Set()
  templates.forEach((template) => {
    getTemplateAssetKeys(template.document).forEach((key) => keys.add(key))
  })

  const result = await getTemplateAssets([...keys])
  const previews = {}
  templates.forEach((template) => {
    previews[template.id] = hydrateTemplateDocument(template.document, result.assets)
  })

  return {
    previews,
    error: result.ok ? null : 'Some uploaded template images could not be restored.',
  }
}
