import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { BalanceChart } from '../components/BalanceChart.tsx'
import { Dot } from '../components/Dot.tsx'
import { DueActions, OverdueNote, PlanAmount, UndoButton } from '../components/PlanParts.tsx'
import { useData } from '../data/data.ts'
import { useOutlook } from '../data/useOutlook.ts'
import { formatDate, monthName } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { dayAndMonth } from '../lib/outlook.ts'

const COMING_UP = 5

export function Outlook() {
  const { settings, plans, today } = useData()
  const { balanceCentavos, end, months, lowest, overdue, upcoming, notCounted, days } = useOutlook()
  const reserved = settings.reservedCentavos
  const what = reserved > 0 ? 'usable balance' : 'balance'
  const rows = [
    { label: `Opening ${what}`, value: 'opening' },
    { label: '+ Recurring in', value: 'recurringIn' },
    { label: '- Recurring out', value: 'recurringOut' },
    { label: '+ One-time in', value: 'oneTimeIn' },
    { label: '- One-time out', value: 'oneTimeOut' },
    { label: `Ending ${what}`, value: 'ending' },
  ] as const

  const comingUp = upcoming.slice(0, COMING_UP)
  const largest = Math.max(...comingUp.map(({ item }) => item.amountCentavos ?? 0))

  return (
    <div className="outlook-screen">
      <div className="outlook-head">
        <h1 className="title">Outlook</h1>
        <p className="muted">
          {formatDate(today)} to {formatDate(end)}
        </p>
      </div>

      {plans.recurring.length + plans.oneTime.length === 0 && (
        <p className="nothing">
          Nothing planned yet. <Link to="/plans">Add your regular bills and income</Link> to see
          where your balance is heading.
        </p>
      )}

      <section className={`lowest ${lowest.centavos < 0 ? 'below' : ''}`} aria-label="Lowest balance">
        {lowest.centavos < 0 && (
          <h2>
            {reserved > 0
              ? 'Warning: you would dip into your reserve'
              : 'Warning: your balance would go below zero'}
          </h2>
        )}
        <p>
          Lowest {what}: <strong className="amount">{formatPesos(lowest.centavos)}</strong> on{' '}
          {formatDate(lowest.date)}
        </p>
        {reserved > 0 && (
          <p className="muted">
            Usable balance is your balance ({formatPesos(balanceCentavos)}) less the{' '}
            {formatPesos(reserved)} you reserved.
            {lowest.centavos + reserved < 0 &&
              ` Even with the reserve, you would be short by ${formatPesos(-lowest.centavos - reserved)}.`}
          </p>
        )}
      </section>

      <BalanceChart days={days} end={end} what={what} />

      {overdue.length > 0 && (
        <section aria-labelledby="overdue" className="overdue">
          <div className="section-head">
            <h2 id="overdue" className="negative">Overdue</h2>
          </div>
          <ul className="plans">
            {overdue.map((due) => (
              <li key={`${due.item.id} ${due.dueDate}`}>
                <div className="plan-line">
                  <span className="plan-name">{due.item.description}</span>
                  <PlanAmount {...due.item} />
                </div>
                <p className="muted">
                  Due {formatDate(due.dueDate!)}.{' '}
                  <OverdueNote due={due} backTo="/outlook" />
                </p>
                <DueActions due={due} backTo="/outlook" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <table
        className="outlook"
        aria-label="Monthly outlook"
        style={{ '--months': months.length } as CSSProperties}
      >
        <thead>
          <tr>
            <th scope="col">Month</th>
            {rows.map((row, i) => (
              <th key={row.value} scope="col" style={{ '--row': i + 1 } as CSSProperties}>
                {row.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months.map((month, column) => (
            <tr key={month.month} style={{ '--column': column + 1 } as CSSProperties}>
              <th scope="row">{monthName(month.month)}</th>
              {rows.map((row, i) => (
                <td
                  key={row.value}
                  style={{ '--row': i + 1 } as CSSProperties}
                  className={month[row.value] < 0 ? 'negative' : undefined}
                >
                  {formatPesos(month[row.value])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {comingUp.length > 0 && (
        <section aria-labelledby="coming-up" className="coming-up">
          <div className="section-head">
            <h2 id="coming-up">Coming up</h2>
            <Link to="/plans">See plans</Link>
          </div>
          <ul className="due-list">
            {comingUp.map(({ item, dueDate }) => (
              <li key={`${item.id} ${dueDate}`}>
                <Dot amount={item.amountCentavos} largest={largest} received={item.direction === 'in'} />
                <span className="due-name">{item.description}</span>
                <span className="muted">{dayAndMonth(dueDate!)}</span>
                <PlanAmount {...item} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {notCounted.length > 0 && (
        <section aria-labelledby="not-counted" className="not-counted">
          <div className="section-head">
            <h2 id="not-counted">Not counted</h2>
          </div>
          <ul className="plans">
            {notCounted.map((row) => (
              <li key={row.key}>
                <div className="plan-line">
                  <span className="plan-name">{row.description}</span>
                  <PlanAmount direction={row.direction} amountCentavos={row.amountCentavos} />
                </div>
                <div className="plan-line">
                  <span className="muted">
                    {row.reason}
                    {row.dueDate && ` · ${formatDate(row.dueDate)}`}
                  </span>
                  {row.skipId && (
                    <UndoButton
                      matchId={row.skipId}
                      label={`skipped ${row.description}, ${formatDate(row.dueDate!)}`}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
