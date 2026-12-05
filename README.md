# AutoSense

Vehicle maintenance management platform for tracking vehicles, odometer logs, configurable maintenance schedules, service history, maintenance expenses, and interactive charts.

## Core Principles

- **Data reliability first:** All maintenance, odometer trend, and expense calculations run deterministically in TypeScript.
- **User-controlled schedules:** AutoSense never invents manufacturer maintenance intervals.
- **Vehicle-agnostic:** Works with any vehicle make, model, year, or custom component schedule.
- **Incremental delivery:** Built in testable phases; AI assists with structured data entry and receipt extraction behind secure server-side Edge Functions, always requiring user confirmation before saving.

## Tech Stack (Phases 0–5)

- React + TypeScript + Vite (with route-level code splitting and React Error Boundary)
- Tailwind CSS v4 (Light / Dark / System themes) + shadcn/ui component conventions + Lucide icons
- English & Bahasa Indonesia localization (`EN` / `ID`)
- Recharts (maintenance status, odometer progression, monthly spend, category share, and OBD-II sensor telemetry charts)
- React Router
- Supabase (PostgreSQL, Auth, Row Level Security, Private Receipts Storage, Edge Functions for AI Smart Entry, Receipt Extraction & Maintenance Insights) + TanStack Query
- Zod + React Hook Form + date-fns
- Vitest + React Testing Library

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your Supabase Project URL and public anon key (see [supabase/README.md](supabase/README.md) to apply the SQL migrations):
   ```bash
   cp .env.example .env.local
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start local development server
- `npm run typecheck` — Run TypeScript strict type checking
- `npm run lint` — Run ESLint
- `npm run test` — Run Vitest suite once
- `npm run test:watch` — Run Vitest in watch mode
- `npm run build` — Type check and build production bundle

## Deploying to Vercel

AutoSense includes [vercel.json](vercel.json) with SPA fallback rewrites so direct links and page refreshes work on every route.

1. Import your GitHub repository in [Vercel](https://vercel.com/new) (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
2. Add the two public environment variables in **Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL` — Your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — Your Supabase public anon key (never add a service-role key)
3. Deploy the project.
4. In your Supabase Dashboard under **Authentication → URL Configuration**, add your Vercel deployment URL (e.g. `https://your-app.vercel.app`) to **Site URL** and **Redirect URLs** so signup confirmation and password-reset links redirect back properly.

## Project Structure

```text
src/
├── app/            # Lazy-loaded routing and error boundary wiring
├── components/
│   ├── layout/     # AppShell, PageHeader, EmptyState, ErrorBoundary, PageLoader
│   └── ui/         # Reusable shadcn/ui primitives
├── features/       # Feature pages, forms, hooks, and Recharts visualizations
├── lib/            # Env validation, Supabase client, i18n, formatting, and deterministic engines
├── test/           # Test runner setup
└── types/          # Shared domain TypeScript interfaces
docs/               # Master plan and architecture decision records
supabase/           # Versioned PostgreSQL migrations and RLS setup
```

## Documentation

- [Project Master Plan](docs/PROJECT_MASTER_PLAN.md)
- [ADR-001: Foundation, Schema & Rules](docs/ADR-001-foundation-and-schema.md)
- [ADR-002: Phase 4 AI Integration](docs/ADR-002-phase4-ai-integration.md)
- [ADR-003: Phase 5 OBD, Insights & Reminders](docs/ADR-003-phase5-obd-insights-reminders.md)
- [Supabase Setup, Migrations & Edge Functions](supabase/README.md)
