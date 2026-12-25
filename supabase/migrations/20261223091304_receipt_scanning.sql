-- 1. The photo belonging to an entry: "<owner id>/<photo id>.jpg"
alter table public.entries
  add column photo_path text,
  add constraint entries_photo_path_key unique (photo_path),
  add constraint entries_photo_in_own_folder
    check (photo_path ~ ('^' || owner::text || '/[0-9a-f-]{36}\.jpg$'));

-- 2. The lines on a receipt. Deleting the entry deletes them.
create table public.entry_items (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id),
  entry_id uuid not null,
  position smallint not null check (position between 1 and 200),
  name text not null check (char_length(name) between 1 and 200),
  -- Empty means it could not be read. Weighed goods can be 0.525.
  quantity numeric(10, 3) check (quantity > 0),
  -- The line's total. Discounts are below zero.
  amount_centavos bigint
    check (amount_centavos between -1000000000000 and 1000000000000),
  constraint entry_items_position_key unique (owner, entry_id, position),
  foreign key (owner, entry_id) references public.entries (owner, id) on delete cascade
);

revoke all on public.entry_items from anon, authenticated;
grant select, insert, delete on public.entry_items to authenticated;
alter table public.entry_items enable row level security;

create policy "Owner reads own receipt items" on public.entry_items
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner adds own receipt items" on public.entry_items
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner deletes own receipt items" on public.entry_items
  for delete to authenticated using ((select auth.uid()) = owner);

-- 3. Saves a scan's entry, items and optional plan link together, or none of
-- them. Repeating it with the same entry id replaces that scan's own items and
-- link, so a retry never adds a second copy. Runs with the caller's own access.
create function public.save_scanned_entry(new_entry jsonb, new_items jsonb, new_match jsonb)
returns setof public.entries
language sql
security invoker
set search_path = ''
as $$
  insert into public.entries
    (id, type, amount_centavos, entry_date, party, category, method, note, photo_path)
  values (
    (new_entry ->> 'id')::uuid,
    new_entry ->> 'type',
    (new_entry ->> 'amount_centavos')::bigint,
    (new_entry ->> 'entry_date')::date,
    new_entry ->> 'party',
    new_entry ->> 'category',
    new_entry ->> 'method',
    new_entry ->> 'note',
    new_entry ->> 'photo_path'
  )
  on conflict (id) do update set
    type = excluded.type,
    amount_centavos = excluded.amount_centavos,
    entry_date = excluded.entry_date,
    party = excluded.party,
    category = excluded.category,
    method = excluded.method,
    note = excluded.note,
    photo_path = excluded.photo_path;

  delete from public.entry_items where entry_id = (new_entry ->> 'id')::uuid;
  insert into public.entry_items (entry_id, position, name, quantity, amount_centavos)
  select
    (new_entry ->> 'id')::uuid,
    line.position,
    line.item ->> 'name',
    (line.item ->> 'quantity')::numeric,
    (line.item ->> 'amount_centavos')::bigint
  from jsonb_array_elements(new_items) with ordinality as line (item, position);

  delete from public.plan_matches where entry_id = (new_entry ->> 'id')::uuid;
  insert into public.plan_matches (id, recurring_item_id, one_time_item_id, due_date, entry_id)
  select
    (new_match ->> 'id')::uuid,
    (new_match ->> 'recurring_item_id')::uuid,
    (new_match ->> 'one_time_item_id')::uuid,
    (new_match ->> 'due_date')::date,
    (new_entry ->> 'id')::uuid
  where new_match ->> 'id' is not null;

  select * from public.entries where id = (new_entry ->> 'id')::uuid;
$$;

revoke execute on function public.save_scanned_entry(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_scanned_entry(jsonb, jsonb, jsonb) to authenticated;

-- 4. The daily limit. Nobody can read or change this table from the website.
-- The only way in is use_scan(), which can only count up.
create table public.scan_days (
  owner uuid not null references auth.users (id),
  -- The day in Manila.
  scan_day date not null,
  scans smallint not null check (scans between 1 and 50),
  primary key (owner, scan_day)
);
revoke all on public.scan_days from anon, authenticated;
alter table public.scan_days enable row level security;

-- Uses up one of today's 50 scans. False means none are left. It has to run
-- with the database's own access, because the caller has none to this table.
create function public.use_scan() returns boolean
language sql
security definer
set search_path = ''
as $$
  with counted as (
    insert into public.scan_days as today (owner, scan_day, scans)
    values (auth.uid(), (now() at time zone 'Asia/Manila')::date, 1)
    on conflict (owner, scan_day) do update set scans = today.scans + 1
      where today.scans < 50
    returning 1
  )
  select exists (select 1 from counted);
$$;
revoke execute on function public.use_scan() from public, anon;
grant execute on function public.use_scan() to authenticated;

-- 5. Private photo storage: JPEG only, at most 1 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 1048576, '{image/jpeg}');

-- Each account reaches only the folder named after its own id. There is no
-- update rule, so a stored photo can never be swapped for another.
create policy "Owner opens own receipt photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Owner adds own receipt photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'receipts'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
  );
create policy "Owner deletes own receipt photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
