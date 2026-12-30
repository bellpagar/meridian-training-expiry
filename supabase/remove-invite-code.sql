-- Apply this in the Supabase SQL Editor to switch an existing Meridian project
-- to name-only access for the four allowed names.

alter table public.training_records
  add column if not exists owner_name text;
alter table public.training_records alter column user_id drop not null;
alter table public.training_records alter column user_id drop default;

update public.training_records as records
set owner_name = case lower(pg_catalog.btrim(users.raw_user_meta_data ->> 'full_name'))
  when 'bill' then 'Bill'
  when 'aidan' then 'Aidan'
  when 'adriana' then 'Adriana'
  when 'mr. faizal' then 'Mr. Faizal'
  else records.owner_name
end
from auth.users as users
where records.user_id = users.id and records.owner_name is null;

alter table public.training_records
  drop constraint if exists training_records_owner_name_check;
alter table public.training_records
  add constraint training_records_owner_name_check
  check (owner_name is null or owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

create index if not exists training_records_owner_created_idx
  on public.training_records (owner_name, created_at desc);

alter table public.training_records enable row level security;
revoke all on table public.training_records from public, anon, authenticated;
grant select, insert, update, delete on table public.training_records to anon, authenticated;

drop policy if exists "Members read their own training records" on public.training_records;
drop policy if exists "Members create their own training records" on public.training_records;
drop policy if exists "Members update their own training records" on public.training_records;
drop policy if exists "Members delete their own training records" on public.training_records;
drop policy if exists "Allowed names read training records" on public.training_records;
drop policy if exists "Allowed names create training records" on public.training_records;
drop policy if exists "Allowed names update training records" on public.training_records;
drop policy if exists "Allowed names delete training records" on public.training_records;

create policy "Allowed names read training records"
  on public.training_records for select to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));
create policy "Allowed names create training records"
  on public.training_records for insert to anon, authenticated
  with check (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));
create policy "Allowed names update training records"
  on public.training_records for update to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'))
  with check (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));
create policy "Allowed names delete training records"
  on public.training_records for delete to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

drop trigger if exists meridian_limit_and_invite_signup on auth.users;
drop trigger if exists meridian_limit_signup on auth.users;
drop function if exists private.meridian_check_signup();
drop table if exists private.meridian_team_seats;
drop table if exists private.meridian_signup_settings;
drop table if exists public.meridian_signup_settings;

