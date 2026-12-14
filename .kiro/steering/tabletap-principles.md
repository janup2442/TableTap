---
inclusion: always
---

# TableTap engineering principles

Full product spec: #[[file:TableTap-Spec.md]]

- Stack: Next.js (App Router, TypeScript, Tailwind) on Vercel free tier. Supabase for Postgres, Auth, Realtime and Storage. Razorpay for payments (test mode until launch).
- Single café only. Do not add multi-tenant features.
- Keep it simple. Build only what the current task needs.
- The server decides prices, totals, availability, payment state and status changes. Never trust client values.
- Store money as integer paise.
- Razorpay webhooks are the source of truth for payment. Verify every signature. Handle webhooks idempotently.
- Row Level Security on every table. `SUPABASE_SERVICE_ROLE_KEY` is used only in server code and never logged or sent to the browser.
- Secrets live in environment variables only. Commit `.env.example`, never real values.
- Every database change is a versioned SQL file in `supabase/migrations`. Ask the user before applying a migration to the hosted project.
- UI (see spec section 8, "UI and design"):
  - Style only with Tailwind CSS utility classes and the theme tokens in `src/app/globals.css`. No other CSS frameworks or component kits.
  - Mobile first for every page, customer and dashboard alike. Design for a 360 px wide phone first, then add `sm:`, `md:` and `lg:` layouts for tablets and laptops.
  - Light theme only. Never use `dark:` variants or `prefers-color-scheme`.
  - Visual reference: HungerBox. Deep indigo primary, lavender soft buttons and chips, white cards on light grey, veg or non-veg marks, sticky cart bar, clear order status. Use only the theme tokens in `globals.css` (`primary`, `primary-soft`, `page`, `surface`, `line`, `ink`, `muted`, status and accent colors). Never hard-code hex colors in components. Never copy HungerBox's logo or images.
- Every task ships with tests (Vitest for units, Playwright for e2e) and passes lint and typecheck.
- Workflow during the MVP: all work happens on the long-lived branch `mvp`, one commit (or a few) per task, pushed after each task. The Vercel preview for `mvp` is checked after every push. Do not open pull requests or merge into `main`; the user does one final PR from `mvp` to `main` later. Never push to `main` directly.
