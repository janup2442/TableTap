# TableTap: Product and Technical Specification

Status: Draft v1 (MVP, single café)
Source: `TableTap.md` (business brief) plus the planning decisions recorded in section 2.
Intended use: input for Spec-Driven Development tools such as GitHub Spec Kit. Sections map to Spec Kit artifacts:

| Spec Kit artifact | Sections here |
| --- | --- |
| Constitution | 3 |
| Specification (`spec.md`) | 4, 5, 6, 7 |
| Plan (`plan.md`, `data-model.md`, `contracts/`) | 8, 9, 10, 11, 12 |
| Tasks (`tasks.md`) | 14 |

---

## 1. Overview

TableTap is a no-install web app for one small café in India (5 to 20 tables). Customers open the café's website or scan a table QR code, browse the menu, and order. They can order from the table (dine-in) or ahead of arrival (pickup). Staff run the kitchen queue from a dashboard. The owner manages the menu, tables, payments and reports.

Problem: customers wait for menus and stand in queues, and have no view of order status or wait time. The café owner coordinates orders, kitchen and tables by hand.

Goal of the MVP: a customer can order and pay through a QR code or before arriving, and the café can run its orders from one simple dashboard.

## 2. Decisions Recorded During Planning

| Topic | Decision |
| --- | --- |
| Frontend and backend | Next.js (App Router, TypeScript), deployed on Vercel free tier |
| Data, auth, realtime, storage | Supabase (free tier). Project URL: `https://vufrcckeqdsddoglbnmo.supabase.co` (project ref `vufrcckeqdsddoglbnmo`) |
| Payments | Razorpay (UPI and cards) in **test mode only** for the MVP and beta. No real money moves. Cash for dine-in. Switching to live mode is a later, separate change |
| Hosting plans | Build and run the first beta on the Vercel and Supabase free tiers. The first beta is one client café whose owner and customers are team members who know the app is under test, with test-mode payments only. Move to paid plans (Vercel Pro, Supabase Pro) before opening the beta to more cafés |
| Keeping Supabase awake | The developer keeps the project active by hand. The daily keep-alive cron stays as a free safety net |
| Skeleton spec | Skeleton tasks 1 to 3 are done and reused (scaffold, CI, Supabase clients, `/api/health`). Skeleton tasks 4 to 10 are skipped to save effort. Their checks (auth, storage, Razorpay, realtime, cron, QR) are covered by MVP tasks 3 to 11 on Vercel previews |
| Real-use standard | Build everything as if a real café owner and real customers use it: complete flows, error states, mobile layout and accessibility. Only payments are simulated (test mode) |
| Unpaid order expiry | An online order not paid within **15 minutes** is cancelled. No scheduled job: Razorpay Checkout closes itself after 15 minutes, and the server treats older `pending_payment` orders as cancelled whenever it reads or changes them. A payment captured after expiry is refunded automatically |
| Network access to Supabase | Some Indian broadband ISPs block `supabase.co` (confirmed on the developer's broadband; mobile data works). The browser never calls Supabase directly for data, auth or images. Everything goes through the app's own domain. Live updates use Supabase Realtime when it connects and fall back to polling the app's API |
| Rate limiting | A small Postgres table counts order attempts per IP per time window, because serverless instances do not share memory |
| Menu images | Resized in the browser before upload: max 800 px wide, WebP, max 2 MB |
| Source repo | `https://github.com/janup2442/TableTap.git` |
| Tenancy | One café only. Schema has a single `cafe` row. No multi-café features |
| Staff roles | One owner login and one shared staff login (kitchen and cashier) |
| Customer identity | No login. Name and phone at checkout. Order access through a secret token stored in the browser |
| Pre-arrival ordering | Pay online and order. No pickup time or slots. Arrival time is the customer's concern |
| Pickup payment | Online only |
| Dine-in payment | Online or cash |
| Kitchen visibility | Online orders reach the kitchen only after payment is confirmed. Cash dine-in orders reach it immediately |
| Customer tracking | On the website only, no SMS or push. The page shows "Ready to pick" when staff mark the order ready |
| Wait estimate | Calculated from pending orders in the queue. Staff can mark Ready at any time, which overrides the estimate |
| Menu data | Entered by the café owner after registration. No bundled menu |

## 3. Constitution (Engineering Principles)

1. **Simplicity first.** Build only what the MVP needs. Prefer the smallest design that works for 5 to 20 tables.
2. **Server is the source of truth.** Prices, availability, totals, payment state and status transitions are decided on the server. Never trust client values.
3. **Money is stored as integer paise.** No floating point.
4. **Payment confirmation comes from Razorpay.** The webhook is authoritative. The client callback is an optimization.
5. **Secure by default.** Row Level Security on every table. The service role key stays on the server. Secrets live in environment variables only. Validate all input at API boundaries.
6. **Idempotent and safe to retry.** Webhooks, status updates and order creation tolerate duplicates.
7. **Mobile first.** Customers use phones. The owner and staff mostly use a laptop or tablet, but every page, including the dashboard, must work fully on a phone.
8. **Free-tier aware.** Stay within Vercel and Supabase free limits. Keep the Supabase project from pausing.
9. **Tested behavior.** Every task ships with tests and a demonstrable result.
10. **Small, reversible changes.** Database changes go through versioned migrations.

## 4. Users and Roles

| Role | Auth | Can do |
| --- | --- | --- |
| Customer | None (name and phone at checkout) | View menu, place orders, pay, track own orders by token |
| Staff (shared login) | Supabase Auth, `app_metadata.role = "staff"` | View and update orders, mark items available or unavailable, mark cash payments received |
| Owner | Supabase Auth, `app_metadata.role = "owner"` | Everything staff can do, plus café profile, menu CRUD, tables and QR codes, staff login management, reports, settings |

## 5. Scope

### In scope (MVP)
- QR code scan to table-based ordering, and a public website for pickup ordering
- Digital menu with images and prices
- Cart, checkout, Razorpay online payment, cash for dine-in
- Order status tracking with estimated wait time
- Owner registration (one time) and login, shared staff login
- Menu management and item availability
- Table management and printable QR codes
- Live order dashboard: accept, reject, prepare, mark ready, complete
- Payment status tracking and refunds on rejected paid orders
- Basic sales reports and order monitoring
- Customer "My orders" list on the same device

### Out of scope
- Multi-café, tenant signup, subscriptions, setup fees, platform fees
- Customer accounts, OTP login, cross-device order history
- SMS, WhatsApp or push notifications
- Pickup time slots, scheduling, opening-hours logic
- Priority order management
- Promotions, discounts, customer analytics, advanced analytics
- GST invoicing and printed receipts
- Native mobile apps

## 6. User Stories and Acceptance Criteria

Priorities: P1 is required for MVP launch.

### US-1 (P1): Browse the menu
As a customer, I open the website or scan a table QR code and see the café's menu.
- Given I open `/`, then I see the menu in pickup mode.
- Given I open `/t/5` for an active table 5, then I see the menu in dine-in mode with "Table 5" in the header.
- Given I open `/t/99` for a table that does not exist or is inactive, then I see a not-found page.
- Given an item is unavailable, then it appears greyed out and cannot be added to the cart.
- Given the café has switched off "accepting orders", then I see a notice and cannot check out.
- Each item shows its name, price in rupees, image (if any), and veg or non-veg mark.

### US-2 (P1): Build a cart
- I can add items, change quantities and remove items. The total updates immediately.
- The cart persists in the browser after a reload.

### US-3 (P1): Place a dine-in order paying cash
- Given I am on a table page, I enter my name and a valid Indian mobile number, choose "Pay at counter", and place the order.
- The order is created with status `placed` and payment status `unpaid`, and appears on the staff dashboard immediately.
- I am sent to `/order/<token>` and see the status, items, total, table number and estimated wait.

### US-4 (P1): Place an order paying online
- Given I choose "Pay online" (dine-in or pickup), the order is created as `pending_payment` and Razorpay Checkout opens.
- On successful payment, the order becomes `placed` with payment status `paid` and appears on the staff dashboard.
- If payment fails or I close the checkout, the order stays hidden from the kitchen. I can retry payment from the order page until the 15 minutes run out.
- If I close the browser after paying, the webhook still marks the order paid and placed.
- Razorpay Checkout closes after 15 minutes. An online order not paid within 15 minutes of creation is cancelled, and the order page offers to start a new order with the same cart.
- If a payment is captured after the order was cancelled, the payment is refunded automatically and the order page shows the refund.

### US-5 (P1): Pickup order
- Given I open `/` (no table), the only payment option is online.
- The order type is `pickup`. No table number or arrival time is collected.

### US-6 (P1): Track my order
- `/order/<token>` shows the status in plain language: Waiting for café, Accepted, Preparing, Ready to pick, Completed, Rejected, Cancelled.
- The page updates without a reload when staff change the status. A 5-second polling fallback exists.
- While the order is active, the page shows an estimated wait. When staff mark it Ready, the page shows "Ready to pick" regardless of the estimate.
- A rejected order shows the reason and, if it was paid, the refund state.
- Only someone with the token can open the page.

### US-7 (P1): Owner registration and login
- Given no café exists, `/setup` lets me create the owner account and café profile (name, address, phone, optional logo).
- Given a café already exists, `/setup` is not available.
- I log in at `/login`. I can create or reset the shared staff login in settings.
- Staff cannot open owner-only pages.

### US-8 (P1): Manage the menu
- As owner, I create, edit and delete categories and items (name, description, price, veg flag, image, availability, sort order).
- As owner or staff, I toggle an item between available and unavailable. The public menu reflects it within a few seconds.

### US-9 (P1): Manage tables and QR codes
- As owner, I create, rename, deactivate and delete tables by number.
- I can view and print a QR code per table. Each QR code points to `/t/<number>` on the production domain.

### US-10 (P1): Run the order queue
- Staff see orders in columns: New, Preparing, Ready, Completed. Each card shows the table number or "Pickup", items, customer name, and payment state.
- New orders appear live, with an optional sound alert.
- Staff can accept, reject (with a reason), start preparing, mark Ready, and complete. Ready is allowed from New, Accepted or Preparing.
- Staff can mark a cash order as paid.
- Rejecting a paid online order triggers a Razorpay refund.
- Orders in `pending_payment` never appear on the dashboard.

### US-11 (P1): Estimated wait time
- The estimate is `base_minutes + per_order_minutes × orders_ahead`.
- `orders_ahead` counts orders in `placed`, `accepted` and `preparing` that were created before this order.
- The owner configures `base_minutes` (default 8) and `per_order_minutes` (default 3) in settings.
- The estimate is recalculated when the queue changes.

### US-12 (P1): Payment tracking and reports
- The owner sees all orders with filters (date range, status, type, payment state) and search by phone or order number.
- Reports show revenue and order count by day or range, split by online and cash, top-selling items, and refunds.
- The owner can export the report as CSV.

### US-13 (P2): My orders
- The site lists the orders whose tokens are stored on this device, newest first, with their status.

### US-14 (P2): Accepting-orders switch
- Owner or staff can pause new orders with one toggle.

## 7. Functional Requirements

| ID | Requirement |
| --- | --- |
| FR-1 | The public menu is readable without authentication |
| FR-2 | Order creation recomputes prices from the database and rejects unavailable items |
| FR-3 | A pickup order must use online payment. A cash order requires a valid, active table |
| FR-4 | Customer name is required (2 to 60 characters). Phone must be a valid 10-digit Indian mobile number |
| FR-5 | Order totals and item prices are snapshotted into `order_items` at creation |
| FR-6 | Orders are visible to the kitchen only when status is `placed` or later |
| FR-7 | Status transitions follow the state machine in section 9 and are enforced on the server |
| FR-8 | Payment signature and webhook signature are verified before any payment state change |
| FR-9 | Webhook handling is idempotent, keyed on the Razorpay event ID |
| FR-10 | Rejecting a paid online order creates a Razorpay refund and records the refund |
| FR-11 | The customer page is accessible only by the order's secret token (at least 128 bits of randomness) |
| FR-12 | `/setup` works only while no café record exists |
| FR-13 | Owner-only routes reject staff users, both in the UI and the API |
| FR-14 | Order creation is rate limited per IP (counter stored in Postgres) and carries a hidden honeypot field |
| FR-15 | Staff and customer pages show live updates through Supabase Realtime when the browser can connect, and otherwise poll the app's API every 5 seconds |
| FR-16 | A `pending_payment` order older than 15 minutes is treated as `cancelled`. The server enforces this on every read and write of the order, with no scheduled job. Verify and webhook handlers never move an expired order to `placed`; a late captured payment is refunded |
| FR-18 | The browser never calls `*.supabase.co` for data, auth or Storage. Login and logout run on the server. Menu images are served from the app's own domain |
| FR-17 | A scheduled job pings the database daily so the free project does not pause |

## 8. Non-Functional Requirements

- **Performance:** The menu page loads in under 3 seconds on a typical 4G phone. Images are resized in the browser to a maximum of 800 px wide and converted to WebP before upload (about 50 to 150 KB each), which is sharp on phone screens.
- **Network:** The app must work on networks that block `supabase.co`. Only the app's domain, Razorpay and (optionally) Supabase Realtime are contacted by the browser.
- **Availability:** Targets the free tiers of Vercel and Supabase. No uptime guarantee.
- **Security:** RLS on all tables, the service role key used only in server code, and security headers set. No card data touches the app (Razorpay Checkout handles it).
- **Privacy:** Only a name and phone number are collected from customers. The phone number is visible only to owner and staff.
- **Accessibility:** Keyboard and screen reader usable, minimum 4.5:1 contrast, touch targets of at least 44 px.
- **Browser support:** Current Chrome, Safari and Firefox on mobile, and the latest desktop Chrome and Edge for the dashboard.

### UI and design

- **Styling:** Tailwind CSS (v4) utility classes only. Colors, radius and font come from theme tokens in `src/app/globals.css`, so the look can change in one place. No other CSS framework or component kit.
- **Mobile first everywhere:** every page is designed for a 360 px wide phone first, then extended with `sm:`, `md:` and `lg:` layouts. The dashboard uses one column on phones, columns side by side on tablets and laptops. No horizontal scrolling at 360 px.
- **Light theme only:** white and light-grey surfaces with dark text. No dark mode, no `dark:` variants, no `prefers-color-scheme` styles. The page declares `color-scheme: light` so form controls stay light.
- **Visual reference: HungerBox** (corporate cafeteria ordering). Borrow the patterns, not the brand:
  - Clean white cards with soft shadows and rounded corners on a light-grey page.
  - Horizontal, sticky category chips above the menu.
  - Item rows with a square photo, name, price, veg or non-veg mark, and an "Add" button that turns into a quantity stepper.
  - A sticky bottom bar showing item count and total, with a "View cart" or "Checkout" button.
  - Order tracking as clear steps (Waiting, Accepted, Preparing, Ready), with a large order number and the estimated wait.
  - One strong brand color for primary actions. Green for success and "Ready", red for errors and rejections.
  - Use TableTap's own name and images. Never copy HungerBox's logo, illustrations or screenshots.
- **Theme (similar to HungerBox, chosen by the product owner):** tokens live in `src/app/globals.css` and are used as Tailwind classes (`bg-primary`, `text-muted`, `bg-primary-soft` and so on).

  | Token | Value | Use |
  | --- | --- | --- |
  | `primary` | `#3b1a8f` deep indigo | Primary buttons, links, prices, active chip text, accent bars |
  | `primary-soft` | `#efebfb` lavender | "Add" button, quantity stepper, active category chip, soft badges |
  | `page` | `#f5f5f7` | App background |
  | `surface` | `#ffffff` | Cards, header, side panels |
  | `line` | `#e6e4ee` | Borders and dividers |
  | `ink` / `muted` | `#1c1b22` / `#6b6878` | Main and secondary text |
  | `success`, `warning`, `danger` (+ `-soft`) | green, amber, red | Status badges: Ready and Paid, Pending, Rejected and Failed |
  | `veg` / `nonveg` | `#1b8a3a` / `#a0332b` | Square veg mark, triangle non-veg mark |
  | `accent-yellow`, `accent-coral`, `accent-lime`, `accent-peach` | decorative | Illustrations, login panel shapes, suggestion cards. Never for text |

- **Patterns from the reference screens:**
  - **Header:** white bar with a back arrow and page title on inner pages, and a thin bottom border.
  - **Menu:** on phones, one column with sticky horizontal category chips. On laptops, three columns: category list on the left, items in the middle, cart summary with a full-width "View cart" button on the right.
  - **Item row:** veg or non-veg mark, name, one-line description with "more", price in `primary`, optional square photo on the right with the "Add" pill or stepper overlapping its bottom edge.
  - **Stepper:** lavender pill `− 1 +` in `primary`.
  - **Cart and checkout:** grouped white cards. On laptops, a right panel holds "Total bill" (price in `primary`) and the primary pay button.
  - **Order details:** a status card with an icon and plain-language status, then a detailed bill card. Info blocks have a thin `primary` bar on the left. Payment state appears as a soft green "Success" badge.
  - **Order history:** stacked white cards with summary, total, date and a small status label.
  - **Login and setup:** on laptops, a split screen with an indigo panel (TableTap name and decorative accent shapes) next to a white form panel. On phones, only the form, with a short indigo header.
  - **Shape:** cards `rounded-xl` with a 1 px `line` border or a soft shadow. Buttons `rounded-lg`, 44 px minimum height.
- **Touch and text:** buttons and inputs at least 44 px high, body text at least 16 px on phones, prices in `₹` formatted from paise.
- **Observability:** Structured server logs for payment and webhook events. No personal data in logs beyond order IDs.

## 9. Order Lifecycle

Statuses: `pending_payment`, `placed`, `accepted`, `preparing`, `ready`, `completed`, `rejected`, `cancelled`.

| From | To | Triggered by |
| --- | --- | --- |
| (new, online) | `pending_payment` | Customer checkout |
| (new, cash dine-in) | `placed` | Customer checkout |
| `pending_payment` | `placed` | Payment verified or `payment.captured` webhook |
| `pending_payment` | `cancelled` | Payment failed, or 15-minute expiry (checked on read and write) |
| `placed` | `accepted` | Staff or owner |
| `placed` | `rejected` | Staff or owner (refund if paid) |
| `accepted` | `preparing` | Staff or owner |
| `placed`, `accepted`, `preparing` | `ready` | Staff or owner (shortcut allowed) |
| `ready` | `completed` | Staff or owner |

Payment states: `unpaid`, `paid`, `failed`, `refund_pending`, `refunded`.

```mermaid
stateDiagram-v2
  [*] --> pending_payment: online order
  [*] --> placed: cash dine-in
  pending_payment --> placed: paid
  pending_payment --> cancelled: failed / expired
  placed --> accepted
  placed --> rejected
  accepted --> preparing
  preparing --> ready
  accepted --> ready
  placed --> ready
  ready --> completed
```

## 10. Architecture

```mermaid
flowchart LR
  C[Customer browser] -->|/ or /t/N| N[Next.js on Vercel]
  S[Staff and owner dashboard] --> N
  N -->|server routes, service role| DB[(Supabase Postgres)]
  S -.->|optional: Realtime postgres_changes, RLS| DB
  N -->|create order, refund| RP[Razorpay]
  C -->|Checkout| RP
  RP -->|webhook payment.captured| N
  N -->|Broadcast on order token channel| RT[Supabase Realtime]
  RT -.->|optional| C
  C -->|/media/... images, polling| N
  N --> ST[(Supabase Storage: menu images)]
  V[Vercel Cron] -->|daily keep-alive| N
```

Solid arrows are required paths. Dotted arrows are optional: if the browser cannot reach `supabase.co`, the page polls the app's API instead.

Key choices:
- **Customers never query Supabase tables directly.** They call server routes with the order token. This avoids exposing order rows through RLS to anonymous users.
- **The browser never calls `*.supabase.co` for data, auth or images**, because some Indian ISPs block that domain. Pages read data through Server Components and API routes. Login and logout are Server Actions, and the session lives in cookies on the app's domain. Menu images are served from `/media/<path>`, which `next.config.ts` rewrites on the server to the public `menu-images` bucket.
- **Staff screens** try Supabase Realtime (Postgres Changes) under authenticated RLS. If the websocket does not connect within a few seconds, or drops, the screen polls the app's API every 5 seconds.
- **Customer live updates** try the Realtime Broadcast channel `order:<token>`, sent by the server after each change, and otherwise poll `GET /api/orders/[token]` every 5 seconds.
- **No scheduled job for expiry.** `pending_payment` orders older than 15 minutes are treated as cancelled on every read and write (see FR-16).
- **Payments:** the server creates the Razorpay order, the browser opens Checkout, and the server verifies the signature and also handles the webhook.

## 11. Data Model

All money fields are integer paise. All tables have `id` (uuid primary key), `created_at` and `updated_at` unless noted.

| Table | Columns |
| --- | --- |
| `cafe` | `name`, `address`, `phone`, `logo_path`, `base_minutes` (default 8), `per_order_minutes` (default 3), `accepting_orders` (default true). Exactly one row |
| `tables` | `number` (unique int), `label`, `active` |
| `categories` | `name`, `sort_order` |
| `menu_items` | `category_id`, `name`, `description`, `price_paise`, `image_path`, `is_veg`, `available`, `sort_order` |
| `orders` | `token` (unique, 32+ random chars), `order_number` (short, sequential per day), `type` (`dine_in` or `pickup`), `table_id` (nullable), `customer_name`, `customer_phone`, `status`, `payment_method` (`online` or `cash`), `payment_status`, `razorpay_order_id`, `razorpay_payment_id`, `refund_id`, `total_paise`, `estimated_minutes`, `reject_reason`, `placed_at`, `ready_at`, `completed_at` |
| `order_items` | `order_id`, `menu_item_id`, `name_snapshot`, `price_paise_snapshot`, `quantity` |
| `payment_events` | `event_id` (unique), `type`, `payload` (jsonb), `processed_at` |
| `rate_limits` | `key` (for example `orders:<ip hash>`), `window_start`, `count`. Primary key (`key`, `window_start`). Server-only (RLS on, no policies). Old rows are deleted during normal writes |

Constraints:
- `orders.type = 'pickup'` requires `payment_method = 'online'`.
- `orders.type = 'dine_in'` requires a non-null `table_id`.
- `quantity` between 1 and 20. Order total must equal the sum of item snapshots.

Row Level Security:
- `cafe`, `tables` (active only), `categories`, `menu_items`: public read.
- Write access to menu, tables and café settings: owner only.
- `orders`, `order_items`, `payment_events`: authenticated owner and staff only. Inserts and customer reads happen through server routes using the service role key.
- Storage bucket `menu-images`: public read, owner write.
- Role claims come from `app_metadata`, which users cannot edit.

## 12. Interface Contracts

### Public pages
| Route | Purpose |
| --- | --- |
| `/` | Menu in pickup mode |
| `/t/[number]` | Menu in dine-in mode for a table |
| `/checkout` | Name, phone and payment choice |
| `/order/[token]` | Live order status |
| `/orders` | My orders on this device |

### Staff and owner pages
| Route | Role |
| --- | --- |
| `/setup` | One-time owner registration (only while no café exists) |
| `/login` | Staff and owner |
| `/dashboard/orders` | Staff and owner |
| `/dashboard/menu` | Owner (availability toggle also for staff) |
| `/dashboard/tables` | Owner |
| `/dashboard/reports` | Owner |
| `/dashboard/settings` | Owner (café profile, wait-time settings, staff login) |

### API routes (server)
| Method and path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/orders` | None, rate limited | Validate and create an order. Returns `{ token, razorpay? }` |
| `GET /api/orders/[token]` | Token | Order status, items, estimate |
| `POST /api/payments/verify` | Token | Verify the Razorpay signature, mark paid |
| `POST /api/orders/[token]/retry-payment` | Token | Reopen payment for an unpaid order that has not expired (rejects with 409 after 15 minutes) |
| `POST /api/webhooks/razorpay` | Razorpay signature | Handle `payment.captured`, `payment.failed`, refund events |
| `PATCH /api/staff/orders/[id]/status` | Staff or owner | Change status (server-validated transitions) |
| `POST /api/staff/orders/[id]/mark-paid` | Staff or owner | Mark a cash order paid |
| `PATCH /api/staff/menu-items/[id]/availability` | Staff or owner | Toggle availability |
| `POST /api/owner/staff-login` | Owner | Create or reset the shared staff login |
| `GET /api/owner/reports` | Owner | Report data and CSV |
| `GET /api/staff/orders` | Staff or owner | Active queue for the dashboard (polling fallback) |
| `GET /api/health` | None | Database check |
| `GET /api/cron/keepalive` | Cron secret | Daily database ping |

### Create order request (sketch)
```json
{
  "type": "dine_in",
  "tableNumber": 5,
  "paymentMethod": "online",
  "customerName": "Asha",
  "customerPhone": "9876543210",
  "items": [{ "menuItemId": "uuid", "quantity": 2 }],
  "website": ""
}
```
`website` is the honeypot field and must be empty.

### Realtime
- Staff: Postgres Changes on `orders` (insert and update), filtered to status `placed` and later. Fallback: poll `GET /api/staff/orders` every 5 seconds.
- Customer: Broadcast channel `order:<token>`, event `status_changed`, payload `{ status, estimatedMinutes }`. Fallback: poll `GET /api/orders/[token]` every 5 seconds.
- Realtime is an improvement, not a requirement. Every screen must work with polling alone.

## 13. Payment Integration Details (Razorpay)

1. `POST /api/orders` stores the order as `pending_payment`, then calls the Razorpay Orders API with the server-computed amount. The response includes the Razorpay order ID and the public key ID.
2. The browser opens Razorpay Checkout with `timeout` set to the seconds left before the 15-minute expiry, so Checkout closes itself in time.
3. On success, the browser posts `razorpay_order_id`, `razorpay_payment_id` and `razorpay_signature` to `/api/payments/verify`. The server checks `HMAC_SHA256(order_id + "|" + payment_id, key_secret)` and marks the order paid and `placed`.
4. The webhook `payment.captured` does the same, using the HMAC of the raw body and the webhook secret. It records the event ID in `payment_events` and skips duplicates.
5. A rejected paid order calls the Razorpay refund API, sets `refund_pending`, and moves to `refunded` on the refund webhook.
6. Both the verify route and the webhook move an order to `placed` only if it is still `pending_payment` and younger than 15 minutes. If a valid captured payment arrives for an expired or cancelled order, the server refunds it, sets `refund_pending`, and keeps the order `cancelled`.
7. The MVP and the beta run in Razorpay **test mode only** (test cards and test UPI IDs, no real money). Going live later means completing the café's KYC, switching to live keys, and registering the live webhook URL.

## 14. Implementation Tasks

Each task produces a working, demonstrable result and includes its tests.

| # | Task | Result |
| --- | --- | --- |
| 1 | Accounts, project scaffold, first deploy | Next.js app on Vercel, `/api/health` reads Supabase, CI runs lint, typecheck and tests |
| 2 | Database schema, RLS, generated types | Migrations applied, RLS tests pass |
| 3 | Auth, one-time `/setup`, role guards | Owner registers and logs in, staff login limited |
| 4 | Menu management with images and availability | Owner builds the menu |
| 5 | Table management and printable QR codes | QR sheet prints and opens `/t/N` |
| 6 | Public menu site and cart | Customer browses and builds a cart |
| 7 | Order placement (cash dine-in) and tracking page | End-to-end order without online payment |
| 8 | Staff dashboard with live queue and status updates | Staff update orders and the customer sees it live |
| 9 | Razorpay payments, webhook, cash marking, refunds, 15-minute expiry | Paid orders reach the kitchen, refunds work |
| 10 | Payment tracking, order monitoring, sales reports | Owner sees history and reports, CSV export |
| 11 | Hardening, "My orders", keep-alive cron, launch checklist | Production-ready walkthrough |

Details for each task (objective, guidance, tests, demo) are in `.kiro/specs/tabletap-mvp/` and follow the stories in section 6.

Already done through skeleton tasks 1 to 3: the Next.js scaffold, CI (lint, typecheck, tests), Vercel deploys, Supabase clients and `/api/health`. MVP task 1 only adds what is missing (Playwright, security headers). MVP task 2 starts with a migration that drops the `smoke_*` objects.

## 15. Testing Strategy

- **Unit (Vitest):** pricing, wait-time formula, status transitions, signature verification, validation.
- **API tests:** order creation validation, webhook idempotency, role guards.
- **Database tests:** RLS rules (anonymous denied, staff allowed, staff denied owner-only writes).
- **E2E (Playwright):** cash dine-in, online dine-in, pickup, staff marks Ready and the customer page updates, owner report totals.
- **Payments:** Razorpay test mode with test cards and test UPI IDs.
- **Manual QA:** a mobile checklist on a real phone using the deployed URL.

## 16. Environments and Configuration

Environments: local, Vercel preview, Vercel production. All environments use test-mode Razorpay keys for the MVP and beta.

These names are the only ones used, in code, `.env.example` and Vercel. Do not add aliases.

| Variable | Scope | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | `https://vufrcckeqdsddoglbnmo.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Never expose to the client |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | Razorpay key ID (test). Used by Checkout in the browser and by the server when calling Razorpay |
| `RAZORPAY_KEY_SECRET` | Server only | Signs API calls and verifies checkout signatures |
| `RAZORPAY_WEBHOOK_SECRET` | Server only | Chosen when registering the webhook |
| `CRON_SECRET` | Server only | Protects the keep-alive cron route |
| `NEXT_PUBLIC_SITE_URL` | Public | Used for QR code URLs |

Rules: commit only `.env.example`. Never commit real values. Supabase Auth Site URL and redirect URLs must match the Vercel domain.

Deployment flow: push to GitHub, Vercel builds and deploys. Database changes are Supabase CLI migrations in `supabase/migrations`, applied with `supabase db push` (in CI after merge to main, from Task 11).

## 17. Risks and Open Questions

| Risk or question | Mitigation or next step |
| --- | --- |
| Supabase free project pauses after inactivity | Daily keep-alive cron |
| Customer closes the page after paying | Webhook marks the order paid |
| No-login customers lose order history on a new device | Accepted for the MVP. Revisit with OTP login later |
| Estimate is a rough queue count, not real prep time | Accepted for the MVP. Owner can tune the two settings |
| Razorpay KYC and settlement for the café | Not needed: MVP and beta stay in test mode. Needed before live mode. Owner action |
| ISPs block `supabase.co` | Browser uses only the app's domain (FR-18). Realtime is optional with polling fallback. Check every release on a blocked broadband connection |
| Customer leaves an unpaid order open | Expires after 15 minutes (one server constant, `PAYMENT_WINDOW_SECONDS`). Because expiry needs no scheduled job, the free tier does not limit this value. A payment that lands after expiry is refunded, so no money is lost |
| Vercel Hobby is for non-commercial use | The first beta uses test payments with team members only. Move to Vercel Pro before any wider or paying use |
| Polling adds requests when Realtime is blocked | 5-second polls from a few phones and one dashboard stay well inside the free-tier request limits for one café. Polling stops when the page is hidden or the order is finished |
| Customers could spam orders | Rate limiting, honeypot, online orders hidden until paid |
| Shared staff login cannot show who did what | Accepted for the MVP |
| Refund timing and failure handling | Show `refund_pending` and let the owner retry from the dashboard |

## 18. Future Scope (not in MVP)

Multi-café tenancy and subscriptions (₹199, ₹499 and ₹999 per month, as proposed in the brief and unvalidated), platform fees, priority orders, promotions, customer insights, advanced analytics, OTP login, notifications, and per-staff accounts.
