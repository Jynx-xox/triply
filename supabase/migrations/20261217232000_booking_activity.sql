begin;
-- Reuse the itinerary writer. The booking link and the activity must commit together.
-- Only explicitly shared bookings may create a trip-visible item.
create function public.schedule_booking(trip uuid, booking uuid, expected int, trip_revision int)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  b public.reservations;
  activity uuid;
  category text;
begin
  select * into b from public.reservations where trip_id=trip and id=booking and revision=expected
    and shared and activity_id is null for update;
  if not found then raise serialization_failure; end if;
  category:=case when b.kind='Hotel' then 'Accommodation'
    when b.kind='Restaurant' then 'Restaurant'
    when b.kind='Activity' then 'General' else 'Transportation' end;
  activity:=public.change_activity(trip,trip_revision,'create',booking,jsonb_build_object(
    'title',b.name,'category',category,'address',b.address,'day',b.starts_local::date,
    'start_time',b.starts_local::time,
    'end_time',case when b.ends_local>b.starts_local and b.ends_local<b.starts_local+interval '1 day'
      then b.ends_local::time end));
  update public.reservations set activity_id=activity where id=booking and revision=expected;
  if not found then raise insufficient_privilege; end if;
  return activity;
end;
$$;
revoke all on function public.schedule_booking(uuid,uuid,int,int) from public,anon;
grant execute on function public.schedule_booking(uuid,uuid,int,int) to authenticated;
commit;
