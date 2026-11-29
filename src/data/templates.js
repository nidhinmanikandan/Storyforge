export const palettes = {
  sage: {
    label: 'Sage green',
    background: '#F5F1E7',
    shape: '#8DA77D',
    text: '#263B29',
    artwork: '#426B42',
  },
  mint: {
    label: 'Mint green',
    background: '#D9F8ED',
    shape: '#9EDCC6',
    text: '#246B50',
    artwork: '#4B9C70',
  },
  navy: {
    label: 'Navy blue',
    background: '#18234F',
    shape: '#344578',
    text: '#FFFFFF',
    artwork: '#C5CDE9',
  },
  mono: {
    label: 'Monochrome',
    background: '#E8E8E8',
    shape: '#B4B4B4',
    text: '#191919',
    artwork: '#555555',
  },
  peach: {
    label: 'Peach',
    background: '#F9E5D6',
    shape: '#E4AE91',
    text: '#63392C',
    artwork: '#A96749',
  },
}

export const paletteKeys = Object.keys(palettes)

export const layouts = [
  { value: 'editorial', label: 'Editorial' },
  { value: 'centered', label: 'Centered' },
]

export const illustrations = [
  { value: 'tree', label: 'Tree' },
  { value: 'planet', label: 'Planet' },
  { value: 'chip', label: 'Technology chip' },
  { value: 'wave', label: 'Ocean waves' },
  { value: 'none', label: 'None' },
]

export const defaultDesign = {
  topic: 'Nature',
  category: 'Environment',
  title: 'Did you know?',
  description: 'Trees absorb carbon dioxide and help regulate Earth\'s climate.',
  palette: 'sage',
  layout: 'editorial',
  fontFamily: 'Inter, sans-serif',
  fontSize: 130,
  fontWeight: 800,
  alignment: 'left',
  illustration: 'tree',
  showIllustration: true,
  assetId: null,
  assetSrc: null,
  illustrationSize: 100,
  illustrationOpacity: 100,
}

export function getIllustration(topic = '') {
  const value = topic.toLowerCase()
  if (/space|planet|moon|star|astronomy/.test(value)) return 'planet'
  if (/technology|computer|ai\b|robot|chip/.test(value)) return 'chip'
  if (/ocean|sea\b|water|marine/.test(value)) return 'wave'
  if (/nature|tree|forest|plant|environment/.test(value)) return 'tree'
  return 'none'
}
