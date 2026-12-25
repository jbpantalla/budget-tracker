import { formatDate, isValidDate } from './dates.ts'
import { formatPesos, parsePesos, parseSignedPesos } from './money.ts'

// Shared by the website and the read-receipt function on the server.

/** The database keeps at most this many lines for one receipt. */
export const MAX_ITEMS = 200
const MAX_TEXT = 200
/** Items may differ from the total by this much, for rounding. */
const TOTAL_TOLERANCE_CENTAVOS = 100

export interface ReceiptItem {
  name: string
  /** Null means it could not be read. Weighed goods can be 0.525. */
  quantity: number | null
  /** The line's total. Discounts are below zero. Null means not read. */
  amountCentavos: number | null
}

const FIELDS = ['store', 'date', 'total', 'category', 'items'] as const
export type ReceiptField = (typeof FIELDS)[number]

export interface ReceiptReading {
  /** Empty when it could not be read. The same goes for null below. */
  store: string
  date: string | null
  /** Two dates when the printed one can be read both ways and either is possible. */
  dateChoices: string[]
  totalCentavos: number | null
  category: string | null
  items: ReceiptItem[]
  /** Why each doubtful field should be checked. */
  doubtful: Partial<Record<ReceiptField, string>>
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : '')
const peso = (value: unknown) => (typeof value === 'string' ? parsePesos(value) : null)

function parseQuantity(value: string): number | null {
  return /^\d{1,7}(\.\d{1,3})?$/.test(value) && Number(value) > 0 ? Number(value) : null
}

/** Checks the AI's answer. Null means it is not an answer at all. */
export function readAnswer(raw: unknown, categories: string[], today: string): ReceiptReading | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const answer = raw as Record<string, unknown>
  const doubtful: ReceiptReading['doubtful'] = {}
  const named = Array.isArray(answer.doubtful) ? answer.doubtful : []
  for (const field of FIELDS) {
    if (named.includes(field)) doubtful[field] = 'Hard to read. Please check it.'
  }

  const store = text(answer.store)
  if (!store) doubtful.store = 'Could not be read.'

  const { date, choices, doubt } = readPrintedDate(text(answer.date_text), today)
  if (doubt) doubtful.date = doubt

  const lines = (Array.isArray(answer.items) ? answer.items : [])
    .map((line: Record<string, unknown> | null) => ({
      name: text(line?.name),
      quantity: parseQuantity(text(line?.quantity)),
      amountCentavos: parseSignedPesos(text(line?.amount)),
    }))
    .filter((line) => line.name || line.amountCentavos !== null)
    .filter((line) => !(line.amountCentavos === 0 && /\bdisc(ount)?s?\b/i.test(line.name)))
  if (lines.length > MAX_ITEMS)
    doubtful.items = `Only the first ${MAX_ITEMS} of ${lines.length} items are kept.`

  const totalCentavos = peso(answer.total) || null
  const reasons =
    totalCentavos === null
      ? ['Could not be read.']
      : totalDoubts(totalCentavos, lines, peso(answer.cash_tendered), peso(answer.change))
  if (reasons.length > 0) doubtful.total = reasons.join(' ')

  const category = text(answer.category)
  return {
    store,
    date,
    dateChoices: choices,
    totalCentavos,
    category: categories.includes(category) ? category : null,
    items: lines.slice(0, MAX_ITEMS),
    doubtful,
  }
}

/** Signs that the wrong number was taken as the total, whatever the AI says. */
function totalDoubts(
  total: number,
  items: ReceiptItem[],
  cashTendered: number | null,
  change: number | null,
): string[] {
  const sum = items.every((item) => item.amountCentavos !== null)
    ? items.reduce((subtotal, item) => subtotal + item.amountCentavos!, 0)
    : null
  const differs = (other: number) => Math.abs(other - total) > TOTAL_TOLERANCE_CENTAVOS
  const confirmed = items.length > 0 && sum !== null && !differs(sum)

  const reasons = []
  // Paying the exact amount is normal, so it only counts when something else is off.
  if (total === cashTendered && ((change ?? 0) > 0 || !confirmed))
    reasons.push('This is the same as the cash handed over.')
  // Cash of twice the total gives change equal to it, which the items can confirm.
  if (total === change && !(cashTendered === total + change && confirmed))
    reasons.push('This is the same as the change.')
  if (cashTendered !== null && change !== null && differs(cashTendered - change))
    reasons.push(`Cash minus change is ${formatPesos(cashTendered - change)}.`)
  if (items.length > 0 && sum !== null && differs(sum))
    reasons.push(`The items add up to ${formatPesos(sum)}.`)
  return reasons
}

const NUMERIC = /(?<!\d)(\d{4}|\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NAME = `(${MONTHS.join('|')})[a-z]*`
const DAY = String.raw`(\d{1,2})(?:st|nd|rd|th)?`
const dayFirst = (year: string) =>
  new RegExp(String.raw`(?<!\d)${DAY}[\s\-/.,]*${NAME}[\s\-/.,']*(${year})(?!\d)`, 'i')
const monthFirst = (year: string) =>
  new RegExp(String.raw`${NAME}[\s\-/.]*${DAY}[\s\-/.,']+(${year})(?!\d)`, 'i')
const LONG_YEAR = String.raw`\d{4}`
const SHORT_YEAR = String.raw`\d{2}`

function toDate(year: string, month: string | number, day: string): string {
  const fullYear = year.length === 2 ? `20${year}` : year
  return `${fullYear}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** Every calendar date the printed text can mean. */
function possibleDates(printed: string): string[] {
  const named = (match: RegExpExecArray | null, day: number, month: number) =>
    match && toDate(match[3], MONTHS.indexOf(match[month].toLowerCase()) + 1, match[day])
  // A full year is looked for first, so a time beside the date is not taken for one.
  const byName =
    named(monthFirst(LONG_YEAR).exec(printed), 2, 1) ??
    named(dayFirst(LONG_YEAR).exec(printed), 1, 2) ??
    named(dayFirst(SHORT_YEAR).exec(printed), 1, 2) ??
    named(monthFirst(SHORT_YEAR).exec(printed), 2, 1)
  if (byName) return [byName].filter(isValidDate)

  const match = NUMERIC.exec(printed)
  if (!match) return []
  const [, a, b, c] = match
  if (a.length === 4) return [toDate(a, b, c)].filter(isValidDate)
  return [...new Set([toDate(c, a, b), toDate(c, b, a)])].filter(isValidDate)
}

/** Works out the date from the text as printed, and never picks between two possible ones. */
export function readPrintedDate(
  printed: string,
  today: string,
): { date: string | null; choices: string[]; doubt?: string } {
  const readings = possibleDates(printed)
  if (readings.length === 0) return { date: null, choices: [], doubt: 'Could not be read.' }

  if (readings.length === 1) {
    const [date] = readings
    const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`
    if (date > today) return { date, choices: [], doubt: 'This date is in the future.' }
    if (date < yearAgo) return { date, choices: [], doubt: 'This date is more than a year ago.' }
    return { date, choices: [] }
  }

  const possible = readings.filter((date) => date <= today)
  const either = readings.map(formatDate).join(' or ')
  if (possible.length === 1)
    return {
      date: possible[0],
      choices: [],
      doubt: `Printed as ${printed}, which can mean ${either}. Only one is not in the future.`,
    }
  if (possible.length === 0)
    return { date: null, choices: [], doubt: `Printed as ${printed}, which is in the future.` }
  return {
    date: null,
    choices: possible,
    doubt: `Printed as ${printed}, which can mean ${either}. Choose the right one.`,
  }
}

/** One line of items as typed. */
export interface ItemRow {
  name: string
  quantity: string
  amount: string
}

/** The typed lines without blank ones, or null if a number is not valid. */
export function parseItemRows(rows: ItemRow[]): ReceiptItem[] | null {
  const items: ReceiptItem[] = []
  for (const row of rows) {
    const name = row.name.trim()
    const amount = row.amount.trim()
    if (!name && !amount) continue
    const quantity = parseQuantity(row.quantity.trim())
    const amountCentavos = parseSignedPesos(amount)
    if ((row.quantity.trim() && quantity === null) || (amount && amountCentavos === null)) return null
    items.push({ name: name || 'Unnamed item', quantity, amountCentavos })
  }
  return items.slice(0, MAX_ITEMS)
}
