// Deterministic, local composition selection. No additional Gemini calls are made.

import { COMPOSITION_IDS, COMPOSITION_LABELS, SAFE, CANVAS, clamp } from './designTokens.js'
import { buildLayoutSpec } from './compositionRules.js'
import { measureTextBlock } from './textMeasurement.js'

const BRIEF_COMPOSITION_MAP = {
  'typography-first': 'bold-typography',
  'image-first': 'image-dominant',
  centered: 'bold-typography',
  editorial: 'minimal-editorial',
  split: 'minimal-editorial',
  minimal: 'minimal-editorial',
  auto: null,
}

const STYLE_COMPOSITION_MAP = {
  auto: null,
  minimal: 'minimal-editorial',
  editorial: 'minimal-editorial',
  'bold-typography': 'bold-typography',
  playful: 'bold-typography',
  corporate: 'technical',
}

export function isScientificTopic(text = '') {
  const value = String(text || '').toLowerCase()
  return /ozone|atmospher|ultraviolet|\buv\b|climate|science|scientific|atom|molecule|satellite|technology|artificial intelligence|\bai\b|physics/.test(
    value,
  )
}

function brief(plan) {
  return plan?.creativeBrief && typeof plan.creativeBrief === 'object' ? plan.creativeBrief : null
}

function preferredComposition(plan, style, hints) {
  const source = brief(plan)
  const explicit = source?.requirements?.explicit || {}
  const inferred = source?.requirements?.inferred || {}
  const fromBrief =
    BRIEF_COMPOSITION_MAP[source?.composition] ||
    BRIEF_COMPOSITION_MAP[inferred.composition] ||
    BRIEF_COMPOSITION_MAP[explicit.composition] ||
    null
  const fromStyle = STYLE_COMPOSITION_MAP[style] || null
  const focus = source?.primaryFocus || inferred.primaryFocus || hints.primaryFocus || 'unspecified'
  const fromFocus =
    focus === 'illustration' ? 'image-dominant' : focus === 'headline' ? 'bold-typography' : null

  if (fromBrief) return { id: fromBrief, reason: 'creative brief composition', strength: 3 }
  if (fromStyle) return { id: fromStyle, reason: 'selected design style', strength: 2 }
  if (hints.explicitComposition) {
    return { id: hints.explicitComposition, reason: 'explicit composition request', strength: 3 }
  }
  if (fromFocus) return { id: fromFocus, reason: 'creative brief focal point', strength: 1 }
  return null
}

function zoneInside(zone) {
  if (!zone) return true
  return (
    zone.x >= SAFE.left - 16 &&
    zone.y >= SAFE.top - 16 &&
    zone.x + zone.width <= CANVAS.width - SAFE.left + 16 &&
    zone.y + zone.height <= CANVAS.height - 80 &&
    zone.width > 40 &&
    zone.height > 16
  )
}

const MAX_LOCAL_CANDIDATES = 6

function candidateIds(context, preferred) {
  let ordered
  if (context.scientificTopic) {
    ordered = ['technical', 'swiss-grid', 'image-dominant', 'bold-typography', 'split-composition', 'abstract-geometric']
  } else if (context.primaryFocus === 'illustration') {
    ordered = ['image-dominant', 'split-composition', 'minimal-premium', 'asymmetric-editorial', 'technical', 'swiss-grid']
  } else {
    ordered = ['bold-typography', 'asymmetric-editorial', 'swiss-grid', 'minimal-premium', 'image-dominant', 'split-composition']
  }
  if (context.style === 'minimal') {
    ordered = ['minimal-premium', 'minimal-editorial', 'swiss-grid', 'split-composition', 'image-dominant', 'bold-typography']
  }
  const ids = []
  if (preferred?.id) ids.push(preferred.id)
  ordered.forEach((id) => {
    if (ids.length < MAX_LOCAL_CANDIDATES && !ids.includes(id)) ids.push(id)
  })
  COMPOSITION_IDS.forEach((id) => {
    if (ids.length < 4 && !ids.includes(id)) ids.push(id)
  })
  return ids.slice(0, MAX_LOCAL_CANDIDATES)
}

export function scoreSpec(spec, context = {}) {
  const { zones, typeScale } = spec
  const titleStyle = {
    fontFamily: context.fontFamily || 'Inter, sans-serif',
    fontSize: typeScale.headline,
    fontWeight: context.fontWeight || 800,
    lineHeight: context.lineHeight || 1.1,
    letterSpacing: context.letterSpacing || 0,
    textTransform: context.textTransform || 'none',
  }
  const title = measureTextBlock(context.title || '', zones.headline.width, titleStyle)
  const bodyStyle = { ...titleStyle, fontSize: typeScale.body, fontWeight: 400, lineHeight: 1.45 }
  const body = measureTextBlock(context.description || '', zones.body.width, bodyStyle)

  const zoneFit = [zones.headline, zones.body, zones.hero].every(zoneInside) ? 1 : 0
  const titleFit = title.height <= zones.headline.height + 4 && zones.headline.fits !== false ? 1 : 0.35
  const bodyFit = body.height <= zones.body.height + 4 && zones.body.fits !== false ? 1 : 0.5
  const hierarchy = clamp((typeScale.headline - typeScale.body) / 100, 0, 1)
  const heroArea = zones.hero ? (zones.hero.width * zones.hero.height) / (CANVAS.width * CANVAS.height) : 0
  const heroProminence = clamp((heroArea - 0.12) / 0.2, 0, 1)
  const alignmentBonus = context.alignmentHint && context.alignmentHint !== 'unspecified'
    ? spec.alignment === context.alignmentHint ? 1 : 0.55
    : 0.8
  const focusBonus = context.primaryFocus === spec.focalPoint ? 1 : 0.65
  const scienceBonus = context.scientificTopic
    ? spec.id === 'technical' ? 1 : spec.id === 'image-dominant' ? 0.8 : 0.5
    : spec.id === 'technical' ? 0.6 : 1
  const headlineLength = [...String(context.title || '')].length
  const longHeadlineBonus = headlineLength > 34
    ? ['bold-typography', 'asymmetric-editorial', 'swiss-grid'].includes(spec.id) ? 1 : 0.6
    : 0.85
  const suitability = context.style === 'minimal'
    ? ['minimal-premium', 'minimal-editorial'].includes(spec.id) ? 1 : 0.55
    : context.style && context.style !== 'auto' && preferredComposition({ creativeBrief: { composition: null } }, context.style, context)?.id === spec.id
      ? 1
      : 0.85

  return (
    zoneFit * 0.18 +
    titleFit * 0.18 +
    bodyFit * 0.13 +
    hierarchy * 0.13 +
    heroProminence * 0.1 +
    alignmentBonus * 0.05 +
    focusBonus * 0.06 +
    scienceBonus * 0.05 +
    longHeadlineBonus * 0.04 +
    suitability * 0.08
  )
}

export function buildCandidates(context) {
  const preferred = preferredComposition(context.plan, context.style, context)
  const variant = Number(context.variationSeed) || 0
  return candidateIds(context, preferred).map((id) => {
    const spec = buildLayoutSpec({
      compositionId: id,
      content: {
        title: context.title,
        description: context.description,
        category: context.category,
        topic: context.topic,
      },
      hero: { aspectRatio: context.aspectRatio },
      // Measure with the staged layer's real font properties, not defaults.
      // The layout engine later uses the same family, weight and line-height.
      style: {
        fontFamily: context.fontFamily,
        fontWeight: context.fontWeight,
        lineHeight: context.lineHeight,
        letterSpacing: context.letterSpacing,
        textTransform: context.textTransform,
        ...(context.textStyle || {}),
        styleId: context.style,
      },
      options: {
        emphasis: context.emphasis,
        alignmentHint: context.alignmentHint,
        scientificTopic: context.scientificTopic,
        primaryFocus: context.primaryFocus,
        styleId: context.style,
        variant,
      },
    })
    return { id, name: COMPOSITION_LABELS[id], spec, score: scoreSpec(spec, context) }
  })
}

export function selectComposition(context = {}) {
  const candidates = buildCandidates(context)
  const preferred = preferredComposition(context.plan, context.style, context)
  let chosen = null

  if (preferred) {
    const match = candidates.find((candidate) => candidate.id === preferred.id)
    if (match) {
      chosen = match
      chosen.reason = preferred.reason
    }
  }

  const seed = Number(context.variationSeed) || 0
  if (!chosen) {
    const ranked = [...candidates].sort((a, b) => b.score - a.score)
    chosen = ranked[0]
    chosen.reason = 'local composition scoring'
  }

  if (seed > 0 && candidates.length > 1) {
    // Purely visual variations rotate deterministic candidate order. The seed
    // is local only; it never changes content or triggers another API request.
    const ranked = [...candidates].sort((a, b) => b.score - a.score)
    const pool = ranked.filter((candidate) => candidate.score >= ranked[0].score - 0.25)
    const rotation = chosen && !pool.includes(chosen)
      ? [chosen, ...pool.filter((candidate) => candidate !== chosen)]
      : pool
    const offset = (seed - 1) % rotation.length
    const next = rotation[offset]
    if (context.previousComposition && next.id === context.previousComposition && rotation.length > 1) {
      const alternative = rotation[(offset + 1) % rotation.length]
      chosen = alternative
      chosen.reason = 'alternate local composition'
    } else if (next.id !== chosen?.id) {
      chosen = next
      chosen.reason = 'alternate local composition'
    } else {
      chosen.reason = 'local visual variation'
    }
  }

  return {
    id: chosen.id,
    name: chosen.name,
    reason: chosen.reason,
    score: chosen.score,
    candidates: candidates.map(({ id, name, score, spec }) => ({ id, name, score, spec })),
  }
}

export { STYLE_COMPOSITION_MAP, BRIEF_COMPOSITION_MAP }
