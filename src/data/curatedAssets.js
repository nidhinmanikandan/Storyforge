import { curatedAssetMetadata } from './curatedAssetMetadata.js'

const entries = [
  ['nature-earth-geo', 'Geometric Earth', 'Earth', 'nature', ['earth', 'globe', 'world', 'geometric'], ['planet earth', 'world globe']],
  ['nature-earth-minimal', 'Minimal Earth', 'Earth', 'nature', ['earth', 'globe', 'minimal', 'world'], ['minimal globe']],
  ['nature-earth-atmosphere', 'Earth with atmosphere', 'Earth', 'nature', ['earth', 'ozone', 'atmosphere', 'globe'], ['ozone layer earth']],
  ['nature-leaf-branch', 'Leaf branch', 'Leaf branch', 'nature', ['leaf', 'branch', 'botanical', 'plant'], ['foliage branch']],
  ['nature-tree-geo', 'Geometric tree', 'Tree', 'nature', ['tree', 'forest', 'geometric', 'nature'], ['conifer']],
  ['nature-mountain-geo', 'Layered mountains', 'Mountain', 'nature', ['mountain', 'landscape', 'geometric'], ['mountain range']],
  ['nature-ocean-wave', 'Ocean waves', 'Ocean waves', 'nature', ['ocean', 'wave', 'water', 'marine'], ['sea waves']],
  ['nature-sun-horizon', 'Sun and horizon', 'Sun', 'nature', ['sun', 'horizon', 'daylight', 'landscape'], ['sunrise']],
  ['tech-microchip', 'Microchip', 'Microchip', 'technology', ['chip', 'processor', 'ai', 'technology'], ['computer chip']],
  ['tech-circuit-network', 'Circuit network', 'Circuit network', 'technology', ['circuit', 'network', 'technology'], ['electronic network']],
  ['science-atom', 'Atom', 'Atom', 'technology', ['atom', 'science', 'physics', 'molecule'], ['atomic structure']],
  ['science-satellite', 'Satellite', 'Satellite', 'technology', ['satellite', 'space', 'orbit'], ['spacecraft']],
  ['abstract-connected-nodes', 'Connected nodes', 'Network', 'technology', ['network', 'nodes', 'connection', 'community'], ['connected points']],
  ['decor-concentric-rings', 'Concentric rings', 'Rings', 'decorations', ['rings', 'orbit', 'atmosphere'], ['circles']],
  ['decor-dashed-orbit', 'Dashed orbit', 'Orbit', 'decorations', ['orbit', 'dashed', 'path'], ['ellipse']],
  ['decor-dot-grid', 'Dot grid', 'Grid', 'decorations', ['grid', 'dots', 'pattern'], ['dotted grid']],
  ['shapes-geometric-arch', 'Geometric arch', 'Arch', 'shapes', ['arch', 'frame', 'geometry'], ['curved frame']],
  ['shapes-thin-grid', 'Thin-line grid', 'Grid', 'shapes', ['grid', 'lines', 'structure'], ['line grid']],
  ['abstract-organic-shape', 'Organic shape', 'Abstract shape', 'shapes', ['organic', 'blob', 'abstract'], ['freeform']],
  ['decor-divider', 'Accent divider', 'Divider', 'decorations', ['divider', 'line', 'accent'], ['rule line']],
]

const directory = {
  nature: 'nature',
  technology: 'technology',
  decorations: 'decorations',
  shapes: 'shapes',
}

export const curatedAssets = entries.map(([id, name, subject, category, tags, aliases]) => ({
  id,
  name,
  subject,
  type: 'svg',
  category,
  tags,
  aliases,
  description: `${name} — original lightweight vector artwork for local editorial and scientific poster compositions.`,
  src: `/assets/${directory[category]}/${id}.svg`,
  ...curatedAssetMetadata[id],
}))
