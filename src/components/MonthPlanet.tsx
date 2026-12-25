import { useId } from 'react'
import type { CategoryTotal } from '../lib/ledger.ts'
import { bandEdges, categoryColor, GREY, monthDisc, MONTH_RADIUS } from '../lib/orbit.ts'
import { formatPesos } from '../lib/money.ts'

export const BANDS = 4
const SIZE = 2 * MONTH_RADIUS + 4
const MIDDLE = SIZE / 2

interface Props {
  received: number
  spent: number
  /** The biggest received or spent amount of the year. */
  largest: number
  /** Every category of the month, biggest first. */
  categories: CategoryTotal[]
}

/** A month as a banded planet for what was spent, and a white ring for what was received. */
export function MonthPlanet({ received, spent, largest, categories }: Props) {
  const clip = useId()
  const { disc, ring } = monthDisc(received, spent, largest)
  const rest = categories.slice(BANDS).reduce((sum, row) => sum + row.centavos, 0)
  const bands = categories
    .slice(0, BANDS)
    .map((row) => ({ ...row, color: categoryColor(row.category) }))
  if (rest > 0) bands.push({ category: 'Everything else', centavos: rest, color: GREY })
  const edges = bandEdges(bands.map((band) => band.centavos))
  const top = MIDDLE - disc

  return (
    <svg
      role="img"
      aria-label={
        bands.length === 0
          ? 'Nothing spent'
          : `Spent on ${bands.map((band) => `${band.category} ${formatPesos(band.centavos)}`).join(', ')}`
      }
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      width={SIZE}
      height={SIZE}
      fill="none"
    >
      <clipPath id={clip}>
        <circle cx={MIDDLE} cy={MIDDLE} r={disc} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {bands.map((band, i) => {
          const from = i === 0 ? 0 : edges[i - 1]
          return (
            <rect
              key={band.category}
              x={top}
              y={top + from * 2 * disc}
              width={2 * disc}
              height={(edges[i] - from) * 2 * disc}
              fill={band.color}
            />
          )
        })}
      </g>
      {ring > 0 && (
        <>
          {disc > ring && <circle cx={MIDDLE} cy={MIDDLE} r={ring} stroke="#000" strokeWidth="4" />}
          <circle cx={MIDDLE} cy={MIDDLE} r={ring} stroke="#fff" strokeWidth="2" />
        </>
      )}
      {disc + ring === 0 && <circle cx={MIDDLE} cy={MIDDLE} r="3" stroke="#8a8a8a" />}
    </svg>
  )
}
