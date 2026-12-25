import { formatDate, isValidDate, todayInManila } from '../lib/dates.ts'
import { Field } from './Field.tsx'

interface Props {
  label: string
  value: string
  onChange(value: string): void
  hint?: string
  error?: string
  warning?: string
  /** Planned items can be dated ahead. Entries cannot. */
  allowFuture?: boolean
}

/**
 * A date box that also spells the date out. The browser picks the order of day
 * and month inside the box, so 03/12/2026 alone is easy to misread.
 */
export function DateField({ label, value, onChange, hint, error, warning, allowFuture }: Props) {
  return (
    <Field
      label={label}
      type="date"
      max={allowFuture ? undefined : todayInManila()}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      hint={
        <>
          {isValidDate(value) && <span className="chosen-date">{formatDate(value)}</span>}
          {hint}
        </>
      }
      error={error}
      warning={warning}
    />
  )
}
