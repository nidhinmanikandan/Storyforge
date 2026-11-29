export const initialStory = {
  id: 'intro',
  kicker: 'Creative Studio',
  category: 'Editorial / 2026',
  headline: 'STORIES\nWORTH\nTELLING',
  body: 'A visual idea, shaped into a clean and memorable story. Start with a topic and make it yours.',
  footer: 'Volume 01',
  art: 'orbit',
  topic: '',
}

const templates = [
  {
    id: 'launch',
    keywords: ['launch', 'product', 'brand', 'startup', 'tech', 'ai', 'app', 'business'],
    kicker: 'Introducing',
    category: 'Brand / New',
    body: 'A new idea takes shape. Clear, focused and built to stand out in a crowded feed.',
    footer: 'The Launch',
    art: 'grid',
  },
  {
    id: 'travel',
    keywords: ['travel', 'trip', 'journey', 'ocean', 'beach', 'mountain', 'adventure', 'city'],
    kicker: 'Field Notes',
    category: 'Travel / 2026',
    body: 'Some places stay with you. Capture the feeling, keep the memory, share the moment.',
    footer: 'On The Road',
    art: 'orbit',
  },
  {
    id: 'mind',
    keywords: ['mind', 'focus', 'habit', 'growth', 'motivation', 'inspire', 'life', 'wellness'],
    kicker: 'Daily Reminder',
    category: 'Perspective',
    body: 'Progress is quiet and steady. One intentional step is enough to change direction.',
    footer: 'Note To Self',
    art: 'type',
  },
  {
    id: 'food',
    keywords: ['food', 'coffee', 'recipe', 'kitchen', 'restaurant', 'cook'],
    kicker: 'Fresh Ideas',
    category: 'Taste / Studio',
    body: 'Simple ingredients, considered details. A small ritual worth slowing down for.',
    footer: 'Good Taste',
    art: 'grid',
  },
  {
    id: 'design',
    keywords: ['design', 'art', 'creative', 'style', 'fashion', 'photography'],
    kicker: 'The Process',
    category: 'Design / Notes',
    body: 'Ideas become work when they are given structure. Less noise, more intention.',
    footer: 'Studio Log',
    art: 'type',
  },
]

function headlineFromTopic(topic) {
  const words = topic
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)

  if (words.length === 0) return 'A FRESH\nIDEA'
  if (words.length <= 2) return words.join(' ').toUpperCase()
  if (words.length <= 4) {
    return `${words.slice(0, 2).join(' ')}\n${words.slice(2).join(' ')}`.toUpperCase()
  }
  return `${words.slice(0, 3).join(' ')}\n${words.slice(3, 5).join(' ')}`.toUpperCase()
}

export function createStory(rawTopic) {
  const topic = rawTopic.trim() || 'A fresh idea worth sharing'
  const normalized = topic.toLowerCase()
  const hash = [...topic].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const template =
    templates.find((item) =>
      item.keywords.some((keyword) => normalized.includes(keyword)),
    ) || templates[hash % templates.length]

  return {
    ...template,
    id: `${template.id}-${hash}`,
    topic,
    headline: headlineFromTopic(topic),
    footer: topic.length > 24 ? `${topic.slice(0, 24)}…` : topic,
  }
}
