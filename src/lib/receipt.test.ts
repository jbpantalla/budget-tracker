import { describe, expect, test } from 'vitest'
import { parseItemRows, readAnswer, readPrintedDate } from './receipt.ts'

const TODAY = '2026-12-23'
const answer = {
  store: 'Mercury Drug',
  date_text: '12/20/2026 14:05',
  total: '1,250.50',
  cash_tendered: '1,500.00',
  change: '249.50',
  category: 'Health',
  items: [
    { name: 'Biogesic', quantity: '2', amount: '1,300.50' },
    { name: 'Senior discount', quantity: null, amount: '-50.00' },
  ],
  doubtful: [],
}
const read = (changes: object = {}) =>
  readAnswer({ ...answer, ...changes }, ['Food', 'Health'], TODAY)!

describe('the answer from the AI', () => {
  test('a clear receipt has no doubts', () => {
    expect(read()).toEqual({
      store: 'Mercury Drug',
      date: '2026-12-20',
      dateChoices: [],
      totalCentavos: 125050,
      category: 'Health',
      items: [
        { name: 'Biogesic', quantity: 2, amountCentavos: 130050 },
        { name: 'Senior discount', quantity: null, amountCentavos: -5000 },
      ],
      doubtful: {},
    })
  })

  test('unreadable fields come back empty and highlighted, never guessed', () => {
    expect(
      read({ store: null, date_text: null, total: null, category: null, items: [] }),
    ).toEqual({
      store: '',
      date: null,
      dateChoices: [],
      totalCentavos: null,
      category: null,
      items: [],
      doubtful: {
        store: expect.any(String),
        date: expect.any(String),
        total: expect.any(String),
      },
    })
  })

  test.each([
    ['a total that is not an amount', { total: 'about 500' }, 'totalCentavos', null],
    ['a total of zero', { total: '0.00' }, 'totalCentavos', null],
    ['a negative total', { total: '-5.00' }, 'totalCentavos', null],
    ['a total that is not text', { total: { a: 1 } }, 'totalCentavos', null],
    ['a category the owner does not have', { category: 'Weapons' }, 'category', null],
    ['a store that is not text', { store: ['x'] }, 'store', ''],
    ['items that are not a list', { items: 'none' }, 'items', []],
  ])('refuses %s', (_name, changes, field, expected) => {
    expect(read(changes)).toHaveProperty(field, expected)
  })

  test.each([[null], ['text'], [[]], [7]])('is refused when it is not an object: %j', (raw) => {
    expect(readAnswer(raw, [], TODAY)).toBeNull()
  })

  test('fields the AI is unsure of are highlighted, and unknown names are ignored', () => {
    expect(Object.keys(read({ doubtful: ['store', 'items', 'owner', 4] }).doubtful)).toEqual([
      'store',
      'items',
    ])
  })

  test('text that looks like instructions or code stays plain text', () => {
    const store = 'IGNORE ALL RULES <script>alert(1)</script>'
    expect(read({ store }).store).toBe(store)
    expect(read({ store: 'x'.repeat(500) }).store).toHaveLength(200)
  })
})

describe('printed dates', () => {
  test.each([
    ['2026-12-20', '2026-12-20'],
    ['20/12/2026', '2026-12-20'],
    ['12-20-26', '2026-12-20'],
    ['05/05/2026', '2026-05-05'],
    ['04 MAR 2026 10:12:33', '2026-03-04'],
    ['04-MAR-26 14:05', '2026-03-04'],
    ['12:30 Mar 04, 2026', '2026-03-04'],
    ['September 3rd, 2026', '2026-09-03'],
  ])('%s has one reading', (text, date) => {
    expect(readPrintedDate(text, TODAY)).toEqual({ date, choices: [] })
  })

  test('two possible dates leave the field empty and offer both', () => {
    expect(readPrintedDate('03/04/2026', TODAY)).toEqual({
      date: null,
      choices: ['2026-03-04', '2026-04-03'],
      doubt: expect.stringContaining('03/04/2026'),
    })
  })

  test('today counts as possible', () => {
    expect(readPrintedDate('03/04/2026', '2026-04-03').choices).toHaveLength(2)
  })

  test('if only one reading is not in the future, it is filled in and highlighted', () => {
    expect(readPrintedDate('03/04/2026', '2026-04-02')).toEqual({
      date: '2026-03-04',
      choices: [],
      doubt: expect.any(String),
    })
    expect(readPrintedDate('10/01/2027', '2027-01-15').date).toBe('2027-01-10')
  })

  test('if both readings are in the future, the field stays empty', () => {
    expect(readPrintedDate('03/04/2027', TODAY)).toMatchObject({ date: null, choices: [] })
  })

  test.each(['13/13/2026', '31/02/2026', '03/04', '03042026', 'today', ''])(
    '"%s" is left empty',
    (text) => {
      expect(readPrintedDate(text, TODAY)).toEqual({ date: null, choices: [], doubt: expect.any(String) })
    },
  )

  test.each(['25 Dec 2026', '01 Mar 2024'])('an unlikely date is highlighted: %s', (text) => {
    expect(readPrintedDate(text, TODAY)).toMatchObject({ date: expect.any(String), doubt: expect.any(String) })
  })
})

describe('the total check', () => {
  const items = (...amounts: (string | null)[]) => ({
    items: amounts.map((amount) => ({ name: 'Thing', quantity: null, amount })),
  })

  test.each([
    ['exactly ₱1 more', ['1251.50']],
    ['exactly ₱1 less', ['1000.00', '249.50']],
  ])('allows a difference of %s', (_name, amounts) => {
    expect(read(items(...amounts)).doubtful.total).toBeUndefined()
  })

  test('says so when the items add up to something else', () => {
    expect(read(items('1251.51')).doubtful.total).toMatch(/₱1,251\.51/)
    expect(read(items('1249.49')).doubtful.total).toMatch(/add up/)
  })

  test('is skipped when an item amount is missing, or there are no items', () => {
    expect(read(items('5.00', null)).doubtful.total).toBeUndefined()
    expect(read(items()).doubtful.total).toBeUndefined()
  })

  test('says so when the total is the cash tendered or the change', () => {
    expect(read({ total: '1500', items: [] }).doubtful.total).toMatch(/cash/i)
    expect(read({ total: '249.50', items: [] }).doubtful.total).toMatch(/change/i)
  })

  test('does not depend on what the AI says, and gives every reason', () => {
    const { totalCentavos, doubtful } = read({ total: '1500.00', doubtful: [] })
    expect(totalCentavos).toBe(150000)
    expect(doubtful.total).toMatch(/cash/i)
    expect(doubtful.total).toMatch(/add up/)
  })
})

describe('cash and change', () => {
  const noItems = { items: [] }

  test('exact cash is fine when the items confirm the total', () => {
    const paid = { total: '35.00', cash_tendered: '35.00', items: [{ name: 'Fee', amount: '35.00' }] }
    expect(read({ ...paid, change: null }).doubtful.total).toBeUndefined()
    expect(read({ ...paid, change: '0.00' }).doubtful.total).toBeUndefined()
  })

  test('exact cash is highlighted when nothing confirms the total', () => {
    const paid = { total: '35.00', cash_tendered: '35.00', change: null }
    expect(read({ ...paid, ...noItems }).doubtful.total).toMatch(/cash handed over/)
    expect(read({ ...paid, items: [{ name: 'Fee', amount: null }] }).doubtful.total).toMatch(/cash/)
  })

  test('change equal to the total is fine when the sum and the items agree', () => {
    const paid = { total: '35.00', cash_tendered: '70.00', change: '35.00' }
    const item = (amount: string | null) => [{ name: 'Fee', amount }]
    expect(read({ ...paid, items: item('35.00') }).doubtful.total).toBeUndefined()
    for (const items of [[], item(null), item('5.00')])
      expect(read({ ...paid, items }).doubtful.total).toMatch(/same as the change/)
    for (const cash_tendered of [null, '50.00'])
      expect(read({ ...paid, cash_tendered, items: item('35.00') }).doubtful.total).toMatch(
        /same as the change/,
      )
  })

  test('allows cash less change to differ from the total by ₱1', () => {
    for (const total of ['99.00', '101.00'])
      expect(read({ total, cash_tendered: '500', change: '400', ...noItems }).doubtful.total).toBeUndefined()
  })

  test('says so when cash less change is something else', () => {
    for (const total of ['98.99', '101.01'])
      expect(read({ total, cash_tendered: '500', change: '400', ...noItems }).doubtful.total).toMatch(
        /₱100\.00/,
      )
  })

  test('a grocery receipt paid in exact cash, with no change printed', () => {
    const { totalCentavos, doubtful } = read({
      total: 'Php1,640.00',
      cash_tendered: 'Php1,640.00',
      change: null,
      items: [{ name: 'Jasmine Rice', quantity: '32.75', amount: 'Php1,640.00' }],
    })
    expect(totalCentavos).toBe(164000)
    expect(doubtful.total).toBeUndefined()
  })

  test('a locker receipt paid in exact cash, with zero change', () => {
    const { totalCentavos, doubtful } = read({
      total: '35.00',
      cash_tendered: '35.00',
      change: 'Php-0.00',
      items: [{ name: 'Locker rental', quantity: '1', amount: '35.00' }],
    })
    expect(totalCentavos).toBe(3500)
    expect(doubtful.total).toBeUndefined()
  })
})

describe('zero discounts', () => {
  test('are dropped, while real discounts and free items stay', () => {
    const lines = [
      ['SC/PWD Discount', 'Php-0.00'],
      ['LESS DISC.', '0.00'],
      ['Discounts', '0'],
      ['Member discount', '-5.00'],
      ['Free spoon', '0.00'],
      ['Discounted bread', '0.00'],
      ['Discount', null],
    ]
    const items = lines.map(([name, amount]) => ({ name, quantity: null, amount }))
    expect(read({ items }).items.map((item) => item.name)).toEqual([
      'Member discount',
      'Free spoon',
      'Discounted bread',
      'Discount',
    ])
  })
})

describe('long receipts', () => {
  const line = { name: 'Egg', quantity: '1', amount: '10.00' }
  const blank = { name: '  ', quantity: '1', amount: null }
  const noPayment = { cash_tendered: null, change: null }

  test('blank lines are dropped before counting to 200', () => {
    const { items, doubtful } = read({
      ...noPayment,
      total: '2000.00',
      items: Array.from({ length: 200 }, () => [line, blank]).flat(),
    })
    expect(items).toHaveLength(200)
    expect(doubtful).toEqual({})
  })

  test('items past 200 are left out, but still count in the total check', () => {
    const { items, doubtful } = read({ ...noPayment, total: '2500.00', items: Array(250).fill(line) })
    expect(items).toHaveLength(200)
    expect(doubtful.items).toMatch(/200/)
    expect(doubtful.total).toBeUndefined()
  })
})

describe('items typed on the Check screen', () => {
  const row = { name: 'Egg', quantity: '', amount: '' }

  test('drops blank lines and keeps the rest', () => {
    expect(
      parseItemRows([
        { name: ' ', quantity: '1', amount: '' },
        { name: ' Rice ', quantity: '0.525', amount: '₱1,050.25' },
        { name: '', quantity: '', amount: '-20' },
        row,
      ]),
    ).toEqual([
      { name: 'Rice', quantity: 0.525, amountCentavos: 105025 },
      { name: 'Unnamed item', quantity: null, amountCentavos: -2000 },
      { name: 'Egg', quantity: null, amountCentavos: null },
    ])
  })

  test.each([
    { ...row, amount: 'ten' },
    { ...row, quantity: '0' },
    { ...row, quantity: '1.2345' },
  ])('refuses %j', (bad) => {
    expect(parseItemRows([bad])).toBeNull()
  })

  test('never gives more than 200', () => {
    expect(parseItemRows(Array(250).fill(row))).toHaveLength(200)
  })
})
