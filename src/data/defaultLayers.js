import { defaultDesign, palettes } from './templates.js'
import { contentRoleForRole } from './contentRoles.js'
import { baseLayer } from '../utils/layerUtils.js'

export const LAYER_ROLES = {
  BACKGROUND: 'background',
  DECORATIVE: 'decorative',
  CATEGORY: 'category',
  TOPIC: 'topic',
  HEADING: 'heading',
  DESCRIPTION: 'description',
  ILLUSTRATION: 'illustration',
  FOOTER_LINE: 'footer-line',
  FOOTER: 'footer',
}

const EDITORIAL_BLOB =
  'M0 0 H1080 V980 C860 1040 620 1020 420 940 C250 875 120 760 0 820 Z'

const textLayer = ({ id, name, role, text, x, y, width, height, fontSize, ...rest }) =>
  baseLayer({
    id,
    name,
    role,
    type: 'text',
    contentRole: contentRoleForRole(role),
    x,
    y,
    width,
    height,
    text,
    fontFamily: 'Inter, sans-serif',
    fontSize,
    fontWeight: 400,
    color: '#263B29',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    autoFit: true,
    ...rest,
  })

export function createDefaultLayers({
  palette = 'sage',
  layout = 'editorial',
  topic = defaultDesign.topic,
  category = defaultDesign.category,
  title = defaultDesign.title,
  description = defaultDesign.description,
  illustration = defaultDesign.illustration,
} = {}) {
  const colors = palettes[palette] || palettes.sage
  const centered = layout === 'centered'

  const decorative = centered
    ? baseLayer({
        id: 'layer-decorative-shape',
        name: 'Background circle',
        role: LAYER_ROLES.DECORATIVE,
        colorRole: 'secondary',
        type: 'shape',
        shape: 'ellipse',
        x: 120,
        y: 140,
        width: 840,
        height: 840,
        fill: colors.shape,
        stroke: 'transparent',
        strokeWidth: 0,
        opacity: 0.28,
      })
    : baseLayer({
        id: 'layer-decorative-shape',
        name: 'Background shape',
        role: LAYER_ROLES.DECORATIVE,
        colorRole: 'secondary',
        type: 'shape',
        shape: 'path',
        x: 0,
        y: 0,
        width: 1080,
        height: 980,
        baseWidth: 1080,
        baseHeight: 980,
        d: EDITORIAL_BLOB,
        fill: colors.shape,
        stroke: 'transparent',
        strokeWidth: 0,
        opacity: 0.22,
      })

  const illustrationLayer = baseLayer({
    id: 'layer-template-illustration',
    name: 'Template illustration',
    role: LAYER_ROLES.ILLUSTRATION,
    colorRole: 'accent',
    aiReplaceable: true,
    type: 'svg',
    artType: illustration || 'tree',
    x: centered ? 280 : 480,
    y: centered ? 1250 : 1270,
    width: centered ? 520 : 500,
    height: centered ? 520 : 500,
    fill: colors.artwork,
    secondary: colors.shape,
    background: colors.background,
    artScale: centered ? 0.95 : 1,
  })

  // Array order is bottom-to-top; the Layers panel reverses this for display.
  return [
    baseLayer({
      id: 'layer-background',
      name: 'Background',
      role: LAYER_ROLES.BACKGROUND,
      colorRole: 'background',
      type: 'background',
      x: 0,
      y: 0,
      width: 1080,
      height: 1920,
      fill: colors.background,
      locked: true,
    }),
    decorative,
    baseLayer({
      id: 'layer-footer-line',
      name: 'Footer line',
      role: LAYER_ROLES.FOOTER_LINE,
      colorRole: 'text',
      type: 'shape',
      shape: 'rect',
      x: 100,
      y: 1815,
      width: 880,
      height: 2,
      fill: colors.text,
      stroke: 'transparent',
      strokeWidth: 0,
      opacity: 0.15,
    }),
    textLayer({
      id: 'layer-footer-text',
      name: 'Footer text',
      role: LAYER_ROLES.FOOTER,
      colorRole: 'text',
      text: 'STORYSTUDIO',
      x: 100,
      y: 1832,
      width: 480,
      height: 44,
      fontSize: 24,
      fontWeight: 500,
      color: colors.text,
      letterSpacing: 4,
      opacity: 0.5,
      autoFit: false,
    }),
    textLayer({
      id: 'layer-category',
      name: 'Category',
      role: LAYER_ROLES.CATEGORY,
      colorRole: 'text',
      text: String(category || '').toUpperCase(),
      x: 100,
      y: 74,
      width: 520,
      height: 52,
      fontSize: 28,
      fontWeight: 600,
      color: colors.text,
      letterSpacing: 6,
      textTransform: 'uppercase',
      opacity: 0.7,
    }),
    textLayer({
      id: 'layer-topic',
      name: 'Topic',
      role: LAYER_ROLES.TOPIC,
      colorRole: 'text',
      text: String(topic || '').toUpperCase(),
      x: 560,
      y: 74,
      width: 420,
      height: 52,
      fontSize: 24,
      fontWeight: 500,
      color: colors.text,
      letterSpacing: 4,
      textAlign: 'right',
      textTransform: 'uppercase',
      opacity: 0.55,
    }),
    textLayer({
      id: 'layer-description',
      name: 'Description',
      role: LAYER_ROLES.DESCRIPTION,
      colorRole: 'text',
      text: description || '',
      x: centered ? 140 : 100,
      y: centered ? 680 : 650,
      width: centered ? 800 : 860,
      height: centered ? 520 : 540,
      fontSize: 44,
      color: colors.text,
      textAlign: centered ? 'center' : 'left',
      lineHeight: 1.45,
      opacity: 0.85,
    }),
    textLayer({
      id: 'layer-heading',
      name: 'Heading',
      role: LAYER_ROLES.HEADING,
      colorRole: 'text',
      text: title || '',
      x: centered ? 90 : 100,
      y: centered ? 270 : 220,
      width: centered ? 900 : 880,
      height: centered ? 430 : 440,
      fontSize: 130,
      fontWeight: 800,
      color: colors.text,
      textAlign: centered ? 'center' : 'left',
      lineHeight: 1.02,
    }),
    illustrationLayer,
  ]
}

export function createDefaultDocument(overrides = {}) {
  const document = { ...defaultDesign, ...overrides }
  return {
    ...document,
    layers: overrides.layers || createDefaultLayers(document),
  }
}

export const defaultDocument = createDefaultDocument()

export function applyPaletteToLayers(layers, paletteKey) {
  const colors = palettes[paletteKey] || palettes.sage
  return layers.map((layer) => {
    switch (layer.role) {
      case LAYER_ROLES.BACKGROUND:
        return { ...layer, fill: colors.background }
      case LAYER_ROLES.FOOTER_LINE:
        return { ...layer, fill: colors.text }
      case LAYER_ROLES.DECORATIVE:
        return { ...layer, fill: colors.shape }
      case LAYER_ROLES.ILLUSTRATION:
        return {
          ...layer,
          fill: colors.artwork,
          secondary: colors.shape,
          background: colors.background,
        }
      case LAYER_ROLES.CATEGORY:
      case LAYER_ROLES.TOPIC:
      case LAYER_ROLES.HEADING:
      case LAYER_ROLES.DESCRIPTION:
      case LAYER_ROLES.FOOTER:
        return { ...layer, color: colors.text }
      default:
        return layer
    }
  })
}

export function applyLayoutToLayers(layers, layout, paletteKey = 'sage') {
  const defaults = createDefaultLayers({ palette: paletteKey, layout })
  const defaultsByRole = new Map(defaults.map((layer) => [layer.role, layer]))

  return layers.map((layer) => {
    const template = defaultsByRole.get(layer.role)
    if (!template) return layer

    const patch = {
      x: template.x,
      y: template.y,
      width: template.width,
      height: template.height,
    }
    if (layer.type === 'text' && template.textAlign) {
      patch.textAlign = template.textAlign
    }
    if (layer.role === LAYER_ROLES.DECORATIVE) {
      patch.shape = template.shape
      if (template.d) patch.d = template.d
      if (template.baseWidth) patch.baseWidth = template.baseWidth
      if (template.baseHeight) patch.baseHeight = template.baseHeight
    }
    if (layer.role === LAYER_ROLES.ILLUSTRATION) {
      patch.artScale = template.artScale
    }
    return { ...layer, ...patch }
  })
}
