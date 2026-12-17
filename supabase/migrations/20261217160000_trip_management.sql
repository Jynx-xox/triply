begin;

-- Keep the original first destination and its grants for existing trips.
alter table public.trips
  add column stops text[] not null default '{}',
  add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  add column budget_minor bigint check (budget_minor between 0 and 999999999999999),
  add column theme text not null default 'Lagoon'
    check (theme in ('Lagoon','Alpine','Dusk','Clay','Indigo','Rose')),
  add column cover text check (octet_length(cover) <= 90000 and cover ~ '^/9j/[a-zA-Z0-9+/]+=*$'),
  add column has_cover boolean generated always as (cover is not null) stored,
  add column revision integer not null default 1;

grant insert (stops,currency,budget_minor,theme,cover),
      update (stops,currency,budget_minor,theme,cover) on public.trips to authenticated;

create function private.check_trip() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.archived_at is distinct from old.archived_at and old.owner_id <> auth.uid() then
      raise insufficient_privilege;
    end if;
    new.revision := old.revision + 1;
  end if;
  if cardinality(new.stops) > 19 or array_ndims(new.stops) > 1 or
    exists (select from unnest(new.stops) s where s is null or length(trim(s)) not between 1 and 200)
    then raise exception 'Invalid destinations' using errcode = '23514';
  end if;
  if not exists (select from pg_catalog.pg_timezone_names where name = new.time_zone)
    then raise exception 'Invalid time zone' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_trip() from public, anon, authenticated;
create trigger check_trip before insert or update on public.trips
  for each row execute function private.check_trip();

-- The caller must still be able to read the source. The owner trigger starts a fresh roster.
create function public.copy_trip(source_id uuid, expected_revision integer) returns uuid
language sql security invoker set search_path = '' as $$
  insert into public.trips (title,destination,stops,start_date,end_date,time_zone,currency,budget_minor,theme,cover)
    select 'Copy of ' || left(title,112),destination,stops,start_date,end_date,time_zone,currency,budget_minor,theme,cover
    from public.trips where id = source_id and revision = expected_revision
    returning id
$$;

-- Expose only roster display names within the requested trip. Profile rows remain private.
create function public.trip_roster(target uuid)
returns table (member_name text, member_role public.trip_role, is_self boolean)
language sql stable security definer set search_path = '' as $$
  select p.display_name, m.role, m.user_id = auth.uid()
  from public.trip_members m join public.profiles p on p.id = m.user_id
  where m.trip_id = target and private.my_role(target) is not null
  order by m.role, p.display_name, m.user_id
$$;
revoke all on function public.copy_trip(uuid,integer), public.trip_roster(uuid) from public, anon;
grant execute on function public.copy_trip(uuid,integer), public.trip_roster(uuid) to authenticated;
commit;
