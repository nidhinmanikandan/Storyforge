// Controlled, editable vector artwork. All shapes are authored locally in this
// file; Gemini never supplies SVG markup and original asset files are untouched.

const dots = (positions, radius, color) =>
  positions.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={radius} fill={color} />)

export default function PosterArtwork({ type, color, secondary, background }) {
  const primary = color || '#426B42'
  const support = secondary || '#8DA77D'
  const muted = background || '#B7CBB4'

  switch (type) {
    case 'tree':
      return (
        <g>
          <path d="M-35 330 L-20 -70 H20 L45 330Z" fill={support} />
          {[
            [-130, -70, 145],
            [90, -130, 160],
            [180, 25, 145],
            [-180, 80, 125],
            [0, 80, 175],
            [0, -220, 140],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill={primary} />
          ))}
        </g>
      )

    case 'planet':
      return (
        <g>
          <circle r="230" fill={primary} />
          <ellipse rx="360" ry="85" transform="rotate(-28)" stroke={support} strokeWidth="24" fill="none" />
          <circle cx="-250" cy="-280" r="30" fill={support} />
        </g>
      )

    case 'chip':
      return (
        <g>
          <rect x="-200" y="-200" width="400" height="400" rx="48" fill={primary} />
          <rect x="-105" y="-105" width="210" height="210" rx="20" fill="none" stroke={muted} strokeWidth="12" />
          {[-140, -70, 0, 70, 140].map((p) => (
            <path
              key={p}
              d={`M${p} -200 v-80 M${p} 200 v80 M-200 ${p} h-80 M200 ${p} h80`}
              stroke={support}
              strokeWidth="14"
              strokeLinecap="round"
            />
          ))}
        </g>
      )

    case 'wave':
      return (
        <g>
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M-420 ${-150 + i * 115} Q-300 ${-310 + i * 115} -180 ${-150 + i * 115} T60 ${-150 + i * 115} T300 ${-150 + i * 115} T540 ${-150 + i * 115}`}
              stroke={i % 2 ? support : primary}
              strokeWidth="45"
              fill="none"
              strokeLinecap="round"
            />
          ))}
        </g>
      )

    case 'earth-geo':
      return (
        <g>
          <circle r="230" fill={muted} stroke={primary} strokeWidth="12" />
          <path d="M-190-90-80-140-20-90-45-20-140 0Z" fill={primary} />
          <path d="M30-150 170-90 150 10 70 30-10-40Z" fill={support} />
          <path d="M-150 60-60 30 20 90-20 200-130 170Z" fill={primary} />
          <path d="M80 90 190 60 200 170 110 210Z" fill={support} />
          <path d="M-240 0H240M0-240V240" stroke={primary} strokeWidth="4" strokeDasharray="14 18" fill="none" opacity="0.45" />
        </g>
      )

    case 'earth-minimal':
      return (
        <g>
          <circle r="230" fill="none" stroke={primary} strokeWidth="12" />
          <path d="M-170-130q60 20 45 100t-60 70q-30-80 15-170Z" fill={support} />
          <path d="M30-180q100 40 85 170t-80 115q-45-90-15-170t10-115Z" fill={primary} />
          <path d="M-80 120q70-30 115 20t-30 115q-85-20-85-135Z" fill={support} />
        </g>
      )

    case 'earth-atmosphere':
      return (
        <g>
          <circle r="210" fill={muted} stroke={primary} strokeWidth="12" />
          <path d="M-180-95-80-135-20-85-45-15-140 5Z" fill={primary} />
          <path d="M30-145 165-85 145 10 70 30-10-40Z" fill={support} />
          <path d="M-145 60-55 30 20 90-20 190-130 160Z" fill={primary} />
          <circle r="250" fill="none" stroke={support} strokeWidth="8" />
          <circle r="278" fill="none" stroke={muted} strokeWidth="5" strokeDasharray="18 22" />
        </g>
      )

    case 'leaf-branch':
      return (
        <g>
          <path d="M-220 240Q-60 150 210-230" fill="none" stroke={primary} strokeWidth="14" strokeLinecap="round" />
          <path d="M-110 135q-55-95 10-155 60 85-10 155Z" fill={support} />
          <path d="M-30 60q-15-130 95-180 20 130-95 180Z" fill={primary} />
          <path d="M70-40q30-110 140-145-5 120-140 145Z" fill={support} />
          <path d="M-175 200q-60-30-80-110 110 15 80 110Z" fill={primary} />
        </g>
      )

    case 'tree-geo':
      return (
        <g>
          <path d="M0-250 170 40H95l85 130H-180l85-130h-75Z" fill={primary} />
          <path d="M-45 170h90v110h-90Z" fill={primary} />
          <circle r="230" fill="none" stroke={support} strokeWidth="6" strokeDasharray="12 20" />
        </g>
      )

    case 'mountain-geo':
      return (
        <g>
          <path d="M-280 210-90-100 30 80 100-30 280 210Z" fill={primary} />
          <path d="M-90-100 20 65h-220Z" fill={muted} />
          <path d="M100-30 200 145H0Z" fill={support} />
          <path d="M-280 210H280" stroke={primary} strokeWidth="12" />
        </g>
      )

    case 'ocean-wave':
      return (
        <g>
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M-280 ${-150 + i * 110}Q-180 ${-280 + i * 110} -80 ${-150 + i * 110}T120 ${-150 + i * 110}T320 ${-150 + i * 110}`}
              stroke={i % 2 ? support : primary}
              strokeWidth="34"
              fill="none"
              strokeLinecap="round"
            />
          ))}
        </g>
      )

    case 'sun-horizon':
      return (
        <g>
          <circle cy="-40" r="120" fill={primary} />
          <path d="M-280 80H280M-280 140H280M-280 200H280" stroke={support} strokeWidth="16" strokeLinecap="round" />
          <path d="M0-240v-40M-180-190l-25-30M180-190l25-30" stroke={muted} strokeWidth="14" strokeLinecap="round" />
        </g>
      )

    case 'microchip':
      return (
        <g>
          <rect x="-180" y="-180" width="360" height="360" rx="36" fill={primary} />
          <rect x="-90" y="-90" width="180" height="180" rx="16" fill="none" stroke={muted} strokeWidth="14" />
          {[-130, -65, 0, 65, 130].map((p) => (
            <path
              key={p}
              d={`M${p} -180v-70M${p} 180v70M-180 ${p}h-70M180 ${p}h70`}
              stroke={support}
              strokeWidth="12"
              strokeLinecap="round"
            />
          ))}
        </g>
      )

    case 'circuit-network':
      return (
        <g>
          <path d="M-240-130H-80V0M80-20h160M-230 140h120M60 20h160v130" fill="none" stroke={support} strokeWidth="10" />
          {dots([[-240, -130], [-80, 0], [240, -20], [-230, 140], [220, 150]], 24, primary)}
          <circle r="30" fill={muted} />
        </g>
      )

    case 'atom':
      return (
        <g>
          <ellipse rx="250" ry="95" fill="none" stroke={primary} strokeWidth="12" />
          <ellipse rx="250" ry="95" transform="rotate(60)" fill="none" stroke={support} strokeWidth="12" />
          <ellipse rx="250" ry="95" transform="rotate(-60)" fill="none" stroke={muted} strokeWidth="12" />
          <circle r="34" fill={primary} />
        </g>
      )

    case 'satellite':
      return (
        <g>
          <rect x="-80" y="-80" width="160" height="160" rx="18" fill={primary} />
          <path d="M-80-40h-150v80H-80M80-40h150v80H80" fill={support} />
          <path d="M-50-80v-110h100v110M-50 80v110h100V80" fill="none" stroke={primary} strokeWidth="14" />
          <circle r="34" fill={muted} />
        </g>
      )

    case 'connected-nodes':
      return (
        <g>
          <path d="M-220-160 0-200 220-80 160 180-140 220-220-160 0-200-140 220M220-80-140 220" fill="none" stroke={support} strokeWidth="8" />
          {dots([[-220, -160], [0, -200], [220, -80], [160, 180], [-140, 220]], 28, primary)}
        </g>
      )

    case 'concentric-rings':
      return (
        <g fill="none" stroke={primary} strokeWidth="8">
          <circle r="260" />
          <circle r="190" stroke={support} />
          <circle r="120" />
        </g>
      )

    case 'dashed-orbit':
      return (
        <g>
          <ellipse rx="260" ry="140" transform="rotate(-24)" fill="none" stroke={support} strokeWidth="10" strokeDasharray="26 24" />
          <circle r="34" fill={primary} />
        </g>
      )

    case 'dot-grid':
      return (
        <g>
          {dots(
            [-180, -90, 0, 90, 180].flatMap((x) => [-180, -90, 0, 90, 180].map((y) => [x, y])),
            11,
            primary,
          )}
        </g>
      )

    case 'geometric-arch':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M-240 240V-20a240 240 0 0 1 480 0v260" stroke={primary} strokeWidth="28" />
          <path d="M-140 240V-20a140 140 0 0 1 280 0v260" stroke={support} strokeWidth="12" />
        </g>
      )

    case 'thin-grid':
      return (
        <g stroke={support} strokeWidth="5">
          {[-180, -90, 0, 90, 180].map((value) => (
            <path key={value} d={`M${value} -240V240M-240 ${value}H240`} />
          ))}
        </g>
      )

    case 'organic-shape':
      return (
        <g>
          <path
            d="M0-250c110 0 190 70 190 165 0 70-35 105-75 145-45 45-55 105-135 105-95 0-180-60-180-165 0-75 55-115 95-165C-75-195-65-250 0-250Z"
            fill={support}
            opacity="0.75"
          />
          <path
            d="M0-180c75 0 130 50 130 115 0 55-40 85-75 120-30 30-45 70-95 70-70 0-120-45-120-110 0-55 40-85 75-120 30-30 35-75 85-75Z"
            fill={muted}
            opacity="0.6"
          />
        </g>
      )

    case 'divider-line':
      return (
        <g>
          <path d="M-280 0H280" stroke={support} strokeWidth="12" strokeLinecap="round" />
          <circle r="22" fill={primary} />
        </g>
      )

    default:
      return null
  }
}
