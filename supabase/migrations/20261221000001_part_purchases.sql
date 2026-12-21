-- AutoSense Migration: Self-Purchased Items / Spare Parts (Outside Workshop Maintenance)
-- Reference: docs/ADR-007-self-purchased-parts-expenses.md
-- Keeps standalone part purchases cleanly separated from workshop maintenance schedules.

-- ============================================================================
-- 1. Table: public.part_purchases
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.part_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL,
  item_name TEXT NOT NULL
    CHECK (char_length(btrim(item_name)) > 0 AND char_length(item_name) <= 160),
  category TEXT NOT NULL DEFAULT 'spare_part'
    CHECK (category IN ('spare_part', 'consumable', 'accessory', 'tires_wheels', 'other')),
  purchase_date DATE NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1
    CHECK (quantity > 0),
  unit_price NUMERIC(14, 2) NOT NULL
    CHECK (unit_price >= 0),
  total_cost NUMERIC(14, 2) NOT NULL
    CHECK (total_cost >= 0),
  currency_code TEXT NOT NULL DEFAULT 'USD'
    CHECK (char_length(btrim(currency_code)) BETWEEN 3 AND 10),
  vendor_or_store TEXT NULL
    CHECK (vendor_or_store IS NULL OR char_length(vendor_or_store) <= 140),
  brand_or_part_number TEXT NULL
    CHECK (brand_or_part_number IS NULL OR char_length(brand_or_part_number) <= 140),
  notes TEXT NULL
    CHECK (notes IS NULL OR char_length(notes) <= 1000),
  receipt_url TEXT NULL
    CHECK (receipt_url IS NULL OR char_length(receipt_url) <= 512),
  linked_service_record_id UUID NULL
    REFERENCES public.maintenance_records (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT part_purchases_vehicle_owner_fkey
    FOREIGN KEY (vehicle_id, user_id)
    REFERENCES public.vehicles (id, owner_id)
    ON DELETE CASCADE
);

-- ============================================================================
-- 2. Triggers (updated_at & cross-table ownership consistency)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_part_purchases_updated_at ON public.part_purchases;
CREATE TRIGGER trg_part_purchases_updated_at
  BEFORE UPDATE ON public.part_purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.ensure_part_purchase_record_matches_vehicle()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.linked_service_record_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.maintenance_records r
      WHERE r.id = NEW.linked_service_record_id
        AND r.vehicle_id = NEW.vehicle_id
        AND r.owner_id = NEW.user_id
    ) THEN
      RAISE EXCEPTION 'linked_service_record_id must belong to the same vehicle and owner';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_part_purchases_record_match ON public.part_purchases;
CREATE TRIGGER trg_part_purchases_record_match
  BEFORE INSERT OR UPDATE ON public.part_purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_part_purchase_record_matches_vehicle();

-- ============================================================================
-- 3. Indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_part_purchases_vehicle_date
  ON public.part_purchases (vehicle_id, purchase_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_part_purchases_user_id
  ON public.part_purchases (user_id);

CREATE INDEX IF NOT EXISTS idx_part_purchases_linked_service_record
  ON public.part_purchases (linked_service_record_id)
  WHERE linked_service_record_id IS NOT NULL;

-- ============================================================================
-- 4. Row Level Security & Explicit Privileges
-- ============================================================================

ALTER TABLE public.part_purchases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "part_purchases_select_own" ON public.part_purchases;
CREATE POLICY "part_purchases_select_own"
  ON public.part_purchases
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "part_purchases_insert_own" ON public.part_purchases;
CREATE POLICY "part_purchases_insert_own"
  ON public.part_purchases
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "part_purchases_update_own" ON public.part_purchases;
CREATE POLICY "part_purchases_update_own"
  ON public.part_purchases
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "part_purchases_delete_own" ON public.part_purchases;
CREATE POLICY "part_purchases_delete_own"
  ON public.part_purchases
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON TABLE public.part_purchases FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.part_purchases TO authenticated;
