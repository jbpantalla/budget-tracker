import { useId, useState, type CSSProperties } from 'react'
import { categoryColor, pointAt } from '../lib/orbit.ts'

interface Props {
  categories: string[]
  value: string
  onChange(category: string): void
  error?: string
  warning?: string
  /** In orbit around whatever is in the middle, or in one row. */
  layout: 'orbit' | 'row'
}

const SHOWN = { orbit: 8, row: 5 }
const DISTANCE = 138

/** One planet for each category. Those that do not fit open under "More". */
export function CategoryPicker({ categories, value, onChange, error, warning, layout }: Props) {
  const id = useId()
  const room = SHOWN[layout]
  const fits = categories.length <= room
  const first = fits ? categories : categories.slice(0, room - 1)
  const rest = fits ? [] : categories.slice(room - 1)
  const [open, setOpen] = useState(() => rest.includes(value))

  const count = first.length + (fits ? 0 : 1)
  const place = (i: number): CSSProperties | undefined => {
    if (layout === 'row') return undefined
    const { x, y } = pointAt(0, DISTANCE, -90 + (i * 360) / count)
    return { '--x': `${x}px`, '--y': `${y}px` } as CSSProperties
  }
  const planet = (name: string, style?: CSSProperties) => (
    <label key={name} className="pick" style={style}>
      <input
        type="radio"
        name="category"
        value={name}
        checked={value === name}
        onChange={() => onChange(name)}
      />
      <span className="pick-planet" style={{ background: categoryColor(name) }} />
      <span className="pick-name">{name}</span>
    </label>
  )

  return (
    <fieldset
      className={`field picker in-${layout} ${warning ? 'doubtful' : ''}`}
      aria-describedby={error || warning ? `${id}-message` : undefined}
    >
      <legend className={layout === 'orbit' ? 'sr-only' : undefined}>Category</legend>
      <div className="picks">
        {first.map((name, i) => planet(name, place(i)))}
        {!fits && (
          <button
            type="button"
            className="pick"
            style={place(count - 1)}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span className={`pick-planet more ${rest.includes(value) ? 'chosen' : ''}`} />
            <span className="pick-name">More</span>
          </button>
        )}
      </div>
      {open && <div className="more-picks">{rest.map((name) => planet(name))}</div>}
      {(error ?? warning) && (
        <p id={`${id}-message`} className={error ? 'error' : 'doubt'}>
          {error ?? warning}
        </p>
      )}
    </fieldset>
  )
}
