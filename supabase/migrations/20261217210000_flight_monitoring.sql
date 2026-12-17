begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;

-- Only the normalized provider parameters define a search. A price goal is local.
create table public.flight_trackers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  criteria jsonb not null check (jsonb_typeof(criteria)='object' and pg_column_size(criteria)<2048),
  target_minor bigint not null check(target_minor between 1 and 999999999999999),
  paused boolean not null default false,
  baseline uuid not null default gen_random_uuid(),
  revision int not null default 1,
  created_at timestamptz not null default now(),
  checked_at timestamptz,
  last_issue text,
  next_check timestamptz not null default now(),
  unique(trip_id,criteria)
);
create index flight_due on public.flight_trackers(next_check) where not paused;

create table public.flight_prices (
  tracker_id uuid not null references public.flight_trackers on delete cascade,
  baseline uuid not null,
  observed_at timestamptz not null,
  amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
  previous_minor bigint,
  details jsonb not null,
  primary key(tracker_id,observed_at)
);
create table public.flight_follows (
  tracker_id uuid references public.flight_trackers on delete cascade,
  user_id uuid default auth.uid() references public.profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key (tracker_id,user_id)
);

alter table public.flight_trackers enable row level security;
alter table public.flight_prices enable row level security;
alter table public.flight_follows enable row level security;
revoke all on public.flight_trackers,public.flight_prices,public.flight_follows from public,anon,authenticated;
grant select on public.flight_trackers,public.flight_prices,public.flight_follows to authenticated;
create policy flight_read on public.flight_trackers for select to authenticated
  using (private.my_role(trip_id) is not null);
create policy prices_read on public.flight_prices for select to authenticated
  using (exists(select from public.flight_trackers where id=tracker_id and baseline=flight_prices.baseline));
create policy follows_read on public.flight_follows for select to authenticated
  using (user_id=auth.uid() and exists(select from public.flight_trackers where id=tracker_id));

create function public.manage_flight(trip uuid, watch uuid, expected integer, action text,
  params jsonb default null, goal bigint default null, alerts boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  member public.trip_role;
  current_watch public.flight_trackers;
  result uuid;
begin
  select role into member from public.trip_members where trip_id=trip and user_id=auth.uid() for share;
  if not found then raise insufficient_privilege; end if;
  if action<>'create' then
    select * into current_watch from public.flight_trackers where trip_id=trip and id=watch for update;
    if not found then raise insufficient_privilege; end if;
    if expected is distinct from current_watch.revision then raise exception 'Stale tracker' using errcode='40001'; end if;
  end if;
  if action in ('follow','mute','read') then
    if action='mute' then delete from public.flight_follows where tracker_id=watch and user_id=auth.uid();
    elsif action='follow' then insert into public.flight_follows(tracker_id) values(watch) on conflict do nothing;
    else update public.flight_follows set read_at=now() where user_id=auth.uid() and tracker_id=watch;
    end if;
    return watch;
  end if;
  if member='viewer' then raise insufficient_privilege; end if;
  if action in ('create','edit') then
    if not (params ?& array['departure_id','arrival_id','outbound_date','currency','travel_class','adults','stops','include_airlines'])
       or params->>'departure_id' !~ '^[A-Z]{3}$' or params->>'arrival_id' !~ '^[A-Z]{3}$'
       or params->>'departure_id'=params->>'arrival_id' or params->>'currency' !~ '^[A-Z]{3}$'
       or params->>'outbound_date' !~ '^\d{4}-\d\d-\d\d$'
       or (params->>'outbound_date')::date < (now() at time zone 'UTC')::date
       or (params->>'return_date')::date < (params->>'outbound_date')::date
    then raise invalid_parameter_value; end if;
    if action='create' then
      insert into public.flight_trackers(trip_id,criteria,target_minor) values(trip,params,goal) returning id into result;
      if alerts then insert into public.flight_follows(tracker_id) values(result); end if;
      return result;
    end if;
    update public.flight_trackers set criteria=params,target_minor=goal,revision=revision+1,
      baseline=case when criteria<>params then gen_random_uuid() else baseline end,
      checked_at=case when criteria=params then checked_at end,
      last_issue=case when criteria=params then last_issue end,
      next_check=case when criteria<>params then now() else next_check end where id=watch;
  elsif action in ('pause','resume') then
    update public.flight_trackers set paused=action='pause',revision=revision+1,
      next_check=case when action='resume' then now() else next_check end where id=watch;
  elsif action='delete' then delete from public.flight_trackers where id=watch;
  else raise invalid_parameter_value; end if;
  return watch;
end;
$$;

-- Shared across all travel engines. No deletion, pause or provider failure refunds a request.
create table private.travel_requests (
  token uuid primary key,
  engine text not null,
  source text not null,
  renewal date not null,
  reserved_at timestamptz not null default clock_timestamp()
);
create index travel_requests_time on private.travel_requests(reserved_at);
create table private.travel_control (
  singleton bool primary key default true check(singleton),
  lease uuid, expires timestamptz, criteria jsonb, source text,
  blocked_until timestamptz, reason text,
  provider_remaining int, renewal date, verified_at timestamptz
);
insert into private.travel_control default values;
create table private.manual_refresh (actor uuid primary key, attempted_at timestamptz not null);
create table private.flight_cache (
  criteria jsonb primary key, tried_at timestamptz not null, observed_at timestamptz,
  fare bigint, details jsonb
);
revoke all on private.travel_requests,private.travel_control,private.manual_refresh,private.flight_cache from public,anon,authenticated;

create function private.check_job(proof text) returns void language plpgsql security definer set search_path='' as $$
begin
  if proof is null or length(proof)<32 or not exists (
    select from vault.decrypted_secrets where name='triply_job_secret' and decrypted_secret=proof
  ) then raise insufficient_privilege; end if;
end;
$$;

create function private.allowance() returns int language sql stable set search_path='' as $$
  select greatest(0,least(
    225-(select count(*) from private.travel_requests r where r.renewal=c.renewal or r.reserved_at>now()-interval '32 days'),
    coalesce(c.provider_remaining,225)
  ))::int from private.travel_control c
$$;

create function public.travel_allowance()
returns table(remaining int,renewal_date date,verified_at timestamptz,blocked_until timestamptz,reason text)
language sql stable security definer set search_path='' as $$
  select private.allowance(),renewal,verified_at,blocked_until,reason from private.travel_control where auth.uid() is not null
$$;

-- A single short lease covers account verification, reservation, fetch and publication.
create function public.claim_flight(proof text, manual_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  ctl private.travel_control;
  w public.flight_trackers;
  cached private.flight_cache;
  job uuid:=gen_random_uuid();
begin
  perform private.check_job(proof);
  if manual_id is not null then
    if not exists(select from public.flight_trackers where id=manual_id and private.my_role(trip_id) in ('owner','editor'))
      then raise insufficient_privilege; end if;
    insert into private.manual_refresh values(auth.uid(),now()) on conflict(actor) do update
      set attempted_at=now() where private.manual_refresh.attempted_at<=now()-interval '5 minutes';
    if not found then return jsonb_build_object('state','cooldown'); end if;
  end if;
  select * into ctl from private.travel_control for update;
  if ctl.expires>now() then return jsonb_build_object('state','busy'); end if;
  select f.* into w from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where not f.paused and t.archived_at is null and t.end_date >= (now() at time zone t.time_zone)::date
      and f.criteria->>'outbound_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD')
      and ((manual_id is null and f.next_check<=now()) or f.id=manual_id)
    order by f.next_check,f.id limit 1;
  if not found then return jsonb_build_object('state','idle'); end if;
  select * into cached from private.flight_cache where criteria=w.criteria;
  if cached.observed_at>now()-interval '1 hour' then
    perform private.publish_fare(w.criteria,cached.observed_at,cached.fare,cached.details);
    return jsonb_build_object('state','cached');
  end if;
  if cached.tried_at>now()-interval '15 minutes' then
    update public.flight_trackers set next_check=cached.tried_at+interval '15 minutes' where criteria=w.criteria and next_check<=now();
    return jsonb_build_object('state','cooldown');
  end if;
  if ctl.blocked_until>now() then return jsonb_build_object('state',ctl.reason); end if;
  if (select count(*) from private.travel_requests where reserved_at>now()-interval '32 days')>=225
    then return jsonb_build_object('state','quota'); end if;
  update private.travel_control set lease=job,expires=now()+interval '2 minutes',criteria=w.criteria,
    source=case when manual_id is null then 'scheduled' else 'manual' end where singleton;
  return jsonb_build_object('state','ready','token',job,'criteria',w.criteria);
end;
$$;

create function private.publish_fare(params jsonb,stamp timestamptz,fare bigint,info jsonb)
returns void language plpgsql set search_path='' as $$
declare
  cadence interval;
  active int;
  days_left int;
  w public.flight_trackers;
begin
  select count(distinct f.criteria) into active from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where not f.paused and t.archived_at is null and t.end_date>=(now() at time zone t.time_zone)::date
      and f.criteria->>'outbound_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD');
  select greatest(1,renewal-(now() at time zone 'UTC')::date) into days_left from private.travel_control;
  cadence:= interval '1 hour' * greatest(4,ceil(days_left*24.0*active/greatest(1,private.allowance())));
  for w in select f.* from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where f.criteria=params and not f.paused and t.archived_at is null
      and t.end_date>=(now() at time zone t.time_zone)::date
    order by f.id for update of f
  loop
    if w.checked_at is null or w.checked_at<stamp then
      insert into public.flight_prices(tracker_id,baseline,observed_at,amount_minor,previous_minor,details)
      values(w.id,w.baseline,stamp,fare,(select p.amount_minor from public.flight_prices p
        where p.tracker_id=w.id and p.baseline=w.baseline order by p.observed_at desc limit 1),info)
      on conflict do nothing;
    end if;
    update public.flight_trackers set checked_at=stamp,last_issue=null,next_check=stamp+cadence where id=w.id;
  end loop;
end;
$$;

create function public.reserve_travel(proof text, job uuid, period_end date, searches_left int, hour_left int)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  ctl private.travel_control;
  today date := (now() at time zone 'UTC')::date;
begin
  perform private.check_job(proof);
  select * into ctl from private.travel_control where singleton for update;
  if job is null or ctl.lease is distinct from job or ctl.expires<now()+interval '30 seconds'
    or exists(select from private.travel_requests where token=job) then return false; end if;
  if period_end is null or period_end not between today and today+32 or searches_left is null or searches_left not between 0 and 250 or hour_left is null then
    raise invalid_parameter_value;
  end if;
  update private.travel_control set renewal=period_end,provider_remaining=greatest(0,searches_left-25),verified_at=now() where singleton;
  if private.allowance()<=0 or hour_left<=5 or
    (select count(*) from private.travel_requests where reserved_at>now()-interval '1 hour')>=45 then
    update private.travel_control set lease=null,expires=null,reason=case when private.allowance()<=0 then 'quota' else 'limited' end,
      blocked_until=now()+interval '1 hour' where singleton;
    return false;
  end if;
  if not exists(select from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where f.criteria=ctl.criteria and not f.paused and t.archived_at is null
    and t.end_date>=(now() at time zone t.time_zone)::date
    and f.criteria->>'outbound_date'>=to_char(today,'YYYY-MM-DD')) then
    update private.travel_control set lease=null,expires=null where singleton;
    return false;
  end if;
  insert into private.travel_requests(token,engine,source,renewal) values(job,'google_flights',ctl.source,period_end);
  update private.travel_control set provider_remaining=provider_remaining-1,reason=null,blocked_until=null where singleton;
  insert into private.flight_cache(criteria,tried_at) values(ctl.criteria,now())
    on conflict(criteria) do update set tried_at=now(),observed_at=null,fare=null,details=null;
  return true;
end;
$$;

create function public.finish_flight(proof text,job uuid,outcome text,quote jsonb default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  ctl private.travel_control;
  stamp timestamptz;
  fare bigint;
begin
  perform private.check_job(proof);
  select * into ctl from private.travel_control where singleton for update;
  if job is null or ctl.lease is distinct from job or ctl.expires<now() then return false; end if;
  if outcome='ok' then
    select reserved_at into strict stamp from private.travel_requests where token=job;
    fare:=(quote->>'amount')::bigint;
    if quote->>'currency' is distinct from ctl.criteria->>'currency' or fare is null or fare<=0 then raise invalid_parameter_value; end if;
    update private.flight_cache set observed_at=stamp,fare=fare,details=quote->'details' where criteria=ctl.criteria;
    perform private.publish_fare(ctl.criteria,stamp,fare,quote->'details');
  else
    update public.flight_trackers set last_issue=outcome,next_check=now()+interval '4 hours'
      where criteria=ctl.criteria and not paused;
    if outcome in ('limited','account') then
      update private.travel_control set blocked_until=now()+interval '1 hour',reason=outcome where singleton;
    end if;
  end if;
  update private.travel_control set lease=null,expires=null,criteria=null where singleton;
  delete from private.flight_cache where tried_at<now()-interval '1 hour';
  delete from private.travel_requests where reserved_at<now()-interval '65 days' and renewal<>ctl.renewal;
  return true;
end;
$$;

-- The job is inert without both Vault entries. The secret never appears in cron.job.
create function private.dispatch_flights() returns void language plpgsql security definer set search_path='' as $$
declare
  base text;
  proof text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name='triply_origin';
  select decrypted_secret into proof from vault.decrypted_secrets where name='triply_job_secret';
  if base is null or base !~ '^https://[a-zA-Z0-9.-]+$' or proof is null or length(proof)<32 then return; end if;
  if not exists(select from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where not f.paused and f.next_check<=now() and t.archived_at is null
    and t.end_date>=(now() at time zone t.time_zone)::date
    and f.criteria->>'outbound_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD')) then return; end if;
  perform net.http_post(url:=base||'/api/jobs/flights',headers:=jsonb_build_object('Authorization','Bearer '||proof),body:='{}'::jsonb,timeout_milliseconds:=40000);
end;
$$;
revoke all on function private.check_job(text),private.allowance(),private.publish_fare(jsonb,timestamptz,bigint,jsonb),
 private.dispatch_flights() from public,anon,authenticated;
revoke all on function public.manage_flight(uuid,uuid,integer,text,jsonb,bigint,boolean),public.travel_allowance(),
 public.claim_flight(text,uuid),public.reserve_travel(text,uuid,date,integer,integer),public.finish_flight(text,uuid,text,jsonb)
 from public,anon,authenticated;
grant execute on function public.manage_flight(uuid,uuid,integer,text,jsonb,bigint,boolean),public.travel_allowance() to authenticated;
grant execute on function public.claim_flight(text,uuid),public.reserve_travel(text,uuid,date,integer,integer),public.finish_flight(text,uuid,text,jsonb) to anon,authenticated;
select cron.schedule('triply-flight-check','*/30 * * * *','select private.dispatch_flights()');
select cron.alter_job(jobid,active:=false) from cron.job where jobname='triply-flight-check';
commit;
