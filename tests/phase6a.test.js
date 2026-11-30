import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyAiDesignPlan,
  buildDesignDecisions,
  isProtectedLayer,
} from '../src/utils/aiDesignUtils.js'
import { assetLibrary } from '../src/data/assetLibrary.js'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../src/data/defaultLayers.js'
import {
  matchesAssetSubject,
  parsePromptHints,
  scoreAssetRelevance,
} from '../shared/creativePrompt.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}
const ALL_OFF = Object.fromEntries(Object.keys(ALL_ON).map((key) => [key, false]))

function baseDesign() {
  return createDefaultDocument({ palette: 'sage', layout: 'editorial' })
}

function brief(overrides = {}) {
  return {
    topic: 'World Ozone Day',
    purpose: 'educate',
    audience: 'general',
    mood: 'Fresh and optimistic',
    visualConcept: 'Earth globe with a clear headline',
    style: 'auto',
    composition: 'image-first',
    primaryFocus: 'illustration',
    secondaryFocus: 'headline',
    requirements: {
      explicit: {
        paletteHint: 'mint green',
        assetSubject: 'Earth',
        headlineEmphasis: 'large',
        illustrationEmphasis: 'large',
        alignmentHint: 'unspecified',
        text: { headline: null, supportingText: null, category: null },
      },
      inferred: {
        paletteHint: 'mint green',
        assetSubject: 'Earth',
        headlineEmphasis: 'large',
        illustrationEmphasis: 'large',
        alignmentHint: 'unspecified',
        composition: 'image-first',
      },
    },
    designRationale: 'A fresh palette and Earth globe communicate the environmental topic.',
    ...overrides,
  }
}

function plan(overrides = {}) {
  return {
    content: {
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protect the ozone layer',
      description: 'The ozone layer absorbs much of the sun’s harmful ultraviolet radiation.',
    },
    creativeBrief: brief(),
    templateId: null,
    paletteId: 'mint',
    assetAssignments: [],
    typography: null,
    reasoningSummary: 'Mint and Earth were chosen for the environmental topic.',
    ...overrides,
  }
}

function apply(overrides = {}) {
  return applyAiDesignPlan({
    design: baseDesign(),
    plan: overrides.plan ?? plan(),
    settings: overrides.settings || ALL_ON,
    templates: overrides.templates || builtInTemplates,
    assets: overrides.assets || assetLibrary,
  })
}

function briefWithout(keys) {
  const source = brief()
  const requirements = source.requirements
  const removed = new Set(Array.isArray(keys) ? keys : [keys])
  return brief({
    requirements: {
      explicit: Object.fromEntries(
        Object.entries(requirements.explicit).filter(([key]) => !removed.has(key)),
      ),
      inferred: Object.fromEntries(
        Object.entries(requirements.inferred).filter(([key]) => !removed.has(key)),
      ),
    },
  })
}

function findTextLayer(design, contentRole) {
  return (design.layers || []).find((layer) => layer.contentRole === contentRole)
}

function findIllustrationLayer(design) {
  return (design.layers || []).find((layer) => layer.role === 'illustration')
}

test('raw prompt text is not copied into the applied topic layer', () => {
  const rawPrompt =
    'Create a World Ozone Day poster.\nColor: mint green.\nImage: Earth.\nLarge heading.\nLarge image.'
  const applied = apply({
    plan: plan({ content: { ...plan().content, topic: 'World Ozone Day' } }),
  })
  assert.equal(applied.design.topic, 'World Ozone Day')
  assert.equal(findTextLayer(applied.design, 'topic').text, 'World Ozone Day')
  assert.ok(!JSON.stringify(applied.design).includes(rawPrompt))
  assert.ok(!JSON.stringify(applied.design).includes('Color: mint green.'))
})

test('explicit user text is preserved while generated copy still fills other roles', () => {
  const customBrief = brief({
    requirements: {
      ...brief().requirements,
      explicit: {
        ...brief().requirements.explicit,
        text: { headline: 'Ozone Matters', supportingText: null, category: null },
      },
    },
  })
  const applied = apply({ plan: plan({ creativeBrief: customBrief }) })
  assert.equal(applied.design.title, 'Ozone Matters')
  assert.equal(findTextLayer(applied.design, 'title').text, 'Ozone Matters')
  assert.equal(applied.design.description, plan().content.description)
})

test('disabled automation settings preserve the existing document and report conflicts', () => {
  const template = builtInTemplates[3]
  const slot = template.document.layers.find((layer) => layer.role === 'illustration')
  const result = apply({
    settings: ALL_OFF,
    plan: plan({
      templateId: template.id,
      paletteId: 'mint',
      assetAssignments: [{ layerId: slot.id, assetId: 'nature-earth' }],
      typography: { titleFontSize: 160, fontFamily: 'Poppins, sans-serif' },
    }),
  })

  assert.deepEqual(result.design, baseDesign())
  assert.ok(
    result.warnings.includes('Large headline requested, but typography automation is disabled.'),
  )
  assert.ok(result.warnings.some((warning) => warning.includes('Palette request')))
  assert.ok(result.warnings.some((warning) => warning.includes('Asset request')))
})

test('invalid template, palette and asset IDs are not applied', () => {
  const result = apply({
    plan: plan({
      creativeBrief: briefWithout(['paletteHint']),
      templateId: 'template-that-does-not-exist',
      paletteId: 'palette-that-does-not-exist',
      assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'asset-that-does-not-exist' }],
    }),
  })
  assert.equal(result.summary.templateId, null)
  assert.equal(result.summary.paletteId, null)
  assert.deepEqual(result.summary.assetIds, [])
  assert.equal(result.design.palette, 'sage')
  assert.ok(result.warnings.some((warning) => warning.includes('unavailable or incomplete')))
  assert.ok(result.warnings.some((warning) => warning.includes('no longer in the asset library')))
})

test('Earth is preferred over the ringed planet for an explicit Earth request', () => {
  const earth = assetLibrary.find((asset) => asset.id === 'nature-earth')
  const ringed = assetLibrary.find((asset) => asset.id === 'space-planet')
  assert.ok(scoreAssetRelevance(earth, 'Earth') > scoreAssetRelevance(ringed, 'Earth'))
  assert.ok(matchesAssetSubject(earth, 'Earth'))
  assert.ok(!matchesAssetSubject(ringed, 'Earth'))
  assert.match(earth.src, /earth\.svg$/)
  assert.notEqual(earth.src, ringed.src)

  const template = builtInTemplates.find((item) => item.id === 'builtin-mint-centered')
  const slot = template.document.layers.find((layer) => layer.role === 'illustration')
  const wrongAsset = apply({
    plan: plan({
      templateId: template.id,
      assetAssignments: [{ layerId: slot.id, assetId: 'space-planet' }],
    }),
  })
  assert.deepEqual(wrongAsset.summary.assetIds, [])
  assert.ok(wrongAsset.warnings.some((warning) => warning.includes('unrelated asset')))

  const correctAsset = apply({
    plan: plan({
      templateId: template.id,
      assetAssignments: [{ layerId: slot.id, assetId: 'nature-earth' }],
    }),
  })
  assert.deepEqual(correctAsset.summary.assetIds, ['nature-earth'])
  assert.equal(findIllustrationLayer(correctAsset.design).assetId, 'nature-earth')
  assert.ok(correctAsset.warnings.some((warning) => warning.includes('Large image recommendation')))
})

test('missing requested subject reports an unmet requirement without applying a substitute', () => {
  const elephantBrief = brief({
    requirements: {
      ...brief().requirements,
      explicit: {
        ...brief().requirements.explicit,
        assetSubject: 'realistic elephant',
      },
      inferred: {
        ...brief().requirements.inferred,
        assetSubject: 'realistic elephant',
      },
    },
  })
  const result = apply({
    plan: plan({
      creativeBrief: elephantBrief,
      assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'nature-earth' }],
    }),
  })
  assert.deepEqual(result.summary.assetIds, [])
  assert.ok(result.summary.unmetRequirements.some((item) => item.includes('elephant')))
  assert.ok(result.warnings.some((warning) => warning.includes('existing illustration was kept')))
  assert.equal(findIllustrationLayer(result.design).type, 'svg')
  assert.ok(!JSON.stringify(result.design).includes('elephant'))
})

test('protected user layers survive template replacement unchanged', () => {
  const base = baseDesign()
  base.layers.push({
    id: 'protected-logo',
    name: 'Brand logo',
    type: 'text',
    role: 'brand',
    contentRole: 'static',
    text: 'KEEP ME',
    x: 40,
    y: 40,
    width: 200,
    height: 40,
    visible: true,
    locked: true,
    aiProtected: true,
  })
  const template = builtInTemplates[0]
  const result = applyAiDesignPlan({
    design: base,
    plan: plan({ templateId: template.id }),
    settings: ALL_ON,
    templates: builtInTemplates,
    assets: assetLibrary,
  })
  const protectedLayer = result.design.layers.find((layer) => layer.id === 'protected-logo')
  assert.ok(protectedLayer)
  assert.equal(protectedLayer.text, 'KEEP ME')
  assert.equal(protectedLayer.width, 200)
  assert.ok(isProtectedLayer(protectedLayer))
  assert.ok(result.warnings.some((warning) => warning.includes('Protected layer')))
})

test('template layer IDs are remapped before asset assignments are applied', () => {
  const template = builtInTemplates.find((item) => item.id === 'builtin-mono-centered')
  const originalSlot = template.document.layers.find((layer) => layer.role === 'illustration')
  const result = apply({
    plan: plan({
      creativeBrief: briefWithout(['assetSubject']),
      templateId: template.id,
      assetAssignments: [{ layerId: originalSlot.id, assetId: 'tech-chip' }],
    }),
  })
  const appliedSlot = findIllustrationLayer(result.design)
  assert.equal(appliedSlot.assetId, 'tech-chip')
  assert.notEqual(appliedSlot.id, originalSlot.id)
  assert.equal(result.summary.templateId, template.id)
})

test('plans without a creative brief remain compatible', () => {
  const legacy = plan()
  delete legacy.creativeBrief
  const result = apply({ plan: legacy })
  assert.equal(result.design.topic, 'World Ozone Day')
  assert.equal(result.design.palette, 'mint')
  assert.ok(!result.warnings.some((warning) => warning.includes('creativeBrief')))
  const rows = buildDesignDecisions(result.summary, legacy)
  assert.equal(rows.find((row) => row.label === 'Composition').value, 'Not provided')
})

test('headline emphasis raises title size while preserving hierarchy and reporting geometry limits', () => {
  const result = apply({
    plan: plan({
      typography: {
        fontFamily: 'Poppins, sans-serif',
        titleFontSize: 60,
        descriptionFontSize: 72,
        fontWeight: 700,
      },
    }),
  })
  assert.equal(findTextLayer(result.design, 'title').fontSize, 112)
  assert.equal(findTextLayer(result.design, 'description').fontSize, 72)
  assert.ok(result.summary.typographyApplied)
  assert.match(result.summary.typographyDecision, /title 112px/)
  assert.ok(result.warnings.some((warning) => warning.includes('heading box geometry is fixed')))
})

test('design decisions distinguish applied layout changes from recommended composition', () => {
  const applied = apply()
  const rows = buildDesignDecisions(applied.summary, plan())
  assert.equal(rows.find((row) => row.label === 'Topic layer').value, 'World Ozone Day')
  assert.match(rows.find((row) => row.label === 'Creative direction').value, /interpreted/)
  assert.match(rows.find((row) => row.label === 'Composition').value, /image-first \(recommended only\)/)
  assert.match(rows.find((row) => row.label === 'Palette').value, /Mint/)
  assert.match(rows.find((row) => row.label === 'Asset').value, /Unchanged|Earth/)
})

test('multiline structured prompt hints preserve lines and explicit requirements', () => {
  const hints = parsePromptHints(
    'Create a World Ozone Day poster.\nColor: mint green.\nImage: Earth.\nLarge heading.\nLarge image.',
  )
  assert.equal(hints.lines.length, 5)
  assert.equal(hints.paletteHint, 'mint green')
  assert.equal(hints.assetSubject, 'Earth')
  assert.equal(hints.headlineEmphasis, 'large')
  assert.equal(hints.illustrationEmphasis, 'large')
})
