// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { describe, expect, test } from 'vitest'
import { createSupabaseApi } from './supabaseApi.ts'

/** Answers like a server that never returns more than two rows at a time. */
function connect(ids: string[]) {
  const answer = async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const after = url.searchParams.get('id')?.replace('gt.', '') ?? ''
    const rows = ids
      .filter((id) => id > after)
      .slice(0, 2)
      .map((id) => ({
        id,
        type: 'received',
        amount_centavos: 100,
        entry_date: '2026-12-23',
        party: '',
        category: null,
        method: 'cash',
        note: '',
        created_at: '2026-12-23T00:00:00Z',
      }))
    return new Response(JSON.stringify(rows), {
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return createSupabaseApi(
    createClient('https://example.supabase.co', 'test-key', {
      global: { fetch: answer },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  )
}

test('keeps loading until every entry has arrived', async () => {
  const entries = await connect(['a', 'b', 'c', 'd', 'e']).listEntries()
  expect(entries.map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  expect(entries[0]).toMatchObject({ amountCentavos: 100, date: '2026-12-23' })
})

test('handles having no entries', async () => {
  expect(await connect([]).listEntries()).toEqual([])
})

test('marking as paid sends the entry and its link in one request', async () => {
  const requests: { path: string; body: unknown }[] = []
  let reply = () => new Response('[]', { status: 200 })
  const api = createSupabaseApi(
    createClient('https://example.supabase.co', 'test-key', {
      global: {
        fetch: async (input, init) => {
          const url = new URL(input instanceof Request ? input.url : input)
          requests.push({ path: url.pathname, body: JSON.parse(String(init?.body)) })
          return reply()
        },
      },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  )
  const entry = {
    id: 'e',
    type: 'spent' as const,
    amountCentavos: 14000,
    date: '2026-12-23',
    party: 'Phone',
    category: 'Bills',
    method: 'cash' as const,
    note: '',
  }
  const match = { id: 'm', recurringItemId: 'r', oneTimeItemId: null, dueDate: '2026-12-03', entryId: 'e' }

  reply = () =>
    Response.json({ id: 'e', type: 'spent', amount_centavos: 14000, entry_date: '2026-12-23' })
  expect(await api.addMatchedEntry(entry, match)).toMatchObject({ id: 'e', amountCentavos: 14000 })
  expect(requests).toEqual([
    {
      path: '/rest/v1/rpc/add_matched_entry',
      body: {
        new_entry: expect.objectContaining({ id: 'e', amount_centavos: 14000, entry_date: '2026-12-23' }),
        new_match: {
          id: 'm',
          recurring_item_id: 'r',
          one_time_item_id: null,
          due_date: '2026-12-03',
          entry_id: 'e',
        },
      },
    },
  ])

  reply = () => Response.json({ code: '23505', message: 'duplicate key' }, { status: 409 })
  await expect(api.addMatch(match)).rejects.toThrow(/already marked/)
})

describe('receipts', () => {
  const PATH = 'null/e.jpg'
  const row = { id: 'e', type: 'spent', amount_centavos: 14000, entry_date: '2026-12-23', photo_path: PATH }
  const entry = {
    id: 'e',
    type: 'spent' as const,
    amountCentavos: 14000,
    date: '2026-12-23',
    party: 'Store',
    category: 'Food',
    method: 'cash' as const,
    note: '',
  }
  const scan = { entry, items: [], photo: new Blob(['x'], { type: 'image/jpeg' }), match: null }
  const savedEntry = { ...entry, photoPath: PATH, createdAt: '' }

  /** Answers each "METHOD /path" with the given reply, and lists what was asked. */
  function serve(replies: Record<string, () => Response>) {
    const calls: string[] = []
    const api = createSupabaseApi(
      createClient('https://example.supabase.co', 'test-key', {
        global: {
          fetch: async (input, init) => {
            const { pathname } = new URL(input instanceof Request ? input.url : input)
            const call = `${init?.method ?? 'GET'} ${pathname.replace(/^\/(rest|storage|functions)\/v1/, '')}`
            calls.push(call)
            const reply = Object.entries(replies).find(([start]) => call.startsWith(start))
            if (!reply) throw new Error(`Unexpected ${call}`)
            return reply[1]()
          },
        },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    )
    return { api, calls }
  }
  const offline = () => {
    throw new TypeError('Failed to fetch')
  }
  const storageError = (statusCode: string) => () =>
    Response.json({ statusCode, error: 'x', message: 'x' }, { status: 400 })
  const none = () => new Response(null, { status: 204 })

  test('uploads the photo before saving the entry', async () => {
    const { api, calls } = serve({
      'POST /object': () => Response.json({ Key: 'x', Id: 'x' }),
      'POST /rpc': () => Response.json(row),
    })
    expect(await api.saveScan(scan)).toMatchObject({ id: 'e', photoPath: PATH })
    expect(calls).toEqual([expect.stringContaining('POST /object/receipts/'), 'POST /rpc/save_scanned_entry'])
  })

  test('saving again carries on when the photo is already stored', async () => {
    const { api } = serve({ 'POST /object': storageError('409'), 'POST /rpc': () => Response.json(row) })
    expect(await api.saveScan(scan)).toMatchObject({ id: 'e' })
  })

  test('saves no entry when the photo is refused', async () => {
    const { api, calls } = serve({ 'POST /object': storageError('413') })
    await expect(api.saveScan(scan)).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })

  test('deletes the photo before the entry', async () => {
    const { api, calls } = serve({
      'GET /entries': () => Response.json([{ photo_path: PATH }]),
      'DELETE /object': () => Response.json([{ name: PATH }]),
      'DELETE /entries': none,
    })
    await api.deleteEntry('e')
    expect(calls).toEqual(['GET /entries', 'DELETE /object/receipts', 'DELETE /entries'])
  })

  test('deletes the entry when its photo is already gone', async () => {
    const { api, calls } = serve({
      'GET /entries': () => Response.json([{ photo_path: PATH }]),
      'DELETE /object': () => Response.json([]),
      'DELETE /entries': none,
    })
    await api.deleteEntry('e')
    expect(calls).toContain('DELETE /entries')
  })

  test('keeps the entry when its photo could not be deleted', async () => {
    const { api, calls } = serve({
      'GET /entries': () => Response.json([{ photo_path: PATH }]),
      'DELETE /object': offline,
    })
    await expect(api.deleteEntry('e')).rejects.toThrow()
    expect(calls).not.toContain('DELETE /entries')
  })

  test('an entry without a photo is deleted without asking storage', async () => {
    const { api, calls } = serve({
      'GET /entries': () => Response.json([{ photo_path: null }]),
      'DELETE /entries': none,
    })
    await api.deleteEntry('e')
    expect(calls).toHaveLength(2)
  })

  test('giving up on a failed save deletes the photo', async () => {
    const { api, calls } = serve({
      'GET /entries': () => Response.json([]),
      'DELETE /object': () => Response.json([]),
    })
    expect(await api.discardScan('e')).toEqual({ wasSaved: false })
    expect(calls).toContain('DELETE /object/receipts')
  })

  test('giving up keeps the photo if the entry was saved after all', async () => {
    const { api, calls } = serve({ 'GET /entries': () => Response.json([{ id: 'e' }]) })
    expect(await api.discardScan('e')).toEqual({ wasSaved: true })
    expect(calls).toHaveLength(1)
  })

  test('opens the photo through a link that lasts a minute', async () => {
    const { api } = serve({
      'GET /entry_items': () => Response.json([{ name: 'Egg', quantity: 1, amount_centavos: 5 }]),
      'POST /object/sign': () => Response.json({ signedURL: '/object/sign/receipts/x?token=t' }),
    })
    expect(await api.getReceipt(savedEntry)).toEqual({
      items: [{ name: 'Egg', quantity: 1, amountCentavos: 5 }],
      photoUrl: expect.stringContaining('token=t'),
    })
  })

  test('a missing photo gives no link, but a lost connection is an error', async () => {
    const items = () => Response.json([])
    const missing = serve({ 'GET /entry_items': items, 'POST /object/sign': storageError('404') })
    expect(await missing.api.getReceipt(savedEntry)).toEqual({ items: [], photoUrl: null })
    const down = serve({ 'GET /entry_items': items, 'POST /object/sign': offline })
    await expect(down.api.getReceipt(savedEntry)).rejects.toThrow()
  })

  test('says so when the daily limit is reached', async () => {
    const { api } = serve({
      'POST /read-receipt': () => Response.json({ error: 'daily_limit' }, { status: 429 }),
    })
    await expect(api.readReceipt(scan.photo)).rejects.toThrow(/all 50 scans/)
  })
})
