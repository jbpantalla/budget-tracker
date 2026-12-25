import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Choices } from '../components/Choices.tsx'
import { CategoryPicker } from '../components/CategoryPicker.tsx'
import { DateField } from '../components/DateField.tsx'
import { DeleteSection } from '../components/DeleteSection.tsx'
import { Field } from '../components/Field.tsx'
import { ReceiptDetails } from '../components/ReceiptDetails.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { formatDate } from '../lib/dates.ts'
import { entryErrors, METHODS, savedNotice } from '../lib/entryForm.ts'
import { categoryColor } from '../lib/orbit.ts'
import { centavosToInput, formatPesos, parsePesos } from '../lib/money.ts'
import type { Entry, EntryInput, EntryType, Method } from '../lib/types.ts'
import { NotFound } from './NotFound.tsx'

const TYPES: { value: EntryType; label: string }[] = [
  { value: 'spent', label: 'Spent' },
  { value: 'received', label: 'Received' },
]

/** Adds a new entry, or edits the one in the address. */
export function EntryScreen() {
  const { type, id } = useParams()
  const { entries } = useData()

  if (id === undefined) {
    if (type !== 'spent' && type !== 'received') return <NotFound />
    return <EntryForm key={type} newType={type} />
  }
  const entry = entries.find((candidate) => candidate.id === id)
  return entry ? <EntryForm key={id} existing={entry} /> : <NotFound what="entry" />
}

/** Settles a planned item: the type is fixed and the item fills in the rest. */
interface Settling {
  amountCentavos: number | null
  party: string
  save(entry: EntryInput): Promise<Entry>
}

type Props =
  | { existing: Entry; newType?: never; settling?: never }
  | { existing?: never; newType: EntryType; settling?: Settling }

export function EntryForm({ existing, newType, settling }: Props) {
  const { settings, plans, today, addEntry, updateEntry, deleteEntry, setNotice } = useData()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = (location.state as { backTo?: string } | null)?.backTo ?? '/'

  // Chosen once, so trying again after a failed save cannot add it twice.
  const [id] = useState(() => existing?.id ?? crypto.randomUUID())
  const [type, setType] = useState<EntryType>(existing?.type ?? newType ?? 'spent')
  const [amount, setAmount] = useState(() => {
    const start = existing ? existing.amountCentavos : settling?.amountCentavos
    return start ? centavosToInput(start) : ''
  })
  const [date, setDate] = useState(existing?.date ?? today)
  const [party, setParty] = useState(existing?.party ?? settling?.party ?? '')
  const [category, setCategory] = useState(existing?.category ?? '')
  const [method, setMethod] = useState<Method>(existing?.method ?? 'cash')
  const [note, setNote] = useState(existing?.note ?? '')

  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null)

  const spent = type === 'spent'
  const linked = existing && plans.matches.some((match) => match.entryId === existing.id)
  const categories = [...settings.categories]
  // A category removed in Settings stays available on the entries that use it.
  if (existing?.category && !categories.includes(existing.category)) categories.push(existing.category)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const amountCentavos = parsePesos(amount)
    const found = entryErrors({ amountCentavos, date, needsCategory: spent, category }, today)
    setErrors(found)
    if (!amountCentavos || Object.keys(found).length > 0) return

    setBusy('saving')
    try {
      const saved = await (existing ? updateEntry : (settling?.save ?? addEntry))({
        id,
        type,
        amountCentavos,
        date,
        party: party.trim(),
        category: spent ? category : null,
        method,
        note: note.trim(),
      })
      setNotice(savedNotice(saved, settings))
      void navigate(backTo)
    } catch (error) {
      setErrors({ save: describeError(error, 'Not saved. What you typed is still here.') })
      setBusy(null)
    }
  }

  async function remove() {
    if (busy) return
    setBusy('deleting')
    setErrors({})
    try {
      await deleteEntry(id)
      setNotice(null)
      void navigate(backTo)
    } catch (error) {
      setErrors({ delete: describeError(error, 'Not deleted.') })
      setBusy(null)
    }
  }

  const cancel = (
    <button type="button" className="quiet" disabled={busy !== null} onClick={() => void navigate(backTo)}>
      Cancel
    </button>
  )

  return (
    <div className={settling ? undefined : 'form-screen'}>
      {!settling && (
        <div className="section-head title">
          <h1>{existing ? 'Edit entry' : spent ? 'I spent' : 'I received'}</h1>
          {cancel}
        </div>
      )}
      <form onSubmit={submit} noValidate className="entry-form">
        {linked && <p className="muted">This entry settles a planned item, so its type is fixed.</p>}
        {!linked && !settling && (
          <Choices legend="Type" name="type" options={TYPES} value={type} onChange={setType} />
        )}
        <div className="orbit">
          <div className="big-amount">
            <Field
              label="Amount (₱)"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              autoFocus={!existing && !settling}
              value={amount}
              error={errors.amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            {spent && category && (
              <p className="picked" style={{ color: categoryColor(category) }}>
                {category}
              </p>
            )}
          </div>
          {spent && (
            <CategoryPicker
              layout="orbit"
              categories={categories}
              value={category}
              onChange={setCategory}
              error={errors.category}
            />
          )}
        </div>
        <div className="stack">
          <DateField label="Date" value={date} error={errors.date} onChange={setDate} />
          <Field
            label={spent ? 'Store (optional)' : 'Source (optional)'}
            autoComplete="off"
            maxLength={200}
            value={party}
            onChange={(event) => setParty(event.target.value)}
          />
          <Choices
            legend={spent ? 'Paid with' : 'Received as'}
            name="method"
            options={METHODS}
            value={method}
            onChange={setMethod}
          />
          <Field
            label="Note (optional)"
            autoComplete="off"
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {errors.save && (
            <p role="alert" className="error">
              {errors.save}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="primary" disabled={busy !== null}>
              {busy === 'saving' ? 'Saving…' : 'Save'}
            </button>
            {settling && cancel}
          </div>
        </div>
      </form>

      {existing && existing.photoPath !== null && <ReceiptDetails entry={existing} />}
      {existing && (
        <DeleteSection
          name="entry"
          question={`Delete this ${formatPesos(existing.amountCentavos)} entry from ${formatDate(existing.date)}? This cannot be undone.${existing.photoPath === null ? '' : ' Its receipt photo is deleted too.'}${linked ? ' The planned item it settled will count as unpaid or not received again.' : ''}`}
          error={errors.delete}
          busy={busy}
          onDelete={() => void remove()}
        />
      )}
    </div>
  )
}
