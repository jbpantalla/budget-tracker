import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'
import { goBack } from './lib/back.ts'
import type { Entry } from './lib/types.ts'
import { createFakeApi } from './test/fakeApi.ts'

const lunch: Entry = {
  id: 'lunch',
  type: 'spent',
  amountCentavos: 10000,
  date: '2026-12-20',
  party: 'Lunch place',
  category: 'Food',
  method: 'cash',
  note: '',
  photoPath: null,
  createdAt: '2026-12-20T01:00:00Z',
}
const back = () => {
  let handled = false
  act(() => {
    handled = goBack()
  })
  return handled
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T04:00:00Z') })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  window.history.replaceState(null, '', '#/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function open() {
  const { api } = createFakeApi({
    settings: {
      startingBalanceCentavos: 100000,
      startingBalanceDate: '2026-12-10',
      categories: ['Food'],
      reservedCentavos: 0,
      outlookMonths: 3,
    },
    entries: [lunch],
  })
  render(<App api={api} />)
  return userEvent.setup()
}

test('back closes the delete question, then goes back, then leaves from Home', async () => {
  const user = open()
  await user.click(await screen.findByRole('link', { name: 'History' }))
  await user.click(await screen.findByRole('link', { name: /Lunch place/ }))
  await user.click(await screen.findByRole('button', { name: 'Delete entry' }))
  expect(screen.getByRole('button', { name: 'Yes, delete' })).toBeInTheDocument()

  expect(back()).toBe(true)
  expect(screen.queryByRole('button', { name: 'Yes, delete' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Edit entry' })).toBeInTheDocument()

  expect(back()).toBe(true)
  expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument()
  expect(back()).toBe(true)
  expect(await screen.findByRole('region', { name: 'Summary' })).toBeInTheDocument()
  // False tells the app to leave.
  await waitFor(() => expect(back()).toBe(false))
})

test('back goes Home from a screen the app was opened on', async () => {
  window.history.replaceState(null, '', '#/scan')
  open()
  await screen.findByRole('heading', { name: 'Scan a receipt' })
  expect(back()).toBe(true)
  expect(await screen.findByRole('region', { name: 'Summary' })).toBeInTheDocument()
})
