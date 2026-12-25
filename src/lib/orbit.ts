import type { CategoryTotal } from './ledger.ts'

// The shapes of the Orbit look. orbit-design/README.md explains the ideas.

export const GREY = '#C9C9C9'
/** Overdue, below zero and errors. Always shown with words. Same as --danger in index.css. */
export const WARNING = '#FF4D4D'

const COLORS: Record<string, string> = {
  food: '#FF8F66',
  groceries: '#FFC965',
  transport: '#78B9FF',
  school: '#E2C2FF',
  bills: '#FF9CC0',
  health: '#8EE3C2',
  shopping: '#C7E86B',
  other: GREY,
  'no category': GREY,
}
const ADDED_COLORS = [
  '#5FD3E8',
  '#F09CF2',
  '#A99BFF',
  '#DDA574',
  '#86D98A',
  '#F3EA9A',
  '#8FA6E8',
  '#D6AFAF',
]

/** Categories the owner adds get a colour from their name, so it never changes. */
export function categoryColor(category: string): string {
  const name = category.toLowerCase()
  if (Object.hasOwn(COLORS, name)) return COLORS[name]
  let hash = 0
  for (const letter of name) hash = (hash * 31 + letter.codePointAt(0)!) % 1_000_003
  return ADDED_COLORS[hash % ADDED_COLORS.length]
}

/** A radius whose area follows the amount, but never too small to see. */
export function radius(amount: number, largest: number, min: number, max: number): number {
  return Math.max(min, max * Math.sqrt(amount / largest))
}

export function pointAt(centre: number, distance: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180
  return { x: centre + distance * Math.cos(angle), y: centre + distance * Math.sin(angle) }
}

/** Home is drawn on a square of 390 by 390. */
export const HOME_SIZE = 390
export const CENTRE = HOME_SIZE / 2
export const MIN_PLANET = 9
export const MAX_PLANET = 30
export const BALANCE_HALF_WIDTH = 90
/** Fixed places, so planets of any size miss each other and the balance. */
export const ORBITS = [
  { distance: 112, degrees: -48 },
  { distance: 132, degrees: 198 },
  { distance: 150, degrees: 72 },
  { distance: 164, degrees: 136 },
]

export interface Planet {
  category: string
  color: string
  distance: number
  degrees: number
  x: number
  y: number
  r: number
}

export function homePlanets(top: CategoryTotal[], restCentavos: number): Planet[] {
  const shown = top.map((row) => ({ ...row, color: categoryColor(row.category) }))
  if (restCentavos > 0)
    shown.push({ category: 'Everything else', centavos: restCentavos, color: GREY })
  const largest = Math.max(...shown.map((row) => row.centavos))
  return shown.map(({ category, centavos, color }, i) => ({
    category,
    color,
    ...ORBITS[i],
    ...pointAt(CENTRE, ORBITS[i].distance, ORBITS[i].degrees),
    r: radius(centavos, largest, MIN_PLANET, MAX_PLANET),
  }))
}

/** Text size that keeps an amount inside the circle on Home. */
export function amountFontSize(text: string): number {
  // A Saira digit is a little over half as wide as it is tall.
  return Math.min(45, (BALANCE_HALF_WIDTH * 2) / (text.length * 0.55))
}

/**
 * Where to cut a disc into level bands, so that each band's area is its share.
 * Each number is the lower edge of a band, from 0 at the top to 1 at the bottom.
 */
export function bandEdges(amounts: number[]): number[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0)
  let above = 0
  return amounts.map((amount) => {
    above += amount
    return above === total ? 1 : depthForArea(above / total)
  })
}

/** The part of a disc's area above a level line has no formula to reverse, so this halves its way there. */
function depthForArea(share: number): number {
  let low = 0
  let high = 1
  for (let i = 0; i < 40; i++) {
    const depth = (low + high) / 2
    const toCentre = 1 - 2 * depth
    const area = (Math.acos(toCentre) - toCentre * Math.sqrt(1 - toCentre ** 2)) / Math.PI
    if (area < share) low = depth
    else high = depth
  }
  return (low + high) / 2
}

export const MONTH_RADIUS = 25
const MIN_MONTH = 5
/** Room to see the ring apart from the edge of the disc, inside or outside it. */
const RING_GAP = 3
const OVERSPENT_GAP = 5

/** Radii for one month: a disc for spent and a ring for received. Zero means not drawn. */
export function monthDisc(received: number, spent: number, largest: number) {
  const size = (amount: number) =>
    amount === 0 ? 0 : radius(amount, largest, MIN_MONTH, MONTH_RADIUS)
  let disc = size(spent)
  let ring = size(received)
  if (disc === 0 || ring === 0) return { disc, ring }
  if (spent > received) {
    disc = Math.min(MONTH_RADIUS, Math.max(disc, ring + OVERSPENT_GAP))
    ring = Math.min(ring, disc - OVERSPENT_GAP)
  } else disc = Math.min(disc, ring - RING_GAP)
  return { disc, ring }
}
