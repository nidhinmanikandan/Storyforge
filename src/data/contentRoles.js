export const CONTENT_ROLES = [
  { value: 'static', label: 'Static content' },
  { value: 'title', label: 'Title' },
  { value: 'description', label: 'Description' },
  { value: 'category', label: 'Category' },
  { value: 'topic', label: 'Topic' },
]

export const CONTENT_ROLE_VALUES = CONTENT_ROLES.map((role) => role.value)

const LEGACY_ROLE_MAP = {
  heading: 'title',
  title: 'title',
  description: 'description',
  category: 'category',
  topic: 'topic',
  subtitle: 'description',
}

export function contentRoleForRole(role) {
  return LEGACY_ROLE_MAP[role] || 'static'
}

export function getContentRole(layer) {
  if (!layer || layer.type !== 'text') return null
  if (CONTENT_ROLE_VALUES.includes(layer.contentRole)) return layer.contentRole
  return contentRoleForRole(layer.role)
}

export function migrateDocumentContentRoles(document) {
  if (!document || !Array.isArray(document.layers)) return document

  let changed = false
  const layers = []
  for (const layer of document.layers) {
    if (!layer || layer.type !== 'text') {
      layers.push(layer)
      continue
    }

    // Remove the redundant visual category label; category data remains on the
    // document/plan and is still used by the design engine.
    if (layer.role === 'category' || getContentRole(layer) === 'category') {
      changed = true
      continue
    }

    const contentRole = getContentRole(layer)
    if (layer.contentRole === contentRole) {
      layers.push(layer)
      continue
    }
    changed = true
    layers.push({ ...layer, contentRole })
  }

  return changed ? { ...document, layers } : document
}
