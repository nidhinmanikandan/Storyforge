import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { applyIntelligentDesign, rankAssets } from '../src/designEngine/index.js'
import { scoreSpec } from '../src/designEngine/compositionSelector.js'
import { measureTextBlock } from '../src/designEngine/textMeasurement.js'
import { validateDesign } from '../src/designEngine/designValidator.js'
import { assetLibrary } from '../src/data/assetLibrary.js'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../src/data/defaultLayers.js'
import { buildDesignDecisions, isProtectedLayer } from '../src/utils/aiDesignUtils.js'
import { baseLayer, patchLayer, reorderLayer, baseLayer as makeLayer } from '../src/utils/layerUtils.js'
import { deepClone, snapshotTemplateDocument } from '../src/utils/templateUtils.js'
import { normalizeAssetMetadata } from '../src/data/aiDesignMetadata.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

function ozonePlan(overrides = {}) {
  return {
    content: {
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protect the ozone layer',
      description: 'The ozone layer absorbs much of the sun’s harmful ultraviolet radiation.',
    },
    creativeBrief: {
      topic: 'World Ozone Day',
      composition: 'image-first',
      primaryFocus: 'illustration',
      mood: 'Fresh and optimistic',
      requirements: {
        explicit: { assetSubject: 'Earth' },
        inferred: { headlineEmphasis: 'large', composition: 'image-first' },
      },
    },
    paletteId: 'navy',
    assetAssignments: [
      { layerId: 'layer-template-illustration', assetId: 'nature-earth-atmosphere' },
    ],
    ...overrides,
  }
}

function run(overrides = {}) {
  return applyIntelligentDesign({
    design: overrides.design || createDefaultDocument({ palette: 'sage', layout: 'editorial' }),
    plan: overrides.plan || ozonePlan(),
    settings: overrides.settings || ALL_ON,
    style: overrides.style || 'auto',
    assets: overrides.assets || assetLibrary,
    templates: overrides.templates || builtInTemplates,
    variationSeed: overrides.variationSeed || 0,
    previousComposition: overrides.previousComposition || null,
  })
}

function layerByRole(design, role) {
  return (design.layers || []).find((layer) => layer.role === role)
}

function textByRole(design, contentRole) {
  return (design.layers || []).find((layer) => layer.contentRole === contentRole)
}

// Test A — World Ozone Day with all automation enabled.
test('A: ozone poster gets a large relevant Earth focal point and coherent decisions', () => {
  const result = run()
  assert.equal(result.validation.errors.length, 0)
  assert.ok(result.composition)
  assert.equal(result.composition.id, 'image-dominant')
  assert.equal(result.summary.adaptiveApplied, true)
  assert.equal(textByRole(result.design, 'title').text, 'Protect the ozone layer')

  const hero = layerByRole(result.design, 'illustration')
  assert.equal(hero.assetId, 'nature-earth-atmosphere')
  assert.ok(hero.width >= 0.55 * 904, `hero width ${hero.width} should be meaningful`)
  assert.equal(hero.preserveAspectRatio, 'xMidYMid meet')
  assert.equal(hero.type, 'svg')
  assert.equal(hero.artType, 'earth-atmosphere')
  assert.match(hero.fill, /^#[0-9a-f]{6}$/i)

  const decisions = buildDesignDecisions(result.summary, result.summary.plan || ozonePlan())
  assert.ok(decisions.find((row) => row.label === 'Applied composition').value.includes('applied'))
  assert.ok(decisions.find((row) => row.label === 'Hero asset').value.includes('Earth'))
  assert.ok(!result.warnings.some((warning) => warning.includes('may not fit')))
})

// Test B — four distinct locally generated compositions from the same content.
test('B: four local compositions differ meaningfully without extra API calls', () => {
  const variants = [
    run({ plan: ozonePlan({ creativeBrief: { ...ozonePlan().creativeBrief, composition: 'typography-first' } }) }),
    run({ plan: ozonePlan({ creativeBrief: { ...ozonePlan().creativeBrief, composition: 'image-first' } }) }),
    run({ plan: ozonePlan({ creativeBrief: { ...ozonePlan().creativeBrief, composition: 'editorial' } }) }),
    run({
      style: 'corporate',
      plan: ozonePlan({
        creativeBrief: {
          ...ozonePlan().creativeBrief,
          composition: 'auto',
          requirements: { inferred: { composition: 'auto' } },
        },
      }),
    }),
  ]
  const ids = variants.map((variant) => variant.composition?.id)
  assert.deepEqual(ids, ['bold-typography', 'image-dominant', 'minimal-editorial', 'technical'])

  const signatures = variants.map(({ design }) => {
    const hero = layerByRole(design, 'illustration')
    const title = textByRole(design, 'title')
    return [hero.x, hero.y, hero.width, hero.height, title.x, title.y, title.width, title.fontSize].join(':')
  })
  assert.equal(new Set(signatures).size, 4)
  variants.forEach((variant) => assert.equal(variant.validation.errors.length, 0))
})

// Test C — long heading uses bounded fitting and reports unresolved overflow.
test('C: long heading wraps, stays a heading, and never silently truncates', () => {
  const longTitle =
    'A Very Long World Ozone Day Awareness Headline About Protecting the Atmosphere for Future Generations'
  const result = run({
    style: 'bold-typography',
    plan: ozonePlan({
      content: { ...ozonePlan().content, title: longTitle },
      creativeBrief: { ...ozonePlan().creativeBrief, composition: 'typography-first' },
    }),
  })
  const title = textByRole(result.design, 'title')
  assert.equal(title.text, longTitle)
  assert.ok(title.fontSize >= 60, `heading size ${title.fontSize} must remain a heading`)
  assert.ok(title.width > 600)
  assert.ok(measureTextBlock(title.text, title.width, title).lineCount > 2)
  assert.equal(result.validation.errors.length, 0)
  assert.ok(
    result.warnings.some((warning) => warning.includes('may not fit')) ||
      title.fontSize >= 88,
  )
})

// Test D — technology poster uses technology assets, not environmental decorations.
test('D: AI poster stays technical and avoids unrelated environmental decorations', () => {
  const plan = {
    content: {
      topic: 'Artificial Intelligence Awareness',
      category: 'Technology',
      title: 'AI starts with curiosity',
      description: 'Learn how intelligent systems assist people in everyday work.',
    },
    creativeBrief: {
      topic: 'Artificial Intelligence Awareness',
      composition: 'auto',
      primaryFocus: 'illustration',
      requirements: { inferred: { headlineEmphasis: 'large', composition: 'auto' } },
    },
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'tech-microchip' }],
  }
  const result = run({ style: 'corporate', plan })
  assert.ok(['technical', 'image-dominant'].includes(result.composition.id))
  assert.equal(layerByRole(result.design, 'illustration').assetId, 'tech-microchip')
  const decorationNames = (result.design.layers || [])
    .filter((layer) => layer.autoDecoration)
    .map((layer) => layer.name)
    .join(' ')
  assert.doesNotMatch(decorationNames, /atmospheric|leaf|wave|tree/i)
  assert.equal(result.validation.errors.length, 0)
})

// Test E — automation permissions are authoritative.
test('E: disabled typography and template automation preserve existing values', () => {
  const base = createDefaultDocument({ palette: 'sage', layout: 'editorial' })
  const baseTitleSize = textByRole(base, 'title').fontSize
  const typographyOff = run({
    plan: ozonePlan({
      creativeBrief: { ...ozonePlan().creativeBrief, requirements: { inferred: { headlineEmphasis: 'dominant' } } },
    }),
    settings: { ...ALL_ON, customizeTypography: false },
  })
  assert.equal(textByRole(typographyOff.design, 'title').fontSize, baseTitleSize)
  assert.ok(typographyOff.warnings.some((warning) => warning.includes('typography automation is disabled')))

  const templateOff = run({ design: base, settings: { ...ALL_ON, selectTemplate: false } })
  assert.equal(templateOff.summary.adaptiveApplied, false)
  assert.equal(templateOff.composition, null)
  assert.ok(templateOff.warnings.some((warning) => warning.includes('template automation is disabled')))
  const geometry = (document) =>
    (document.layers || []).map((layer) => [layer.x, layer.y, layer.width, layer.height].join(',')).join('|')
  assert.equal(geometry(templateOff.design), geometry(base))
  assert.ok(templateOff.warnings.some((warning) => warning.includes('could not be applied')))
})

// Test F — engine output stays compatible with the existing editable document model.
test('F: generated document remains editable and template-compatible', () => {
  const result = run({
    style: 'corporate',
    plan: ozonePlan({
      creativeBrief: {
        ...ozonePlan().creativeBrief,
        composition: 'auto',
        requirements: { inferred: { composition: 'auto' } },
      },
    }),
  })
  assert.equal(result.composition.id, 'technical')
  const generated = (result.design.layers || []).filter((layer) => layer.autoDecoration)
  assert.ok(generated.length > 0)
  generated.forEach((layer) => {
    assert.equal(layer.locked, false)
    assert.equal(layer.visible, true)
    assert.ok(layer.id)
    assert.equal(layer.type, 'shape')
  })
  const patched = patchLayer(result.design.layers, generated[0].id, { x: generated[0].x + 24 })
  assert.equal(patched.find((layer) => layer.id === generated[0].id).x, generated[0].x + 24)
  const reordered = reorderLayer(patched, generated[0].id, result.design.layers[0].id)
  assert.equal(reordered.length, patched.length)
  const snapshot = snapshotTemplateDocument(result.design)
  assert.equal(snapshot.layers.length, result.design.layers.length)
  assert.equal(deepClone(result.design).layers.length, result.design.layers.length)
  const fresh = makeLayer({ name: 'Manual', type: 'shape', x: 1, y: 2 })
  assert.equal(fresh.locked, false)
  assert.ok(baseLayer({ id: 'manual' }).id)
})

// Test G — no API expansion: engine is local and the request path is unchanged.
test('G: engine adds no fetch calls and Gemini prompt path is unchanged', () => {
  const engineFiles = [
    'src/designEngine/index.js',
    'src/designEngine/layoutEngine.js',
    'src/designEngine/compositionSelector.js',
    'src/designEngine/assetStyling.js',
  ]
  engineFiles.forEach((file) => {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /fetch\(|generateContent|AbortController|api\/design/)
  })
  const api = readFileSync(new URL('../src/utils/aiDesignApi.js', import.meta.url), 'utf8')
  assert.equal((api.match(/fetch\(/g) || []).length, 1)
  assert.match(api, /\/api\/design/)
  const gemini = readFileSync(new URL('../backend/services/gemini.js', import.meta.url), 'utf8')
  assert.doesNotMatch(gemini, /designEngine/)
  assert.match(gemini, /client\.models\.generateContent/)
  assert.ok((gemini.match(/client\.models\.generateContent/g) || []).length <= 2)
  const metadataFields = Object.keys(normalizeAssetMetadata(assetLibrary.find((asset) => asset.id === 'nature-earth-geo')))
  assert.deepEqual(metadataFields, [
    'id', 'name', 'subject', 'category', 'type', 'tags', 'aliases', 'notSubjects', 'description',
  ])
})

// Test H — repeated local variations do not duplicate decorations or touch protected layers.
test('H: repeated local variations stay clean and preserve manual/protected layers', () => {
  const base = createDefaultDocument()
  const manual = baseLayer({
    id: 'manual-decoration',
    name: 'Manual accent',
    role: 'decorative',
    type: 'shape',
    shape: 'ellipse',
    x: 900,
    y: 300,
    width: 40,
    height: 40,
    fill: '#123456',
    userCreated: true,
  })
  const protectedLayer = baseLayer({
    id: 'protected-note',
    name: 'Protected note',
    type: 'text',
    text: 'Do not change',
    x: 20,
    y: 20,
    width: 100,
    height: 40,
    locked: true,
    aiProtected: true,
  })
  base.layers = [...base.layers, manual, protectedLayer]

  const results = []
  ;[0, 1, 2, 3].forEach((seed) => {
    const previous = results[results.length - 1]
    results.push(
      run({
        design: previous ? previous.design : base,
        variationSeed: seed,
        previousComposition: previous?.composition?.id || null,
      }),
    )
  })
  results.forEach(({ design, validation }) => {
    assert.equal(validation.errors.length, 0)
    assert.ok((design.layers || []).length > 0)
    design.layers.forEach((layer) => {
      assert.ok(Number.isFinite(layer.x) && Number.isFinite(layer.y))
      assert.ok(Number(layer.width) > 0 && Number(layer.height) > 0)
    })
    assert.deepEqual(
      design.layers.find((layer) => layer.id === 'protected-note'),
      protectedLayer,
    )
    assert.equal(design.layers.find((layer) => layer.id === 'manual-decoration').fill, '#123456')
  })

  results.forEach(({ design }) => {
    const signatures = (design.layers || [])
      .filter((layer) => layer.autoDecoration)
      .map((layer) => layer.decorationSignature)
    assert.equal(new Set(signatures).size, signatures.length)
    assert.ok(signatures.length <= 6)
  })
  assert.ok(results.some(({ composition }) => composition?.id === 'technical'))
  assert.ok(isProtectedLayer(protectedLayer))
  assert.ok(rankAssets({ assets: assetLibrary, topic: 'Earth', compositionId: 'image-dominant' })[0])
  assert.ok(scoreSpec({
    zones: {
      headline: { x: 0, y: 0, width: 800, height: 400, fontSize: 140, fits: true },
      body: { x: 0, y: 500, width: 800, height: 300, fontSize: 40, fits: true },
      hero: { x: 100, y: 900, width: 700, height: 700 },
    },
    typeScale: { headline: 140, body: 40 },
    id: 'image-dominant',
    focalPoint: 'illustration',
    alignment: 'center',
  }, { title: 'Earth', description: 'Short text' }) > 0)
  assert.ok(validateDesign({ design: results[0].design, settings: ALL_ON, assets: assetLibrary }).hardFailures === 0)
})
