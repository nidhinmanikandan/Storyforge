// StoryStudio Phase 6B — deterministic local design engine.
//
// Stage 1: the existing Phase 6A planner applies content, palette, assets,
//          typography and protection.
// Stage 2: this engine calculates adaptive geometry, curated artwork colors and
//          editable decorations locally, then validates and scores the result.
//
// No React state is mutated here and no Gemini request is made.

import { DEFAULT_AUTOMATION_SETTINGS } from '../data/aiDesignMetadata.js'
import { getContentRole } from '../data/contentRoles.js'
import { palettes } from '../data/templates.js'
import { applyAiDesignPlan } from '../utils/aiDesignUtils.js'
import { resolveTopic } from '../../shared/creativePrompt.js'
import { CANVAS, COMPOSITION_LABELS, getPaletteRoles } from './designTokens.js'
import { selectComposition, isScientificTopic } from './compositionSelector.js'
import { applyLayoutSpec } from './layoutEngine.js'
import {
  applyPaletteAwareArtwork,
  describeHero,
  heroAspectRatio,
  rankAssets,
} from './assetStyling.js'
import { applyDecorations, describeDecorations } from './decorationEngine.js'
import { applyProceduralPalette, describeProceduralGraphics } from './proceduralGraphics.js'
import { repairLayout } from './layoutRepair.js'
import { validateDesign } from './designValidator.js'
import { scoreDesign } from './designScoring.js'

function briefOf(plan) {
  return plan?.creativeBrief && typeof plan.creativeBrief === 'object' ? plan.creativeBrief : null
}

function findText(design, role) {
  return (design?.layers || []).find((layer) => layer?.type === 'text' && getContentRole(layer) === role)
}

function paletteLabel(design) {
  const palette = palettes[design?.palette]
  return palette?.label || design?.palette || 'Unchanged'
}

function summarizeDecorations(design, settings) {
  if (!settings.selectAssets || !settings.selectTemplate) return []
  return describeDecorations(design)
}

export function applyIntelligentDesign({
  design,
  plan,
  settings = {},
  style = 'auto',
  prompt = '',
  assets = [],
  templates = [],
  canvas = CANVAS,
  variationSeed = 0,
  previousComposition = null,
} = {}) {
  const options = { ...DEFAULT_AUTOMATION_SETTINGS, ...(settings || {}) }
  const staged = applyAiDesignPlan({ design, plan, settings: options, templates, assets })
  const warnings = [...staged.warnings]
  const semanticTopic = resolveTopic(prompt, briefOf(plan)?.topic, plan?.content?.topic, staged.design?.topic)
  const summary = {
    ...staged.summary,
    interpretedTopic: semanticTopic || null,
    appliedComposition: null,
    compositionReason: null,
    adaptiveApplied: false,
    focalPoint: null,
    heroAsset: null,
    decorations: [],
    typographyStrategy: 'Preserved',
    proceduralGraphics: [],
    visualRoles: [],
    validationWarnings: [],
    qualityScore: null,
  }

  if (!options.selectTemplate) {
    summary.typographyStrategy = options.customizeTypography
      ? 'Preserved (adaptive composition disabled)'
      : 'Preserved (typography automation disabled)'
    warnings.push('Adaptive composition was not applied because template automation is disabled; existing geometry was kept.')
    if (briefOf(plan)?.composition) {
      warnings.push('The AI composition recommendation could not be applied because template automation is disabled.')
    }
    const stagedValidation = validateDesign({ design: staged.design, baseDesign: design, settings: options, assets, canvas })
    summary.validationWarnings = stagedValidation.warnings
    summary.qualityScore = scoreDesign({ design: staged.design, assets, validation: stagedValidation }).overall
    return {
      design: staged.design,
      assetsToAdd: staged.assetsToAdd,
      summary,
      warnings,
      validation: stagedValidation,
      score: summary.qualityScore,
      composition: null,
      appliedDecisions: summary,
    }
  }

  const brief = briefOf(plan)
  const heading = findText(staged.design, 'title')
  const body = findText(staged.design, 'description')
  const category = findText(staged.design, 'category')
  const topicText =
    semanticTopic || brief?.topic || plan?.content?.topic || staged.design?.topic || topicOf(staged.design) || 'Poster'
  const explicit = brief?.requirements?.explicit || {}
  const inferred = brief?.requirements?.inferred || {}
  const headlineEmphasis = inferred.headlineEmphasis || explicit.headlineEmphasis || 'unspecified'
  const focus = brief?.primaryFocus || inferred.primaryFocus || 'unspecified'
  const topicHaystack = `${topicText} ${staged.design?.category || ''} ${staged.design?.description || ''}`
  const scientificTopic = isScientificTopic(topicHaystack)
  const atmosphericTopic = /ozone|atmospher|ultraviolet|\buv\b/i.test(topicHaystack)

  const selection = selectComposition({
    plan,
    style,
    title: heading?.text || staged.design?.title || plan?.content?.title || '',
    description: body?.text || staged.design?.description || plan?.content?.description || '',
    category: category?.text || staged.design?.category || '',
    topic: topicText,
    aspectRatio: heroAspectRatio(staged.design, assets),
    fontFamily: heading?.fontFamily,
    fontWeight: heading?.fontWeight,
    lineHeight: heading?.lineHeight,
    letterSpacing: heading?.letterSpacing,
    textTransform: heading?.textTransform,
    emphasis: headlineEmphasis === 'dominant' ? 'dominant' : headlineEmphasis === 'large' ? 'large' : 'unspecified',
    alignmentHint: explicit.alignmentHint || inferred.alignmentHint || 'unspecified',
    primaryFocus: focus,
    styleId: style,
    scientificTopic,
    variationSeed,
    previousComposition,
  })

  const spec = selection.candidates.find((candidate) => candidate.id === selection.id)?.spec
  const roles = getPaletteRoles(staged.design?.palette)
  const warningsFromLayout = []
  let next = applyLayoutSpec({
    design: staged.design,
    spec,
    settings: options,
    warnings: warningsFromLayout,
  })
  warnings.push(...warningsFromLayout)

  const recolorWarnings = []
  next = applyPaletteAwareArtwork({
    design: next,
    assets,
    settings: options,
    roles,
    warnings: recolorWarnings,
  })
  warnings.push(...recolorWarnings)

  const decorationWarnings = []
  const decorated = applyDecorations({
    design: next,
    spec,
    settings: options,
    roles,
    scientificTopic,
    atmosphericTopic,
    topic: semanticTopic || topicText,
    category: staged.design?.category || '',
    description: body?.text || staged.design?.description || '',
    direction:
      staged.summary?.creativeDirection ||
      [brief?.mood, brief?.visualConcept].filter(Boolean).join(' · ') ||
      '',
    style,
    variant: Number(variationSeed) || 0,
    warnings: decorationWarnings,
  })
  next = decorated.design
  warnings.push(...decorationWarnings)
  if (options.selectPalette) next = applyProceduralPalette({ design: next, settings: options, roles })

  // Bounded local repair runs only when measured hard constraints fail and
  // only touches editable layers. Valid compositions pass through untouched.
  const repairWarnings = []
  const repair = repairLayout({
    design: next,
    settings: options,
    assets,
    canvas,
    warnings: repairWarnings,
  })
  next = repair.design
  warnings.push(...repairWarnings)
  if (repair.repaired) summary.repair = { attempts: repair.attempts, applied: true }

  const validation = validateDesign({ design: next, baseDesign: staged.design, settings: options, assets, canvas })
  warnings.push(...validation.warnings)
  const score = scoreDesign({
    design: next,
    spec,
    assets,
    validation,
    context: { style, scientificTopic },
  })

  if (validation.errors.length) {
    console.log('DEBUG_DESIGN_ERRORS', JSON.stringify(validation.errors))
    console.log('DEBUG_LAYERS', JSON.stringify(next.layers.filter((layer) => layer.type === 'text' || layer.role === 'illustration').map((layer) => ({ name: layer.name, role: layer.role, type: layer.type, x: layer.x, y: layer.y, w: layer.width, h: layer.height, text: String(layer.text || '').slice(0, 25) }))))
    warnings.push(...validation.errors)
    // A hard failure outranks score: prefer the last known-good document.
    const stagedValidation = validateDesign({
      design: staged.design,
      baseDesign: design,
      settings: options,
      assets,
      canvas,
    })
    if (!stagedValidation.errors.length) {
      warnings.push('Adaptive geometry failed validation, so the staged design was kept unchanged by the engine.')
      summary.validationWarnings = stagedValidation.warnings
      summary.qualityScore = scoreDesign({ design: staged.design, assets, validation: stagedValidation }).overall
      return {
        design: staged.design,
        assetsToAdd: staged.assetsToAdd,
        summary,
        warnings,
        validation: stagedValidation,
        score: summary.qualityScore,
        composition: null,
        appliedDecisions: summary,
      }
    }
    warnings.push('The generated design failed validation, so the original document was kept unchanged.')
    const originalValidation = validateDesign({
      design,
      baseDesign: design,
      settings: options,
      assets,
      canvas,
    })
    summary.validationWarnings = originalValidation.warnings
    summary.qualityScore = scoreDesign({ design, assets, validation: originalValidation }).overall
    return {
      design,
      assetsToAdd: staged.assetsToAdd,
      summary,
      warnings,
      validation: originalValidation,
      score: summary.qualityScore,
      composition: null,
      appliedDecisions: summary,
    }
  }

  const hero = describeHero(next, assets)
  const decorations = summarizeDecorations(next, options)
  summary.composition = `${COMPOSITION_LABELS[selection.id] || selection.id} (applied)`
  summary.compositionId = selection.id
  summary.compositionReason = selection.reason
  summary.appliedComposition = selection.id
  summary.adaptiveApplied = true
  summary.focalPoint = spec.focalPoint
  summary.heroAsset = hero?.name || null
  summary.decorations = decorations
  summary.proceduralGraphics = describeProceduralGraphics(next)
  summary.visualRoles = Object.keys(spec.hierarchy || {}).filter((role) =>
    ['primary-focal-point', 'secondary-focal-point', 'supporting-content'].includes(role),
  )
  summary.typographyStrategy = options.customizeTypography
    ? `${spec.typographyStrategy || 'Constrained sans hierarchy'} (applied)`
    : 'Preserved (typography automation disabled)'
  summary.validationWarnings = validation.warnings
  summary.qualityScore = score.overall
  summary.paletteLabel = paletteLabel(next)
  if (hero?.assetId) summary.assetIds = [...new Set([...(summary.assetIds || []), hero.assetId])]

  if (!options.customizeTypography && headlineEmphasis === 'large') {
    warnings.push('Large heading was requested, but typography automation is disabled; the existing font size was kept.')
  }
  if (!options.customizeTypography && selection.id === 'bold-typography') {
    warnings.push('Bold typography composition was applied through geometry; typography properties were preserved.')
  }

  return {
    design: next,
    assetsToAdd: staged.assetsToAdd,
    summary,
    warnings: [...new Set(warnings)],
    validation,
    score: score.overall,
    scoreBreakdown: score.breakdown,
    composition: {
      id: selection.id,
      name: COMPOSITION_LABELS[selection.id] || selection.id,
      reason: selection.reason,
      focalPoint: spec.focalPoint,
      alignment: spec.alignment,
      hierarchy: spec.hierarchy || null,
      typographyStrategy: spec.typographyStrategy || null,
    },
    appliedDecisions: summary,
  }
}

function topicOf(design) {
  return (design?.layers || [])
    .filter((layer) => getContentRole(layer) === 'topic')
    .map((layer) => layer.text)
    .find(Boolean) || null
}

export { rankAssets, isScientificTopic }
export default applyIntelligentDesign
