import test from 'node:test'
import assert from 'node:assert/strict'

import {
  LAYER_ROLES,
  applyLayoutToLayers,
  createDefaultDocument,
} from '../src/data/defaultLayers.js'
import { migrateDocumentContentRoles } from '../src/data/contentRoles.js'
import { CANVAS } from '../src/designEngine/designTokens.js'
import { analyzeLayout } from '../src/designEngine/layoutConstraints.js'

const RIGHT_MARGIN = 100

function byRole(design, role) {
  return design.layers.find((layer) => layer.role === role)
}

function assertHeaderFooter(design) {
  const category = byRole(design, LAYER_ROLES.CATEGORY)
  const topic = byRole(design, LAYER_ROLES.TOPIC)
  const footer = byRole(design, LAYER_ROLES.FOOTER)

  // Category is removed as a visual header label; topic stays top-right.
  assert.equal(category, undefined)
  assert.equal(topic.textAlign, 'right')
  assert.equal(topic.x + topic.width, CANVAS.width - RIGHT_MARGIN)

  // The watermark sits bottom-right and keeps the existing right margin.
  assert.equal(footer.textAlign, 'right')
  assert.equal(footer.x + footer.width, CANVAS.width - RIGHT_MARGIN)

  // Repositioning must not introduce hard layout failures.
  assert.deepEqual(analyzeLayout({ design }).hardIssues, [])
}

test('default poster templates keep topic header and footer clear of the Story UI', () => {
  for (const layout of ['editorial', 'centered']) {
    assertHeaderFooter(
      createDefaultDocument({
        layout,
        category: 'Environment',
        topic: 'Nature',
      }),
    )
  }
})

test('layout changes keep the right-aligned header and footer without adding a category layer', () => {
  const design = createDefaultDocument({ layout: 'editorial', category: 'Environment', topic: 'Nature' })
  const legacy = migrateDocumentContentRoles({
    ...design,
    layers: [
      ...design.layers,
      {
        id: 'layer-category',
        name: 'Category',
        role: LAYER_ROLES.CATEGORY,
        type: 'text',
        contentRole: 'category',
        x: 100,
        y: 74,
        width: 436,
        height: 52,
        text: 'ENVIRONMENT',
        textAlign: 'left',
      },
    ].map((layer) => {
      if (layer.role === LAYER_ROLES.FOOTER) return { ...layer, textAlign: 'left', x: 100, width: 480 }
      return layer
    }),
  })

  const updated = { ...legacy, layers: applyLayoutToLayers(legacy.layers, 'editorial', 'sage') }
  assertHeaderFooter(updated)
})
