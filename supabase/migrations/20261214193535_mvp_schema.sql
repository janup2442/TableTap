-- TableTap MVP schema (replaces the throwaway smoke_* skeleton).
--
-- Note on grants: on this project, tables created by migrations do NOT get
-- select/insert/update/delete for anon, authenticated or service_role, but DO
-- get truncate/references/trigger/maintain. TRUNCATE ignores RLS, so all
-- privileges are revoked first and granted explicitly per role.

-- ---------------------------------------------------------------------------
-- 1. Drop the throwaway smoke_* skeleton
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'smoke_orders'
  ) then
    alter publication supabase_realtime drop table public.smoke_orders;
  end if;
end $$;

drop table if exists
  public.smoke_items,
  public.smoke_orders,
  public.smoke_payment_events,
  public.smoke_cron_runs;

drop function if exists public.smoke_set_updated_at();

drop policy if exists "smoke-images: admin upload" on storage.objects;

-- ---------------------------------------------------------------------------
-- 2. Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.app_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.jwt() -> 'app_metadata' ->> 'role';
$$;

revoke all on function public.app_role() from public;
grant execute on function public.app_role() to anon, authenticated, service_role;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Staff can only toggle cafe.accepting_orders and menu_items.available.
-- Owner and service_role can update all columns.
create or replace function public.guard_cafe_staff_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and public.app_role() = 'staff' then
    if new.id is distinct from old.id
      or new.singleton is distinct from old.singleton
      or new.name is distinct from old.name
      or new.address is distinct from old.address
      or new.phone is distinct from old.phone
      or new.logo_path is distinct from old.logo_path
      or new.base_minutes is distinct from old.base_minutes
      or new.per_order_minutes is distinct from old.per_order_minutes
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Staff may only update cafe.accepting_orders'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_cafe_staff_update() from public, anon, authenticated;

create or replace function public.guard_menu_item_staff_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and public.app_role() = 'staff' then
    if new.id is distinct from old.id
      or new.category_id is distinct from old.category_id
      or new.name is distinct from old.name
      or new.description is distinct from old.description
      or new.price_paise is distinct from old.price_paise
      or new.image_path is distinct from old.image_path
      or new.is_veg is distinct from old.is_veg
      or new.sort_order is distinct from old.sort_order
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Staff may only update menu_items.available'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_menu_item_staff_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Tables
-- ---------------------------------------------------------------------------
create table public.cafe (
  id                uuid primary key default gen_random_uuid(),
  singleton         boolean not null default true unique check (singleton),
  name              text not null check (char_length(name) between 1 and 80),
  address           text not null default '' check (char_length(address) <= 300),
  phone             text not null default '' check (char_length(phone) <= 30),
  logo_path         text,
  base_minutes      integer not null default 8 check (base_minutes between 1 and 120),
  per_order_minutes integer not null default 3 check (per_order_minutes between 0 and 60),
  accepting_orders  boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger cafe_guard_staff_update
  before update on public.cafe
  for each row execute function public.guard_cafe_staff_update();

create trigger cafe_set_updated_at
  before update on public.cafe
  for each row execute function public.set_updated_at();

create table public.tables (
  id         uuid primary key default gen_random_uuid(),
  number     integer not null unique check (number > 0),
  label      text check (label is null or char_length(label) <= 40),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger tables_set_updated_at
  before update on public.tables
  for each row execute function public.set_updated_at();

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create table public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name        text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  price_paise integer not null check (price_paise >= 0),
  image_path  text,
  is_veg      boolean not null default true,
  available   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index menu_items_category_sort_idx
  on public.menu_items (category_id, sort_order);

create trigger menu_items_guard_staff_update
  before update on public.menu_items
  for each row execute function public.guard_menu_item_staff_update();

create trigger menu_items_set_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

create table public.order_counters (
  order_date  date primary key,
  last_number integer not null default 0 check (last_number >= 0)
);

create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  token               text not null unique check (char_length(token) >= 32),
  order_date          date not null default ((now() at time zone 'Asia/Kolkata')::date),
  order_number        integer not null check (order_number > 0),
  type                text not null check (type in ('dine_in', 'pickup')),
  table_id            uuid references public.tables(id) on delete restrict,
  customer_name       text not null check (char_length(customer_name) between 2 and 60),
  customer_phone      text not null check (customer_phone ~ '^[6-9][0-9]{9}$'),
  status              text not null check (
                        status in (
                          'pending_payment',
                          'placed',
                          'accepted',
                          'preparing',
                          'ready',
                          'completed',
                          'rejected',
                          'cancelled'
                        )
                      ),
  payment_method      text not null check (payment_method in ('online', 'cash')),
  payment_status      text not null check (
                        payment_status in (
                          'unpaid',
                          'paid',
                          'failed',
                          'refund_pending',
                          'refunded'
                        )
                      ),
  razorpay_order_id   text unique,
  razorpay_payment_id text,
  refund_id           text,
  total_paise         integer not null check (total_paise >= 0),
  estimated_minutes   integer check (estimated_minutes is null or estimated_minutes >= 0),
  reject_reason       text check (reject_reason is null or char_length(reject_reason) <= 200),
  placed_at           timestamptz,
  ready_at            timestamptz,
  completed_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (order_date, order_number),
  check (
    (type = 'pickup' and payment_method = 'online' and table_id is null)
    or (type = 'dine_in' and table_id is not null)
  )
);

create index orders_status_created_at_idx
  on public.orders (status, created_at);

create index orders_order_date_idx
  on public.orders (order_date);

create index orders_table_id_idx
  on public.orders (table_id);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references public.orders(id) on delete cascade,
  menu_item_id         uuid references public.menu_items(id) on delete set null,
  name_snapshot        text not null check (char_length(name_snapshot) between 1 and 80),
  price_paise_snapshot integer not null check (price_paise_snapshot >= 0),
  quantity             integer not null check (quantity between 1 and 20),
  created_at           timestamptz not null default now()
);

create index order_items_order_id_idx
  on public.order_items (order_id);

create table public.payment_events (
  id           uuid primary key default gen_random_uuid(),
  event_id     text not null unique,
  type         text not null,
  payload      jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 1 check (count >= 0),
  primary key (key, window_start)
);

-- ---------------------------------------------------------------------------
-- 4. Server-only SQL functions
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  p_type text,
  p_table_number integer,
  p_payment_method text,
  p_customer_name text,
  p_customer_phone text,
  p_token text,
  p_items jsonb
)
returns table (
  id uuid,
  token text,
  order_number integer,
  total_paise integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_accepting boolean;
  v_base_minutes integer;
  v_per_order_minutes integer;
  v_table_id uuid;
  v_order_date date := (now() at time zone 'Asia/Kolkata')::date;
  v_order_number integer;
  v_total_paise integer := 0;
  v_status text;
  v_placed_at timestamptz;
  v_orders_ahead integer := 0;
  v_estimated_minutes integer := null;
  v_order_id uuid;
  v_unavailable text[];
  v_bad_qty_count integer;
begin
  select c.accepting_orders, c.base_minutes, c.per_order_minutes
  into v_accepting, v_base_minutes, v_per_order_minutes
  from public.cafe c
  limit 1;

  if v_accepting is null then
    raise exception 'CAFE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not v_accepting then
    raise exception 'CAFE_PAUSED' using errcode = 'P0001';
  end if;

  if p_type = 'dine_in' then
    if p_table_number is null then
      raise exception 'INVALID_TABLE' using errcode = 'P0001';
    end if;
    select t.id into v_table_id
    from public.tables t
    where t.number = p_table_number and t.active = true;
    if v_table_id is null then
      raise exception 'INVALID_TABLE' using errcode = 'P0001';
    end if;
  elsif p_type = 'pickup' then
    if p_payment_method <> 'online' or p_table_number is not null then
      raise exception 'INVALID_PICKUP_PAYMENT' using errcode = 'P0001';
    end if;
    v_table_id := null;
  else
    raise exception 'INVALID_ORDER_TYPE' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_ITEMS' using errcode = 'P0001';
  end if;

  with req as (
    select
      x.menu_item_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id uuid, quantity integer)
    group by x.menu_item_id
  )
  select count(*) into v_bad_qty_count
  from req
  where menu_item_id is null or quantity is null or quantity < 1 or quantity > 20;

  if v_bad_qty_count > 0 then
    raise exception 'INVALID_QUANTITY' using errcode = 'P0001';
  end if;

  with req as (
    select
      x.menu_item_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id uuid, quantity integer)
    group by x.menu_item_id
  )
  select array_agg(coalesce(m.name, 'Unknown item'))
  into v_unavailable
  from req r
  left join public.menu_items m on m.id = r.menu_item_id
  where m.id is null or m.available = false;

  if array_length(v_unavailable, 1) > 0 then
    raise exception 'ITEMS_UNAVAILABLE: %', array_to_string(v_unavailable, ', ')
      using errcode = 'P0001';
  end if;

  with req as (
    select
      x.menu_item_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id uuid, quantity integer)
    group by x.menu_item_id
  )
  select coalesce(sum(m.price_paise * r.quantity), 0)::integer
  into v_total_paise
  from req r
  join public.menu_items m on m.id = r.menu_item_id;

  insert into public.order_counters (order_date, last_number)
  values (v_order_date, 1)
  on conflict (order_date)
  do update set last_number = public.order_counters.last_number + 1
  returning last_number into v_order_number;

  if p_payment_method = 'cash' then
    v_status := 'placed';
    v_placed_at := now();
    select count(*)::integer into v_orders_ahead
    from public.orders o
    where o.status in ('placed', 'accepted', 'preparing');
    v_estimated_minutes := v_base_minutes + v_per_order_minutes * v_orders_ahead;
  elsif p_payment_method = 'online' then
    v_status := 'pending_payment';
    v_placed_at := null;
    v_estimated_minutes := null;
  else
    raise exception 'INVALID_PAYMENT_METHOD' using errcode = 'P0001';
  end if;

  insert into public.orders (
    token,
    order_date,
    order_number,
    type,
    table_id,
    customer_name,
    customer_phone,
    status,
    payment_method,
    payment_status,
    total_paise,
    estimated_minutes,
    placed_at
  )
  values (
    p_token,
    v_order_date,
    v_order_number,
    p_type,
    v_table_id,
    p_customer_name,
    p_customer_phone,
    v_status,
    p_payment_method,
    'unpaid',
    v_total_paise,
    v_estimated_minutes,
    v_placed_at
  )
  returning public.orders.id into v_order_id;

  with req as (
    select
      x.menu_item_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id uuid, quantity integer)
    group by x.menu_item_id
  )
  insert into public.order_items (
    order_id,
    menu_item_id,
    name_snapshot,
    price_paise_snapshot,
    quantity
  )
  select
    v_order_id,
    m.id,
    m.name,
    m.price_paise,
    r.quantity
  from req r
  join public.menu_items m on m.id = r.menu_item_id;

  return query select v_order_id, p_token, v_order_number, v_total_paise;
end;
$$;

revoke all on function public.create_order(text, integer, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_order(text, integer, text, text, text, text, jsonb)
  to service_role;

create or replace function public.set_order_status(
  p_order_id uuid,
  p_from_status text[],
  p_to_status text,
  p_reason text default null
)
returns setof public.orders
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.orders
  set
    status = p_to_status,
    reject_reason = case
      when p_to_status = 'rejected' and p_reason is not null then p_reason
      else reject_reason
    end,
    placed_at = case
      when p_to_status = 'placed' and placed_at is null then now()
      else placed_at
    end,
    ready_at = case
      when p_to_status = 'ready' and ready_at is null then now()
      else ready_at
    end,
    completed_at = case
      when p_to_status = 'completed' and completed_at is null then now()
      else completed_at
    end
  where id = p_order_id
    and status = any(p_from_status)
  returning *;
end;
$$;

revoke all on function public.set_order_status(uuid, text[], text, text)
  from public, anon, authenticated;
grant execute on function public.set_order_status(uuid, text[], text, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- 5. Privileges
-- ---------------------------------------------------------------------------
revoke all on
  public.cafe,
  public.tables,
  public.categories,
  public.menu_items,
  public.order_counters,
  public.orders,
  public.order_items,
  public.payment_events,
  public.rate_limits
from public, anon, authenticated;

-- Public read on menu & café
grant select on
  public.cafe,
  public.tables,
  public.categories,
  public.menu_items
to anon, authenticated;

-- Authenticated writes (scoped by RLS + staff column triggers)
grant insert, update, delete on
  public.cafe,
  public.tables,
  public.categories,
  public.menu_items
to authenticated;

-- Orders and items: staff/owner read only (mutations go through service_role)
grant select on public.orders, public.order_items to authenticated;

-- Service role (bypasses RLS, still needs explicit grants on this project)
grant select, insert, update, delete on
  public.cafe,
  public.tables,
  public.categories,
  public.menu_items,
  public.order_counters,
  public.orders,
  public.order_items,
  public.payment_events,
  public.rate_limits
to service_role;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.cafe           enable row level security;
alter table public.tables         enable row level security;
alter table public.categories     enable row level security;
alter table public.menu_items     enable row level security;
alter table public.order_counters enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.payment_events enable row level security;
alter table public.rate_limits    enable row level security;

-- cafe
create policy "cafe: public read"
  on public.cafe for select
  to anon, authenticated
  using (true);

create policy "cafe: owner insert"
  on public.cafe for insert
  to authenticated
  with check ((select public.app_role()) = 'owner');

create policy "cafe: team update"
  on public.cafe for update
  to authenticated
  using ((select public.app_role()) in ('owner', 'staff'))
  with check ((select public.app_role()) in ('owner', 'staff'));

create policy "cafe: owner delete"
  on public.cafe for delete
  to authenticated
  using ((select public.app_role()) = 'owner');

-- tables
create policy "tables: anon read active"
  on public.tables for select
  to anon
  using (active);

create policy "tables: authenticated read"
  on public.tables for select
  to authenticated
  using (active or (select public.app_role()) in ('owner', 'staff'));

create policy "tables: owner insert"
  on public.tables for insert
  to authenticated
  with check ((select public.app_role()) = 'owner');

create policy "tables: owner update"
  on public.tables for update
  to authenticated
  using ((select public.app_role()) = 'owner')
  with check ((select public.app_role()) = 'owner');

create policy "tables: owner delete"
  on public.tables for delete
  to authenticated
  using ((select public.app_role()) = 'owner');

-- categories
create policy "categories: public read"
  on public.categories for select
  to anon, authenticated
  using (true);

create policy "categories: owner insert"
  on public.categories for insert
  to authenticated
  with check ((select public.app_role()) = 'owner');

create policy "categories: owner update"
  on public.categories for update
  to authenticated
  using ((select public.app_role()) = 'owner')
  with check ((select public.app_role()) = 'owner');

create policy "categories: owner delete"
  on public.categories for delete
  to authenticated
  using ((select public.app_role()) = 'owner');

-- menu_items
create policy "menu_items: public read"
  on public.menu_items for select
  to anon, authenticated
  using (true);

create policy "menu_items: owner insert"
  on public.menu_items for insert
  to authenticated
  with check ((select public.app_role()) = 'owner');

create policy "menu_items: team update"
  on public.menu_items for update
  to authenticated
  using ((select public.app_role()) in ('owner', 'staff'))
  with check ((select public.app_role()) in ('owner', 'staff'));

create policy "menu_items: owner delete"
  on public.menu_items for delete
  to authenticated
  using ((select public.app_role()) = 'owner');

-- orders and order_items (staff & owner read; no client writes)
create policy "orders: team read"
  on public.orders for select
  to authenticated
  using ((select public.app_role()) in ('owner', 'staff'));

create policy "order_items: team read"
  on public.order_items for select
  to authenticated
  using ((select public.app_role()) in ('owner', 'staff'));

-- order_counters, payment_events, rate_limits: RLS on, no policies (service_role only).

-- ---------------------------------------------------------------------------
-- 7. Realtime
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.orders;

-- ---------------------------------------------------------------------------
-- 8. Storage: public-read menu-images bucket, owner write
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  2097152, -- 2 MB
  array['image/webp', 'image/jpeg', 'image/png']
);

create policy "menu-images: owner insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'menu-images' and (select public.app_role()) = 'owner');

create policy "menu-images: owner update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'menu-images' and (select public.app_role()) = 'owner')
  with check (bucket_id = 'menu-images' and (select public.app_role()) = 'owner');

create policy "menu-images: owner delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'menu-images' and (select public.app_role()) = 'owner');
