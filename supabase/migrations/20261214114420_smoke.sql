-- TableTap integration skeleton (throwaway).
-- Every object here uses the smoke_ prefix and is dropped when MVP work starts.
--
-- Note on grants: on this project, tables created by migrations do NOT get
-- select/insert/update/delete for anon, authenticated or service_role, but DO
-- get truncate/references/trigger/maintain. TRUNCATE ignores RLS, so it is
-- revoked below and every needed privilege is granted explicitly.

-- ---------------------------------------------------------------------------
-- Shared helper: keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.smoke_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.smoke_set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.smoke_items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  price_paise integer not null check (price_paise >= 0),
  image_path  text,
  created_at  timestamptz not null default now()
);

create table public.smoke_orders (
  id                  uuid primary key default gen_random_uuid(),
  token               text not null unique check (char_length(token) >= 32),
  status              text not null default 'pending_payment'
                        check (status in ('pending_payment', 'paid', 'ready')),
  amount_paise        integer not null check (amount_paise > 0),
  razorpay_order_id   text unique,
  razorpay_payment_id text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create trigger smoke_orders_set_updated_at
  before update on public.smoke_orders
  for each row execute function public.smoke_set_updated_at();

create table public.smoke_payment_events (
  event_id    text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

create table public.smoke_cron_runs (
  id     bigint generated always as identity primary key,
  ran_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on public.smoke_items, public.smoke_orders,
              public.smoke_payment_events, public.smoke_cron_runs
  from anon, authenticated;

-- Menu-style items: anyone can read, logged-in admin can edit.
grant select on public.smoke_items to anon, authenticated;
grant insert, update, delete on public.smoke_items to authenticated;

-- Orders: only the logged-in admin can read (needed for Realtime too).
-- Customers never touch this table directly; server routes use service_role.
grant select on public.smoke_orders to authenticated;

-- Server-side access (service_role bypasses RLS but still needs grants).
grant select, insert, update, delete
  on public.smoke_items, public.smoke_orders,
     public.smoke_payment_events, public.smoke_cron_runs
  to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.smoke_items          enable row level security;
alter table public.smoke_orders         enable row level security;
alter table public.smoke_payment_events enable row level security;
alter table public.smoke_cron_runs      enable row level security;

create policy "smoke_items: public read"
  on public.smoke_items for select
  to anon, authenticated
  using (true);

create policy "smoke_items: admin insert"
  on public.smoke_items for insert
  to authenticated
  with check ((select auth.uid()) is not null);

create policy "smoke_items: admin update"
  on public.smoke_items for update
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "smoke_items: admin delete"
  on public.smoke_items for delete
  to authenticated
  using ((select auth.uid()) is not null);

create policy "smoke_orders: admin read"
  on public.smoke_orders for select
  to authenticated
  using ((select auth.uid()) is not null);

-- smoke_payment_events and smoke_cron_runs have RLS on and no policies:
-- only service_role (server code) can use them.

-- ---------------------------------------------------------------------------
-- Realtime: admin page listens to order inserts and updates
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.smoke_orders;

-- ---------------------------------------------------------------------------
-- Storage: public-read image bucket, uploads by logged-in admin only
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'smoke-images',
  'smoke-images',
  true,
  2097152, -- 2 MB
  array['image/jpeg', 'image/png', 'image/webp']
);

create policy "smoke-images: admin upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'smoke-images' and (select auth.uid()) is not null);

-- ---------------------------------------------------------------------------
-- Sample data
-- ---------------------------------------------------------------------------
insert into public.smoke_items (name, price_paise) values
  ('Masala Chai', 3000),
  ('Veg Sandwich', 8000);
