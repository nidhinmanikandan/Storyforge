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
    ? spec.id === 'bold-typography' ? 1 : 0.6
    : 0.85

  return (
    zoneFit * 0.2 +
    titleFit * 0.2 +
    bodyFit * 0.15 +
    hierarchy * 0.15 +
    heroProminence * 0.12 +
    alignmentBonus * 0.06 +
    focusBonus * 0.05 +
    scienceBonus * 0.04 +
    longHeadlineBonus * 0.03
  )
}

export function buildCandidates(context) {
  return COMPOSITION_IDS.map((id) => {
    const spec = buildLayoutSpec({
      compositionId: id,
      content: {
        title: context.title,
        description: context.description,
        category: context.category,
        topic: context.topic,
      },
      hero: { aspectRatio: context.aspectRatio },
      style: context.textStyle || {},
      options: {
        emphasis: context.emphasis,
        alignmentHint: context.alignmentHint,
        scientificTopic: context.scientificTopic,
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

  if (!chosen) {
    const ranked = [...candidates].sort((a, b) => b.score - a.score)
    const best = ranked[0]
    // Purely visual variations rotate among strong candidates instead of
    // regenerating content or calling Gemini again.
    const seed = Number(context.variationSeed) || 0
    if (seed > 0 && ranked.length > 1) {
      const close = ranked.filter((candidate) => candidate.score >= best.score - 0.08)
      const rotated = close[seed % close.length]
      chosen = rotated || best
      chosen.reason = 'local visual variation'
    } else {
      chosen = best
      chosen.reason = 'local composition scoring'
    }
  }

  if (context.previousComposition && context.variationSeed > 0 && candidates.length > 1) {
    const ranked = [...candidates].sort((a, b) => b.score - a.score)
    const alternative = ranked.find(
      (candidate) => candidate.id !== context.previousComposition && candidate.score >= ranked[0].score - 0.1,
    )
    if (alternative) {
      chosen = alternative
      chosen.reason = 'alternate local composition'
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
