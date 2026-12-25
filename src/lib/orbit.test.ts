import { describe, expect, test } from 'vitest'
import { splitTopCategories } from './ledger.ts'
import {
  amountFontSize,
  bandEdges,
  BALANCE_HALF_WIDTH,
  categoryColor,
  CENTRE,
  homePlanets,
  MAX_PLANET,
  MIN_PLANET,
  monthDisc,
  WARNING,
} from './orbit.ts'

const spending = (...amounts: number[]) =>
  amounts.map((centavos, i) => ({ category: `Category ${i}`, centavos }))
/** What Home draws: the top 3, then everything else. */
const drawn = (...amounts: number[]) => {
  const { top, restCentavos } = splitTopCategories(spending(...amounts), 3)
  return homePlanets(top, restCentavos)
}

describe('planets on Home', () => {
  test('nothing spent draws none', () => {
    expect(drawn()).toEqual([])
  })

  test('one category draws one full-size planet', () => {
    expect(drawn(18500).map((p) => p.r)).toEqual([MAX_PLANET])
  })

  test('the area, not the width, follows the amount', () => {
    const [big, small] = drawn(400000, 100000)
    expect(big.r ** 2 / small.r ** 2).toBeCloseTo(4)
  })

  test('one huge payment leaves the small ones visible', () => {
    const sizes = drawn(1_000_000_000_000, 100, 100, 1).map((p) => p.r)
    expect(sizes).toEqual([MAX_PLANET, MIN_PLANET, MIN_PLANET, MIN_PLANET])
  })

  test('more than 8 categories draw the top 3 and everything else', () => {
    const planets = drawn(900, 800, 700, 600, 500, 400, 300, 200, 100, 50)
    expect(planets.map((p) => p.category)).toEqual([
      'Category 0',
      'Category 1',
      'Category 2',
      'Everything else',
    ])
    // Everything else adds up to more than the top category, so it is the biggest.
    expect(planets[3].r).toBe(MAX_PLANET)
    expect(planets[0].r).toBeLessThan(MAX_PLANET)
  })

  test('even at full size, none covers the balance or another planet', () => {
    const planets = drawn(100, 100, 100, 100)
    expect(planets.map((p) => p.r)).toEqual(Array(4).fill(MAX_PLANET))
    for (const [i, a] of planets.entries()) {
      const dx = Math.max(Math.abs(a.x - CENTRE) - BALANCE_HALF_WIDTH, 0)
      const dy = Math.max(Math.abs(a.y - CENTRE) - 42, 0)
      expect(Math.hypot(dx, dy)).toBeGreaterThan(a.r)
      for (const b of planets.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r)
    }
  })
})

describe('bands of a month', () => {
  test('equal halves split the disc across the middle', () => {
    const [first, second] = bandEdges([100, 100])
    expect(first).toBeCloseTo(0.5)
    expect(second).toBe(1)
  })

  test('each band has its share of the area', () => {
    const amounts = [50, 25, 15, 7, 3]
    const edges = [0, ...bandEdges(amounts)]
    // Adds up thin slices of a circle one unit wide.
    const area = (from: number, to: number) => {
      const slices = 20_000
      const step = (to - from) / slices
      let sum = 0
      for (let i = 0; i < slices; i++) {
        const y = from + (i + 0.5) * step
        sum += 2 * Math.sqrt(y * (1 - y)) * step
      }
      return sum / (Math.PI / 4)
    }
    amounts.forEach((amount, i) => expect(area(edges[i], edges[i + 1])).toBeCloseTo(amount / 100, 4))
  })

  test('one category fills the disc, and none has no bands', () => {
    expect(bandEdges([500])).toEqual([1])
    expect(bandEdges([])).toEqual([])
  })
})

describe('the disc and ring of a month', () => {
  test('overspent: the disc is clearly larger than the ring', () => {
    const november = monthDisc(800000, 915000, 1100000)
    expect(november.disc - november.ring).toBeGreaterThanOrEqual(5)
    // One centavo too much must still be visible, even in the biggest month.
    const barely = monthDisc(1100000, 1100001, 1100001)
    expect(barely.disc - barely.ring).toBeGreaterThanOrEqual(5)
    expect(barely.disc).toBeLessThanOrEqual(25)
  })

  test('not overspent: the disc stays inside the ring', () => {
    for (const spent of [100, 572000, 799999, 800000]) {
      const { disc, ring } = monthDisc(800000, spent, 1100000)
      expect(disc).toBeLessThan(ring)
      expect(disc).toBeGreaterThan(0)
    }
  })

  test('nothing received has no ring, and nothing spent has no disc', () => {
    expect(monthDisc(0, 5000, 5000)).toEqual({ disc: 25, ring: 0 })
    expect(monthDisc(5000, 0, 5000)).toEqual({ disc: 0, ring: 25 })
    expect(monthDisc(0, 0, 0)).toEqual({ disc: 0, ring: 0 })
  })
})

test('a category you add keeps one colour, whatever its capitals', () => {
  expect(categoryColor('Pets')).toBe(categoryColor('pets'))
  expect(categoryColor('Food')).toBe('#FF8F66')
  for (const name of ['Pets', 'Travel', 'Gifts', 'Load', 'Church', 'Rent']) {
    expect(categoryColor(name)).toMatch(/^#[0-9A-F]{6}$/)
    expect(categoryColor(name)).not.toBe(WARNING)
  }
})

test('a longer balance gets smaller text', () => {
  expect(amountFontSize('₱0.00')).toBe(45)
  expect(amountFontSize('-₱482,650.00')).toBeLessThan(amountFontSize('₱9,815.00'))
})
