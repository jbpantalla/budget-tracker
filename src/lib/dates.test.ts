import { describe, expect, test } from 'vitest'
import { formatDate, formatMonth, isValidDate, monthOf, todayInManila } from './dates.ts'

describe('todayInManila', () => {
  test.each([
    // Manila is 8 hours ahead of UTC, so its midnight is 16:00 UTC.
    ['2026-12-23T15:59:59Z', '2026-12-23'],
    ['2026-12-23T16:00:00Z', '2026-12-24'],
    ['2026-12-31T16:00:01Z', '2027-01-01'],
    ['2026-01-05T00:00:00Z', '2026-01-05'],
  ])('at %s it is %s', (instant, date) => {
    expect(todayInManila(new Date(instant))).toBe(date)
  })
})

test('dates and months are shown in words', () => {
  expect(formatDate('2026-12-03')).toBe('3 Dec 2026')
  expect(formatMonth('2027-01')).toBe('January 2027')
  expect(monthOf('2026-12-23')).toBe('2026-12')
})

test.each([
  ['2026-12-23', true],
  ['2028-02-29', true],
  ['2026-02-29', false],
  ['2026-13-01', false],
  ['2026-04-31', false],
  ['', false],
  ['23/12/2026', false],
])('%j is a real date: %s', (text, valid) => {
  expect(isValidDate(text)).toBe(valid)
})
