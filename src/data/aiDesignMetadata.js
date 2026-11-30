import { palettes } from './templates.js'
import { getContentRole } from './contentRoles.js'

export const DESIGN_STYLES = [
  { value: 'auto', label: 'Let AI decide' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'editorial', label: 'Editorial' },
  { value: 'bold-typography', label: 'Bold typography' },
  { value: 'playful', label: 'Playful' },
  { value: 'corporate', label: 'Corporate' },
]

export const DESIGN_STYLE_VALUES = DESIGN_STYLES.map((style) => style.value)

export const AUTOMATION_SETTINGS = [
  { id: 'generateContent', label: 'Generate content', defaultEnabled: true },
  { id: 'selectTemplate', label: 'Automatically select template', defaultEnabled: true },
  { id: 'selectAssets', label: 'Automatically select relevant assets', defaultEnabled: true },
  { id: 'selectPalette', label: 'Automatically select color palette', defaultEnabled: true },
  { id: 'customizeTypography', label: 'Automatically customize typography', defaultEnabled: false },
]

export const DEFAULT_AUTOMATION_SETTINGS = Object.fromEntries(
  AUTOMATION_SETTINGS.map((setting) => [setting.id, setting.defaultEnabled]),
)

export const COLOR_ROLES = [
  { value: 'background', label: 'Background' },
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'accent', label: 'Accent' },
  { value: 'text', label: 'Text' },
]

export const COLOR_ROLE_VALUES = COLOR_ROLES.map((role) => role.value)

export const SUPPORTED_CONTENT_ROLES = ['title', 'description', 'category', 'topic']

export const ALLOWED_FONT_FAMILIES = [
  'Inter, sans-serif',
  'Google Sans, Inter, sans-serif',
  'Poppins, sans-serif',
  'Georgia, serif',
]

const paletteHints = {
  sage: {
    mood: 'Calm and natural',
    tags: ['nature', 'calm', 'green', 'environment'],
    colorHints: ['sage', 'sage green', 'soft green'],
  },
  mint: {
    mood: 'Fresh and clean',
    tags: ['fresh', 'clean', 'wellness', 'green'],
    colorHints: ['mint', 'mint green', 'fresh green'],
  },
  navy: {
    mood: 'Confident and technical',
    tags: ['space', 'night', 'corporate', 'blue'],
    colorHints: ['navy', 'navy blue', 'dark blue', 'deep blue'],
  },
  mono: {
    mood: 'Neutral and modern',
    tags: ['minimal', 'monochrome', 'editorial'],
    colorHints: ['monochrome', 'black and white', 'grayscale'],
  },
  peach: {
    mood: 'Warm and friendly',
    tags: ['warm', 'lifestyle', 'playful', 'creative'],
    colorHints: ['peach', 'warm coral'],
  },
}

export function getPaletteMetadata() {
  return Object.entries(palettes).map(([id, palette]) => ({
    id,
    label: palette.label,
    mood: paletteHints[id]?.mood || palette.label,
    tags: paletteHints[id]?.tags || [],
    colorHints: paletteHints[id]?.colorHints || [],
    colors: {
      background: palette.background,
      primary: palette.artwork,
      secondary: palette.shape,
      accent: palette.artwork,
      text: palette.text,
    },
  }))
}

export function normalizeTemplateMetadata(template) {
  const source = template || {}
  const tags = Array.isArray(source.tags)
    ? source.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim())
    : []
  const contentRoles = Array.isArray(source.contentRoles)
    ? source.contentRoles.filter((role) => SUPPORTED_CONTENT_ROLES.includes(role))
    : SUPPORTED_CONTENT_ROLES

  return {
    category: typeof source.category === 'string' && source.category.trim() ? source.category.trim() : 'Uncategorized',
    tags,
    style: DESIGN_STYLE_VALUES.includes(source.style) ? source.style : 'auto',
    mood: typeof source.mood === 'string' ? source.mood.trim() : '',
    aiEnabled: source.aiEnabled === true,
    contentRoles,
  }
}

export function templateLayerSlots(document) {
  const layers = Array.isArray(document?.layers) ? document.layers : []
  // Put AI-replaceable illustration slots first so they are always part of the
  // metadata sent to the planner, even when slot lists are length-limited.
  const ordered = [...layers].sort((a, b) => {
    const aReplaceable = a?.aiReplaceable === true ? 1 : 0
    const bReplaceable = b?.aiReplaceable === true ? 1 : 0
    return bReplaceable - aReplaceable
  })
  return ordered.slice(0, 12).map((layer) => ({
    id: layer.id,
    name: layer.name || '',
    type: layer.type || '',
    role: layer.role || '',
    contentRole: getContentRole(layer) || '',
    colorRole: COLOR_ROLE_VALUES.includes(layer.colorRole) ? layer.colorRole : '',
    aiReplaceable: layer.aiReplaceable === true,
  }))
}

export function normalizeAssetMetadata(asset) {
  const source = asset || {}
  return {
    id: typeof source.id === 'string' ? source.id : '',
    name: typeof source.name === 'string' ? source.name : '',
    subject: typeof source.subject === 'string' ? source.subject : '',
    category: typeof source.category === 'string' ? source.category : 'uploads',
    type: typeof source.type === 'string' ? source.type : 'image',
    tags: Array.isArray(source.tags) ? source.tags.filter((tag) => typeof tag === 'string') : [],
    aliases: Array.isArray(source.aliases)
      ? source.aliases.filter((alias) => typeof alias === 'string')
      : [],
    notSubjects: Array.isArray(source.notSubjects)
      ? source.notSubjects.filter((item) => typeof item === 'string')
      : [],
    description: typeof source.description === 'string' ? source.description : '',
  }
}
