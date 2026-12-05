import { applyIntelligentDesign } from '../../../src/designEngine/index.js'
import { getContentRole, migrateDocumentContentRoles } from '../../../src/data/contentRoles.js'
import { builtInTemplates } from '../../../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../../../src/data/defaultLayers.js'
import { deepClone } from '../../../src/utils/templateUtils.js'
import {
  generateDesignPlan as defaultGenerateDesignPlan,
  generateStoryContent as defaultGenerateStoryContent,
} from '../gemini.js'
import { validateStoryJpeg } from '../storyImage.js'
import { buildAutomationDesignContext } from './designContext.js'
import { renderDesignToJpeg as defaultRenderDesignToJpeg } from './render.js'

const AUTO_PLAN_SETTINGS = {
  generateContent: false,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

const APPLY_SETTINGS = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

const FIXED_SETTINGS = {
  generateContent: true,
  selectTemplate: false,
  selectAssets: false,
  selectPalette: false,
  customizeTypography: false,
}

function designPrompt(content) {
  return [content.topic, content.title, content.description].filter(Boolean).join('\n')
}

function contentForTopic(content, topic) {
  const fields = ['category', 'title', 'description']
  if (!content || fields.some((field) => typeof content[field] !== 'string' || !content[field].trim())) {
    const error = new Error('Gemini returned incomplete Story content.')
    error.code = 'AUTOMATION_CONTENT_INCOMPLETE'
    throw error
  }
  return { ...content, topic }
}

function applyStoryContent(design, content) {
  if (!design || !Array.isArray(design.layers)) {
    const error = new Error('The design engine did not return a poster document.')
    error.code = 'AUTOMATION_POSTER_DOCUMENT_MISSING'
    throw error
  }

  const values = {
    topic: content.topic,
    category: content.category,
    title: content.title,
    description: content.description,
  }
  const layers = design.layers.map((layer) => {
    if (layer?.type !== 'text') return layer
    const role = getContentRole(layer)
    if (!role || role === 'static' || typeof values[role] !== 'string') return layer
    return { ...layer, text: values[role] }
  })

  for (const role of ['title', 'description']) {
    if (!layers.some((layer) => layer?.type === 'text' && getContentRole(layer) === role)) {
      const error = new Error(`The poster template has no ${role} text layer.`)
      error.code = 'AUTOMATION_CONTENT_LAYER_MISSING'
      throw error
    }
  }

  return { ...design, ...values, layers }
}

function topicVariationSeed(topic) {
  let hash = 2166136261
  for (const character of String(topic || '')) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const MAX_AUTO_ATTEMPTS = 6

function isAcceptedDesign(result, content) {
  const validation = result?.validation
  const errors = Array.isArray(validation?.errors) ? validation.errors : []
  if (errors.length > 0) return false
  // If the engine fell back to an unchanged/original design after adaptive failure,
  // do not silently publish a default-looking placeholder.
  if (result?.summary?.adaptiveApplied === false && result?.composition === null) return false
  const layers = Array.isArray(result?.design?.layers) ? result.design.layers : []
  const text = (role) =>
    layers.find((layer) => layer?.type === 'text' && getContentRole(layer) === role)?.text || ''
  if (content?.title && text('title') !== content.title) return false
  if (content?.description && text('description') !== content.description) return false
  if (content?.topic && text('topic') !== content.topic) return false
  return true
}

function compositionSignature(result) {
  const summary = result?.summary || {}
  return [
    summary.appliedComposition || result?.composition?.id || '',
    summary.templateId || '',
    summary.paletteId || result?.design?.palette || '',
    ...(Array.isArray(summary.assetIds) ? summary.assetIds : []),
  ].join('|')
}

function fixedTemplateResult({ content, template, prompt, variationSeed = 0, previousComposition = null }) {
  const design = migrateDocumentContentRoles(deepClone(template.document))
  const plan = {
    content,
    templateId: template.id,
    paletteId: design.palette || null,
    assetAssignments: [],
    typography: null,
    warnings: [],
    unmetRequirements: [],
    reasoningSummary: `Preserved the ${template.name} template.`,
  }
  return applyIntelligentDesign({
    design,
    plan,
    settings: FIXED_SETTINGS,
    style: template.style || 'auto',
    prompt,
    assets: [],
    templates: [template],
    variationSeed,
    previousComposition,
  })
}

function candidatePrevious(lastFailure) {
  return lastFailure?.candidate?.summary?.appliedComposition || null
}

/**
 * Generate one automated Story: Gemini content, then either the existing
 * intelligent design engine or a fixed built-in template, then a headless
 * 1080 × 1920 JPEG export using the editor's own poster renderer.
 */
export function createStoryPipeline({
  generateContent = defaultGenerateStoryContent,
  generateDesignPlan = defaultGenerateDesignPlan,
  renderDesignToJpeg = defaultRenderDesignToJpeg,
} = {}) {
  return async function generateStory({
    topic,
    config,
    signal,
    variationSeed,
    previousComposition = null,
    previousSignatures = [],
  }) {
    const content = contentForTopic(await generateContent(topic, { signal }), topic)
    const prompt = designPrompt(content)
    const baseSeed = Number.isFinite(variationSeed) ? variationSeed : topicVariationSeed(topic)
    const seenSignatures = new Set((Array.isArray(previousSignatures) ? previousSignatures : []).filter(Boolean))
    let result

    if (config.designMode === 'fixed') {
      const template = builtInTemplates.find((entry) => entry.id === config.templateId)
      if (!template) {
        const error = new Error('The selected design template is no longer available.')
        error.status = 400
        error.code = 'AUTOMATION_TEMPLATE_MISSING'
        throw error
      }
      let lastFailure = null
      for (let attempt = 0; attempt < MAX_AUTO_ATTEMPTS; attempt += 1) {
        const candidate = fixedTemplateResult({
          content,
          template,
          prompt,
          variationSeed: baseSeed + attempt * 101,
          previousComposition: attempt === 0 ? previousComposition : null,
        })
        const signature = compositionSignature(candidate)
        const accepted = isAcceptedDesign(candidate, content)
        const repeated = signature && seenSignatures.has(signature)
        if (accepted && (!repeated || attempt === MAX_AUTO_ATTEMPTS - 1)) {
          result = candidate
          result.summary = { ...(result.summary || {}), compositionSignature: signature, attempts: attempt + 1 }
          break
        }
        lastFailure = { candidate, signature, repeated, accepted }
      }
      if (!result) {
        const error = new Error(
          !lastFailure?.accepted
            ? 'The fixed template could not produce a valid poster for this topic after bounded retries.'
            : 'The fixed template could not produce a sufficiently varied valid poster after bounded retries.',
        )
        error.code = !lastFailure?.accepted ? 'AUTOMATION_DESIGN_VALIDATION_FAILED' : 'AUTOMATION_DESIGN_VARIATION_FAILED'
        error.status = 500
        throw error
      }
    } else {
      const baseDesign = createDefaultDocument()
      const context = buildAutomationDesignContext({ design: baseDesign, settings: AUTO_PLAN_SETTINGS })
      // One Gemini design-plan request per story. Local engine handles bounded variations.
      const plan = await generateDesignPlan(
        {
          prompt,
          style: 'auto',
          ...context.metadata,
          settings: AUTO_PLAN_SETTINGS,
        },
        { signal },
      )
      // Content is generated once above and reused for the poster so the same
      // text is never requested twice for one Story.
      plan.content = content

      let lastFailure = null
      for (let attempt = 0; attempt < MAX_AUTO_ATTEMPTS; attempt += 1) {
        const candidate = applyIntelligentDesign({
          design: baseDesign,
          plan,
          settings: APPLY_SETTINGS,
          style: 'auto',
          prompt,
          assets: context.assets,
          templates: context.templates,
          variationSeed: baseSeed + attempt * 101,
          previousComposition: attempt === 0 ? previousComposition : candidatePrevious(lastFailure),
        })
        const signature = compositionSignature(candidate)
        const accepted = isAcceptedDesign(candidate, content)
        const repeated = signature && seenSignatures.has(signature)
        if (accepted && (!repeated || attempt === MAX_AUTO_ATTEMPTS - 1)) {
          result = candidate
          result.summary = { ...(result.summary || {}), compositionSignature: signature, attempts: attempt + 1 }
          break
        }
        lastFailure = { candidate, signature, repeated, accepted }
      }
      if (!result) {
        const error = new Error(
          !lastFailure?.accepted
            ? 'The AI design engine could not produce a valid poster for this topic after bounded retries.'
            : 'The AI design engine could not produce a sufficiently varied valid poster after bounded retries.',
        )
        error.code = !lastFailure?.accepted ? 'AUTOMATION_DESIGN_VALIDATION_FAILED' : 'AUTOMATION_DESIGN_VARIATION_FAILED'
        error.status = 500
        throw error
      }
    }

    const design = applyStoryContent(result.design, content)
    // Final post-apply guard: fail rather than publish if validation reports hard errors.
    const finalCheck = applyIntelligentDesign({
      design,
      plan: { content },
      settings: { ...FIXED_SETTINGS, generateContent: true },
      style: 'auto',
      prompt,
      assets: [],
      templates: [],
      variationSeed: baseSeed,
      previousComposition: null,
    })
    if ((finalCheck?.validation?.errors || []).length > 0) {
      const error = new Error('The final poster failed validation after content application.')
      error.code = 'AUTOMATION_FINAL_VALIDATION_FAILED'
      error.status = 500
      throw error
    }

    const image = validateStoryJpeg(await renderDesignToJpeg(design))
    return {
      content,
      design,
      summary: result.summary || {},
      warnings: result.warnings || [],
      image,
      imageBytes: image.length,
      designMode: config.designMode,
      templateId: result.summary?.templateId || config.templateId || null,
    }
  }
}
