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
- Mobile first for customer pages.
- Every task ships with tests (Vitest for units, Playwright for e2e) and passes lint and typecheck.
- One branch and pull request per task. Vercel preview deploy is checked before merging to `main`.
