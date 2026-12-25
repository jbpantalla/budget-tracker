import { FriendlyError, type Api } from '../data/api.ts'
import type { ReceiptItem, ReceiptReading } from '../lib/receipt.ts'
import type { Entry, Plans, Settings } from '../lib/types.ts'

export const PASSWORD = 'right-password'

/** Keeps records in memory. Set `failing` to act as if the internet is down. */
export function createFakeApi(start: {
  signedIn?: boolean
  settings?: Settings | null
  entries?: Entry[]
  plans?: Partial<Plans>
}) {
  let userId: string | null = start.signedIn === false ? null : 'owner'
  let settings = start.settings ?? null
  let entries = start.entries ?? []
  let plans: Plans = { recurring: [], oneTime: [], matches: [], ...start.plans }
  let clock = 0
  /** By entry id. A photo can be here before its entry is saved, or be gone after. */
  const photos = new Set<string>()
  const items = new Map<string, ReceiptItem[]>()
  const listeners = new Set<(userId: string | null) => void>()

  function changeUser(next: string | null) {
    userId = next
    for (const listener of listeners) listener(next)
  }

  function check() {
    if (fake.failing) throw new TypeError('Failed to fetch')
  }

  function save(input: Parameters<Api['addEntry']>[0]): Entry {
    clock += 1
    const createdAt =
      entries.find((entry) => entry.id === input.id)?.createdAt ??
      `2026-12-23T04:00:${String(clock).padStart(2, '0')}Z`
    const photoPath = photos.has(input.id) ? `owner/${input.id}.jpg` : null
    const saved = { ...input, photoPath, createdAt }
    entries = [...entries.filter((entry) => entry.id !== input.id), saved]
    return saved
  }

  function loseReply() {
    if (!fake.loseNextReply) return
    fake.loseNextReply = false
    throw new TypeError('Failed to fetch')
  }

  /** Like the database, keeps the first created time when an item is saved again. */
  function put<T extends { id: string; createdAt: string }>(all: T[], input: Omit<T, 'createdAt'>) {
    const createdAt = all.find((item) => item.id === input.id)?.createdAt ?? '2026-12-23T04:00:00Z'
    const saved = { ...input, createdAt } as T
    return { saved, all: [...all.filter((item) => item.id !== input.id), saved] }
  }
  const putRecurring: Api['addRecurring'] = async (item) => {
    check()
    const { saved, all } = put(plans.recurring, item)
    plans = { ...plans, recurring: all }
    return saved
  }
  const putOneTime: Api['addOneTime'] = async (item) => {
    check()
    const { saved, all } = put(plans.oneTime, item)
    plans = { ...plans, oneTime: all }
    return saved
  }
  const putMatch = (match: Plans['matches'][number]) => {
    plans = { ...plans, matches: [...plans.matches.filter((m) => m.id !== match.id), match] }
  }
  const dropMatches = (drop: (match: Plans['matches'][number]) => boolean) => {
    plans = { ...plans, matches: plans.matches.filter((match) => !drop(match)) }
  }

  const fake = {
    failing: false,
    /** Stores the photo, then acts as if the internet went down. */
    failAfterPhoto: false,
    /** What the server says about the next photo. */
    reading: null as ReceiptReading | Error | null,
    photos,
    items,
    /** Saves the next entry but loses the reply, as a dropped connection can. */
    loseNextReply: false,
    get entries() {
      return entries
    },
    get plans() {
      return plans
    },
    get settings() {
      return settings
    },
    /** Changes the stored entries behind the page's back, like another device. */
    setEntries(next: Entry[]) {
      entries = next
    },
    api: {
      onAuthChange(listener) {
        listeners.add(listener)
        listener(userId)
        return () => listeners.delete(listener)
      },
      async signIn(_email, password) {
        check()
        if (password !== PASSWORD) {
          throw new FriendlyError('That email and password do not match. Try again.')
        }
        changeUser('owner')
      },
      async signOut() {
        check()
        changeUser(null)
      },
      async getSettings() {
        check()
        return settings
      },
      async createSettings(next) {
        check()
        settings = next
        return next
      },
      async updateSettings(next) {
        check()
        settings = next
        return next
      },
      async listEntries() {
        check()
        return entries
      },
      async addEntry(entry) {
        check()
        const saved = save(entry)
        loseReply()
        return saved
      },
      async updateEntry(entry) {
        check()
        return save(entry)
      },
      async deleteEntry(id) {
        check()
        photos.delete(id)
        entries = entries.filter((entry) => entry.id !== id)
        dropMatches((match) => match.entryId === id)
      },
      async listPlans() {
        check()
        return plans
      },
      addRecurring: putRecurring,
      updateRecurring: putRecurring,
      async deleteRecurring(id) {
        check()
        plans = { ...plans, recurring: plans.recurring.filter((item) => item.id !== id) }
        dropMatches((match) => match.recurringItemId === id)
      },
      addOneTime: putOneTime,
      updateOneTime: putOneTime,
      async deleteOneTime(id) {
        check()
        plans = { ...plans, oneTime: plans.oneTime.filter((item) => item.id !== id) }
        dropMatches((match) => match.oneTimeItemId === id)
      },
      async addMatch(match) {
        check()
        putMatch(match)
      },
      async addMatchedEntry(entry, match) {
        check()
        const saved = save(entry)
        putMatch(match)
        loseReply()
        return saved
      },
      async deleteMatch(id) {
        check()
        dropMatches((match) => match.id === id)
      },
      async readReceipt(): Promise<ReceiptReading> {
        check()
        if (!fake.reading || fake.reading instanceof Error) throw fake.reading ?? new Error('failed')
        return fake.reading
      },
      async saveScan(scan) {
        check()
        photos.add(scan.entry.id)
        if (fake.failAfterPhoto) throw new TypeError('Failed to fetch')
        const saved = save(scan.entry)
        items.set(saved.id, scan.items)
        if (scan.match) putMatch(scan.match)
        loseReply()
        return saved
      },
      async discardScan(entryId) {
        check()
        const wasSaved = entries.some((entry) => entry.id === entryId)
        if (!wasSaved) photos.delete(entryId)
        return { wasSaved }
      },
      async getReceipt(entry) {
        check()
        return {
          items: items.get(entry.id) ?? [],
          photoUrl: photos.has(entry.id) ? 'https://example.com/photo.jpg' : null,
        }
      },
    } satisfies Api,
  }
  return fake
}
