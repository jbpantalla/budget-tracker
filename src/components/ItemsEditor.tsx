import { useState } from 'react'
import { MAX_ITEMS, type ItemRow } from '../lib/receipt.ts'

interface Props {
  rows: ItemRow[]
  onChange(rows: ItemRow[]): void
  warning?: string
  error?: string
}

const COLUMNS = [
  { key: 'name', label: 'Name', inputMode: 'text' },
  { key: 'quantity', label: 'Qty', inputMode: 'decimal' },
  { key: 'amount', label: 'Amount (₱)', inputMode: 'text' },
] as const

export function ItemsEditor({ rows, onChange, warning, error }: Props) {
  const [open, setOpen] = useState(Boolean(warning))

  return (
    <details
      className="items-box"
      open={open || Boolean(error)}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {rows.length} {rows.length === 1 ? 'item' : 'items'}
      </summary>
      <fieldset
        className={`field ${warning ? 'doubtful' : ''}`}
        aria-describedby={error || warning ? 'items-message' : undefined}
      >
        <legend>Items (optional)</legend>
        {rows.length > 0 && (
          <div className="items">
            {COLUMNS.map(({ key, label }) => (
              <span key={key} className="muted" aria-hidden="true">
                {label}
              </span>
            ))}
            <span />
            {rows.map((row, index) => (
              // The rows hold no state of their own, so the position is a safe key.
              <div key={index} className="item">
                {COLUMNS.map(({ key, label, inputMode }) => (
                  <input
                    key={key}
                    aria-label={`Item ${index + 1} ${label}`}
                    inputMode={inputMode}
                    autoComplete="off"
                    maxLength={200}
                    value={row[key]}
                    onChange={(event) =>
                      onChange(rows.with(index, { ...row, [key]: event.target.value }))
                    }
                  />
                ))}
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Remove item ${index + 1}`}
                  onClick={() => onChange(rows.toSpliced(index, 1))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {(error ?? warning) && (
          <p id="items-message" className={error ? 'error' : 'doubt'}>
            {error ?? warning}
          </p>
        )}
        {rows.length < MAX_ITEMS && (
          <button
            type="button"
            className="quiet fit"
            onClick={() => onChange([...rows, { name: '', quantity: '', amount: '' }])}
          >
            + Add item
          </button>
        )}
      </fieldset>
    </details>
  )
}
