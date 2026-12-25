import type {
  Entry,
  EntryInput,
  OneTimeItem,
  OneTimeItemInput,
  PlanMatch,
  Plans,
  RecurringItem,
  RecurringItemInput,
  Settings,
} from '../lib/types.ts'
import type { ReceiptItem, ReceiptReading } from '../lib/receipt.ts'

/** Everything saved when the owner taps Save on the Check screen. */
export interface Scan {
  entry: EntryInput
  items: ReceiptItem[]
  /** A JPEG. */
  photo: Blob
  /** Set when it pays a planned item. Its entry id is this entry's. */
  match: PlanMatch | null
}

/** Everything the screens need from the outside world. Tests use a fake one. */
export interface Api {
  /** Reports the signed-in account's id, or null, now and on every change. */
  onAuthChange(listener: (userId: string | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Null until the owner has entered a starting balance. */
  getSettings(): Promise<Settings | null>
  createSettings(settings: Settings): Promise<Settings>
  updateSettings(settings: Settings): Promise<Settings>
  listEntries(): Promise<Entry[]>
  /** Safe to repeat with the same id: a retry never adds a second entry. */
  addEntry(entry: EntryInput): Promise<Entry>
  updateEntry(entry: EntryInput): Promise<Entry>
  /** Also removes its photo, its items and the link to the planned item it settled. */
  deleteEntry(id: string): Promise<void>
  listPlans(): Promise<Plans>
  addRecurring(item: RecurringItemInput): Promise<RecurringItem>
  updateRecurring(item: RecurringItemInput): Promise<RecurringItem>
  deleteRecurring(id: string): Promise<void>
  addOneTime(item: OneTimeItemInput): Promise<OneTimeItem>
  updateOneTime(item: OneTimeItemInput): Promise<OneTimeItem>
  deleteOneTime(id: string): Promise<void>
  /** Links an existing entry, or skips a month when there is no entry. */
  addMatch(match: PlanMatch): Promise<void>
  /** Saves a new entry and its link together, or neither. Safe to repeat. */
  addMatchedEntry(entry: EntryInput, match: PlanMatch): Promise<Entry>
  deleteMatch(id: string): Promise<void>
  /** Reads a receipt photo. Stores nothing. */
  readReceipt(photo: Blob): Promise<ReceiptReading>
  /** Saves the photo, then the entry, items and link together. Safe to repeat. */
  saveScan(scan: Scan): Promise<Entry>
  /**
   * Cleans up after a failed save that the owner gave up on. Deletes the photo,
   * unless the entry was saved after all and only the reply was lost. Says which.
   */
  discardScan(entryId: string): Promise<{ wasSaved: boolean }>
  /** The photo link works for a minute. It is null when the photo is gone. */
  getReceipt(entry: Entry): Promise<{ items: ReceiptItem[]; photoUrl: string | null }>
}

/** An error whose message is written for the owner to read. */
export class FriendlyError extends Error {}

export function describeError(error: unknown, fallback: string): string {
  return error instanceof FriendlyError
    ? error.message
    : `${fallback} Check your internet connection and try again.`
}
