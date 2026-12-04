import { generateStoryTopics as defaultGenerateStoryTopics } from '../gemini.js'
import { automationError } from './config.js'

const MAX_BATCH = 20
const MAX_ROUNDS = 40

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'how',
  'in',
  'into',
  'is',
  'it',
  'of',
  'on',
  'or',
  'that',
  'the',
  'their',
  'this',
  'to',
  'was',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'with',
  'your',
])

export function cleanTopic(value, max = 120) {
  if (typeof value !== 'string') return ''
  return Array.from(value)
    .map((character) => {
      const codePoint = character.codePointAt(0)
      return codePoint < 32 || character === '<' || character === '>' ? ' ' : character
    })
    .join('')
    .replace(/[`*_#>]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?-]+|[\s.,;:!?-]+$/g, '')
    .trim()
    .slice(0, max)
}

export function topicKey(value) {
  return cleanTopic(value, 200)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function topicTokens(value) {
  return new Set(
    topicKey(value)
      .split(' ')
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
  )
}

export function topicsAreSimilar(left, right) {
  const leftKey = topicKey(left)
  const rightKey = topicKey(right)
  if (!leftKey || !rightKey) return false
  if (leftKey === rightKey) return true
  if (leftKey.includes(rightKey) || rightKey.includes(leftKey)) return true

  const leftTokens = topicTokens(left)
  const rightTokens = topicTokens(right)
  if (!leftTokens.size || !rightTokens.size) return false
  let intersection = 0
  for (const token of leftTokens) {
    if (rightTokens.has(token)) intersection += 1
  }
  const union = leftTokens.size + rightTokens.size - intersection
  return union > 0 && intersection / union >= 0.6
}

export function isDuplicateTopic(candidate, existing) {
  const key = topicKey(candidate)
  if (!key) return true
  return existing.some((entry) => topicsAreSimilar(candidate, entry))
}

/**
 * Ask Gemini for distinct topics, validate them locally, and keep requesting
 * only the missing count until the plan is complete. Duplicate or near-duplicate
 * topics are rejected rather than silently saved.
 */
export async function planDistinctTopics(
  { topic, count, avoidTopics = [], generateTopics = defaultGenerateStoryTopics },
  options = {},
) {
  const baseTopic = cleanTopic(topic, 120)
  const total = Math.max(1, Number(count) || 0)
  if (!baseTopic) {
    throw automationError('A base topic is required.', 400, 'INVALID_TOPIC')
  }

  const accepted = []
  const seen = [...avoidTopics.map((entry) => cleanTopic(entry, 120)).filter(Boolean)]
  let lastError = null

  for (let round = 0; round < MAX_ROUNDS && accepted.length < total; round += 1) {
    const remaining = total - accepted.length
    const batchSize = Math.min(MAX_BATCH, remaining)
    let batch = []
    try {
      batch = await generateTopics(
        {
          topic: baseTopic,
          count: batchSize,
          avoidTopics: [...seen, ...accepted],
        },
        options,
      )
    } catch (error) {
      lastError = error
      if (!accepted.length) throw error
      break
    }

    for (const raw of Array.isArray(batch) ? batch : []) {
      const candidate = cleanTopic(raw, 120)
      if (!candidate || candidate.length < 3) continue
      if (isDuplicateTopic(candidate, [...seen, ...accepted])) continue
      accepted.push(candidate)
      if (accepted.length >= total) break
    }
  }

  if (accepted.length < total) {
    const reason = lastError?.message ? ` ${lastError.message}` : ''
    throw automationError(
      `Only ${accepted.length} of ${total} distinct topics could be generated.${reason}`,
      502,
      'TOPIC_PLAN_INCOMPLETE',
    )
  }

  return accepted
}

export function validateTopicPlan(topics, expectedCount, avoidTopics = []) {
  if (!Array.isArray(topics) || topics.length !== expectedCount) {
    throw automationError(
      `The content plan must contain exactly ${expectedCount} topics.`,
      400,
      'INVALID_TOPIC_PLAN',
    )
  }
  const cleaned = topics.map((entry) => cleanTopic(entry, 120))
  const seen = []
  for (const topic of cleaned) {
    if (topic.length < 3) {
      throw automationError('Every content plan topic needs at least 3 characters.', 400, 'INVALID_TOPIC')
    }
    if (isDuplicateTopic(topic, [...seen, ...avoidTopics])) {
      throw automationError(
        `The topic "${topic}" duplicates or closely repeats another topic in the plan.`,
        400,
        'DUPLICATE_TOPIC',
      )
    }
    seen.push(topic)
  }
  return cleaned
}
