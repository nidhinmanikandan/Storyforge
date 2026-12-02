import { waitForFonts } from '../designEngine/textMeasurement.js'

export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1920
export const JPEG_QUALITY = 0.95

const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'
const GOOGLE_FONTS_CSS =
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=Poppins:wght@300;400;500&display=swap'

let fontCssPromise = null
const dataUrlCache = new Map()

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not embed an image or font.'))
    reader.readAsDataURL(blob)
  })
}

async function fetchAsDataUrl(url) {
  if (dataUrlCache.has(url)) return dataUrlCache.get(url)

  const response = await fetch(url, { mode: 'cors' })
  if (!response.ok) throw new Error(`Could not load asset: ${url}`)

  const promise = blobToDataUrl(await response.blob())
  dataUrlCache.set(url, promise)
  try {
    return await promise
  } catch (error) {
    dataUrlCache.delete(url)
    throw error
  }
}

function prepareSvg(svg) {
  svg.setAttribute('xmlns', SVG_NS)
  svg.setAttribute(`xmlns:xlink`, XLINK_NS)
  svg.setAttribute('width', String(POSTER_WIDTH))
  svg.setAttribute('height', String(POSTER_HEIGHT))
  svg.setAttribute('viewBox', `0 0 ${POSTER_WIDTH} ${POSTER_HEIGHT}`)
  svg.removeAttribute('class')
  svg.removeAttribute('role')
  svg.removeAttribute('aria-label')

  svg.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach(({ name }) => {
      if (name.startsWith('on') || name === 'tabindex') element.removeAttribute(name)
    })
  })
}

function getImageHref(image) {
  return image.getAttribute('href') || image.getAttribute('xlink:href') || ''
}

function setImageHref(image, href) {
  image.setAttribute('href', href)
  image.setAttributeNS(XLINK_NS, 'xlink:href', href)
}

async function inlineImages(svg) {
  const images = Array.from(svg.querySelectorAll('image'))

  for (const image of images) {
    const href = getImageHref(image)
    if (!href) continue

    if (/^data:image\//i.test(href)) {
      setImageHref(image, href)
      continue
    }

    setImageHref(image, await fetchAsDataUrl(href))
  }
}

function preloadImages(svg) {
  const sources = Array.from(svg.querySelectorAll('image'))
    .map(getImageHref)
    .filter(Boolean)

  return Promise.all(
    [...new Set(sources)].map(
      (source) =>
        new Promise((resolve, reject) => {
          const image = new Image()
          image.onload = () => resolve()
          image.onerror = () => reject(new Error('An image in this design could not be rendered.'))
          image.src = source
        }),
    ),
  )
}

function parseWeights(value) {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'normal') return [400]
  if (normalized === 'bold') return [700]

  const weights = normalized
    .split(/\s+/)
    .map(Number)
    .filter((weight) => Number.isFinite(weight))
  return weights.length ? weights : [400]
}

function weightsMatch(ruleWeight, usedWeights, maxWeight) {
  const rule = parseWeights(ruleWeight)
  const used = [...usedWeights].flatMap(parseWeights)

  if (rule.length === 1) {
    return used.includes(rule[0]) || (rule[0] === maxWeight && used.some((weight) => weight > maxWeight))
  }
  if (rule.length === 2) {
    return used.some(
      (weight) =>
        (weight >= rule[0] && weight <= rule[1]) ||
        (rule[1] === maxWeight && weight > maxWeight),
    )
  }
  return used.some((weight) => rule.includes(weight))
}

function collectUsedFonts(svg) {
  const fonts = new Map()

  svg.querySelectorAll('[style]').forEach((element) => {
    const style = element.getAttribute('style') || ''
    const familyMatch = style.match(/(?:^|;)\s*font-family\s*:\s*([^;]+)/i)
    if (!familyMatch) return

    const family = familyMatch[1].split(',')[0].trim().replace(/^['"]|['"]$/g, '')
    if (!family) return

    const weightMatch = style.match(/(?:^|;)\s*font-weight\s*:\s*([^;]+)/i)
    const weight = weightMatch ? weightMatch[1].trim() : '400'

    if (!fonts.has(family)) fonts.set(family, new Set())
    fonts.get(family).add(weight)
  })

  return fonts
}

function loadFontCss() {
  if (!fontCssPromise) {
    fontCssPromise = fetch(GOOGLE_FONTS_CSS)
      .then((response) => (response.ok ? response.text() : ''))
      .catch(() => '')
  }
  return fontCssPromise
}

// Fonts loaded by the page are not automatically available inside an SVG image.
// Embed the loaded web faces as data URLs so exported text matches the preview.
async function embedFonts(svg, fonts) {
  if (![...fonts.keys()].some((family) => family === 'Inter' || family === 'Poppins')) return

  const css = await loadFontCss()
  if (!css) return

  const blocks = css.match(/@font-face\s*\{[^}]*\}/g) || []
  const faces = blocks.map((block) => {
    const familyMatch = block.match(/font-family\s*:\s*['"]?([^;'"]+)['"]?/i)
    const weightMatch = block.match(/font-weight\s*:\s*([^;]+)/i)
    return {
      block,
      family: familyMatch?.[1].trim(),
      weight: weightMatch?.[1].trim(),
    }
  })
  const maxWeights = new Map()
  faces.forEach(({ family, weight }) => {
    if (!family || !weight) return
    const maxWeight = Math.max(...parseWeights(weight))
    maxWeights.set(family, Math.max(maxWeights.get(family) || 0, maxWeight))
  })
  const embedded = []

  for (const { block, family, weight } of faces) {
    if (!family || !weight || !fonts.has(family)) continue
    if (!weightsMatch(weight, fonts.get(family), maxWeights.get(family))) continue

    let nextBlock = block
    const urls = block.match(/url\(([^)]+)\)/gi) || []
    for (const declaration of urls) {
      const url = declaration
        .replace(/^url\(['"]?/i, '')
        .replace(/['"]?\)$/, '')
        .trim()
      if (!/^https?:\/\//i.test(url)) continue

      try {
        const dataUrl = await fetchAsDataUrl(url)
        nextBlock = nextBlock.replace(declaration, `url("${dataUrl}")`)
      } catch {
        nextBlock = ''
        break
      }
    }

    if (nextBlock) embedded.push(nextBlock)
  }

  if (!embedded.length) return

  const style = document.createElementNS(SVG_NS, 'style')
  style.textContent = embedded.join('\n')
  svg.insertBefore(style, svg.firstChild)
}

function serializeSvg(svg) {
  return new XMLSerializer().serializeToString(svg)
}

function convertForeignObjects(svg) {
  const foreignObjects = Array.from(svg.querySelectorAll('foreignObject'))
  if (!foreignObjects.length) return

  const defs = document.createElementNS(SVG_NS, 'defs')
  foreignObjects.forEach((foreignObject, index) => {
    const styledText = Array.from(foreignObject.querySelectorAll('*')).find(
      (element) => element.style?.fontFamily,
    )
    if (!styledText) {
      throw new Error('Poster text could not be prepared for export.')
    }

    const x = Number(foreignObject.getAttribute('x')) || 0
    const y = Number(foreignObject.getAttribute('y')) || 0
    const width = Number(foreignObject.getAttribute('width')) || 0
    const height = Number(foreignObject.getAttribute('height')) || 0
    const fontSize = Number.parseFloat(styledText.style.fontSize) || 16
    const lineHeight = Number.parseFloat(styledText.style.lineHeight) || 1.2
    const lineStep = lineHeight <= 4 ? lineHeight * fontSize : lineHeight
    const textAnchor = {
      center: 'middle',
      right: 'end',
      end: 'end',
    }[styledText.style.textAlign] || 'start'
    const textX =
      textAnchor === 'middle' ? x + width / 2 : textAnchor === 'end' ? x + width : x
    const clipId = `story-export-text-clip-${index}`
    const clipPath = document.createElementNS(SVG_NS, 'clipPath')
    clipPath.setAttribute('id', clipId)
    clipPath.setAttribute('clipPathUnits', 'userSpaceOnUse')
    const clipRect = document.createElementNS(SVG_NS, 'rect')
    clipRect.setAttribute('x', String(x))
    clipRect.setAttribute('y', String(y))
    clipRect.setAttribute('width', String(width))
    clipRect.setAttribute('height', String(height))
    clipPath.appendChild(clipRect)
    defs.appendChild(clipPath)

    const text = document.createElementNS(SVG_NS, 'text')
    text.setAttribute('x', String(textX))
    text.setAttribute('y', String(y))
    text.setAttribute('fill', styledText.style.color || '#000')
    text.setAttribute('font-family', styledText.style.fontFamily)
    text.setAttribute('font-size', styledText.style.fontSize || `${fontSize}px`)
    text.setAttribute('font-weight', styledText.style.fontWeight || '400')
    text.setAttribute('letter-spacing', styledText.style.letterSpacing || '0')
    text.setAttribute('text-anchor', textAnchor)
    text.setAttribute('dominant-baseline', 'hanging')
    text.setAttribute('text-transform', styledText.style.textTransform || 'none')
    text.setAttribute('clip-path', `url(#${clipId})`)
    text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')

    const lines = (styledText.textContent || '').split('\n')
    lines.forEach((line, lineIndex) => {
      const tspan = document.createElementNS(SVG_NS, 'tspan')
      tspan.setAttribute('x', String(textX))
      if (lineIndex) tspan.setAttribute('dy', String(lineStep))
      tspan.textContent = line
      text.appendChild(tspan)
    })

    foreignObject.replaceWith(text)
  })

  svg.insertBefore(defs, svg.firstChild)
}

function rasterizeSvg(svgMarkup) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('The poster could not be rendered for export.'))
    }
    image.src = url
  })
}

function encodeJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('The JPEG file could not be created.'))
      },
      'image/jpeg',
      JPEG_QUALITY,
    )
  })
}

/**
 * Render a poster SVG at its native 1080 × 1920 size and return a JPEG Blob.
 * The source SVG should be a non-interactive poster instance so editor-only
 * overlays are never included.
 */
export async function createPosterJpeg(svgElement) {
  if (!svgElement || typeof svgElement.cloneNode !== 'function') {
    throw new Error('The poster preview is not ready yet.')
  }

  const svg = svgElement.cloneNode(true)
  prepareSvg(svg)
  const fonts = collectUsedFonts(svg)

  await waitForFonts()
  await inlineImages(svg)
  await preloadImages(svg)
  await embedFonts(svg, fonts)
  convertForeignObjects(svg)

  const image = await rasterizeSvg(serializeSvg(svg))
  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = POSTER_HEIGHT

  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas rendering is not available in this browser.')

  context.drawImage(image, 0, 0, POSTER_WIDTH, POSTER_HEIGHT)
  return encodeJpeg(canvas)
}

/** Trigger a browser download for a JPEG Blob produced by createPosterJpeg. */
export function downloadJpeg(blob, filename = 'story-studio-poster.jpg') {
  if (!(blob instanceof Blob)) throw new Error('No image was available to download.')

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
