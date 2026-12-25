import { useState, type FormEvent } from 'react'
import { describeError } from '../data/api.ts'
import { isValidDate, todayInManila } from '../lib/dates.ts'
import { centavosToInput, parsePesos } from '../lib/money.ts'
import { DateField } from './DateField.tsx'
import { Field } from './Field.tsx'

export interface StartingBalance {
  startingBalanceCentavos: number
  startingBalanceDate: string
}

interface Props {
  initial?: StartingBalance
  submitLabel: string
  onSave(balance: StartingBalance): Promise<void>
}

export function StartingBalanceForm({ initial, submitLabel, onSave }: Props) {
  const [amount, setAmount] = useState(
    initial ? centavosToInput(initial.startingBalanceCentavos) : '',
  )
  const [date, setDate] = useState(initial?.startingBalanceDate ?? todayInManila())
  const [errors, setErrors] = useState<{ amount?: string; date?: string; save?: string }>({})
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const centavos = parsePesos(amount)
    const found = {
      amount: centavos === null ? 'Enter an amount in pesos, such as 1,500.00.' : undefined,
      date: dateProblem(date),
    }
    setErrors(found)
    if (centavos === null || found.date) return

    setSaving(true)
    try {
      await onSave({ startingBalanceCentavos: centavos, startingBalanceDate: date })
    } catch (error) {
      setErrors({ save: describeError(error, 'Could not save.') })
    }
    setSaving(false)
  }

  return (
    <form onSubmit={submit} noValidate className="stack">
      <Field
        label="Starting balance (₱)"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={amount}
        error={errors.amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <DateField
        label="Date you counted it"
        value={date}
        hint="Entries dated before this will not change your balance."
        error={errors.date}
        onChange={setDate}
      />
      {errors.save && (
        <p role="alert" className="error">
          {errors.save}
        </p>
      )}
      <button type="submit" className="primary" disabled={saving}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}

function dateProblem(date: string): string | undefined {
  if (!isValidDate(date)) return 'Choose a date.'
  if (date > todayInManila()) return 'The date cannot be in the future.'
}
