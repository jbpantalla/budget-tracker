import { describe, expect, test } from 'vitest'
import {
  balance,
  filterEntries,
  findDuplicate,
  monthTotals,
  sortNewestFirst,
  spentByCategory,
  splitTopCategories,
  yearOverview,
  yearsWithEntries,
} from './ledger.ts'
import type { Entry } from './types.ts'

let count = 0
function entry(fields: Partial<Entry>): Entry {
  count += 1
  const type = fields.type ?? 'spent'
  return {
    id: `id-${count}`,
    type,
    amountCentavos: 10000,
    date: '2026-12-10',
    party: '',
    category: type === 'spent' ? 'Food' : null,
    method: 'cash',
    note: '',
    photoPath: null,
    createdAt: '2026-12-10T00:00:00Z',
    ...fields,
  }
}

const start = { startingBalanceCentavos: 1000000, startingBalanceDate: '2026-12-10' }

describe('balance', () => {
  test('is the starting balance when there are no entries', () => {
    expect(balance(start, [])).toBe(1000000)
  })

  test('adds received and subtracts spent, whatever the method', () => {
    const entries = [
      entry({ type: 'received', amountCentavos: 800000, method: 'gcash' }),
      entry({ amountCentavos: 210050, method: 'cash' }),
      entry({ amountCentavos: 126025, method: 'card' }),
    ]
    expect(balance(start, entries)).toBe(1463925)
  })

  test.each([
    ['the day before', '2026-12-09', 1000000],
    ['on', '2026-12-10', 990000],
    ['the day after', '2026-12-11', 990000],
  ])('with an entry %s the starting date', (_when, date, expected) => {
    expect(balance(start, [entry({ date })])).toBe(expected)
  })

  test('ignores money received before the starting date too', () => {
    expect(balance(start, [entry({ type: 'received', date: '2026-11-30' })])).toBe(1000000)
  })

  test('follows an edit to an amount, type or date', () => {
    const original = entry({ amountCentavos: 50000 })
    expect(balance(start, [original])).toBe(950000)
    expect(balance(start, [{ ...original, amountCentavos: 20000 }])).toBe(980000)
    expect(balance(start, [{ ...original, type: 'received', category: null }])).toBe(1050000)
    expect(balance(start, [{ ...original, date: '2026-12-01' }])).toBe(1000000)
  })

  test('returns to where it was after a delete', () => {
    const kept = entry({ amountCentavos: 30000 })
    const removed = entry({ amountCentavos: 50000 })
    expect(balance(start, [kept, removed])).toBe(920000)
    expect(balance(start, [kept, removed].filter((e) => e.id !== removed.id))).toBe(970000)
  })

  test('can go below zero', () => {
    expect(balance(start, [entry({ amountCentavos: 1500000 })])).toBe(-500000)
  })
})

describe('monthTotals', () => {
  test('counts only the chosen month, including entries before the starting date', () => {
    const entries = [
      entry({ date: '2026-11-30', amountCentavos: 999 }),
      entry({ date: '2026-12-01', amountCentavos: 100 }),
      entry({ date: '2026-12-31', amountCentavos: 200 }),
      entry({ date: '2026-12-02', type: 'received', amountCentavos: 1000 }),
      entry({ date: '2027-01-01', amountCentavos: 999 }),
    ]
    expect(monthTotals(entries, '2026-12')).toEqual({ received: 1000, spent: 300, net: 700 })
  })

  test('is all zeros for a month with no entries', () => {
    expect(monthTotals([entry({})], '2026-08')).toEqual({ received: 0, spent: 0, net: 0 })
  })
})

describe('spent by category', () => {
  const names = ['Food', 'Transport', 'School', 'Bills', 'Health', 'Shopping', 'Other']
  const entries = [
    ...names.map((category, i) => entry({ category, amountCentavos: 70001 - i * 10000 })),
    entry({ category: 'Food', amountCentavos: 5 }),
    entry({ type: 'received', amountCentavos: 900000 }),
    entry({ category: 'Bills', date: '2026-11-10' }),
  ]

  test('lists the biggest first and leaves out received money and other months', () => {
    const rows = spentByCategory(entries, '2026-12')
    expect(rows.map((r) => r.category)).toEqual(names)
    expect(rows[0].centavos).toBe(70006)
    expect(rows[3].centavos).toBe(40001)
  })

  test('top categories plus everything else equal the month\'s Spent total', () => {
    const { top, rest, restCentavos } = splitTopCategories(spentByCategory(entries, '2026-12'))
    expect(top).toHaveLength(4)
    expect(rest.map((r) => r.category)).toEqual(['Health', 'Shopping', 'Other'])
    const shown = top.reduce((sum, r) => sum + r.centavos, 0) + restCentavos
    expect(shown).toBe(monthTotals(entries, '2026-12').spent)
  })

  test('never hides just one category behind "Everything else"', () => {
    const five = names.slice(0, 5).map((category) => ({ category, centavos: 100 }))
    expect(splitTopCategories(five)).toEqual({ top: five, rest: [], restCentavos: 0 })
  })

  test('is empty for a month with no spending', () => {
    expect(spentByCategory(entries, '2026-08')).toEqual([])
  })
})

describe('yearOverview', () => {
  const entries = [
    entry({ date: '2025-12-31', amountCentavos: 777 }),
    entry({ date: '2026-01-01', type: 'received', amountCentavos: 1000 }),
    entry({ date: '2026-03-15', amountCentavos: 400 }),
  ]

  test('lists the months so far this year, with zeros for empty ones', () => {
    const { months, total } = yearOverview(entries, 2026, '2026-04-10')
    expect(months.map((m) => [m.month, m.received, m.spent, m.net])).toEqual([
      ['2026-01', 1000, 0, 1000],
      ['2026-02', 0, 0, 0],
      ['2026-03', 0, 400, -400],
      ['2026-04', 0, 0, 0],
    ])
    expect(total).toEqual({ received: 1000, spent: 400, net: 600 })
  })

  test('lists all twelve months of a past year', () => {
    const { months, total } = yearOverview(entries, 2025, '2026-04-10')
    expect(months).toHaveLength(12)
    expect(total.spent).toBe(777)
  })

  test('offers every year from the first entry to now', () => {
    expect(yearsWithEntries([entry({ date: '2024-05-01' })], '2026-04-10')).toEqual([2026, 2025, 2024])
    expect(yearsWithEntries([], '2026-04-10')).toEqual([2026])
  })
})

describe('filterEntries', () => {
  const jollibee = entry({ party: 'Jollibee', note: 'lunch', date: '2026-12-20' })
  const jeep = entry({ category: 'Transport', note: 'Jeep home', date: '2026-11-20' })
  const allowance = entry({ type: 'received', party: 'Allowance', date: '2026-12-01' })
  const all = [jollibee, jeep, allowance]
  const none = { search: '', month: '', category: '', type: '' as const }

  test.each([
    ['no filter', {}, [jollibee, jeep, allowance]],
    ['store, ignoring case and spaces', { search: '  JOLLI ' }, [jollibee]],
    ['note', { search: 'jeep' }, [jeep]],
    ['category name', { search: 'transport' }, [jeep]],
    ['month', { month: '2026-12' }, [jollibee, allowance]],
    ['category', { category: 'Food' }, [jollibee]],
    ['type', { type: 'received' as const }, [allowance]],
    ['several at once', { month: '2026-12', type: 'spent' as const }, [jollibee]],
    ['nothing found', { search: 'zzz' }, []],
  ])('by %s', (_name, filter, expected) => {
    expect(filterEntries(all, { ...none, ...filter })).toEqual(expected)
  })
})

test('newest dates come first, then the latest added', () => {
  const a = entry({ date: '2026-12-01', createdAt: '2026-12-20T00:00:00Z' })
  const b = entry({ date: '2026-12-05', createdAt: '2026-12-05T01:00:00Z' })
  const c = entry({ date: '2026-12-05', createdAt: '2026-12-05T02:00:00Z' })
  expect(sortNewestFirst([a, b, c])).toEqual([c, b, a])
})

describe('duplicates', () => {
  const saved = entry({ party: 'Mercury Drug, SM', date: '2026-12-20', amountCentavos: 125050 })
  const scanned = { party: 'MERCURY DRUG - SM', date: '2026-12-20', amountCentavos: 125050 }

  test('finds the same store, date and total', () => {
    expect(findDuplicate([entry({}), saved], scanned)).toBe(saved)
  })

  test.each([
    ['store', { party: 'Watsons' }],
    ['date', { date: '2026-12-21' }],
    ['total', { amountCentavos: 125051 }],
    ['store, because it is empty', { party: '' }],
    ['total, because it is empty', { amountCentavos: null }],
  ])('ignores a different %s', (_name, change) => {
    expect(findDuplicate([saved, entry({ party: '' })], { ...scanned, ...change })).toBeUndefined()
  })

  test('ignores money received', () => {
    expect(findDuplicate([{ ...saved, type: 'received' }], scanned)).toBeUndefined()
  })
})
