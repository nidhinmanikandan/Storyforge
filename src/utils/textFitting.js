import {
  displayTextLines,
  measureTextBlock,
  normalizeStyle,
  wrapText,
} from '../designEngine/textMeasurement.js'

// Legacy character-based helper retained for callers that intentionally only
// need a character estimate (for example a compact template preview).
export function wrapLines(text = '', maxChars = 12) {
  const paragraphs = String(text || '').split('\n')
  const lines = []
  paragraphs.forEach((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (!words.length) {
      lines.push('')
      return
    }
    let line = ''
    words.forEach((word) => {
      if (word.length > maxChars) {
        if (line) {
          lines.push(line)
          line = ''
        }
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars))
        }
        return
      }
      const next = line ? `${line} ${word}` : word
      if (next.length > maxChars && line) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    })
    if (line) lines.push(line)
  })
  return lines.length ? lines : ['']
}

function measuredLines(layer, fontSize) {
  const style = normalizeStyle({ ...layer, fontSize })
  if (
    Array.isArray(layer.displayLines) &&
    layer.displayLines.length &&
    layer.displayLines.every((line) => typeof line === 'string')
  ) {
    return displayTextLines(layer)
  }
  return wrapText(layer.text || '', Math.max(20, Number(layer.width) - 4), style, {
    allowWordBreaking: true,
  })
}

/**
 * The renderer and the engine now use the same measured wrapping. A layer only
 * shrinks when its measured block genuinely exceeds the stored box; supplied
 * layout lines are reused rather than re-wrapped with a character heuristic.
 */
export function fittedFontSize(layer) {
  const requested = Math.max(8, Number(layer.fontSize) || 16)
  if (!layer.autoFit) return requested

  const width = Math.max(20, Number(layer.width) - 4)
  const height = Math.max(1, Number(layer.height))
  const hasDisplayLines =
    Array.isArray(layer.displayLines) &&
    layer.displayLines.length &&
    layer.displayLines.every((line) => typeof line === 'string')

  let size = requested
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const style = normalizeStyle({ ...layer, fontSize: size })
    const lines = hasDisplayLines
      ? displayTextLines(layer)
      : wrapText(layer.text || '', width, style, { allowWordBreaking: true })
    const block = measureTextBlock(layer.text || '', width, style, { lines })
    if (block.height <= height + 1 && block.maxLineWidth <= width + 1) {
      return size
    }
    size = Math.max(8, size * 0.94)
    if (size <= 8) break
  }
  return Math.max(8, Math.round(size * 100) / 100)
}

export function measureTextFit(layer) {
  const fontSize = fittedFontSize(layer)
  const width = Math.max(20, Number(layer.width) - 4)
  const style = normalizeStyle({ ...layer, fontSize })
  const lines = measuredLines(layer, fontSize)
  const block = measureTextBlock(layer.text || '', width, style, { lines })

  return {
    fontSize,
    requestedFontSize: Math.max(8, Number(layer.fontSize) || 16),
    lineCount: lines.length,
    lines,
    maxLineWidth: block.maxLineWidth,
    estimatedHeight: block.height,
    fits:
      block.height <= Math.max(1, Number(layer.height)) + 1 &&
      block.maxLineWidth <= width + 1 &&
      fontSize >= Math.max(8, Number(layer.fontSize) || 16) - 1,
    autoShrunk: fontSize < Math.max(8, Number(layer.fontSize) || 16) - 1,
  }
}
