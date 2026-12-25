const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const manilaClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today's calendar date in Manila as YYYY-MM-DD, wherever the device is. */
export function todayInManila(now: Date = new Date()): string {
  const parts = manilaClock.formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function isValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const parsed = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text)
}

/** 2026-12-23 becomes 2026-12. */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

/** The date of a day in a month. Day 31 means the last day of shorter months. */
export function dateInMonth(month: string, day: number): string {
  const [year, number] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}

function addMonths(month: string, count: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7)
}

/** Every month from first to last, both included. */
export function monthsBetween(first: string, last: string): string[] {
  const months = []
  for (let month = first; month <= last; month = addMonths(month, 1)) months.push(month)
  return months
}

/** The last day of the outlook: this many months ahead, minus one day. */
export function outlookEnd(today: string, months: number): string {
  const sameDay = dateInMonth(addMonths(monthOf(today), months), Number(today.slice(8, 10)))
  return new Date(Date.parse(sameDay) - 86_400_000).toISOString().slice(0, 10)
}

export function monthName(month: string): string {
  return MONTHS[Number(month.slice(5, 7)) - 1]
}

export function formatMonth(month: string): string {
  return `${monthName(month)} ${month.slice(0, 4)}`
}

export function formatDate(date: string): string {
  return `${Number(date.slice(8, 10))} ${monthName(date).slice(0, 3)} ${date.slice(0, 4)}`
}
