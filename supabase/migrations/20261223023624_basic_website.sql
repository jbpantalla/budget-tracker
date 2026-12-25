-- Stage 1: money entries and the owner's settings.
-- Amounts are whole centavos. Entry dates are plain calendar dates.
-- A login that still owns records cannot be deleted, so records are never lost with it.

create table public.settings (
  owner uuid primary key default auth.uid() references auth.users (id),
  starting_balance_centavos bigint not null
    check (starting_balance_centavos between 0 and 1000000000000),
  -- Entries before this date do not change the balance.
  starting_balance_date date not null,
  categories text[] not null
    check (cardinality(categories) between 1 and 50 and array_position(categories, null) is null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id),
  type text not null check (type in ('spent', 'received')),
  amount_centavos bigint not null check (amount_centavos between 1 and 1000000000000),
  entry_date date not null,
  -- The store for money spent, the source for money received.
  party text not null default '' check (char_length(party) <= 200),
  category text check (char_length(category) between 1 and 40),
  method text not null default 'cash' check (method in ('cash', 'gcash', 'card')),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Money spent has a category. Money received does not.
  constraint entries_category_matches_type check ((type = 'spent') = (category is not null))
);

create index entries_owner_id_idx on public.entries (owner, id);

-- Keep updated_at correct on every change.
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
create trigger entries_updated_at before update on public.entries
  for each row execute function public.set_updated_at();

-- Signed-out visitors get no access at all. A signed-in account gets only what
-- the website uses, and the policies below limit that to its own rows.
revoke all on public.settings, public.entries from anon, authenticated;
grant select, insert, update on public.settings to authenticated;
grant select, insert, update, delete on public.entries to authenticated;

alter table public.settings enable row level security;
alter table public.entries enable row level security;

create policy "Owner reads own settings" on public.settings
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own settings" on public.settings
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner changes own settings" on public.settings
  for update to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);

create policy "Owner reads own entries" on public.entries
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own entries" on public.entries
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner changes own entries" on public.entries
  for update to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "Owner deletes own entries" on public.entries
  for delete to authenticated using ((select auth.uid()) = owner);
