-- Run only in Triply's isolated local Supabase container. Roll back all test data.
begin;
set local timezone='UTC';
set local plpgsql.check_asserts=on;
do $test$
declare
  actor uuid:=gen_random_uuid();
  other_user uuid:=gen_random_uuid();
  proof text:=gen_random_uuid()::text;
  t1 uuid;
  t2 uuid;
  f1 uuid;
  f2 uuid;
  stay uuid;
  other_stay uuid;
  hotel_quote jsonb:='{"amount":23500,"currency":"USD","details":[{"key":"hotel","name":"Test hotel","amount":23500}]}';
  token uuid;
  params jsonb:=jsonb_build_object('departure_id','SFO','arrival_id','LAX','outbound_date',current_date+10,
    'currency','USD','adults','1','travel_class','1','stops','0','include_airlines','');
  result jsonb;
  renewal date:=current_date+25;
begin
  assert exists(select from cron.job where jobname='triply-flight-check' and not active);
  assert not exists(select from vault.decrypted_secrets where name='triply_job_secret'), 'Only run on an isolated local test stack';
  perform vault.create_secret(proof,'triply_job_secret');
  update public.flight_trackers set paused=true;
  update public.stay_watches set monitoring=false;
  delete from private.travel_requests;
  delete from private.flight_cache;
  update private.travel_control set expires=null,blocked_until=null;
  insert into auth.users(id) values(actor),(other_user);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  insert into public.trips(title,destination,time_zone,start_date,end_date)
    values('One','LA','UTC',current_date+10,current_date+12) returning id into t1;
  insert into public.trips(title,destination,time_zone,start_date,end_date)
    values('Two','LA','UTC',current_date+10,current_date+12) returning id into t2;
  f1:=public.manage_flight(t1,t1,0,'create',params,25000,true);
  f2:=public.manage_flight(t2,t2,0,'create',params,27000,false);
  begin
    perform public.manage_flight(t2,t2,0,'create',params||'{"adults":"0"}',27000,false);
    raise exception 'Invalid search accepted';
  exception when check_violation then null; end;
  assert not exists(select from vault.decrypted_secrets where name='triply_origin');
  perform vault.create_secret('https://triply.invalid','triply_origin');
  -- pg_net only sends after commit. This whole test is rolled back.
  perform private.dispatch_flights();
  assert (select count(*) from net.http_request_queue where url='https://triply.invalid/api/jobs/flights'
    and headers->>'Authorization'='Bearer '||proof)=1;
  begin
    perform public.claim_flight('wrong');
    raise exception 'Invalid proof accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',other_user::text,true);
  begin
    perform public.claim_flight(proof,f1);
    raise exception 'Unrelated account accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  result:=public.claim_flight(proof);
  assert result->>'state'='ready';
  token:=(result->>'token')::uuid;
  assert public.claim_flight(proof)->>'state'='busy';
  perform private.dispatch_flights();
  assert (select count(*) from net.http_request_queue where url='https://triply.invalid/api/jobs/flights')=1;
  assert public.reserve_travel(proof,token,renewal,250,50);
  assert not public.reserve_travel(proof,token,renewal,250,50);
  assert public.finish_flight(proof,token,'ok','{"amount":31000,"currency":"USD","details":{}}');
  assert not public.finish_flight(proof,token,'ok','{"amount":31000,"currency":"USD","details":{}}');
  assert (select count(*) from public.flight_prices where tracker_id in(f1,f2))=2;
  assert (select count(*) from private.travel_requests)=1;
  assert public.claim_flight(proof)->>'state'='idle';
  assert public.claim_flight(proof,f1)->>'state'='cached';
  assert public.claim_flight(proof,f1)->>'state'='cooldown';
  assert not exists(select from public.flight_drops() where tracker_id=f1);
  delete from private.flight_cache;
  update public.flight_trackers set next_check=now() where id=f1;
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert public.finish_flight(proof,token,'account');
  assert (select count(*) from private.travel_requests)=1;
  assert (select reason='account' and blocked_until>=now()+interval '1 hour' from private.travel_control);
  update public.flight_trackers set next_check=now() where id=f1;
  assert public.claim_flight(proof)->>'state'='account';
  update private.travel_control set blocked_until=null;
  delete from private.flight_cache;
  update public.flight_trackers set next_check=now() where id=f1;
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,249,49);
  assert public.finish_flight(proof,token,'unavailable');
  assert (select next_check >= now()+interval '4 hours' from public.flight_trackers where id=f1);
  assert public.claim_flight(proof)->>'state'='idle';
  assert (select count(*) from public.flight_prices where tracker_id=f1)=1;
  delete from private.flight_cache;
  update public.flight_trackers set next_check=now() where id=f1;
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,249,49);
  assert public.finish_flight(proof,token,'ok','{"amount":23000,"currency":"USD","details":{}}');
  assert (select count(*) from public.flight_drops() where tracker_id=f1 and previous_minor=31000 and amount_minor=23000)=1;
  assert not exists(select from public.flight_drops() where tracker_id=f2);
  update public.flight_follows set read_at=clock_timestamp() where tracker_id=f1;
  assert not exists(select from public.flight_drops() where tracker_id=f1);
  perform public.manage_flight(t1,f1,1,'edit',params||'{"adults":"2"}',24000);
  assert (select checked_at is null from public.flight_trackers where id=f1);
  -- Reserve #225 with hotel traffic already in the same ledger. A timeout never refunds it.
  insert into private.travel_requests(token,engine,source,renewal,reserved_at)
    select gen_random_uuid(),'hotels','scheduled',renewal,now()-interval '2 days' from generate_series(1,221);
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,250,50);
  assert public.finish_flight(proof,token,'failed');
  assert private.allowance()=0;
  delete from private.flight_cache;
  update public.flight_trackers set next_check=now() where id=f1;
  assert public.claim_flight(proof)->>'state'='quota';
  perform private.dispatch_flights();
  assert (select count(*) from net.http_request_queue where url='https://triply.invalid/api/jobs/flights')=1;
  assert (select count(*) from private.travel_requests)=225;
  delete from private.travel_requests;
  delete from private.flight_cache;
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert not public.reserve_travel(proof,token,renewal,25,50);
  assert not exists(select from private.travel_requests);
  update private.travel_control set blocked_until=null;
  insert into private.travel_requests(token,engine,source,renewal)
    select gen_random_uuid(),'hotels','manual',renewal from generate_series(1,45);
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert not public.reserve_travel(proof,token,renewal,250,50);
  assert public.claim_flight(proof)->>'state'='limited';
  delete from private.travel_requests;
  update private.travel_control set blocked_until=null;
  delete from private.manual_refresh m where m.actor=auth.uid();
  token:=(public.claim_flight(proof,f1)->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,250,50);
  assert public.finish_flight(proof,token,'limited');
  assert (select reason='limited' and blocked_until >= now()+interval '1 hour' from private.travel_control);
  assert (select count(*) from private.travel_requests where source='manual')=1;
  update public.flight_trackers set paused=true;
  update private.travel_control set blocked_until=null;
  stay:=public.manage_stay(t1,'search',destination=>' New   York ',arrival=>current_date+10,departure=>current_date+12,adults=>3,room_count=>2,code=>'USD');
  other_stay:=public.manage_stay(t2,'search',destination=>'new york',arrival=>current_date+10,departure=>current_date+12,adults=>2,room_count=>1,code=>'USD');
  assert public.claim_flight(proof)->>'state'='idle';
  assert public.claim_flight(proof,stay)->>'state'='cooldown';
  delete from private.manual_refresh m where m.actor=auth.uid();
  result:=public.claim_flight(proof,stay);
  assert result->'criteria'->>'adults'='2';
  token:=(result->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,249,49);
  assert public.finish_flight(proof,token,'ok',hotel_quote);
  perform public.manage_stay(t1,'save',stay,'hotel');
  perform public.manage_stay(t1,'monitor',stay,'hotel',1);
  perform public.manage_stay(t2,'monitor',other_stay,'',1);
  assert public.claim_flight(proof)->>'state'='cached';
  assert (select count(*) from private.travel_requests where engine='google_hotels')=1;
  assert (select count(*) from public.stay_prices p join public.stay_watches w on w.id=p.watch_id where w.search_id in (stay,other_stay))=3;
  delete from private.flight_cache;
  update public.stay_searches set next_check=now() where id=stay;
  token:=(public.claim_flight(proof)->>'token')::uuid;
  assert public.reserve_travel(proof,token,renewal,248,48);
  assert public.finish_flight(proof,token,'ok',replace(hotel_quote::text,'23500','22200')::jsonb);
  assert (select count(*) from public.stay_drops() where previous_minor=23500 and amount_minor=22200 and trip_id in (t1,t2))=2;
  perform public.manage_stay(t1,'read',stay,'hotel',2);
  update public.stay_follows set read_at=clock_timestamp() where user_id=auth.uid();
  assert not exists(select from public.stay_drops());
  delete from private.flight_cache;
  insert into private.travel_requests(token,engine,source,renewal,reserved_at)
    select gen_random_uuid(),'google_flights','manual',renewal,now()-interval '1 day' from generate_series(1,222);
  update public.stay_searches set next_check=now() where id=stay;
  assert public.claim_flight(proof)->>'state'='quota';
end
$test$;
rollback;
