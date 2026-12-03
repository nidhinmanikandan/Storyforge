import { builtInTemplates } from '../../data/builtInTemplates.js'
import { createDefaultDocument } from '../../data/defaultLayers.js'

const builtInStories = [
  {
    topic: 'The natural world',
    category: 'Nature',
    title: 'Stay curious.',
    description: 'The natural world is full of small wonders.',
  },
  {
    topic: 'Finding focus',
    category: 'Motivation',
    title: 'Find your rhythm.',
    description: 'Make a little room for what matters.',
  },
  {
    topic: 'Creative practice',
    category: 'Lifestyle',
    title: 'Make it real.',
    description: 'Small steps turn good ideas into something more.',
  },
  {
    topic: 'The universe',
    category: 'Science',
    title: 'Think big.',
    description: 'There is always more beyond what we can see.',
  },
  {
    topic: 'New technology',
    category: 'Technology',
    title: 'Build what is next.',
    description: 'Curiosity is where every new idea begins.',
  },
  {
    topic: 'Everyday moments',
    category: 'Editorial',
    title: 'Take the scenic route.',
    description: 'Notice the details along the way.',
  },
]

const extraStories = [
  {
    id: 'gallery-quiet-focus',
    name: 'Quiet focus',
    category: 'Motivation',
    palette: 'mono',
    layout: 'centered',
    illustration: 'none',
    topic: 'Mindful work',
    title: 'Make room to think.',
    description: 'A little space can make a big difference.',
  },
  {
    id: 'gallery-new-ideas',
    name: 'New ideas',
    category: 'Business',
    palette: 'navy',
    layout: 'editorial',
    illustration: 'chip',
    topic: 'Creative thinking',
    title: 'Start with a question.',
    description: 'The best ideas begin with curiosity.',
  },
  {
    id: 'gallery-slow-living',
    name: 'Slow living',
    category: 'Lifestyle',
    palette: 'peach',
    layout: 'centered',
    illustration: 'wave',
    topic: 'Everyday moments',
    title: 'Take the long way.',
    description: 'Notice what is already around you.',
  },
  {
    id: 'gallery-small-wonders',
    name: 'Small wonders',
    category: 'Science',
    palette: 'mint',
    layout: 'editorial',
    illustration: 'planet',
    topic: 'The natural world',
    title: 'Look a little closer.',
    description: 'There is more to discover than you think.',
  },
]

export const galleryTemplates = [
  ...builtInTemplates.map((template, index) => {
    const story = builtInStories[index]
    return {
      id: template.id,
      name: template.name,
      category: story.category,
      document: createDefaultDocument({
        ...story,
        palette: template.document.palette,
        layout: template.document.layout,
        illustration: template.document.illustration,
      }),
    }
  }),
  ...extraStories.map(({ id, name, category, ...design }) => ({
    id,
    name,
    category,
    document: createDefaultDocument(design),
  })),
]

export const heroTemplates = [
  galleryTemplates[0],
  galleryTemplates[2],
  galleryTemplates[3],
  galleryTemplates[4],
  galleryTemplates[6],
  galleryTemplates[8],
]
