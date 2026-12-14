# TableTap

A no-install ordering web app for a small café: menu, table QR ordering, pre-arrival pickup orders, Razorpay payments and a live kitchen dashboard.

- Business brief: [TableTap.md](TableTap.md)
- Product and technical spec: [TableTap-Spec.md](TableTap-Spec.md)
- Kiro specs: [.kiro/specs](.kiro/specs)
- Handoff for coding agents (context, rules, state, next steps): [HANDOFF.md](HANDOFF.md)

## Stack

Next.js (App Router, TypeScript, Tailwind) on Vercel, Supabase (Postgres, Auth, Realtime, Storage), Razorpay.

## Local setup

Requires Node.js 24.15 or later.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |

## Workflow

One branch and pull request per task. GitHub Actions runs lint, typecheck and tests. Vercel builds a preview for each branch and deploys `main` to production.
