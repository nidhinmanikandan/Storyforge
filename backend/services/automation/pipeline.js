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
  customizeTypography: false,
}

const APPLY_SETTINGS = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: false,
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
  for (const character of topic) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function fixedTemplateResult({ content, template, prompt }) {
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
  })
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
  return async function generateStory({ topic, config, signal }) {
    const content = contentForTopic(await generateContent(topic, { signal }), topic)
    const prompt = designPrompt(content)
    let result

    if (config.designMode === 'fixed') {
      const template = builtInTemplates.find((entry) => entry.id === config.templateId)
      if (!template) {
        const error = new Error('The selected design template is no longer available.')
        error.status = 400
        error.code = 'AUTOMATION_TEMPLATE_MISSING'
        throw error
      }
      result = fixedTemplateResult({ content, template, prompt })
    } else {
      const baseDesign = createDefaultDocument()
      const context = buildAutomationDesignContext({ design: baseDesign, settings: AUTO_PLAN_SETTINGS })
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
      result = applyIntelligentDesign({
        design: baseDesign,
        plan,
        settings: APPLY_SETTINGS,
        style: 'auto',
        prompt,
        assets: context.assets,
        templates: context.templates,
        variationSeed: topicVariationSeed(topic),
        previousComposition: null,
      })
    }

    const design = applyStoryContent(result.design, content)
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
