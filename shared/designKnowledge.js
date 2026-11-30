// Concise, reusable design principles supplied to the Gemini design planner.
// These are recommendations only; Phase 6A does not change layer geometry.

export const EMPHASIS_VALUES = ['small', 'normal', 'large', 'dominant', 'unspecified']

export const COMPOSITION_VALUES = [
  'typography-first',
  'image-first',
  'centered',
  'editorial',
  'split',
  'minimal',
  'auto',
]

export const PURPOSE_VALUES = [
  'educate',
  'announce',
  'promote',
  'inspire',
  'celebrate',
  'inform',
  'unspecified',
]

export const AUDIENCE_VALUES = [
  'general',
  'students',
  'professionals',
  'families',
  'community',
  'unspecified',
]

export const FOCUS_VALUES = [
  'headline',
  'illustration',
  'supporting-text',
  'background',
  'unspecified',
]

export const ALIGNMENT_VALUES = ['left', 'center', 'right', 'unspecified']

export const DESIGN_STYLE_VALUES = [
  'auto',
  'minimal',
  'editorial',
  'bold-typography',
  'playful',
  'corporate',
]

const SHARED_PRINCIPLES = [
  'Visual hierarchy: establish one clear focal point; make supporting elements visibly subordinate.',
  'Visual hierarchy: match typography emphasis to purpose, and do not give every element equal weight.',
  'Typography: prefer a readable font pair, use weights deliberately, and preserve heading-to-body hierarchy.',
  'Typography: do not shrink text excessively merely to fit; report a fit limitation instead of claiming a rendered size.',
  'Color: respect explicitly requested colors first, then match mood and readable text contrast.',
  'Color: avoid unnecessary color variation; re-use the supplied roles instead of inventing colors.',
  'Assets: choose by meaning and subject accuracy, not superficial category similarity; do not substitute a misleading subject.',
  'Assets: decorative artwork must support the focal point rather than compete with it.',
  'Spacing: use intentional negative space, consistent alignment and balanced visual weight; avoid clutter.',
]

const COMPOSITION_GUIDANCE = {
  'typography-first': 'Composition: use a bold, dominant message with the image supporting it.',
  'image-first': 'Composition: let a semantically accurate illustration lead, with text supporting it.',
  centered: 'Composition: use balanced centered emphasis for concise announcements.',
  editorial: 'Composition: use structured reading order for informative content.',
  split: 'Composition: keep distinct text and image areas without overlapping the focal point.',
  minimal: 'Composition: use restraint and negative space for a concise message.',
  auto: 'Composition: choose only from the supplied templates and state it as a recommendation.',
}

const STYLE_GUIDANCE = {
  minimal: 'Style: favor fewer decorative elements and stronger negative space.',
  editorial: 'Style: favor clear reading order and supporting detail.',
  'bold-typography': 'Style: favor a strong headline over decorative detail.',
  playful: 'Style: favor fresh, friendly treatment without sacrificing readability.',
  corporate: 'Style: favor restrained, confident treatment and readable contrast.',
  auto: '',
}

export function getDesignKnowledge(brief = {}, style = 'auto') {
  const composition =
    brief?.requirements?.inferred?.composition ||
    brief?.composition ||
    (COMPOSITION_VALUES.includes(style) ? style : 'auto')
  const guidance = COMPOSITION_GUIDANCE[composition] || COMPOSITION_GUIDANCE.auto
  const styleGuidance = STYLE_GUIDANCE[DESIGN_STYLE_VALUES.includes(style) ? style : 'auto']
  return [...SHARED_PRINCIPLES, guidance, styleGuidance].filter(Boolean)
}
