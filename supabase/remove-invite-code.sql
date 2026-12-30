-- Apply this in the Supabase SQL Editor to switch an existing Meridian project
-- from invite-code signup to a four-account cap.

create schema if not exists private;

create table if not exists private.meridian_team_seats (
  seat_no smallint primary key check (seat_no between 1 and 4),
  user_id uuid unique references auth.users (id) on delete set null,
  claimed_at timestamptz
);

insert into private.meridian_team_seats (seat_no)
select series.seat_no::smallint from generate_series(1, 4) as series(seat_no)
on conflict (seat_no) do nothing;

alter table private.meridian_team_seats enable row level security;
revoke all on schema private from public, anon, authenticated, service_role;
revoke all on table private.meridian_team_seats from public, anon, authenticated, service_role;

create or replace function private.meridian_check_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  free_seat smallint;
begin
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

