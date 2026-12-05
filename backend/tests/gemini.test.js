import test from 'node:test'
import assert from 'node:assert/strict'
import {
  generateDesignPlan,
  generateStoryContent,
  generateStoryTopics,
  sanitizeDesignRequest,
  validateCreativeBrief,
} from '../services/gemini.js'

const ALL_ON = {
  generateContent: true,
  selectTemplate: true,
  selectAssets: true,
  selectPalette: true,
  customizeTypography: true,
}

const EARTH = {
  id: 'nature-earth',
  name: 'Earth Globe',
  subject: 'Earth',
  category: 'nature',
  type: 'svg',
  tags: ['earth', 'globe', 'planet earth', 'world', 'environment'],
  aliases: ['earth globe', 'planet earth'],
  description: 'An Earth globe with oceans and continents.',
}
const RINGED = {
  id: 'space-planet',
  name: 'Ringed Planet',
  subject: 'Ringed planet',
  category: 'space',
  type: 'svg',
  tags: ['planet', 'space', 'orbit'],
  aliases: ['ringed planet'],
  notSubjects: ['earth', 'globe', 'planet earth'],
  description: 'A ringed planet. It is not Earth.',
}

function makeRequest(overrides = {}) {
  return {
    prompt: 'Create a World Ozone Day poster.',
    style: 'auto',
    settings: { ...ALL_ON },
    templates: [
      {
        id: 'builtin-test',
        name: 'Test Template',
        category: 'Nature',
        tags: ['nature', 'environment'],
        style: 'editorial',
        mood: 'Calm',
        aiEnabled: true,
        hasDocument: true,
        contentRoles: ['title', 'description', 'category', 'topic'],
        layerSlots: [
          { id: 'layer-template-illustration', type: 'svg', role: 'illustration', aiReplaceable: true },
          { id: 'layer-heading', type: 'text', role: 'heading', contentRole: 'title' },
        ],
      },
    ],
    assets: [EARTH, RINGED],
    palettes: [
      {
        id: 'mint',
        label: 'Mint green',
        mood: 'Fresh and clean',
        tags: ['fresh', 'green'],
        colorHints: ['mint', 'mint green'],
        colors: { background: '#D9F8ED', primary: '#4B9C70', secondary: '#9EDCC6', accent: '#4B9C70', text: '#246B50' },
      },
      {
        id: 'navy',
        label: 'Navy blue',
        mood: 'Confident and technical',
        tags: ['blue', 'night'],
        colorHints: ['navy', 'dark blue'],
        colors: { background: '#18234F', primary: '#C5CDE9', secondary: '#344578', accent: '#C5CDE9', text: '#FFFFFF' },
      },
    ],
    document: {
      paletteId: 'sage',
      layout: 'editorial',
      layerSlots: [{ id: 'current-slot', type: 'svg', role: 'illustration', aiReplaceable: true }],
    },
    previous: { templateId: null, paletteId: null, assetIds: [] },
    allowedFontFamilies: ['Inter, sans-serif', 'Poppins, sans-serif'],
    ...overrides,
  }
}

function makeBrief(overrides = {}) {
  return {
    topic: 'World Ozone Day',
    purpose: 'educate',
    audience: 'general',
    mood: 'Fresh and optimistic',
    visualConcept: 'Earth globe with a bold heading',
    style: 'editorial',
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
    designRationale: 'Earth and mint convey an environmental topic.',
    ...overrides,
  }
}

function makeResponse(overrides = {}) {
  return {
    content: {
      topic: 'Create a World Ozone Day poster.',
      category: 'Environment',
      title: 'Protect the ozone layer',
      description: 'The ozone layer absorbs harmful ultraviolet radiation from the sun.',
    },
    creativeBrief: makeBrief(),
    templateId: 'builtin-test',
    paletteId: 'navy',
    assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'nature-earth' }],
    typography: { fontFamily: 'Poppins, sans-serif', titleFontSize: 140, fontWeight: 800 },
    reasoningSummary: 'Mint and Earth suit the topic.',
    ...overrides,
  }
}

function clientFor(payload, options = {}) {
  const calls = []
  return {
    calls,
    models: {
      async generateContent(params) {
        calls.push(params)
        if (options.failFirst && calls.length === 1) {
          const error = new Error('Service temporarily unavailable')
          error.status = 503
          throw error
        }
        if (options.permanentError) {
          const error = new Error('Invalid request')
          error.status = 400
          throw error
        }
        if (options.neverResolve) return new Promise(() => {})
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          candidates: [{ finishReason: 'STOP' }],
        }
      },
    },
  }
}

test('validated topic is a concise semantic topic, never the raw prompt', async () => {
  const rawPrompt = 'Create a World Ozone Day poster.'
  const result = await generateDesignPlan(
    makeRequest({ prompt: rawPrompt }),
    { client: clientFor(makeResponse()), timeoutMs: 1000 },
  )
  assert.equal(result.content.topic, 'World Ozone Day')
  assert.notEqual(result.content.topic, rawPrompt)
  assert.ok(!result.content.title.includes('Color:'))
})

test('a generic brief topic never replaces the semantic subject in the original prompt', async () => {
  const prompt = 'Create a poster about artificial intelligence using circuit imagery and a navy palette.'
  const base = makeResponse()
  const result = await generateDesignPlan(
    makeRequest({ prompt }),
    {
      client: clientFor(
        makeResponse({
          content: { ...base.content, topic: 'Poster' },
          creativeBrief: makeBrief({ topic: 'Poster' }),
        }),
      ),
      timeoutMs: 1000,
    },
  )
  assert.equal(result.creativeBrief.topic, 'Artificial Intelligence')
  assert.equal(result.content.topic, 'Artificial Intelligence')
  assert.doesNotMatch(result.content.topic, /palette|circuit|poster/i)
})

test('creative brief fields are bounded, sanitized and separated into explicit vs inferred', async () => {
  const unsafeBrief = makeBrief({
    mood: '<script>alert(1)</script> https://example.com',
    visualConcept: 'file:///etc/passwd',
    designRationale: 'const x = 1;',
    style: 'not-a-style',
    composition: 'chaos',
    requirements: {
      explicit: {
        paletteHint: 'javascript:alert(1)',
        assetSubject: 'C:\\secret\\earth.svg',
        headlineEmphasis: 'huge',
        illustrationEmphasis: 'unspecified',
        alignmentHint: 'diagonal',
        text: { headline: '<b>Hello</b>', supportingText: null, category: null },
      },
      inferred: {
        paletteHint: 'https://example.com/palette',
        assetSubject: '../assets/earth.svg',
        headlineEmphasis: 'huge',
        illustrationEmphasis: 'huge',
        alignmentHint: 'diagonal',
        composition: 'random',
      },
    },
  })
  const result = await generateDesignPlan(
    makeRequest(),
    { client: clientFor(makeResponse({ creativeBrief: unsafeBrief })), timeoutMs: 1000 },
  )
  const brief = result.creativeBrief
  assert.equal(brief.mood, null)
  assert.equal(brief.visualConcept, null)
  assert.equal(brief.designRationale, null)
  assert.equal(brief.style, 'auto')
  assert.equal(brief.composition, 'auto')
  assert.equal(brief.requirements.explicit.paletteHint, null)
  assert.equal(brief.requirements.explicit.assetSubject, null)
  assert.equal(brief.requirements.explicit.headlineEmphasis, 'unspecified')
  assert.equal(brief.requirements.explicit.alignmentHint, 'unspecified')
  assert.equal(brief.requirements.explicit.text.headline, null)
  assert.equal(brief.requirements.inferred.illustrationEmphasis, 'unspecified')
  assert.equal(brief.requirements.inferred.headlineEmphasis, 'unspecified')
  assert.ok(!JSON.stringify(result).includes('javascript:'))
  assert.ok(!JSON.stringify(result).includes('<script>'))
  assert.ok(!JSON.stringify(result).includes('C:\\'))
})

test('explicit palette request overrides the model choice and typography conflict is reported', async () => {
  const result = await generateDesignPlan(
    makeRequest({
      prompt: 'Create a World Ozone Day poster.\nColor: mint green.\nLarge heading.',
      settings: { ...ALL_ON, customizeTypography: false },
    }),
    { client: clientFor(makeResponse({ paletteId: 'navy' })), timeoutMs: 1000 },
  )
  assert.equal(result.paletteId, 'mint')
  assert.equal(result.typography, null)
  assert.ok(result.warnings.includes('Large headline requested, but typography automation is disabled.'))
  assert.equal(result.creativeBrief.requirements.explicit.paletteHint, 'mint green')
  assert.equal(result.creativeBrief.requirements.inferred.paletteHint, 'mint green')
})

test('disabled automation settings are authoritative but the brief is still returned', async () => {
  const result = await generateDesignPlan(
    makeRequest({
      prompt: 'Create a World Ozone Day poster.\nImage: Earth.',
      settings: Object.fromEntries(Object.keys(ALL_ON).map((key) => [key, false])),
    }),
    { client: clientFor(makeResponse()), timeoutMs: 1000 },
  )
  assert.equal(result.content, null)
  assert.equal(result.templateId, null)
  assert.equal(result.paletteId, null)
  assert.deepEqual(result.assetAssignments, [])
  assert.equal(result.typography, null)
  assert.ok(result.creativeBrief)
  assert.equal(result.creativeBrief.requirements.explicit.assetSubject, 'Earth')
})

test('invalid template, palette and asset IDs are dropped', async () => {
  const result = await generateDesignPlan(
    makeRequest(),
    {
      client: clientFor(
        makeResponse({
          templateId: 'missing-template',
          paletteId: 'missing-palette',
          assetAssignments: [
            { layerId: 'layer-template-illustration', assetId: 'missing-asset' },
            { layerId: 'not-a-slot', assetId: 'nature-earth' },
          ],
        }),
      ),
      timeoutMs: 1000,
    },
  )
  assert.equal(result.templateId, null)
  assert.equal(result.paletteId, null)
  assert.deepEqual(result.assetAssignments, [])
})

test('unavailable explicit subject becomes a structured unmet requirement', async () => {
  const result = await generateDesignPlan(
    makeRequest({ prompt: 'Poster with a realistic elephant illustration.' }),
    {
      client: clientFor(
        makeResponse({
          assetAssignments: [{ layerId: 'layer-template-illustration', assetId: 'space-planet' }],
        }),
      ),
      timeoutMs: 1000,
    },
  )
  assert.deepEqual(result.assetAssignments, [])
  assert.ok(result.unmetRequirements.some((item) => item.includes('elephant')))
  assert.ok(result.warnings.some((warning) => warning.includes('unrelated asset')))
})

test('temporary Gemini failures retry while permanent failures do not', async () => {
  const temporary = clientFor(makeResponse(), { failFirst: true })
  await generateDesignPlan(makeRequest(), { client: temporary, timeoutMs: 1000 })
  assert.equal(temporary.calls.length, 2)

  const contentTemporary = clientFor(
    {
      topic: 'unused',
      category: 'Nature',
      title: 'Coral reef resilience',
      description:
        'Coral reefs support diverse marine life, buffer coastlines, and recover through healthy ecological connections over time.',
    },
    { failFirst: true },
  )
  const content = await generateStoryContent('Coral reefs', {
    client: contentTemporary,
    timeoutMs: 1000,
  })
  assert.equal(content.topic, 'Coral reefs')
  assert.equal(contentTemporary.calls.length, 2)

  const topicTemporary = clientFor(
    { topics: [{ topic: 'Coral reef migration', angle: 'Seasonal ecosystem change' }] },
    { failFirst: true },
  )
  const topics = await generateStoryTopics(
    { topic: 'Coral reefs', count: 1 },
    { client: topicTemporary, timeoutMs: 1000 },
  )
  assert.deepEqual(topics, ['Coral reef migration'])
  assert.equal(topicTemporary.calls.length, 2)

  const permanent = clientFor(makeResponse(), { permanentError: true })
  await assert.rejects(
    generateDesignPlan(makeRequest(), { client: permanent, timeoutMs: 1000 }),
    (error) => error.status === 400,
  )
  assert.equal(permanent.calls.length, 1)
})

test('SDK receives bounded timeout and cancellation options, and deadline is enforced', async () => {
  const client = clientFor(makeResponse(), { neverResolve: true })
  await assert.rejects(
    generateDesignPlan(makeRequest(), { client, timeoutMs: 40 }),
    (error) => error.code === 'GEMINI_TIMEOUT' && error.status === 504,
  )
  assert.equal(client.calls.length, 1)
  assert.ok(client.calls[0].config.abortSignal instanceof AbortSignal)
  assert.equal(client.calls[0].config.httpOptions.timeout > 0, true)

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    generateDesignPlan(makeRequest(), { client: clientFor(makeResponse()), signal: controller.signal, timeoutMs: 1000 }),
    (error) => error.code === 'REQUEST_CANCELED' && error.status === 499,
  )
})

test('sanitization preserves meaningful prompt line breaks and strips unsafe brief text', () => {
  const context = sanitizeDesignRequest(
    makeRequest({
      prompt: 'Create a World Ozone Day poster.\nColor: mint green.\nImage: Earth.\nLarge heading.',
    }),
  )
  assert.equal(context.promptLines.length, 4)
  assert.equal(context.promptLines[1], 'Color: mint green.')
  assert.equal(context.hints.assetSubject, 'Earth')

  const brief = validateCreativeBrief(
    { ...makeBrief(), topic: 'javascript:alert(1)' },
    context,
  )
  assert.equal(brief.topic, 'World Ozone Day')
  assert.equal(brief.requirements.explicit.paletteHint, 'mint green')
})
