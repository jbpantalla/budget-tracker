import { monthOf } from './dates.ts'
import type { Entry, EntryType, Settings } from './types.ts'

export interface Totals {
  received: number
  spent: number
  net: number
}

export interface CategoryTotal {
  category: string
  centavos: number
}

/** Entries before the starting balance date are already part of that balance. */
export function countsTowardBalance(
  entry: Pick<Entry, 'date'>,
  settings: Pick<Settings, 'startingBalanceDate'>,
): boolean {
  return entry.date >= settings.startingBalanceDate
}

function totals(entries: Entry[]): Totals {
  let received = 0
  let spent = 0
  for (const entry of entries) {
    if (entry.type === 'received') received += entry.amountCentavos
    else spent += entry.amountCentavos
  }
  return { received, spent, net: received - spent }
}

export function balance(
  settings: Pick<Settings, 'startingBalanceCentavos' | 'startingBalanceDate'>,
  entries: Entry[],
): number {
  const counted = entries.filter((entry) => countsTowardBalance(entry, settings))
  return settings.startingBalanceCentavos + totals(counted).net
}

export function monthTotals(entries: Entry[], month: string): Totals {
  return totals(entries.filter((entry) => monthOf(entry.date) === month))
}

/** Every category with spending in the month, biggest first. */
export function spentByCategory(entries: Entry[], month: string): CategoryTotal[] {
  const sums = new Map<string, number>()
  for (const entry of entries) {
    if (entry.type !== 'spent' || monthOf(entry.date) !== month) continue
    const category = entry.category ?? 'No category'
    sums.set(category, (sums.get(category) ?? 0) + entry.amountCentavos)
  }
  return [...sums]
    .map(([category, centavos]) => ({ category, centavos }))
    .sort((a, b) => b.centavos - a.centavos || a.category.localeCompare(b.category))
}

const TOP_CATEGORIES = 4

export function splitTopCategories(rows: CategoryTotal[], count = TOP_CATEGORIES) {
  // A row that stands for a single category would only hide its name.
  const cut = rows.length <= count + 1 ? rows.length : count
  const rest = rows.slice(cut)
  return {
    top: rows.slice(0, cut),
    rest,
    restCentavos: rest.reduce((sum, row) => sum + row.centavos, 0),
  }
}

/** Months of one year in order. The current year stops at the current month. */
export function yearOverview(entries: Entry[], year: number, today: string) {
  const lastMonth = year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) : 12
  const months = Array.from({ length: lastMonth }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    return { month, ...monthTotals(entries, month) }
  })
  return { months, total: totals(entries.filter((entry) => Number(entry.date.slice(0, 4)) === year)) }
}

export function yearsWithEntries(entries: Entry[], today: string): number[] {
  const current = Number(today.slice(0, 4))
  const first = entries.reduce((min, entry) => Math.min(min, Number(entry.date.slice(0, 4))), current)
  return Array.from({ length: current - first + 1 }, (_, i) => current - i)
}

/** An empty string means that filter is off. */
export interface EntryFilter {
  search: string
  month: string
  category: string
  type: EntryType | ''
}

export function filterEntries(entries: Entry[], filter: EntryFilter): Entry[] {
  const search = filter.search.trim().toLowerCase()
  return entries.filter(
    (entry) =>
      (!filter.month || monthOf(entry.date) === filter.month) &&
      (!filter.category || entry.category === filter.category) &&
      (!filter.type || entry.type === filter.type) &&
      (!search ||
        [entry.party, entry.note, entry.category ?? ''].some((text) =>
          text.toLowerCase().includes(search),
        )),
  )
}

export function sortNewestFirst(entries: Entry[]): Entry[] {
  return entries.toSorted(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  )
}

const plainName = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

/** An entry with the same store, date and total. Spacing, capitals and punctuation do not matter. */
export function findDuplicate(
  entries: Entry[],
  scanned: { party: string; date: string; amountCentavos: number | null },
): Entry | undefined {
  const store = plainName(scanned.party)
  if (!store) return undefined
  return entries.find(
    (entry) =>
      entry.type === 'spent' &&
      entry.date === scanned.date &&
      entry.amountCentavos === scanned.amountCentavos &&
      plainName(entry.party) === store,
  )
}
