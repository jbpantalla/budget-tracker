import { GREY, radius } from '../lib/orbit.ts'

const SMALL = 5
const LARGE = 21

interface Props {
  amount: number | null
  /** The biggest amount in the same list, which gets the biggest dot. */
  largest: number
  /** Received is a white ring. Without a colour, spent is grey. */
  received: boolean
  color?: string
}

/** A small planet beside a row. Decoration only: the row says the same in words. */
export function Dot({ amount, largest, received, color = GREY }: Props) {
  const size = amount === null ? 14 : 2 * radius(amount, largest, SMALL, LARGE)
  const look = amount === null ? 'unknown' : received ? 'received' : 'spent'
  return (
    <span className="dot-space" aria-hidden="true">
      <span
        className={`dot ${look}`}
        style={{ width: size, height: size, background: look === 'spent' ? color : undefined }}
      />
    </span>
  )
}
