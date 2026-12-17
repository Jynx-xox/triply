begin;

create type public.activity_category as enum (
  'Attraction','Restaurant','Transportation','Accommodation','Shopping','General'
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  day date,
  position integer not null check (position >= 1),
  title text not null check (length(trim(title)) between 1 and 150),
  category public.activity_category not null,
  description text check (length(description) <= 4000),
  start_time time,
  end_time time,
  duration_minutes integer check (duration_minutes between 1 and 10080),
  starts_at timestamptz,
  ends_at timestamptz,
  address text check (length(address) <= 500),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  cost_minor bigint check (cost_minor between 0 and 999999999999999),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  website text check (length(website) <= 2048 and website ~ '^https?://[^[:space:]]+$'),
  notes text check (length(notes) <= 8000),
  check ((latitude is null) = (longitude is null)),
  check (end_time is null or (start_time is not null and end_time <> start_time and duration_minutes is null)),
  check (start_time < time '24:00' and end_time < time '24:00'),
  unique nulls not distinct (trip_id,day,position) deferrable initially deferred
);
alter table public.activities enable row level security;
revoke all on public.activities from public,anon,authenticated;
grant select on public.activities to authenticated;
create policy members_read_activities on public.activities for select to authenticated
  using (private.my_role(trip_id) is not null);

-- Store local wall times for editing and actual instants for conflicts and upcoming plans.
create function private.activity_clock() returns trigger
language plpgsql set search_path = '' as $$
declare
  journey public.trips;
  finish timestamp;
begin
  select * into strict journey from public.trips where id = new.trip_id;
  if new.day not between journey.start_date and journey.end_date then
    raise exception 'Outside trip' using errcode='22008';
  end if;
  new.starts_at := (new.day + new.start_time) at time zone journey.time_zone;
  new.ends_at := new.starts_at + new.duration_minutes * interval '1 minute';
  if new.end_time is not null then
    finish := new.day + new.end_time;
    if new.end_time < new.start_time then finish := finish + interval '1 day'; end if;
    new.ends_at := finish at time zone journey.time_zone;
    if (new.ends_at at time zone journey.time_zone) <> finish then
      raise exception 'Nonexistent local end time' using errcode='22008';
    end if;
  end if;
  if (new.starts_at at time zone journey.time_zone) <> (new.day + new.start_time)
     or new.ends_at <= new.starts_at then
    raise exception 'Invalid local time' using errcode='22008';
  end if;
  return new;
end;
$$;
create trigger activity_clock before insert or update of day,start_time,end_time,duration_minutes
  on public.activities for each row execute function private.activity_clock();

-- When dates shrink, keep displaced items after existing unscheduled items.
create function private.adjust_itinerary() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with displaced as (
    select id, row_number() over(order by day nulls first, position) as slot
    from public.activities where trip_id=new.id
      and (day is null or day not between new.start_date and new.end_date)
  )
  update public.activities a set day=null,position=d.slot from displaced d where a.id=d.id;
  if old.time_zone <> new.time_zone then
    update public.activities set day=day where trip_id=new.id and day is not null;
  end if;
  return new;
end;
$$;
create trigger adjust_itinerary after update of start_date,end_date,time_zone on public.trips
  for each row when (old.start_date <> new.start_date or old.end_date <> new.end_date or old.time_zone <> new.time_zone)
  execute function private.adjust_itinerary();

-- Single writer. Lock the trip and membership, compare the shared revision, then
-- close the old gap and open the destination slot in the same transaction.
create function public.change_activity(
  target uuid, expected_revision integer, operation text, item uuid, payload jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous public.activities;
  entry public.activities;
  trip_currency text;
  slot integer;
  last_slot integer;
begin
  if operation is null or operation not in ('create','edit','duplicate','move','delete') then
    raise invalid_parameter_value;
  end if;
  if private.my_role(target) is null then raise insufficient_privilege; end if;
  perform 1 from public.trips where id=target for update;
  perform 1 from public.trip_members where trip_id=target and user_id=auth.uid()
    and role in ('owner','editor') for share;
  if not found then raise insufficient_privilege; end if;

  -- The existing check_trip trigger increments revision on every update.
  update public.trips set revision=revision where id=target and revision=expected_revision
    returning currency into trip_currency;
  if not found then raise exception 'Stale itinerary' using errcode='40001'; end if;

  if operation <> 'create' then
    select * into previous from public.activities where id=item and trip_id=target;
    if not found then raise insufficient_privilege; end if;
    entry := previous;
  else
    entry.id := gen_random_uuid();
    entry.trip_id := target;
  end if;

  if operation in ('edit','create') then
    entry.title := trim(payload->>'title');
    entry.category := (payload->>'category')::public.activity_category;
    entry.description := payload->>'description';
    entry.day := (payload->>'day')::date;
    entry.start_time := (payload->>'start_time')::time;
    entry.end_time := (payload->>'end_time')::time;
    entry.duration_minutes := (payload->>'duration_minutes')::integer;
    entry.address := payload->>'address';
    entry.latitude := (payload->>'latitude')::double precision;
    entry.longitude := (payload->>'longitude')::double precision;
    entry.cost_minor := (payload->>'cost_minor')::bigint;
    entry.currency := case when previous.cost_minor is not null then previous.currency else trip_currency end;
    entry.website := payload->>'website';
    entry.notes := payload->>'notes';
    if operation='edit' and previous.day is not distinct from entry.day then slot := previous.position; end if;
  elsif operation='duplicate' then
    entry.id := gen_random_uuid();
    entry.title := 'Copy of ' || left(previous.title,142);
    slot := previous.position + 1;
  elsif operation='move' then
    entry.day := (payload->>'day')::date;
    slot := (payload->>'position')::integer;
  end if;

  if operation in ('edit','move','delete') then
    update public.activities set position=position-1
      where trip_id=target and day is not distinct from previous.day and position>previous.position;
  end if;
  if operation='delete' then
    delete from public.activities where trip_id=target and id=item;
    return item;
  end if;

  select count(*)+1 into last_slot from public.activities
    where trip_id=target and day is not distinct from entry.day and id<>entry.id;
  entry.position := coalesce(slot,last_slot);
  if entry.position not between 1 and last_slot then raise invalid_parameter_value; end if;
  update public.activities set position=position+1
    where trip_id=target and day is not distinct from entry.day and id<>entry.id and position>=entry.position;
  if operation in ('create','duplicate') then
    insert into public.activities select entry.*;
  else
    update public.activities set
      (title,category,description,day,position,start_time,end_time,duration_minutes,
       address,latitude,longitude,cost_minor,currency,website,notes) =
      (entry.title,entry.category,entry.description,entry.day,entry.position,entry.start_time,
       entry.end_time,entry.duration_minutes,entry.address,entry.latitude,entry.longitude,
       entry.cost_minor,entry.currency,entry.website,entry.notes)
      where trip_id=target and id=item;
  end if;
  return entry.id;
end;
$$;

revoke all on function private.activity_clock(),private.adjust_itinerary(),
  public.change_activity(uuid,integer,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.change_activity(uuid,integer,text,uuid,jsonb) to authenticated;
commit;
