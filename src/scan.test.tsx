import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App.tsx'
import { FriendlyError } from './data/api.ts'
import { goBack } from './lib/back.ts'
import { onRestoredPhoto, pickPhoto } from './lib/camera.ts'
import { shrinkPhoto } from './lib/photo.ts'
import type { ReceiptReading } from './lib/receipt.ts'
import type { Entry, OneTimeItem, Settings } from './lib/types.ts'
import { createFakeApi } from './test/fakeApi.ts'

vi.mock('./lib/camera.ts')
vi.mock('./lib/photo.ts')

const settings: Settings = {
  startingBalanceCentavos: 1000000,
  startingBalanceDate: '2026-12-10',
  categories: ['Food', 'Health'],
  reservedCentavos: 0,
  outlookMonths: 3,
}
const clear: ReceiptReading = {
  store: 'Mercury Drug',
  date: '2026-12-20',
  dateChoices: [],
  totalCentavos: 125050,
  category: 'Health',
  items: [{ name: 'Biogesic', quantity: 2, amountCentavos: 125050 }],
  doubtful: {},
}
const earlier: Entry = {
  id: 'earlier',
  type: 'spent',
  amountCentavos: 125050,
  date: '2026-12-20',
  party: 'MERCURY DRUG',
  category: 'Health',
  method: 'cash',
  note: '',
  photoPath: null,
  createdAt: '2026-12-20T01:00:00Z',
}
const medicine: OneTimeItem = {
  id: 'medicine',
  description: 'Medicine',
  dueDate: '2026-12-22',
  direction: 'out',
  amountCentavos: 125050,
  notes: '',
  createdAt: '2026-12-01T00:00:00Z',
}

type Fake = ReturnType<typeof createFakeApi>
const button = (name: string | RegExp) => screen.getByRole('button', { name })

async function scan(reading: ReceiptReading | Error | null, start: Partial<Parameters<typeof createFakeApi>[0]> = {}) {
  const fake = createFakeApi({ settings, ...start })
  fake.reading = reading
  window.location.hash = '/'
  render(<App api={fake.api} />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('link', { name: 'Scan' }))
  await user.click(button('Take photo'))
  return { fake, user }
}
const onCheck = () => screen.findByRole('heading', { name: 'Check the receipt' })
const onHome = () => screen.findByRole('region', { name: 'Summary' })
const save = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(button('Save'))
}
const nothingStored = (fake: Fake) => {
  expect(fake.entries).toEqual([])
  expect(fake.photos.size).toBe(0)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T04:00:00Z') })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  vi.mocked(pickPhoto).mockResolvedValue(new Blob(['original']))
  vi.mocked(shrinkPhoto).mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('nothing is stored until Save, then the entry, items and photo are', async () => {
  const { fake, user } = await scan(clear)
  await onCheck()
  expect(screen.getByRole('img', { name: 'Receipt' })).toHaveAttribute('src', 'blob:photo')
  expect(screen.getByLabelText('Total (₱)')).toHaveValue('1250.50')
  expect(screen.getByLabelText('Item 1 Name')).toHaveValue('Biogesic')
  expect(screen.queryByText(/highlighted/)).not.toBeInTheDocument()
  nothingStored(fake)

  await user.click(screen.getByLabelText('GCash'))
  await save(user)
  await onHome()
  expect(fake.entries).toMatchObject([
    { type: 'spent', amountCentavos: 125050, date: '2026-12-20', party: 'Mercury Drug', category: 'Health', method: 'gcash' },
  ])
  const [{ id }] = fake.entries
  expect(fake.photos.has(id)).toBe(true)
  expect(fake.items.get(id)).toEqual(clear.items)
})

test('a photo can be chosen, and backing out changes nothing', async () => {
  vi.mocked(pickPhoto).mockResolvedValue(null)
  const { user } = await scan(clear)
  await user.click(button('Choose a photo'))
  expect(vi.mocked(pickPhoto).mock.calls).toEqual([['camera'], ['library']])
  expect(button('Take photo')).toBeInTheDocument()
})

test('a camera problem is explained, and choosing or typing is still offered', async () => {
  vi.mocked(pickPhoto).mockRejectedValue(new Error('The camera could not be opened.'))
  const { fake, user } = await scan(clear)
  expect(await screen.findByRole('alert')).toHaveTextContent('The camera could not be opened.')
  expect(button('Take photo')).toBeInTheDocument()
  expect(button('Choose a photo')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Type it instead' }))
  expect(await screen.findByRole('heading', { name: 'I spent' })).toBeInTheDocument()
  nothingStored(fake)
})

test('a photo recovered after Android closed the app is read as usual', async () => {
  vi.mocked(onRestoredPhoto).mockImplementationOnce((receive) => {
    receive(async () => new Blob(['original']))
    return () => {}
  })
  const fake = createFakeApi({ settings })
  fake.reading = clear
  window.location.hash = '/scan'
  render(<App api={fake.api} />)
  await onCheck()
  expect(screen.getByLabelText('Total (₱)')).toHaveValue('1250.50')
  nothingStored(fake)
})

test('back on the check screen leaves like Cancel, cleaning up after a failed save', async () => {
  const { fake, user } = await scan(clear)
  await onCheck()
  const discard = vi.spyOn(fake.api, 'discardScan')
  vi.spyOn(fake.api, 'saveScan').mockRejectedValue(new Error('offline'))
  await save(user)
  await screen.findByText(/Not saved/)
  act(() => void goBack())
  await onHome()
  expect(discard).toHaveBeenCalledOnce()
})

test('a file that is not a photo is explained', async () => {
  vi.mocked(shrinkPhoto).mockRejectedValue(new Error('no'))
  await scan(clear)
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened as a photo')
})

test('unread fields are empty and highlighted, and a highlight does not block saving', async () => {
  const { fake, user } = await scan({
    ...clear,
    store: '',
    totalCentavos: null,
    doubtful: { store: 'Could not be read.', total: 'Could not be read.' },
  })
  await onCheck()
  const total = screen.getByLabelText('Total (₱)')
  expect(total).toHaveValue('')
  expect(total).toHaveAccessibleDescription('Could not be read.')
  await save(user)
  expect(await screen.findByText(/Enter an amount above zero/)).toBeInTheDocument()
  nothingStored(fake)

  await user.type(total, '90')
  await save(user)
  await onHome()
  expect(fake.entries).toMatchObject([{ party: '', amountCentavos: 9000 }])
})

test('a total that fails the check says why, and can still be saved', async () => {
  const { fake, user } = await scan({ ...clear, doubtful: { total: 'The items add up to ₱1,000.00.' } })
  await onCheck()
  expect(screen.getByLabelText('Total (₱)')).toHaveAccessibleDescription(/add up/)
  await save(user)
  await onHome()
  expect(fake.entries).toHaveLength(1)
})

test('with two possible dates, one must be picked before saving', async () => {
  const { fake, user } = await scan({
    ...clear,
    date: null,
    dateChoices: ['2026-03-04', '2026-04-03'],
    doubtful: { date: 'Printed as 03/04/2026.' },
  })
  await onCheck()
  expect(screen.getByLabelText('Date')).toHaveValue('')
  await save(user)
  expect(await screen.findByText('Choose a date.')).toBeInTheDocument()
  nothingStored(fake)

  await user.click(button('3 Apr 2026'))
  expect(button('3 Apr 2026')).toHaveAttribute('aria-pressed', 'true')
  expect(button('4 Mar 2026')).toHaveAttribute('aria-pressed', 'false')
  await save(user)
  await onHome()
  expect(fake.entries).toMatchObject([{ date: '2026-04-03' }])
})

test('text on a receipt is shown as text, never as page code', async () => {
  await scan({ ...clear, store: '<img src=x onerror=alert(1)>', items: [{ name: '<b>x</b>', quantity: null, amountCentavos: null }] })
  await onCheck()
  expect(screen.getByLabelText('Store (optional)')).toHaveValue('<img src=x onerror=alert(1)>')
  expect(screen.getAllByRole('img')).toHaveLength(1)
  expect(document.querySelector('b')).toBeNull()
})

test('the same store, date and total gives a warning, and can still be saved', async () => {
  const { fake, user } = await scan(clear, { entries: [earlier] })
  await onCheck()
  expect(screen.getByRole('alert')).toHaveTextContent('saved this already')
  await user.type(screen.getByLabelText('Store (optional)'), ' 2')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Store (optional)'), '{Backspace}{Backspace}')
  await save(user)
  await onHome()
  expect(fake.entries).toHaveLength(2)
})

describe('planned items', () => {
  test('are not linked unless asked', async () => {
    const { fake, user } = await scan(clear, { plans: { oneTime: [medicine] } })
    await onCheck()
    expect(screen.getByRole('radio', { name: 'No' })).toBeChecked()
    await save(user)
    await onHome()
    expect(fake.plans.matches).toEqual([])
  })

  test('are linked so they are not counted twice', async () => {
    const { fake, user } = await scan(clear, { plans: { oneTime: [medicine] } })
    await onCheck()
    await user.click(screen.getByRole('radio', { name: /Medicine · due 22 Dec 2026/ }))
    await save(user)
    await onHome()
    expect(fake.plans.matches).toMatchObject([
      { oneTimeItemId: 'medicine', dueDate: '2026-12-22', entryId: fake.entries[0].id },
    ])
  })
})

describe('when reading does not work', () => {
  test.each([
    ['fails', new TypeError('Failed to fetch'), 'Could not read this receipt.'],
    ['reaches the daily limit', new FriendlyError('You have used all 50 scans for today.'), 'all 50 scans'],
    ['finds nothing', { ...clear, store: '', date: null, totalCentavos: null, items: [] }, 'Could not read this receipt.'],
  ])('and it %s, the entry can be typed and keeps the photo', async (_name, reading, message) => {
    const { fake, user } = await scan(reading)
    await onCheck()
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    await user.type(screen.getByLabelText('Total (₱)'), '90')
    await user.click(screen.getByLabelText('Food'))
    await save(user)
    await onHome()
    expect(fake.entries).toMatchObject([{ amountCentavos: 9000, date: '2026-12-23' }])
    expect(fake.photos.has(fake.entries[0].id)).toBe(true)
  })

  test('typing instead ignores an answer that comes later', async () => {
    let answer = (_reading: ReceiptReading) => {}
    const fake = createFakeApi({ settings })
    fake.api.readReceipt = () => new Promise((resolve) => (answer = resolve))
    window.location.hash = '/scan'
    render(<App api={fake.api} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Take photo' }))
    await user.click(await screen.findByRole('button', { name: 'Type it instead' }))
    await user.type(screen.getByLabelText('Total (₱)'), '5')
    answer(clear)
    await waitFor(() => expect(screen.getByLabelText('Total (₱)')).toHaveValue('5'))
  })
})

describe('when saving fails', () => {
  test('everything stays, and trying again saves it once', async () => {
    const { fake, user } = await scan(clear)
    await onCheck()
    fake.loseNextReply = true
    await save(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('still here')
    await save(user)
    await onHome()
    expect(fake.entries).toHaveLength(1)
  })

  test.each(['Cancel', 'Retake'])('%s then deletes the photo that was uploaded', async (name) => {
    const { fake, user } = await scan(clear)
    await onCheck()
    fake.failAfterPhoto = true
    await save(user)
    await screen.findByRole('alert')
    expect(fake.photos.size).toBe(1)
    await user.click(button(name))
    await (name === 'Cancel' ? onHome() : screen.findByRole('button', { name: 'Take photo' }))
    nothingStored(fake)
  })

  test('cancelling keeps the photo if the entry was saved after all, and says so', async () => {
    const { fake, user } = await scan(clear)
    await onCheck()
    fake.loseNextReply = true
    await save(user)
    await screen.findByRole('alert')
    await user.click(button('Cancel'))
    expect(await screen.findByText(/was saved after all/)).toBeInTheDocument()
    expect(fake.photos.size).toBe(1)
    expect(await screen.findByText('Mercury Drug')).toBeInTheDocument()
  })

  test('cancelling still works offline', async () => {
    const { fake, user } = await scan(clear)
    await onCheck()
    fake.failing = true
    await save(user)
    await screen.findByRole('alert')
    await user.click(button('Cancel'))
    await onHome()
  })
})

test('cancelling before saving stores nothing', async () => {
  const { fake, user } = await scan(clear)
  await onCheck()
  await user.click(button('Cancel'))
  await onHome()
  nothingStored(fake)
})

describe('a saved receipt', () => {
  async function open() {
    const { fake, user } = await scan(clear)
    await onCheck()
    await save(user)
    await user.click(await screen.findByRole('link', { name: /Mercury Drug/ }))
    await screen.findByRole('heading', { name: 'Edit entry' })
    return { fake, user }
  }

  test('shows its photo and items', async () => {
    await open()
    expect(await screen.findByRole('img', { name: 'Receipt' })).toHaveAttribute('src', 'https://example.com/photo.jpg')
    const items = screen.getByRole('list', { name: 'Items' })
    expect(within(items).getByText('₱1,250.50')).toBeInTheDocument()
  })

  test('says when a photo cannot be shown', async () => {
    await open()
    fireEvent.error(await screen.findByRole('img', { name: 'Receipt' }))
    expect(screen.getByText('Photo not available')).toBeInTheDocument()
  })

  test('is deleted with its photo', async () => {
    const { fake, user } = await open()
    await user.click(button('Delete entry'))
    expect(screen.getByText(/receipt photo is deleted too/)).toBeInTheDocument()
    await user.click(button('Yes, delete'))
    await onHome()
    nothingStored(fake)
  })

  test('can be opened and deleted when its photo is already gone', async () => {
    const gone = { ...earlier, photoPath: 'owner/earlier.jpg' }
    const fake = createFakeApi({ settings, entries: [gone] })
    window.location.hash = '/entry/earlier'
    render(<App api={fake.api} />)
    const user = userEvent.setup()
    expect(await screen.findByText('Photo not available')).toBeInTheDocument()
    await user.click(button('Delete entry'))
    await user.click(button('Yes, delete'))
    await onHome()
    expect(fake.entries).toEqual([])
  })
})
