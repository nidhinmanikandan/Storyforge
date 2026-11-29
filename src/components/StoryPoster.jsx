import { LoaderCircle } from 'lucide-react'
import PosterArtwork from './PosterArtwork'
import { palettes } from '../data/templates'

function wrapLines(text = '', maxChars = 18) {
  const words = String(text).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines = []
  let line = ''
  for (const word of words) {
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

function headingLines(text = '', layout = 'editorial') {
  const raw = String(text).trim()
  if (!raw) return ['']
  if (raw.includes('\n')) return raw.split('\n').map((l) => l.trim()).filter(Boolean)
  return wrapLines(raw, layout === 'centered' ? 12 : 14)
}

export default function StoryPoster({ design, isGenerating }) {
  const palette = palettes[design.palette] || palettes.sage
  const isCentered = design.layout === 'centered'
  const align = isCentered ? 'center' : design.alignment || 'left'
  const x = align === 'center' ? 540 : align === 'right' ? 980 : 100
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'
  const titleLines = headingLines(design.title, design.layout)
  const titleSize = Number(design.fontSize) || 130
  const lineHeight = titleSize * 1.02
  const titleY = isCentered ? 520 : 430
  const descY = titleY + titleLines.length * lineHeight + 70
  const artY = isCentered ? 1450 : 1500
  const artX = isCentered ? 540 : 760
  const artScale = isCentered ? 0.95 : 1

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

        <foreignObject x={isCentered ? 140 : 100} y={descY} width={isCentered ? 800 : 760} height={360}>
          <div
            xmlns="http://www.w3.org/1999/xhtml"
            style={{
              margin: 0,
              color: palette.text,
              opacity: 0.85,
              fontSize: '44px',
              lineHeight: 1.45,
              fontWeight: 400,
              fontFamily: design.fontFamily || 'Inter, sans-serif',
              textAlign: align,
              whiteSpace: 'pre-wrap',
            }}
          >
            {design.description || ''}
          </div>
        </foreignObject>

        {design.showIllustration && design.illustration && design.illustration !== 'none' && (
          <g transform={`translate(${artX}, ${artY}) scale(${artScale})`}>
            <PosterArtwork
              type={design.illustration}
              color={palette.artwork}
              secondary={palette.shape}
              background={palette.background}
            />
          </g>
        )}

        <rect x="100" y="1815" width="880" height="2" fill={palette.text} opacity="0.15" />
        <text
          x="100"
          y="1860"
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
