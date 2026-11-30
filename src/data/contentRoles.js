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
  const layers = document.layers.map((layer) => {
    if (!layer || layer.type !== 'text') return layer
    const contentRole = getContentRole(layer)
    if (layer.contentRole === contentRole) return layer
    changed = true
    return { ...layer, contentRole }
  })

  return changed ? { ...document, layers } : document
}
