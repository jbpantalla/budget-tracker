import { Link } from 'react-router'
import { Dot } from '../components/Dot.tsx'
import { DueActions, OverdueNote, PlanAmount, UndoButton } from '../components/PlanParts.tsx'
import { useData } from '../data/data.ts'
import { useOutlook } from '../data/useOutlook.ts'
import { formatDate, formatMonth, monthOf } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { findMatch, type Due } from '../lib/outlook.ts'
import type { OneTimeItem, RecurringItem } from '../lib/types.ts'

export function Plans() {
  const { plans } = useData()
  const { overdue, upcoming } = useOutlook()
  const items = [...plans.recurring, ...plans.oneTime]
  const largest = Math.max(...items.map((item) => item.amountCentavos ?? 0))

  const recurring = plans.recurring.map((item): Row => {
    const mine = (due: Due) => due.item.id === item.id
    return {
      item,
      kind: 'recurring',
      late: overdue.filter(mine),
      next: upcoming.find(mine),
      details: describeRecurring(item),
    }
  })
  const oneTime = plans.oneTime
    .map((item): Due => ({ kind: 'one-time', item, dueDate: item.dueDate }))
    .filter((due) => !findMatch(plans.matches, due))
    .map((due): Row => {
      const late = overdue.some(({ item }) => item.id === due.item.id)
      return { item: due.item, kind: 'one-time', late: late ? [due] : [], next: late ? undefined : due }
    })
  const list = (rows: Row[]) => (
    <ul className="line-list">
      {rows.toSorted(soonestFirst).map((row) => (
        <PlanRow
          key={row.item.id}
          {...row}
          largest={largest}
          isNext={upcoming.length > 0 && row.next?.item.id === upcoming[0].item.id}
        />
      ))}
    </ul>
  )

  return (
    <>
      <div className="plans-head">
        <h1 className="title">Plans</h1>
        <div className="actions">
          <Link to="/plans/recurring/new" className="button primary">
            + Recurring
          </Link>
          <Link to="/plans/one-time/new" className="button">
            + One-time
          </Link>
        </div>
      </div>
      <div className="columns">
        <section aria-labelledby="recurring">
          <div className="section-head">
            <h2 id="recurring">Recurring</h2>
          </div>
          {recurring.length === 0 && (
            <p className="empty">Nothing yet. Add bills or income that repeat every month.</p>
          )}
          {list(recurring)}
        </section>
        <section aria-labelledby="one-time">
          <div className="section-head">
            <h2 id="one-time">One-time</h2>
          </div>
          {oneTime.length === 0 && (
            <p className="empty">Nothing yet. Add a single payment or income you expect.</p>
          )}
          {list(oneTime)}
          <Settled />
        </section>
      </div>
    </>
  )
}

interface Row {
  item: RecurringItem | OneTimeItem
  kind: Due['kind']
  late: Due[]
  next?: Due
  details?: string
}

/** Overdue first, then by next date. Items without a date go last. */
function soonestFirst(a: Row, b: Row): number {
  const key = ({ late, next }: Row) =>
    late.length > 0 ? `0 ${late[0].dueDate}` : `1 ${next?.dueDate ?? '9999'}`
  return key(a).localeCompare(key(b)) || a.item.description.localeCompare(b.item.description)
}

function describeRecurring(item: RecurringItem): string {
  const parts = [`Day ${item.dayOfMonth}`]
  if (item.startDate) parts.push(`starts ${formatDate(item.startDate)}`)
  if (item.endDate) parts.push(`ends ${formatDate(item.endDate)}`)
  return parts.join(', ')
}

/** `isNext` marks the next item due of all plans. Like overdue ones, its actions are always shown. */
function PlanRow({ item, kind, late, next, details, largest, isNext }: Row & { largest: number; isNext: boolean }) {
  const nextText = next && (next.dueDate ? `Next: ${formatDate(next.dueDate)}` : 'No date')
  const actions = next && <DueActions due={next} backTo="/plans" />
  const edit = (
    <Link to={`/plans/${kind}/${item.id}`} className="button quiet" aria-label={`Edit ${item.description}`}>
      Edit
    </Link>
  )
  const head = (
    <span className="line-row">
      <Dot amount={item.amountCentavos} largest={largest} received={item.direction === 'in'} />
      <span className="line-main">
        <span className="line-name">{item.description}</span>
        {details && <span className="muted">{details}</span>}
        {item.notes && <span className="muted">{item.notes}</span>}
        {late.length === 0 && nextText && <span className="muted">{nextText}</span>}
      </span>
      <PlanAmount {...item} />
    </span>
  )

  if (late.length === 0 && !isNext) {
    return (
      <li>
        <details className="plan">
          <summary>{head}</summary>
          <div className="plan-actions">
            {actions}
            {edit}
          </div>
        </details>
      </li>
    )
  }
  return (
    <li>
      {head}
      {late.map((due) => (
        <div key={due.dueDate} className="plan-late">
          <p className="error">Overdue: {formatDate(due.dueDate!)}</p>
          <p className="muted">
            <OverdueNote due={due} backTo="/plans" />
          </p>
          <DueActions due={due} backTo="/plans" />
        </div>
      ))}
      <div className="plan-actions">
        {late.length === 0 && actions}
        {late.length > 0 && next && (
          <details className="later">
            <summary>{nextText}</summary>
            {actions}
          </details>
        )}
        {edit}
      </div>
    </li>
  )
}

/** Everything marked as paid, received or skipped, newest first. */
function Settled() {
  const { plans, entries } = useData()
  const rows = plans.matches
    .flatMap((match) => {
      const item = [...plans.recurring, ...plans.oneTime].find(
        ({ id }) => id === match.recurringItemId || id === match.oneTimeItemId,
      )
      if (!item) return []
      const entry = entries.find(({ id }) => id === match.entryId)
      const month = match.recurringItemId && match.dueDate && formatMonth(monthOf(match.dueDate))
      const done = item.direction === 'in' ? 'Received' : 'Paid'
      return {
        match,
        name: month ? `${item.description}, ${month}` : item.description,
        details: entry
          ? `${done} ${formatDate(entry.date)} · ${formatPesos(entry.amountCentavos)}`
          : 'Skipped',
        date: match.dueDate ?? entry?.date ?? '',
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
  if (rows.length === 0) return null

  return (
    <details className="settled">
      <summary>Settled and skipped ({rows.length})</summary>
      <ul className="plans">
        {rows.map(({ match, name, details }) => (
          <li key={match.id}>
            <div className="plan-line">
              <span className="plan-name">{name}</span>
              <UndoButton matchId={match.id} label={name} keepsEntry={match.entryId !== null} />
            </div>
            <p className="muted">{details}</p>
          </li>
        ))}
      </ul>
    </details>
  )
}
