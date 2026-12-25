import { centavosToInput } from './money.ts'
import { METHOD_LABELS, type Entry } from './types.ts'

const HEADINGS = ['Date', 'Type', 'Amount (PHP)', 'Store or source', 'Category', 'Method', 'Note']

/**
 * Excel runs text that starts with one of these as a formula, sometimes even
 * after leading spaces. A leading apostrophe makes it plain text.
 */
function disarm(text: string): string {
  return /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(text) ? `'${text}` : text
}

function field(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function entriesToCsv(entries: Entry[]): string {
  const rows = entries.map((entry) => [
    entry.date,
    entry.type === 'spent' ? 'Spent' : 'Received',
    centavosToInput(entry.amountCentavos),
    disarm(entry.party),
    disarm(entry.category ?? ''),
    METHOD_LABELS[entry.method],
    disarm(entry.note),
  ])
  // The first character tells Excel the file is UTF-8, so ñ and ₱ survive.
  return '\uFEFF' + [HEADINGS, ...rows].map((row) => row.map(field).join(',') + '\r\n').join('')
}
