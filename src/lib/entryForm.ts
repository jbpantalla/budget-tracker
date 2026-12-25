import { formatDate, isValidDate } from './dates.ts'
import { countsTowardBalance } from './ledger.ts'
import { METHOD_LABELS, type Entry, type Method, type Settings } from './types.ts'

// Shared by the entry form and the Check screen.

export const METHODS = (Object.keys(METHOD_LABELS) as Method[]).map((value) => ({
  value,
  label: METHOD_LABELS[value],
}))

export function entryErrors(
  entry: { amountCentavos: number | null; date: string; needsCategory: boolean; category: string },
  today: string,
): Record<string, string | undefined> {
  const found: Record<string, string | undefined> = {}
  if (!entry.amountCentavos) found.amount = 'Enter an amount above zero, such as 185 or 1,250.50.'
  if (!isValidDate(entry.date)) found.date = 'Choose a date.'
  else if (entry.date > today) found.date = 'The date cannot be in the future.'
  if (entry.needsCategory && !entry.category) found.category = 'Choose a category.'
  return found
}

/** What to say after saving an entry, if anything. */
export function savedNotice(saved: Entry, settings: Settings): string | null {
  return countsTowardBalance(saved, settings)
    ? null
    : `Saved. This entry is dated before your starting balance (${formatDate(settings.startingBalanceDate)}), so it counts in that month's totals but does not change your balance.`
}
