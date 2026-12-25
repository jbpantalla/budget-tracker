import { Fragment, useState } from 'react'
import { BANDS, MonthPlanet } from '../components/MonthPlanet.tsx'
import { useData } from '../data/data.ts'
import { monthName } from '../lib/dates.ts'
import { spentByCategory, yearOverview, yearsWithEntries, type CategoryTotal, type Totals } from '../lib/ledger.ts'
import { formatPesos } from '../lib/money.ts'
import { categoryColor, GREY } from '../lib/orbit.ts'

export function Monthly() {
  const { entries, today } = useData()
  const years = yearsWithEntries(entries, today)
  const [year, setYear] = useState(years[0])
  const [open, setOpen] = useState<string | null>(null)
  const { months, total } = yearOverview(entries, year, today)
  const largest = Math.max(...months.flatMap((month) => [month.received, month.spent]))

  return (
    <div className="monthly-screen">
      <section aria-label={`Net for ${year}`}>
        <div className="section-head title">
          <h1>Monthly</h1>
          {years.length > 1 && (
            <select
              aria-label="Year"
              className="fit"
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
            >
              {years.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          )}
        </div>
        <p className={`headline amount ${total.net < 0 ? 'negative' : ''}`}>{formatPesos(total.net)}</p>
        <p className="muted">
          {total.net < 0 ? 'Overspent' : 'Left over'} in {year}
        </p>
        {entries.length === 0 ? (
          <p className="empty">No entries yet. These totals fill in as you add them.</p>
        ) : (
          <p className="muted key">
            White ring: received. Planet: spent, with a band for each category. A planet bigger than
            its ring means you overspent. Open a month to see its categories.
          </p>
        )}
      </section>
      <table className="monthly">
        <thead>
          <tr>
            <th scope="col">{year}</th>
            <th scope="col">Received</th>
            <th scope="col">Spent</th>
            <th scope="col">Net</th>
            <th scope="col">
              <span className="sr-only">Spent by category</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {months.toReversed().map((row) => {
            const categories = spentByCategory(entries, row.month)
            const isOpen = open === row.month
            return (
              <Fragment key={row.month}>
                <tr className="month">
                  <th scope="row">
                    {categories.length > 0 ? (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : row.month)}
                      >
                        {monthName(row.month)}
                      </button>
                    ) : (
                      monthName(row.month)
                    )}
                    {row.net < 0 && <span className="negative overspent"> Overspent</span>}
                  </th>
                  <Amounts totals={row} />
                  <td className="month-planet">
                    <MonthPlanet {...row} largest={largest} categories={categories} />
                  </td>
                </tr>
                {isOpen && (
                  <tr className="month-details">
                    <td colSpan={5}>
                      <Categories rows={categories} month={monthName(row.month)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Year total</th>
            <Amounts totals={total} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Amounts({ totals }: { totals: Totals }) {
  return (
    <>
      <td className="in">{formatPesos(totals.received)}</td>
      <td className="out">{formatPesos(totals.spent)}</td>
      <td className={`net ${totals.net < 0 ? 'negative' : ''}`}>{formatPesos(totals.net)}</td>
    </>
  )
}

/** Every category of a month. Those in the planet's grey band have a grey dot. */
function Categories({ rows, month }: { rows: CategoryTotal[]; month: string }) {
  return (
    <ul className="category-list" aria-label={`${month} by category`}>
      {rows.map((row, i) => (
        <li key={row.category}>
          <span
            className="swatch"
            style={{ background: i < BANDS ? categoryColor(row.category) : GREY }}
          />
          <span>{row.category}</span>
          <span className="amount">{formatPesos(row.centavos)}</span>
        </li>
      ))}
    </ul>
  )
}
