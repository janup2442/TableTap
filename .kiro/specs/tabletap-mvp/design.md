# Design: TableTap MVP

Read with `TableTap-Spec.md` (sections 8 to 13 hold the data model, lifecycle, routes and payment flow) and `requirements.md`. This file records how the code is organised and the decisions the spec leaves open.

## Versions and framework notes

Next.js 16.5 (App Router), React 19.3, Tailwind 4, TypeScript strict, Vitest 5, Node 24. The version-matched docs in `node_modules/next/dist/docs/` win over older knowledge. Points that matter here:

- `cacheComponents: true` is on. Data reads are dynamic by default. A component that reads the database or cookies sits inside `<Suspense>` and calls `connection()` or uses `cookies()`. Cache only with `"use cache"` where data is public and changes rarely (not used in the MVP).
- `params` and `searchParams` are Promises. Await them.
- Route protection lives in `src/proxy.ts` (renamed from `middleware`), with a matcher that skips `_next`, `media`, and static files.
- External rewrites in `next.config.ts` serve images: `/media/:path*` to `${NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/menu-images/:path*`.

## Folder layout

```
src/
  app/
    (public)/            page.tsx (pickup menu), t/[number]/page.tsx, checkout/, order/[token]/, orders/
    (auth)/              login/, setup/
    dashboard/           layout.tsx (role guard, nav), orders/, menu/, tables/, reports/, settings/
    api/                 orders/, payments/verify/, webhooks/razorpay/, staff/, owner/, health/, cron/keepalive/
  components/ui/         Button, Card, Badge, Stepper, VegMark, Input, Sheet, Toast (Tailwind + tokens only)
  components/            feature components (MenuList, CartBar, OrderCard, ...)
  lib/
    supabase/            admin.ts (service role, server-only), server.ts (cookie session), browser.ts (Realtime only)
    auth/                getSession(), requireRole("staff" | "owner")
    orders/              pricing.ts, transitions.ts, expiry.ts, estimate.ts, token.ts, orderNumber (SQL)
    payments/            razorpay.ts (REST client), signature.ts
    validation/          zod schemas shared by forms and API routes
    rateLimit.ts, money.ts (paise <-> "₹1,234.50"), log.ts
  proxy.ts
supabase/migrations/     one file per change
tests/e2e/               Playwright
```

Pure logic (pricing, transitions, expiry, estimate, signatures, money, validation) lives in `lib/` with no I/O so Vitest covers it directly.

## Data access

- **Server only.** Pages read data in Server Components. Mutations go through Server Actions (dashboard forms) or API routes (customer flows, webhooks, polling).
- **Which client:** dashboard reads and writes use `lib/supabase/server.ts` (the user's session, so RLS applies). Customer flows, webhooks and cron use `admin.ts` (service role), because customers have no session and order rows are not exposed through RLS.
- **Browser client** (`browser.ts`) is used only for Realtime subscriptions. It is created lazily and may fail on blocked networks; that is expected.

## Auth and roles

- Supabase Auth email and password. Role is `app_metadata.role` (`owner` or `staff`), set with the service role and not editable by users.
- `/setup` is a Server Action. It runs in this order: check that no `cafe` row exists, create the auth user with `email_confirm: true` and role `owner`, insert the `cafe` row, sign in. If the insert fails, delete the user. A unique index on a constant column (`singleton boolean default true unique`) guarantees one café row even under a race.
- `proxy.ts` refreshes the session cookie and redirects anonymous users away from `/dashboard/*`. Role checks happen again in `dashboard/layout.tsx`, in each owner page, and in each API route with `requireRole()`. The proxy is a convenience, not the security boundary.
- RLS helper: `public.app_role()` returns `auth.jwt() -> 'app_metadata' ->> 'role'`. Policies use `app_role() in ('owner','staff')` or `app_role() = 'owner'`.

## Database

One migration per task that needs it. MVP task 2 creates everything below and drops the `smoke_*` objects.

- Tables as in spec section 11, plus `cafe.singleton`, `orders.order_date` (IST date) and `rate_limits`.
- `order_number`: an `order_counters(order_date, last_number)` table incremented in the same transaction as the order insert, so numbers restart daily and never repeat.
- Order creation runs in one SQL function `create_order(...)` (security definer, executable by `service_role` only). It locks prices, checks availability and `accepting_orders`, inserts the order and items, and returns the token and total. This keeps the total and the snapshots consistent.
- Status changes run in `set_order_status(order_id, from_status[], to_status, reason)`, which updates only when the current status is in `from_status`, so repeated or racing calls are safe.
- Grants follow the lesson from the skeleton: tables get no default privileges on this project. Every migration revokes all from `anon` and `authenticated`, then grants exactly what is needed, including to `service_role`.
- `orders` is in the `supabase_realtime` publication. RLS lets owner and staff read it.

## Orders, expiry and estimate

- `lib/orders/transitions.ts` holds the state machine from spec section 9 as data and is used by both the API and its tests. SQL enforces the same `from_status` check.
- `lib/orders/expiry.ts`: `isExpired(order, now)` is true for `pending_payment` orders older than `PAYMENT_WINDOW_SECONDS` (900). Every read that returns an order to a customer, and every write path, calls it. When true, the server also writes `cancelled` (conditional update) so the database catches up lazily.
- `lib/orders/estimate.ts` is pure. The count of orders ahead comes from one indexed query on `(status, created_at)`.

## Payments (Razorpay test mode)

- Calls to Razorpay use `fetch` against the REST API with Basic auth (`NEXT_PUBLIC_RAZORPAY_KEY_ID:RAZORPAY_KEY_SECRET`). No SDK, which keeps the bundle small and testable.
- Checkout script `https://checkout.razorpay.com/v1/checkout.js` is loaded only on the checkout and order pages.
- Signatures: `crypto.createHmac("sha256", secret)` and `crypto.timingSafeEqual` on equal-length buffers.
- Webhook events handled: `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`. Unknown events return 200 and are ignored.
- Late payment on an expired order triggers a refund (requirement 7.4).

## Live updates

- One client hook, `useLiveOrder(token)` for customers and `useLiveQueue()` for staff. Each tries Realtime first. If it is not `SUBSCRIBED` within 5 seconds, or drops, it falls back to polling every 5 seconds. Polling pauses on `visibilitychange` when hidden.
- The server broadcasts after each change using the Realtime REST endpoint with the service role key (server to Supabase, so ISP blocks do not matter).

## Images

The browser resizes with `createImageBitmap` and a canvas to max 800 px wide, exports WebP at quality 0.8, and posts the file to a Server Action. The action checks type and size (2 MB), uploads with the service role to `menu-images/<item-id>-<random>.webp`, deletes the old file, and saves `image_path`. Pages render `<img src="/media/<path>">` with width and height set to avoid layout shift.

## Rate limiting

`rate_limits(key, window_start, count)`. `POST /api/orders` upserts `orders:<sha256(ip)>` for the current 10-minute window and rejects above 30. The IP comes from `x-forwarded-for` (first value) on Vercel. Rows older than one day are deleted in the same statement occasionally (1 in 50 requests).

## UI

Spec section 8, "UI and design", is the reference. Shared primitives in `components/ui/` use only theme tokens. Customer pages: one column on phones, three columns on `lg` (categories, items, cart). Dashboard: bottom tab bar on phones, side nav on `md` and up. Money is always formatted by `lib/money.ts`.

## Error handling

- API routes validate with zod and return `{ error: string }` with 400, 401, 403, 404, 409 or 429. External failures return 502.
- User-facing errors are short and actionable ("Masala Chai is no longer available. Remove it to continue.").
- Logs use `lib/log.ts`: JSON lines with `event`, `orderId`, and `status` only.

## Testing

- **Vitest:** pricing, money formatting, validation schemas, transitions, expiry, estimate, signatures, rate-limit window maths, CSV export.
- **API tests (Vitest, mocked Supabase and Razorpay):** order creation rules, verify and webhook idempotency, late payment refund, role guards.
- **Database:** `supabase/tests/*.sql` access checks, rolled back, as in the skeleton.
- **Playwright (against a Vercel preview URL, run on demand):** cash dine-in, online dine-in, pickup, staff marks Ready and the customer page updates, owner report totals. Uses a phone viewport (360 x 740) and a laptop viewport. Protected previews are reached with Vercel's "Protection Bypass for Automation" secret. Test orders use the customer name `E2E Test` and are cancelled at the end.

## One database for every environment

Local, preview and production all use the same Supabase project (free tier, no branching). So preview testing writes to the same database the client café uses. Until the beta starts this does not matter. Once the café is live: test orders are marked `E2E Test`, migrations stay additive (never break the running production code), and reports exclude `E2E Test` orders.
- **Manual:** each task ends with a short checklist on the preview, including one run on a phone on broadband that blocks `supabase.co`.
