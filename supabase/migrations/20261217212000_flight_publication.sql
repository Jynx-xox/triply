begin;
-- Avoid ambiguity with the cache column. Reassess cadence by the next renewal.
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
    perform private.publish_fare(ctl.criteria,stamp,quoted_fare,quote->'details');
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

create or replace function private.publish_fare(params jsonb,stamp timestamptz,fare bigint,info jsonb)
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

commit;
