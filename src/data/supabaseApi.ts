import { FunctionsHttpError, StorageApiError, type SupabaseClient } from '@supabase/supabase-js'
import type { ReceiptItem, ReceiptReading } from '../lib/receipt.ts'
import type {
  Entry,
  EntryInput,
  OneTimeItem,
  OneTimeItemInput,
  PlanMatch,
  RecurringItem,
  RecurringItemInput,
  Settings,
} from '../lib/types.ts'
import { FriendlyError, type Api } from './api.ts'

const SETTINGS_COLUMNS =
  'starting_balance_centavos, starting_balance_date, categories, reserved_centavos, outlook_months'
const ENTRY_COLUMNS =
  'id, type, amount_centavos, entry_date, party, category, method, note, photo_path, created_at'
const RECURRING_COLUMNS =
  'id, description, day_of_month, direction, amount_centavos, start_date, end_date, notes, created_at'
const ONE_TIME_COLUMNS = 'id, description, due_date, direction, amount_centavos, notes, created_at'
const MATCH_COLUMNS = 'id, recurring_item_id, one_time_item_id, due_date, entry_id'
const PAGE_SIZE = 1000
const PHOTOS = 'receipts'
const PHOTO_LINK_SECONDS = 60
/** Longer than the server gives the AI. */
const READ_TIMEOUT_MS = 75_000

interface SettingsRow {
  starting_balance_centavos: number
  starting_balance_date: string
  categories: string[]
  reserved_centavos: number
  outlook_months: number
}

interface EntryRow {
  id: string
  type: Entry['type']
  amount_centavos: number
  entry_date: string
  party: string
  category: string | null
  method: Entry['method']
  note: string
  photo_path: string | null
  created_at: string
}

interface ItemRow {
  name: string
  quantity: number | null
  amount_centavos: number | null
}

const toSettings = (row: SettingsRow): Settings => ({
  startingBalanceCentavos: row.starting_balance_centavos,
  startingBalanceDate: row.starting_balance_date,
  categories: row.categories,
  reservedCentavos: row.reserved_centavos,
  outlookMonths: row.outlook_months,
})

const fromSettings = (settings: Settings): SettingsRow => ({
  starting_balance_centavos: settings.startingBalanceCentavos,
  starting_balance_date: settings.startingBalanceDate,
  categories: settings.categories,
  reserved_centavos: settings.reservedCentavos,
  outlook_months: settings.outlookMonths,
})

const toEntry = (row: EntryRow): Entry => ({
  id: row.id,
  type: row.type,
  amountCentavos: row.amount_centavos,
  date: row.entry_date,
  party: row.party,
  category: row.category,
  method: row.method,
  note: row.note,
  photoPath: row.photo_path,
  createdAt: row.created_at,
})

const fromEntry = (entry: EntryInput): Omit<EntryRow, 'created_at' | 'photo_path'> => ({
  id: entry.id,
  type: entry.type,
  amount_centavos: entry.amountCentavos,
  entry_date: entry.date,
  party: entry.party,
  category: entry.category,
  method: entry.method,
  note: entry.note,
})

interface RecurringRow {
  id: string
  description: string
  day_of_month: number
  direction: RecurringItem['direction']
  amount_centavos: number | null
  start_date: string | null
  end_date: string | null
  notes: string
  created_at: string
}

interface OneTimeRow {
  id: string
  description: string
  due_date: string | null
  direction: OneTimeItem['direction']
  amount_centavos: number | null
  notes: string
  created_at: string
}

interface MatchRow {
  id: string
  recurring_item_id: string | null
  one_time_item_id: string | null
  due_date: string | null
  entry_id: string | null
}

const toRecurring = (row: RecurringRow): RecurringItem => ({
  id: row.id,
  description: row.description,
  dayOfMonth: row.day_of_month,
  direction: row.direction,
  amountCentavos: row.amount_centavos,
  startDate: row.start_date,
  endDate: row.end_date,
  notes: row.notes,
  createdAt: row.created_at,
})

const fromRecurring = (item: RecurringItemInput): Omit<RecurringRow, 'created_at'> => ({
  id: item.id,
  description: item.description,
  day_of_month: item.dayOfMonth,
  direction: item.direction,
  amount_centavos: item.amountCentavos,
  start_date: item.startDate,
  end_date: item.endDate,
  notes: item.notes,
})

const toOneTime = (row: OneTimeRow): OneTimeItem => ({
  id: row.id,
  description: row.description,
  dueDate: row.due_date,
  direction: row.direction,
  amountCentavos: row.amount_centavos,
  notes: row.notes,
  createdAt: row.created_at,
})

const fromOneTime = (item: OneTimeItemInput): Omit<OneTimeRow, 'created_at'> => ({
  id: item.id,
  description: item.description,
  due_date: item.dueDate,
  direction: item.direction,
  amount_centavos: item.amountCentavos,
  notes: item.notes,
})

const toMatch = (row: MatchRow): PlanMatch => ({
  id: row.id,
  recurringItemId: row.recurring_item_id,
  oneTimeItemId: row.one_time_item_id,
  dueDate: row.due_date,
  entryId: row.entry_id,
})

const fromMatch = (match: PlanMatch): MatchRow => ({
  id: match.id,
  recurring_item_id: match.recurringItemId,
  one_time_item_id: match.oneTimeItemId,
  due_date: match.dueDate,
  entry_id: match.entryId,
})

const toItem = (row: ItemRow): ReceiptItem => ({
  name: row.name,
  quantity: row.quantity,
  amountCentavos: row.amount_centavos,
})

const fromItem = (item: ReceiptItem): ItemRow => ({
  name: item.name,
  quantity: item.quantity,
  amount_centavos: item.amountCentavos,
})

/** Explains the two ways another device can get to a planned item first. */
function matchError(error: { code: string }) {
  if (error.code === '23505')
    return new FriendlyError(
      'Not saved. This planned item or entry was already marked. Reload the page to see it.',
    )
  if (error.code === '23503')
    return new FriendlyError(
      'Not saved. The planned item or entry was deleted on another device. Reload the page.',
    )
  return error
}

export function createSupabaseApi(client: SupabaseClient): Api {
  /** The server caps each answer, so keep asking until nothing is left. */
  async function listAll<Row extends { id: string }>(table: string, columns: string) {
    const rows: Row[] = []
    for (;;) {
      let query = client.from(table).select(columns).order('id').limit(PAGE_SIZE)
      const last = rows.at(-1)
      if (last) query = query.gt('id', last.id)
      const { data, error } = await query.returns<Row[]>()
      if (error) throw error
      if (data.length === 0) return rows
      rows.push(...data)
    }
  }

  async function add<Row>(table: string, row: object, columns: string) {
    const { data, error } = await client.from(table).upsert(row).select(columns).single<Row>()
    if (error) throw error
    return data
  }

  async function update<Row>(table: string, row: { id: string }, columns: string, name: string) {
    const { data, error } = await client
      .from(table)
      .update(row)
      .eq('id', row.id)
      .select(columns)
      .maybeSingle<Row>()
    if (error) throw error
    if (!data) throw new FriendlyError(`This ${name} was deleted on another device.`)
    return data
  }

  async function remove(table: string, id: string) {
    const { error } = await client.from(table).delete().eq('id', id)
    if (error) throw error
  }

  async function photoPath(entryId: string) {
    const { data } = await client.auth.getSession()
    return `${data.session?.user.id}/${entryId}.jpg`
  }

  /** Works the same when the photo is already gone. */
  async function removePhoto(path: string) {
    const { error } = await client.storage.from(PHOTOS).remove([path])
    if (error) throw error
  }

  async function getSettings() {
    const { data, error } = await client
      .from('settings')
      .select(SETTINGS_COLUMNS)
      .maybeSingle<SettingsRow>()
    if (error) throw error
    return data && toSettings(data)
  }

  return {
    onAuthChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) =>
        listener(session?.user.id ?? null),
      )
      return () => data.subscription.unsubscribe()
    },

    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error?.code === 'email_not_confirmed')
        throw new FriendlyError('This account is not confirmed yet. Confirm it in Supabase first.')
      if (error?.code === 'invalid_credentials' || error?.status === 400)
        throw new FriendlyError('That email and password do not match. Try again.')
      if (error?.status === 429)
        throw new FriendlyError('Too many tries. Wait a few minutes, then try again.')
      if (error) throw error
    },

    async signOut() {
      // Only this device. The phone stays signed in when the website signs out.
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
    },

    getSettings,

    async createSettings(settings) {
      const { data, error } = await client
        .from('settings')
        .insert(fromSettings(settings))
        .select(SETTINGS_COLUMNS)
        .single<SettingsRow>()
      if (error?.code === '23505') {
        // Already set up, for example on another device. Keep what is there.
        const existing = await getSettings()
        if (existing) return existing
      }
      if (error) throw error
      return toSettings(data)
    },

    async updateSettings(settings) {
      const { data: auth } = await client.auth.getSession()
      const { data, error } = await client
        .from('settings')
        .update(fromSettings(settings))
        .eq('owner', auth.session?.user.id ?? '')
        .select(SETTINGS_COLUMNS)
        .single<SettingsRow>()
      if (error) throw error
      return toSettings(data)
    },

    listEntries: async () => (await listAll<EntryRow>('entries', ENTRY_COLUMNS)).map(toEntry),
    addEntry: async (entry) =>
      toEntry(await add<EntryRow>('entries', fromEntry(entry), ENTRY_COLUMNS)),
    updateEntry: async (entry) =>
      toEntry(await update<EntryRow>('entries', fromEntry(entry), ENTRY_COLUMNS, 'entry')),
    async deleteEntry(id) {
      const { data, error } = await client
        .from('entries')
        .select('photo_path')
        .eq('id', id)
        .maybeSingle<{ photo_path: string | null }>()
      if (error) throw error
      // The photo goes first, so a failure never leaves a photo without its entry.
      if (data?.photo_path) await removePhoto(data.photo_path)
      await remove('entries', id)
    },

    async listPlans() {
      const [recurring, oneTime, matches] = await Promise.all([
        listAll<RecurringRow>('recurring_items', RECURRING_COLUMNS),
        listAll<OneTimeRow>('one_time_items', ONE_TIME_COLUMNS),
        listAll<MatchRow>('plan_matches', MATCH_COLUMNS),
      ])
      return {
        recurring: recurring.map(toRecurring),
        oneTime: oneTime.map(toOneTime),
        matches: matches.map(toMatch),
      }
    },

    addRecurring: async (item) =>
      toRecurring(await add<RecurringRow>('recurring_items', fromRecurring(item), RECURRING_COLUMNS)),
    updateRecurring: async (item) =>
      toRecurring(
        await update<RecurringRow>('recurring_items', fromRecurring(item), RECURRING_COLUMNS, 'item'),
      ),
    deleteRecurring: (id) => remove('recurring_items', id),
    addOneTime: async (item) =>
      toOneTime(await add<OneTimeRow>('one_time_items', fromOneTime(item), ONE_TIME_COLUMNS)),
    updateOneTime: async (item) =>
      toOneTime(
        await update<OneTimeRow>('one_time_items', fromOneTime(item), ONE_TIME_COLUMNS, 'item'),
      ),
    deleteOneTime: (id) => remove('one_time_items', id),

    async addMatch(match) {
      // Matches cannot be edited, so repeating one leaves it as it is.
      const { error } = await client
        .from('plan_matches')
        .upsert(fromMatch(match), { onConflict: 'id', ignoreDuplicates: true })
      if (error) throw matchError(error)
    },

    async addMatchedEntry(entry, match) {
      const { data, error } = await client
        .rpc('add_matched_entry', { new_entry: fromEntry(entry), new_match: fromMatch(match) })
        .select(ENTRY_COLUMNS)
        .single<EntryRow>()
      if (error) throw matchError(error)
      return toEntry(data)
    },

    deleteMatch: (id) => remove('plan_matches', id),

    async readReceipt(photo) {
      const { data, error } = await client.functions.invoke<ReceiptReading>('read-receipt', {
        body: photo,
        timeout: READ_TIMEOUT_MS,
      })
      if (error instanceof FunctionsHttpError && error.context.status === 429)
        throw new FriendlyError('You have used all 50 scans for today.')
      if (error) throw error
      return data!
    },

    async saveScan({ entry, items, photo, match }) {
      const path = await photoPath(entry.id)
      const { error: uploadError } = await client.storage
        .from(PHOTOS)
        .upload(path, photo, { contentType: 'image/jpeg' })
      // Already there means an earlier try got this far. The photo never changes.
      if (uploadError && !(uploadError instanceof StorageApiError && uploadError.statusCode === '409')) throw uploadError

      const { data, error } = await client
        .rpc('save_scanned_entry', {
          new_entry: { ...fromEntry(entry), photo_path: path },
          new_items: items.map(fromItem),
          new_match: match && fromMatch(match),
        })
        .select(ENTRY_COLUMNS)
        .single<EntryRow>()
      if (error) throw matchError(error)
      return toEntry(data)
    },

    async discardScan(entryId) {
      const { data, error } = await client.from('entries').select('id').eq('id', entryId).maybeSingle()
      if (error) throw error
      if (!data) await removePhoto(await photoPath(entryId))
      return { wasSaved: data !== null }
    },

    async getReceipt(entry) {
      const [items, link] = await Promise.all([
        client
          .from('entry_items')
          .select('name, quantity, amount_centavos')
          .eq('entry_id', entry.id)
          .order('position')
          .returns<ItemRow[]>(),
        entry.photoPath === null
          ? null
          : client.storage.from(PHOTOS).createSignedUrl(entry.photoPath, PHOTO_LINK_SECONDS),
      ])
      if (items.error) throw items.error
      // An answer from the server means the photo is gone. No answer means no connection.
      if (link?.error && !(link.error instanceof StorageApiError && link.error.status < 500)) throw link.error
      return { items: items.data.map(toItem), photoUrl: link?.data?.signedUrl ?? null }
    },
  }
}
