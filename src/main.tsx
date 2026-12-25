import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import '@fontsource/saira/300.css'
import '@fontsource/saira/500.css'
import '@fontsource/saira/600.css'
import './index.css'
import App from './App.tsx'
import { createSupabaseApi } from './data/supabaseApi.ts'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const app =
  url && publishableKey ? (
    <App
      api={createSupabaseApi(
        createClient(url, publishableKey, { auth: { detectSessionInUrl: false } }),
      )}
    />
  ) : (
    <main className="centered">
      <div className="stack">
        <h1>Budget Tracker is not connected yet</h1>
        <p>
          Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, as listed in .env.example, then
          start the site again.
        </p>
      </div>
    </main>
  )

if (import.meta.env.MODE === 'android') void import('./lib/phone.ts').then((phone) => phone.startPhone())

createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>)
