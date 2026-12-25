// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'

// Runs the real migration files in a throwaway database inside the test.
const migrations = import.meta.glob<string>('/supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const OWNER = '00000000-0000-4000-8000-000000000001'
const STRANGER = '00000000-0000-4000-8000-000000000002'
const ENTRY = '00000000-0000-4000-8000-0000000000e1'
const RECURRING = '00000000-0000-4000-8000-0000000000a1'
const ONE_TIME = '00000000-0000-4000-8000-0000000000a2'
const MATCH = '00000000-0000-4000-8000-0000000000b1'
const PHOTO = `${OWNER}/${ENTRY}.jpg`

// The parts of Supabase the migrations rely on. The default privileges copy
// older projects, where new tables start out open to both roles.
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets, name text, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable
    as $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  insert into auth.users values ('${OWNER}'), ('${STRANGER}');
`

let db: PGlite

async function as(role: 'anon' | 'authenticated', user: string, sql: string) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user])
    await tx.exec(`set local role ${role}`)
    return tx.query<Record<string, unknown>>(sql)
  })
}
const asOwner = (sql: string) => as('authenticated', OWNER, sql)
const asStranger = (sql: string) => as('authenticated', STRANGER, sql)
const asVisitor = (sql: string) => as('anon', '', sql)

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE)
  for (const path of Object.keys(migrations).sort()) await db.exec(migrations[path])
  return () => db.close()
}, 30_000)

beforeEach(async () => {
  await db.exec('truncate entries, entry_items, scan_days, settings, recurring_items, one_time_items, plan_matches, storage.objects')
  await asOwner(`insert into settings (starting_balance_centavos, starting_balance_date, categories)
    values (500000, '2026-12-23', '{Food}')`)
  await asOwner(`insert into entries (id, type, amount_centavos, entry_date, category)
    values ('${ENTRY}', 'spent', 18500, '2026-12-23', 'Food')`)
  await asOwner(`insert into recurring_items (id, description, day_of_month, direction, amount_centavos)
    values ('${RECURRING}', 'Rent', 1, 'out', 248000)`)
  await asOwner(`insert into one_time_items (id, description, due_date, direction, amount_centavos)
    values ('${ONE_TIME}', 'Gift', '2026-12-29', 'in', 95000)`)
  await asOwner(`insert into plan_matches (id, recurring_item_id, due_date, entry_id)
    values ('${MATCH}', '${RECURRING}', '2026-12-01', '${ENTRY}')`)
  await asOwner(`insert into entry_items (entry_id, position, name) values ('${ENTRY}', 1, 'Rice')`)
  await asOwner(`insert into storage.objects (bucket_id, name) values ('receipts', '${PHOTO}')`)
})

const attempts = {
  entries: {
    read: 'select * from entries',
    update: 'update entries set amount_centavos = 1',
    remove: 'delete from entries',
    insertAsOwner: `insert into entries (owner, type, amount_centavos, entry_date)
      values ('${OWNER}', 'received', 1, '2026-12-23')`,
  },
  settings: {
    read: 'select * from settings',
    update: 'update settings set starting_balance_centavos = 1',
    remove: 'delete from settings',
    insertAsOwner: `insert into settings (owner, starting_balance_centavos, starting_balance_date, categories)
      values ('${OWNER}', 1, '2026-12-23', '{Food}')`,
  },
  recurring_items: {
    read: 'select * from recurring_items',
    update: 'update recurring_items set amount_centavos = 1',
    remove: 'delete from recurring_items',
    insertAsOwner: `insert into recurring_items (owner, description, day_of_month, direction)
      values ('${OWNER}', 'Fake', 1, 'out')`,
  },
  one_time_items: {
    read: 'select * from one_time_items',
    update: 'update one_time_items set amount_centavos = 1',
    remove: 'delete from one_time_items',
    insertAsOwner: `insert into one_time_items (owner, description, direction)
      values ('${OWNER}', 'Fake', 'out')`,
  },
}

async function expectUntouched() {
  const entries = await db.query('select owner, amount_centavos from entries')
  expect(entries.rows).toEqual([{ owner: OWNER, amount_centavos: 18500 }])
  const settings = await db.query('select owner, starting_balance_centavos from settings')
  expect(settings.rows).toEqual([{ owner: OWNER, starting_balance_centavos: 500000 }])
  const recurring = await db.query('select owner, amount_centavos from recurring_items')
  expect(recurring.rows).toEqual([{ owner: OWNER, amount_centavos: 248000 }])
  const oneTime = await db.query('select owner, amount_centavos from one_time_items')
  expect(oneTime.rows).toEqual([{ owner: OWNER, amount_centavos: 95000 }])
  const matches = await db.query('select id, owner, entry_id from plan_matches')
  expect(matches.rows).toEqual([{ id: MATCH, owner: OWNER, entry_id: ENTRY }])
  const items = await db.query('select owner, name from entry_items')
  expect(items.rows).toEqual([{ owner: OWNER, name: 'Rice' }])
  const photos = await db.query('select name from storage.objects')
  expect(photos.rows).toEqual([{ name: PHOTO }])
}

describe.each(['entries', 'settings', 'recurring_items', 'one_time_items'] as const)('%s', (table) => {
  const sql = attempts[table]

  test('the owner can read their own rows', async () => {
    expect((await asOwner(sql.read)).rows).toHaveLength(1)
  })

  test.each(Object.entries(sql))('a signed-out visitor is refused: %s', async (_name, attempt) => {
    await expect(asVisitor(attempt)).rejects.toThrow(/permission denied/)
    await expectUntouched()
  })

  test('a second account sees and changes nothing', async () => {
    expect((await asStranger(sql.read)).rows).toEqual([])
    expect((await asStranger(sql.update)).affectedRows).toBe(0)
    await expect(asStranger(sql.insertAsOwner)).rejects.toThrow(/row-level security/)
    await expectUntouched()
  })
})

test.each(['entries', 'recurring_items', 'one_time_items'] as const)(
  'a second account cannot delete the owner\'s %s',
  async (table) => {
    expect((await asStranger(attempts[table].remove)).affectedRows).toBe(0)
    await expectUntouched()
  },
)

test('nobody can delete settings through the website', async () => {
  await expect(asOwner(attempts.settings.remove)).rejects.toThrow(/permission denied/)
})

test('a second account cannot take over an entry by saving over its id', async () => {
  await expect(
    asStranger(`insert into entries (id, type, amount_centavos, entry_date, category)
      values ('${ENTRY}', 'spent', 1, '2026-12-23', 'Food')
      on conflict (id) do update set amount_centavos = excluded.amount_centavos`),
  ).rejects.toThrow(/row-level security/)
  await expectUntouched()
})

test('an account cannot hand its own rows to another account', async () => {
  await expect(asOwner(`update entries set owner = '${STRANGER}'`)).rejects.toThrow(/row-level security/)
})

test('the owner can change and delete their own entry', async () => {
  expect((await asOwner('update entries set amount_centavos = 20000')).affectedRows).toBe(1)
  expect((await asOwner('delete from entries')).affectedRows).toBe(1)
})

test('a login that still owns records cannot be deleted', async () => {
  await expect(db.query('delete from auth.users')).rejects.toThrow(/foreign key/)
  await expectUntouched()
})

test.each([
  ['an amount of zero', `('spent', 0, '2026-12-23', 'Food')`],
  ['money spent without a category', `('spent', 100, '2026-12-23', null)`],
  ['money received with a category', `('received', 100, '2026-12-23', 'Food')`],
])('the database refuses %s', async (_name, values) => {
  await expect(
    asOwner(`insert into entries (type, amount_centavos, entry_date, category) values ${values}`),
  ).rejects.toThrow(/check constraint/)
})

const skip = (month: string, owner = '') =>
  `insert into plan_matches (${owner && 'owner, '}recurring_item_id, due_date)
    values (${owner && `'${owner}', `}'${RECURRING}', '${month}-01')`

const settle = (entry: string, match: string, due: string) => `select * from add_matched_entry(
  '{"id": "${entry}", "type": "spent", "amount_centavos": 248000, "entry_date": "2026-12-23",
    "party": "Rent", "category": "Food", "method": "cash", "note": ""}',
  '{"id": "${match}", "recurring_item_id": "${RECURRING}", "due_date": "${due}"}')`
const NEW_ENTRY = '00000000-0000-4000-8000-0000000000e2'
const NEW_MATCH = '00000000-0000-4000-8000-0000000000b2'

describe('plan_matches', () => {
  test.each([
    ['read', 'select * from plan_matches'],
    ['delete', 'delete from plan_matches'],
    ['skip', skip('2027-01')],
    ['mark as paid', settle(NEW_ENTRY, NEW_MATCH, '2027-01-01')],
  ])('a signed-out visitor is refused: %s', async (_name, sql) => {
    await expect(asVisitor(sql)).rejects.toThrow(/permission denied/)
    await expectUntouched()
  })

  test('a second account sees and undoes nothing', async () => {
    expect((await asStranger('select * from plan_matches')).rows).toEqual([])
    expect((await asStranger('delete from plan_matches')).affectedRows).toBe(0)
    await expectUntouched()
  })

  test('a second account cannot skip the owner\'s items', async () => {
    await expect(asStranger(skip('2027-01'))).rejects.toThrow(/foreign key/)
    await expect(asStranger(skip('2027-01', OWNER))).rejects.toThrow(/row-level security/)
    await expectUntouched()
  })

  test('a second account cannot mark the owner\'s items as paid', async () => {
    await expect(asStranger(settle(NEW_ENTRY, NEW_MATCH, '2027-01-01'))).rejects.toThrow(/foreign key/)
    await expect(asStranger(settle(ENTRY, NEW_MATCH, '2027-01-01'))).rejects.toThrow(/row-level security/)
    await expectUntouched()
  })

  test('the owner can skip months and undo one', async () => {
    await asOwner(skip('2027-01'))
    await asOwner(skip('2027-02'))
    const undo = `delete from plan_matches where due_date = '2027-01-01'`
    expect((await asOwner(undo)).affectedRows).toBe(1)
    expect((await asOwner('select * from plan_matches where entry_id is null')).rows).toHaveLength(1)
  })

  test('a month is settled or skipped only once, even if the day changes', async () => {
    await expect(
      asOwner(`insert into plan_matches (recurring_item_id, due_date) values ('${RECURRING}', '2026-12-20')`),
    ).rejects.toThrow(/recurring_month/)
  })

  test('a one-time item cannot be skipped', async () => {
    await expect(
      asOwner(`insert into plan_matches (one_time_item_id, due_date) values ('${ONE_TIME}', '2026-12-29')`),
    ).rejects.toThrow(/skip_recurring_only/)
  })

  test('one entry cannot settle two items', async () => {
    await expect(
      asOwner(`insert into plan_matches (one_time_item_id, entry_id) values ('${ONE_TIME}', '${ENTRY}')`),
    ).rejects.toThrow(/entry_key/)
  })

  test('marking as paid can be repeated safely', async () => {
    const sql = settle(NEW_ENTRY, NEW_MATCH, '2027-01-01')
    await asOwner(sql)
    expect((await asOwner(sql)).rows).toMatchObject([{ id: NEW_ENTRY, owner: OWNER }])
    expect((await asOwner('select * from entries')).rows).toHaveLength(2)
  })

  test('if the match is refused, the entry is not saved either', async () => {
    await expect(asOwner(settle(NEW_ENTRY, NEW_MATCH, '2026-12-15'))).rejects.toThrow(/recurring_month/)
    await expectUntouched()
  })

  test('deleting an entry frees the planned item, and deleting an item keeps the entry', async () => {
    await asOwner('delete from entries')
    expect((await asOwner('select * from plan_matches')).rows).toEqual([])
    expect((await asOwner('select * from recurring_items')).rows).toHaveLength(1)
    await asOwner(settle(NEW_ENTRY, NEW_MATCH, '2027-01-01'))
    await asOwner('delete from recurring_items')
    expect((await asOwner('select * from plan_matches')).rows).toEqual([])
    expect((await asOwner('select * from entries')).rows).toHaveLength(1)
  })
})

describe('receipt photos', () => {
  const add = (path: string, bucket = 'receipts') =>
    `insert into storage.objects (bucket_id, name) values ('${bucket}', '${path}')`
  const all = 'select name from storage.objects'

  test('the storage is private, and takes only JPEG files up to 1 MB', async () => {
    const { rows } = await db.query('select * from storage.buckets')
    expect(rows).toEqual([
      {
        id: 'receipts',
        name: 'receipts',
        public: false,
        file_size_limit: 1048576,
        allowed_mime_types: ['image/jpeg'],
      },
    ])
  })

  test('the owner can open and delete their photo, but not swap it', async () => {
    expect((await asOwner(all)).rows).toEqual([{ name: PHOTO }])
    expect((await asOwner(`update storage.objects set name = name || 'x'`)).affectedRows).toBe(0)
    expect((await asOwner('delete from storage.objects')).affectedRows).toBe(1)
  })

  test.each([
    ['a second account', asStranger],
    ['a signed-out visitor', asVisitor],
  ])('%s cannot open, delete or add to the owner\'s photos', async (_name, run) => {
    expect((await run(all)).rows).toEqual([])
    expect((await run('delete from storage.objects')).affectedRows).toBe(0)
    await expect(run(add(`${OWNER}/${NEW_ENTRY}.jpg`))).rejects.toThrow(/row-level security/)
    await expectUntouched()
  })

  test.each([`${NEW_ENTRY}.jpg`, `${OWNER}/${NEW_ENTRY}.html`, `${OWNER}/../${NEW_ENTRY}.jpg`])(
    'refuses the file name %s',
    async (path) => {
      await expect(asOwner(add(path))).rejects.toThrow(/row-level security/)
    },
  )
})

describe('the daily scan limit', () => {
  const scan = async (run: typeof asOwner) => (await run('select use_scan() as allowed')).rows[0].allowed

  test('allows 50 a day for each account, and starts again the next day in Manila', async () => {
    for (let used = 1; used <= 50; used++) expect(await scan(asOwner)).toBe(true)
    expect(await scan(asOwner)).toBe(false)
    expect(await scan(asOwner)).toBe(false)
    expect(await scan(asStranger)).toBe(true)
    const { rows } = await db.query(`select scans from scan_days where owner = '${OWNER}'
      and scan_day = (now() at time zone 'Asia/Manila')::date`)
    expect(rows).toEqual([{ scans: 50 }])
    await db.query('update scan_days set scan_day = scan_day - 1')
    expect(await scan(asOwner)).toBe(true)
  })

  test.each([
    'select * from scan_days',
    'update scan_days set scans = 1',
    'delete from scan_days',
    `insert into scan_days values ('${OWNER}', '2026-12-23', 1)`,
  ])('the website cannot get around it: %s', async (sql) => {
    await scan(asOwner)
    await expect(asOwner(sql)).rejects.toThrow(/permission denied/)
  })

  test('a signed-out visitor cannot use it', async () => {
    await expect(asVisitor('select use_scan()')).rejects.toThrow(/permission denied/)
  })
})

describe('saving a scan', () => {
  const save = (over: { id?: string; items?: object[]; match?: object | null; folder?: string } = {}) => {
    const { id = NEW_ENTRY, items = [{ name: 'Egg', quantity: 0.525, amount_centavos: -5 }] } = over
    const entry = {
      id,
      type: 'spent',
      amount_centavos: 100,
      entry_date: '2026-12-23',
      party: 'Store',
      category: 'Food',
      method: 'cash',
      note: '',
      photo_path: `${over.folder ?? OWNER}/${id}.jpg`,
    }
    return `select * from save_scanned_entry('${JSON.stringify(entry)}', '${JSON.stringify(items)}',
      ${over.match ? `'${JSON.stringify(over.match)}'` : 'null'})`
  }
  const link = { id: NEW_MATCH, one_time_item_id: ONE_TIME, due_date: '2026-12-29' }
  const count = async (table: string) => (await asOwner(`select * from ${table}`)).rows.length

  test('saves the entry, items and link, and repeating it adds nothing', async () => {
    await asOwner(save({ match: link }))
    expect((await asOwner(save({ match: link }))).rows).toMatchObject([
      { id: NEW_ENTRY, owner: OWNER, photo_path: `${OWNER}/${NEW_ENTRY}.jpg` },
    ])
    expect([await count('entries'), await count('entry_items'), await count('plan_matches')]).toEqual([2, 2, 2])
  })

  test('repeating it without the link takes the link away', async () => {
    await asOwner(save({ match: link }))
    await asOwner(save())
    expect(await count('plan_matches')).toBe(1)
  })

  test('takes 200 items', async () => {
    await asOwner(save({ items: Array(200).fill({ name: 'Egg' }) }))
    expect(await count('entry_items')).toBe(201)
  })

  test.each([
    ['an item', { items: [{ name: '' }] }],
    ['the link', { match: { ...link, one_time_item_id: NEW_ENTRY } }],
  ])('if %s is refused, nothing is saved', async (_name, over) => {
    await expect(asOwner(save(over))).rejects.toThrow()
    await expectUntouched()
  })

  test('an entry cannot point at another account\'s photo', async () => {
    await expect(asOwner(save({ folder: STRANGER }))).rejects.toThrow(/own_folder/)
  })

  test('a second account cannot save over the owner\'s entry, or save as signed out', async () => {
    await expect(asStranger(save({ id: ENTRY, folder: STRANGER }))).rejects.toThrow()
    await expect(asVisitor(save())).rejects.toThrow(/permission denied/)
    await expectUntouched()
  })

  test('a second account sees, adds and deletes no items', async () => {
    expect((await asStranger('select * from entry_items')).rows).toEqual([])
    expect((await asStranger('delete from entry_items')).affectedRows).toBe(0)
    await expect(
      asStranger(`insert into entry_items (entry_id, position, name) values ('${ENTRY}', 2, 'Fake')`),
    ).rejects.toThrow(/foreign key/)
    await expect(asVisitor('select * from entry_items')).rejects.toThrow(/permission denied/)
    await expectUntouched()
  })

  test('deleting the entry deletes its items', async () => {
    await asOwner('delete from entries')
    expect(await count('entry_items')).toBe(0)
  })
})
