/** Ten billion pesos. Keeps every sum far inside what a number holds exactly. */
export const MAX_CENTAVOS = 1_000_000_000_000

/** Reads a typed peso amount as whole centavos, or null if it is not one. */
export function parsePesos(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/^(?:php|[₱p])\s*/i, '')
    // Receipts print "no change" as -0.00.
    .replace(/^-(?=[0.,]*$)/, '')
  const match = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (!match) return null
  const [, whole, fraction] = match
  if (whole === '' && fraction === undefined) return null

  // Joining digits avoids decimal arithmetic, which can lose a centavo.
  const centavos = Number(whole.replaceAll(',', '') + (fraction ?? '').padEnd(2, '0'))
  return centavos <= MAX_CENTAVOS ? centavos : null
}

/** The same for receipt items, where a discount is below zero. */
export function parseSignedPesos(text: string): number | null {
  const cleaned = text.trim()
  // The minus can come before or after the peso sign.
  const unsigned = cleaned.replace(/^((?:php|[₱p])?\s*)-/i, '$1')
  const centavos = parsePesos(unsigned)
  return centavos && unsigned !== cleaned ? -centavos : centavos
}

function split(centavos: number): [pesos: number, rest: string] {
  const size = Math.abs(centavos)
  return [Math.floor(size / 100), String(size % 100).padStart(2, '0')]
}

export function formatPesos(centavos: number): string {
  const [pesos, rest] = split(centavos)
  return `${centavos < 0 ? '-' : ''}₱${pesos.toLocaleString('en-US')}.${rest}`
}

/** Plain digits, such as 1234.50, for form fields and CSV files. */
export function centavosToInput(centavos: number): string {
  const [pesos, rest] = split(centavos)
  return `${centavos < 0 ? '-' : ''}${pesos}.${rest}`
}
