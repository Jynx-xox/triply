begin;

-- An observation is its own event. Reads are personal, and old baselines are excluded by RLS.
create function public.flight_drops()
returns table (trip_id uuid, tracker_id uuid, observed_at timestamptz, previous_minor bigint,
 amount_minor bigint, currency text, origin text, destination text)
language sql stable security invoker set search_path='' as $$
  select t.trip_id,t.id,p.observed_at,p.previous_minor,p.amount_minor,t.criteria->>'currency',
    t.criteria->>'departure_id',t.criteria->>'arrival_id'
  from public.flight_follows f join public.flight_trackers t on t.id=f.tracker_id
    join public.flight_prices p on p.tracker_id=t.id and p.baseline=t.baseline
  where f.user_id=auth.uid() and p.observed_at>f.read_at and p.amount_minor<p.previous_minor
  order by p.observed_at desc
$$;
revoke all on function public.flight_drops() from public,anon;
grant execute on function public.flight_drops() to authenticated;

-- A revoked member should not resume receiving alerts upon a later invitation.
create function private.clear_flight_follows() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.flight_follows f using public.flight_trackers t
   where t.id=f.tracker_id and t.trip_id=old.trip_id and f.user_id=old.user_id;
  return old;
end;
$$;
revoke all on function private.clear_flight_follows() from public,anon,authenticated;
create trigger clear_flight_follows after delete on public.trip_members
  for each row execute function private.clear_flight_follows();

commit;
