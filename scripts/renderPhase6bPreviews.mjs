// Renders the four World Ozone Day compositions as standalone SVG previews.
// Run with: node scripts/renderPhase6bPreviews.mjs
// The files are viewable in any browser and use the same layer document that
// StoryStudio renders; they are not AI-generated images.

import { mkdirSync, writeFileSync } from 'node:fs'
import { applyIntelligentDesign } from '../src/designEngine/index.js'
import { assetLibrary } from '../src/data/assetLibrary.js'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../src/data/defaultLayers.js'
import { fittedFontSize } from '../src/utils/textFitting.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

const escapeXml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function planFor(composition) {
  const briefComposition =
    composition === 'technical' ? 'auto' :
    composition === 'bold-typography' ? 'typography-first' :
    composition === 'minimal-editorial' ? 'editorial' : 'image-first'
  return {
    content: {
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protect the ozone layer',
      description: 'The ozone layer absorbs much of the sun’s harmful ultraviolet radiation.',
    },
    creativeBrief: {
      topic: 'World Ozone Day',
      composition: briefComposition,
      primaryFocus: composition === 'bold-typography' || composition === 'minimal-editorial' ? 'headline' : 'illustration',
      mood: 'Fresh and optimistic',
      requirements: {
        explicit: { assetSubject: 'Earth' },
        inferred: {
          composition: briefComposition,
          headlineEmphasis: 'large',
          illustrationEmphasis: 'large',
        },
      },
    },
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'nature-earth-atmosphere' }],
  }
}

function renderShape(layer, opacity) {
  const rotation = `rotate(${layer.rotation || 0} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`
  const stroke = layer.strokeWidth ? layer.stroke || 'none' : 'none'
  const strokeWidth = layer.strokeWidth || 0
  let body = ''
  if (layer.shape === 'ellipse') {
    body = `<ellipse cx="${layer.x + layer.width / 2}" cy="${layer.y + layer.height / 2}" rx="${layer.width / 2}" ry="${layer.height / 2}" fill="${layer.fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
  } else if (layer.shape === 'line') {
    const y = layer.y + layer.height / 2
    body = `<line x1="${layer.x}" y1="${y}" x2="${layer.x + layer.width}" y2="${y}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round"/>`
  } else if (layer.shape === 'triangle') {
    const cx = layer.x + layer.width / 2
    body = `<polygon points="${cx},${layer.y} ${layer.x + layer.width},${layer.y + layer.height} ${layer.x},${layer.y + layer.height}" fill="${layer.fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
  } else if (layer.shape === 'path') {
    const sx = layer.width / (layer.baseWidth || 1)
    const sy = layer.height / (layer.baseHeight || 1)
    return `<g opacity="${opacity}" transform="${rotation} translate(${layer.x} ${layer.y}) scale(${sx} ${sy})"><path d="${escapeXml(layer.d)}" fill="${layer.fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/></g>`
  } else {
    body = `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${layer.radius || 0}" fill="${layer.fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
  }
  return `<g opacity="${opacity}" transform="${rotation}">${body}</g>`
}

function renderLayer(layer) {
  if (!layer.visible) return ''
  const opacity = Number.isFinite(layer.opacity) ? Math.min(1, Math.max(0, layer.opacity)) : 1
  const rotation = `rotate(${layer.rotation || 0} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`

  if (layer.type === 'background') {
    return `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" fill="${layer.fill}" opacity="${opacity}"/>`
  }
  if (layer.type === 'shape') return renderShape(layer, opacity)
  if (layer.type === 'image' || layer.type === 'svg') {
    const asset = assetLibrary.find((item) => item.id === layer.assetId)
    const href = asset ? `../public${asset.src}` : ''
    return `<g opacity="${opacity}" transform="${rotation}"><image href="${escapeXml(href)}" x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="${layer.preserveAspectRatio || 'xMidYMid meet'}"/></g>`
  }
  if (layer.type === 'text') {
    const size = fittedFontSize(layer)
    const style = [
      'margin:0',
      'width:100%',
      'height:100%',
      `color:${layer.color}`,
      `font-family:${layer.fontFamily || 'Inter, sans-serif'}`,
      `font-size:${size}px`,
      `font-weight:${layer.fontWeight || 400}`,
      `line-height:${layer.lineHeight || 1.2}`,
      `letter-spacing:${layer.letterSpacing || 0}px`,
      `text-align:${layer.textAlign || 'left'}`,
      `text-transform:${layer.textTransform || 'none'}`,
      'white-space:pre-wrap',
      'overflow-wrap:break-word',
      'word-break:break-word',
      'overflow:hidden',
    ].join(';')
    return `<g opacity="${opacity}" transform="${rotation}"><foreignObject x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%"><div style="${escapeXml(style)}">${escapeXml(layer.text || '')}</div></div></foreignObject></g>`
  }
  return ''
}

function renderDocument(design, composition) {
  const layers = (design.layers || []).map(renderLayer).join('\n  ')
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1080 1920" width="540" height="960" role="img" aria-label="World Ozone Day ${composition} composition">
  ${layers}
</svg>
`
}

mkdirSync('previews', { recursive: true })
const compositions = ['bold-typography', 'image-dominant', 'minimal-editorial', 'technical']
compositions.forEach((composition) => {
  const result = applyIntelligentDesign({
    design: createDefaultDocument({ palette: 'sage', layout: 'editorial' }),
    plan: planFor(composition),
    settings: ALL_ON,
    style: composition === 'technical' ? 'corporate' : 'auto',
    assets: assetLibrary,
    templates: builtInTemplates,
  })
  if (result.composition?.id !== composition) {
    throw new Error(`Expected ${composition}, got ${result.composition?.id}`)
  }
  const file = `previews/world-ozone-day-${composition}.svg`
  writeFileSync(file, renderDocument(result.design, composition), 'utf8')
  console.log(`${file} (score ${result.score}, ${result.validation.errors.length} validation errors)`)
})
