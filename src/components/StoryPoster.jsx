import { LoaderCircle } from 'lucide-react'
import PosterArtwork from './PosterArtwork'
import { palettes } from '../data/templates'

function wrapLines(text = '', maxChars = 14) {
  const words = String(text).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines = []
  let line = ''
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line)
        line = ''
      }
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars))
      continue
    }
    const next = line ? `${line} ${word}` : word
    if (next.length > maxChars && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function headingLines(text = '', layout = 'editorial', titleSize = 130) {
  const raw = String(text).trim()
  if (!raw) return ['']
  const available = layout === 'centered' ? 820 : 880
  const maxChars = Math.max(6, Math.floor(available / (titleSize * 0.58)))
  return raw
    .split('\n')
    .flatMap((line) => wrapLines(line.trim(), maxChars))
    .filter(Boolean)
}

function fitHeading(text, layout, requestedSize, titleY, maxBottom) {
  let size = Math.min(180, Math.max(72, Number(requestedSize) || 130))
  let lines = headingLines(text, layout, size)
  const availableWidth = layout === 'centered' ? 900 : 880

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const lineHeight = size * 1.02
    const bottom = titleY + (lines.length - 1) * lineHeight + size * 0.9
    const longestLine = Math.max(...lines.map((line) => line.length)) * size * 0.58
    if (bottom <= maxBottom && longestLine <= availableWidth) break
    size = Math.max(52, Math.floor(size * 0.88))
    lines = headingLines(text, layout, size)
  }

  return { lines, size, lineHeight: size * 1.02 }
}

function descriptionFontSize(text = '', availableHeight = 320, availableWidth = 760) {
  const paragraphs = String(text || '').split('\n')

  for (let size = 44; size >= 24; size -= 2) {
    const charsPerLine = Math.max(16, Math.floor(availableWidth / (size * 0.52)))
    const lines = paragraphs.reduce(
      (total, paragraph) =>
        total + Math.max(1, Math.ceil(paragraph.length / charsPerLine)),
      0,
    )
    if (lines * size * 1.45 <= availableHeight) return size
  }

  return 24
}

export default function StoryPoster({ design, isGenerating }) {
  const palette = palettes[design.palette] || palettes.sage
  const isCentered = design.layout === 'centered'
  const align = isCentered ? 'center' : design.alignment || 'left'
  const x = align === 'center' ? 540 : align === 'right' ? 980 : 100
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'
  const titleY = isCentered ? 380 : 340
  const { lines: titleLines, size: titleSize, lineHeight } = fitHeading(
    design.title,
    design.layout,
    design.fontSize,
    titleY,
    820,
  )
  const titleBottom = titleY + (titleLines.length - 1) * lineHeight + titleSize * 0.9
  const descY = Math.min(titleBottom + 56, 900)
  const footerY = 1860
  const footerTop = 1815
  const artTopMin = 1230
  const artBottomMax = 1770
  const requestedArtSize = Number(design.illustrationSize)
  const artScaleFactor =
    Math.min(140, Math.max(40, Number.isFinite(requestedArtSize) ? requestedArtSize : 100)) / 100
  const artBox = Math.min((isCentered ? 520 : 500) * artScaleFactor, artBottomMax - artTopMin)
  const artX = isCentered ? 540 - artBox / 2 : 980 - artBox
  const artY = artBottomMax - artBox
  const artBottom = artY + artBox
  const descWidth = isCentered ? 800 : 860
  const descHeight = Math.max(180, artY - descY - 36)
  const descFont = descriptionFontSize(design.description, descHeight, descWidth)
  const showArt = design.showIllustration && (design.assetSrc || (design.illustration && design.illustration !== 'none'))
  const requestedOpacity = Number(design.illustrationOpacity)
  const artOpacity =
    Math.min(100, Math.max(0, Number.isFinite(requestedOpacity) ? requestedOpacity : 100)) / 100

  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 1080 1920"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Story poster preview"
      >
        <rect width="1080" height="1920" fill={palette.background} />

        {isCentered ? (
          <circle cx="540" cy="560" r="420" fill={palette.shape} opacity="0.28" />
        ) : (
          <path
            d="M0 0 H1080 V980 C860 1040 620 1020 420 940 C250 875 120 760 0 820 Z"
            fill={palette.shape}
            opacity="0.22"
          />
        )}

        <text
          x={100}
          y={110}
          fill={palette.text}
          opacity="0.7"
          fontSize="28"
          fontWeight="600"
          letterSpacing="6"
          style={{ fontFamily: design.fontFamily || 'Inter, sans-serif' }}
        >
          {String(design.category || '').toUpperCase()}
        </text>

        <text
          x={980}
          y={110}
          textAnchor="end"
          fill={palette.text}
          opacity="0.55"
          fontSize="24"
          fontWeight="500"
          letterSpacing="4"
          style={{ fontFamily: design.fontFamily || 'Inter, sans-serif' }}
        >
          {String(design.topic || '').toUpperCase()}
        </text>

        <text
          x={x}
          y={titleY}
          textAnchor={anchor}
          fill={palette.text}
          fontSize={titleSize}
          fontWeight={design.fontWeight || 800}
          style={{ fontFamily: design.fontFamily || 'Inter, sans-serif' }}
        >
          {titleLines.map((line, i) => (
            <tspan key={i} x={x} dy={i === 0 ? 0 : lineHeight}>
              {line}
            </tspan>
          ))}
        </text>

        <foreignObject
          x={isCentered ? 140 : 100}
          y={descY}
          width={descWidth}
          height={descHeight}
        >
          <div
            xmlns="http://www.w3.org/1999/xhtml"
            style={{
              margin: 0,
              color: palette.text,
              opacity: 0.85,
              fontSize: `${descFont}px`,
              lineHeight: 1.45,
              fontWeight: 400,
              fontFamily: design.fontFamily || 'Inter, sans-serif',
              textAlign: align,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              wordBreak: 'break-word',
              overflow: 'hidden',
            }}
          >
            {design.description || ''}
          </div>
        </foreignObject>

        {showArt && artBottom < footerTop - 20 && (
          <g opacity={artOpacity}>
            {design.assetSrc ? (
              <image
                href={design.assetSrc}
                x={artX}
                y={artY}
                width={artBox}
                height={artBox}
                preserveAspectRatio="xMidYMid meet"
              />
            ) : (
              <g transform={`translate(${artX + artBox / 2}, ${artY + artBox / 2}) scale(${(artBox / 560) * (isCentered ? 0.95 : 1)})`}>
                <PosterArtwork
                  type={design.illustration}
                  color={palette.artwork}
                  secondary={palette.shape}
                  background={palette.background}
                />
              </g>
            )}
          </g>
        )}

        <rect x="100" y={footerTop} width="880" height="2" fill={palette.text} opacity="0.15" />
        <text
          x="100"
          y={footerY}
          fill={palette.text}
          opacity="0.5"
          fontSize="24"
          letterSpacing="4"
          style={{ fontFamily: design.fontFamily || 'Inter, sans-serif' }}
        >
          STORYSTUDIO
        </text>
      </svg>

      {isGenerating && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/75 text-ink">
          <LoaderCircle size={24} className="animate-spin text-accent" strokeWidth={1.8} />
          <span className="text-[11px] uppercase tracking-[0.22em] text-muted">
            Composing your story
          </span>
        </div>
      )}
    </div>
  )
}
