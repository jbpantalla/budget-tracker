import { createContext, useContext } from 'react'
import type { Entry, EntryInput, PlanMatch, Plans, Settings } from '../lib/types.ts'
import type { Api } from './api.ts'

export interface Data {
  settings: Settings
  /** Newest first. */
  entries: Entry[]
  plans: Plans
  /** Today in Manila, YYYY-MM-DD. */
  today: string
  /** A short message shown at the top until dismissed. */
  notice: string | null
  setNotice(notice: string | null): void
  addEntry(entry: EntryInput): Promise<Entry>
  updateEntry(entry: EntryInput): Promise<Entry>
  deleteEntry(id: string): Promise<void>
  addRecurring: Api['addRecurring']
  updateRecurring: Api['updateRecurring']
  deleteRecurring: Api['deleteRecurring']
  addOneTime: Api['addOneTime']
  updateOneTime: Api['updateOneTime']
  deleteOneTime: Api['deleteOneTime']
  addMatch(match: PlanMatch): Promise<void>
  addMatchedEntry: Api['addMatchedEntry']
  deleteMatch(id: string): Promise<void>
  updateSettings(settings: Settings): Promise<void>
  /** Fetches every entry again, so an export is never out of date. */
  refreshEntries(): Promise<Entry[]>
  readReceipt: Api['readReceipt']
  saveScan: Api['saveScan']
  discardScan: Api['discardScan']
  getReceipt: Api['getReceipt']
  signOut: Api['signOut']
}

export const DataContext = createContext<Data | null>(null)

export function useData(): Data {
  const data = useContext(DataContext)
  if (!data) throw new Error('useData needs a DataProvider above it')
  return data
}
