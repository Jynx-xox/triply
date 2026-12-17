begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.trip_role as enum ('owner', 'editor', 'viewer');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (length(trim(display_name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  destination text not null check (length(trim(destination)) between 1 and 200),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  time_zone text not null check (length(trim(time_zone)) between 1 and 100),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index trips_owner_idx on public.trips(owner_id);

create table public.trip_members (
  trip_id uuid references public.trips on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  role public.trip_role not null,
  primary key (trip_id, user_id)
);
create unique index one_owner on public.trip_members(trip_id) where role = 'owner';
create index memberships_by_user on public.trip_members(user_id, trip_id);

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

revoke all on public.profiles, public.trips, public.trip_members from public, anon, authenticated;
grant select on public.profiles, public.trips, public.trip_members to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant insert (title, destination, start_date, end_date, time_zone),
      update (title, destination, start_date, end_date, time_zone, archived_at),
      delete on public.trips to authenticated;
grant insert (trip_id, user_id, role), update (role), delete on public.trip_members to authenticated;

-- Only triggers mint identities and ownership. Ignore editable Auth metadata.
create function private.new_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id);
  return new;
end;
$$;
create trigger triply_profile after insert on auth.users
  for each row execute function private.new_profile();
insert into public.profiles(id) select id from auth.users on conflict do nothing;

create function private.new_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members(trip_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;
create trigger triply_owner after insert on public.trips
  for each row execute function private.new_owner();

-- Avoid recursive policies. This function can only report the caller's role.
create function private.my_role(target uuid) returns public.trip_role
language sql stable security definer set search_path = '' as $$
  select role from public.trip_members where trip_id = target and user_id = auth.uid()
$$;
revoke all on function private.new_profile(), private.new_owner(), private.my_role(uuid)
  from public, anon, authenticated;
grant execute on function private.my_role(uuid) to authenticated;

create policy self_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy self_edit on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- The direct owner check also supports INSERT ... RETURNING before the AFTER trigger.
create policy member_read on public.trips for select to authenticated
  using (owner_id = (select auth.uid()) or private.my_role(id) is not null);
create policy own_create on public.trips for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy contributors_edit on public.trips for update to authenticated
  using (private.my_role(id) in ('owner','editor'))
  with check (private.my_role(id) in ('owner','editor'));
create policy owner_delete on public.trips for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy roster_read on public.trip_members for select to authenticated
  using (private.my_role(trip_id) is not null);
create policy owner_add on public.trip_members for insert to authenticated
  with check (private.my_role(trip_id) = 'owner' and role <> 'owner');
create policy owner_change on public.trip_members for update to authenticated
  using (private.my_role(trip_id) = 'owner' and role <> 'owner')
  with check (private.my_role(trip_id) = 'owner' and role <> 'owner');
create policy owner_remove on public.trip_members for delete to authenticated
  using (private.my_role(trip_id) = 'owner' and role <> 'owner');

commit;
