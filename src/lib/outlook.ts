import { dateInMonth, formatDate, monthOf, monthsBetween, outlookEnd, todayInManila } from './dates.ts'
import type { Direction, Entry, EntryType, OneTimeItem, PlanMatch, RecurringItem } from './types.ts'

/** One planned payment or income on one date. */
export type Due =
  | { kind: 'recurring'; item: RecurringItem; dueDate: string }
  | { kind: 'one-time'; item: OneTimeItem; dueDate: string | null }

export interface OutlookMonth {
  /** YYYY-MM */
  month: string
  opening: number
  recurringIn: number
  recurringOut: number
  oneTimeIn: number
  oneTimeOut: number
  ending: number
}

export interface NotCounted {
  key: string
  description: string
  direction: Direction
  amountCentavos: number | null
  dueDate: string | null
  reason: string
  /** Set for a skipped month: the match to delete to undo it. */
  skipId?: string
}

export interface Outlook {
  end: string
  months: OutlookMonth[]
  lowest: { centavos: number; date: string }
  /** Due before today and neither settled nor skipped, oldest first. */
  overdue: Due[]
  /** Due from today to the end, soonest first. */
  upcoming: Due[]
  notCounted: NotCounted[]
  /** The balance at the end of today and of every day it changes. */
  days: BalanceDay[]
}

export interface BalanceDay {
  date: string
  change: number
  balance: number
}

interface Input {
  today: string
  months: number
  /** The balance now, less any reserved amount. */
  openingCentavos: number
  recurring: RecurringItem[]
  oneTime: OneTimeItem[]
  matches: PlanMatch[]
}

/** A recurring item is settled by month, so changing its day later is safe. */
export function findMatch(matches: PlanMatch[], due: Due): PlanMatch | undefined {
  return matches.find((match) =>
    due.kind === 'one-time'
      ? match.oneTimeItemId === due.item.id
      : match.recurringItemId === due.item.id &&
        match.dueDate !== null &&
        monthOf(match.dueDate) === monthOf(due.dueDate),
  )
}

export function outlook({ today, months, openingCentavos, recurring, oneTime, matches }: Input): Outlook {
  const end = outlookEnd(today, months)
  const overdue: Due[] = []
  const upcoming: Due[] = []
  const notCounted: NotCounted[] = []

  const leaveOut = (item: RecurringItem | OneTimeItem, dueDate: string | null, reason: string, skipId?: string) =>
    notCounted.push({
      key: `${item.id} ${dueDate} ${reason}`,
      description: item.description,
      direction: item.direction,
      amountCentavos: item.amountCentavos,
      dueDate,
      reason,
      skipId,
    })

  for (const item of recurring) {
    // Months from before the item was added were never tracked, so not overdue.
    const added = todayInManila(new Date(item.createdAt))
    const dates = monthsBetween(monthOf(added < today ? added : today), monthOf(end))
      .map((month) => dateInMonth(month, item.dayOfMonth))
      .filter(
        (date) =>
          (date >= today || date >= added) &&
          date <= end &&
          (!item.startDate || date >= item.startDate) &&
          (!item.endDate || date <= item.endDate),
      )
    const open = dates
      .map((dueDate) => ({ kind: 'recurring' as const, item, dueDate }))
      .filter((due) => !findMatch(matches, due))
    overdue.push(...open.filter((due) => due.dueDate < today))
    upcoming.push(...open.filter((due) => due.dueDate >= today))

    if (open.length > 0 && item.amountCentavos === null) leaveOut(item, null, 'No amount')
    if (open.length === 0 && !dates.some((date) => date >= today))
      leaveOut(item, null, 'Outside the period')
    for (const match of matches) {
      if (match.recurringItemId === item.id && match.dueDate && match.entryId === null)
        leaveOut(item, dateInMonth(monthOf(match.dueDate), item.dayOfMonth), 'Skipped', match.id)
    }
  }

  for (const item of oneTime) {
    const { dueDate } = item
    const due = { kind: 'one-time' as const, item, dueDate }
    if (findMatch(matches, due)) continue
    if (dueDate === null) {
      leaveOut(item, null, item.amountCentavos === null ? 'No date or amount' : 'No date')
      continue
    }
    if (dueDate > end) {
      leaveOut(item, dueDate, 'Outside the period')
      continue
    }
    if (dueDate < today) overdue.push(due)
    else upcoming.push(due)
    if (item.amountCentavos === null) leaveOut(item, dueDate, 'No amount')
  }

  overdue.sort(soonestFirst)
  upcoming.sort(soonestFirst)
  for (const { item, dueDate } of overdue) {
    if (item.direction === 'in' && item.amountCentavos !== null)
      leaveOut(item, dueDate, 'Overdue, not received yet')
  }

  // An overdue payment is still owed, so it counts today. Overdue income waits.
  const counted = [
    ...overdue.filter((due) => due.item.direction === 'out').map((due) => ({ due, date: today })),
    ...upcoming.map((due) => ({ due, date: due.dueDate! })),
  ]

  let running = openingCentavos
  const rows = monthsBetween(monthOf(today), monthOf(end)).map((month) => {
    const opening = running
    const sum = (kind: Due['kind'], direction: Direction) =>
      counted
        .filter(({ due, date }) => due.kind === kind && due.item.direction === direction && monthOf(date) === month)
        .reduce((total, { due }) => total + (due.item.amountCentavos ?? 0), 0)
    const recurringIn = sum('recurring', 'in')
    const recurringOut = sum('recurring', 'out')
    const oneTimeIn = sum('one-time', 'in')
    const oneTimeOut = sum('one-time', 'out')
    running += recurringIn - recurringOut + oneTimeIn - oneTimeOut
    return { month, opening, recurringIn, recurringOut, oneTimeIn, oneTimeOut, ending: running }
  })

  const days = balanceDays(openingCentavos, today, counted)
  // The first day the lowest balance is reached.
  const low = days.reduce((lowest, day) => (day.balance < lowest.balance ? day : lowest))
  return {
    end,
    months: rows,
    lowest: { centavos: low.balance, date: low.date },
    overdue,
    upcoming,
    notCounted,
    days,
  }
}

function balanceDays(opening: number, today: string, counted: { due: Due; date: string }[]): BalanceDay[] {
  const changes = new Map([[today, 0]])
  for (const { due, date } of counted) {
    const amount = due.item.amountCentavos ?? 0
    changes.set(date, (changes.get(date) ?? 0) + (due.item.direction === 'in' ? amount : -amount))
  }
  let running = opening
  return [...changes]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, change]) => {
      running += change
      return { date, change, balance: running }
    })
}

function soonestFirst(a: Due, b: Due): number {
  return a.dueDate!.localeCompare(b.dueDate!) || a.item.description.localeCompare(b.item.description)
}

export function entryTypeFor(direction: Direction): EntryType {
  return direction === 'in' ? 'received' : 'spent'
}

/** Entries that could settle an item: same type, not linked yet, closest date first. */
export function linkCandidates(
  entries: Entry[],
  matches: PlanMatch[],
  direction: Direction,
  near: string,
): Entry[] {
  const linked = new Set(matches.map((match) => match.entryId))
  const distance = (entry: Entry) => Math.abs(Date.parse(entry.date) - Date.parse(near))
  return entries
    .filter((entry) => entry.type === entryTypeFor(direction) && !linked.has(entry.id))
    .toSorted((a, b) => distance(a) - distance(b))
}

/** The outlook is at most 3 months long, so the year is clear without saying it. */
export const dayAndMonth = (date: string) => formatDate(date).slice(0, -5)

export function markLabel(direction: Direction): string {
  return direction === 'in' ? 'Mark as received' : 'Mark as paid'
}

/** The address of the screen that settles it. */
export function settlePath(due: Due): string {
  return due.kind === 'recurring'
    ? `/settle/recurring/${due.item.id}/${monthOf(due.dueDate)}`
    : `/settle/one-time/${due.item.id}`
}

const NEAR_DAYS = 15
const MAX_SUGGESTIONS = 3

/**
 * Unpaid items that a receipt may have paid: due around then, or without a
 * date, with the same amount or a word in common with the store. Best first.
 */
export function suggestPaid(
  { overdue, upcoming }: Pick<Outlook, 'overdue' | 'upcoming'>,
  { oneTime, matches }: { oneTime: OneTimeItem[]; matches: PlanMatch[] },
  receipt: { party: string; date: string; amountCentavos: number | null },
): Due[] {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []
  const store = new Set(words(receipt.party))
  const undated = oneTime
    .filter((item) => item.dueDate === null)
    .map((item): Due => ({ kind: 'one-time', item, dueDate: null }))
    .filter((due) => !findMatch(matches, due))
  const score = ({ item }: Due) =>
    Number(item.amountCentavos !== null && item.amountCentavos === receipt.amountCentavos) +
    Number(words(item.description).some((word) => store.has(word)))
  const isNear = ({ dueDate }: Due) =>
    dueDate === null ||
    Math.abs(Date.parse(dueDate) - Date.parse(receipt.date)) <= NEAR_DAYS * 86_400_000

  return [...overdue, ...upcoming, ...undated]
    .filter((due) => due.item.direction === 'out' && isNear(due) && score(due) > 0)
    .toSorted((a, b) => score(b) - score(a))
    .slice(0, MAX_SUGGESTIONS)
}

/** Says this entry settled the planned item. */
export function matchFor(due: Due, id: string, entryId: string): PlanMatch {
  return {
    id,
    recurringItemId: due.kind === 'recurring' ? due.item.id : null,
    oneTimeItemId: due.kind === 'one-time' ? due.item.id : null,
    dueDate: due.dueDate,
    entryId,
  }
}
