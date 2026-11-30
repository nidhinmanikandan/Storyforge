// Local visual-importance rules. Roles drive scale, weight, position and
// prominence decisions in the engine; they are not exposed as AI scores.

import { CANVAS, clamp } from './designTokens.js'

export const VISUAL_ROLES = Object.freeze([
  'primary-focal-point',
  'secondary-focal-point',
  'supporting-content',
  'contextual-label',
  'decorative-element',
])

const STYLE_PRESETS = {
  minimal: { headlineScale: 0.92, bodyScale: 0.78, decoration: 0 },
  editorial: { headlineScale: 1, bodyScale: 0.82, decoration: 1 },
  'bold-typography': { headlineScale: 1.12, bodyScale: 0.72, decoration: 0 },
  playful: { headlineScale: 1.06, bodyScale: 0.84, decoration: 1 },
  corporate: { headlineScale: 1, bodyScale: 0.78, decoration: 1 },
  auto: { headlineScale: 1, bodyScale: 0.8, decoration: 1 },
}

export function hierarchyFor({ focalPoint = 'headline', style = 'auto', headlineSize = 140, bodySize = 40 } = {}) {
  const preset = STYLE_PRESETS[style] || STYLE_PRESETS.auto
  const primaryIsHero = focalPoint === 'illustration'
  const headline = Math.round(clamp(headlineSize * preset.headlineScale, 72, 180))
  const body = Math.round(clamp(bodySize * preset.bodyScale, 28, Math.max(30, headline - 48)))
  return {
    'primary-focal-point': {
      subject: primaryIsHero ? 'hero illustration' : 'headline',
      scale: primaryIsHero ? 'dominant-image' : 'oversized-type',
      contrast: 'maximum',
      spacing: 'protected',
      prominence: 1,
    },
    'secondary-focal-point': {
      subject: primaryIsHero ? 'headline' : 'hero illustration',
      scale: primaryIsHero ? headline : 'supporting-image',
      contrast: 'high',
      spacing: 'aligned-to-primary',
      prominence: 0.72,
    },
    'supporting-content': {
      subject: 'supporting text',
      scale: body,
      contrast: 'medium-high',
      spacing: 'rhythmic',
      prominence: 0.4,
    },
    'contextual-label': {
      subject: 'category and topic labels',
      scale: 22,
      contrast: 'medium',
      spacing: 'tight',
      prominence: 0.22,
    },
    'decorative-element': {
      subject: 'procedural graphics',
      scale: 'bounded-region',
      contrast: 'low',
      spacing: 'behind-or-around-hero',
      prominence: Math.round(clamp(preset.decoration * 0.18, 0, 0.2) * 100) / 100,
    },
  }
}

export function balanceBias(zones = {}) {
  const weighted = [zones.headline, zones.body, zones.hero].filter(Boolean)
  if (!weighted.length) return 0.5
  const meanX = weighted.reduce((sum, zone) => sum + zone.x + zone.width / 2, 0) / weighted.length
  return Number((1 - Math.abs(meanX - CANVAS.width / 2) / CANVAS.width).toFixed(3))
}
