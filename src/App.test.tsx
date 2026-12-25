import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App.tsx'
import type { Entry, OneTimeItem, RecurringItem, Settings } from './lib/types.ts'
import { createFakeApi, PASSWORD } from './test/fakeApi.ts'

const settings: Settings = {
  startingBalanceCentavos: 1000000,
  startingBalanceDate: '2026-12-10',
  categories: ['Food', 'Transport'],
  reservedCentavos: 0,
  outlookMonths: 3,
}

const lunch: Entry = {
  id: 'lunch',
  type: 'spent',
  amountCentavos: 18500,
  date: '2026-12-23',
  party: 'Jollibee',
  category: 'Food',
  method: 'gcash',
  note: '',
  photoPath: null,
  createdAt: '2026-12-23T01:00:00Z',
}
const allowance: Entry = {
  ...lunch,
  id: 'allowance',
  type: 'received',
  amountCentavos: 200000,
  date: '2026-11-22',
  party: 'Allowance',
  category: null,
}

type Fake = ReturnType<typeof createFakeApi>

function open(fake: Fake, path = '/') {
  window.location.hash = path
  render(<App api={fake.api} />)
  return userEvent.setup()
}

const summary = () => screen.findByRole('region', { name: 'Summary' })

beforeEach(() => {
  // 23 December in Manila. Only the date is faked, so timers still run.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T04:00:00Z') })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('sign in', () => {
  test('has no way to sign up, and a wrong password keeps the email', async () => {
    const user = open(createFakeApi({ signedIn: false, settings }))
    expect(screen.queryByText(/sign up|create account|register/i)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Email'), 'me@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match')
    expect(screen.getByLabelText('Email')).toHaveValue('me@example.com')

    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await summary()).toBeInTheDocument()
  })

  test('signing out hides every record', async () => {
    const user = open(createFakeApi({ settings, entries: [lunch] }), '/settings')
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Jollibee')).not.toBeInTheDocument()
  })
})

test('the first run asks for a starting balance, dated today', async () => {
  const fake = createFakeApi({})
  const user = open(fake)
  expect(await screen.findByLabelText('Date you counted it')).toHaveValue('2026-12-23')

  await user.type(screen.getByLabelText('Starting balance (₱)'), '3,680.50')
  await user.click(screen.getByRole('button', { name: 'Start tracking' }))

  expect(await summary()).toHaveTextContent('₱3,680.50')
  expect(fake.settings).toMatchObject({
    startingBalanceCentavos: 368050,
    startingBalanceDate: '2026-12-23',
  })
})

test('a failed load offers another try', async () => {
  const fake = createFakeApi({ settings, entries: [lunch] })
  fake.failing = true
  const user = open(fake)
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
  fake.failing = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Jollibee')).toBeInTheDocument()
})

describe('home', () => {
  test('shows the balance and this month only in the totals', async () => {
    open(createFakeApi({ settings, entries: [lunch, allowance] }))
    const region = await summary()
    // The November allowance is before the starting date and outside December.
    expect(region).toHaveTextContent('Balance₱9,815.00')
    expect(region).toHaveTextContent('Received this month₱0.00')
    expect(region).toHaveTextContent('Spent this month₱185.00')
  })

  test('"Everything else" opens to show all categories', async () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F']
    const entries = names.map((category, i) => ({
      ...lunch,
      id: category,
      party: `Store ${category}`,
      category,
      amountCentavos: 60000 - i * 10000,
    }))
    const user = open(createFakeApi({ settings, entries }))
    const region = await screen.findByRole('region', { name: 'Spent by category' })
    const rest = within(region).getByRole('button', { name: /Everything else/ })
    // The top 3 are named, so the other three are 300, 200 and 100 pesos.
    expect(rest).toHaveTextContent('₱600.00')
    expect(within(region).queryByText('F')).not.toBeInTheDocument()

    await user.click(rest)
    expect(within(region).getByText('F')).toBeInTheDocument()
    expect(within(region).queryByText(/Everything else/)).not.toBeInTheDocument()
  })

  test('picks up entries added on another device when the page is reopened', async () => {
    const fake = createFakeApi({ settings })
    open(fake)
    await summary()
    fake.setEntries([lunch])
    document.dispatchEvent(new Event('visibilitychange'))
    expect(await screen.findByText('Jollibee')).toBeInTheDocument()
  })
})

describe('adding an entry', () => {
  test('saves what was typed and updates the balance', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake)
    await user.click(await screen.findByRole('link', { name: '+ Spent' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-23')
    expect(screen.getByLabelText('Cash')).toBeChecked()

    await user.type(screen.getByLabelText('Amount (₱)'), '185.50')
    await user.click(screen.getByLabelText('Food'))
    await user.type(screen.getByLabelText('Store (optional)'), 'Jollibee')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await summary()).toHaveTextContent('₱9,814.50')
    expect(fake.entries).toEqual([
      expect.objectContaining({
        type: 'spent',
        amountCentavos: 18550,
        date: '2026-12-23',
        party: 'Jollibee',
        category: 'Food',
        method: 'cash',
      }),
    ])
    expect(screen.queryByText(/before your starting balance/)).not.toBeInTheDocument()
  })

  test('explains why an earlier entry leaves the balance alone', async () => {
    const user = open(createFakeApi({ settings }), '/add/received')
    await user.type(await screen.findByLabelText('Amount (₱)'), '500')
    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2026-12-09')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    const region = await summary()
    expect(region).toHaveTextContent('Balance₱10,000.00')
    expect(region).toHaveTextContent('Received this month₱500.00')
    expect(screen.getByText(/before your starting balance \(10 Dec 2026\)/)).toBeInTheDocument()
  })

  test('names what is missing and refuses a future date', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/add/spent')
    await user.clear(await screen.findByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2026-12-24')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText(/amount above zero/)).toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(screen.getByText('The date cannot be in the future.')).toBeInTheDocument()
    expect(fake.entries).toEqual([])
  })

  test('a failed save keeps what was typed', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/add/received')
    await user.type(await screen.findByLabelText('Amount (₱)'), '2000')
    await user.type(screen.getByLabelText('Note (optional)'), 'from Mama')
    fake.failing = true
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved')
    expect(screen.getByLabelText('Amount (₱)')).toHaveValue('2000')
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('from Mama')

    fake.failing = false
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await summary()
    expect(fake.entries).toHaveLength(1)
  })

  test('trying again after a lost reply does not add the entry twice', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/add/received')
    await user.type(await screen.findByLabelText('Amount (₱)'), '2000')
    fake.loseNextReply = true
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await summary()).toHaveTextContent('Balance₱12,000.00')
    expect(fake.entries).toHaveLength(1)
  })
})

test('with more than 8 categories, the ones that do not fit open under More', async () => {
  const categories = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']
  const fake = createFakeApi({ settings: { ...settings, categories } })
  const user = open(fake, '/add/spent')
  await user.type(await screen.findByLabelText('Amount (₱)'), '50')
  expect(screen.getAllByRole('radio', { name: /^[A-I]$/ })).toHaveLength(7)
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('radio', { name: 'I' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await summary()
  expect(fake.entries).toMatchObject([{ category: 'I' }])
})

test.each([
  ['/add/spent', 'Date', '23 Dec 2026'],
  ['/settings', 'Date you counted it', '10 Dec 2026'],
])('%s spells out the chosen date under the date box', async (path, label, shown) => {
  const user = open(createFakeApi({ settings }), path)
  const box = await screen.findByLabelText(label)
  expect(box).toHaveAccessibleDescription(expect.stringContaining(shown))

  await user.clear(box)
  expect(box).not.toHaveAccessibleDescription(expect.stringContaining(shown))
  await user.type(box, '2026-12-03')
  expect(box).toHaveAccessibleDescription(expect.stringContaining('3 Dec 2026'))
})

describe('editing and deleting', () => {
  test('an edit changes the balance and returns to the same filters', async () => {
    const fake = createFakeApi({ settings, entries: [lunch, allowance] })
    const user = open(fake, '/history?type=spent')
    await user.click(await screen.findByRole('link', { name: /Jollibee/ }))
    const amount = screen.getByLabelText('Amount (₱)')
    expect(amount).toHaveValue('185.00')
    await user.clear(amount)
    await user.type(amount, '200')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByLabelText('Type')).toHaveValue('spent')
    expect(screen.queryByText('Allowance')).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Home' }))
    expect(await summary()).toHaveTextContent('₱9,800.00')
  })

  test('changing spent to received drops the category', async () => {
    const fake = createFakeApi({ settings, entries: [lunch] })
    const user = open(fake, '/entry/lunch')
    await user.click(await screen.findByLabelText('Received'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await summary()).toHaveTextContent('₱10,185.00')
    expect(fake.entries[0]).toMatchObject({ type: 'received', category: null })
  })

  test('deleting asks first', async () => {
    const fake = createFakeApi({ settings, entries: [lunch] })
    const user = open(fake, '/entry/lunch')
    await user.click(await screen.findByRole('button', { name: 'Delete entry' }))
    expect(screen.getByText(/Delete this ₱185.00 entry from 23 Dec 2026/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(fake.entries).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Delete entry' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(await summary()).toHaveTextContent('Balance₱10,000.00')
    expect(fake.entries).toEqual([])
  })
})

describe('history', () => {
  test('searches, filters and clears', async () => {
    const user = open(createFakeApi({ settings, entries: [lunch, allowance] }), '/history')
    await user.type(await screen.findByLabelText('Search'), 'allow')
    expect(screen.getByText('1 entry')).toBeInTheDocument()
    expect(screen.queryByText('Jollibee')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Month'), 'December 2026')
    expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('2 entries')).toBeInTheDocument()
  })

  test('exports every entry, whatever the filters say', async () => {
    const files: Blob[] = []
    URL.createObjectURL = vi.fn<(file: Blob | MediaSource) => string>((file) => {
      files.push(file as Blob)
      return 'blob:test'
    })
    URL.revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const user = open(
      createFakeApi({ settings, entries: [lunch, allowance] }),
      '/history?type=spent',
    )
    await user.click(await screen.findByRole('button', { name: 'Export all to CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalledOnce())
    const text = await files[0].text()
    expect(text).toContain('Jollibee')
    expect(text).toContain('Allowance')
  })
})

test('monthly overview shows each month and the year total', async () => {
  open(createFakeApi({ settings, entries: [lunch, allowance] }), '/monthly')
  const row = (name: RegExp) => screen.findByRole('row', { name })
  expect(await row(/^November/)).toHaveTextContent('₱2,000.00₱0.00₱2,000.00')
  expect(await row(/^December/)).toHaveTextContent('₱0.00₱185.00-₱185.00')
  expect(await row(/^October/)).toHaveTextContent('₱0.00₱0.00₱0.00')
  expect(await row(/^Year total/)).toHaveTextContent('₱2,000.00₱185.00₱1,815.00')
})

test('opening a month with the keyboard names its categories, and the planet does for screen readers', async () => {
  const names = ['Food', 'Transport', 'School', 'Bills', 'Health', 'Other']
  const entries = names.map((category, i) => ({
    ...lunch,
    id: category,
    category,
    amountCentavos: 60000 - i * 10000,
  }))
  const user = open(createFakeApi({ settings, entries }), '/monthly')
  const row = await screen.findByRole('row', { name: /^December/ })
  expect(row).toHaveTextContent('Overspent')
  expect(within(row).getByRole('img')).toHaveAccessibleName(
    'Spent on Food ₱600.00, Transport ₱500.00, School ₱400.00, Bills ₱300.00, Everything else ₱300.00',
  )

  const month = screen.getByRole('button', { name: 'December' })
  expect(month).toHaveAttribute('aria-expanded', 'false')
  month.focus()
  await user.keyboard('{Enter}')
  const list = screen.getByRole('list', { name: 'December by category' })
  expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Food₱600.00',
    'Transport₱500.00',
    'School₱400.00',
    'Bills₱300.00',
    'Health₱200.00',
    'Other₱100.00',
  ])
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('list', { name: 'December by category' })).not.toBeInTheDocument()
})

describe('settings', () => {
  test('moving the starting date changes which entries count', async () => {
    const fake = createFakeApi({ settings, entries: [lunch, allowance] })
    const user = open(fake, '/settings')
    const date = await screen.findByLabelText('Date you counted it')
    await user.clear(date)
    await user.type(date, '2026-11-01')
    await user.click(screen.getByRole('button', { name: 'Save starting balance' }))
    expect(await screen.findByText('Starting balance saved.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Home' }))
    expect(await summary()).toHaveTextContent('₱11,815.00')
  })

  test('categories can be added and removed, but not repeated', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/settings')
    await user.type(await screen.findByLabelText('New category'), 'food')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('alert')).toHaveTextContent('already have')

    await user.clear(screen.getByLabelText('New category'))
    await user.type(screen.getByLabelText('New category'), 'Pets')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.click(await screen.findByRole('button', { name: 'Remove Food' }))
    await waitFor(() => expect(fake.settings?.categories).toEqual(['Transport', 'Pets']))
  })
})

const rent: RecurringItem = {
  id: 'rent',
  description: 'Rent',
  dayOfMonth: 5,
  direction: 'out',
  amountCentavos: 300000,
  startDate: null,
  endDate: null,
  notes: '',
  createdAt: '2026-12-01T00:00:00Z',
}
const gift: OneTimeItem = {
  id: 'gift',
  description: 'Gift',
  dueDate: '2026-12-23',
  direction: 'in',
  amountCentavos: 95000,
  notes: '',
  createdAt: '2026-12-01T00:00:00Z',
}
const lowest = () => screen.findByRole('region', { name: 'Lowest balance' })

describe('plans', () => {
  test('a recurring item can be added, edited and deleted', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/plans')
    await user.click(await screen.findByRole('link', { name: '+ Recurring' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText(/Type a description/)).toBeInTheDocument()
    expect(screen.getByText('Enter a day from 1 to 31.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Description'), 'Rent')
    await user.type(screen.getByLabelText('Amount (₱)'), '2,480')
    await user.type(screen.getByLabelText('Day of the month'), '31')
    await user.type(screen.getByLabelText('End date (optional)'), '2027-02-15')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Day 31, ends 15 Feb 2027')).toBeInTheDocument()
    expect(screen.getByText('Next: 31 Dec 2026')).toBeInTheDocument()
    expect(fake.plans.recurring).toMatchObject([
      { description: 'Rent', dayOfMonth: 31, direction: 'out', amountCentavos: 248000, startDate: null },
    ])

    await user.click(screen.getByRole('link', { name: 'Edit Rent' }))
    await user.clear(screen.getByLabelText('Amount (₱)'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('No amount')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Edit Rent' }))
    await user.click(screen.getByRole('button', { name: 'Delete item' }))
    expect(fake.plans.recurring).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(await screen.findByText(/Add bills or income that repeat/)).toBeInTheDocument()
    expect(fake.plans.recurring).toEqual([])
  })

  test('overdue comes first, then the next date, and only urgent items show their actions', async () => {
    const newItem = { ...rent, createdAt: '2026-12-23T00:00:00Z' }
    const recurring = [
      { ...newItem, id: 'phone', description: 'Phone', dayOfMonth: 3 },
      { ...rent, id: 'water', description: 'Water', dayOfMonth: 20 },
      { ...newItem, id: 'pay', description: 'Pay', dayOfMonth: 31 },
    ]
    open(createFakeApi({ settings, plans: { recurring } }), '/plans')
    const region = await screen.findByRole('region', { name: 'Recurring' })
    const order = [...region.querySelectorAll('.line-name')].map((name) => name.textContent)
    expect(order).toEqual(['Water', 'Pay', 'Phone'])

    const skip = (name: string) => screen.getByRole('button', { name: `Skip this month: ${name}` })
    expect(skip('Water, 20 Dec 2026')).toBeVisible()
    expect(skip('Pay, 31 Dec 2026')).toBeVisible()
    expect(skip('Phone, 3 Jan 2027')).not.toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit Phone' })).not.toBeVisible()
    // The next month of an overdue item is kept, but tucked away.
    expect(skip('Water, 20 Jan 2027')).not.toBeVisible()
  })

  test('a one-time item without a date is listed as not counted', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/plans/one-time/new')
    await user.type(await screen.findByLabelText('Description'), 'Tuition')
    await user.type(screen.getByLabelText('Amount (₱)'), '1350')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(await screen.findByRole('link', { name: 'Outlook' }))
    const region = await screen.findByRole('region', { name: 'Not counted' })
    expect(region).toHaveTextContent('Tuition-₱1,350.00No date')
  })

  test('a failed save keeps what was typed', async () => {
    const fake = createFakeApi({ settings })
    const user = open(fake, '/plans/one-time/new')
    await user.type(await screen.findByLabelText('Description'), 'Tuition')
    fake.failing = true
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved')
    expect(screen.getByLabelText('Description')).toHaveValue('Tuition')
  })
})

describe('outlook', () => {
  test('warns when the balance goes below zero, with the date', async () => {
    const big = { ...gift, direction: 'out' as const, dueDate: '2027-01-18', amountCentavos: 1500000 }
    open(createFakeApi({ settings, plans: { oneTime: [big] } }), '/outlook')
    expect(await lowest()).toHaveTextContent(
      'Warning: your balance would go below zeroLowest balance: -₱5,000.00 on 18 Jan 2027',
    )
    expect(screen.getByRole('row', { name: /^January/ })).toHaveTextContent('₱15,000.00-₱5,000.00')
  })

  test('with a reserve it shows the usable balance and names the reserve', async () => {
    const fake = createFakeApi({ settings, plans: { recurring: [rent] } })
    const user = open(fake, '/settings')
    await user.type(await screen.findByLabelText('Reserved amount (₱, optional)'), '5,000')
    await user.click(screen.getByLabelText('2 months'))
    await user.click(screen.getByRole('button', { name: 'Save outlook settings' }))
    await screen.findByText('Outlook settings saved.')
    expect(fake.settings).toMatchObject({ reservedCentavos: 500000, outlookMonths: 2 })

    await user.click(screen.getByRole('link', { name: 'Outlook' }))
    // 10,000 less 5,000 reserved, less December (overdue), January and February.
    expect(await lowest()).toHaveTextContent(
      'Warning: you would dip into your reserveLowest usable balance: -₱4,000.00 on 5 Feb 2027',
    )
    expect(screen.getByText('23 Dec 2026 to 22 Feb 2027')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Ending usable balance' })).toBeInTheDocument()
    expect(screen.queryByText(/below zero/)).not.toBeInTheDocument()
  })

  test('an overdue payment says to link it if it is already logged', async () => {
    const fake = createFakeApi({
      settings,
      entries: [lunch, allowance],
      plans: { recurring: [{ ...rent, endDate: '2026-12-31' }] },
    })
    const user = open(fake, '/outlook')
    const region = await screen.findByRole('region', { name: 'Overdue' })
    expect(region).toHaveTextContent('otherwise it is counted twice')
    expect(await lowest()).toHaveTextContent('₱6,815.00 on 23 Dec 2026')

    await user.click(within(region).getByRole('link', { name: 'Link that entry' }))
    // The allowance is money received, so it is not offered.
    expect(screen.queryByLabelText(/Allowance/)).not.toBeInTheDocument()
    await user.click(screen.getByLabelText(/Jollibee/))
    await user.click(screen.getByRole('button', { name: 'Link entry' }))

    expect(await lowest()).toHaveTextContent('₱9,815.00 on 23 Dec 2026')
    expect(screen.queryByRole('region', { name: 'Overdue' })).not.toBeInTheDocument()
    expect(fake.entries).toHaveLength(2)
  })

  test('a month can be skipped and the skip undone', async () => {
    const fake = createFakeApi({ settings, plans: { recurring: [rent] } })
    const user = open(fake, '/outlook')
    await user.click(await screen.findByRole('button', { name: 'Skip this month: Rent, 5 Dec 2026' }))
    const region = await screen.findByRole('region', { name: 'Not counted' })
    expect(region).toHaveTextContent('Skipped · 5 Dec 2026')
    expect(screen.queryByRole('region', { name: 'Overdue' })).not.toBeInTheDocument()
    expect(fake.plans.matches).toMatchObject([{ recurringItemId: 'rent', entryId: null }])

    await user.click(within(region).getByRole('button', { name: /^Undo/ }))
    expect(await screen.findByRole('region', { name: 'Overdue' })).toBeInTheDocument()
    expect(fake.plans.matches).toEqual([])
  })

  test('Plans also says to link an overdue payment that is already logged', async () => {
    open(createFakeApi({ settings, plans: { recurring: [rent] } }), '/plans')
    expect(await screen.findByText(/otherwise it is counted twice/)).toBeInTheDocument()
  })

  test('an upcoming month can be skipped from Plans, but a one-time item cannot', async () => {
    const newRent = { ...rent, createdAt: '2026-12-23T00:00:00Z' }
    const user = open(createFakeApi({ settings, plans: { recurring: [newRent], oneTime: [gift] } }), '/plans')
    await user.click(await screen.findByRole('button', { name: 'Skip this month: Rent, 5 Jan 2027' }))
    expect(await screen.findByText('Next: 5 Feb 2027')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Skip this month: Gift/ })).not.toBeInTheDocument()
  })
})

test('home shows upcoming items, and marking one due today counts it once', async () => {
  const fake = createFakeApi({ settings, plans: { recurring: [rent], oneTime: [gift] } })
  const user = open(fake)
  const region = await screen.findByRole('region', { name: 'Upcoming' })
  expect(within(region).getByRole('link', { name: '1 overdue' })).toBeInTheDocument()
  await user.click(within(region).getByRole('link', { name: /Gift/ }))
  expect(screen.getByLabelText('Amount (₱)')).toHaveValue('950.00')

  // The reply is lost, so the owner tries again.
  fake.loseNextReply = true
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('alert')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await summary()).toHaveTextContent('Balance₱10,950.00')
  expect(screen.getByRole('region', { name: 'Upcoming' })).not.toHaveTextContent('Gift')
  expect(fake.entries).toMatchObject([{ type: 'received', party: 'Gift', amountCentavos: 95000 }])
  expect(fake.plans.matches).toHaveLength(1)

  await user.click(screen.getByRole('link', { name: 'Outlook' }))
  expect(await screen.findByRole('row', { name: /^December/ })).toHaveTextContent(
    // Opening, recurring in, overdue rent, one-time in, one-time out, ending.
    '₱10,950.00₱0.00₱3,000.00₱0.00₱0.00₱7,950.00',
  )
})

test('deleting a linked entry makes the planned item due again', async () => {
  const fake = createFakeApi({
    settings,
    entries: [lunch],
    plans: {
      recurring: [rent],
      matches: [
        { id: 'm', recurringItemId: 'rent', oneTimeItemId: null, dueDate: '2026-12-05', entryId: 'lunch' },
      ],
    },
  })
  const user = open(fake, '/entry/lunch')
  expect(await screen.findByText(/settles a planned item/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Received')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Delete entry' }))
  await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
  await user.click(await screen.findByRole('link', { name: '1 overdue' }))
  expect(await screen.findByRole('region', { name: 'Overdue' })).toHaveTextContent('Rent')
})
