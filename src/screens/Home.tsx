import { useState } from 'react'
import { Link } from 'react-router'
import { EntryList } from '../components/EntryList.tsx'
import { OrbitPicture } from '../components/OrbitPicture.tsx'
import { PlanAmount } from '../components/PlanParts.tsx'
import { useData } from '../data/data.ts'
import { useOutlook } from '../data/useOutlook.ts'
import { dateInMonth, monthName, monthOf } from '../lib/dates.ts'
import { balance, monthTotals, spentByCategory, splitTopCategories } from '../lib/ledger.ts'
import { formatPesos } from '../lib/money.ts'
import { amountFontSize, categoryColor, GREY, HOME_SIZE, homePlanets } from '../lib/orbit.ts'
import { dayAndMonth, settlePath } from '../lib/outlook.ts'

const RECENT = 5
const UPCOMING = 3
const PLANETS = 3

export function Home() {
  const { settings, entries, today } = useData()
  const month = monthOf(today)
  const money = balance(settings, entries)
  const { received, spent } = monthTotals(entries, month)
  const rows = spentByCategory(entries, month)
  const { top, restCentavos } = splitTopCategories(rows, PLANETS)
  const text = formatPesos(money)

  return (
    <div className="home">
      <h1 className="title">{monthName(month)}</h1>
      <section className="summary" aria-label="Summary">
        <div className="orbit-picture">
          <OrbitPicture
            planets={homePlanets(top, restCentavos)}
            day={Number(today.slice(8, 10))}
            days={Number(dateInMonth(month, 31).slice(8, 10))}
          />
          <div className="balance">
            <p>Balance</p>
            <p
              className={`balance-amount ${money < 0 ? 'negative' : ''}`}
              style={{ fontSize: `${(amountFontSize(text) / HOME_SIZE) * 100}cqw` }}
            >
              {text}
            </p>
            {money < 0 && <p className="negative">Below zero</p>}
          </div>
        </div>
        <dl>
          <div>
            <dt>Received this month</dt>
            <dd>{formatPesos(received)}</dd>
          </div>
          <div>
            <dt>Spent this month</dt>
            <dd>{formatPesos(spent)}</dd>
          </div>
        </dl>
      </section>

      <div className="home-details">
        <Categories month={month} />
        <Upcoming />
      </div>

      <div className="launch">
        <Link to="/add/spent" className="button quiet">
          + Spent
        </Link>
        <Link to="/scan" className="button primary scan">
          Scan
        </Link>
        <Link to="/add/received" className="button quiet">
          + Received
        </Link>
      </div>

      <section className="recent" aria-labelledby="recent">
        <div className="section-head">
          <h2 id="recent">Recent entries</h2>
          {entries.length > 0 && <Link to="/history">See all</Link>}
        </div>
        {entries.length > 0 ? (
          <EntryList entries={entries.slice(0, RECENT)} backTo="/" />
        ) : (
          <p className="empty">No entries yet. Tap Scan, + Spent or + Received to add the first one.</p>
        )}
      </section>
    </div>
  )
}

function Upcoming() {
  const { overdue, upcoming } = useOutlook()
  if (overdue.length + upcoming.length === 0) return null

  return (
    <section aria-labelledby="upcoming">
      <div className="section-head">
        <h2 id="upcoming">Upcoming</h2>
        <Link to="/outlook" className={overdue.length > 0 ? 'negative' : undefined}>
          {overdue.length > 0 ? `${overdue.length} overdue` : 'See outlook'}
        </Link>
      </div>
      <ul className="due-list">
        {upcoming.slice(0, UPCOMING).map((due) => (
          <li key={`${due.item.id} ${due.dueDate}`}>
            <Link to={settlePath(due)} state={{ backTo: '/' }}>
              <span className="due-name">{due.item.description}</span>
              <span className="muted">{dayAndMonth(due.dueDate!)}</span>
              <PlanAmount {...due.item} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Categories({ month }: { month: string }) {
  const { entries } = useData()
  const [showAll, setShowAll] = useState(false)
  const rows = spentByCategory(entries, month)
  const { top, rest, restCentavos } = splitTopCategories(rows, PLANETS)

  return (
    <section aria-label="Spent by category">
      {rows.length === 0 ? (
        <p className="empty">Nothing spent this month.</p>
      ) : (
        <ul className="category-list">
          {(showAll ? rows : top).map((row) => (
            <li key={row.category}>
              <span className="swatch" style={{ background: categoryColor(row.category) }} />
              <span>{row.category}</span>
              <span className="amount">{formatPesos(row.centavos)}</span>
            </li>
          ))}
          {rest.length > 0 && (
            <li>
              <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                {showAll ? (
                  <span>Show fewer</span>
                ) : (
                  <>
                    <span className="swatch" style={{ background: GREY }} />
                    <span>Everything else ({rest.length})</span>
                    <span className="amount">{formatPesos(restCentavos)}</span>
                  </>
                )}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  )
}
