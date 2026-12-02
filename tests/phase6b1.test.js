import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { applyIntelligentDesign } from '../src/designEngine/index.js'
import { analyzeLayout } from '../src/designEngine/layoutConstraints.js'
import { repairLayout } from '../src/designEngine/layoutRepair.js'
import { validateDesign } from '../src/designEngine/designValidator.js'
import { assetLibrary } from '../src/data/assetLibrary.js'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { createDefaultDocument } from '../src/data/defaultLayers.js'
import { baseLayer, patchLayer } from '../src/utils/layerUtils.js'
import { deepClone, snapshotTemplateDocument } from '../src/utils/templateUtils.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

function plan({
  topic,
  category,
  title,
  description,
  assetId,
  composition = 'auto',
  primaryFocus = 'illustration',
  emphasis = 'large',
}) {
  return {
    content: { topic, category, title, description },
    creativeBrief: {
      topic,
      composition,
      primaryFocus,
      requirements: { inferred: { composition, headlineEmphasis: emphasis } },
    },
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId }],
  }
}

function run({ design, content, settings = ALL_ON, style = 'auto' }) {
  return applyIntelligentDesign({
    design: design || createDefaultDocument({ palette: 'sage', layout: 'editorial' }),
    plan: content,
    settings,
    style,
    assets: assetLibrary,
    templates: builtInTemplates,
  })
}

function textByRole(design, contentRole) {
  return (design.layers || []).find((layer) => layer.contentRole === contentRole)
}

function layerByRole(design, role) {
  return (design.layers || []).find((layer) => layer.role === role)
}

function compact(value) {
  return String(value || '').replace(/\s+/g, '')
}

function assertNoHardLayout(result, design = result.design) {
  assert.deepEqual(analyzeLayout({ design, assets: assetLibrary }).hardIssues, [])
  assert.deepEqual(result.validation?.errors || [], [])
}

function assertCompleteText(layer, expected) {
  assert.equal(layer.text, expected)
  if (Array.isArray(layer.displayLines)) {
    assert.equal(compact(layer.displayLines.join('')), compact(expected))
  }
}

function overflowingDesign() {
  const base = createDefaultDocument({ palette: 'sage', layout: 'editorial' })
  return {
    ...base,
    layers: base.layers.map((layer) => {
      if (layer.contentRole === 'title') {
        return {
          ...layer,
          text: 'A much longer headline that cannot possibly fit inside the deliberately tiny heading box that was provided',
          height: 90,
          fontSize: 120,
          displayLines: undefined,
        }
      }
      if (layer.contentRole === 'description') {
        return { ...layer, y: 300, height: 320, displayLines: undefined }
      }
      return layer
    }),
  }
}

// A — World Ozone Day: long supporting copy, whole-word heading lines, Earth.
test('A: ozone content wraps whole words and keeps the Earth hero clear', () => {
  const description =
    'The ozone layer shields life on Earth from harmful ultraviolet radiation. Protecting it means reducing pollution and supporting global action for a healthier planet. Every small choice helps keep the atmosphere balanced for generations to come.'
  const result = run({
    content: plan({
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protecting Our Atmosphere',
      description,
      assetId: 'nature-earth-atmosphere',
      composition: 'image-first',
    }),
  })

  assert.equal(result.composition?.id, 'image-dominant')
  const title = textByRole(result.design, 'title')
  const body = textByRole(result.design, 'description')
  const hero = layerByRole(result.design, 'illustration')

  assert.deepEqual(title.displayLines, ['Protecting', 'Our', 'Atmosphere'])
  assertCompleteText(title, 'Protecting Our Atmosphere')
  assertCompleteText(body, description)
  assert.equal(hero.assetId, 'nature-earth-atmosphere')
  assert.ok(title.x >= 0 && title.x + title.width <= 1080)
  assert.ok(title.y >= hero.y + hero.height, 'heading must not sit under the hero')
  assertNoHardLayout(result)
})

// B — Facts and Trivia: "Fascinating" stays intact instead of splitting mid-word.
test('B: scientific facts keep the word Fascinating whole', () => {
  const description =
    'Every atom tells a story. From the smallest particles to the largest structures, science reveals surprising details about the world around us.'
  const result = run({
    content: plan({
      topic: 'Facts and Trivia',
      category: 'Education',
      title: 'Fascinating Facts',
      description,
      assetId: 'science-atom',
    }),
  })

  const title = textByRole(result.design, 'title')
  const body = textByRole(result.design, 'description')
  assert.deepEqual(title.displayLines, ['Fascinating', 'Facts'])
  assert.ok(!title.displayLines.some((line) => /^Fascinati$|^ng$/.test(line)))
  assertCompleteText(title, 'Fascinating Facts')
  assertCompleteText(body, description)
  assert.equal(layerByRole(result.design, 'illustration').assetId, 'science-atom')
  assertNoHardLayout(result)
})

// C — A valid motivation composition is left untouched by repair.
test('C: an already valid composition is not repaired', () => {
  const result = run({
    content: plan({
      topic: 'Motivation',
      category: 'Motivation',
      title: 'Fuel Your Focus',
      description:
        'Small consistent steps build lasting momentum. Choose one clear goal and give it your full attention today.',
      assetId: 'nature-mountain-geo',
    }),
  })

  assert.deepEqual(textByRole(result.design, 'title').displayLines, ['Fuel Your', 'Focus'])
  assertNoHardLayout(result)

  const snapshot = deepClone(result.design)
  const repaired = repairLayout({
    design: result.design,
    settings: ALL_ON,
    assets: assetLibrary,
  })
  assert.equal(repaired.repaired, false)
  assert.equal(repaired.attempts, 0)
  assert.equal(repaired.design, result.design)
  assert.deepEqual(result.design, snapshot)
})

// D — Technology: the centered Machine Learning composition remains valid.
test('D: Machine Learning keeps its centered technical composition', () => {
  const description =
    'Machine learning helps computers find patterns in data and improve from experience without being explicitly programmed.'
  const result = run({
    style: 'corporate',
    content: plan({
      topic: 'Machine Learning',
      category: 'Technology',
      title: 'Machine Learning',
      description,
      assetId: 'tech-microchip',
      emphasis: 'unspecified',
    }),
  })

  const title = textByRole(result.design, 'title')
  const body = textByRole(result.design, 'description')
  assert.equal(result.composition?.id, 'technical')
  assert.deepEqual(title.displayLines, ['Machine', 'Learning'])
  assert.equal(title.textAlign, 'center')
  assert.ok(Math.abs(title.x + title.width / 2 - 540) <= 2)
  assertCompleteText(body, description)
  assertNoHardLayout(result)
})

// E — Long content and an unbreakable token are reflowed without truncation.
test('E: long and unbreakable content is repaired and never truncated', () => {
  const longWord =
    'Supercalifragilisticexpialidociousandthensomemoreletterstoforceanunusuallylongunbreakableword'
  const longResult = run({
    style: 'bold-typography',
    content: plan({
      topic: 'Language',
      category: 'Education',
      title: longWord,
      description: 'A short note about extraordinarily long words and reliable wrapping.',
      assetId: 'science-atom',
      composition: 'typography-first',
      primaryFocus: 'headline',
    }),
  })
  const longTitle = textByRole(longResult.design, 'title')
  assert.equal(longTitle.text, longWord)
  assert.ok(Array.isArray(longTitle.displayLines) && longTitle.displayLines.length > 1)
  assertCompleteText(longTitle, longWord)
  assert.ok(longResult.warnings.some((warning) => /unusually long word|split/i.test(warning)))
  assertNoHardLayout(longResult)

  const broken = overflowingDesign()
  const repaired = repairLayout({
    design: broken,
    settings: ALL_ON,
    assets: assetLibrary,
    maxPasses: 3,
  })
  assert.equal(repaired.repaired, true)
  assert.ok(repaired.attempts <= 3)
  assert.deepEqual(
    analyzeLayout({ design: repaired.design, assets: assetLibrary }).hardIssues,
    [],
  )
  const repairedTitle = textByRole(repaired.design, 'title')
  const repairedBody = textByRole(repaired.design, 'description')
  assertCompleteText(repairedTitle, broken.layers.find((layer) => layer.contentRole === 'title').text)
  assertCompleteText(repairedBody, broken.layers.find((layer) => layer.contentRole === 'description').text)
  assert.ok(repaired.warnings.some((warning) => /repair/i.test(warning)))
})

// F — Permissions, locked layers and manual layers are authoritative for repair.
test('F: repair respects typography permissions and never edits locked or manual layers', () => {
  const noTypography = repairLayout({
    design: overflowingDesign(),
    settings: { ...ALL_ON, customizeTypography: false },
    assets: assetLibrary,
  })
  const noTypographyTitle = textByRole(noTypography.design, 'title')
  assert.equal(noTypographyTitle.fontSize, 120)
  assert.equal(noTypographyTitle.displayLines, undefined)
  assert.deepEqual(
    analyzeLayout({ design: noTypography.design, assets: assetLibrary }).hardIssues,
    [],
  )

  const locked = baseLayer({
    id: 'locked-note',
    name: 'Locked note',
    role: 'decorative',
    type: 'text',
    text: 'Locked caption content that crosses the heading box',
    x: 100,
    y: 300,
    width: 300,
    height: 80,
    fontSize: 28,
    locked: true,
    aiProtected: true,
  })
  const manual = baseLayer({
    id: 'manual-note',
    name: 'Manual note',
    role: 'decorative',
    type: 'text',
    text: 'Manual caption content',
    x: 600,
    y: 260,
    width: 300,
    height: 80,
    fontSize: 28,
    userCreated: true,
  })
  const design = {
    ...overflowingDesign(),
    layers: [...overflowingDesign().layers, deepClone(locked), deepClone(manual)],
  }

  const repaired = repairLayout({ design, settings: ALL_ON, assets: assetLibrary })
  assert.deepEqual(repaired.design.layers.find((layer) => layer.id === 'locked-note'), locked)
  assert.deepEqual(repaired.design.layers.find((layer) => layer.id === 'manual-note'), manual)
  assert.ok(repaired.warnings.some((warning) => /locked|manual|protected/i.test(warning)))

  const analysis = analyzeLayout({ design: repaired.design, assets: assetLibrary })
  assert.equal(analysis.hardIssues.filter((issue) => issue.editable).length, 0)
  const validation = validateDesign({ design: repaired.design, settings: ALL_ON, assets: assetLibrary })
  assert.deepEqual(validation.errors, [])
  assert.ok(validation.warnings.some((warning) => /locked, manual or protected/i.test(warning)))
})

// G — Editor-facing behavior remains intact: editing, history hooks, persistence,
// viewport navigation and preview.
test('G: editor editing, undo/redo, template persistence, zoom/pan and preview remain wired', () => {
  const result = run({
    content: plan({
      topic: 'World Ozone Day',
      category: 'Environment',
      title: 'Protecting Our Atmosphere',
      description:
        'The ozone layer shields life on Earth from harmful ultraviolet radiation. Protecting it means reducing pollution and supporting global action for a healthier planet.',
      assetId: 'nature-earth-atmosphere',
      composition: 'image-first',
    }),
  })
  const title = textByRole(result.design, 'title')
  const edited = patchLayer(result.design.layers, title.id, {
    x: title.x + 20,
    y: title.y + 12,
    text: title.text,
    displayLines: title.displayLines,
  })
  const editedTitle = edited.find((layer) => layer.id === title.id)
  assert.equal(editedTitle.x, title.x + 20)
  assert.equal(editedTitle.y, title.y + 12)
  assert.deepEqual(editedTitle.displayLines, title.displayLines)

  const persisted = snapshotTemplateDocument({ ...result.design, layers: edited })
  const persistedTitle = persisted.layers.find((layer) => layer.id === title.id)
  assert.equal(persistedTitle.x, title.x + 20)
  assert.equal(persistedTitle.text, title.text)
  assert.deepEqual(persistedTitle.displayLines, title.displayLines)

  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /onUndo=\{undo\}/)
  assert.match(app, /onRedo=\{redo\}/)
  assert.match(app, /setPreviewOpen\(true\)/)
  assert.match(app, /<StoryPoster design=\{design\}/)

  const workspace = readFileSync(new URL('../src/components/Workspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /const \[viewport, setViewport\] = useState\(\{ zoom: 1, panX: 0, panY: 0 \}\)/)
  assert.match(workspace, /handleWheel/)
  assert.match(workspace, /zoomTo\(/)
  assert.match(workspace, /panX: current\.panX/)

  const canvas = readFileSync(new URL('../src/components/CanvasLayer.jsx', import.meta.url), 'utf8')
  assert.match(canvas, /displayTextLines\(layer\)/)
})
