import { useState } from 'react'
import { useBack } from '../lib/back.ts'

/** A receipt photo that grows to full size when tapped. */
export function ReceiptPhoto({ url }: { url: string | null }) {
  const [large, setLarge] = useState(false)
  const [broken, setBroken] = useState(false)
  useBack(large, () => setLarge(false))
  if (!url || broken) return <p className="empty">Photo not available</p>

  return (
    <button
      type="button"
      className={`photo ${large ? 'large' : ''}`}
      aria-expanded={large}
      aria-label={large ? 'Make the photo smaller' : 'Make the photo larger'}
      onClick={() => setLarge(!large)}
    >
      <img src={url} alt="Receipt" onError={() => setBroken(true)} />
    </button>
  )
}
