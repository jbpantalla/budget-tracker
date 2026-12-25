import { CENTRE, HOME_SIZE, ORBITS, pointAt, type Planet } from '../lib/orbit.ts'

interface Props {
  planets: Planet[]
  /** Day of the month today, and how many days the month has. */
  day: number
  days: number
}

const TRAIL_DEGREES = 62

/** Home's picture: a planet for each category, inside a ring with a mark for each day. */
export function OrbitPicture({ planets, day, days }: Props) {
  return (
    <svg
      role="img"
      aria-label={`${planets.length === 0 ? 'Empty orbits' : 'A planet for each category listed below. Bigger planets mean more spent'}. Day ${day} of ${days}.`}
      viewBox={`0 0 ${HOME_SIZE} ${HOME_SIZE}`}
      fill="none"
    >
      {Array.from({ length: days }, (_, i) => {
        const degrees = -90 + (i * 360) / days
        const from = pointAt(CENTRE, 178, degrees)
        const to = pointAt(CENTRE, 188, degrees)
        return (
          <path
            key={i}
            d={`M${from.x} ${from.y}L${to.x} ${to.y}`}
            stroke={i < day ? '#fff' : '#4d4d4d'}
            strokeWidth={i < day ? 3 : 2}
          />
        )
      })}
      {ORBITS.map(({ distance }) => (
        <circle key={distance} cx={CENTRE} cy={CENTRE} r={distance} stroke="#3a3a3a" />
      ))}
      {planets.map(({ category, color, distance, degrees, x, y, r }) => {
        const tail = pointAt(CENTRE, distance, degrees - TRAIL_DEGREES)
        return (
          <g key={category} className="planet">
            <path
              d={`M${tail.x} ${tail.y}A${distance} ${distance} 0 0 1 ${x} ${y}`}
              stroke={color}
              strokeWidth="2"
            />
            <circle cx={x} cy={y} r={r} fill={color} />
            <path
              d={`M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}A${r * 1.35} ${r * 1.35} 0 0 0 ${x} ${y - r}Z`}
              fill="#000"
              fillOpacity="0.4"
            />
          </g>
        )
      })}
    </svg>
  )
}
