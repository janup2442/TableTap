# Requirements: TableTap integration skeleton

## Introduction

A throwaway "walking skeleton" that uses every component the MVP will use, deployed to Vercel, so we can confirm they all work together before building the MVP. It has no real café features. All database objects use the `smoke_` prefix and will be dropped when MVP work starts.

Components covered: Next.js on Vercel, GitHub Actions CI, Supabase Postgres with RLS and migrations, Supabase Auth, Supabase Storage, Supabase Realtime (Postgres Changes and Broadcast), Razorpay test-mode checkout and webhook, Vercel Cron, and QR code generation.

## Requirements

### Requirement 1: Health page

**User story:** As the developer, I want one page that shows the status of every integration, so that I can see at a glance what works.

#### Acceptance criteria
1. WHEN anyone opens `/status` THEN the system SHALL show a pass or fail line for: database read, auth configured, storage bucket reachable, Razorpay keys configured, and the last cron run time.
2. WHEN anyone calls `GET /api/health` THEN the system SHALL return JSON with the same checks and HTTP 200 if the database check passes, otherwise 503.
3. The health output SHALL NOT include any secret values.

### Requirement 2: Database and RLS

**User story:** As the developer, I want a migration-managed table with RLS, so that I can confirm the migration flow and security rules.

#### Acceptance criteria
1. The system SHALL create the tables `smoke_items` and `smoke_orders` through a SQL file in `supabase/migrations`.
2. WHEN an anonymous client reads `smoke_items` THEN the system SHALL return rows.
3. WHEN an anonymous client reads or writes `smoke_orders` THEN the system SHALL return no rows or deny the write.
4. WHEN a logged-in admin reads `smoke_orders` THEN the system SHALL return rows.

### Requirement 3: Auth

**User story:** As the developer, I want to log in and reach a protected page, so that I can confirm Supabase Auth and route protection.

#### Acceptance criteria
1. WHEN a user without a session opens `/admin` THEN the system SHALL redirect to `/login`.
2. WHEN a user logs in with a valid email and password THEN the system SHALL open `/admin`.
3. WHEN the user logs out THEN the system SHALL clear the session and return to `/login`.

### Requirement 4: Storage

**User story:** As the developer, I want to upload an image and see it on a public page, so that I can confirm Supabase Storage for menu images.

#### Acceptance criteria
1. WHEN the admin uploads an image under 2 MB on `/admin` THEN the system SHALL store it in the `smoke-images` bucket and attach it to a `smoke_items` row.
2. WHEN anyone opens `/` THEN the system SHALL show the items with their images.
3. WHEN an anonymous client tries to upload to the bucket THEN the system SHALL deny it.

### Requirement 5: Razorpay test payment

**User story:** As the developer, I want to pay ₹1 in Razorpay test mode, so that I can confirm checkout, signature verification and the webhook.

#### Acceptance criteria
1. WHEN a visitor clicks "Pay ₹1" on `/` THEN the system SHALL create a `smoke_orders` row with status `pending_payment`, create a Razorpay order for 100 paise on the server, and open Razorpay Checkout.
2. WHEN the payment succeeds THEN `POST /api/payments/verify` SHALL verify the signature and set the order to `paid`.
3. WHEN Razorpay sends `payment.captured` THEN `POST /api/webhooks/razorpay` SHALL verify the webhook signature on the raw body, mark the order `paid` if it is not already, and ignore duplicate events.
4. IF a signature is invalid THEN the system SHALL reject the request with HTTP 400 and SHALL NOT change the order.
5. WHEN the payment completes THEN the visitor SHALL be sent to `/order/[token]`.

### Requirement 6: Realtime

**User story:** As the developer, I want live updates on both the admin and customer side, so that I can confirm both Realtime patterns the MVP uses.

#### Acceptance criteria
1. WHEN a `smoke_orders` row is inserted or updated THEN `/admin` SHALL show the change without a reload (Postgres Changes, authenticated).
2. WHEN the admin clicks "Mark ready" on an order THEN the server SHALL update it and send a Broadcast on `order:<token>`, and `/order/[token]` SHALL show "Ready" without a reload.
3. `/order/[token]` SHALL also poll every 5 seconds as a fallback.

### Requirement 7: Cron

**User story:** As the developer, I want a scheduled job, so that I can confirm Vercel Cron and keep the Supabase free project from pausing.

#### Acceptance criteria
1. Vercel Cron SHALL call `GET /api/cron/keepalive` once a day.
2. WHEN the request has no valid `CRON_SECRET` bearer token THEN the system SHALL return HTTP 401.
3. WHEN the request is valid THEN the system SHALL run a database query and record the run time, which `/status` shows.

### Requirement 8: QR code

**User story:** As the developer, I want a QR code generated in the app, so that I can confirm table QR codes work on a real phone.

#### Acceptance criteria
1. `/admin` SHALL show a QR code that points to `<site URL>/t/1`.
2. WHEN the QR code is scanned on a phone THEN `/t/1` SHALL open and show "Table 1".

### Requirement 9: CI and deploy

**User story:** As the developer, I want automatic checks and deploys, so that the MVP process is ready.

#### Acceptance criteria
1. WHEN a pull request is opened THEN GitHub Actions SHALL run lint, typecheck and unit tests.
2. WHEN a branch is pushed THEN Vercel SHALL build a preview deployment.
3. WHEN `main` changes THEN Vercel SHALL deploy to production.
