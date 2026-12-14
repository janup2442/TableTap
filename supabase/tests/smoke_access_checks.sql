-- Access checks for the smoke_ skeleton schema.
-- Safe to run on the hosted project: it ends with RAISE EXCEPTION, so every
-- write is rolled back. Read the results from the error message.
-- Every line should read "denied", "ok", "rejected" or match "(want N)".
-- Any "(BAD)" means a security rule is broken.

do $$
declare
  r text := '';
  n int;
  uid uuid := gen_random_uuid();
begin
  insert into public.smoke_orders (token, amount_paise) values (repeat('a', 43), 100);

  -- anon (public visitor)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.smoke_items; r := r || format('anon read items=%s; ', n);
  begin select count(*) into n from public.smoke_orders; r := r || 'anon read orders=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'anon read orders=denied; '; end;
  begin insert into public.smoke_items (name, price_paise) values ('x', 1); r := r || 'anon insert items=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'anon insert items=denied; '; end;
  begin truncate public.smoke_items; r := r || 'anon truncate=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'anon truncate=denied; '; end;
  begin select count(*) into n from public.smoke_payment_events; r := r || 'anon read events=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'anon read events=denied; '; end;
  begin insert into storage.objects (bucket_id, name) values ('smoke-images', 'anon.png'); r := r || 'anon upload=ALLOWED (BAD); ';
  exception when others then r := r || 'anon upload=denied; '; end;

  -- authenticated (logged-in admin)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', uid)::text, true);
  select count(*) into n from public.smoke_orders; r := r || format('admin read orders=%s (want 1); ', n);
  insert into public.smoke_items (name, price_paise) values ('Test', 500); r := r || 'admin insert items=ok; ';
  begin insert into public.smoke_orders (token, amount_paise) values (repeat('b', 43), 100); r := r || 'admin insert orders=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'admin insert orders=denied; '; end;
  begin truncate public.smoke_items; r := r || 'admin truncate=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'admin truncate=denied; '; end;
  begin select count(*) into n from public.smoke_cron_runs; r := r || 'admin read cron=ALLOWED (BAD); ';
  exception when insufficient_privilege then r := r || 'admin read cron=denied; '; end;
  begin insert into storage.objects (bucket_id, name) values ('smoke-images', 'ok.png'); r := r || 'admin upload=ok; ';
  exception when others then r := r || 'admin upload=FAILED (BAD) ' || sqlerrm || '; '; end;

  -- service_role (server code)
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.smoke_cron_runs default values; r := r || 'server insert cron=ok; ';
  insert into public.smoke_payment_events (event_id, type) values ('evt_test', 'payment.captured'); r := r || 'server insert event=ok; ';
  begin insert into public.smoke_payment_events (event_id, type) values ('evt_test', 'payment.captured'); r := r || 'duplicate event=ALLOWED (BAD); ';
  exception when unique_violation then r := r || 'duplicate event=rejected; '; end;
  begin update public.smoke_orders set status = 'shipped' where token = repeat('a', 43); r := r || 'bad status=ALLOWED (BAD); ';
  exception when check_violation then r := r || 'bad status=rejected; '; end;
  begin insert into public.smoke_orders (token, amount_paise) values ('short', 100); r := r || 'short token=ALLOWED (BAD); ';
  exception when check_violation then r := r || 'short token=rejected; '; end;

  raise exception 'RESULTS (rolled back): %', r;
end $$;
