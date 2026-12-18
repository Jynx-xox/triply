-- Local stack only. Fail closed if migrations broaden the exposed schema.
begin;
set local plpgsql.check_asserts=on;
do $audit$
begin
  assert not exists (
    select from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')
      and (not relrowsecurity or has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE'))
  ), 'Missing RLS or unexpected anonymous table access';
  assert not exists (
    select from pg_proc where pronamespace='public'::regnamespace and prosecdef
      and not coalesce(proconfig @> array['search_path=""'], false)
  ), 'Unpinned definer search path';
  assert not exists (
    select from pg_class where relnamespace='private'::regnamespace and relkind in ('r','v')
      and (has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE'))
  ), 'Private tables exposed';
  assert not has_table_privilege('authenticated','public.trip_members','INSERT,UPDATE,DELETE');
  assert exists (select from storage.buckets where id='triply-documents' and not public and file_size_limit=2000000);
  assert (select relrowsecurity from pg_class where oid='storage.objects'::regclass);
  assert not exists (
    select from pg_publication_tables where pubname='supabase_realtime'
      and (schemaname,tablename) <> ('public','trip_sync')
  ), 'Unexpected published tables';
end
$audit$;
rollback;
