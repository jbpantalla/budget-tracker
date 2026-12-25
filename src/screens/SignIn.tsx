import { useState, type FormEvent } from 'react'
import { Field } from '../components/Field.tsx'
import { describeError } from '../data/api.ts'

export function SignIn({ onSignIn }: { onSignIn(email: string, password: string): Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await onSignIn(email.trim(), password)
    } catch (problem) {
      setError(describeError(problem, 'Could not sign in.'))
    }
    setBusy(false)
  }

  return (
    <main className="centered">
      <form onSubmit={submit} noValidate className="card stack">
        <h1>Budget Tracker</h1>
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
