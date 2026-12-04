# ADR-002: Phase 4 AI Integration (Smart Service Entry & Receipt Extraction)

- **Status:** Accepted
- **Date:** 2026-12-04
- **Milestone:** Phase 4 — AI Integration

## Context

AutoSense's core principles require deterministic maintenance calculations in TypeScript, strict user confirmation before persisting any AI-assisted data, zero fabricated dates/mileage/costs, and zero LLM API keys exposed in browser code.

## Decisions

### 1. Server-Side Supabase Edge Functions (No Frontend LLM Keys)
- Two separate, focused Edge Functions under `supabase/functions/`:
  - `ai-smart-service-entry` — Extracts a structured maintenance record draft from natural-language text (English or Bahasa Indonesia).
  - `ai-extract-receipt` — Separate multimodal feature that extracts workshop metadata and itemized maintenance lines from uploaded JPEG, PNG, WebP, or PDF receipts (up to 10 MB).
- Every request verifies the caller's Supabase Auth JWT via `supabase/functions/_shared/auth.ts` before calling any LLM API.
- Provider credentials live exclusively in Supabase Edge Function secrets (`GEMINI_API_KEY` or `OPENAI_API_KEY`, plus optional `AI_BASE_URL` and `AI_MODEL`), never in `VITE_*` variables.

### 2. Strict Structured Output Validation & Anti-Hallucination Guardrails
- The frontend validates and sanitizes every Edge Function response with Zod + deterministic TypeScript checks in `src/lib/ai/schemas.ts`:
  - Invalid calendar dates, negative costs, out-of-range odometer readings, unknown categories, and invalid schedule IDs are discarded (`null`) rather than trusted.
  - Missing fields (`serviceDate`, `odometerKm`, `costAmount`, `workshopName`) are computed deterministically and surfaced prominently in the review UI.
  - Missing `serviceDate` is left blank (`""`) in the confirmation form so AutoSense never silently fabricates today's date.

### 3. Mandatory User Confirmation Workflow
- Neither Edge Function writes directly to PostgreSQL or Storage.
- Both `SmartServiceEntryDialog` and `ReceiptExtractionDialog` present fully editable confirmation forms backed by the same Zod schemas and chronological odometer checks used by manual entry.
- Records are written through the standard authenticated Supabase data layer only after explicit user confirmation.
- All maintenance status calculations and expense aggregations remain 100% deterministic in TypeScript.
