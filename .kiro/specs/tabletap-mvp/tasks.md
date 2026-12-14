# Tasks: TableTap MVP

All tasks are committed to the `mvp` branch and pushed after each task. Each task ends green on lint, typecheck and tests, with the `mvp` Vercel preview checked against its "Check on preview" list. One final pull request from `mvp` to `main` is opened by the user at the end. Migrations are applied to the hosted project only after the user says yes.

- [x] 1. Foundation: UI kit, security headers, Playwright
  - Build `components/ui/` primitives (Button, Card, Badge, Input, Stepper, VegMark; Sheet and Toast are added in the task that first needs them) with theme tokens, plus `lib/money.ts` and `lib/log.ts`.
  - Add security headers and the `/media/:path*` rewrite in `next.config.ts`.
  - Add Playwright with phone and laptop projects and one smoke test of `/`. Add a `test:e2e` script that takes the base URL from `E2E_BASE_URL`.
  - Replace the placeholder home page with a TableTap-branded "menu coming soon" page that uses the kit.
  - Unit tests: money formatting, UI primitives render.
  - Check on preview: home page at 360 px and laptop width, response headers present, `/status` still passes.
  - Requirements: 12.3, 12.5

- [x] 2. Database schema, RLS and access checks
  - Migration: drop `smoke_*` objects, create the MVP tables, `app_role()`, `order_counters`, `rate_limits`, `create_order()`, `set_order_status()`, grants, RLS policies, Realtime publication for `orders`, and the `menu-images` bucket (public read, 2 MB, image types).
  - Generate TypeScript types into `src/lib/supabase/types.ts`.
  - Access checks in `supabase/tests/mvp_access_checks.sql` (anon, staff, owner) and advisor run.
  - Update `/api/health` to the new tables and bucket.
  - Check on preview: `/status` passes.
  - Requirements: 1.5, 1.6, 3.2, 6.2, 6.6, 9.3

- [x] 3. Auth, one-time setup and role guards
  - `/setup`, `/login`, logout, `src/proxy.ts`, `lib/auth`, dashboard layout with nav (bottom tabs on phones, side nav on `md`).
  - Settings page: café profile and logo, wait-time settings, accepting-orders switch, staff login create and reset.
  - Set Supabase Auth Site URL and redirect URLs to the production and preview domains.
  - Unit and API tests: setup refuses when a café exists, role guards for 401 and 403.
  - Check on preview: register the owner, log in and out, create staff login, staff blocked from settings.
  - Requirements: 1, 2

- [x] 4. Menu management with photos and availability
  - Categories and items CRUD with ordering, client-side resize to WebP, upload Server Action, `/media` images.
  - Availability toggle for owner and staff.
  - Tests: validation schemas, upload checks, category delete guard.
  - Check on preview: build a small menu with photos on a phone and on a laptop.
  - Requirements: 3

- [x] 5. Tables and printable QR codes
  - Tables CRUD, deactivate instead of delete when orders exist, print sheet with QR codes (`qrcode` package, SVG).
  - Set `NEXT_PUBLIC_SITE_URL` in Vercel.
  - Check on preview: print preview shows one QR per table, scanning opens `/t/<n>`.
  - Requirements: 4

- [ ] 6. Public menu and cart
  - `/` and `/t/[number]` with sticky category chips, veg-only toggle, item rows, Add and stepper, sticky cart bar, `localStorage` cart, laptop three-column layout, not-found for bad tables, paused-orders notice.
  - Tests: cart logic, table lookup.
  - Check on preview: browse and build a cart on a phone on blocked broadband.
  - Requirements: 5

- [ ] 7. Cash dine-in ordering and tracking page
  - `/checkout`, `POST /api/orders` (validation, honeypot, rate limit, `create_order()`), `/order/[token]`, `GET /api/orders/[token]`, `useLiveOrder` with polling fallback, estimate, `/orders` (My orders).
  - Tests: order creation rules, rate limit, estimate, token, API never returns phone.
  - Check on preview: place a cash order at a table, see it on the tracking page.
  - Requirements: 6, 8, 10

- [ ] 8. Staff dashboard with live queue
  - `/dashboard/orders` columns or tabs, `useLiveQueue`, sound toggle, accept, reject with reason, preparing, ready, complete, mark cash paid, broadcast after each change.
  - Tests: transitions, idempotent repeats, invalid moves return 409.
  - Check on preview: staff on a tablet moves an order, the customer's phone updates without reload.
  - Requirements: 9.1 to 9.4, 9.6

- [ ] 9. Razorpay test payments, webhook, refunds and 15-minute window
  - Razorpay REST client, order creation, Checkout with `timeout`, `/api/payments/verify`, webhook with dedupe, refund on reject, late-payment refund, retry refund, lazy expiry.
  - Register the test webhook at `<production URL>/api/webhooks/razorpay` and add `RAZORPAY_WEBHOOK_SECRET` (user enters the secret).
  - Tests: signatures (valid, tampered, wrong secret), webhook idempotency, verify and webhook in either order, expiry, late capture refund.
  - Check on preview: pay with a test card and test UPI ID (dine-in and pickup), close Checkout and let it expire, reject a paid order and see the refund.
  - Requirements: 6.5, 7, 9.5

- [ ] 10. Orders history and reports
  - `/dashboard/reports`: order list with filters and search, daily and range totals split by online and cash, top items, refunds, CSV download. Exclude `E2E Test` orders.
  - Tests: report maths against fixed data, CSV format.
  - Check on preview: numbers match the orders placed in earlier tasks.
  - Requirements: 11

- [ ] 11. Hardening and beta checklist
  - Keep-alive cron with `CRON_SECRET` and `vercel.json`, accessibility pass, empty and error states on every page, Playwright end-to-end suite, README for the café owner.
  - Check on production: full walkthrough on a phone (customer) and a laptop (owner), including a blocked broadband network.
  - Requirements: 8.2, 12
