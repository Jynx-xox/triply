begin;
-- Forward-only. The existing itinerary RPC still updates the shared revision as a definer.
drop policy contributors_edit on public.trips;
create policy owner_settings on public.trips for update to authenticated
 using (owner_id=auth.uid()) with check(owner_id=auth.uid());

-- Only the owner trigger and the guarded membership functions can write.
revoke insert(trip_id,user_id,role), update(role), delete on public.trip_members from authenticated;
alter table public.trip_members add column version uuid not null default gen_random_uuid();

create table private.trip_invitations (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 digest bytea not null unique,
 role public.trip_role not null check(role<>'owner'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '48 hours'
);
create index invitations_by_trip on private.trip_invitations(trip_id,expires_at);
revoke all on private.trip_invitations from public,anon,authenticated;
alter table private.trip_invitations enable row level security;

create function public.issue_invitation(target uuid, access_role public.trip_role)
returns table(invite_id uuid, secret text, expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare raw text;
begin
 perform from public.trips where id=target and owner_id=auth.uid() for update;
 if not found or access_role not in ('viewer','editor') then raise insufficient_privilege; end if;
 delete from private.trip_invitations i where i.trip_id=target and i.expires_at<=clock_timestamp();
 if (select count(*) from private.trip_invitations where trip_id=target)>=10 then raise check_violation; end if;
 raw:=encode(extensions.gen_random_bytes(32),'hex');
 return query insert into private.trip_invitations as i(trip_id,digest,role)
   values(target,sha256(convert_to(raw,'UTF8')),access_role)
   returning i.id,raw,i.expires_at;
end;
$$;

create function public.pending_invitations(target uuid)
returns table(invite_id uuid, access_role public.trip_role, expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select i.id,i.role,i.expires_at from private.trip_invitations i
 where i.trip_id=target and private.my_role(target)='owner' and i.expires_at>now() order by i.created_at desc
$$;

create function public.revoke_invitation(target uuid, invite uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 delete from private.trip_invitations where id=invite and trip_id=target and private.my_role(target)='owner';
 return found;
end;
$$;

-- Do not accept a user id or role here. Concurrent redemptions compete for the same row.
create function public.accept_invitation(secret text) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation private.trip_invitations;
begin
 if auth.uid() is null or secret !~ '^[0-9a-f]{64}$' then raise insufficient_privilege; end if;
 delete from private.trip_invitations where digest=sha256(convert_to(secret,'UTF8'))
  and expires_at>clock_timestamp() returning * into invitation;
 if not found or invitation.expires_at<=clock_timestamp() or private.my_role(invitation.trip_id) is not null then
   raise insufficient_privilege;
 end if;
 insert into public.trip_members(trip_id,user_id,role) values(invitation.trip_id,auth.uid(),invitation.role);
 return invitation.trip_id;
end;
$$;

create function public.member_list(target uuid)
returns table(member_id uuid, member_name text, member_role public.trip_role, is_self boolean, version uuid)
language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(p.display_name,'Traveler'),m.role,m.user_id=auth.uid(),m.version
 from public.trip_members m join public.profiles p on p.id=m.user_id
 where m.trip_id=target and private.my_role(target) is not null order by m.role,p.display_name,m.user_id
$$;

create function public.change_member(target uuid, person uuid, expected uuid, operation text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if operation='leave' then
   person:=auth.uid();
 elsif private.my_role(target) is distinct from 'owner' then raise insufficient_privilege;
 end if;
 if operation in ('remove','leave') then
   delete from public.trip_members where trip_id=target and user_id=person and role<>'owner' and version=expected;
 elsif operation in ('viewer','editor') then
   update public.trip_members set role=operation::public.trip_role,version=gen_random_uuid()
     where trip_id=target and user_id=person and role<>'owner' and version=expected;
 else raise invalid_parameter_value; end if;
 return found;
end;
$$;
revoke all on function public.issue_invitation(uuid,public.trip_role),public.pending_invitations(uuid),
 public.revoke_invitation(uuid,uuid),public.accept_invitation(text),public.member_list(uuid),
 public.change_member(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.issue_invitation(uuid,public.trip_role),public.pending_invitations(uuid),
 public.revoke_invitation(uuid,uuid),public.accept_invitation(text),public.member_list(uuid),
 public.change_member(uuid,uuid,uuid,text) to authenticated;

-- Only opaque per-member invalidations enter the publication. No source rows or changesets.
create table public.trip_sync (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 recipient uuid not null references public.profiles on delete cascade,
 stamp uuid not null default gen_random_uuid(),
 revoked boolean not null default false,
 unique(trip_id,recipient)
);
insert into public.trip_sync(trip_id,recipient) select trip_id,user_id from public.trip_members;
alter table public.trip_sync enable row level security;
revoke all on public.trip_sync from public,anon,authenticated;
grant select on public.trip_sync to authenticated;
create policy own_signal on public.trip_sync for select to authenticated
 using (recipient=auth.uid() and (revoked or private.my_role(trip_id) is not null));
alter publication supabase_realtime add table public.trip_sync;

create table public.trip_history (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 occurred_at timestamptz not null default clock_timestamp(),
 actor text not null,
 summary text not null,
 restricted boolean not null default false,
 creator uuid
);
create index recent_trip_history on public.trip_history(trip_id,occurred_at desc,id);
alter table public.trip_history enable row level security;
revoke all on public.trip_history from public,anon,authenticated;
grant select on public.trip_history to authenticated;
create policy history_members on public.trip_history for select to authenticated
 using (private.my_role(trip_id) is not null and
   (not restricted or private.my_role(trip_id)='owner' or creator=auth.uid()));

create function private.record_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 row_data jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 target uuid:=(row_data->>'trip_id')::uuid;
 subject text:=tg_argv[0];
 label text;
 verb text:=case tg_op when 'INSERT' then 'added' when 'DELETE' then 'removed' else 'updated' end;
 restricted boolean:=false;
 creator uuid;
 who text;
 message text;
 person uuid;
begin
 if tg_table_name='trips' then
   target:=new.id;
   if (to_jsonb(new)-'revision')=(to_jsonb(old)-'revision') then return null; end if;
   if new.estimates<>old.estimates or new.budget_minor is distinct from old.budget_minor then subject:='the budget'; end if;
 elsif tg_table_name='trip_members' then
   person:=(row_data->>'user_id')::uuid;
   if tg_op='INSERT' then
     insert into public.trip_sync(trip_id,recipient) values(target,person)
       on conflict(trip_id,recipient) do update set revoked=false,stamp=gen_random_uuid();
     message:=case when new.role='owner' then 'created the trip' else 'joined as '||new.role::text end;
   elsif tg_op='DELETE' then
     update public.trip_sync set revoked=true,stamp=gen_random_uuid() where trip_id=target and recipient=person;
     message:=case when person=auth.uid() then 'left the trip' else 'removed '||coalesce((select display_name from public.profiles where id=person),'a member') end;
   else
     message:='changed the role of '||coalesce((select display_name from public.profiles where id=person),'a member')||' to '||new.role::text;
   end if;
 elsif tg_table_name='activities' then
   label:=row_data->>'title';
   if tg_op='UPDATE' then
     if (to_jsonb(new)-'position')=(to_jsonb(old)-'position') then
       if new.position=old.position then return null; end if;
       verb:='reordered';
     elsif new.day is distinct from old.day then verb:='moved'; end if;
   end if;
 elsif tg_table_name='reservations' then
   restricted:=not (row_data->>'shared')::boolean;
   creator:=(row_data->>'creator')::uuid;
   if tg_op='UPDATE' and old.shared and not new.shared then
     restricted:=false;creator:=null;message:='withdrew a shared reservation';
   end if;
 elsif tg_table_name='reservation_files' then
   select r.trip_id,not r.shared,r.creator into target,restricted,creator from public.reservations r where r.id=(row_data->>'reservation_id')::uuid;
 elsif tg_table_name='receipts' then
   select e.trip_id into target from public.expenses e where e.id=(row_data->>'expense_id')::uuid;
 elsif tg_table_name='expenses' then
   if row_data->>'method'='Settlement' then subject:='a settlement'; else label:=row_data->>'category'; end if;
 elsif tg_table_name='travelers' then
   if new.member is not null then return null; end if;
   label:=new.name;
 elsif tg_table_name='flight_trackers' then
   if tg_op='UPDATE' and new.revision=old.revision and new.checked_at is not distinct from old.checked_at and new.last_issue is not distinct from old.last_issue then return null; end if;
   label:=(row_data->'criteria'->>'departure_id')||' → '||(row_data->'criteria'->>'arrival_id');
 elsif tg_table_name='stay_watches' then
   select trip_id into target from public.stay_searches where id=(row_data->>'search_id')::uuid;
   if row_data->>'property'='' and tg_op='INSERT' then return null; end if;
   label:=row_data->>'name';
 elsif tg_table_name='stay_searches' then
   if tg_op='UPDATE' and new.checked_at is not distinct from old.checked_at and new.last_issue is not distinct from old.last_issue then return null; end if;
   label:=row_data->'criteria'->>'q';
 elsif tg_table_name='trip_invitations' then
   restricted:=true;
   message:=case when tg_op='INSERT' then 'created a '||new.role::text||' invitation' else 'closed an invitation' end;
 end if;
 if target is null or not exists(select from public.trips where id=target) then return null; end if;
 who:=case when auth.uid() is null then 'Triply' else coalesce((select display_name from public.profiles where id=auth.uid()),'A traveler') end;
 insert into public.trip_history(trip_id,actor,summary,restricted,creator) values(target,who,
   coalesce(message,verb||' '||subject||coalesce(' · '||left(label,100),'')),restricted,creator);
 delete from public.trip_history where id in (select h.id from public.trip_history h where h.trip_id=target
   order by h.occurred_at desc,h.id offset 100);
 update public.trip_sync s set stamp=gen_random_uuid()
  where s.trip_id=target and not s.revoked and (not restricted or s.recipient=creator or
    s.recipient=(select owner_id from public.trips where id=target));
 return null;
end;
$$;
revoke all on function private.record_change() from public,anon,authenticated;
create trigger history_trip after update on public.trips for each row execute function private.record_change('trip settings');
create trigger history_members after insert or update or delete on public.trip_members for each row execute function private.record_change('membership');
create trigger history_invitations after insert or delete on private.trip_invitations for each row execute function private.record_change('invitation');
create trigger history_activities after insert or update or delete on public.activities for each row execute function private.record_change('an activity');
create trigger history_bookings after insert or update or delete on public.reservations for each row execute function private.record_change('a reservation');
create trigger history_files after insert or delete on public.reservation_files for each row execute function private.record_change('a booking document');
create trigger history_expenses after insert or update or delete on public.expenses for each row execute function private.record_change('an expense');
create trigger history_receipts after insert or delete on public.receipts for each row execute function private.record_change('a receipt');
create trigger history_travelers after insert on public.travelers for each row execute function private.record_change('a traveler');
create trigger history_flights after insert or update or delete on public.flight_trackers for each row execute function private.record_change('a flight tracker');
create trigger history_stays after insert or update or delete on public.stay_searches for each row execute function private.record_change('a hotel search');
create trigger history_options after insert or update or delete on public.stay_watches for each row execute function private.record_change('a hotel watch');
commit;
