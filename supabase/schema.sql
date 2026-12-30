-- Run this in the SQL Editor of a dedicated Supabase project for Meridian.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create table if not exists public.training_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  owner_name text not null constraint training_records_owner_name_check
    check (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal')),
  title text not null check (length(title) between 1 and 120),
  source_files text[] not null default '{}',
  rows jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) = 22),
  warnings text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Older installations may have the original six-column version of this table.
alter table public.training_records
  add column if not exists warnings text[] not null default '{}';
alter table public.training_records
  add column if not exists created_at timestamptz not null default now();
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

create index if not exists training_records_user_created_idx
  on public.training_records (user_id, created_at desc);
create index if not exists training_records_owner_created_idx
  on public.training_records (owner_name, created_at desc);

alter table public.training_records enable row level security;
revoke all on table public.training_records from public, anon, authenticated;
grant select, insert, update, delete on table public.training_records to anon, authenticated;

drop policy if exists "Members read their own training records" on public.training_records;
drop policy if exists "Allowed names read training records" on public.training_records;
create policy "Allowed names read training records"
  on public.training_records for select to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

drop policy if exists "Members create their own training records" on public.training_records;
drop policy if exists "Allowed names create training records" on public.training_records;
create policy "Allowed names create training records"
  on public.training_records for insert to anon, authenticated
  with check (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

drop policy if exists "Members update their own training records" on public.training_records;
drop policy if exists "Allowed names update training records" on public.training_records;
create policy "Allowed names update training records"
  on public.training_records for update to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'))
  with check (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

drop policy if exists "Members delete their own training records" on public.training_records;
drop policy if exists "Allowed names delete training records" on public.training_records;
create policy "Allowed names delete training records"
  on public.training_records for delete to anon, authenticated
  using (owner_name in ('Bill', 'Aidan', 'Adriana', 'Mr. Faizal'));

drop trigger if exists meridian_limit_and_invite_signup on auth.users;
drop trigger if exists meridian_limit_signup on auth.users;
drop function if exists private.meridian_check_signup();
drop table if exists private.meridian_team_seats;
drop table if exists private.meridian_signup_settings;
drop table if exists public.meridian_signup_settings;

