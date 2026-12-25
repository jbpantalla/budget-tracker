import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Choices } from '../components/Choices.tsx'
import { DateField } from '../components/DateField.tsx'
import { DeleteSection } from '../components/DeleteSection.tsx'
import { Field } from '../components/Field.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { isValidDate } from '../lib/dates.ts'
import { centavosToInput, parsePesos } from '../lib/money.ts'
import type { Direction, OneTimeItem, RecurringItem } from '../lib/types.ts'
import { NotFound } from './NotFound.tsx'

const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: 'out', label: 'Money out' },
  { value: 'in', label: 'Money in' },
]

/** Adds a new planned item, or edits the one in the address. */
export function PlanScreen() {
  const { kind, id } = useParams()
  const { plans } = useData()

  if (kind !== 'recurring' && kind !== 'one-time') return <NotFound />
  if (id === 'new') return <PlanForm key={kind} kind={kind} />
  const recurring = kind === 'recurring' ? plans.recurring.find((item) => item.id === id) : undefined
  const oneTime = kind === 'one-time' ? plans.oneTime.find((item) => item.id === id) : undefined
  if (!recurring && !oneTime) return <NotFound what="planned item" />
  return <PlanForm key={id} kind={kind} recurring={recurring} oneTime={oneTime} />
}

interface Props {
  kind: 'recurring' | 'one-time'
  recurring?: RecurringItem
  oneTime?: OneTimeItem
}

function PlanForm({ kind, recurring, oneTime }: Props) {
  const data = useData()
  const navigate = useNavigate()
  const existing = recurring ?? oneTime
  const repeats = kind === 'recurring'

  // Chosen once, so trying again after a failed save cannot add it twice.
  const [id] = useState(() => existing?.id ?? crypto.randomUUID())
  const [description, setDescription] = useState(existing?.description ?? '')
  const [direction, setDirection] = useState<Direction>(existing?.direction ?? 'out')
  const [amount, setAmount] = useState(
    existing?.amountCentavos ? centavosToInput(existing.amountCentavos) : '',
  )
  const [day, setDay] = useState(String(recurring?.dayOfMonth ?? ''))
  const [startDate, setStartDate] = useState(recurring?.startDate ?? '')
  const [endDate, setEndDate] = useState(recurring?.endDate ?? '')
  const [dueDate, setDueDate] = useState(oneTime?.dueDate ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')

  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null)

  // Linked entries are already spent or received, so the direction stays.
  const linked = data.plans.matches.some(
    (match) =>
      match.entryId !== null && (match.recurringItemId === id || match.oneTimeItemId === id),
  )

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const amountCentavos = amount.trim() ? parsePesos(amount) : null
    const dayOfMonth = /^\d{1,2}$/.test(day.trim()) ? Number(day) : 0
    const found: typeof errors = {}
    if (!description.trim()) found.description = 'Type a description, such as Rent.'
    if (amount.trim() && !amountCentavos)
      found.amount = 'Enter an amount above zero, such as 185 or 1,250.50, or leave it empty.'
    if (repeats && (dayOfMonth < 1 || dayOfMonth > 31)) found.day = 'Enter a day from 1 to 31.'
    if (startDate && !isValidDate(startDate)) found.startDate = 'Choose a date.'
    if (endDate && !isValidDate(endDate)) found.endDate = 'Choose a date.'
    else if (startDate && endDate && endDate < startDate)
      found.endDate = 'The end date is before the start date.'
    if (dueDate && !isValidDate(dueDate)) found.dueDate = 'Choose a date.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const shared = {
      id,
      description: description.trim(),
      direction,
      amountCentavos,
      notes: notes.trim(),
    }
    setBusy('saving')
    try {
      if (repeats) {
        await (existing ? data.updateRecurring : data.addRecurring)({
          ...shared,
          dayOfMonth,
          startDate: startDate || null,
          endDate: endDate || null,
        })
      } else {
        await (existing ? data.updateOneTime : data.addOneTime)({
          ...shared,
          dueDate: dueDate || null,
        })
      }
      data.setNotice(null)
      void navigate('/plans')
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
      await (repeats ? data.deleteRecurring : data.deleteOneTime)(id)
      data.setNotice(null)
      void navigate('/plans')
    } catch (error) {
      setErrors({ delete: describeError(error, 'Not deleted.') })
      setBusy(null)
    }
  }

  const type = repeats ? 'recurring' : 'one-time'
  return (
    <div className="narrow form-screen">
      <div className="section-head title">
        <h1>
          {existing ? 'Edit' : 'Add'} {type} item
        </h1>
        <button type="button" className="quiet" disabled={busy !== null} onClick={() => void navigate('/plans')}>
          Cancel
        </button>
      </div>
      <form onSubmit={submit} noValidate className="stack">
        <Field
          label="Description"
          autoComplete="off"
          maxLength={200}
          autoFocus={!existing}
          value={description}
          error={errors.description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {linked ? (
          <p className="muted">
            This item has linked entries, so it stays as money {direction}.
          </p>
        ) : (
          <Choices
            legend="In or out"
            name="direction"
            options={DIRECTIONS}
            value={direction}
            onChange={setDirection}
          />
        )}
        <Field
          label="Amount (₱)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          hint="Leave empty if you do not know it yet. The outlook will list it as not counted."
          value={amount}
          error={errors.amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        {repeats ? (
          <>
            <Field
              label="Day of the month"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              hint="1 to 31. Day 31 means the last day of shorter months."
              value={day}
              error={errors.day}
              onChange={(event) => setDay(event.target.value)}
            />
            <DateField
              label="Start date (optional)"
              allowFuture
              value={startDate}
              error={errors.startDate}
              onChange={setStartDate}
            />
            <DateField
              label="End date (optional)"
              allowFuture
              value={endDate}
              error={errors.endDate}
              onChange={setEndDate}
            />
          </>
        ) : (
          <DateField
            label="Date (optional)"
            allowFuture
            hint="Leave empty if you do not know it yet."
            value={dueDate}
            error={errors.dueDate}
            onChange={setDueDate}
          />
        )}
        <Field
          label="Notes (optional)"
          autoComplete="off"
          maxLength={1000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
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
        </div>
      </form>
      {existing && (
        <DeleteSection
          name="item"
          question={`Delete ${existing.description} from your plans? This cannot be undone. Entries you already logged are kept.`}
          error={errors.delete}
          busy={busy}
          onDelete={() => void remove()}
        />
      )}
    </div>
  )
}
