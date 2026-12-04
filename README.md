# AutoSense

Vehicle maintenance management platform for tracking vehicles, odometer logs, configurable maintenance schedules, service history, and maintenance expenses.

## Core Principles

- **Data reliability first:** All maintenance and expense calculations run deterministically in TypeScript.
- **User-controlled schedules:** AutoSense never invents manufacturer maintenance intervals.
- **Vehicle-agnostic:** Works with any vehicle make, model, year, or custom component schedule.
- **Incremental delivery:** Built in testable phases; AI assistance is deferred until Phase 4.

## Tech Stack (Phases 0–2)

- React + TypeScript + Vite
- Tailwind CSS v4 + shadcn/ui component conventions + Lucide icons
- React Router
- Supabase (PostgreSQL, Auth, Row Level Security, Private Receipts Storage) + TanStack Query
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

## Project Structure

```text
src/
├── app/            # Routing and application shell wiring
├── components/
│   ├── layout/     # AppShell, PageHeader, EmptyState
│   └── ui/         # Reusable shadcn/ui primitives
├── features/       # Feature pages (dashboard, vehicles, maintenance, expenses, settings)
├── lib/            # Environment validation and utilities (engines added in Phase 2)
├── test/           # Test runner setup
└── types/          # Shared domain TypeScript interfaces
docs/               # Master plan and architecture decision records
```

## Documentation

- [Project Master Plan](docs/PROJECT_MASTER_PLAN.md)
- [ADR-001: Foundation, Schema & Rules](docs/ADR-001-foundation-and-schema.md)
