// Local design tokens for the fixed 1080 x 1920 poster canvas.
// These are initial constraints used by the deterministic composition engine,
// not rigid requirements. All values are document coordinates, not screen pixels.

import { palettes } from '../data/templates.js'

export const CANVAS = Object.freeze({ width: 1080, height: 1920 })

export const SAFE = Object.freeze({
  left: 88,
  top: 96,
  right: CANVAS.width - 88,
  bottom: CANVAS.height - 104,
})

export const SPACING = Object.freeze([8, 16, 24, 32, 48, 64, 96, 128])

export const TYPE_SCALE = Object.freeze({
  displayMin: 88,
  displayMax: 180,
  bodyMin: 32,
  bodyMax: 48,
  labelMin: 22,
  labelMax: 30,
})

export const HERO = Object.freeze({ minRatio: 0.55, maxRatio: 0.85 })

export const DECORATION_OPACITY = Object.freeze({ min: 0.08, max: 0.3 })

export const COMPOSITION_IDS = Object.freeze([
  'bold-typography',
  'image-dominant',
  'minimal-editorial',
  'technical',
  'swiss-grid',
  'asymmetric-editorial',
  'abstract-geometric',
  'split-composition',
  'minimal-premium',
])

export const COMPOSITION_LABELS = Object.freeze({
  'bold-typography': 'Bold typography',
  'image-dominant': 'Image-dominant',
  'minimal-editorial': 'Minimal editorial',
  technical: 'Scientific / technical diagram',
  'swiss-grid': 'Swiss-inspired grid',
  'asymmetric-editorial': 'Asymmetrical editorial',
  'abstract-geometric': 'Abstract geometric',
  'split-composition': 'Split composition',
  'minimal-premium': 'Minimal premium',
})

export const COLOR_ROLE_KEYS = Object.freeze([
  'background',
  'primary',
  'secondary',
  'accent',
  'muted',
  'outline',
  'text',
])

const HEX = /^#[0-9a-f]{6}$/i

function normalizeHex(value) {
  return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : null
}

function component(hex, index) {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16)
}

export function mixHex(first, second, amount = 0.5) {
  const a = normalizeHex(first)
  const b = normalizeHex(second)
  if (!a || !b) return a || b || '#FFFFFF'
  const t = Math.min(1, Math.max(0, Number(amount) || 0))
  const parts = [0, 1, 2].map((index) => {
    const value = Math.round(component(a, index) * (1 - t) + component(b, index) * t)
    return Math.min(255, Math.max(0, value)).toString(16).padStart(2, '0')
  })
  return `#${parts.join('')}`
}

export function relativeLuminance(color) {
  const hex = normalizeHex(color)
  if (!hex) return null
  const channels = [0, 1, 2].map((index) => {
    const value = component(hex, index) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function blendHex(color, background, opacity = 1) {
  const foreground = normalizeHex(color)
  const backdrop = normalizeHex(background)
  if (!foreground || !backdrop) return foreground || backdrop || null
  const alpha = clamp(opacity, 0, 1)
  const parts = [0, 1, 2].map((index) => {
    const value = Math.round(component(foreground, index) * alpha + component(backdrop, index) * (1 - alpha))
    return Math.min(255, Math.max(0, value)).toString(16).padStart(2, '0')
  })
  return `#${parts.join('')}`
}

export function contrastRatio(first, second) {
  const a = relativeLuminance(first)
  const b = relativeLuminance(second)
  if (a === null || b === null) return null
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

export function getPaletteRoles(paletteId) {
  const palette = palettes[paletteId] || palettes.sage
  const background = normalizeHex(palette.background) || '#FFFFFF'
  const text = normalizeHex(palette.text) || '#111111'
  const primary = normalizeHex(palette.artwork) || text
  const secondary = normalizeHex(palette.shape) || primary
  return {
    background,
    primary,
    secondary,
    accent: primary,
    text,
    muted: mixHex(secondary, background, 0.45),
    outline: mixHex(text, background, 0.35),
  }
}

export function clamp(value, min, max) {
  const number = Number(value)
  if (!Number.isFinite(number)) return min
  return Math.min(max, Math.max(min, number))
}

export function spacingStep(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return SPACING[0]
  return SPACING.reduce((nearest, step) =>
    Math.abs(step - number) < Math.abs(nearest - number) ? step : nearest,
  )
}
