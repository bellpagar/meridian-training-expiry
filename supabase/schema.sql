-- Run this in the SQL Editor of a dedicated Supabase project for Meridian.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create table if not exists private.meridian_team_seats (
  seat_no smallint primary key check (seat_no between 1 and 4),
  user_id uuid unique references auth.users (id) on delete set null,
  claimed_at timestamptz
);

insert into private.meridian_team_seats (seat_no)
select series.seat_no::smallint from generate_series(1, 4) as series(seat_no)
on conflict (seat_no) do nothing;

alter table private.meridian_team_seats enable row level security;
revoke all on table private.meridian_team_seats from public, anon, authenticated, service_role;

create table if not exists public.training_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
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

create index if not exists training_records_user_created_idx
  on public.training_records (user_id, created_at desc);

alter table public.training_records enable row level security;
revoke all on table public.training_records from anon, authenticated;
grant select, insert, update, delete on table public.training_records to authenticated;

drop policy if exists "Members read their own training records" on public.training_records;
create policy "Members read their own training records"
  on public.training_records for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Members create their own training records" on public.training_records;
create policy "Members create their own training records"
  on public.training_records for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Members update their own training records" on public.training_records;
create policy "Members update their own training records"
  on public.training_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Members delete their own training records" on public.training_records;
create policy "Members delete their own training records"
  on public.training_records for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function private.meridian_check_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  free_seat smallint;
begin
  -- A locked, pre-created seat row makes concurrent claims atomic, including the last seat.
  select seats.seat_no
    into free_seat
    from private.meridian_team_seats as seats
    where seats.user_id is null
    order by seats.seat_no
    limit 1
    for update skip locked;

  if free_seat is null then
    raise exception 'MERIDIAN_TEAM_FULL';
  end if;

  update private.meridian_team_seats
    set user_id = new.id, claimed_at = pg_catalog.now()
    where seat_no = free_seat;

  return new;
end;
$$;

revoke all on function private.meridian_check_signup() from public, anon, authenticated, service_role;
drop trigger if exists meridian_limit_and_invite_signup on auth.users;
drop trigger if exists meridian_limit_signup on auth.users;
create trigger meridian_limit_signup
  before insert on auth.users
  for each row execute function private.meridian_check_signup();

drop table if exists private.meridian_signup_settings;
drop table if exists public.meridian_signup_settings;

