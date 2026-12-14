# Design: TableTap integration skeleton

## Overview

A small Next.js App Router app whose pages each exercise one integration. It reuses the patterns the MVP will use (server routes with the service role key, RLS, Broadcast to an order token, webhook idempotency), so the code can serve as a reference later. Pages are deliberately plain.

## Architecture

```mermaid
flowchart LR
  B[Browser] --> N[Next.js on Vercel]
  N -->|service role, server only| DB[(Supabase Postgres)]
  B -->|anon key, RLS| DB
  B -->|Realtime| RT[Supabase Realtime]
  N -->|Broadcast order:token| RT
  N --> ST[(Storage: smoke-images)]
  N -->|Orders API| RP[Razorpay test]
  B -->|Checkout.js| RP
  RP -->|webhook| N
  CR[Vercel Cron daily] --> N
  GH[GitHub Actions] -.->|lint, typecheck, test| N
```

## Pages and routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Lists `smoke_items` with images. "Pay ₹1" button |
| `/t/[number]` | Public | Shows "Table N" (QR target) |
| `/order/[token]` | Token | Order status, live via Broadcast, polling fallback |
| `/login` | Public | Email and password login |
| `/admin` | Logged in | Live order list, "Mark ready", image upload, QR code, logout |
| `/status` | Public | Integration checklist |
| `GET /api/health` | Public | JSON health checks |
| `POST /api/orders` | Public | Create pending order and Razorpay order |
| `GET /api/orders/[token]` | Token | Order status for polling |
| `POST /api/payments/verify` | Public | Verify checkout signature |
| `POST /api/webhooks/razorpay` | Razorpay signature | Handle `payment.captured` |
| `POST /api/admin/orders/[id]/ready` | Logged in | Mark ready and broadcast |
| `GET /api/cron/keepalive` | `CRON_SECRET` | Daily DB ping |

`src/proxy.ts` (Next.js 16 renamed `middleware` to `proxy`) refreshes the Supabase session cookie and protects `/admin` and `/api/admin/*`.

Versions in use: Next.js 16.5, React 19.3, Tailwind 4, Vitest 5 (needs Node.js 24.15 or later). Next.js ships version-matched docs in `node_modules/next/dist/docs/`, which take priority over older knowledge.

## Data model (migration `0001_smoke.sql`)

- `smoke_items`: `id uuid pk`, `name text`, `price_paise int`, `image_path text null`, `created_at`.
- `smoke_orders`: `id uuid pk`, `token text unique` (32 random bytes, base64url), `status text` (`pending_payment`, `paid`, `ready`), `amount_paise int`, `razorpay_order_id text unique`, `razorpay_payment_id text`, `created_at`, `updated_at`.
- `smoke_payment_events`: `event_id text pk`, `type text`, `received_at`. Used for webhook idempotency.
- `smoke_cron_runs`: `id bigserial pk`, `ran_at timestamptz`.

RLS:
- `smoke_items`: `select` for `anon` and `authenticated`. Writes for `authenticated`.
- `smoke_orders`: `select` for `authenticated` only. No anon access. Inserts and updates happen through server routes with the service role key.
- `smoke_payment_events`, `smoke_cron_runs`: no policies (service role only).
- Realtime publication includes `smoke_orders`.
- Storage bucket `smoke-images`: public read, insert for `authenticated` only, max 2 MB, image MIME types.

## Payments flow

1. `POST /api/orders` creates the token and the DB row, then calls Razorpay `orders.create({ amount: 100, currency: "INR", receipt: <order id> })` and saves `razorpay_order_id`.
2. The browser loads `https://checkout.razorpay.com/v1/checkout.js` and opens checkout with the public key ID.
3. The handler posts the three Razorpay fields to `/api/payments/verify`. The server compares `HMAC_SHA256(order_id|payment_id, RAZORPAY_KEY_SECRET)` with `crypto.timingSafeEqual`.
4. The webhook reads the raw body with `req.text()`, compares `HMAC_SHA256(body, RAZORPAY_WEBHOOK_SECRET)` with the `x-razorpay-signature` header, inserts the event ID into `smoke_payment_events` (skips on conflict), then updates the order.
5. Both paths update only when `status = 'pending_payment'`, so they are safe to run in any order.

## Realtime

- Admin: `supabase.channel('admin-orders').on('postgres_changes', { table: 'smoke_orders' })` using the logged-in browser client.
- Customer: the server sends a Broadcast on `order:<token>` with event `status` using the service role client's REST broadcast. The page subscribes to the same channel and also polls `GET /api/orders/[token]` every 5 seconds.

## Configuration

| Variable | Vercel type | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Config | Set |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Config | Set |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Set |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Config | Test key ID |
| `RAZORPAY_KEY_SECRET` | Secret | Test key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Secret | Chosen when creating the webhook |
| `CRON_SECRET` | Secret | Random string. Vercel sends it as a bearer token to cron routes |
| `NEXT_PUBLIC_SITE_URL` | Config | Production URL, used in the QR code |

`vercel.json` defines one cron: `/api/cron/keepalive` at `0 3 * * *` (daily, which the Hobby plan allows).

## Libraries

`@supabase/supabase-js`, `@supabase/ssr`, `razorpay`, `qrcode`, `zod`. Dev: `vitest`, `eslint`, `typescript`, `tailwindcss`.

## Error handling

- API routes validate input with zod and return 400 with a message.
- External call failures return 502 and log the error without secrets.
- Health checks catch each failure separately so one failure doesn't hide the others.

## Testing

- Unit (Vitest): signature verification (valid, tampered, wrong secret), token generation, cron auth check, health response shape.
- Manual checklist on the deployed site (task 10), including a phone for the QR and checkout.
- No Playwright yet. It's added in MVP Task 1.

## Database cautions (learned in task 2)

- **Grants are not automatic on this project.** Tables created by migrations get no `select/insert/update/delete` for `anon`, `authenticated` or `service_role`, but do get `truncate`, which ignores RLS. Every migration that creates a table must `revoke all ... from anon, authenticated` and then grant exactly what is needed, including to `service_role`.
- **Migration version must match.** `apply_migration` records its own timestamp. After applying, rename the local file in `supabase/migrations` to the version shown by `list_migrations`, so `supabase db push` never re-runs it.
- **Never edit an applied migration.** Write a new migration for any change.
- **Server-only tables** (RLS on, no policies) show an INFO notice "RLS Enabled No Policy" in the security advisor. That is intended.
- **Access checks** live in `supabase/tests/smoke_access_checks.sql`. They roll back all writes and are safe to run on the hosted project.

## Cleanup

When MVP work begins, a new migration drops the `smoke_*` tables, the `smoke_set_updated_at` function, the `smoke-images` storage policy and bucket (after deleting its files), and removes `smoke_orders` from the `supabase_realtime` publication. The skeleton pages are removed or replaced.
