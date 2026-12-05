import fs from 'node:fs/promises'
import path from 'node:path'
import { createStoryPipeline } from './backend/services/automation/pipeline.js'
import { validateDesign } from './src/designEngine/designValidator.js'
import { getContentRole } from './src/data/contentRoles.js'

const topics = [
  'How mangrove forests protect coastlines from erosion',
  'Why fireflies synchronize their glowing patterns at night',
  'How mycelium networks help forests share nutrients',
  'Why monarch butterflies migrate thousands of miles',
  'How coral reefs build habitats for ocean life'
]

const pipeline = createStoryPipeline()
const outDir = path.resolve('output/automation-nature-test')
await fs.mkdir(outDir, { recursive: true })
const results = []
let previousComposition = null
const previousSignatures = []
for (let i=0;i<topics.length;i++) {
  const topic = topics[i]
  const result = await pipeline({
    topic,
    config: { designMode: 'auto', templateId: null },
    variationSeed: i,
    previousComposition,
    previousSignatures: [...previousSignatures],
  })
  const name = `nature-${i+1}.jpg`
  await fs.writeFile(path.join(outDir, name), result.image)
  const validation = validateDesign({ design: result.design, settings: { generateContent:true, selectTemplate:true, selectAssets:true, selectPalette:true, customizeTypography:true }, assets: [], baseDesign: result.design })
  const layers = result.design.layers || []
  const text = (role) => layers.find(l=>l?.type==='text' && getContentRole(l)===role)?.text || ''
  const sig = result.summary?.compositionSignature || null
  previousComposition = result.summary?.appliedComposition || previousComposition
  if (sig) previousSignatures.push(sig)
  results.push({
    index:i+1,
    topic,
    file:name,
    bytes: result.imageBytes,
    title:text('title'),
    description:text('description'),
    topicLayer:text('topic'),
    templateId: result.templateId,
    paletteId: result.summary?.paletteId || result.design?.palette,
    composition: result.summary?.appliedComposition || result.summary?.compositionId,
    assetIds: result.summary?.assetIds || [],
    heroAsset: result.summary?.heroAsset || null,
    signature:sig,
    attempts: result.summary?.attempts || 1,
    validationErrors: validation.errors.length,
    validationWarnings: validation.warnings.length,
  })
}
console.log(JSON.stringify({ outDir, results }, null, 2))
