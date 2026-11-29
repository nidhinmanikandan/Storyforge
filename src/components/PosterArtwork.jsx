export default function PosterArtwork({ type, color, secondary, background }) {
  switch (type) {
    case 'tree':
      return (
        <g>
          <path d="M-35 330 L-20 -70 H20 L45 330Z" fill={secondary} />
          {[
            [-130, -70, 145],
            [90, -130, 160],
            [180, 25, 145],
            [-180, 80, 125],
            [0, 80, 175],
            [0, -220, 140],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill={color} />
          ))}
        </g>
      )

    case 'planet':
      return (
        <g>
          <circle r="230" fill={color} />
          <ellipse
            rx="360"
            ry="85"
            transform="rotate(-28)"
            stroke={secondary}
            strokeWidth="24"
            fill="none"
          />
          <circle cx="-250" cy="-280" r="30" fill={secondary} />
        </g>
      )

    case 'chip':
      return (
        <g>
          <rect x="-200" y="-200" width="400" height="400" rx="48" fill={color} />
          <rect
            x="-105"
            y="-105"
            width="210"
            height="210"
            rx="20"
            fill="none"
            stroke={background}
            strokeWidth="12"
          />
          {[-140, -70, 0, 70, 140].map((p) => (
            <path
              key={p}
              d={`M${p} -200 v-80 M${p} 200 v80 M-200 ${p} h-80 M200 ${p} h80`}
              stroke={secondary}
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
              stroke={color}
              strokeWidth="45"
              fill="none"
            />
          ))}
        </g>
      )

    default:
      return null
  }
}
