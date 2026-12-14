# Tasks: TableTap integration skeleton

> **Status:** Tasks 1 to 3 are done. Tasks 4 to 10 were skipped by decision to save effort and move straight to the MVP. Their checks are covered by the MVP tasks on Vercel previews. See `TableTap-Spec.md` section 2 and `.kiro/specs/tabletap-mvp/`.


- [x] 1. Scaffold the Next.js app and CI
  - Create the Next.js App Router project (TypeScript, Tailwind, ESLint) in the repo root, keeping `TableTap.md`, `TableTap-Spec.md` and `.kiro/`.
  - Add Vitest with one sample test, `.env.example`, `.gitignore` for `.env*.local`, and the `typecheck` and `test` npm scripts.
  - Add `.github/workflows/ci.yml` that runs install, lint, typecheck and test on pull requests and on pushes to `main`.
  - Requirements: 9.1

- [x] 2. Create the database migration
  - Write `supabase/migrations/<version>_smoke.sql` (applied as `20261214114420_smoke.sql`) with the tables, RLS policies, Realtime publication and storage bucket from the design.
  - Ask the user before applying it to the hosted project with the Supabase connector. Insert two sample `smoke_items`.
  - Run security advisors and fix any warnings on the new tables.
  - Requirements: 2.1, 4.3

- [x] 3. Add the Supabase clients and the health route
  - Add server, browser and service-role clients (`lib/supabase/*`). The service-role client must import `server-only`.
  - Build `GET /api/health` and `/status` with separate checks for database, auth, storage, Razorpay config and last cron run.
  - Unit test the health response shape with mocked checks.
  - Requirements: 1.1, 1.2, 1.3, 2.2

- [ ] ~~4. Add auth and route protection~~ (skipped)
  - Build `/login`, logout, and `src/proxy.ts` that refreshes the session and protects `/admin` and `/api/admin/*`.
  - Create the test admin user. The user sets the password through a Supabase invite or reset email, never in chat.
  - Requirements: 3.1, 3.2, 3.3, 2.4

- [ ] ~~5. Add the public items page and storage upload~~ (skipped)
  - Build `/` listing `smoke_items` with public image URLs.
  - Build the upload form on `/admin` (image types only, 2 MB limit) that stores the file and sets `image_path`.
  - Requirements: 4.1, 4.2

- [ ] ~~6. Add the Razorpay test payment~~ (skipped)
  - Build `POST /api/orders`, `POST /api/payments/verify`, `POST /api/webhooks/razorpay` and the "Pay ₹1" button.
  - Put signature checks in `lib/razorpay/signature.ts` with unit tests for valid, tampered and wrong-secret cases.
  - Make both update paths conditional on `status = 'pending_payment'`, and dedupe webhook events.
  - Requirements: 5.1, 5.2, 5.3, 5.4, 5.5

- [ ] ~~7. Add realtime updates~~ (skipped)
  - Live order list on `/admin` with Postgres Changes.
  - `POST /api/admin/orders/[id]/ready`, which updates the order and broadcasts on `order:<token>`.
  - `/order/[token]` subscribes to the broadcast and polls every 5 seconds.
  - Requirements: 6.1, 6.2, 6.3

- [ ] ~~8. Add the cron job and QR code~~ (skipped)
  - `GET /api/cron/keepalive` with the `CRON_SECRET` check and a run record. Add `vercel.json` with the daily schedule.
  - Unit test the cron auth check.
  - QR code on `/admin` pointing to `NEXT_PUBLIC_SITE_URL/t/1`, and the `/t/[number]` page.
  - Requirements: 7.1, 7.2, 7.3, 8.1, 8.2

- [ ] ~~9. Configure Vercel and Razorpay, then deploy~~ (skipped)
  - Add the remaining Vercel environment variables (user adds the secrets).
  - Push the branch, open a pull request, check CI and the preview, then merge to `main`.
  - Register the Razorpay test webhook at `<production URL>/api/webhooks/razorpay` for `payment.captured`.
  - Set the Supabase Auth Site URL and redirect URLs to the production URL.
  - Requirements: 9.2, 9.3

- [ ] ~~10. Test end to end on the deployed site~~ (skipped)
  - `/status` shows all checks passing.
  - Log in, upload an image, and see it on `/`.
  - Pay ₹1 with a Razorpay test UPI ID or test card. The order shows as paid on `/admin` live, and the webhook appears in `smoke_payment_events`.
  - Mark ready on `/admin`. A phone on `/order/[token]` shows "Ready" without a reload.
  - Scan the QR code with a phone and see "Table 1".
  - Trigger the cron route from the Vercel dashboard and see the run time on `/status`.
  - Record any failures and fix them before starting the MVP.
  - Requirements: all
