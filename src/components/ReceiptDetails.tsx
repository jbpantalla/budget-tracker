import { useEffect, useState } from 'react'
import { useData } from '../data/data.ts'
import type { ReceiptItem } from '../lib/receipt.ts'
import { formatPesos } from '../lib/money.ts'
import type { Entry } from '../lib/types.ts'
import { ReceiptPhoto } from './ReceiptPhoto.tsx'

/** The stored photo and items of a scanned entry. */
export function ReceiptDetails({ entry }: { entry: Entry }) {
  const { getReceipt } = useData()
  const [receipt, setReceipt] = useState<{ items: ReceiptItem[]; photoUrl: string | null }>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(1)

  useEffect(() => {
    let current = true
    getReceipt(entry).then(
      (found) => current && setReceipt(found),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
    // Only a new entry or another try loads it again, not every refresh.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id, attempt])

  return (
    <section aria-labelledby="receipt" className="stack">
      <h2 id="receipt">Receipt</h2>
      {receipt ? (
        <>
          <ReceiptPhoto url={receipt.photoUrl} />
          {receipt.items.length > 0 && (
            <ul className="rows" aria-label="Items">
              {receipt.items.map((item, index) => (
                <li key={index}>
                  <span>
                    {item.name}
                    {item.quantity !== null && <span className="muted"> × {item.quantity}</span>}
                  </span>
                  <span className="amount">
                    {item.amountCentavos === null ? 'Not read' : formatPesos(item.amountCentavos)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : failed ? (
        <div role="alert" className="stack">
          <p className="error">Could not load the receipt. Check your internet connection.</p>
          <button
            type="button"
            className="fit"
            onClick={() => {
              setFailed(false)
              setAttempt(attempt + 1)
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Loading the receipt…</p>
      )}
    </section>
  )
}
