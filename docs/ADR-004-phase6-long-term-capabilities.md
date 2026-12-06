# ADR-004: Phase 6 — Live OBD-II, Verified Templates, Safety-Controlled AI Diagnostics, Dossier Export & SaaS Foundation

- **Status:** Accepted
- **Date:** 2026-12-06
- **Milestone:** Phase 6 — Long-Term Development

## Context

Phase 6 introduces AutoSense's long-term capabilities defined in `docs/PROJECT_MASTER_PLAN.md` (Sections 7, 10.4, 11, and 13): live ELM327 OBD-II connectivity, vehicle-specific maintenance templates, safety-controlled AI-assisted diagnostics, portable service-dossier exports, and foundational SaaS usage/plan tracking—while preserving all core product principles (deterministic safety & calculations first, never inventing manufacturer intervals, and never claiming diagnostic certainty).

## Decisions

### 1. Live OBD-II Integration (ELM327 Web Bluetooth / Web Serial + Safe Simulator)
- Live OBD-II connectivity (`src/lib/obd/elm327.ts`) implements standard ELM327 AT initialization (`ATZ`, `ATE0`, `ATL0`, `ATS0`, `ATH0`, `ATSP0`) and SAE J1979 Mode 01 PID decoding (`010C` RPM, `0105` coolant temp, `010D` speed, `010F` intake temp, `0110` MAF, `0106` STFT, `0107` LTFT) plus Mode 03 DTC frame decoding (`43 ...`).
- Supports Web Bluetooth (BLE GATT ELM327 adapters) and Web Serial (USB/COM ELM327 adapters) only in supported browsers, with explicit runtime feature detection so unsupported environments (e.g., iOS Safari, Firefox) show a clear capability notice rather than failing silently.
- Includes a built-in deterministic **ELM327 Simulator Mode** (explicitly labeled as simulated data) so users can test live gauges, DTC capture, and session persistence without physical hardware.
- Captured live sessions save into the existing `public.obd_import_sessions` table (`source_app = 'live_obd_ble' | 'live_obd_serial' | 'live_obd_simulator'`), reusing all Phase 5 charts and analytics.

### 2. User-Verified Maintenance Templates (Zero Invented Manufacturer Intervals)
- Added `public.maintenance_templates` with strict RLS (`owner_id = auth.uid()`), explicit `GRANT` to `authenticated`, and a mandatory non-empty `source_reference` column so every saved template states where its intervals came from (e.g., owner's manual page or personal workshop schedule).
- Users can save an existing vehicle's schedules as a reusable template, export/import templates as validated JSON (`src/lib/templates/index.ts`), and apply a template to any vehicle through a mandatory review dialog where every item, interval, and source note can be edited and explicitly confirmed before saving.
- A built-in "Blank Component Checklist Starter" provides component names and categories only (`intervalKm: null, intervalMonths: null`), honoring Section 7 & 16's prohibition against invented manufacturer intervals.

### 3. Safety-Controlled AI-Assisted Diagnostics
- Added `public.diagnostic_sessions` with composite `(vehicle_id, owner_id)` foreign key (`ON DELETE CASCADE`), optional link to `obd_import_sessions`, strict RLS, and authenticated grants.
- Deterministic safety triage (`src/lib/diagnostics/safety.ts`) runs **locally in TypeScript before and alongside AI** to catch critical driveability/safety indicators (overheating coolant >= 105°C, brake loss, oil pressure warning, fuel leak, flashing CEL, overheating symptoms, critical DTC prefixes). AI output can never downgrade a deterministic `stop_driving_now` flag.
- Added Edge Function `supabase/functions/ai-vehicle-diagnostics` using `_shared/auth.ts` + `_shared/llm.ts` with strict timeout budgeting and structured JSON output validated by Zod (`src/lib/ai/diagnosticsSchema.ts`).
- Hypotheses are restricted to `likelihood: 'low' | 'moderate'` (never `'certain'` or `'confirmed'`), must list supporting evidence vs unknowns/counter-evidence, explicitly state missing information, separate safe visual checks from qualified mechanic inspections, and always include a non-removable mechanical-inspection disclaimer.

### 4. Portable Vehicle Dossier Export & SaaS Monetization Groundwork
- Added deterministic Vehicle Service Dossier export (`src/lib/export/dossier.ts`): generates both a self-contained printable/save-as-PDF HTML maintenance report (for resale or workshop handoff) and a complete JSON vehicle backup.
- Extended `public.user_profiles` with `plan_tier` (`'free' | 'pro'`, default `'free'`) and added `public.ai_usage_logs` to track per-user monthly AI feature invocations (`smart_service_entry`, `extract_receipt`, `maintenance_insights`, `vehicle_diagnostics`).
- Displayed transparently in Settings under **Plan & Usage** with soft monthly usage visibility and Free vs Pro comparison—without locking out existing features or collecting payments until a billing provider is intentionally integrated.
