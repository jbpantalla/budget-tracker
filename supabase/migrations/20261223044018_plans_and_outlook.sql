-- Stage 2: planned items, what settled them, and the outlook settings.
-- Adds to stage 1. No existing entry or setting is deleted or rewritten.

alter table public.settings
  add column reserved_centavos bigint not null default 0
    check (reserved_centavos between 0 and 1000000000000),
  add column outlook_months smallint not null default 3
    check (outlook_months between 1 and 3);

-- Lets a match point at an entry and its owner together (see plan_matches).
alter table public.entries add constraint entries_owner_id_key unique (owner, id);

create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id),
  description text not null check (char_length(description) between 1 and 200),
  -- Day 31 means the last day of shorter months.
  day_of_month smallint not null check (day_of_month between 1 and 31),
  direction text not null check (direction in ('in', 'out')),
  -- Empty means not known yet. The outlook lists it as not counted.
  amount_centavos bigint check (amount_centavos between 1 and 1000000000000),
  start_date date,
  end_date date,
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_items_owner_id_key unique (owner, id),
  constraint recurring_items_dates_in_order check (end_date >= start_date)
);

create table public.one_time_items (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id),
  description text not null check (char_length(description) between 1 and 200),
  -- Empty means not known yet. The outlook lists it as not counted.
  due_date date,
  direction text not null check (direction in ('in', 'out')),
  amount_centavos bigint check (amount_centavos between 1 and 1000000000000),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_time_items_owner_id_key unique (owner, id)
);

-- One row says "this entry settled this planned item", or, with no entry, "this
-- month of a recurring item was skipped". Deleting the entry or the planned item
-- removes the row, never the other record. The owner is part of each link, so a
-- match cannot point at another account's records.
create table public.plan_matches (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id),
  recurring_item_id uuid,
  one_time_item_id uuid,
  -- Empty only for a one-time item that had no date.
  due_date date,
  -- Empty means that month was skipped.
  entry_id uuid,
  created_at timestamptz not null default now(),
  constraint plan_matches_one_item check (num_nonnulls(recurring_item_id, one_time_item_id) = 1),
  constraint plan_matches_recurring_has_date check (recurring_item_id is null or due_date is not null),
  constraint plan_matches_skip_recurring_only check (entry_id is not null or recurring_item_id is not null),
  -- One entry settles one planned item, and a one-time item is settled once.
  constraint plan_matches_entry_key unique (owner, entry_id),
  constraint plan_matches_one_time_key unique (owner, one_time_item_id),
  foreign key (owner, entry_id) references public.entries (owner, id) on delete cascade,
  foreign key (owner, recurring_item_id) references public.recurring_items (owner, id) on delete cascade,
  foreign key (owner, one_time_item_id) references public.one_time_items (owner, id) on delete cascade
);

-- A recurring item is settled or skipped once a month, even if its day changes later.
create unique index plan_matches_recurring_month_key on public.plan_matches
  (owner, recurring_item_id, extract(year from due_date), extract(month from due_date));

create trigger recurring_items_updated_at before update on public.recurring_items
  for each row execute function public.set_updated_at();
create trigger one_time_items_updated_at before update on public.one_time_items
  for each row execute function public.set_updated_at();

-- Signed-out visitors get nothing. A signed-in account gets what the website
-- uses, limited to its own rows. Matches are added or removed, never edited.
revoke all on public.recurring_items, public.one_time_items, public.plan_matches
  from anon, authenticated;
grant select, insert, update, delete on public.recurring_items, public.one_time_items
  to authenticated;
grant select, insert, delete on public.plan_matches to authenticated;

alter table public.recurring_items enable row level security;
alter table public.one_time_items enable row level security;
alter table public.plan_matches enable row level security;

create policy "Owner reads own recurring items" on public.recurring_items
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own recurring items" on public.recurring_items
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner changes own recurring items" on public.recurring_items
  for update to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "Owner deletes own recurring items" on public.recurring_items
  for delete to authenticated using ((select auth.uid()) = owner);

create policy "Owner reads own one-time items" on public.one_time_items
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own one-time items" on public.one_time_items
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner changes own one-time items" on public.one_time_items
  for update to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "Owner deletes own one-time items" on public.one_time_items
  for delete to authenticated using ((select auth.uid()) = owner);

create policy "Owner reads own matches" on public.plan_matches
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own matches" on public.plan_matches
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner deletes own matches" on public.plan_matches
  for delete to authenticated using ((select auth.uid()) = owner);

-- "Mark as paid" saves the new entry and its match together or not at all, so
-- a dropped connection cannot leave the item counted twice. Repeating it with
-- the same ids is safe. It runs with the caller's own access, under the
-- policies above.
create function public.add_matched_entry(new_entry jsonb, new_match jsonb)
returns setof public.entries
language sql
security invoker
set search_path = ''
as $$
  insert into public.entries
    (id, type, amount_centavos, entry_date, party, category, method, note)
  values (
    (new_entry ->> 'id')::uuid,
    new_entry ->> 'type',
    (new_entry ->> 'amount_centavos')::bigint,
    (new_entry ->> 'entry_date')::date,
    new_entry ->> 'party',
    new_entry ->> 'category',
    new_entry ->> 'method',
    new_entry ->> 'note'
  )
  on conflict (id) do update set
    type = excluded.type,
    amount_centavos = excluded.amount_centavos,
    entry_date = excluded.entry_date,
    party = excluded.party,
    category = excluded.category,
    method = excluded.method,
    note = excluded.note;

  insert into public.plan_matches (id, recurring_item_id, one_time_item_id, due_date, entry_id)
  values (
    (new_match ->> 'id')::uuid,
    (new_match ->> 'recurring_item_id')::uuid,
    (new_match ->> 'one_time_item_id')::uuid,
    (new_match ->> 'due_date')::date,
    (new_entry ->> 'id')::uuid
  )
  on conflict (id) do nothing;

  select * from public.entries where id = (new_entry ->> 'id')::uuid;
$$;

revoke execute on function public.add_matched_entry(jsonb, jsonb) from public, anon;
grant execute on function public.add_matched_entry(jsonb, jsonb) to authenticated;
