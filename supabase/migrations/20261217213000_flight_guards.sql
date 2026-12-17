begin;

-- Reject malformed direct RPC writes before they can occupy the scheduled queue.
create function private.valid_flight_criteria(c jsonb) returns boolean
language sql immutable set search_path='' as $$
  select (
    c ?& array['departure_id','arrival_id','outbound_date','currency','adults','travel_class','stops','include_airlines']
    and c - array['departure_id','arrival_id','outbound_date','return_date','currency','adults','travel_class','stops','include_airlines']='{}'::jsonb
    and not exists(select from jsonb_each(c) where jsonb_typeof(value)<>'string')
    and c->>'adults' ~ '^[1-9]$'
    and c->>'travel_class' ~ '^[1-4]$'
    and c->>'stops' ~ '^[0-3]$'
    and (not c ? 'return_date' or c->>'return_date' ~ '^\d{4}-\d\d-\d\d$')
    and (select count(*)<=10 and coalesce(string_agg(code,',' order by code collate "C"),'')=c->>'include_airlines'
      from (select distinct code from unnest(string_to_array(c->>'include_airlines',',')) as a(code)
            where code ~ '^([A-Z][0-9A-Z]|[0-9][A-Z])$') as airlines)
  ) is true
$$;
revoke all on function private.valid_flight_criteria(jsonb) from public,anon,authenticated;
alter table public.flight_trackers add constraint valid_flight_criteria check(private.valid_flight_criteria(criteria));

-- Avoid even queuing a server invocation during global backoff or local exhaustion.
create or replace function private.dispatch_flights() returns void language plpgsql security definer set search_path='' as $$
declare
  base text;
  proof text;
begin
  if exists(select from private.travel_control where expires>now() or blocked_until>now())
    or (select count(*) from private.travel_requests where reserved_at>now()-interval '32 days')>=225
    or (select count(*) from private.travel_requests where reserved_at>now()-interval '1 hour')>=45
    then return; end if;
  if not exists(select from public.flight_trackers f join public.trips t on t.id=f.trip_id
    where not f.paused and f.next_check<=now() and t.archived_at is null
      and t.end_date>=(now() at time zone t.time_zone)::date
      and f.criteria->>'outbound_date'>=to_char(now() at time zone 'UTC','YYYY-MM-DD')) then return; end if;
  select decrypted_secret into base from vault.decrypted_secrets where name='triply_origin';
  select decrypted_secret into proof from vault.decrypted_secrets where name='triply_job_secret';
  if base is null or base !~ '^https://[a-zA-Z0-9.-]+$' or proof is null or length(proof)<32 then return; end if;
  perform net.http_post(url:=base||'/api/jobs/flights',headers:=jsonb_build_object('Authorization','Bearer '||proof),body:='{}'::jsonb,timeout_milliseconds:=40000);
end;
$$;

commit;
