// Local semantic relationships between a subject, creative direction and
// restrained procedural graphics. No decoration is added merely to fill space.

import { CANVAS, SAFE, clamp } from './designTokens.js'
import { createProceduralLayer, defaultPatternParams } from './proceduralGraphics.js'

const SEMANTIC_PATTERNS = [
  {
    tags: ['ozone', 'atmospher', 'ultraviolet', 'uv'],
    patterns: ['concentric-rings', 'dashed-orbit'],
  },
  {
    tags: ['artificial intelligence', '\\bai\\b', 'comput', 'microchip', 'circuit', 'technology', 'processor'],
    patterns: ['circuit-paths', 'geometric-grid'],
  },
  {
    tags: ['ocean', 'water', 'wave', 'marine', 'river'],
    patterns: ['wave-pattern'],
  },
  {
    tags: ['space', 'planet', 'orbit', 'satellite', 'galaxy'],
    patterns: ['dashed-orbit', 'dot-grid'],
  },
  {
    tags: ['mountain', 'travel', 'landscape', 'hiking', 'outdoors'],
    patterns: ['abstract-shapes'],
  },
  {
    tags: ['botanical', 'plant', 'leaf', 'garden', 'flower'],
    patterns: ['radial-pattern'],
  },
  {
    tags: ['network', 'community', 'connection', 'nodes'],
    patterns: ['dot-grid', 'circuit-paths'],
  },
]

export function subjectTags(text = '') {
  const value = String(text || '').toLowerCase()
  const tags = []
  SEMANTIC_PATTERNS.forEach(({ tags: ruleTags }) => {
    ruleTags.forEach((tag) => {
      if (tag.startsWith('\\b')) {
        if (new RegExp(tag).test(value)) tags.push(tag.replace(/\\b/g, ''))
      } else if (value.includes(tag)) {
        tags.push(tag)
      }
    })
  })
  return [...new Set(tags)]
}

export function selectSemanticPatterns({
  topic = '',
  category = '',
  description = '',
  direction = '',
  compositionId = '',
  style = 'auto',
  scientificTopic = false,
} = {}) {
  const haystack = `${topic} ${category} ${direction} ${description}`.toLowerCase()
  const matches = SEMANTIC_PATTERNS.filter((rule) =>
    rule.tags.some((tag) => (tag.startsWith('\\b') ? new RegExp(tag).test(haystack) : haystack.includes(tag))),
  )
  const patterns = []
  matches.forEach((rule) => rule.patterns.forEach((pattern) => {
    if (!patterns.includes(pattern)) patterns.push(pattern)
  }))

  if (!patterns.length && scientificTopic && compositionId === 'technical') {
    patterns.push('geometric-grid')
  }
  if (style === 'minimal' || style === 'minimal-premium') return []
  return patterns.slice(0, 2)
}

function overlapRatio(a, b) {
  if (![a.width, a.height, b.width, b.height].every((value) => Number.isFinite(value) && value > 0)) return 0
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= left || bottom <= top) return 0
  const smaller = Math.min(a.width * a.height, b.width * b.height)
  return smaller > 0 ? ((right - left) * (bottom - top)) / smaller : 0
}

function insideCanvas(box) {
  return (
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= CANVAS.width &&
    box.y + box.height <= CANVAS.height
  )
}

function regionFor(pattern, zones) {
  const hero = zones.hero
  const textZones = ['headline', 'body', 'category', 'topic'].map((key) => zones[key]).filter(Boolean)
  const candidates = []
  if (hero) {
    const padding = pattern === 'concentric-rings' || pattern === 'dashed-orbit' ? 64 : 24
    candidates.push({
      x: hero.x - padding,
      y: hero.y - padding,
      width: hero.width + padding * 2,
      height: hero.height + padding * 2,
      aroundHero: true,
    })
  }
  candidates.push(
    { x: SAFE.left, y: SAFE.bottom - 360, width: Math.round(SAFE.width * 0.34), height: 280 },
    { x: SAFE.right - 280, y: SAFE.top + 220, width: 260, height: 320 },
  )
  return candidates.find((box) => {
    if (!insideCanvas(box) || box.width < 80 || box.height < 80) return false
    return !textZones.some((zone) => overlapRatio(box, zone) > (box.aroundHero ? 0.1 : 0.16))
  }) || null
}

export function createSemanticGraphics({
  zones = {},
  patterns = [],
  roles = {},
  variant = 0,
  usedIds = new Set(),
} = {}) {
  const layers = []
  patterns.slice(0, 2).forEach((pattern, index) => {
    const box = regionFor(pattern, zones)
    if (!box) return
    const params = defaultPatternParams(pattern)
    if ('count' in params) params.count = clamp(params.count + (variant % 2), params.count - 1, params.count + 1)
    let id = `auto-graphic-${pattern}`
    let suffix = 0
    while (usedIds.has(id)) {
      suffix += 1
      id = `auto-graphic-${pattern}-${suffix}`
    }
    usedIds.add(id)
    layers.push(
      createProceduralLayer({
        id,
        name: `Auto ${pattern.replace(/-/g, ' ')}`,
        pattern,
        params,
        color: roles.secondary || roles.muted || roles.outline || '#8DA77D',
        accent: roles.accent || roles.primary || roles.outline || '#426B42',
        colorRole: index === 0 ? 'secondary' : 'muted',
        box,
        variant,
      }),
    )
  })
  return layers
}
