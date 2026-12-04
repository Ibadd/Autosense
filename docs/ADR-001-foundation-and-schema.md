# ADR-001: Foundation Architecture, Schema Refinements, and Maintenance Rules

- **Status:** Accepted
- **Date:** 2026-12-04
- **Milestone:** Phase 0 — Project Foundation

## Context

AutoSense is a vehicle-agnostic, user-controlled maintenance management web application. Core reliability requires deterministic calculations in TypeScript, strict per-user data isolation in Supabase PostgreSQL, and clean incremental delivery without premature AI complexity.

## Decisions

### 1. Frontend Architecture
- **Stack:** React, TypeScript (strict mode), Vite, Tailwind CSS v4, shadcn/ui conventions, Lucide React, React Router, Zod, React Hook Form, and Vitest.
- **Structure:** Feature-sliced folders under `src/features/` paired with pure, framework-free domain modules under `src/lib/` (`maintenance-engine`, `expense-engine` in Phase 2) and shared UI primitives under `src/components/ui/`.
- **Deferred packages:** `@supabase/supabase-js`, `@tanstack/react-query`, and `date-fns` are added in Phase 1; `recharts` is added in Phase 3.

### 2. Planned Database Refinements (for Phase 1 Migrations)
- Add `user_profiles` (`user_id`, `default_currency`, `default_due_soon_km`, `default_due_soon_days`) for account preferences.
- Include `owner_id` (with indexes and ownership-checked foreign keys) across user-owned tables so Row Level Security policies are fast and prevent cross-user linking.
- Use `ON DELETE CASCADE` from `vehicles` to child tables, and `ON DELETE SET NULL` on `maintenance_records.maintenance_schedule_id` so deleting a schedule never deletes service history.
- Use `NUMERIC(14,2) CHECK (cost_amount >= 0)` for costs and `DATE` for `reading_date` and `service_date`.
- Add optional `nickname` and `license_plate` to `vehicles`, and nullable `maintenance_record_id` FK on `odometer_readings` with constrained `source` (`manual`, `service_record`, `import`).
- Store receipts in a private `receipts` bucket scoped by `{user_id}/{vehicle_id}/{record_id}/{filename}` with Storage RLS and short-lived signed URLs.

### 3. Deterministic Maintenance Status Rules (for Phase 2 Engine)
- **Effective baseline:** Derived dynamically from the latest completed `maintenance_record` linked to the schedule, falling back to `baseline_last_service_*` on `maintenance_schedules` when no completed record is newer. Editing or deleting a record automatically updates calculations without stale baseline drift.
- **Exact status boundaries:**
  - `inactive`: `is_active === false`
  - `overdue`: `remaining_km < 0` or `remaining_days < 0`
  - `due`: `remaining_km === 0` or `remaining_days === 0`
  - `due_soon`: `0 < remaining_km <= threshold_km` or `0 < remaining_days <= threshold_days`
  - `up_to_date`: all evaluable configured intervals are above due-soon thresholds
  - `unknown`: no interval configured, or no configured interval can be evaluated due to missing baseline or current odometer. When one of two intervals is evaluable and the other is missing data, evaluate the available one and expose a missing-data warning.
- **Expense aggregation:** Group totals and charts per `currency_code` rather than summing incompatible currencies.
