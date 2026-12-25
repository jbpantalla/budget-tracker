import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { Choices } from '../components/Choices.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { dateInMonth, formatDate, isValidDate } from '../lib/dates.ts'
import { formatPesos } from '../lib/money.ts'
import { entryTypeFor, findMatch, linkCandidates, markLabel, matchFor, type Due } from '../lib/outlook.ts'
import type { PlanMatch } from '../lib/types.ts'
import { EntryForm } from './EntryScreen.tsx'
import { NotFound } from './NotFound.tsx'

/** Marks a planned item as paid or received, with a new or existing entry. */
export function SettleScreen() {
  const { kind, id, month = '' } = useParams()
  const { plans } = useData()

  const recurring = kind === 'recurring' && plans.recurring.find((item) => item.id === id)
  const oneTime = kind === 'one-time' && plans.oneTime.find((item) => item.id === id)
  let due: Due
  if (recurring && isValidDate(`${month}-01`))
    due = { kind: 'recurring', item: recurring, dueDate: dateInMonth(month, recurring.dayOfMonth) }
  else if (oneTime) due = { kind: 'one-time', item: oneTime, dueDate: oneTime.dueDate }
  else return <NotFound what="planned item" />

  if (findMatch(plans.matches, due)) {
    return (
      <p>
        {due.item.description} is already settled or skipped. <Link to="/plans">Go to Plans</Link>
      </p>
    )
  }
  return <Settle due={due} />
}

function Settle({ due }: { due: Due }) {
  const { addMatchedEntry } = useData()
  const [search] = useSearchParams()
  const [how, setHow] = useState<'new' | 'link'>(search.has('link') ? 'link' : 'new')
  // Chosen once, so trying again after a lost reply cannot settle it twice.
  const [matchId] = useState(() => crypto.randomUUID())
  const { item, dueDate } = due

  const matchWith = (entryId: string) => matchFor(due, matchId, entryId)

  return (
    <div className="narrow">
      <div>
        <h1 className="title">
          {markLabel(item.direction)}: {item.description}
        </h1>
        <p className="muted">
          {dueDate ? `Due ${formatDate(dueDate)}` : 'No date'}
          {item.amountCentavos !== null && ` · ${formatPesos(item.amountCentavos)}`}
        </p>
      </div>
      <Choices
        legend="Is it already logged?"
        name="how"
        options={[
          { value: 'new', label: 'Create a new entry' },
          { value: 'link', label: 'Link an existing one' },
        ]}
        value={how}
        onChange={setHow}
      />
      {how === 'new' ? (
        <EntryForm
          newType={entryTypeFor(item.direction)}
          settling={{
            amountCentavos: item.amountCentavos,
            party: item.description,
            save: (entry) => addMatchedEntry(entry, matchWith(entry.id)),
          }}
        />
      ) : (
        <LinkForm due={due} matchWith={matchWith} />
      )}
    </div>
  )
}

const SHOWN = 20

function LinkForm({ due, matchWith }: { due: Due; matchWith(entryId: string): PlanMatch }) {
  const { entries, plans, today, addMatch, setNotice } = useData()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = (location.state as { backTo?: string } | null)?.backTo ?? '/plans'
  const [entryId, setEntryId] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const all = linkCandidates(entries, plans.matches, due.item.direction, due.dueDate ?? today)

  if (all.length === 0) {
    return (
      <p className="empty">
        No {entryTypeFor(due.item.direction)} entries left to link. Create a new entry instead.
      </p>
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!entryId) return setError('Choose an entry.')
    setError(undefined)
    setSaving(true)
    try {
      await addMatch(matchWith(entryId))
      setNotice(null)
      void navigate(backTo)
    } catch (problem) {
      setError(describeError(problem, 'Not linked.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="stack link-form">
      <Choices
        legend="Choose the entry"
        name="entry"
        options={(showAll ? all : all.slice(0, SHOWN)).map((entry) => ({
          value: entry.id,
          label: [
            formatDate(entry.date),
            entry.party || entry.note || entry.category || 'Received',
            formatPesos(entry.amountCentavos),
          ].join(' · '),
        }))}
        value={entryId}
        onChange={setEntryId}
      />
      {!showAll && all.length > SHOWN && (
        <button type="button" className="quiet" onClick={() => setShowAll(true)}>
          Show all {all.length}
        </button>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Link entry'}
        </button>
        <button type="button" disabled={saving} onClick={() => void navigate(backTo)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
