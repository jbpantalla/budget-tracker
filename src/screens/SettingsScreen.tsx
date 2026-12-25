import { useState, type FormEvent } from 'react'
import { Choices } from '../components/Choices.tsx'
import { Field } from '../components/Field.tsx'
import { StartingBalanceForm } from '../components/StartingBalanceForm.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { categoryColor } from '../lib/orbit.ts'
import { centavosToInput, parsePesos } from '../lib/money.ts'

const MAX_CATEGORIES = 50

export function SettingsScreen() {
  const { settings, updateSettings, setNotice } = useData()

  return (
    <div className="settings">
      <h1 className="title">Settings</h1>
      <section className="card" aria-labelledby="starting">
        <h2 id="starting">Starting balance</h2>
        <StartingBalanceForm
          initial={settings}
          submitLabel="Save starting balance"
          onSave={async (balance) => {
            await updateSettings({ ...settings, ...balance })
            setNotice('Starting balance saved.')
          }}
        />
      </section>
      <OutlookSettings />
      <CategorySettings />
      <SignOut />
    </div>
  )
}

const LENGTHS = [
  { value: '1', label: '1 month' },
  { value: '2', label: '2 months' },
  { value: '3', label: '3 months' },
]

function OutlookSettings() {
  const { settings, updateSettings, setNotice } = useData()
  const [reserved, setReserved] = useState(
    settings.reservedCentavos ? centavosToInput(settings.reservedCentavos) : '',
  )
  const [months, setMonths] = useState(String(settings.outlookMonths))
  const [errors, setErrors] = useState<{ reserved?: string; save?: string }>({})
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const reservedCentavos = reserved.trim() ? parsePesos(reserved) : 0
    if (reservedCentavos === null)
      return setErrors({ reserved: 'Enter an amount in pesos, such as 1,500.00, or leave it empty.' })
    setErrors({})
    setSaving(true)
    try {
      await updateSettings({ ...settings, reservedCentavos, outlookMonths: Number(months) })
      setNotice('Outlook settings saved.')
    } catch (problem) {
      setErrors({ save: describeError(problem, 'Could not save.') })
    }
    setSaving(false)
  }

  return (
    <section className="card" aria-labelledby="outlook-settings">
      <h2 id="outlook-settings">Outlook</h2>
      <form onSubmit={submit} noValidate className="stack">
        <Field
          label="Reserved amount (₱, optional)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          hint="Money you want to keep aside. The outlook leaves it out."
          value={reserved}
          error={errors.reserved}
          onChange={(event) => setReserved(event.target.value)}
        />
        <Choices
          legend="How far ahead"
          name="months"
          options={LENGTHS}
          value={months}
          onChange={setMonths}
        />
        {errors.save && (
          <p role="alert" className="error">
            {errors.save}
          </p>
        )}
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save outlook settings'}
        </button>
      </form>
    </section>
  )
}

function CategorySettings() {
  const { settings, updateSettings } = useData()
  const { categories } = settings
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(next: string[]): Promise<boolean> {
    setError(null)
    setSaving(true)
    try {
      await updateSettings({ ...settings, categories: next })
      return true
    } catch (problem) {
      setError(describeError(problem, 'Categories not saved.'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const wanted = name.trim()
    if (saving) return
    if (!wanted) return setError('Type a name for the category.')
    if (categories.some((existing) => existing.toLowerCase() === wanted.toLowerCase()))
      return setError(`You already have ${wanted}.`)
    if (categories.length >= MAX_CATEGORIES)
      return setError(`You can have up to ${MAX_CATEGORIES} categories.`)
    if (await save([...categories, wanted])) setName('')
  }

  return (
    <section className="card" aria-labelledby="categories">
      <h2 id="categories">Categories</h2>
      <p className="muted">Entries that already use a removed category keep it.</p>
      <ul className="category-list">
        {categories.map((category) => (
          <li key={category}>
            <span className="swatch" style={{ background: categoryColor(category) }} />
            <span>{category}</span>
            <button
              type="button"
              className="quiet"
              aria-label={`Remove ${category}`}
              disabled={saving || categories.length === 1}
              onClick={() => void save(categories.filter((other) => other !== category))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} noValidate className="inline-form">
        <input
          aria-label="New category"
          placeholder="New category"
          autoComplete="off"
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" disabled={saving}>
          Add
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}

function SignOut() {
  const { signOut } = useData()
  const [error, setError] = useState<string | null>(null)

  return (
    <section className="card" aria-label="Account">
      <button
        type="button"
        onClick={() => {
          setError(null)
          signOut().catch((problem) => setError(describeError(problem, 'Could not sign out.')))
        }}
      >
        Sign out
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
