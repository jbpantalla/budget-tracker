import { expect, test } from 'vitest'
import { entriesToCsv } from './csv.ts'
import type { Entry } from './types.ts'

const base: Entry = {
  id: '1',
  type: 'spent',
  amountCentavos: 123450,
  date: '2026-12-23',
  party: 'Jollibee',
  category: 'Food',
  method: 'gcash',
  note: '',
  photoPath: null,
  createdAt: '2026-12-23T00:00:00Z',
}

const BOM = '\uFEFF'

test('writes a heading and one line per entry', () => {
  const received: Entry = { ...base, type: 'received', category: null, party: 'Allowance', method: 'cash' }
  expect(entriesToCsv([base, received])).toBe(
    BOM +
      'Date,Type,Amount (PHP),Store or source,Category,Method,Note\r\n' +
      '2026-12-23,Spent,1234.50,Jollibee,Food,GCash,\r\n' +
      '2026-12-23,Received,1234.50,Allowance,,Cash,\r\n',
  )
})

test('quotes commas, quotes and line breaks', () => {
  const csv = entriesToCsv([{ ...base, party: 'A, B', note: 'say "hi"\nbye' }])
  expect(csv).toContain('"A, B"')
  expect(csv).toContain('"say ""hi""\nbye"')
})

test.each(['=1+1', '+63 917', '-5', '@SUM(A1)', '  =1+1', '\t=1+1', '\r=1+1', '\n=1+1', '＝1+1', '\tplain'])(
  'text starting like %j cannot run as a formula',
  (text) => {
    for (const field of ['party', 'category', 'note'] as const) {
      const line = entriesToCsv([{ ...base, [field]: text }])
      expect(line).toContain(`'${text}`)
    }
  },
)
