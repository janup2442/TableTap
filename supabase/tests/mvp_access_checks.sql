-- Access checks for the TableTap MVP schema.
-- Safe to run on the hosted project: it ends with RAISE EXCEPTION, so every
-- write is rolled back. Read the results from the error message.
-- Every line should read "denied", "ok", "rejected" or match "(want N)".
-- Any "(BAD)" means a security rule is broken.

do $$
declare
  r text := '';
  n int;
  v_cafe_id uuid;
  v_table_id uuid;
  v_cat_id uuid;
  v_item_id uuid;
  v_order_id uuid;
  v_uid_staff uuid := gen_random_uuid();
  v_uid_owner uuid := gen_random_uuid();
begin
  -- Seed minimal rows as postgres/service_role inside this rolled-back tx
  insert into public.cafe (name, address, phone)
  values ('Test Cafe', '123 Road', '9876543210')
  on conflict (singleton) do update set name = excluded.name
  returning id into v_cafe_id;

  insert into public.tables (number, label, active)
  values (999, 'Check Table', true), (998, 'Inactive Table', false);
  select id into v_table_id from public.tables where number = 999;

  insert into public.categories (name, sort_order)
  values ('Check Drinks', 1)
  returning id into v_cat_id;

  insert into public.menu_items (category_id, name, price_paise, is_veg, available)
  values (v_cat_id, 'Check Chai', 3000, true, true)
  returning id into v_item_id;

  select o.id into v_order_id
  from public.create_order(
    'dine_in',
    999,
    'cash',
    'Check Guest',
    '9876543210',
    repeat('a', 43),
    jsonb_build_array(jsonb_build_object('menu_item_id', v_item_id, 'quantity', 2))
  ) o;

  -- 1. anon (public visitor)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  select count(*) into n from public.menu_items where id = v_item_id;
  r := r || format('anon read menu=%s (want 1); ', n);

  select count(*) into n from public.cafe;
  r := r || format('anon read cafe=%s (want 1); ', n);

  select count(*) into n from public.tables where number in (998, 999);
  r := r || format('anon read active tables=%s (want 1); ', n);

  begin
    select count(*) into n from public.orders;
    r := r || 'anon read orders=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'anon read orders=denied; ';
  end;

  begin
    select count(*) into n from public.order_items;
    r := r || 'anon read order_items=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'anon read order_items=denied; ';
  end;

  begin
    insert into public.menu_items (category_id, name, price_paise) values (v_cat_id, 'Bad', 100);
    r := r || 'anon insert menu=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'anon insert menu=denied; ';
  end;

  begin
    truncate public.menu_items cascade;
    r := r || 'anon truncate=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'anon truncate=denied; ';
  end;

  begin
    perform public.create_order('dine_in', 999, 'cash', 'Bad', '9876543210', repeat('b', 43), '[]'::jsonb);
    r := r || 'anon create_order=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'anon create_order=denied; ';
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('menu-images', 'anon.webp');
    r := r || 'anon upload=ALLOWED (BAD); ';
  exception when others then
    r := r || 'anon upload=denied; ';
  end;

  -- 2. staff (authenticated with app_metadata.role = 'staff')
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'role', 'authenticated',
      'sub', v_uid_staff,
      'app_metadata', json_build_object('role', 'staff')
    )::text,
    true
  );

  select count(*) into n from public.orders where id = v_order_id;
  r := r || format('staff read orders=%s (want 1); ', n);

  begin
    insert into public.menu_items (category_id, name, price_paise) values (v_cat_id, 'Staff Bad', 100);
    r := r || 'staff insert menu=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff insert menu=denied; ';
  end;

  update public.menu_items set available = false where id = v_item_id;
  r := r || 'staff toggle availability=ok; ';

  begin
    update public.menu_items set price_paise = 1 where id = v_item_id;
    r := r || 'staff edit price=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff edit price=denied; ';
  end;

  update public.cafe set accepting_orders = false where id = v_cafe_id;
  r := r || 'staff toggle accepting_orders=ok; ';

  begin
    update public.cafe set name = 'Hacked' where id = v_cafe_id;
    r := r || 'staff edit cafe name=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff edit cafe name=denied; ';
  end;

  begin
    insert into public.orders (token, order_number, type, table_id, customer_name, customer_phone, status, payment_method, payment_status, total_paise)
    values (repeat('c', 43), 999, 'dine_in', v_table_id, 'Bad', '9876543210', 'placed', 'cash', 'unpaid', 100);
    r := r || 'staff insert orders=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff insert orders=denied; ';
  end;

  begin
    perform public.create_order('dine_in', 999, 'cash', 'Bad', '9876543210', repeat('d', 43), '[]'::jsonb);
    r := r || 'staff create_order=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff create_order=denied; ';
  end;

  begin
    select count(*) into n from public.rate_limits;
    r := r || 'staff read rate_limits=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'staff read rate_limits=denied; ';
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('menu-images', 'staff.webp');
    r := r || 'staff upload=ALLOWED (BAD); ';
  exception when others then
    r := r || 'staff upload=denied; ';
  end;

  -- 3. owner (authenticated with app_metadata.role = 'owner')
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'role', 'authenticated',
      'sub', v_uid_owner,
      'app_metadata', json_build_object('role', 'owner')
    )::text,
    true
  );

  insert into public.menu_items (category_id, name, price_paise) values (v_cat_id, 'Owner Item', 5000);
  r := r || 'owner insert menu=ok; ';

  update public.menu_items set price_paise = 3500 where id = v_item_id;
  r := r || 'owner update price=ok; ';

  update public.cafe set name = 'Owner Updated Cafe' where id = v_cafe_id;
  r := r || 'owner update cafe=ok; ';

  begin
    truncate public.orders cascade;
    r := r || 'owner truncate=ALLOWED (BAD); ';
  exception when insufficient_privilege then
    r := r || 'owner truncate=denied; ';
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('menu-images', 'owner.webp');
    r := r || 'owner upload=ok; ';
  exception when others then
    r := r || 'owner upload=FAILED (BAD) ' || sqlerrm || '; ';
  end;

  -- 4. service_role (server code)
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  insert into public.payment_events (event_id, type) values ('evt_check_1', 'payment.captured');
  r := r || 'server insert event=ok; ';

  perform * from public.set_order_status(v_order_id, array['placed'], 'accepted', null);
  r := r || 'server set_order_status=ok; ';

  raise exception 'RESULTS (rolled back): %', r;
end $$;
