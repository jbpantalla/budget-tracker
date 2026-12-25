import { useState } from 'react'
import { useBack } from '../lib/back.ts'

interface Props {
  /** What is being deleted, such as "entry". */
  name: string
  question: string
  error?: string
  busy: 'saving' | 'deleting' | null
  onDelete(): void
}

/** A delete button that asks first. */
export function DeleteSection({ name, question, error, busy, onDelete }: Props) {
  const [confirming, setConfirming] = useState(false)
  useBack(confirming, () => {
    if (busy === null) setConfirming(false)
  })

  return (
    <section className="delete" aria-label="Delete">
      {confirming ? (
        <div className="card stack">
          <p>{question}</p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="button" className="danger" disabled={busy !== null} onClick={onDelete}>
              {busy === 'deleting' ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button
              type="button"
              autoFocus
              disabled={busy !== null}
              onClick={() => setConfirming(false)}
            >
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="danger-quiet"
          disabled={busy !== null}
          onClick={() => setConfirming(true)}
        >
          Delete {name}
        </button>
      )}
    </section>
  )
}
