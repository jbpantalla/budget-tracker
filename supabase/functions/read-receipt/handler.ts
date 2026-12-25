import { todayInManila } from '../../../src/lib/dates.ts'
import { readAnswer } from '../../../src/lib/receipt.ts'
import { ALLOWED_ORIGINS } from './origins.ts'

/** Same as the storage limit. The website sends about 300 KB. */
const MAX_BYTES = 1024 * 1024

/** What a signed-in account can do, with its own access and nothing more. */
export interface Account {
  /** Uses up one of today's scans. False means none are left. */
  useScan(): Promise<boolean>
  categories(): Promise<string[]>
}

export interface Services {
  /** Null when the token does not belong to a signed-in account. */
  signedIn(token: string): Promise<Account | null>
  askAi(photo: Uint8Array, categories: string[]): Promise<unknown>
}

/** Stops reading as soon as the limit is passed. Null means too large. */
async function readBody(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return null
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request.body ?? []) {
    size += chunk.length
    if (size > MAX_BYTES) return null
    chunks.push(chunk)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.length
  }
  return bytes
}

/** Every JPEG starts with these bytes, whatever the sender calls the file. */
const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

export function createHandler({ signedIn, askAi }: Services) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('Origin') ?? ''
    if (!ALLOWED_ORIGINS.includes(origin)) return Response.json({ error: 'origin' }, { status: 403 })

    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers':
        request.headers.get('Access-Control-Request-Headers') ??
        'authorization, apikey, content-type, x-client-info',
      'Access-Control-Allow-Methods': 'POST',
      Vary: 'Origin, Access-Control-Request-Headers',
    }
    const refuse = (status: number, error: string) =>
      Response.json({ error }, { status, headers })

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return refuse(405, 'method')

    try {
      const token = /^Bearer (.+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1]
      const account = token && (await signedIn(token))
      if (!account) return refuse(401, 'signed_out')

      const photo = await readBody(request)
      if (!photo) return refuse(413, 'too_large')
      if (!isJpeg(photo)) return refuse(415, 'not_an_image')

      const categories = await account.categories()
      // Counted before asking, so failed readings use up the limit too.
      if (!(await account.useScan())) return refuse(429, 'daily_limit')

      const reading = readAnswer(await askAi(photo, categories), categories, todayInManila())
      return reading ? Response.json(reading, { headers }) : refuse(502, 'unreadable')
    } catch (error) {
      // Only the message: never the photo, the token or what the receipt says.
      console.error(error instanceof Error ? error.message : 'Unknown error')
      return refuse(502, 'failed')
    }
  }
}
