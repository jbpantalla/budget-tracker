import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Choices } from '../components/Choices.tsx'
import { CategoryPicker } from '../components/CategoryPicker.tsx'
import { DateField } from '../components/DateField.tsx'
import { Field } from '../components/Field.tsx'
import { ItemsEditor } from '../components/ItemsEditor.tsx'
import { ReceiptPhoto } from '../components/ReceiptPhoto.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { useOutlook } from '../data/useOutlook.ts'
import { useBack } from '../lib/back.ts'
import { formatDate, isValidDate } from '../lib/dates.ts'
import { entryErrors, METHODS, savedNotice } from '../lib/entryForm.ts'
import { findDuplicate } from '../lib/ledger.ts'
import { centavosToInput, formatPesos, parsePesos } from '../lib/money.ts'
import { matchFor, suggestPaid } from '../lib/outlook.ts'
import { parseItemRows, type ItemRow, type ReceiptField, type ReceiptReading } from '../lib/receipt.ts'
import type { Method } from '../lib/types.ts'

interface Props {
  photo: Blob
  photoUrl: string
  /** Null when nothing was read and the owner types it all. */
  reading: ReceiptReading | null
  problem?: string
  onRetake(): void
}

const NOT_PLANNED = 'no'

/** Shows what was read beside the photo. Nothing is stored until Save. */
export function CheckForm({ photo, photoUrl, reading, problem, onRetake }: Props) {
  const { settings, entries, plans, today, saveScan, discardScan, setNotice } = useData()
  const outlook = useOutlook()
  const navigate = useNavigate()

  // Chosen once, so trying again after a failed save cannot add it twice.
  const [id] = useState(() => crypto.randomUUID())
  const [matchId] = useState(() => crypto.randomUUID())
  const [amount, setAmount] = useState(() =>
    reading?.totalCentavos ? centavosToInput(reading.totalCentavos) : '',
  )
  const [party, setParty] = useState(reading?.store ?? '')
  // A receipt that was read but had no clear date must not quietly become today.
  const [date, setDate] = useState(reading ? (reading.date ?? '') : today)
  const [category, setCategory] = useState(reading?.category ?? '')
  const [method, setMethod] = useState<Method>('cash')
  const [note, setNote] = useState('')
  const [rows, setRows] = useState<ItemRow[]>(() =>
    (reading?.items ?? []).map((item) => ({
      name: item.name,
      quantity: item.quantity === null ? '' : String(item.quantity),
      amount: item.amountCentavos === null ? '' : centavosToInput(item.amountCentavos),
    })),
  )
  const [paid, setPaid] = useState(NOT_PLANNED)
  // What was read comes first, so it is never hidden under "More".
  const [categories] = useState(() => [
    ...settings.categories.filter((name) => name === reading?.category),
    ...settings.categories.filter((name) => name !== reading?.category),
  ])

  const [doubtful, setDoubtful] = useState(reading?.doubtful ?? {})
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState<'saving' | 'leaving' | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  /** Changing a field by hand settles its doubt. */
  const settle = (field: ReceiptField) => setDoubtful((now) => ({ ...now, [field]: undefined }))

  const amountCentavos = parsePesos(amount)
  const receipt = { party, date, amountCentavos }
  const duplicate = findDuplicate(entries, receipt)
  const planned = isValidDate(date) ? suggestPaid(outlook, plans, receipt) : []
  const plannedKey = (due: (typeof planned)[number]) => `${due.item.id} ${due.dueDate}`
  // Empty again if a change to the fields took the chosen item off the list.
  const paidDue = planned.find((due) => plannedKey(due) === paid)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const found = entryErrors({ amountCentavos, date, needsCategory: true, category }, today)
    const items = parseItemRows(rows)
    if (!items) found.items = 'Check the items. Use plain numbers, such as 2 or 0.525, and 1,250.50.'
    setErrors(found)
    if (!amountCentavos || !items || Object.keys(found).length > 0) return

    setBusy('saving')
    try {
      const saved = await saveScan({
        entry: {
          id,
          type: 'spent',
          amountCentavos,
          date,
          party: party.trim(),
          category,
          method,
          note: note.trim(),
        },
        items,
        photo,
        match: paidDue ? matchFor(paidDue, matchId, id) : null,
      })
      setNotice(savedNotice(saved, settings))
      void navigate('/')
    } catch (error) {
      setErrors({ save: describeError(error, 'Not saved. Your photo and what you typed are still here.') })
      setSaveFailed(true)
      setBusy(null)
    }
  }

  /** A failed save may have left the photo behind, so it is cleaned up first. */
  async function leave(next: () => void) {
    if (busy) return
    if (saveFailed) {
      setBusy('leaving')
      try {
        const { wasSaved } = await discardScan(id)
        if (wasSaved)
          setNotice('This receipt was saved after all. If you do not want it, delete it in History.')
      } catch {
        // Still offline. The photo stays private, so leaving is fine.
      }
    }
    next()
  }

  const cancel = () => void leave(() => void navigate('/'))
  useBack(true, cancel)

  const asking = reading !== null && reading.dateChoices.length > 0

  return (
    <div className="check form-screen">
      <div className="section-head title">
        <h1>Check the receipt</h1>
        <button
          type="button"
          className="quiet"
          disabled={busy !== null}
          onClick={cancel}
        >
          Cancel
        </button>
      </div>
      <form onSubmit={submit} noValidate>
        {problem && (
          <p role="alert" className="warning">
            {problem}
          </p>
        )}
        {Object.values(doubtful).some(Boolean) && (
          <p className="warning">Check the highlighted fields against the photo.</p>
        )}
        <ReceiptPhoto url={photoUrl} />
        <div className="big-amount">
          <Field
            label="Total (₱)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            warning={doubtful.total}
            error={errors.amount}
            onChange={(event) => {
              setAmount(event.target.value)
              settle('total')
            }}
          />
        </div>
        <Field
          label="Store (optional)"
          autoComplete="off"
          maxLength={200}
          value={party}
          warning={doubtful.store}
          onChange={(event) => {
            setParty(event.target.value)
            settle('store')
          }}
        />
        <div className={asking && doubtful.date ? 'doubtful ask' : 'ask'}>
          {asking && <h2>Which date is it?</h2>}
          <DateField
            label="Date"
            value={date}
            warning={doubtful.date}
            error={errors.date}
            onChange={(next) => {
              setDate(next)
              settle('date')
            }}
          />
          {asking && (
            <div role="group" aria-label="Possible dates" className="actions">
              {reading.dateChoices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={date === choice}
                  onClick={() => {
                    setDate(choice)
                    settle('date')
                  }}
                >
                  {formatDate(choice)}
                </button>
              ))}
            </div>
          )}
        </div>
        <CategoryPicker
          layout="row"
          categories={categories}
          value={category}
          warning={doubtful.category}
          error={errors.category}
          onChange={(next) => {
            setCategory(next)
            settle('category')
          }}
        />
        <Choices
          legend="Paid with"
          name="method"
          options={METHODS}
          value={method}
          onChange={setMethod}
        />
        <ItemsEditor
          rows={rows}
          warning={doubtful.items}
          error={errors.items}
          onChange={(next) => {
            setRows(next)
            settle('items')
          }}
        />
        <Field
          label="Note (optional)"
          autoComplete="off"
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {planned.length > 0 && (
          <Choices
            legend="Does this pay a planned item?"
            name="paid"
            options={[
              { value: NOT_PLANNED, label: 'No' },
              ...planned.map((due) => ({
                value: plannedKey(due),
                label: [
                  due.item.description,
                  due.dueDate ? `due ${formatDate(due.dueDate)}` : 'no date',
                  ...(due.item.amountCentavos === null ? [] : [formatPesos(due.item.amountCentavos)]),
                ].join(' · '),
              })),
            ]}
            value={paidDue ? paid : NOT_PLANNED}
            onChange={setPaid}
          />
        )}
        {duplicate && (
          <p role="alert" className="warning">
            <strong>You may have saved this already.</strong> Another entry has the same store, date and
            total. You can still save this one.
          </p>
        )}
        {errors.save && (
          <p role="alert" className="error">
            {errors.save}
          </p>
        )}
        <div className="actions retake">
          <button type="button" className="quiet" disabled={busy !== null} onClick={() => void leave(onRetake)}>
            Retake
          </button>
          <button type="submit" className="primary" disabled={busy !== null}>
            {busy === 'saving' ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}
