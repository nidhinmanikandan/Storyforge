import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { applyIntelligentDesign } from '../src/designEngine/index.js'
import { buildCandidates } from '../src/designEngine/compositionSelector.js'
import { buildDesignDecisions } from '../src/utils/aiDesignUtils.js'
import {
  PATTERN_BOUNDS,
  PROCEDURAL_PATTERNS,
  applyProceduralPalette,
  generateProceduralElements,
  sanitizePatternParams,
} from '../src/designEngine/proceduralGraphics.js'
import { selectSemanticPatterns } from '../src/designEngine/semanticDecorations.js'
import { verticalFlow, horizontalSplit, asymmetricalGrid } from '../src/designEngine/compositionPrimitives.js'
import { measureTextBlock, displayTextLines } from '../src/designEngine/textMeasurement.js'
import { assetLibrary } from '../src/data/assetLibrary.js'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../src/data/defaultLayers.js'
import { baseLayer, duplicateLayer, patchLayer, reorderLayer } from '../src/utils/layerUtils.js'
import { deepClone, snapshotTemplateDocument } from '../src/utils/templateUtils.js'
import { getPaletteRoles } from '../src/designEngine/designTokens.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

function textByRole(design, contentRole) {
  return (design.layers || []).find((layer) => layer.contentRole === contentRole)
}

function heroLayer(design) {
  return (design.layers || []).find((layer) => layer.role === 'illustration')
}

function generatedLayers(design) {
  return (design.layers || []).filter((layer) => layer.autoDecoration || layer.autoGraphic)
}

function aiPlan(overrides = {}) {
  return {
    content: {
      topic: 'Artificial Intelligence',
      category: 'Technology',
      title: 'AI starts with curiosity',
      description: 'Learn how intelligent systems assist people in everyday work.',
    },
    creativeBrief: {
      topic: 'Artificial Intelligence',
      composition: 'auto',
      primaryFocus: 'illustration',
      mood: 'Confident and technical',
      requirements: { inferred: { composition: 'auto', headlineEmphasis: 'large' } },
    },
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'tech-microchip' }],
    ...overrides,
  }
}

function ozonePlan(overrides = {}) {
  return {
    content: {
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protect the ozone layer',
      description: 'The ozone layer absorbs harmful ultraviolet radiation from the sun.',
    },
    creativeBrief: {
      topic: 'World Ozone Day',
      composition: 'image-first',
      primaryFocus: 'illustration',
      requirements: { inferred: { composition: 'image-first' }, explicit: { assetSubject: 'Earth' } },
    },
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'nature-earth-atmosphere' }],
    ...overrides,
  }
}

function travelPlan() {
  return {
    content: {
      topic: 'Travel the mountains',
      category: 'Travel',
      title: 'Find your horizon',
      description: 'Explore quiet trails and open skies above the mountain range.',
    },
    creativeBrief: {
      topic: 'Travel the mountains',
      composition: 'auto',
      primaryFocus: 'illustration',
      requirements: { inferred: { composition: 'auto' } },
    },
    paletteId: 'sage',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'nature-mountain-geo' }],
  }
}

function run(overrides = {}) {
  return applyIntelligentDesign({
    design: overrides.design || createDefaultDocument({ palette: 'sage', layout: 'editorial' }),
    plan: overrides.plan || ozonePlan(),
    settings: overrides.settings || ALL_ON,
    style: overrides.style || 'auto',
    prompt: overrides.prompt || '',
    assets: overrides.assets || assetLibrary,
    templates: overrides.templates || builtInTemplates,
    variationSeed: overrides.variationSeed || 0,
    previousComposition: overrides.previousComposition || null,
  })
}

function variationChain(plan, count = 4, style = 'auto') {
  const results = []
  for (let seed = 0; seed < count; seed += 1) {
    const previous = results[results.length - 1]
    results.push(
      run({
        plan,
        style,
        design: previous ? previous.design : createDefaultDocument(),
        variationSeed: seed,
        previousComposition: previous?.composition?.id || null,
      }),
    )
  }
  return results
}

// A — Artificial intelligence produces different local technology directions.
test('A: AI content yields distinct technology compositions and no Poster topic', () => {
  const prompt = 'Artificial intelligence'
  const plan = aiPlan({
    creativeBrief: { ...aiPlan().creativeBrief, topic: 'Poster' },
    content: { ...aiPlan().content, topic: 'Poster' },
  })
  const variants = variationChain(plan, 4)
  const ids = variants.map((result) => result.composition?.id)
  assert.equal(new Set(ids).size, 4, `expected four different compositions, got ${ids.join(', ')}`)
  variants.forEach((result) => {
    assert.equal(result.validation.errors.length, 0)
    assert.equal(heroLayer(result.design).assetId, 'tech-microchip')
    assert.equal(textByRole(result.design, 'title').text, 'AI starts with curiosity')
    const names = generatedLayers(result.design).map((layer) => layer.name).join(' ')
    assert.match(names, /circuit paths|geometric grid/i)
    assert.doesNotMatch(names, /ring|wave|leaf|tree/i)
  })
  const decisions = buildDesignDecisions(variants[0].summary, plan, prompt)
  assert.equal(decisions.find((row) => row.label === 'Interpreted topic').value, 'Artificial Intelligence')
  assert.notEqual(decisions.find((row) => row.label === 'Interpreted topic').value, 'Poster')
})

// B — Ozone uses the Earth illustration, suitable atmosphere graphics and hierarchy.
test('B: ozone poster combines Earth, atmosphere graphics and clear hierarchy', () => {
  const result = run({ prompt: 'World Ozone Day' })
  assert.equal(result.composition.id, 'image-dominant')
  assert.equal(heroLayer(result.design).assetId, 'nature-earth-atmosphere')
  assert.equal(result.design.palette, 'navy')
  const graphics = result.design.layers.filter((layer) => layer.type === 'procedural').map((layer) => layer.pattern)
  assert.ok(graphics.includes('concentric-rings'))
  assert.ok(graphics.includes('dashed-orbit'))
  const title = textByRole(result.design, 'title')
  const body = textByRole(result.design, 'description')
  assert.ok(title.fontSize >= body.fontSize * 2.5)
  assert.ok(!result.validation.warnings.some((warning) => /overflow|clip/i.test(warning)))
  const names = generatedLayers(result.design).map((layer) => layer.name).join(' ')
  assert.doesNotMatch(names, /wave|leaf|circuit/i)
  const decisions = buildDesignDecisions(result.summary, ozonePlan(), 'World Ozone Day')
  assert.match(decisions.find((row) => row.label === 'Procedural graphics').value, /Concentric rings/)
})

// C — Travel uses landscape content, not technology graphics.
test('C: travel poster avoids technology decorations', () => {
  const result = run({ plan: travelPlan(), prompt: 'Travel the mountains' })
  assert.notEqual(result.composition.id, 'technical')
  assert.equal(heroLayer(result.design).assetId, 'nature-mountain-geo')
  const names = generatedLayers(result.design).map((layer) => layer.name).join(' ')
  assert.doesNotMatch(names, /circuit|grid dot|concentric ring|dashed orbit|wave/i)
  assert.equal(result.validation.errors.length, 0)
  assert.ok(
    !result.validation.warnings.some((warning) => /aspect ratio/i.test(warning)),
    'travel artwork should keep its aspect ratio',
  )
  assert.deepEqual(selectSemanticPatterns({ topic: 'Travel the mountains', category: 'Travel' }), ['abstract-shapes'])
})

// D — Minimal style stays restrained.
test('D: minimal style does not add unnecessary procedural decoration', () => {
  const result = run({ style: 'minimal', plan: travelPlan() })
  assert.equal(result.summary.proceduralGraphics.length, 0)
  assert.equal(result.design.layers.filter((layer) => layer.type === 'procedural').length, 0)
  assert.ok(generatedLayers(result.design).length <= 1)
  assert.equal(result.validation.errors.length, 0)
})

// E — Long headings use balanced lines and bounded fitting without clipping.
test('E: long headline uses measured balanced lines without overflow', () => {
  const title = 'A Very Long World Ozone Day Awareness Headline About Protecting the Atmosphere for Future Generations'
  const plan = ozonePlan({
    content: { ...ozonePlan().content, title },
    creativeBrief: {
      ...ozonePlan().creativeBrief,
      composition: 'typography-first',
      primaryFocus: 'headline',
      requirements: { inferred: { composition: 'typography-first' } },
    },
  })
  const result = run({ plan, style: 'bold-typography', prompt: 'World Ozone Day' })
  const heading = textByRole(result.design, 'title')
  assert.equal(heading.text, title)
  assert.ok(heading.displayLines.length > 2)
  assert.equal(displayTextLines(heading).join(' '), title)
  assert.ok(heading.fontSize >= 88)
  assert.ok(measureTextBlock(title, heading.width, heading, { lines: heading.displayLines }).height <= heading.height + 4)
  assert.ok(!result.validation.warnings.some((warning) => /overflow|clip/i.test(warning)))
})

// F — Four local variations reuse one response and do not call Gemini again.
test('F: four local variations are generated without another API request', () => {
  const plan = aiPlan()
  const variants = variationChain(plan, 4)
  assert.equal(new Set(variants.map((result) => result.composition.id)).size, 4)
  variants.forEach((result) => {
    assert.equal(textByRole(result.design, 'title').text, plan.content.title)
    assert.equal(textByRole(result.design, 'description').text, plan.content.description)
    assert.equal(result.validation.errors.length, 0)
  })

  const engineFiles = [
    'src/designEngine/index.js',
    'src/designEngine/compositionSelector.js',
    'src/designEngine/proceduralGraphics.js',
    'src/designEngine/semanticDecorations.js',
    'src/designEngine/decorationEngine.js',
  ]
  engineFiles.forEach((file) => {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /fetch\(|generateContent|AbortController/)
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|\beval\(|new Function\(/)
  })
  const api = readFileSync(new URL('../src/utils/aiDesignApi.js', import.meta.url), 'utf8')
  assert.equal((api.match(/fetch\(/g) || []).length, 1)
  const gemini = readFileSync(new URL('../backend/services/gemini.js', import.meta.url), 'utf8')
  assert.ok((gemini.match(/client\.models\.generateContent/g) || []).length <= 2)
  assert.doesNotMatch(gemini, /patternParams|proceduralGraphics|composition candidates/i)

  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const start = app.indexOf('const handleApplyAiDesign')
  const end = app.indexOf('const handleUpdateAsset', start)
  const applyBlock = app.slice(start, end)
  assert.equal((applyBlock.match(/updateDesign\(/g) || []).length, 1, 'one AI apply must be one undo entry')
})

// G — Permissions and protected layers remain authoritative.
test('G: automation permissions and protected layers are preserved', () => {
  const base = createDefaultDocument()
  const protectedLayer = baseLayer({
    id: 'protected-caption',
    name: 'Protected caption',
    role: 'category',
    type: 'text',
    text: 'Do not change',
    x: 96,
    y: 100,
    width: 220,
    height: 48,
    fontSize: 24,
    locked: true,
    aiProtected: true,
    userCreated: true,
  })
  base.layers.push(protectedLayer)
  const before = deepClone(protectedLayer)

  const result = run({
    design: base,
    plan: ozonePlan({
      creativeBrief: {
        ...ozonePlan().creativeBrief,
        requirements: { inferred: { headlineEmphasis: 'dominant' } },
      },
    }),
    settings: { ...ALL_ON, customizeTypography: false, selectAssets: false },
  })
  assert.deepEqual(result.design.layers.find((layer) => layer.id === before.id), before)
  assert.equal(result.design.layers.filter((layer) => layer.type === 'procedural').length, 0)
  assert.equal(result.design.layers.filter((layer) => layer.autoDecoration).length, 0)
  assert.equal(textByRole(result.design, 'title').fontSize, textByRole(base, 'title').fontSize)
  assert.equal(textByRole(result.design, 'title').displayLines, undefined)
  assert.equal(result.validation.errors.length, 0)

  const templateOff = run({ design: base, settings: { ...ALL_ON, selectTemplate: false } })
  assert.equal(templateOff.summary.adaptiveApplied, false)
  assert.equal(templateOff.design.layers.filter((layer) => layer.type === 'procedural').length, 0)
})

// H — Manual editing and template-compatible documents remain intact.
test('H: generated layers remain manually editable and template-compatible', () => {
  const result = run()
  const graphic = result.design.layers.find((layer) => layer.type === 'procedural')
  assert.ok(graphic)
  const moved = patchLayer(result.design.layers, graphic.id, { x: graphic.x + 24, y: graphic.y - 16, rotation: 12 })
  const updated = moved.find((layer) => layer.id === graphic.id)
  assert.equal(updated.x, graphic.x + 24)
  assert.equal(updated.rotation, 12)
  const copy = duplicateLayer(updated)
  assert.notEqual(copy.id, updated.id)
  const reordered = reorderLayer(moved, graphic.id, result.design.layers[0].id)
  assert.equal(reordered.length, moved.length)
  assert.equal(snapshotTemplateDocument(result.design).layers.length, result.design.layers.length)

  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /onSelectLayer: editor\.setSelectedId/)
  assert.match(app, /onLayerPointerDown: interaction\.onLayerPointerDown/)
  assert.match(app, /onHandlePointerDown: interaction\.onHandlePointerDown/)
  const workspace = readFileSync(new URL('../src/components/Workspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /onWheel|zoom/i)
  const canvas = readFileSync(new URL('../src/components/CanvasLayer.jsx', import.meta.url), 'utf8')
  assert.match(canvas, /ProceduralGraphic/)
  const properties = readFileSync(new URL('../src/components/PropertiesPanel.jsx', import.meta.url), 'utf8')
  assert.match(properties, /ProceduralProperties/)
})

// I — Procedural graphics are bounded, editable, recolorable and not duplicated.
test('I: procedural graphics are bounded and regenerate without duplicates', () => {
  Object.entries(PROCEDURAL_PATTERNS).forEach(([pattern, definition]) => {
    const params = sanitizePatternParams(pattern, {})
    assert.deepEqual(params, definition.params)
    const elements = generateProceduralElements(pattern, params, { width: 400, height: 400 })
    assert.ok(elements.length > 0, `${pattern} should generate geometry`)
    assert.ok(elements.length <= 144)
    Object.entries(params).forEach(([key, value]) => {
      const [min, max] = PATTERN_BOUNDS[key]
      assert.ok(value >= min && value <= max)
    })
  })

  const plan = aiPlan()
  const variants = variationChain(plan, 4)
  variants.forEach(({ design }) => {
    const graphics = design.layers.filter((layer) => layer.type === 'procedural')
    assert.ok(graphics.length > 0)
    assert.equal(graphics.length, new Set(graphics.map((layer) => layer.graphicSignature)).size)
    graphics.forEach((layer) => {
      assert.equal(layer.locked, false)
      assert.equal(layer.visible, true)
      assert.ok(layer.autoGraphic)
      assert.deepEqual(sanitizePatternParams(layer.pattern, layer.patternParams), layer.patternParams)
    })
    const signatures = generatedLayers(design).map((layer) => layer.graphicSignature || layer.decorationSignature)
    assert.equal(signatures.length, new Set(signatures).size)
  })

  const graphic = variants[0].design.layers.find((layer) => layer.type === 'procedural')
  const recolored = applyProceduralPalette({
    design: variants[0].design,
    settings: { selectPalette: true },
    roles: getPaletteRoles('mint'),
  })
  const updated = recolored.layers.find((layer) => layer.id === graphic.id)
  assert.notEqual(updated.patternColor, graphic.patternColor)
  const removed = recolored.layers.filter((layer) => layer.id !== graphic.id)
  assert.equal(removed.length, recolored.layers.length - 1)

  const flows = verticalFlow({ x: 0, y: 0, width: 400, height: 600, ratios: [1, 2], gap: 20 })
  assert.equal(flows.length, 2)
  assert.ok(flows[1].height > flows[0].height)
  const split = horizontalSplit({ x: 0, y: 0, width: 600, height: 400, split: 0.4 })
  assert.ok(split[0].width < split[1].width)
  const grid = asymmetricalGrid({ width: 600, height: 600 })
  assert.notEqual(grid[0].y, grid[1].y)
  const candidates = buildCandidates({
    title: plan.content.title,
    description: plan.content.description,
    category: plan.content.category,
    topic: plan.content.topic,
    aspectRatio: 1,
    style: 'auto',
    scientificTopic: true,
    primaryFocus: 'illustration',
  })
  assert.ok(candidates.length >= 4 && candidates.length <= 6)
  assert.equal(new Set(candidates.map((candidate) => candidate.id)).size, candidates.length)
})
