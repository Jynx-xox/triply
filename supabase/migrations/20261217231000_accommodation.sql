begin;
-- Forward-only additions. Each saved party maps to a normalized provider query.
create table public.stay_searches (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 criteria jsonb not null,
 guests int not null check(guests between 1 and 24),
 rooms int not null check(rooms between 1 and 8 and rooms<=guests),
 created_at timestamptz not null default now(),
 offers jsonb not null default '[]',
 checked_at timestamptz,
 next_check timestamptz not null default now(),
 last_issue text,
 unique(trip_id,criteria,guests,rooms)
);
create table public.stay_watches (
 id uuid primary key default gen_random_uuid(),
 search_id uuid not null references public.stay_searches on delete cascade,
 property text not null default '',
 name text not null,
 monitoring boolean not null default false,
 revision int not null default 1,
 unique(search_id,property)
);
create table public.stay_prices (
 watch_id uuid references public.stay_watches on delete cascade,
 observed_at timestamptz not null,
 amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
 previous_minor bigint,
 property_name text not null,
 primary key(watch_id,observed_at)
);
create table public.stay_follows (
 watch_id uuid references public.stay_watches on delete cascade,
 user_id uuid default auth.uid() references public.profiles on delete cascade,
 read_at timestamptz not null default now(),
 primary key(watch_id,user_id)
);
alter table public.stay_searches enable row level security;
alter table public.stay_watches enable row level security;
alter table public.stay_prices enable row level security;
alter table public.stay_follows enable row level security;
revoke all on public.stay_searches,public.stay_watches,public.stay_prices,public.stay_follows from public,anon,authenticated;
grant select on public.stay_searches,public.stay_watches,public.stay_prices,public.stay_follows to authenticated;
create policy stays_read on public.stay_searches for select to authenticated using(private.my_role(trip_id) is not null);
create policy watches_read on public.stay_watches for select to authenticated using(exists(select from public.stay_searches where id=search_id));
create policy rates_read on public.stay_prices for select to authenticated using(exists(select from public.stay_watches where id=watch_id));
create policy stay_follows_read on public.stay_follows for select to authenticated using(user_id=auth.uid() and exists(select from public.stay_watches where id=watch_id));

create function public.manage_stay(trip uuid, action text, search uuid default null, choice text default '',
 expected int default null, destination text default null, arrival date default null, departure date default null,
 adults int default null, room_count int default null, code text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  member public.trip_role;
  s public.stay_searches;
  w public.stay_watches;
  item jsonb;
  params jsonb;
begin
  select role into member from public.trip_members where trip_id=trip and user_id=auth.uid() for share;
  if not found or (member='viewer' and action not in ('follow','mute','read')) then raise insufficient_privilege; end if;
  if action='search' then
    destination:=lower(trim(regexp_replace(destination,'[[:space:]]+',' ','g')));
    if (length(destination) between 1 and 120 and arrival>=(now() at time zone 'UTC')::date
      and departure>arrival and departure-arrival<=60 and adults between 1 and 24 and room_count between 1 and least(8,adults)
      and ceil(adults::numeric/nullif(room_count,0))<=6 and code ~ '^[A-Z]{3}$') is not true then raise invalid_parameter_value; end if;
    params:=jsonb_build_object('q',destination,'check_in_date',arrival,'check_out_date',departure,
      'currency',code,'adults',ceil(adults::numeric/room_count)::int::text,'engine','google_hotels');
    insert into public.stay_searches(trip_id,criteria,guests,rooms) values(trip,params,adults,room_count)
      on conflict(trip_id,criteria,guests,rooms) do update set rooms=excluded.rooms returning * into s;
    insert into public.stay_watches(search_id,name) values(s.id,destination) on conflict do nothing;
    return s.id;
  end if;
  select * into s from public.stay_searches where id=search and trip_id=trip for update;
  if not found then raise insufficient_privilege; end if;
  if action='save' then
    select value into strict item from jsonb_array_elements(s.offers) where value->>'key'=choice;
    insert into public.stay_watches(search_id,property,name) values(search,choice,item->>'name') returning * into w;
    insert into public.stay_prices(watch_id,observed_at,amount_minor,property_name)
      values(w.id,s.checked_at,(item->>'amount')::bigint,w.name);
    return search;
  end if;
  select * into w from public.stay_watches where search_id=search and property=choice for update;
  if not found or expected is distinct from w.revision then raise serialization_failure; end if;
  if action='delete' then
    if choice='' then delete from public.stay_searches where id=search;
    else delete from public.stay_watches where id=w.id; end if;
  elsif action in ('monitor','pause') then
    update public.stay_watches set monitoring=action='monitor',revision=revision+1 where id=w.id;
    if action='monitor' then
      insert into public.stay_follows(watch_id) values(w.id) on conflict do nothing;
      update public.stay_searches set next_check=least(next_check,now()) where id=search;
    end if;
  elsif action='follow' then insert into public.stay_follows(watch_id) values(w.id) on conflict do nothing;
  elsif action='mute' then delete from public.stay_follows where watch_id=w.id and user_id=auth.uid();
  elsif action='read' then update public.stay_follows set read_at=now() where watch_id=w.id and user_id=auth.uid();
  else raise invalid_parameter_value; end if;
  return search;
end;
$$;

create function public.stay_drops()
returns table(trip_id uuid, watch_id uuid, name text, currency text, observed_at timestamptz, previous_minor bigint, amount_minor bigint)
language sql stable security invoker set search_path='' as $$
  select s.trip_id,w.id,w.name,s.criteria->>'currency',p.observed_at,p.previous_minor,p.amount_minor
  from public.stay_follows f join public.stay_watches w on w.id=f.watch_id
  join public.stay_searches s on s.id=w.search_id join public.stay_prices p on p.watch_id=w.id
  where f.user_id=auth.uid() and p.observed_at>f.read_at and p.amount_minor<p.previous_minor
  order by p.observed_at desc
$$;
revoke all on function public.manage_stay(uuid,text,uuid,text,int,text,date,date,int,int,text),public.stay_drops() from public,anon;
grant execute on function public.manage_stay(uuid,text,uuid,text,int,text,date,date,int,int,text),public.stay_drops() to authenticated;
create function private.clear_stay_follows() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.stay_follows f using public.stay_watches w,public.stay_searches s
  where w.search_id=s.id and f.watch_id=w.id and s.trip_id=old.trip_id and f.user_id=old.user_id;
  return old;
end;
$$;
revoke all on function private.clear_stay_follows() from public,anon,authenticated;
create trigger clear_stay_follows after delete on public.trip_members for each row execute function private.clear_stay_follows();

-- Keep the original RPC and job names for deployments that already configured Cron and Vault.
-- Manual stay searches may be unmonitored. Keep the initiating id on the lease for that one publication.
alter table private.travel_control add column manual_search uuid;
create view private.travel_queue as
  select f.id,f.trip_id,f.criteria,f.next_check,true as monitored
  from public.flight_trackers f join public.trips t on t.id=f.trip_id
  where not f.paused and t.archived_at is null and t.end_date >= (now() at time zone t.time_zone)::date
    and f.criteria->>'outbound_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD')
  union all
  select s.id,s.trip_id,s.criteria,s.next_check,exists(select from public.stay_watches w where w.search_id=s.id and w.monitoring)
  from public.stay_searches s join public.trips t on t.id=s.trip_id
  where t.archived_at is null and t.end_date >= (now() at time zone t.time_zone)::date
    and s.criteria->>'check_in_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD');
revoke all on private.travel_queue from public,anon,authenticated;

create function private.publish_stay(params jsonb,stamp timestamptz,offers jsonb,manual uuid)
returns void language plpgsql set search_path='' as $$
declare
  s public.stay_searches;
  w public.stay_watches;
  item jsonb;
  active int;
  days_left int;
  cadence interval;
begin
  select count(distinct criteria) into active from private.travel_queue where monitored;
  select greatest(1,renewal-(now() at time zone 'UTC')::date) into days_left from private.travel_control;
  cadence:=interval '1 hour' * greatest(4,least(days_left*24,ceil(days_left*24.0*active/greatest(1,private.allowance()))));
  for s in select a.* from public.stay_searches a join private.travel_queue q on q.id=a.id
    where a.criteria=params and (q.monitored or a.id=manual) order by a.id for update of a
  loop
    update public.stay_searches set checked_at=stamp,offers=publish_stay.offers,last_issue=null,next_check=stamp+cadence where id=s.id;
    for w in select * from public.stay_watches where search_id=s.id and (monitoring or s.id=manual) loop
      select value into item from jsonb_array_elements(offers) where w.property='' or value->>'key'=w.property
        order by (value->>'amount')::bigint limit 1;
      if found then
        insert into public.stay_prices(watch_id,observed_at,amount_minor,property_name,previous_minor)
          values(w.id,stamp,(item->>'amount')::bigint,item->>'name',
            (select amount_minor from public.stay_prices where watch_id=w.id and observed_at<stamp order by observed_at desc limit 1))
          on conflict do nothing;
      end if;
    end loop;
  end loop;
end;
$$;
revoke all on function private.publish_stay(jsonb,timestamptz,jsonb,uuid) from public,anon,authenticated;
create or replace function public.claim_flight(proof text, manual_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  ctl private.travel_control;
  w private.travel_queue;
  cached private.flight_cache;
  job uuid:=gen_random_uuid();
begin
  perform private.check_job(proof);
  if manual_id is not null then
    if not exists(select from private.travel_queue where id=manual_id and private.my_role(trip_id) in ('owner','editor'))
      then raise insufficient_privilege; end if;
    insert into private.manual_refresh values(auth.uid(),now()) on conflict(actor) do update
      set attempted_at=now() where private.manual_refresh.attempted_at<=now()-interval '5 minutes';
    if not found then return jsonb_build_object('state','cooldown'); end if;
  end if;
  select * into ctl from private.travel_control for update;
  if ctl.expires>now() then return jsonb_build_object('state','busy'); end if;
  select * into w from private.travel_queue q where (manual_id is null and q.monitored and q.next_check<=now()) or q.id=manual_id order by q.next_check,q.id limit 1;
  if not found then return jsonb_build_object('state','idle'); end if;
  select * into cached from private.flight_cache where criteria=w.criteria;
  if cached.observed_at>now()-interval '1 hour' then
    if w.criteria->>'engine'='google_hotels' then
      perform private.publish_stay(w.criteria,cached.observed_at,cached.details,manual_id);
    else perform private.publish_fare(w.criteria,cached.observed_at,cached.fare,cached.details); end if;
    return jsonb_build_object('state','cached');
  end if;
  if cached.tried_at>now()-interval '15 minutes' then
    update public.stay_searches set next_check=cached.tried_at+interval '15 minutes' where criteria=w.criteria and next_check<=now();
    update public.flight_trackers set next_check=cached.tried_at+interval '15 minutes' where criteria=w.criteria and next_check<=now();
    return jsonb_build_object('state','cooldown');
  end if;
  if ctl.blocked_until>now() then return jsonb_build_object('state',ctl.reason); end if;
  if (select count(*) from private.travel_requests where reserved_at>now()-interval '32 days')>=225
    then return jsonb_build_object('state','quota'); end if;
  update private.travel_control set manual_search=manual_id,lease=job,expires=now()+interval '2 minutes',criteria=w.criteria,
    source=case when manual_id is null then 'scheduled' else 'manual' end where singleton;
  return jsonb_build_object('state','ready','token',job,'criteria',w.criteria);
end;
$$;

create or replace function public.reserve_travel(proof text, job uuid, period_end date, searches_left int, hour_left int)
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
  if not exists(select from private.travel_queue q where q.criteria=ctl.criteria and (q.monitored or q.id=ctl.manual_search)) then
    update private.travel_control set lease=null,expires=null where singleton;
    return false;
  end if;
  insert into private.travel_requests(token,engine,source,renewal) values(job,coalesce(ctl.criteria->>'engine','google_flights'),ctl.source,period_end);
  update private.travel_control set provider_remaining=provider_remaining-1,reason=null,blocked_until=null where singleton;
  insert into private.flight_cache(criteria,tried_at) values(ctl.criteria,now())
    on conflict(criteria) do update set tried_at=now(),observed_at=null,fare=null,details=null;
  return true;
end;
$$;

create or replace function public.finish_flight(proof text,job uuid,outcome text,quote jsonb default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  ctl private.travel_control;
  stamp timestamptz;
  quoted_fare bigint;
begin
  perform private.check_job(proof);
  select * into ctl from private.travel_control where singleton for update;
  if job is null or ctl.lease is distinct from job or ctl.expires<now() then return false; end if;
  if outcome='ok' then
    select reserved_at into strict stamp from private.travel_requests where token=job;
    quoted_fare:=(quote->>'amount')::bigint;
    if quote->>'currency' is distinct from ctl.criteria->>'currency' or quoted_fare is null or quoted_fare<=0 then raise invalid_parameter_value; end if;
    update private.flight_cache set observed_at=stamp,fare=quoted_fare,details=quote->'details' where criteria=ctl.criteria;
    if ctl.criteria->>'engine'='google_hotels' then
      perform private.publish_stay(ctl.criteria,stamp,quote->'details',ctl.manual_search);
    else perform private.publish_fare(ctl.criteria,stamp,quoted_fare,quote->'details'); end if;
  else
    update public.stay_searches set last_issue=outcome,next_check=now()+interval '4 hours'
      where criteria=ctl.criteria and (id=ctl.manual_search or exists(select from public.stay_watches where search_id=stay_searches.id and monitoring));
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

create or replace function private.publish_fare(params jsonb,stamp timestamptz,fare bigint,info jsonb)
returns void language plpgsql set search_path='' as $$
declare
  cadence interval;
  active int;
  days_left int;
  w public.flight_trackers;
begin
  select count(distinct criteria) into active from private.travel_queue where monitored;
  select greatest(1,renewal-(now() at time zone 'UTC')::date) into days_left from private.travel_control;
  cadence:= interval '1 hour' * greatest(4,least(days_left*24,ceil(days_left*24.0*active/greatest(1,private.allowance()))));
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

create or replace function private.dispatch_flights() returns void language plpgsql security definer set search_path='' as $$
declare
  base text;
  proof text;
begin
  if exists(select from private.travel_control where expires>now() or blocked_until>now())
    or (select count(*) from private.travel_requests where reserved_at>now()-interval '32 days')>=225
    or (select count(*) from private.travel_requests where reserved_at>now()-interval '1 hour')>=45
    then return; end if;
  if not exists(select from private.travel_queue where monitored and next_check<=now()) then return; end if;
  select decrypted_secret into base from vault.decrypted_secrets where name='triply_origin';
  select decrypted_secret into proof from vault.decrypted_secrets where name='triply_job_secret';
  if base is null or base !~ '^https://[a-zA-Z0-9.-]+$' or proof is null or length(proof)<32 then return; end if;
  perform net.http_post(url:=base||'/api/jobs/flights',headers:=jsonb_build_object('Authorization','Bearer '||proof),body:='{}'::jsonb,timeout_milliseconds:=40000);
end;
$$;

commit;
