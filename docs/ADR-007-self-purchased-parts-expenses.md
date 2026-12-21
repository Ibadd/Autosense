# ADR-007: Self-Purchased Items / Spare Parts (Outside Workshop Maintenance)

- **Status:** Accepted
- **Date:** 2026-12-21
- **Migration:** `supabase/migrations/20261221000001_part_purchases.sql`

## Context
Vehicle owners frequently buy spare parts, consumables, tires, or accessories independently from online marketplaces or retail stores—either for DIY installation or to bring to a workshop later. Previously, AutoSense only tracked costs on `maintenance_records`. Recording standalone purchases as maintenance records would distort service intervals, mileage baselines, and workshop cost comparisons.

## Decisions

### 1. Dedicated `public.part_purchases` Table
- Created a separate `part_purchases` table linked to `vehicles (id, owner_id)` via composite foreign key `(vehicle_id, user_id)` so standalone part purchases never interfere with `maintenance_schedules` or `maintenance_records` interval evaluation.
- Core columns: `item_name`, `category` (`spare_part`, `consumable`, `accessory`, `tires_wheels`, `other`), `purchase_date`, `quantity` (`> 0`, default `1`), `unit_price` (`>= 0`), `total_cost` (`>= 0`), `currency_code` (3–10 chars, default `'USD'`), `vendor_or_store`, `brand_or_part_number`, `notes`, `receipt_url`, and nullable `linked_service_record_id`.
- Added trigger `ensure_part_purchase_record_matches_vehicle` so `linked_service_record_id`, when provided, must belong to the same `vehicle_id` and `owner_id`.

### 2. Strict Per-User RLS & Explicit Privileges
- Enabled Row Level Security on `public.part_purchases` with `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies restricted to `authenticated` where `user_id = auth.uid()`.
- Explicitly executed `REVOKE ALL ON TABLE public.part_purchases FROM anon` and `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.part_purchases TO authenticated`.
- Reused the existing private `receipts` storage bucket using user-prefixed object paths (`{user_id}/{vehicle_id}/part-purchases/{purchase_id}/{timestamp}-{filename}`), inheriting existing per-user storage RLS policies.

### 3. Unified Expense Engine Without Double-Counting
- Kept `calculateMaintenanceExpenses` intact for backward compatibility and added `buildUnifiedExpenses`, `calculateUnifiedExpenses`, and `filterUnifiedExpenses`.
- Expenses are classified by `source` (`'workshop'` vs `'self_purchased'`), supporting `all` / `workshop` / `self_purchased` filtering alongside period, category, and search filters.
- Linking a part purchase to a workshop service record (`linked_service_record_id`) records installation context only; workshop service cost and self-purchased part cost remain separate line items so totals are never double-counted.
- Monthly charts stack Workshop vs Self-Purchased spend per active month; summary cards surface Total Expenses, Workshop Total, and Self-Purchased Total.

### 4. Offline Cache & Service Dossier Integration
- Added `'part_purchases'` to `ALLOWED_QUERY_ROOTS` in `src/lib/pwa/offlineCache.ts` so self-purchased items participate in per-account isolated offline read caching and are cleared on logout.
- Extended `buildVehicleDossierHtml` and `buildVehicleDossierJson` to include self-purchased parts and the Workshop vs Self-Purchased expense breakdown.

## Consequences
- Users can track and compare workshop maintenance costs vs self-purchased spare parts without polluting maintenance schedules.
- All database errors from `part_purchases` CRUD calls are wrapped via `toError(...)` into `Error` instances preserving Supabase messages.
