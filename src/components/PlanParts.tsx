import { useState } from 'react'
import { Link } from 'react-router'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { formatDate, formatMonth, monthOf } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { markLabel, settlePath, type Due } from '../lib/outlook.ts'
import type { Direction } from '../lib/types.ts'

export function PlanAmount({
  direction,
  amountCentavos,
}: {
  direction: Direction
  amountCentavos: number | null
}) {
  if (amountCentavos === null) return <span className="muted">No amount</span>
  return (
    <span className="amount">
      {direction === 'in' ? '+' : '-'}
      {formatPesos(amountCentavos)}
    </span>
  )
}

/** Says how an overdue item affects the outlook. */
export function OverdueNote({ due, backTo }: { due: Due; backTo: string }) {
  if (due.item.direction === 'in') return <>Not counted until it arrives.</>
  return (
    <>
      Counted as owed today. Already logged it?{' '}
      <Link to={`${settlePath(due)}?link=1`} state={{ backTo }}>
        Link that entry
      </Link>
      , otherwise it is counted twice.
    </>
  )
}

/** `backTo` is where the owner returns to after marking the item. */
export function DueActions({ due, backTo }: { due: Due; backTo: string }) {
  const { addMatch, setNotice } = useData()
  // Chosen once, so trying again after a lost reply is not refused.
  const [id] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { item, dueDate } = due
  const which = dueDate ? `${item.description}, ${formatDate(dueDate)}` : item.description

  async function skip() {
    if (busy || !dueDate) return
    setBusy(true)
    setError(null)
    try {
      await addMatch({ id, recurringItemId: item.id, oneTimeItemId: null, dueDate, entryId: null })
      setNotice(
        `Skipped ${item.description} for ${formatMonth(monthOf(dueDate))}. You can undo this in Plans or Outlook.`,
      )
    } catch (problem) {
      setError(describeError(problem, 'Not skipped.'))
    }
    setBusy(false)
  }

  return (
    <>
      <div className="row-actions">
        <Link
          to={settlePath(due)}
          state={{ backTo }}
          className="button"
          aria-label={`${markLabel(item.direction)}: ${which}`}
        >
          {markLabel(item.direction)}
        </Link>
        {due.kind === 'recurring' && (
          <button
            type="button"
            className="quiet"
            disabled={busy}
            aria-label={`Skip this month: ${which}`}
            onClick={() => void skip()}
          >
            Skip this month
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  )
}

/** Undoes a skip, or unlinks an entry without deleting it. */
export function UndoButton({ matchId, label, keepsEntry }: { matchId: string; label: string; keepsEntry?: boolean }) {
  const { deleteMatch, setNotice } = useData()
  const [busy, setBusy] = useState(false)

  async function undo() {
    setBusy(true)
    try {
      await deleteMatch(matchId)
      setNotice(
        keepsEntry
          ? 'Unlinked. The entry is still in History. If it was a mistake, delete it there too.'
          : null,
      )
    } catch (problem) {
      setNotice(describeError(problem, 'Not undone.'))
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="quiet"
      disabled={busy}
      aria-label={`Undo: ${label}`}
      onClick={() => void undo()}
    >
      Undo
    </button>
  )
}
