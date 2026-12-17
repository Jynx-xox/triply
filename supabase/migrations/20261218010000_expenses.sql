begin;
-- Forward-only. Preserve traveler identities after membership changes.
create table public.travelers(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 member uuid,
 name text not null check(length(trim(name)) between 1 and 60),
 unique(trip_id,member),unique(trip_id,id)
);
alter table public.travelers enable row level security;
revoke all on public.travelers from public,anon,authenticated;
grant select,insert(trip_id,name) on public.travelers to authenticated;
create policy traveler_read on public.travelers for select to authenticated using(private.my_role(trip_id) is not null);
create policy traveler_add on public.travelers for insert to authenticated with check(private.my_role(trip_id) in ('owner','editor') and member is null);
insert into public.travelers(trip_id,member,name)
 select m.trip_id,m.user_id,coalesce(p.display_name,'Traveler') from public.trip_members m join public.profiles p on p.id=m.user_id;
create function private.add_traveler() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.travelers(trip_id,member,name)
 select new.trip_id,new.user_id,coalesce(display_name,'Traveler') from public.profiles where id=new.user_id
 on conflict(trip_id,member) do nothing;
 return new;
end;
$$;
create trigger add_traveler after insert on public.trip_members for each row execute function private.add_traveler();

alter table public.trips add column estimates jsonb not null default '{}';
grant update(estimates) on public.trips to authenticated;

create table public.expenses(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 payer uuid not null,
 foreign key(trip_id,payer) references public.travelers(trip_id,id) on delete cascade,
 spent_on date not null check(isfinite(spent_on)),
 description text not null check(length(trim(description)) between 1 and 200),
 category text not null,
 base_currency text not null,
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
 rate text not null check(rate ~ '^[0-9]{1,9}([.][0-9]{1,12})?$' and rate::numeric>0),
 method text not null check(method in ('Equal','Amounts','Percent','Settlement')),
 weights jsonb not null,
 revision integer not null default 1
);
create index trip_spending on public.expenses(trip_id,spent_on);
alter table public.expenses enable row level security;
revoke all on public.expenses from public,anon,authenticated;
grant select,delete,insert(trip_id,base_currency,payer,spent_on,description,category,currency,amount_minor,rate,method,weights),
update(payer,spent_on,description,category,currency,amount_minor,rate,method,weights) on public.expenses to authenticated;
create policy expense_read on public.expenses for select to authenticated using(private.my_role(trip_id) is not null);
create policy expense_write on public.expenses for all to authenticated using(private.my_role(trip_id) in ('owner','editor')) with check(private.my_role(trip_id) in ('owner','editor'));

create function private.valid_category(label text) returns boolean language sql immutable set search_path='' as $$
 select label in ('Flights','Accommodation','Transport','Food','Activities','Shopping','Other')
$$;
create function private.validate_estimates() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.currency<>old.currency and (old.estimates<>'{}' or exists(select from public.expenses where trip_id=old.id)) then
   raise exception 'Ledger currency locked' using errcode='23514'; end if;
 if exists(select from jsonb_each(new.estimates) where not private.valid_category(key)
   or jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,15}$') then raise invalid_parameter_value; end if;
 return new;
end;
$$;
create trigger validate_estimates before update of currency,estimates on public.trips for each row execute function private.validate_estimates();

create function private.validate_expense() returns trigger language plpgsql security definer set search_path='' as $$
declare base text; n int; total numeric;
begin
 select currency into strict base from public.trips where id=new.trip_id for share;
 if new.base_currency<>base or (tg_op='UPDATE' and (new.method='Settlement')<>(old.method='Settlement')) then raise invalid_parameter_value; end if;
 if new.currency=base and new.rate::numeric<>1 then raise invalid_parameter_value; end if;
 if tg_op='UPDATE' then new.revision:=old.revision+1; end if;
 if pg_column_size(new.weights)>32000 or exists(
   select from jsonb_each(new.weights) s where jsonb_typeof(value)<>'number'
    or value::text !~ '^[1-9][0-9]{0,14}$'
    or not exists(select from public.travelers where trip_id=new.trip_id and id::text=s.key)
    or (new.method in ('Equal','Settlement') and value::text<>'1')
 ) then raise invalid_parameter_value; end if;
 select count(*),sum(value::numeric) into n,total from jsonb_each_text(new.weights);
 if n=0 or (new.method='Amounts' and total<>new.amount_minor) or (new.method='Percent' and total<>10000)
   or (new.method='Settlement' and (n<>1 or new.weights ? new.payer::text or new.category<>'Settlement' or new.currency<>base))
   or (new.method<>'Settlement' and not private.valid_category(new.category)) then raise invalid_parameter_value; end if;
 return new;
end;
$$;
create trigger validate_expense before insert or update on public.expenses for each row execute function private.validate_expense();

-- One private receipt per expense. Reuse the 2 MB bucket and isolate keys with a prefix.
create table public.receipts(
 id uuid primary key default gen_random_uuid(),
 expense_id uuid unique not null references public.expenses on delete cascade,
 mime text not null check(mime in ('application/pdf','image/png','image/jpeg','image/webp')),
 bytes int not null check(bytes between 1 and 2000000)
);
alter table public.receipts enable row level security;
revoke all on public.receipts from public,anon,authenticated;
grant select,delete,insert(expense_id,mime,bytes) on public.receipts to authenticated;
create policy receipt_read on public.receipts for select to authenticated using(exists(select from public.expenses where id=expense_id));
create function private.receipt_editor(entry uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.expenses where id=entry and method<>'Settlement' and private.my_role(trip_id) in ('owner','editor'))
$$;
create policy receipt_write on public.receipts for all to authenticated using(private.receipt_editor(expense_id)) with check(private.receipt_editor(expense_id));
create function private.guard_receipt() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   if exists(select from storage.objects where bucket_id='triply-documents' and name='receipts/'||old.id::text) then
     raise foreign_key_violation; end if;
   return old;
 end if;
 perform pg_advisory_xact_lock(817074);
 if (select count(*) from public.receipts)>=50 then raise check_violation; end if;
 return new;
end;
$$;
create trigger guard_receipt before insert or delete on public.receipts for each row execute function private.guard_receipt();
create function private.upload_receipt(path text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform from public.receipts where 'receipts/'||id::text=path and private.receipt_editor(expense_id) for key share;
 return found;
end;
$$;
create policy receipt_upload on storage.objects for insert to authenticated with check(bucket_id='triply-documents' and private.upload_receipt(name));
create policy receipt_download on storage.objects for select to authenticated using(bucket_id='triply-documents' and exists(select from public.receipts where 'receipts/'||id::text=name));
create policy receipt_remove on storage.objects for delete to authenticated using(bucket_id='triply-documents' and exists(select from public.receipts where 'receipts/'||id::text=name and private.receipt_editor(expense_id)));
revoke all on function private.guard_receipt(),private.upload_receipt(text),private.receipt_editor(uuid),private.validate_expense(),private.validate_estimates(),private.add_traveler(),private.valid_category(text) from public,anon,authenticated;
grant execute on function private.upload_receipt(text),private.receipt_editor(uuid) to authenticated;
commit;
