// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { askGemini } from './gemini.ts'
import { createHandler } from './handler.ts'
import { ALLOWED_ORIGINS } from './origins.ts'

const [SITE] = ALLOWED_ORIGINS
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const ANSWER = {
  store: 'Jollibee',
  date_text: '23 Dec 2026',
  total: '185.00',
  cash_tendered: null,
  change: null,
  category: 'Food',
  items: [],
  doubtful: [],
}

const askAi = vi.fn(async (_photo: Uint8Array, _categories: string[]): Promise<unknown> => ANSWER)
let scansLeft: number
const useScan = vi.fn(async () => scansLeft-- > 0)
const handler = createHandler({
  signedIn: async (token) =>
    token === 'good' ? { useScan, categories: async () => ['Food'] } : null,
  askAi,
})

function post(options: { body?: BodyInit; headers?: Record<string, string>; method?: string } = {}) {
  const { body = JPEG, headers, method = 'POST' } = options
  return handler(
    new Request('https://example.com', {
      method,
      body: method === 'POST' ? body : undefined,
      headers: { Origin: SITE, Authorization: 'Bearer good', ...headers },
    }),
  )
}

beforeEach(() => {
  scansLeft = 50
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

test('returns the checked reading to the site that asked', async () => {
  const response = await post()
  expect(response.status).toBe(200)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(SITE)
  expect(await response.json()).toMatchObject({ store: 'Jollibee', totalCentavos: 18500 })
  expect(askAi).toHaveBeenCalledWith(JPEG, ['Food'])
})

const tooLarge = new Uint8Array(1024 * 1024 + 1)
tooLarge.set(JPEG)
test.each([
  ['no sign-in', { headers: { Authorization: '' } }, 401, 'signed_out'],
  ['a sign-in that is not valid', { headers: { Authorization: 'Bearer bad' } }, 401, 'signed_out'],
  ['a file that is not an image', { body: '%PDF-1.7', headers: { 'Content-Type': 'image/jpeg' } }, 415, 'not_an_image'],
  ['an empty file', { body: '' }, 415, 'not_an_image'],
  ['an oversized file', { body: tooLarge }, 413, 'too_large'],
  ['a file that says it is oversized', { headers: { 'Content-Length': '9999999' } }, 413, 'too_large'],
  ['another method', { method: 'GET' }, 405, 'method'],
  ['another website', { headers: { Origin: 'https://evil.example' } }, 403, 'origin'],
  ['a lookalike website', { headers: { Origin: `${SITE}.evil.example` } }, 403, 'origin'],
  ['no website', { headers: { Origin: '' } }, 403, 'origin'],
])('refuses %s without using a scan or asking the AI', async (_name, options, status, error) => {
  const response = await post(options)
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual({ error })
  expect(useScan).not.toHaveBeenCalled()
  expect(askAi).not.toHaveBeenCalled()
})

test('stops reading an oversized file that does not say its size', async () => {
  let sent = 0
  const endless = new ReadableStream({
    pull(controller) {
      sent += 1
      controller.enqueue(new Uint8Array(256 * 1024))
    },
  })
  const response = await handler(
    new Request('https://example.com', {
      method: 'POST',
      body: endless,
      headers: { Origin: SITE, Authorization: 'Bearer good' },
      duplex: 'half',
    } as RequestInit),
  )
  expect(response.status).toBe(413)
  expect(sent).toBeLessThan(10)
})

test('the 51st scan of the day is refused before the AI is asked', async () => {
  for (let scan = 1; scan <= 50; scan++) expect((await post()).status).toBe(200)
  const response = await post()
  expect(response.status).toBe(429)
  expect(await response.json()).toEqual({ error: 'daily_limit' })
  expect(askAi).toHaveBeenCalledTimes(50)
})

test.each(ALLOWED_ORIGINS)('the browser may ask first from %s', async (origin) => {
  const response = await post({ method: 'OPTIONS', headers: { Origin: origin, Authorization: '' } })
  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
})

test('only the live site, localhost and the Android app are allowed', () => {
  expect(ALLOWED_ORIGINS).toEqual([
    'https://your-app.example.com',
    'http://localhost:5173',
    'https://localhost',
  ])
})

test('an answer that is not a reading is refused', async () => {
  askAi.mockResolvedValueOnce(['nonsense'])
  expect((await post()).status).toBe(502)
})

test('a failure gives no details away', async () => {
  askAi.mockRejectedValueOnce(new Error('Gemini answered 429: quota'))
  const response = await post()
  expect(response.status).toBe(502)
  expect(await response.json()).toEqual({ error: 'failed' })
})

const interaction = (text: string, status = 'completed') =>
  Response.json({
    status,
    steps: [
      { type: 'thought', summary: [] },
      { type: 'model_output', content: [{ type: 'text', text }] },
    ],
  })

test('asks Gemini not to keep the photo, and keeps the key out of the address and body', async () => {
  const send = vi.fn(async (_url: unknown, _init?: RequestInit) => interaction('{"store":"A"}'))
  expect(await askGemini('secret-key', JPEG, ['Food'], send as typeof fetch)).toEqual({ store: 'A' })
  const [url, init] = send.mock.calls[0]
  expect(String(url) + String(init!.body)).not.toContain('secret-key')
  const body = JSON.parse(String(init!.body))
  expect(body.store).toBe(false)
  expect(body.input[1]).toMatchObject({ mime_type: 'image/jpeg', data: '/9j/4AECAw==' })
})

test.each([
  ['an error', () => Response.json({ error: { message: 'quota' } }, { status: 429 })],
  ['a cut-off answer', () => interaction('{"store":', 'incomplete')],
  ['an answer that is not JSON', () => interaction('Sorry')],
])('%s from Gemini counts as a failure', async (_name, reply) => {
  await expect(askGemini('k', JPEG, [], (async () => reply()) as typeof fetch)).rejects.toThrow(/^Gemini /)
})
