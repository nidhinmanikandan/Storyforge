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

export function fittedFontSize(layer) {
  const requested = Math.max(8, Number(layer.fontSize) || 16)
  if (!layer.autoFit) return requested

  let size = requested
  const lineHeight = Math.max(1, Number(layer.lineHeight) || 1.2)
  const spacing = Math.max(0, Number(layer.letterSpacing) || 0)

  for (let attempt = 0; attempt < 18; attempt += 1) {
    const usableWidth = Math.max(20, layer.width - spacing * 2)
    const maxChars = Math.max(4, Math.floor(usableWidth / (size * 0.54)))
    const lines = wrapLines(layer.text, maxChars)
    const estimatedHeight = lines.length * size * lineHeight
    if (estimatedHeight <= layer.height) return size
    size = Math.max(8, size * 0.88)
  }
  return size
}

export function measureTextFit(layer) {
  const fontSize = fittedFontSize(layer)
  const lineHeight = Math.max(1, Number(layer.lineHeight) || 1.2)
  const spacing = Math.max(0, Number(layer.letterSpacing) || 0)
  const usableWidth = Math.max(20, layer.width - spacing * 2)
  const maxChars = Math.max(4, Math.floor(usableWidth / (fontSize * 0.54)))
  const lines = wrapLines(layer.text, maxChars)
  const estimatedHeight = lines.length * fontSize * lineHeight

  return {
    fontSize,
    estimatedHeight,
    lineCount: lines.length,
    fits: estimatedHeight <= Math.max(1, layer.height) + 1,
  }
}
