begin;

-- change_activity writes day on the target even for same-day moves.
-- Exclude its position-only shifts of other rows so one gesture generates
-- one history entry and one signal per member, even for long itineraries.
drop trigger history_activities on public.activities;
create trigger history_activities after insert or delete or update of day, title
 on public.activities for each row execute function private.record_change('an activity');

commit;
