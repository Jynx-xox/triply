begin;
-- Forward-only. Use a follow-up migration for changes and remove objects via Storage first.
alter table public.activities add constraint activity_trip_key unique(trip_id,id);
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  creator uuid default auth.uid() references public.profiles on delete set null,
  shared boolean not null default false,
  kind text not null check(kind in ('Flight','Hotel','Car rental','Train','Bus','Restaurant','Activity')),
  name text not null check(length(trim(name)) between 1 and 150),
  confirmation text check(length(confirmation)<=150),
  starts_local timestamp(0) not null,
  ends_local timestamp(0) check(ends_local>=starts_local),
  address text check(length(address)<=500),
  cost_minor bigint check(cost_minor between 0 and 999999999999999),
  currency text not null check(currency ~ '^[A-Z]{3}$'),
  website text check(length(website)<=2048 and website ~ '^https?://[^[:space:]]+$'),
  notes text check(length(notes)<=4000),
  activity_id uuid,
  revision int not null default 1,
  foreign key(trip_id,activity_id) references public.activities(trip_id,id) on delete set null (activity_id)
);
create index reservations_upcoming on public.reservations(trip_id,starts_local);
alter table public.reservations enable row level security;
revoke all on public.reservations from public,anon,authenticated;
grant select,delete on public.reservations to authenticated;
grant insert(trip_id,shared,kind,name,confirmation,starts_local,ends_local,address,cost_minor,currency,website,notes,activity_id),
 update(shared,kind,name,confirmation,starts_local,ends_local,address,cost_minor,currency,website,notes,activity_id)
 on public.reservations to authenticated;
create policy reservation_read on public.reservations for select to authenticated using
 (private.my_role(trip_id)='owner' or (private.my_role(trip_id) is not null and (creator=auth.uid() or shared)));
create policy reservation_create on public.reservations for insert to authenticated with check
 (private.my_role(trip_id) in ('owner','editor') and creator=auth.uid());
create policy reservation_edit on public.reservations for update to authenticated using
 (private.my_role(trip_id)='owner' or (private.my_role(trip_id)='editor' and creator=auth.uid()));
create policy reservation_delete on public.reservations for delete to authenticated using
 (private.my_role(trip_id)='owner' or (private.my_role(trip_id)='editor' and creator=auth.uid()));

create function private.check_reservation() returns trigger language plpgsql security definer set search_path='' as $$
declare zone text;
begin
  if tg_op='UPDATE' then new.revision:=old.revision+1; end if;
  select time_zone into zone from public.trips where id=new.trip_id;
  if (new.starts_local at time zone zone) at time zone zone <> new.starts_local
    or (new.ends_local at time zone zone) at time zone zone <> new.ends_local then
    raise invalid_datetime_format;
  end if;
  return new;
end;
$$;
create trigger check_reservation before insert or update on public.reservations
 for each row execute function private.check_reservation();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('triply-documents','triply-documents',false,2000000,array['application/pdf','image/jpeg','image/png','image/webp']);

create table public.reservation_files (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations on delete cascade,
  filename text not null check(length(filename) between 1 and 128),
  mime text not null check(mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  bytes int not null check(bytes between 1 and 2000000)
);
create index booking_files on public.reservation_files(reservation_id);
alter table public.reservation_files enable row level security;
revoke all on public.reservation_files from public,anon,authenticated;
grant select,delete,insert(reservation_id,filename,mime,bytes) on public.reservation_files to authenticated;
create function private.can_manage_files(booking uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.reservations r where id=booking and
    (private.my_role(r.trip_id)='owner' or (private.my_role(r.trip_id)='editor' and r.creator=auth.uid())))
$$;
create policy files_read on public.reservation_files for select to authenticated using
  (exists(select from public.reservations r where r.id=reservation_id));
create policy files_insert on public.reservation_files for insert to authenticated with check(private.can_manage_files(reservation_id));
create policy files_delete on public.reservation_files for delete to authenticated using(private.can_manage_files(reservation_id));

-- Reserve one full-size slot before upload. Serializing submissions caps the whole project at 200 MB.
create function private.guard_document() returns trigger language plpgsql security definer set search_path='' as $$
declare trip uuid;
begin
  if tg_op='DELETE' then
    if exists(select from storage.objects where bucket_id='triply-documents' and name=old.id::text)
      then raise exception 'Remove documents through Storage first' using errcode='23503'; end if;
    return old;
  end if;
  if not private.can_manage_files(new.reservation_id) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(817073);
  select trip_id into trip from public.reservations where id=new.reservation_id for share;
  if (select count(*) from public.reservation_files)>=100 or
     (select count(*) from public.reservation_files f join public.reservations r on r.id=f.reservation_id where r.trip_id=trip)>=10 or
     (select count(*) from public.reservation_files where reservation_id=new.reservation_id)>=3
    then raise exception 'Attachment limit' using errcode='23514'; end if;
  return new;
end;
$$;
create trigger guard_document before insert or delete on public.reservation_files for each row execute function private.guard_document();

-- A key-share lock keeps a concurrent reservation or trip deletion from orphaning an upload.
create function private.may_upload_document(path text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform from public.reservation_files f where f.id::text=path and private.can_manage_files(f.reservation_id) for key share;
  return found;
end;
$$;
create policy document_upload on storage.objects for insert to authenticated with check
 (bucket_id='triply-documents' and private.may_upload_document(name));
create policy document_read on storage.objects for select to authenticated using
 (bucket_id='triply-documents' and exists(select from public.reservation_files f where f.id::text=name));
create policy document_delete on storage.objects for delete to authenticated using
 (bucket_id='triply-documents' and exists(select from public.reservation_files f where f.id::text=name and private.can_manage_files(f.reservation_id)));

revoke all on function private.guard_document(),private.check_reservation(),private.may_upload_document(text),private.can_manage_files(uuid) from public,anon,authenticated;
grant execute on function private.may_upload_document(text),private.can_manage_files(uuid) to authenticated;
commit;
