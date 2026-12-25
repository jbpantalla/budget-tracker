import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router'
import { Layout } from './components/Layout.tsx'
import type { Api } from './data/api.ts'
import { DataProvider } from './data/DataProvider.tsx'
import { EntryScreen } from './screens/EntryScreen.tsx'
import { History } from './screens/History.tsx'
import { Home } from './screens/Home.tsx'
import { Monthly } from './screens/Monthly.tsx'
import { NotFound } from './screens/NotFound.tsx'
import { Outlook } from './screens/Outlook.tsx'
import { Plans } from './screens/Plans.tsx'
import { PlanScreen } from './screens/PlanScreen.tsx'
import { ScanScreen } from './screens/ScanScreen.tsx'
import { SettingsScreen } from './screens/SettingsScreen.tsx'
import { SettleScreen } from './screens/SettleScreen.tsx'
import { SignIn } from './screens/SignIn.tsx'

function App({ api }: { api: Api }) {
  // undefined means the saved sign-in has not been checked yet.
  const [userId, setUserId] = useState<string | null | undefined>(undefined)

  useEffect(() => api.onAuthChange(setUserId), [api])

  if (userId === undefined) {
    return (
      <main className="centered">
        <p role="status">Opening…</p>
      </main>
    )
  }
  if (userId === null) return <SignIn onSignIn={(email, password) => api.signIn(email, password)} />

  return (
    // The key drops every loaded record when the account changes.
    <DataProvider key={userId} api={api}>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="scan" element={<ScanScreen />} />
            <Route path="add/:type" element={<EntryScreen />} />
            <Route path="entry/:id" element={<EntryScreen />} />
            <Route path="history" element={<History />} />
            <Route path="monthly" element={<Monthly />} />
            <Route path="outlook" element={<Outlook />} />
            <Route path="plans" element={<Plans />} />
            <Route path="plans/:kind/:id" element={<PlanScreen />} />
            <Route path="settle/:kind/:id/:month?" element={<SettleScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </DataProvider>
  )
}

export default App
