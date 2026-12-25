import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { todayInManila } from '../lib/dates.ts'
import { sortNewestFirst } from '../lib/ledger.ts'
import type { Entry, Plans, Settings } from '../lib/types.ts'
import { FirstRun } from '../screens/FirstRun.tsx'
import type { Api } from './api.ts'
import { DataContext } from './data.ts'

type Loaded = { settings: Settings | null; entries: Entry[]; plans: Plans }

/** Loads the signed-in account's records, then shows the screens inside it. */
export function DataProvider({ api, children }: { api: Api; children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // Counts saves, so a slow refresh cannot put back what a save just changed.
  const saves = useRef(0)

  const load = useCallback(() => {
    const savesBefore = saves.current
    Promise.all([api.getSettings(), api.listEntries(), api.listPlans()]).then(
      ([settings, entries, plans]) => {
        if (saves.current === savesBefore)
          setLoaded({ settings, entries: sortNewestFirst(entries), plans })
        setFailed(false)
      },
      () => setFailed(true),
    )
  }, [api])

  useEffect(() => {
    load()
    // Coming back to the page picks up entries added on another device.
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  if (!loaded) {
    return (
      <main className="centered">
        {failed ? (
          <div role="alert" className="stack">
            <h1>Could not load your records</h1>
            <p>Your saved entries are safe. Check your internet connection and try again.</p>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setFailed(false)
                load()
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <p role="status">Loading your records…</p>
        )}
      </main>
    )
  }

  function changeSettings(settings: Settings) {
    saves.current += 1
    setLoaded((now) => now && { ...now, settings })
  }

  function changeEntries(change: (entries: Entry[]) => Entry[]) {
    saves.current += 1
    setLoaded((now) => now && { ...now, entries: sortNewestFirst(change(now.entries)) })
  }

  function changePlans(change: (plans: Plans) => Plans) {
    saves.current += 1
    setLoaded((now) => now && { ...now, plans: change(now.plans) })
  }

  const { settings, entries, plans } = loaded
  if (!settings) {
    return (
      <FirstRun
        onSave={async (first) => changeSettings(await api.createSettings(first))}
        onSignOut={() => api.signOut()}
      />
    )
  }

  const keepSaved = (saved: Entry) => {
    changeEntries((all) => [...all.filter((entry) => entry.id !== saved.id), saved])
    return saved
  }
  const keep = <T extends { id: string }>(all: T[], saved: T) =>
    all.some((item) => item.id === saved.id)
      ? all.map((item) => (item.id === saved.id ? saved : item))
      : [...all, saved]
  const keepRecurring = (saved: Plans['recurring'][number]) => {
    changePlans((now) => ({ ...now, recurring: keep(now.recurring, saved) }))
    return saved
  }
  const keepOneTime = (saved: Plans['oneTime'][number]) => {
    changePlans((now) => ({ ...now, oneTime: keep(now.oneTime, saved) }))
    return saved
  }
  const keepMatch = (saved: Plans['matches'][number]) =>
    changePlans((now) => ({ ...now, matches: keep(now.matches, saved) }))

  return (
    <DataContext
      value={{
        settings,
        entries,
        plans,
        today: todayInManila(),
        notice: notice ?? (failed ? 'Could not refresh. You may be seeing older records.' : null),
        setNotice(next) {
          setNotice(next)
          if (next === null) setFailed(false)
        },
        addEntry: async (entry) => keepSaved(await api.addEntry(entry)),
        updateEntry: async (entry) => keepSaved(await api.updateEntry(entry)),
        async deleteEntry(id) {
          await api.deleteEntry(id)
          changeEntries((all) => all.filter((entry) => entry.id !== id))
          changePlans((now) => ({
            ...now,
            matches: now.matches.filter((match) => match.entryId !== id),
          }))
        },
        addRecurring: async (item) => keepRecurring(await api.addRecurring(item)),
        updateRecurring: async (item) => keepRecurring(await api.updateRecurring(item)),
        async deleteRecurring(id) {
          await api.deleteRecurring(id)
          changePlans((now) => ({
            ...now,
            recurring: now.recurring.filter((item) => item.id !== id),
            matches: now.matches.filter((match) => match.recurringItemId !== id),
          }))
        },
        addOneTime: async (item) => keepOneTime(await api.addOneTime(item)),
        updateOneTime: async (item) => keepOneTime(await api.updateOneTime(item)),
        async deleteOneTime(id) {
          await api.deleteOneTime(id)
          changePlans((now) => ({
            ...now,
            oneTime: now.oneTime.filter((item) => item.id !== id),
            matches: now.matches.filter((match) => match.oneTimeItemId !== id),
          }))
        },
        async addMatch(match) {
          await api.addMatch(match)
          keepMatch(match)
        },
        async addMatchedEntry(entry, match) {
          const saved = await api.addMatchedEntry(entry, match)
          keepMatch(match)
          return keepSaved(saved)
        },
        async deleteMatch(id) {
          await api.deleteMatch(id)
          changePlans((now) => ({
            ...now,
            matches: now.matches.filter((match) => match.id !== id),
          }))
        },
        updateSettings: async (next) => changeSettings(await api.updateSettings(next)),
        async refreshEntries() {
          const fresh = sortNewestFirst(await api.listEntries())
          changeEntries(() => fresh)
          return fresh
        },
        readReceipt: (photo) => api.readReceipt(photo),
        async saveScan(scan) {
          const saved = await api.saveScan(scan)
          if (scan.match) keepMatch(scan.match)
          return keepSaved(saved)
        },
        async discardScan(entryId) {
          const result = await api.discardScan(entryId)
          if (result.wasSaved) load()
          return result
        },
        getReceipt: (entry) => api.getReceipt(entry),
        signOut: () => api.signOut(),
      }}
    >
      {children}
    </DataContext>
  )
}
