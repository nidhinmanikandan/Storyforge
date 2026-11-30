import { createDefaultDocument, LAYER_ROLES } from './defaultLayers.js'
import { migrateDocumentContentRoles } from './contentRoles.js'
import { SUPPORTED_CONTENT_ROLES } from './aiDesignMetadata.js'

const presets = [
  {
    id: 'builtin-sage-editorial',
    name: 'Sage Editorial',
    category: 'Nature',
    tags: ['nature', 'environment', 'editorial'],
    style: 'editorial',
    mood: 'Calm and natural',
    palette: 'sage',
    layout: 'editorial',
    illustration: 'tree',
  },
  {
    id: 'builtin-sage-centered',
    name: 'Sage Centered',
    category: 'Minimal',
    tags: ['minimal', 'balanced', 'clean'],
    style: 'minimal',
    mood: 'Calm and clean',
    palette: 'sage',
    layout: 'centered',
    illustration: 'tree',
  },
  {
    id: 'builtin-mint-centered',
    name: 'Mint Spotlight',
    category: 'Fresh',
    tags: ['fresh', 'wellness', 'modern'],
    style: 'playful',
    mood: 'Fresh and optimistic',
    palette: 'mint',
    layout: 'centered',
    illustration: 'planet',
  },
  {
    id: 'builtin-navy-editorial',
    name: 'Night Sky',
    category: 'Space',
    tags: ['space', 'science', 'technology'],
    style: 'editorial',
    mood: 'Confident and technical',
    palette: 'navy',
    layout: 'editorial',
    illustration: 'planet',
  },
  {
    id: 'builtin-mono-centered',
    name: 'Mono Grid',
    category: 'Technology',
    tags: ['technology', 'minimal', 'monochrome'],
    style: 'corporate',
    mood: 'Neutral and modern',
    palette: 'mono',
    layout: 'centered',
    illustration: 'chip',
  },
  {
    id: 'builtin-peach-editorial',
    name: 'Peach Editorial',
    category: 'Lifestyle',
    tags: ['lifestyle', 'creative', 'warm'],
    style: 'bold-typography',
    mood: 'Warm and friendly',
    palette: 'peach',
    layout: 'editorial',
    illustration: 'wave',
  },
]

export const builtInTemplates = presets.map((preset) => {
  const document = migrateDocumentContentRoles(
    createDefaultDocument({
      palette: preset.palette,
      layout: preset.layout,
      illustration: preset.illustration,
    }),
  )

  document.layers = document.layers.map((layer) =>
    layer.role === LAYER_ROLES.ILLUSTRATION
      ? { ...layer, aiReplaceable: true, colorRole: 'accent' }
      : layer,
  )

  return {
    id: preset.id,
    name: preset.name,
    category: preset.category,
    tags: preset.tags,
    style: preset.style,
    mood: preset.mood,
    aiEnabled: true,
    contentRoles: SUPPORTED_CONTENT_ROLES,
    isBuiltIn: true,
    schemaVersion: 1,
    document,
  }
})
