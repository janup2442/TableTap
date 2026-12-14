# Requirements: TableTap MVP

## Introduction

The TableTap MVP for one café: customers order from a table QR code (dine-in) or from the website (pickup), pay online (Razorpay test mode) or in cash at the table, and track the order live. Staff run the order queue. The owner manages the café, menu, tables, staff login and reports.

The full product spec is `TableTap-Spec.md`. This file restates its user stories (US-n) and functional requirements (FR-n) as testable acceptance criteria. If the two disagree, `TableTap-Spec.md` section 2 (decisions) wins and this file is corrected.

Standards that apply to every requirement:

- Built for real use by a real owner and real customers. Only payments are simulated (Razorpay test mode).
- Mobile first on every page (360 px wide phones), light theme only, Tailwind with the theme tokens in `src/app/globals.css` (spec section 8, "UI and design").
- The browser never calls `*.supabase.co` for data, auth or images (FR-18). Realtime is optional, with polling fallback.
- The server decides prices, totals, availability, status and payment state. Money is integer paise.

## Requirements

### Requirement 1: Owner setup and login (US-7, FR-12, FR-13)

**User story:** As the café owner, I want to register once and log in, so that only the café team can manage the café.

#### Acceptance criteria

1. WHEN no `cafe` row exists AND anyone opens `/setup` THEN the system SHALL show a form for owner email, password, café name, address, phone and optional logo.
2. WHEN the setup form is submitted with valid data THEN the system SHALL create the owner user with `app_metadata.role = "owner"` and the single `cafe` row in one server action, log the owner in, and open `/dashboard/orders`.
3. WHEN a `cafe` row exists AND anyone opens `/setup` or posts to its action THEN the system SHALL refuse (redirect to `/login`, action returns an error) and SHALL NOT create a user.
4. WHEN a user logs in at `/login` with valid credentials THEN the system SHALL set the session cookie on the app's domain and open `/dashboard/orders`. Login and logout run on the server.
5. WHEN a user without a session opens any `/dashboard` page or calls `/api/staff/*` or `/api/owner/*` THEN the system SHALL redirect to `/login` (pages) or return 401 (API).
6. WHEN a staff user opens an owner-only page or calls `/api/owner/*` THEN the system SHALL show a "not allowed" page or return 403.
7. WHEN the owner creates or resets the shared staff login in settings THEN the system SHALL create or update one user with `app_metadata.role = "staff"`. The password is typed by the owner and never shown again.

### Requirement 2: Café settings (US-11, US-14)

**User story:** As the owner, I want to edit café details and wait-time settings, and pause orders, so that the app matches how my café runs.

#### Acceptance criteria

1. The owner SHALL be able to edit name, address, phone, logo, `base_minutes` (1 to 120, default 8) and `per_order_minutes` (0 to 60, default 3).
2. WHEN the owner or staff switches "Accepting orders" off THEN the public menu SHALL show a notice and the order API SHALL reject new orders with 409.

### Requirement 3: Menu management (US-8)

**User story:** As the owner, I want to manage categories and items with photos, so that customers see an accurate menu.

#### Acceptance criteria

1. The owner SHALL be able to create, edit, reorder and delete categories, and create, edit, reorder and delete items (name 1 to 80 chars, description up to 300 chars, price in rupees stored as paise, veg flag, availability, optional photo).
2. WHEN the owner picks a photo THEN the browser SHALL resize it to at most 800 px wide, convert it to WebP and upload it through the app's server to the `menu-images` bucket. Files over 2 MB after resizing or non-image types SHALL be rejected.
3. WHEN a category that still has items is deleted THEN the system SHALL refuse with a clear message.
4. WHEN the owner or staff toggles an item's availability THEN the public menu SHALL reflect it on the next load or poll.
5. Menu photos SHALL be served from `/media/<path>` on the app's domain.

### Requirement 4: Tables and QR codes (US-9)

**User story:** As the owner, I want to manage tables and print QR codes, so that customers can order from their table.

#### Acceptance criteria

1. The owner SHALL be able to create (unique positive number, optional label), rename, deactivate and delete tables. A table with orders SHALL be deactivated instead of deleted.
2. The tables page SHALL show a printable sheet with one QR code per active table pointing to `NEXT_PUBLIC_SITE_URL/t/<number>`, with the table number printed under it.

### Requirement 5: Public menu and cart (US-1, US-2, FR-1)

**User story:** As a customer, I want to browse the menu and build a cart, so that I can order quickly.

#### Acceptance criteria

1. WHEN anyone opens `/` THEN the system SHALL show the menu in pickup mode. WHEN anyone opens `/t/<n>` for an active table THEN the system SHALL show the menu in dine-in mode with "Table n" in the header. WHEN the table does not exist or is inactive THEN the system SHALL show a not-found page.
2. Each item SHALL show name, price in rupees, veg or non-veg mark and photo if any. Unavailable items SHALL be greyed out with no Add button.
3. The menu SHALL have sticky category chips that scroll to each category, and a "Veg only" toggle.
4. The customer SHALL be able to add items, change quantities (1 to 20) and remove items. A sticky bottom bar SHALL show item count and total.
5. The cart SHALL persist in `localStorage` across reloads, keyed by mode (pickup or table number).

### Requirement 6: Checkout and order creation (US-3, US-4, US-5, FR-2 to FR-5, FR-14)

**User story:** As a customer, I want to place my order with my name and phone, so that the café can prepare it.

#### Acceptance criteria

1. The checkout SHALL ask for name (2 to 60 chars) and a 10-digit Indian mobile number (starts with 6 to 9). Pickup SHALL offer online payment only. Dine-in SHALL offer online or "Pay at counter".
2. WHEN `POST /api/orders` is called THEN the server SHALL validate input with zod, reload prices and availability from the database, reject unavailable or unknown items (409 with the item names), compute the total, and snapshot names and prices into `order_items`.
3. IF the honeypot field `website` is not empty THEN the server SHALL return a fake success with no order created.
4. IF the same IP creates more than 30 orders in 10 minutes THEN the server SHALL return 429. The limit is high because every customer on the café's Wi-Fi shares one public IP.
5. WHEN a cash dine-in order is created THEN it SHALL be `placed` with payment `unpaid` and appear on the dashboard. WHEN an online order is created THEN it SHALL be `pending_payment`, a Razorpay order SHALL be created for the server-computed amount, and Checkout SHALL open.
6. Each order SHALL get a secret token (32 random bytes, base64url) and a short order number that restarts each day (IST), and the customer SHALL be sent to `/order/<token>`. The token SHALL be saved in `localStorage` for "My orders".

### Requirement 7: Online payment (US-4, FR-8, FR-9, FR-16)

**User story:** As a customer, I want to pay online safely, so that my order reaches the kitchen.

#### Acceptance criteria

1. WHEN Checkout reports success THEN `POST /api/payments/verify` SHALL verify `HMAC_SHA256(order_id|payment_id, RAZORPAY_KEY_SECRET)` with a constant-time compare and mark the order `paid` and `placed`.
2. WHEN Razorpay sends `payment.captured` THEN `POST /api/webhooks/razorpay` SHALL verify the signature on the raw body, record the event ID in `payment_events`, skip duplicates, and apply the same change.
3. Both paths SHALL change the order only if it is still `pending_payment` and younger than 15 minutes (`PAYMENT_WINDOW_SECONDS = 900`). They SHALL be safe to run in either order or twice.
4. IF a valid captured payment arrives for an expired or cancelled order THEN the server SHALL refund it, set payment `refund_pending`, and keep the order `cancelled`.
5. A `pending_payment` order older than 15 minutes SHALL be reported and treated as `cancelled` by every read and write. No scheduled job is used.
6. Checkout SHALL open with `timeout` set to the seconds left in the payment window. The order page SHALL offer "Pay now" while time is left, and "Start a new order with the same items" after expiry.
7. IF any signature is invalid THEN the server SHALL return 400 and change nothing.

### Requirement 8: Order tracking (US-6, US-13, FR-11, FR-15)

**User story:** As a customer, I want to see my order status live, so that I know when to pick it up.

#### Acceptance criteria

1. `/order/<token>` SHALL show the order number, plain-language status (Waiting for payment, Waiting for café, Accepted, Preparing, Ready to pick, Completed, Rejected, Cancelled), items, total, payment state, table number or "Pickup", and the estimated wait while active.
2. The page SHALL update without reload: Realtime Broadcast on `order:<token>` when it connects, otherwise polling `GET /api/orders/<token>` every 5 seconds. Polling SHALL pause when the tab is hidden and stop when the order is finished.
3. A rejected order SHALL show the reason and, if it was paid, the refund state.
4. An unknown token SHALL show a not-found page. The order API SHALL never return the customer's phone number.
5. `/orders` SHALL list the orders whose tokens are stored on this device, newest first, with status.

### Requirement 9: Staff order queue (US-10, FR-6, FR-7, FR-10)

**User story:** As staff, I want a live order queue, so that I can run the kitchen.

#### Acceptance criteria

1. `/dashboard/orders` SHALL show orders in New, Preparing, Ready and Completed (today) columns on tablets and laptops, and as tabs on phones. Each card SHALL show order number, table or "Pickup", items, customer name, phone (tap to call), age and payment state. `pending_payment` orders SHALL never appear.
2. New orders SHALL appear without reload (Realtime Postgres Changes, otherwise polling every 5 seconds), with an optional sound that staff switch on.
3. Staff SHALL be able to accept, reject with a reason (required, up to 200 chars), start preparing, mark ready (from placed, accepted or preparing) and complete. The server SHALL enforce the state machine in spec section 9 and return 409 for invalid moves. Repeating the same move SHALL succeed without side effects.
4. Staff SHALL be able to mark a cash order paid.
5. WHEN a paid online order is rejected THEN the server SHALL create a Razorpay refund, set `refund_pending`, and set `refunded` on the refund webhook. A failed refund SHALL stay `refund_pending` with a "Retry refund" action for the owner.
6. After every status or payment change the server SHALL broadcast `{ status, estimatedMinutes }` on `order:<token>`.

### Requirement 10: Wait estimate (US-11)

#### Acceptance criteria

1. The estimate SHALL be `base_minutes + per_order_minutes × orders_ahead`, where `orders_ahead` counts orders in `placed`, `accepted` or `preparing` created before this one.
2. WHEN an order is `ready` THEN the customer page SHALL show "Ready to pick" with no estimate.

### Requirement 11: Orders history and reports (US-12)

#### Acceptance criteria

1. The owner SHALL see all orders with filters (date range, status, type, payment state) and search by phone or order number, 50 per page.
2. Reports SHALL show, for a day or a range (IST), revenue and order count split by online and cash (only paid orders count as revenue), top 10 items by quantity, and refunds.
3. The owner SHALL be able to download the report as CSV.

### Requirement 12: Operations (FR-17, NFR)

#### Acceptance criteria

1. `GET /api/health` SHALL report database, auth, storage and Razorpay configuration without secrets.
2. Vercel Cron SHALL call `GET /api/cron/keepalive` daily. Without a valid `Bearer CRON_SECRET` it SHALL return 401.
3. Pages SHALL send security headers (CSP allowing Razorpay Checkout, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`).
4. Server logs for payments and webhooks SHALL be structured and contain order IDs only, never phone numbers, names or secrets.
5. Every page SHALL be usable at 360 px width, by keyboard and screen reader, with 44 px touch targets and 4.5:1 text contrast.
