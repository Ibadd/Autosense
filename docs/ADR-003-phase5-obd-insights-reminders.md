# ADR-003: Phase 5 — OBD-II CSV Import, Vehicle Analytics, AI Insights, and Reminders

- **Status:** Accepted
- **Date:** 2026-12-05
- **Milestone:** Phase 5 — Advanced Features

## Context

Phase 5 expands AutoSense with historical OBD-II CSV telemetry visualization, deeper deterministic vehicle analytics, optional grounded AI maintenance insights, and optional maintenance reminders—without introducing live Bluetooth adapter dependencies or ungrounded diagnostic claims.

## Decisions

### 1. OBD-II CSV Import & Storage
- Added `public.obd_import_sessions` via `supabase/migrations/20261205000001_phase5_obd_and_reminders.sql` with composite `(vehicle_id, owner_id)` foreign key (`ON DELETE CASCADE`), strict RLS policies (`owner_id = auth.uid()`), and explicit `GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated` (keeping `anon` revoked).
- CSV parsing runs locally in TypeScript (`src/lib/obd/parser.ts`), supporting comma and semicolon delimiters, common header aliases (Torque, Car Scanner, OBD Fusion, generic CSV), explicit unit normalization (°F → °C, mph → km/h), DTC code extraction (`[PBCU][0-9A-F]{4}`), min/avg/max metric computation, and deterministic downsampling to ≤ 300 chart points so large CSV exports store compactly and render smoothly on mobile.

### 2. Comprehensive Analytics & Grounded AI Insights
- Deterministic analytics (`src/lib/insights/index.ts`) compute cost per km (only when tracked odometer span ≥ 100 km), average days between services, receipt coverage %, top workshops, repeated component replacements (2+ in 12 months), missing baselines/fields, and factual OBD-II sensor/DTC observations.
- Optional on-demand AI Maintenance Insights (`supabase/functions/ai-maintenance-insights`) analyzes only the deterministic vehicle summary JSON, separates observed facts from assumptions/missing data, validates responses with Zod (`src/lib/ai/insightsSchema.ts`), and always includes a physical-inspection disclaimer (never claiming diagnostic certainty).

### 3. Optional Reminders & Notifications
- Extended `user_profiles` with `reminders_enabled` (default `true`) and `browser_notifications_enabled` (default `false`).
- Added an in-app Reminder Center bell in `AppShell` and Reminders tab on `/insights`, plus RFC-5545 `.ics` calendar export (`src/lib/reminders/index.ts`) and optional once-per-day Web Notification alerts when explicitly enabled by the user in Settings.
