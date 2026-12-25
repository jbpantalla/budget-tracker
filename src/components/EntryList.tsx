import { Link } from 'react-router'
import { useData } from '../data/data.ts'
import { formatDate, monthName } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { categoryColor } from '../lib/orbit.ts'
import { METHOD_LABELS, type Entry } from '../lib/types.ts'
import { Dot } from './Dot.tsx'

/** Entries on a line, grouped by day. `backTo` is where the entry screen returns to after a save or delete. */
export function EntryList({ entries, backTo }: { entries: Entry[]; backTo: string }) {
  const { today } = useData()
  const largest = entries.reduce((max, entry) => Math.max(max, entry.amountCentavos), 0)

  return (
    <ul className="line-list entries">
      {entries.map((entry, i) => {
        const kind = entry.category ?? 'Received'
        const received = entry.type === 'received'
        return (
          <li key={entry.id}>
            {entry.date !== entries[i - 1]?.date && (
              <h3 className="day">{dayHeading(entry.date, today)}</h3>
            )}
            <Link to={`/entry/${entry.id}`} state={{ backTo }} className="line-row">
              <Dot
                amount={entry.amountCentavos}
                largest={largest}
                received={received}
                color={categoryColor(kind)}
              />
              <span className="line-main">
                <span className="line-name">{entry.party || entry.note || kind}</span>
                <span className="muted">
                  {kind}, {METHOD_LABELS[entry.method]}
                </span>
              </span>
              <span className="amount">
                {received ? '+' : '-'}
                {formatPesos(entry.amountCentavos)}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function dayHeading(date: string, today: string): string {
  if (date === today) return 'Today'
  if (Date.parse(today) - Date.parse(date) === 86_400_000) return 'Yesterday'
  if (date.slice(0, 4) !== today.slice(0, 4)) return formatDate(date)
  return `${Number(date.slice(8, 10))} ${monthName(date)}`
}
