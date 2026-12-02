// Shared, framework-free prompt interpretation helpers used by both the
// browser context builder and the backend Gemini planner.

const BRIEF_UNSAFE =
  /(https?:\/\/|www\.|\b(?:javascript|data|file|vbscript):|\.\.?\/|[A-Za-z]:[\\/]|(?:^|\s)[\\/][A-Za-z]|\b(?:function|eval|import|export)\s*[({]|\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=|\$\{|\{\{|<|>)/i

function replaceControlCharacters(value) {
  return Array.from(value)
    .map((character) => {
      const code = character.codePointAt(0)
      return code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31)
        ? ' '
        : character
    })
    .join('')
}

const GENERIC_ASSET_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'for',
  'with',
  'using',
  'image',
  'images',
  'illustration',
  'illustrations',
  'graphic',
  'graphics',
  'photo',
  'photograph',
  'picture',
  'artwork',
  'poster',
  'design',
  'showing',
  'featuring',
])

const TOPIC_NOISE = /\b(?:poster|banner|flyer|graphic|artwork|design|story)\b/gi
const INSTRUCTION_WORDS =
  /\b(?:color|colors|colour|colours|palette|image|illustration|graphic|heading|headline|font|size|large|small|dominant|bold|style|mood|background|layout|align(?:ment)?|text|using|with|showing|featuring|create|design|make|generate)\b/i

// These are document labels, not semantic subjects. They may be useful as a
// last-resort display fallback, but must never be treated as an interpreted
// topic when a real subject can be recovered from the original prompt.
const GENERIC_TOPICS = new Set([
  'poster', 'banner', 'flyer', 'graphic', 'artwork', 'design', 'story',
  'image', 'picture', 'untitled', 'story', 'social story', 'slide',
])

export function cleanBriefText(value, max = 120) {
  if (typeof value !== 'string') return ''
  const cleaned = replaceControlCharacters(value).replace(/[`\r\n\t]/g, ' ')
  if (BRIEF_UNSAFE.test(cleaned)) return ''
  return cleaned.replace(/\s+/g, ' ').trim().slice(0, max)
}

export function cleanPromptLine(value, max = 240) {
  if (typeof value !== 'string') return ''
  const cleaned = Array.from(value)
    .map((character) => {
      const code = character.codePointAt(0)
      if (code < 32 || character === '<' || character === '>') return ' '
      if (character === '`') return ''
      return character
    })
    .join('')
  return cleaned.replace(/\s+/g, ' ').trim().slice(0, max)
}

export function cleanMultilineText(value, max = 500) {
  if (typeof value !== 'string') return ''
  const lines = value
    .split(/\r?\n/)
    .map((line) => cleanPromptLine(line))
    .filter(Boolean)
  let remaining = max
  const kept = []
  for (const line of lines) {
    if (remaining <= 0) break
    const next = line.slice(0, remaining)
    kept.push(next)
    remaining -= next.length
  }
  return kept.join('\n')
}

function normalizeEnum(value, allowed, fallback = 'unspecified') {
  return allowed.includes(value) ? value : fallback
}

function normalizeEmphasis(value, fallback = 'unspecified') {
  return normalizeEnum(
    typeof value === 'string' ? value.toLowerCase() : null,
    ['small', 'normal', 'large', 'dominant', 'unspecified'],
    fallback,
  )
}

function detectPaletteHint(text) {
  const value = text.toLowerCase()
  const patterns = [
    [/mint\s+green|\bmint\b|fresh\s+green/i, 'mint green'],
    [/sage\s+green|\bsage\b|soft\s+green/i, 'sage green'],
    [/navy\s+blue|\bnavy\b|dark\s+blue|deep\s+blue/i, 'navy blue'],
    [/monochrome|black\s+and\s+white|grayscale|grey\s+scale/i, 'monochrome'],
    [/peach|warm\s+coral/i, 'peach'],
    [/\bgreen\b/i, 'green'],
    [/\bblue\b/i, 'blue'],
  ]
  for (const [pattern, hint] of patterns) {
    if (pattern.test(value)) return hint
  }
  return null
}

function trimSubjectPhrase(value) {
  return cleanBriefText(value, 80)
    .replace(/^(?:a|an|the|some)\s+/i, '')
    .replace(/\b(?:illustration|image|graphic|picture|photo|artwork)\b/gi, '')
    .replace(/\s+(?:for|in)\s+(?:the\s+)?(?:poster|design|banner)\b.*$/i, '')
    .replace(/[.,!?;:]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function detectAssetSubject(lines) {
  const text = lines.join('\n')
  const patterns = [
    /^\s*(?:image|illustration|picture|photo|graphic|artwork|visual)\s*:\s*(.+)$/im,
    /\b(?:image|illustration|picture|photo|graphic|artwork)\s+(?:of|showing|featuring)\s+([^.,!?;\n]+)/i,
    /\busing\s+(?:an?\s+)?([^.,!?;\n]+?)\s+(?:illustration|image|graphic|artwork|photo)\b/i,
    /\bwith\s+(?:an?\s+)?([^.,!?;\n]+?)\s+(?:illustration|image|graphic|artwork)\b/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (!match) continue
    const raw = match[1]
    // "dark blue colors and a computer chip" -> "computer chip".
    const segments = raw.split(/\s+and\s+/i)
    const candidate = trimSubjectPhrase(segments[segments.length - 1])
    const tokens = keywordTokens(candidate)
    if (tokens.length && !tokens.every((token) => ['large', 'small'].includes(token))) {
      return candidate.slice(0, 60)
    }
  }
  return null
}

function detectExplicitText(lines) {
  const labels = {
    headline: 'headline',
    heading: 'headline',
    title: 'headline',
    supportingtext: 'supportingText',
    description: 'supportingText',
    copy: 'supportingText',
    category: 'category',
  }
  const result = { headline: null, supportingText: null, category: null }
  for (const line of lines) {
    const match = line.match(/^\s*([a-z\s]+)\s*:\s*(.+)$/i)
    if (!match) continue
    const key = labels[match[1].toLowerCase().replace(/\s+/g, '')]
    if (!key || result[key]) continue
    const value = cleanBriefText(match[2], key === 'category' ? 60 : 120)
    if (!value || INSTRUCTION_WORDS.test(value)) continue
    result[key] = value
  }
  return result
}

function detectAlignment(text) {
  const match = text.match(
    /\b(?:align(?:ed|ment)?\s+(?:to\s+the\s+)?(left|center|centre|right)|(left|center|centre|right)\s+align(?:ed|ment)?)\b/i,
  )
  if (!match) return 'unspecified'
  const value = (match[1] || match[2] || '').toLowerCase()
  return value.startsWith('cent') ? 'center' : value
}

export function parsePromptHints(prompt, style = 'auto') {
  const rawText = typeof prompt === 'string' ? prompt : ''
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => cleanPromptLine(line))
    .filter(Boolean)
  const text = lines.join('\n')
  const lower = text.toLowerCase()

  const headlineEmphasis = /\b(?:dominant|large|big|huge)\s+(?:heading|headline|title)\b|\b(?:heading|headline|title)\s+(?:dominant|large|big)\b/i.test(
    lower,
  )
    ? 'large'
    : /\bsmall\s+(?:heading|headline|title)\b/i.test(lower)
      ? 'small'
      : 'unspecified'
  const illustrationEmphasis = /\b(?:dominant|large|big|huge)\s+(?:image|illustration|picture|graphic)\b|\b(?:image|illustration)\s+(?:dominant|large|big)\b/i.test(
    lower,
  )
    ? 'large'
    : /\bsmall\s+(?:image|illustration)\b/i.test(lower)
      ? 'small'
      : 'unspecified'

  return {
    lines,
    paletteHint: detectPaletteHint(text),
    assetSubject: detectAssetSubject(lines),
    headlineEmphasis,
    illustrationEmphasis,
    alignmentHint: detectAlignment(text),
    explicitText: detectExplicitText(lines),
    style: normalizeEnum(
      style,
      ['auto', 'minimal', 'editorial', 'bold-typography', 'playful', 'corporate'],
      'auto',
    ),
  }
}

function keywordTokens(value) {
  if (typeof value !== 'string') return []
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !GENERIC_ASSET_WORDS.has(token))
}

function haystackFor(asset) {
  const values = [
    asset?.name,
    asset?.subject,
    asset?.description,
    asset?.category,
    ...(Array.isArray(asset?.aliases) ? asset.aliases : []),
    ...(Array.isArray(asset?.tags) ? asset.tags : []),
  ]
  return values.filter((value) => typeof value === 'string').join(' ').toLowerCase()
}

export function scoreAssetRelevance(asset, subject) {
  const tokens = keywordTokens(subject)
  if (!tokens.length) return 0
  const haystack = haystackFor(asset)
  const phrase = tokens.join(' ')
  let score = 0
  if (haystack.includes(phrase)) score += 4
  tokens.forEach((token) => {
    if (new RegExp(`\\b${token}\\b`).test(haystack)) score += 2
  })
  const aliases = (Array.isArray(asset?.aliases) ? asset.aliases : []).map((alias) =>
    String(alias).toLowerCase().trim(),
  )
  if (aliases.includes(phrase)) score += 6
  const excluded = (Array.isArray(asset?.notSubjects) ? asset.notSubjects : []).map((item) =>
    String(item).toLowerCase().trim(),
  )
  if (excluded.some((item) => item === phrase || haystack.includes(item))) score -= 12
  return score
}

export function matchesAssetSubject(asset, subject) {
  return scoreAssetRelevance(asset, subject) >= 2
}

function titleCaseTopic(value) {
  const small = new Set(['a', 'an', 'and', 'of', 'the', 'for', 'in', 'to'])
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      if (/^[A-Z0-9]{2,}$/.test(word)) return word
      if (index > 0 && small.has(word.toLowerCase())) return word.toLowerCase()
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

function isGenericTopic(value) {
  return GENERIC_TOPICS.has(String(value || '').trim().toLowerCase())
}

function isValidTopic(value, prompt) {
  const topic = cleanBriefText(value, 80)
  if (!topic || topic.length > 80) return false
  if (/\b(?:https?|www\.|javascript|data:|file:)\b/i.test(topic)) return false
  // A short prompt can itself be the genuine subject (for example
  // "Artificial intelligence"). Only reject an exact prompt copy when the
  // prompt is a multi-line brief or clearly contains design instructions; the
  // instruction-word and length checks below still protect those cases.
  const promptCopy = Boolean(
    prompt &&
      topic.toLowerCase() === cleanMultilineText(prompt, 500).replace(/\s+/g, ' ').toLowerCase(),
  )
  if (promptCopy && (/\n/.test(String(prompt)) || INSTRUCTION_WORDS.test(prompt))) {
    return false
  }
  const words = topic.split(/\s+/).filter(Boolean)
  if (!words.length || words.length > 8) return false
  if (INSTRUCTION_WORDS.test(topic)) return false
  if (isGenericTopic(topic)) return false
  return true
}

function semanticTopic(value, prompt) {
  if (!isValidTopic(value, prompt)) return null
  return titleCaseTopic(cleanBriefText(value, 80))
}

function deriveTopicFromPrompt(prompt) {
  const lines = cleanMultilineText(prompt, 500).split('\n').filter(Boolean)
  const instructionLine =
    /^\s*(?:color|colour|palette|image|illustration|picture|photo|graphic|heading|headline|title\s+size|font|size|style|mood|background|layout|align|large|small|make|use)\b/i
  const contentLines = lines.filter((line) => !instructionLine.test(line))
  const source = (contentLines.length ? contentLines : lines).join(' ')
  const about = source.match(/\b(?:about|regarding)\s+([^.,!?;:\n]+)/i)

  let candidate = ''
  if (about) {
    candidate = about[1]
      .replace(/\s+(?:using|with|showing|featuring)\b.*$/i, '')
      .replace(/\s+and\s+(?:dark|light|mint|navy|large|small)\b.*$/i, '')
      .trim()
  } else {
    candidate = source
      .replace(/^\s*(?:create|design|make|generate|build|produce|draft)\s+(?:a|an|the)?\s*/i, '')
      .replace(TOPIC_NOISE, ' ')
      .split(/\s+(?:using|with|showing|featuring)\s+/i)[0]
      .replace(/[.,!?;:]+$/, '')
      .trim()
  }
  return cleanBriefText(candidate, 80)
}

/**
 * Resolve a semantic subject without copying design instructions into it.
 * Returns null when no reliable subject is available so callers can report
 * that honestly instead of inventing "Poster".
 */
export function resolveTopic(prompt, ...candidates) {
  for (const candidate of candidates) {
    const resolved = semanticTopic(candidate, prompt)
    if (resolved) return resolved
  }
  return semanticTopic(deriveTopicFromPrompt(prompt), prompt)
}

export function deriveTopic(prompt, briefTopic, contentTopic) {
  return resolveTopic(prompt, briefTopic, contentTopic) || 'Poster'
}

function catalogEntries(catalog) {
  if (Array.isArray(catalog)) return catalog
  if (catalog && typeof catalog === 'object') {
    return Object.entries(catalog).map(([id, palette]) => ({ ...palette, id }))
  }
  return []
}

export function mapPaletteHintToId(hint, catalog) {
  const text = cleanBriefText(hint, 80).toLowerCase()
  if (!text) return null
  const entries = catalogEntries(catalog)

  const exact = entries.find(
    (palette) =>
      typeof palette?.label === 'string' && palette.label.toLowerCase() === text,
  )
  if (exact?.id) return exact.id

  const hinted = entries.find((palette) =>
    [palette?.id, ...(Array.isArray(palette?.colorHints) ? palette.colorHints : []), ...(Array.isArray(palette?.tags) ? palette.tags : [])]
      .filter((value) => typeof value === 'string')
      .some((value) => value.toLowerCase() === text),
  )
  if (hinted?.id) return hinted.id

  const patterns = [
    [/mint|fresh\s+green/i, 'mint'],
    [/sage|soft\s+green/i, 'sage'],
    [/navy|dark\s+blue|deep\s+blue/i, 'navy'],
    [/monochrome|black\s+and\s+white|grayscale/i, 'mono'],
    [/peach|warm\s+coral/i, 'peach'],
  ]
  for (const [pattern, id] of patterns) {
    if (pattern.test(text) && entries.some((palette) => palette?.id === id)) return id
  }
  return null
}

export function normalizeEmphasisValue(value, fallback = 'unspecified') {
  return normalizeEmphasis(value, fallback)
}

export function normalizeBriefEnum(value, allowed, fallback = 'unspecified') {
  return normalizeEnum(value, allowed, fallback)
}
