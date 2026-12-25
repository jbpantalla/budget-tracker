import { describe, expect, test } from 'vitest'
import { centavosToInput, formatPesos, MAX_CENTAVOS, parsePesos, parseSignedPesos } from './money.ts'

describe('parsePesos', () => {
  test.each([
    ['185', 18500],
    ['185.5', 18550],
    ['185.05', 18505],
    ['.50', 50],
    ['0', 0],
    ['1,234.56', 123456],
    ['1,234,567', 123456700],
    [' ₱ 1,000.00 ', 100000],
    ['P250', 25000],
    // These go wrong when pesos are multiplied by 100 as decimals.
    ['1.15', 115],
    ['8.29', 829],
    ['4.35', 435],
    ['1234567.89', 123456789],
  ])('reads %j as %i centavos', (text, centavos) => {
    expect(parsePesos(text)).toBe(centavos)
  })

  test.each(['', ' ', '.', 'abc', '-5', '+5', '1.234', '1,50', '12,34.00', '1e3', '5.5.5', '5.'])(
    'refuses %j',
    (text) => {
      expect(parsePesos(text)).toBeNull()
    },
  )

  test('refuses amounts above the limit', () => {
    expect(parsePesos('10000000000')).toBe(MAX_CENTAVOS)
    expect(parsePesos('10000000000.01')).toBeNull()
  })
})

describe('amounts written with Php', () => {
  test.each([
    ['Php1,640.00', 164000],
    ['PHP 35', 3500],
    ['php35.00', 3500],
    ['Php-0.00', 0],
    ['-0.00', 0],
  ])('reads %s', (text, centavos) => {
    expect(parsePesos(text)).toBe(centavos)
  })

  test.each(['Php', 'Php-5.00', 'Phq5', 'PhpP5'])('refuses %s', (text) => {
    expect(parsePesos(text)).toBeNull()
  })

  test.each([
    ['Php-35.00', -3500],
    ['-Php35.00', -3500],
    ['₱ -35', -3500],
    ['-35', -3500],
    ['Php-0.00', 0],
  ])('reads the item amount %s', (text, centavos) => {
    expect(parseSignedPesos(text)).toBe(centavos)
  })

  test.each(['--35', '-Php-35'])('refuses the item amount %s', (text) => {
    expect(parseSignedPesos(text)).toBeNull()
  })
})

describe('formatPesos', () => {
  test.each([
    [0, '₱0.00'],
    [5, '₱0.05'],
    [18550, '₱185.50'],
    [368000, '₱3,680.00'],
    [123456789, '₱1,234,567.89'],
    [-167000, '-₱1,670.00'],
    [-5, '-₱0.05'],
  ])('shows %i as %s', (centavos, text) => {
    expect(formatPesos(centavos)).toBe(text)
  })
})

test('an amount survives being shown in a form and read back', () => {
  for (const centavos of [0, 1, 10, 99, 100, 18505, 123456789]) {
    expect(parsePesos(centavosToInput(centavos))).toBe(centavos)
  }
})
