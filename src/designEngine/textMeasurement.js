// Bounded local text measurement. Browser Canvas metrics are used when a DOM is
// available; a deterministic character-width estimate is used in Node/tests.
// The measurement intentionally mirrors the CSS in CanvasLayer.jsx:
// unitless lineHeight, pixel letterSpacing, textTransform and break-word.

let sharedContext = null
let contextUnavailable = false

function canvasContext() {
  if (contextUnavailable || typeof document === 'undefined') return null
  try {
    if (!sharedContext) {
      const canvas = document.createElement('canvas')
      sharedContext = canvas.getContext('2d')
    }
    return sharedContext || null
  } catch {
    contextUnavailable = true
    return null
  }
}

export function isBrowserMeasurementAvailable() {
  return Boolean(canvasContext())
}

export async function waitForFonts() {
  if (typeof document === 'undefined' || !document.fonts?.ready) return false
  try {
    await document.fonts.ready
    return true
  } catch {
    return false
  }
}

export function normalizeStyle(style = {}) {
  return {
    fontFamily: style.fontFamily || 'Inter, sans-serif',
    fontSize: Math.max(8, Number(style.fontSize) || 32),
    fontWeight: Number(style.fontWeight) || 400,
    letterSpacing: Number(style.letterSpacing) || 0,
    lineHeight: Math.max(1, Number(style.lineHeight) || 1.2),
    textTransform: style.textTransform || 'none',
  }
}

export function visibleText(text, style = {}) {
  const value = String(text ?? '')
  const normalized = normalizeStyle(style)
  if (normalized.textTransform === 'uppercase') return value.toUpperCase()
  if (normalized.textTransform === 'lowercase') return value.toLowerCase()
  if (normalized.textTransform === 'capitalize') {
    return value.replace(/\b\w/g, (character) => character.toUpperCase())
  }
  return value
}

export function estimateTextWidth(text, style = {}) {
  const normalized = normalizeStyle(style)
  const value = String(text ?? '')
  if (!value) return 0
  // 0.54em is the existing renderer heuristic; bold and display faces are a
  // little wider, so add a small bounded correction instead of silently clipping.
  const weightFactor = normalized.fontWeight >= 700 ? 0.58 : 0.54
  const raw = [...value].reduce((total, character) => {
    if (character === ' ') return total + normalized.fontSize * 0.28
    if (/\W/.test(character)) return total + normalized.fontSize * 0.42
    return total + normalized.fontSize * weightFactor
  }, 0)
  const spacing = Math.max(0, normalized.letterSpacing) * Math.max(0, [...value].length - 1)
  return raw + spacing
}

export function measureTextWidth(text, style = {}) {
  const normalized = normalizeStyle(style)
  const value = visibleText(text, normalized)
  if (!value) return 0
  const context = canvasContext()
  if (!context) return estimateTextWidth(value, normalized)
  try {
    context.font = `${normalized.fontWeight} ${normalized.fontSize}px ${normalized.fontFamily}`
    const measured = context.measureText(value).width
    const spacing = Math.max(0, normalized.letterSpacing) * Math.max(0, [...value].length - 1)
    return Number.isFinite(measured) ? measured + spacing : estimateTextWidth(value, normalized)
  } catch {
    return estimateTextWidth(value, normalized)
  }
}

function breakLongWord(word, maxWidth, style) {
  const characters = [...word]
  const pieces = []
  let current = ''
  for (const character of characters) {
    const candidate = current + character
    if (current && measureTextWidth(candidate, style) > maxWidth) {
      pieces.push(current)
      current = character
    } else {
      current = candidate
    }
  }
  if (current) pieces.push(current)
  return pieces.length ? pieces : [word]
}

/**
 * Wrap at word boundaries using the same measurements as the renderer.
 * `allowWordBreaking` is intentionally opt-in: layout fitting first tries to
 * keep every ordinary word intact and only splits a string that is wider than
 * the entire line at the minimum allowed font size.
 */
export function wrapText(text, maxWidth, style = {}, options = {}) {
  const normalized = normalizeStyle(style)
  const width = Math.max(40, Number(maxWidth) || 400)
  const allowWordBreaking = options.allowWordBreaking === true
  const paragraphs = String(text ?? '').split('\n')
  const lines = []
  paragraphs.forEach((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (!words.length) {
      lines.push('')
      return
    }
    let line = ''
    words.forEach((word) => {
      if (measureTextWidth(word, normalized) > width) {
        if (line) {
          lines.push(line)
          line = ''
        }
        if (allowWordBreaking) {
          breakLongWord(word, width, normalized).forEach((piece) => lines.push(piece))
        } else {
          // Preserve the word. The caller detects that this line overflows and
          // either shrinks the type, widens the region or reflows the layout.
          lines.push(word)
        }
        return
      }
      const candidate = line ? `${line} ${word}` : word
      if (line && measureTextWidth(candidate, normalized) > width) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    })
    if (line) lines.push(line)
  })
  return lines.length ? lines : ['']
}

/**
 * Balanced line breaking for display headings. Word order is unchanged; only
 * the line breaks move. Used when typography automation is enabled.
 */
export function balanceHeadlineLines(text, maxWidth, style = {}, options = {}) {
  const normalized = normalizeStyle(style)
  const width = Math.max(40, Number(maxWidth) || 400)
  const allowWordBreaking = options.allowWordBreaking === true
  return String(text ?? '')
    .split('\n')
    .flatMap((paragraph) => {
      const rawWords = paragraph.trim().split(/\s+/).filter(Boolean)
      if (!rawWords.length) return ['']
      const words = rawWords.flatMap((word) =>
        allowWordBreaking && measureTextWidth(word, normalized) > width
          ? breakLongWord(word, width, normalized)
          : [word],
      )
      const greedyCount = wrapText(paragraph, width, normalized, { allowWordBreaking }).length
      if (words.length <= 1 || greedyCount <= 1) return [words.join(' ')]

      const widths = words.map((word) => measureTextWidth(word, normalized))
      const prefix = [0]
      widths.forEach((value) => prefix.push(prefix[prefix.length - 1] + value + normalized.fontSize * 0.28))
      const lineWidth = (from, to) =>
        prefix[to] - prefix[from] - (to > from ? normalized.fontSize * 0.28 : 0)
      const target = prefix[words.length] / greedyCount
      const InfinityCost = Number.MAX_SAFE_INTEGER / 4
      const costs = Array.from({ length: greedyCount + 1 }, () => Array(words.length + 1).fill(InfinityCost))
      const cuts = Array.from({ length: greedyCount + 1 }, () => Array(words.length + 1).fill(0))
      costs[0][0] = 0
      for (let line = 1; line <= greedyCount; line += 1) {
        for (let end = line; end <= words.length; end += 1) {
          for (let start = line - 1; start < end; start += 1) {
            if (costs[line - 1][start] >= InfinityCost) continue
            const candidateWidth = lineWidth(start, end)
            if (candidateWidth > width) continue
            const cost =
              costs[line - 1][start] + (candidateWidth - target) ** 2 + (greedyCount - line) * 4
            if (cost < costs[line][end]) {
              costs[line][end] = cost
              cuts[line][end] = start
            }
          }
        }
      }
      if (costs[greedyCount][words.length] >= InfinityCost) {
        return wrapText(paragraph, width, normalized, { allowWordBreaking })
      }
      const lines = []
      let end = words.length
      for (let line = greedyCount; line > 0; line -= 1) {
        const start = cuts[line][end]
        lines.unshift(words.slice(start, end).join(' '))
        end = start
      }
      return lines
    })
    .filter((line) => line !== undefined)
}

export function displayTextLines(layer) {
  if (!layer || layer.type !== 'text') return []
  if (Array.isArray(layer.displayLines) && layer.displayLines.length && layer.displayLines.every((line) => typeof line === 'string')) {
    return layer.displayLines
  }
  // No layout-supplied lines (for example, when typography automation is
  // disabled): mirror the renderer's CSS, which only breaks a word that is
  // wider than the entire text box.
  return wrapText(layer.text || '', Math.max(20, Number(layer.width) - 4), normalizeStyle(layer), {
    allowWordBreaking: true,
  })
}

export function measureTextBlock(text, maxWidth, style = {}, options = {}) {
  const normalized = normalizeStyle(style)
  const allowWordBreaking = options.allowWordBreaking === true
  const lines = Array.isArray(options.lines)
    ? options.lines
    : options.balance
      ? balanceHeadlineLines(text, maxWidth, normalized, { allowWordBreaking })
      : wrapText(text, maxWidth, normalized, { allowWordBreaking })
  const lineWidths = lines.map((line) => measureTextWidth(line, normalized))
  return {
    lines,
    lineCount: lines.length,
    maxLineWidth: lineWidths.length ? Math.max(...lineWidths) : 0,
    height: lines.length * normalized.fontSize * normalized.lineHeight,
    fontSize: normalized.fontSize,
    lineWidths,
    allowWordBreaking,
  }
}

function comparableText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

export function fitTextToBox(text, box, style = {}, options = {}) {
  const normalized = normalizeStyle(style)
  const width = Math.max(40, Number(box?.width) || 400)
  const height = Math.max(40, Number(box?.height) || 200)
  const maxSize = Math.max(normalized.fontSize, Math.min(Number(options.maxSize) || 180, 180))
  const minSize = Math.max(8, Math.min(Number(options.minSize) || 24, maxSize))
  const step = Math.max(1, Math.min(Number(options.step) || 2, 8))
  const useBalance = Boolean(options.balance)
  let best = null

  // First pass: preserve every word. If the text cannot fit at the minimum
  // allowed size, only then allow an exceptionally long unbreakable string to
  // be split as a final safety measure.
  for (let size = maxSize; size >= minSize; size -= step) {
    const candidateStyle = { ...normalized, fontSize: size }
    const measured = measureTextBlock(text, width - 4, candidateStyle, {
      balance: useBalance,
      allowWordBreaking: false,
    })
    const fits = measured.height <= height - 4 && measured.maxLineWidth <= width - 4
    if (fits) {
      best = { ...measured, fontSize: size, fits: true, overflow: false, forcedWordBreaks: false }
      break
    }
    if (!best || measured.height < best.height) {
      best = { ...measured, fontSize: size, fits: false, overflow: true, forcedWordBreaks: false }
    }
  }

  const fallback = () => {
    const fallbackStyle = { ...normalized, fontSize: minSize }
    const measured = measureTextBlock(text, width - 4, fallbackStyle, {
      balance: false,
      allowWordBreaking: true,
    })
    const forcedWordBreaks = comparableText(measured.lines.join(' ')) !== comparableText(visibleText(text, normalized))
    return {
      ...measured,
      fontSize: minSize,
      fits: measured.height <= height - 4 && measured.maxLineWidth <= width - 4,
      overflow: measured.height > height - 4 || measured.maxLineWidth > width - 4,
      forcedWordBreaks,
    }
  }

  if (!best) return fallback()
  if (best.fits) return best
  return fallback()
}
