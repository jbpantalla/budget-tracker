import { dateInMonth, formatDate, monthName, monthOf, monthsBetween } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { GREY, radius, WARNING } from '../lib/orbit.ts'
import type { BalanceDay } from '../lib/outlook.ts'

const WIDTH = 350
const HEIGHT = 260
const PAD = 16

interface Props {
  days: BalanceDay[]
  end: string
  /** "balance" or "usable balance". */
  what: string
}

/** The balance over time. The dotted line is zero. */
export function BalanceChart({ days, end, what }: Props) {
  const start = days[0].date
  const length = Date.parse(end) - Date.parse(start)
  const x = (date: string) => ((Date.parse(date) - Date.parse(start)) / length) * WIDTH
  const balances = days.map((day) => day.balance)
  const highest = Math.max(0, ...balances)
  const lowest = Math.min(0, ...balances)
  const y = (centavos: number) =>
    PAD + ((highest - centavos) / (highest - lowest || 1)) * (HEIGHT - 2 * PAD)
  const biggest = Math.max(...days.map((day) => Math.abs(day.change)))

  const line = days.map((day, i) => `${i === 0 ? 'M0 ' : `H${x(day.date)}V`}${y(day.balance)}`).join('')
  const months = monthsBetween(monthOf(start), monthOf(end)).map((month, i) => ({
    name: monthName(month).slice(0, 3),
    left: i === 0 ? 0 : (x(dateInMonth(month, 1)) / WIDTH) * 100,
  }))
  // The first label gives way when the next month starts right beside it.
  const labels = months.filter((_, i) => i > 0 || !months[1] || months[1].left > 9)

  return (
    <div className="chart">
      <svg
        role="img"
        aria-label={`Your ${what} from ${formatDate(start)} to ${formatDate(end)}. It starts at ${formatPesos(balances[0])} and ends at ${formatPesos(balances.at(-1)!)}.`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        fill="none"
      >
        <path d={`M0 ${y(0)}H${WIDTH}`} stroke="#8a8a8a" strokeWidth="2" strokeDasharray="2 6" />
        {days.map((day, i) => {
          if (day.balance >= 0) return null
          const from = x(day.date)
          const to = x(days[i + 1]?.date ?? end)
          return (
            <path
              key={day.date}
              d={`M${from} ${y(0)}V${y(day.balance)}H${to}V${y(0)}Z`}
              fill={WARNING}
              fillOpacity="0.4"
            />
          )
        })}
        <path d={`${line}H${WIDTH}`} stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
        {days
          .filter((day) => day.change !== 0)
          .map((day) => (
            <circle
              key={day.date}
              cx={x(day.date)}
              cy={y(day.balance)}
              r={radius(Math.abs(day.change), biggest, 3, 10)}
              fill={day.change > 0 ? '#000' : GREY}
              stroke={day.change > 0 ? '#fff' : '#000'}
              strokeWidth="2"
            />
          ))}
      </svg>
      <span className="chart-zero" aria-hidden="true" style={{ top: `calc((100% - 1.5rem) * ${y(0) / HEIGHT})` }}>
        ₱0
      </span>
      <div className="chart-months" aria-hidden="true">
        {labels.map((month) => (
          <span key={month.name} style={{ left: `${month.left}%` }}>
            {month.name}
          </span>
        ))}
      </div>
    </div>
  )
}
