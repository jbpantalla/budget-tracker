import { describe, expect, test } from 'vitest'
import { linkCandidates, outlook, suggestPaid } from './outlook.ts'
import type { Entry, OneTimeItem, PlanMatch, RecurringItem } from './types.ts'

const pesos = (amount: number) => amount * 100

const recurring = (id: string, over: Partial<RecurringItem>): RecurringItem => ({
  id,
  description: id,
  dayOfMonth: 1,
  direction: 'out',
  amountCentavos: pesos(100),
  startDate: null,
  endDate: null,
  notes: '',
  createdAt: '2026-12-23T01:00:00Z',
  ...over,
})
const oneTime = (id: string, over: Partial<OneTimeItem>): OneTimeItem => ({
  id,
  description: id,
  dueDate: '2027-01-10',
  direction: 'out',
  amountCentavos: pesos(100),
  notes: '',
  createdAt: '2026-12-23T01:00:00Z',
  ...over,
})
const match = (over: Partial<PlanMatch>): PlanMatch => ({
  id: 'match',
  recurringItemId: null,
  oneTimeItemId: null,
  dueDate: null,
  entryId: 'entry',
  ...over,
})

function run(over: Partial<Parameters<typeof outlook>[0]>) {
  return outlook({
    today: '2026-12-23',
    months: 3,
    openingCentavos: pesos(10_000),
    recurring: [],
    oneTime: [],
    matches: [],
    ...over,
  })
}
const endings = (result: ReturnType<typeof outlook>) =>
  Object.fromEntries(result.months.map((row) => [row.month, row.ending / 100]))
const reasons = (result: ReturnType<typeof outlook>) =>
  result.notCounted.map((row) => [row.description, row.reason])
const dues = (rows: { item: { id: string }; dueDate: string | null }[]) =>
  rows.map((row) => [row.item.id, row.dueDate])

test('the worked example in docs/plan.md', () => {
  const result = run({
    openingCentavos: pesos(12_500),
    recurring: [
      recurring('in 7,200', { direction: 'in', dayOfMonth: 12, amountCentavos: pesos(7200) }),
      recurring('in 4,300', { direction: 'in', dayOfMonth: 30, amountCentavos: pesos(4300) }),
      recurring('out 2,480', { dayOfMonth: 4, amountCentavos: pesos(2480), endDate: '2027-02-15' }),
      recurring('out 140', { dayOfMonth: 8, amountCentavos: pesos(140) }),
    ],
    oneTime: [
      oneTime('in 950', { direction: 'in', amountCentavos: pesos(950), dueDate: '2026-12-29' }),
      oneTime('out 24,000', { amountCentavos: pesos(24_000), dueDate: '2027-01-18' }),
      oneTime('out 1,350', { amountCentavos: pesos(1350), dueDate: null }),
    ],
  })
  expect(result.end).toBe('2027-03-22')
  expect(endings(result)).toEqual({
    '2026-12': 17_750,
    '2027-01': 2630,
    '2027-02': 11_510,
    '2027-03': 18_570,
  })
  expect(result.lowest).toEqual({ centavos: pesos(-1670), date: '2027-01-18' })
  expect(reasons(result)).toEqual([['out 1,350', 'No date']])
  expect(result.overdue).toEqual([])
  expect(result.months[1]).toEqual({
    month: '2027-01',
    opening: pesos(17_750),
    recurringIn: pesos(11_500),
    recurringOut: pesos(2620),
    oneTimeIn: 0,
    oneTimeOut: pesos(24_000),
    ending: pesos(2630),
  })
})

describe('the period', () => {
  test.each([
    ['2026-12-23', 1, '2027-01-22'],
    ['2026-12-01', 1, '2026-12-31'],
    ['2026-11-30', 3, '2027-02-27'],
    ['2027-12-31', 2, '2028-02-28'],
  ] as const)('%s for %i months ends %s', (today, months, end) => {
    expect(run({ today, months }).end).toBe(end)
  })

  test('the first and last day count, the day after does not', () => {
    const result = run({
      oneTime: [
        oneTime('first', { dueDate: '2026-12-23' }),
        oneTime('last', { dueDate: '2027-03-22' }),
        oneTime('after', { dueDate: '2027-03-23' }),
      ],
    })
    expect(dues(result.upcoming)).toEqual([
      ['first', '2026-12-23'],
      ['last', '2027-03-22'],
    ])
    expect(reasons(result)).toEqual([['after', 'Outside the period']])
    expect(endings(result)['2027-03']).toBe(9800)
  })

  test('with nothing planned the balance stays level', () => {
    expect(run({}).lowest).toEqual({ centavos: pesos(10_000), date: '2026-12-23' })
  })
})

describe('recurring items', () => {
  test('a day past the end of a month moves to its last day', () => {
    const result = run({
      today: '2028-01-31',
      recurring: [recurring('rent', { dayOfMonth: 31 }), recurring('gym', { dayOfMonth: 30 })],
    })
    expect(dues(result.upcoming)).toEqual([
      ['rent', '2028-01-31'],
      ['gym', '2028-02-29'],
      ['rent', '2028-02-29'],
      ['gym', '2028-03-30'],
      ['rent', '2028-03-31'],
    ].filter(([, date]) => date <= result.end))
    expect(result.end).toBe('2028-04-29')
  })

  test('start and end dates are both included, after moving short months', () => {
    const item = { dayOfMonth: 31, startDate: '2027-01-31', endDate: '2027-02-28' }
    expect(dues(run({ recurring: [recurring('a', item)] }).upcoming)).toEqual([
      ['a', '2027-01-31'],
      ['a', '2027-02-28'],
    ])
    const narrower = { dayOfMonth: 31, startDate: '2027-02-01', endDate: '2027-02-27' }
    expect(run({ recurring: [recurring('a', narrower)] }).upcoming).toEqual([])
  })

  test('an item that ended or has not started is listed, not dropped', () => {
    const result = run({
      recurring: [
        recurring('ended', { endDate: '2026-12-01' }),
        recurring('later', { startDate: '2027-06-01' }),
      ],
    })
    expect(reasons(result)).toEqual([
      ['ended', 'Outside the period'],
      ['later', 'Outside the period'],
    ])
  })
})

test('an item with no amount is listed once and changes nothing', () => {
  const result = run({
    recurring: [recurring('water', { amountCentavos: null })],
    oneTime: [
      oneTime('trip', { amountCentavos: null }),
      oneTime('someday', { amountCentavos: null, dueDate: null }),
    ],
  })
  expect(reasons(result)).toEqual([
    ['water', 'No amount'],
    ['trip', 'No amount'],
    ['someday', 'No date or amount'],
  ])
  expect(endings(result)['2027-03']).toBe(10_000)
})

describe('lowest balance', () => {
  test('uses the end of each day, and the first day it is reached', () => {
    const result = run({
      oneTime: [
        oneTime('out', { dueDate: '2027-01-05', amountCentavos: pesos(10_100) }),
        oneTime('in', { dueDate: '2027-01-05', amountCentavos: pesos(200), direction: 'in' }),
        oneTime('in again', { dueDate: '2027-01-06', amountCentavos: pesos(50), direction: 'in' }),
        oneTime('out again', { dueDate: '2027-01-07', amountCentavos: pesos(50) }),
      ],
    })
    expect(result.lowest).toEqual({ centavos: pesos(100), date: '2027-01-05' })
  })
})

describe('matching', () => {
  test('a matched recurring month is not counted, including one due today', () => {
    const rent = recurring('rent', { dayOfMonth: 23 })
    expect(dues(run({ recurring: [rent] }).upcoming)[0]).toEqual(['rent', '2026-12-23'])
    const result = run({
      recurring: [rent],
      matches: [match({ recurringItemId: 'rent', dueDate: '2026-12-23' })],
    })
    expect(dues(result.upcoming)).toEqual([
      ['rent', '2027-01-23'],
      ['rent', '2027-02-23'],
    ])
    expect(endings(result)['2026-12']).toBe(10_000)
    expect(result.notCounted).toEqual([])
  })

  test('changing the day afterwards does not count the month again', () => {
    const result = run({
      recurring: [recurring('rent', { dayOfMonth: 28 })],
      matches: [match({ recurringItemId: 'rent', dueDate: '2026-12-23' })],
    })
    expect(dues(result.upcoming)[0]).toEqual(['rent', '2027-01-28'])
  })

  test('a matched one-time item disappears, whatever its date', () => {
    for (const dueDate of ['2026-12-01', '2026-12-23', '2027-06-01', null]) {
      const result = run({
        oneTime: [oneTime('gift', { dueDate })],
        matches: [match({ oneTimeItemId: 'gift', dueDate })],
      })
      expect([result.upcoming, result.overdue, result.notCounted]).toEqual([[], [], []])
      expect(endings(result)['2026-12']).toBe(10_000)
    }
  })
})

describe('overdue', () => {
  test('a payment is owed today, and income waits until it arrives', () => {
    const result = run({
      oneTime: [
        oneTime('bill', { dueDate: '2026-12-20', amountCentavos: pesos(300) }),
        oneTime('salary', { dueDate: '2026-12-21', amountCentavos: pesos(900), direction: 'in' }),
      ],
    })
    expect(dues(result.overdue)).toEqual([
      ['bill', '2026-12-20'],
      ['salary', '2026-12-21'],
    ])
    expect(result.months[0]).toMatchObject({ oneTimeIn: 0, oneTimeOut: pesos(300) })
    expect(result.lowest).toEqual({ centavos: pesos(9700), date: '2026-12-23' })
    expect(reasons(result)).toEqual([['salary', 'Overdue, not received yet']])
  })

  test('recurring items are overdue only from the day they were added', () => {
    const rent = recurring('rent', {
      dayOfMonth: 5,
      startDate: '2025-01-01',
      // Already 5 November in Manila.
      createdAt: '2026-11-04T17:00:00Z',
    })
    expect(dues(run({ recurring: [rent] }).overdue)).toEqual([
      ['rent', '2026-11-05'],
      ['rent', '2026-12-05'],
    ])
    const paid = [match({ recurringItemId: 'rent', dueDate: '2026-11-05' })]
    const result = run({ recurring: [rent], matches: paid })
    expect(dues(result.overdue)).toEqual([['rent', '2026-12-05']])
    expect(result.months[0].recurringOut).toBe(pesos(100))
  })

  test('an ended item can still be overdue', () => {
    const result = run({
      recurring: [
        recurring('loan', { dayOfMonth: 5, endDate: '2026-12-10', createdAt: '2026-12-01T00:00:00Z' }),
      ],
    })
    expect(dues(result.overdue)).toEqual([['loan', '2026-12-05']])
    expect(result.notCounted).toEqual([])
  })
})

describe('skipping', () => {
  const rent = recurring('rent', { dayOfMonth: 5, createdAt: '2026-12-01T00:00:00Z' })
  const skipped = (dueDate: string) =>
    match({ id: dueDate, recurringItemId: 'rent', dueDate, entryId: null })

  test('a skipped month is not counted or overdue, and is listed', () => {
    const result = run({
      recurring: [rent],
      matches: [skipped('2026-12-05'), skipped('2027-01-05')],
    })
    expect(result.overdue).toEqual([])
    expect(dues(result.upcoming)).toEqual([
      ['rent', '2027-02-05'],
      ['rent', '2027-03-05'],
    ])
    expect(result.notCounted).toMatchObject([
      { reason: 'Skipped', dueDate: '2026-12-05', skipId: '2026-12-05' },
      { reason: 'Skipped', dueDate: '2027-01-05', skipId: '2027-01-05' },
    ])
    expect(endings(result)['2027-03']).toBe(9800)
  })

  test('undoing a skip counts the month again', () => {
    const result = run({ recurring: [rent], matches: [] })
    expect(dues(result.overdue)).toEqual([['rent', '2026-12-05']])
    expect(endings(result)['2027-03']).toBe(9600)
  })
})

test('only unlinked entries of the same type can be linked, closest date first', () => {
  const entry = (id: string, date: string, type: Entry['type'] = 'spent') =>
    ({ id, date, type }) as Entry
  const entries = [
    entry('today', '2026-12-23'),
    entry('income', '2026-12-05', 'received'),
    entry('linked', '2026-12-05'),
    entry('near', '2026-12-04'),
    entry('old', '2026-11-01'),
  ]
  const matches = [match({ entryId: 'linked' }), match({ id: 'skip', entryId: null })]
  expect(linkCandidates(entries, matches, 'out', '2026-12-05').map((e) => e.id)).toEqual([
    'near',
    'today',
    'old',
  ])
  expect(linkCandidates(entries, matches, 'in', '2026-12-05').map((e) => e.id)).toEqual(['income'])
})

describe('planned items a receipt may have paid', () => {
  const receipt = { party: 'Samplenet Home', date: '2026-12-23', amountCentavos: pesos(1450) }
  const suggest = (items: OneTimeItem[], matches: PlanMatch[] = []) =>
    suggestPaid(run({ oneTime: items, matches }), { oneTime: items, matches }, receipt).map(
      (due) => due.item.id,
    )

  test('matches by amount or by a word in the name, best first', () => {
    expect(
      suggest([
        oneTime('name', { description: 'Pay samplenet', dueDate: '2026-12-28' }),
        oneTime('amount', { description: 'Internet', dueDate: '2026-12-20', amountCentavos: pesos(1450) }),
        oneTime('both', { description: 'Samplenet bill', dueDate: null, amountCentavos: pesos(1450) }),
        oneTime('neither', { dueDate: '2026-12-23' }),
      ]),
    ).toEqual(['both', 'amount', 'name'])
  })

  test('leaves out income, items due much later and items already settled', () => {
    const same = { amountCentavos: pesos(1450), dueDate: '2026-12-24' }
    expect(
      suggest(
        [
          oneTime('income', { ...same, direction: 'in' }),
          oneTime('later', { ...same, dueDate: '2027-01-08' }),
          oneTime('settled', same),
          oneTime('settled-undated', { ...same, dueDate: null }),
        ],
        [match({ oneTimeItemId: 'settled' }), match({ oneTimeItemId: 'settled-undated' })],
      ),
    ).toEqual([])
  })
})
