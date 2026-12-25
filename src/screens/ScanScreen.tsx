import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ReceiptPhoto } from '../components/ReceiptPhoto.tsx'
import { FriendlyError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { onRestoredPhoto, pickPhoto } from '../lib/camera.ts'
import { shrinkPhoto } from '../lib/photo.ts'
import type { ReceiptReading } from '../lib/receipt.ts'
import { CheckForm } from './CheckForm.tsx'

interface Photo {
  blob: Blob
  url: string
}
type Step =
  | { name: 'choose'; error?: string; offerTyping?: boolean }
  | { name: 'preparing' }
  | { name: 'reading'; photo: Photo }
  | { name: 'check'; photo: Photo; reading: ReceiptReading | null; problem?: string }

const TYPE_IT = 'Type the entry below. Your photo is kept.'

const isEmpty = (reading: ReceiptReading) =>
  !reading.store &&
  !reading.date &&
  reading.dateChoices.length === 0 &&
  reading.totalCentavos === null &&
  reading.items.length === 0

/** Takes or chooses a photo, has it read, then shows it for checking. Stores nothing itself. */
export function ScanScreen() {
  const { readReceipt } = useData()
  const [step, setStep] = useState<Step>({ name: 'choose' })
  // An answer that arrives after "Type it instead" or Retake is ignored.
  const attempt = useRef(0)

  async function start(picked: Promise<Blob | null>) {
    let original: Blob | null
    try {
      original = await picked
    } catch (error) {
      setStep({ name: 'choose', error: (error as Error).message, offerTyping: true })
      return
    }
    if (!original) return
    attempt.current += 1
    const mine = attempt.current
    setStep({ name: 'preparing' })

    let photo: Photo
    try {
      const blob = await shrinkPhoto(original)
      photo = { blob, url: URL.createObjectURL(blob) }
    } catch {
      setStep({ name: 'choose', error: 'That file could not be opened as a photo. Try another one.' })
      return
    }

    setStep({ name: 'reading', photo })
    let next: Step
    try {
      const reading = await readReceipt(photo.blob)
      next = isEmpty(reading)
        ? { name: 'check', photo, reading: null, problem: `Could not read this receipt. ${TYPE_IT}` }
        : { name: 'check', photo, reading }
    } catch (error) {
      const why = error instanceof FriendlyError ? error.message : 'Could not read this receipt.'
      next = { name: 'check', photo, reading: null, problem: `${why} ${TYPE_IT}` }
    }
    if (attempt.current === mine) setStep(next)
  }

  const startRestored = useEffectEvent((open: () => Promise<Blob>) => void start(open()))
  useEffect(() => onRestoredPhoto((open) => startRestored(open)), [])

  if (step.name === 'check') {
    return (
      <CheckForm
        photo={step.photo.blob}
        photoUrl={step.photo.url}
        reading={step.reading}
        problem={step.problem}
        onRetake={() => {
          URL.revokeObjectURL(step.photo.url)
          setStep({ name: 'choose' })
        }}
      />
    )
  }

  return (
    <div className="narrow form-screen">
      <div className="section-head title">
        <h1>Scan a receipt</h1>
        <Link to="/" className="button quiet">
          Cancel
        </Link>
      </div>
      {step.name === 'choose' && (
        <>
          {step.error && (
            <p role="alert" className="error">
              {step.error}
            </p>
          )}
          <div className="actions">
            <button type="button" className="primary" onClick={() => void start(pickPhoto('camera'))}>
              Take photo
            </button>
            <button type="button" onClick={() => void start(pickPhoto('library'))}>
              Choose a photo
            </button>
            {step.offerTyping && (
              <Link to="/add/spent" className="button">
                Type it instead
              </Link>
            )}
          </div>
          <p className="muted">
            Lay the receipt flat in good light, with every edge in the picture. Nothing is saved until
            you check it and tap Save.
          </p>
        </>
      )}
      {step.name === 'preparing' && <p role="status">Preparing the photo…</p>}
      {step.name === 'reading' && (
        <>
          <p role="status">Reading the receipt…</p>
          <button
            type="button"
            className="fit"
            onClick={() => {
              attempt.current += 1
              setStep({ name: 'check', photo: step.photo, reading: null })
            }}
          >
            Type it instead
          </button>
          <ReceiptPhoto url={step.photo.url} />
        </>
      )}
    </div>
  )
}
